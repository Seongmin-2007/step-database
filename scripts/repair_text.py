"""
Repair LaTeX in data/question_text.json that lost its backslashes on the way
out of the model's JSON ("\\frac" read as a form feed and "rac", and so on),
then list any transcription that still has problems, so it can be redone:

    python3 scripts/repair_text.py
    python3 scripts/extract_text.py --only <the listed IDs> --force

New transcriptions are repaired as they are saved; this is for older ones.
"""

from text_common import load_results, save_results, repair, problems


def main():
    results = load_results()
    changed = 0
    for qid, entry in results.items():
        fixed = repair(entry["text"])
        if fixed != entry["text"]:
            entry["text"] = fixed
            changed += 1
    save_results(results)
    print(f"Repaired {changed} of {len(results)} transcriptions.")

    still = {qid: problems(e) for qid, e in results.items()}
    still = {qid: p for qid, p in still.items() if p}
    if still:
        print(f"\n{len(still)} still need redoing:")
        for qid, found in still.items():
            print(f"  {qid}: {'; '.join(found)}")
        print("\n  python3 scripts/extract_text.py --force --only " + " ".join(still))


if __name__ == "__main__":
    main()
