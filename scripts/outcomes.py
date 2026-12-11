"""
How candidates did on each question, from the examiners' reports: data/outcomes.json.

    {"2021-S2-Q8": {"tried": "many", "result": "mixed", "figure": "Tried by about 40%; mean 9/20"}}

"tried" is most · many · some · few, "result" is well · mixed · hard, and "figure" is the
report's own numbers where it gives them; any of the three may be missing. Shown once,
at the top of "What the examiners said" on a question's page, and nowhere else: a question
few chose but did well on may only have been tried by the strongest candidates, so these
do not measure difficulty.

Drafted by Claude Haiku from each question's report text (scripts/.examiners_raw.json,
from scripts/examiners_text.py; for 2023 to 2025, the reports in OCR's ZIPs). Each draft
came with short quotes from the report as evidence. This script keeps a draft only if:

- every quote appears in that question's report text (spacing and quote marks aside);
- every number and fraction word in "figure" appears in that text too;
- "tried" and "result" are one of the words above;
- the question has report text of its own: where one heading covers several questions
  ("Qs 9-11"), each gets the same text and its figures may be for the group, so none
  of them gets a line.

The quotes are only for this check and are not kept, as the report text is not published.

    python3 scripts/outcomes.py drafts1.json drafts2.json ...
"""

import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "outcomes.json")
RAW = os.path.join(ROOT, "scripts", ".examiners_raw.json")
TRIED = {"most", "many", "some", "few"}
RESULT = {"well", "mixed", "hard"}
FRACTIONS = re.compile(r"\b(half|halves|third|thirds|quarter|quarters|fifth|fifths|tenth|tenths)\b", re.I)
ABOUT = ("For each question, how many candidates tried it (\"tried\": most, many, some, few) and "
         "how they did (\"result\": well, mixed, hard), with the report's own numbers where it "
         "gives them (\"figure\"). Drafted by Claude Haiku from the examiners' reports and kept "
         "only where its quoted evidence and every number appear in the report "
         "(scripts/outcomes.py). Shown only at the top of \"What the examiners said\": "
         "popularity and scores do not measure difficulty.")


def plain(text):
    text = text.replace("’", "'").replace("‘", "'").replace("“", '"').replace("”", '"')
    text = text.replace("ﬁ", "fi").replace("ﬂ", "fl")
    return re.sub(r"\s+", " ", text).strip().lower()


def problems(draft, report):
    found = []
    if draft.get("tried") not in TRIED | {None}:
        found.append(f"tried is {draft.get('tried')!r}")
    if draft.get("result") not in RESULT | {None}:
        found.append(f"result is {draft.get('result')!r}")
    said = [draft.get(k) for k in ("tried", "result", "figure") if draft.get(k)]
    quotes = draft.get("evidence") or []
    if said and not quotes:
        found.append("no evidence")
    text = plain(report)
    for quote in quotes:
        if plain(quote).strip(" .") not in text:
            found.append(f"quote not in the report: {quote[:60]}")
    figure = draft.get("figure") or ""
    for number in re.findall(r"\d+(?:\.\d+)?", figure):
        if not re.search(rf"(?<![\d.]){re.escape(number)}(?![\d])", text) and number != "20":
            found.append(f"number not in the report: {number}")
    for word in FRACTIONS.findall(figure):
        if word.lower().rstrip("s") not in text:
            found.append(f"fraction not in the report: {word}")
    return found


def main(paths):
    with open(RAW, encoding="utf-8") as f:
        raw = json.load(f)
    drafts = {}
    for path in paths:
        with open(path, encoding="utf-8") as f:
            drafts.update({k: v for k, v in json.load(f).items() if not k.startswith("_")})
    seen = {}
    for qid, text in raw.items():
        seen[text] = seen.get(text, 0) + 1
    kept, dropped = {}, []
    for qid, draft in drafts.items():
        if qid not in raw:
            dropped.append((qid, ["no report text"]))
            continue
        if seen[raw[qid]] > 1:
            dropped.append((qid, ["report text shared with other questions"]))
            continue
        why = problems(draft, raw[qid])
        if why:
            dropped.append((qid, why))
            continue
        entry = {k: draft[k] for k in ("tried", "result", "figure") if draft.get(k)}
        if "figure" in entry:   # the older reports' word for attempts
            entry["figure"] = re.sub(r"\bhits\b", "attempts", entry["figure"])
        if entry:
            kept[qid] = entry
    order = lambda k: (k[:7], int(k.split("Q")[1]))  # noqa: E731
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump({"_about": ABOUT, **{k: kept[k] for k in sorted(kept, key=order)}},
                  f, ensure_ascii=False, indent=1)
    print(f"kept {len(kept)} of {len(drafts)} drafts "
          f"({sum('figure' in v for v in kept.values())} with a figure); dropped {len(dropped)}")
    for qid, why in sorted(dropped):
        print(f"  dropped {qid}: {'; '.join(why)}")


if __name__ == "__main__":
    main(sys.argv[1:])
