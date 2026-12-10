"""
Split data/solutions_generated.json (the AI-written solution and difficulty for
every question) into what the site loads:

    data/difficulty.json          {"2021-S2-Q8": 3, ...}, loaded with the question list
    data/solutions/2021-S2.json   that paper's solutions, and what the examiners said
                                  about each question (data/examiners.json), loaded
                                  when one of them is opened

so a question page never downloads the whole 2 MB file. Build output, made in the
deploy workflow and not committed (see .gitignore); run it locally to see the
solutions through scripts/serve.py.

    python3 scripts/split_solutions.py
"""

import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOURCE = os.path.join(ROOT, "data", "solutions_generated.json")
OUT_DIR = os.path.join(ROOT, "data", "solutions")


def main():
    with open(SOURCE, encoding="utf-8") as f:
        entries = {k: v for k, v in json.load(f).items() if not k.startswith("_")}
    examiners_path = os.path.join(ROOT, "data", "examiners.json")
    examiners = {}
    if os.path.exists(examiners_path):
        with open(examiners_path, encoding="utf-8") as f:
            examiners = {k: v for k, v in json.load(f).items() if not k.startswith("_")}

    papers = {}
    for qid, entry in entries.items():
        paper = re.match(r"\d{4}-S\d", qid).group(0)
        papers.setdefault(paper, {})[qid] = {
            "solution": entry["solution"],
            "difficulty_reason": entry["difficulty_reason"],
            "flags": entry["flags"],
        }
        if examiners.get(qid):
            papers[paper][qid]["examiners"] = examiners[qid]

    os.makedirs(OUT_DIR, exist_ok=True)
    for paper, solutions in papers.items():
        with open(os.path.join(OUT_DIR, f"{paper}.json"), "w", encoding="utf-8") as f:
            json.dump(solutions, f, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(ROOT, "data", "difficulty.json"), "w", encoding="utf-8") as f:
        json.dump({qid: e["difficulty"] for qid, e in sorted(entries.items())}, f, separators=(",", ":"))
    print(f"wrote {len(entries)} solutions in {len(papers)} paper files, and difficulty.json")


if __name__ == "__main__":
    main()
