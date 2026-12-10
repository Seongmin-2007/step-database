"""
Extract the text of every STEP question image with Claude, through the
Message Batches API (half the normal price; usually done within an hour,
at most 24 hours).

Writes data/question_text.json, the same file and format as extract_text.py
(see text_common.py for the prompt and the format).

Usage (from the project folder):

    ant auth login            # once; or: export ANTHROPIC_API_KEY=...
    python3 scripts/extract_text_claude.py              # questions missing or flagged
    python3 scripts/extract_text_claude.py --force      # redo every question
    python3 scripts/extract_text_claude.py --limit 5    # try a few first
    python3 scripts/extract_text_claude.py --only 2008-S1-Q4 --model claude-sonnet-5-5

It sends one batch, waits for it, and saves each answer that passes the check
in text_common.problems(). Anything that fails is left out of the file, so the
next run picks it up again (try --model claude-sonnet-5-5 for those).

If you stop it while it waits, the batch carries on at Anthropic: run the
script again and it collects that batch instead of sending a new one.
Needs: pip install anthropic
"""

import argparse
import base64
import json
import os
import sys
import time

import anthropic
from anthropic.types.message_create_params import MessageCreateParamsNonStreaming
from anthropic.types.messages.batch_create_params import Request

from text_common import (PROMPT, ROOT, SCHEMA, clean, load_questions, load_results,
                         problems, question_id, save_results, sort_key)

MODEL = "claude-haiku-5-5"
STATE_FILE = os.path.join(ROOT, "scripts", ".text_batch.json")  # the batch being waited for
POLL_SECONDS = 60


def request_for(q, model):
    with open(os.path.join(ROOT, q["file"]), "rb") as f:
        image = base64.standard_b64encode(f.read()).decode("ascii")
    return Request(
        custom_id=question_id(q),
        params=MessageCreateParamsNonStreaming(
            model=model,
            max_tokens=8000,  # thinking counts towards this too
            output_config={
                "effort": "low",  # copying text needs little reasoning
                "format": {"type": "json_schema", "schema": SCHEMA},
            },
            messages=[{
                "role": "user",
                "content": [
                    {"type": "image",
                     "source": {"type": "base64", "media_type": "image/png", "data": image}},
                    {"type": "text", "text": PROMPT},
                ],
            }],
        ),
    )


def submit(client, todo, model):
    print(f"Sending {len(todo)} questions to {model} as one batch…")
    batch = client.messages.batches.create(requests=[request_for(q, model) for q in todo])
    with open(STATE_FILE, "w") as f:
        json.dump({"batch_id": batch.id, "model": model, "count": len(todo)}, f)
    print(f"Batch {batch.id} sent.")
    return batch.id


def wait(client, batch_id):
    while True:
        batch = client.messages.batches.retrieve(batch_id)
        c = batch.request_counts
        if batch.processing_status == "ended":
            return
        print(f"  {time.strftime('%H:%M')}  {c.processing} still processing, "
              f"{c.succeeded} done, {c.errored} errored. Checking again in a minute "
              f"(Ctrl-C is safe: run the script again to carry on waiting).")
        time.sleep(POLL_SECONDS)


def collect(client, batch_id):
    results = load_results()
    saved, failed = [], {}
    for item in client.messages.batches.results(batch_id):
        qid = item.custom_id
        if item.result.type != "succeeded":
            failed[qid] = f"request {item.result.type}"
            continue
        message = item.result.message
        if message.stop_reason in ("refusal", "max_tokens"):
            failed[qid] = f"stopped: {message.stop_reason}"
            continue
        try:
            text = next(b.text for b in message.content if b.type == "text")
            entry = clean(json.loads(text))
        except (StopIteration, ValueError, KeyError) as e:
            failed[qid] = f"unreadable answer ({e})"
            continue
        found = problems(entry)
        if found:
            failed[qid] = "; ".join(found)
            continue
        results[qid] = entry
        saved.append(qid)
    save_results(results)
    os.remove(STATE_FILE)
    return saved, failed, results


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--limit", type=int, help="only do this many questions")
    parser.add_argument("--only", nargs="+", metavar="ID", help="only these questions, e.g. 2021-S2-Q8")
    parser.add_argument("--force", action="store_true", help="redo questions that already have good text")
    parser.add_argument("--model", default=MODEL, help=f"Claude model (default {MODEL})")
    parser.add_argument("--no-wait", action="store_true", help="send the batch and exit; run again later to collect")
    args = parser.parse_args()

    client = anthropic.Anthropic()  # ANTHROPIC_API_KEY, or the profile from `ant auth login`
    questions = load_questions()

    if os.path.exists(STATE_FILE):
        with open(STATE_FILE) as f:
            state = json.load(f)
        batch_id = state["batch_id"]
        print(f"Carrying on with batch {batch_id} ({state['count']} questions, {state['model']}).")
    else:
        results = load_results()
        todo = [q for q in questions
                if (not args.only or question_id(q) in args.only)
                and (args.force or question_id(q) not in results or problems(results[question_id(q)]))]
        if args.limit:
            todo = todo[:args.limit]
        if not todo:
            print(f"Nothing to do: all {len(results)} saved questions look fine. Use --force to redo them.")
            return
        batch_id = submit(client, todo, args.model)

    if args.no_wait:
        print("Run the script again later to collect the results.")
        return
    wait(client, batch_id)
    saved, failed, results = collect(client, batch_id)

    print(f"\nSaved {len(saved)}. {len(results)} of {len(questions)} questions now have text.")
    if failed:
        print(f"{len(failed)} not saved:")
        for qid in sorted(failed, key=sort_key):
            print(f"  {qid}: {failed[qid]}")
        print("Run again to retry them, e.g. with --model claude-sonnet-5-5 for a stronger model.")


if __name__ == "__main__":
    try:
        main()
    except anthropic.AuthenticationError:
        sys.exit("Not signed in. Run `ant auth login`, or set ANTHROPIC_API_KEY.")
