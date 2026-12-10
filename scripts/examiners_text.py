"""
The examiners' report text for each question, cut out of the reports listed in
data/paper_links.json, for writing the short summaries in data/examiners.json.

The reports are Cambridge Assessment's, so their text is not committed or
published: it is written to scripts/.examiners_raw.json (ignored by git) and only
read to write the summaries, which say in a sentence or two what the examiners
noticed and link to the full report for the rest.

    python3 scripts/examiners_text.py     # needs pypdf; downloads the reports once

Question headings are found as scripts/build_paper_links.py finds them: "Question 3",
"Q3", "3." and so on, in order, so a stray "3." inside a paragraph is not taken for
question 3. A shared heading ("Qs 9-11") gives each of those questions the same text.
"""

import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_paper_links import pages_text, paper_ranges, markers  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "scripts", ".examiners_raw.json")


def report_lines(link, paper, shared, combined):
    pages = pages_text(link)
    first, last = paper_ranges(pages)[paper] if shared else (1, len(pages))
    if combined:  # 2022: the report, then a title page "... Mark Scheme", then the scheme
        last = next(i for i, p in enumerate(pages, 1)
                    if i > 2 and "Mark Scheme" in " ".join(p.split()[:8])) - 1
    for p in range(first, min(last, len(pages)) + 1):
        yield from (l for l in pages[p - 1].splitlines() if l.strip())


def split_questions(lines, count):
    texts, current, expect = {}, [], 1
    for line in lines:
        ks = markers(line)
        if ks and expect <= ks[0] <= min(expect + 1, count):
            current = ks
            expect = ks[-1] + 1
            for k in ks:
                texts.setdefault(k, [])
        for k in current:
            texts[k].append(line.strip())
    return {k: " ".join(v) for k, v in texts.items()}


def main():
    with open(os.path.join(ROOT, "data", "paper_links.json"), encoding="utf-8") as f:
        links = {k: v for k, v in json.load(f).items() if not k.startswith("_")}
    with open(os.path.join(ROOT, "data", "questions.json"), encoding="utf-8") as f:
        questions = json.load(f)
    counts = {}
    for q in questions:
        counts[f"{q['year']}-S{q['paper']}"] = counts.get(f"{q['year']}-S{q['paper']}", 0) + 1

    out, missing = {}, []
    for pid, entry in sorted(links.items()):
        if not entry.get("report") or not entry.get("pages"):
            continue
        paper = int(pid[-1])
        combined = "mark scheme" in next(iter(entry.get("links", {})), "").lower()
        texts = split_questions(report_lines(entry["report"], paper, entry.get("shared"), combined), counts[pid])
        for n in range(1, counts[pid] + 1):
            if texts.get(n):
                out[f"{pid}-Q{n}"] = texts[n]
            else:
                missing.append(f"{pid}-Q{n}")
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    print(f"wrote report text for {len(out)} questions to {os.path.relpath(OUT, ROOT)}")
    if missing:
        print(f"no text found for {len(missing)}: {' '.join(missing)}")


if __name__ == "__main__":
    main()
