"""
Extract the text of every STEP question image with Gemini.
(scripts/extract_text_claude.py does the same with Claude, through the Batch API.)

Writes data/question_text.json:

    {
      "2021-S2-Q8": {
        "text":    "8 (i) Show that, for $n = 2, 3, 4, \\ldots$, ...",
        "summary": "Recurrence for Tₙ = ∫₀¹ tⁿ(1−t)ⁿeᵗ/n! dt; show −aₙ/bₙ → e"
      },
      ...
    }

"text" is the full question with maths as LaTeX ($...$ inline, $$...$$
displayed). The site renders it, searches it, and gives it to screen readers
and search engines. "summary" is one plain line shown in the question table.

Usage (from the project folder):

    export GEMINI_API_KEY=...
    python3 scripts/extract_text.py              # every question not done yet
    python3 scripts/extract_text.py --limit 5    # try a few first
    python3 scripts/extract_text.py --only 2021-S2-Q8 --force   # redo one
    python3 scripts/extract_text.py --rpm 1000   # paid tier: go faster

It saves after every question, so it can be stopped and started again.
It sends at most --rpm requests a minute (default 12, under the free tier's
15), waits and retries when Gemini says to slow down, and stops cleanly if
the day's quota runs out; run it again tomorrow to carry on.
Needs: pip install google-genai
"""

import argparse
import json
import os
import re
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed

from google import genai
from google.genai import types

from text_common import (PROMPT, clean, load_questions, load_results, problems,
                         question_id, save_results, sort_key)

MODEL = "gemini-2.5-flash"
WORKERS = 4
RETRIES = 5

SCHEMA = types.Schema(
    type=types.Type.OBJECT,
    properties={
        "text": types.Schema(type=types.Type.STRING),
        "summary": types.Schema(type=types.Type.STRING),
    },
    required=["text", "summary"],
)

lock = threading.Lock()


class Pacer:
    """Lets at most `per_minute` requests start each minute, spread evenly."""

    def __init__(self, per_minute):
        self.gap = 60 / per_minute
        self.next_start = time.monotonic()
        self.paused_until = 0.0
        self.lock = threading.Lock()

    def wait(self):
        while True:
            with self.lock:
                now = time.monotonic()
                if now < self.paused_until:
                    start = None
                else:
                    start = max(now, self.next_start)
                    self.next_start = start + self.gap
            if start is None:  # paused: wait it out, then take a fresh slot
                time.sleep(self.paused_until - now)
                continue
            time.sleep(max(0, start - now))
            with self.lock:  # a pause may have begun while this one slept
                if time.monotonic() >= self.paused_until:
                    return

    def hold(self, seconds):
        """After a rate-limit answer, let nothing start for `seconds`."""
        with self.lock:
            until = time.monotonic() + seconds
            self.paused_until = max(self.paused_until, until)
            self.next_start = max(self.next_start, until)


class BadTranscription(Exception):
    """The answer came back but fails the display check. Retrying the same model
    rarely helps (temperature 0), so it is reported for a stronger model instead."""


class OutOfQuota(Exception):
    """The day's (or another long) quota is used up: no point retrying now."""


def rate_limit_info(error):
    """For a 429 error: (seconds Gemini asks us to wait, whether it is a daily quota)."""
    message = str(error)
    if "429" not in message and "RESOURCE_EXHAUSTED" not in message:
        return None
    delay = re.search(r"retry in ([\d.]+)s", message) or re.search(r"retryDelay'?:\s*'(\d+)s", message)
    daily = "PerDay" in message
    return (float(delay.group(1)) if delay else 60.0), daily


def short(error):
    """The first line of an error, without the JSON Gemini attaches."""
    return str(error).split(". {")[0].split("\n")[0][:160]


def extract(client, model, q):
    with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), q["file"]), "rb") as f:
        image = f.read()
    response = client.models.generate_content(
        model=model,
        contents=[types.Part.from_bytes(data=image, mime_type="image/png"), PROMPT],
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=SCHEMA,
            temperature=0,
        ),
    )
    entry = clean(json.loads(response.text))
    found = problems(entry)
    if found:  # e.g. maths written outside $...$
        raise BadTranscription("; ".join(found))
    return entry


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--limit", type=int, help="only do this many questions")
    parser.add_argument("--only", nargs="+", metavar="ID", help="only these questions, e.g. 2021-S2-Q8")
    parser.add_argument("--force", action="store_true", help="redo questions that already have text")
    parser.add_argument("--model", default=MODEL, help=f"Gemini model (default {MODEL})")
    parser.add_argument("--rpm", type=float, default=12, help="most requests to send per minute (default 12)")
    args = parser.parse_args()

    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        sys.exit("Set GEMINI_API_KEY first.")
    client = genai.Client(api_key=api_key)

    questions = load_questions()
    results = load_results()

    todo = [q for q in questions
            if (not args.only or question_id(q) in args.only)
            and (args.force or question_id(q) not in results or problems(results[question_id(q)]))]
    if args.limit:
        todo = todo[:args.limit]
    minutes = len(todo) / args.rpm
    print(f"{len(todo)} to do, {len(results)} already done. "
          f"Model {args.model}, up to {args.rpm:g} a minute: "
          f"about {max(1, round(minutes))} minute{'s' if round(minutes) > 1 else ''}.")

    failed, succeeded = [], []
    pacer = Pacer(args.rpm)
    stop = threading.Event()

    def work(q):
        qid = question_id(q)
        for attempt in range(RETRIES + 1):
            if stop.is_set():
                return
            pacer.wait()
            if stop.is_set():
                return
            try:
                result = extract(client, args.model, q)
                break
            except BadTranscription as e:
                failed.append(qid)
                print(f"  ✗ {qid}: {e}")
                return
            except Exception as e:
                limit = rate_limit_info(e)
                if limit and limit[1]:
                    if not stop.is_set():
                        print(f"  ■ Daily quota used up ({short(e)}). Run again tomorrow to carry on.")
                    stop.set()
                    return
                if attempt == RETRIES:
                    failed.append(qid)
                    print(f"  ✗ {qid}: {short(e)}")
                    return
                wait = limit[0] + 1 if limit else 5 * (attempt + 1)
                if limit:
                    pacer.hold(wait)  # every worker waits, not just this one
                print(f"  … {qid}: {'rate limited' if limit else short(e)}; retrying in {wait:.0f}s")
                time.sleep(wait)
        with lock:
            results[qid] = result
            succeeded.append(qid)
            save_results(results)
        print(f"  ✓ {qid}: {result['summary']}")

    with ThreadPoolExecutor(max_workers=WORKERS) as pool:
        for future in as_completed([pool.submit(work, q) for q in todo]):
            future.result()

    done = len(succeeded)
    left = len(questions) - len(results)
    print(f"\nThis run: {done} extracted, {len(failed)} failed. {len(results)} of {len(questions)} done in all.")
    if failed:
        print("Failed: " + " ".join(sorted(failed, key=sort_key)))
        print("Run again to retry them; for answers that failed the check, try a stronger "
              "model, e.g. --model gemini-3.5-flash.")
    if left:
        print(f"{left} left. Run the script again to carry on.")


if __name__ == "__main__":
    main()
