"""
Split data/solutions_generated.json (the AI-written solution and difficulty for
every question) into what the site loads:

    data/solution_index.json      {"2021-S2-Q8": {"difficulty": 3, "parts": ["i", "ii", ...],
                                  "examiners": true, "ideas": [...], "uses": [...]}},
                                  loaded with the question list, so a question's page
                                  can offer its parts before the solution has loaded
    data/ideas_index.json         the ideas (data/ideas.json) without their explanations,
                                  loaded with the question list
    data/solutions/2021-S2.json   that paper's solutions, with each part's answer
                                  (data/answers.json), and what the examiners said
                                  about each question and how candidates did
                                  (data/examiners.json, data/outcomes.json), loaded
                                  when one of them is opened

so a question page never downloads the whole 2 MB file. Build output, made in the
deploy workflow and not committed (see .gitignore); run it locally to see the
solutions through scripts/serve.py.

    python3 scripts/split_solutions.py
"""

import json
import os
import re

PART = re.compile(r"^(?:\\textbf\{)?\(([ivx]+)\)")


def part_labels(solution):
    """The solution's parts as splitParts in js/views/solution.js finds them: a
    paragraph starting "(ii)" starts a part, a repeated label carries on the same
    part, and fewer than two parts means the solution is shown whole ([])."""
    labels = []
    for para in (p.strip() for p in re.split(r"\n\s*\n", solution)):
        m = PART.match(para)
        if m and (not labels or labels[-1] != m.group(1)):
            labels.append(m.group(1))
    return labels if len(labels) >= 2 else []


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

    def load(name):
        path = os.path.join(ROOT, "data", name)
        if not os.path.exists(path):
            return {}
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    question_ideas = {k: v for k, v in load("question_ideas.json").items() if not k.startswith("_")}
    marking = {k: v for k, v in load("marking.json").items() if not k.startswith("_")}
    answers = {k: v for k, v in load("answers.json").items() if not k.startswith("_")}
    outcomes = {k: v for k, v in load("outcomes.json").items() if not k.startswith("_")}
    graphs = {k: v for k, v in load("graphs.json").items() if not k.startswith("_")}
    ideas = load("ideas.json").get("ideas", [])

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
        if marking.get(qid):
            papers[paper][qid]["marking"] = marking[qid]
        if answers.get(qid):
            papers[paper][qid]["answers"] = answers[qid]
        if outcomes.get(qid):
            papers[paper][qid]["outcome"] = outcomes[qid]
        if graphs.get(qid):
            papers[paper][qid]["graphs"] = graphs[qid]
        # "Another way": an idea that gives a different route through this question.
        alts = [{"idea": i["slug"], "name": i["name"], "how": alt["how"]}
                for i in ideas for alt in i.get("alternatives", []) if alt["question"] == qid]
        if alts:
            papers[paper][qid]["alternatives"] = alts

    os.makedirs(OUT_DIR, exist_ok=True)
    for paper, solutions in papers.items():
        with open(os.path.join(OUT_DIR, f"{paper}.json"), "w", encoding="utf-8") as f:
            json.dump(solutions, f, ensure_ascii=False, separators=(",", ":"))
    # "examiners" says the paper file has the examiners' points, so the page can offer
    # them before loading it (2023 on, there is no report page to go by).
    # "ideas" and "uses" are the ideas the question is built around and uses along the way.
    index = {}
    for qid, e in sorted(entries.items()):
        index[qid] = {"difficulty": e["difficulty"], "parts": part_labels(e["solution"])}
        if examiners.get(qid):
            index[qid]["examiners"] = True
        if graphs.get(qid):
            index[qid]["graphs"] = True   # for the "graph" search and the Graphs browse row
        tagged = question_ideas.get(qid, {})
        if tagged.get("key"):
            index[qid]["ideas"] = tagged["key"]
        if tagged.get("uses"):
            index[qid]["uses"] = tagged["uses"]
    with open(os.path.join(ROOT, "data", "solution_index.json"), "w", encoding="utf-8") as f:
        json.dump(index, f, separators=(",", ":"))
    # Each question's summary and keywords without its full text: what the list and most
    # searches need, loaded first; the full text (data/question_text.json) loads after.
    texts = {k: v for k, v in load("question_text.json").items() if not k.startswith("_")}
    with open(os.path.join(ROOT, "data", "question_summaries.json"), "w", encoding="utf-8") as f:
        json.dump({k: {x: v[x] for x in ("summary", "keywords") if x in v} for k, v in texts.items()},
                  f, ensure_ascii=False, separators=(",", ":"))
    # The ideas without their explanations, which only an idea's own page needs.
    with open(os.path.join(ROOT, "data", "ideas_index.json"), "w", encoding="utf-8") as f:
        json.dump([{k: i[k] for k in ("slug", "name", "stage", "area", "blurb", "before")} for i in ideas],
                  f, ensure_ascii=False, separators=(",", ":"))
    print(f"wrote {len(entries)} solutions in {len(papers)} paper files, solution_index.json, "
          "ideas_index.json and question_summaries.json")


if __name__ == "__main__":
    main()
