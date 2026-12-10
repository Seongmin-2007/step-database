"""
Add transcriptions written by hand (or by a Claude Code session) to
data/question_text.json. Each question is one plain-text file, so no JSON
escaping can damage the LaTeX:

    <folder>/2014-S2-Q3.txt
        SUMMARY: one line saying what the question is about
        ---
        the question text, with maths in $...$ and $$...$$

    python3 scripts/merge_transcriptions.py <folder>

Every file goes through the same check as the extraction scripts; any that
fails is reported and left out.
"""

import os
import re
import sys

from text_common import load_results, save_results, clean, problems, sort_key

ID = re.compile(r"^\d{4}-S[1-3]-Q\d{1,2}$")


def read(path):
    with open(path, encoding="utf-8") as f:
        raw = f.read()
    head, sep, text = raw.partition("\n---\n")
    if not sep or not head.startswith("SUMMARY:"):
        raise ValueError("expected 'SUMMARY: ...', a line '---', then the text")
    return clean({"summary": head[len("SUMMARY:"):], "text": text})


def main():
    folder = sys.argv[1]
    results = load_results()
    added, bad = [], {}
    for name in sorted(os.listdir(folder), key=lambda n: sort_key(n[:-4]) if ID.match(n[:-4]) else (0, 0, 0)):
        qid = name[:-4]
        if not name.endswith(".txt") or not ID.match(qid):
            continue
        try:
            entry = read(os.path.join(folder, name))
        except ValueError as e:
            bad[qid] = [str(e)]
            continue
        found = problems(entry)
        if found:
            bad[qid] = found
            continue
        results[qid] = entry
        added.append(qid)
    save_results(results)
    print(f"Added {len(added)}; {len(results)} questions now have text.")
    for qid, found in bad.items():
        print(f"  left out {qid}: {'; '.join(found)}")


if __name__ == "__main__":
    main()
