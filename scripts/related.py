"""
Similar questions for each question, written to data/related.json.

Questions are compared by the words they use: their one-line summary and its
hidden keywords (counted double, since they name the mathematics), the ideas it is built
around (data/question_ideas.json, counted strongly) and the prose of the question, plus
their topics. Each word is weighted by how rare it is across all questions
(TF-IDF), so sharing "Laplace" counts for much more than sharing "show". Maths
inside $...$ only contributes the names of functions and operators (sin, cosh,
integral, sum), never letters or numbers.

Matches only come from the same section of the papers: pure (questions 1 to 8),
mechanics or probability. The section comes from the question number, which is
how every STEP paper is laid out, and is far more reliable than the automatic
topic tags; without it, a mechanics question about stacked cubes matched a
number theory question about sums of cubes. Pairs of adjacent words in the
summaries ("reduction formula", "inclined plane") also count, so a shared
technique outweighs a shared single word.

For each question it keeps the four best matches, leaving out the same paper
(already linked from the page), taking at most one per year, and preferring
papers within one of each other (a Paper I question mostly suggests I and II).

    python3 scripts/related.py
"""

import json
import math
import os
import re
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEXT = os.path.join(ROOT, "data", "question_text.json")
TAGS = os.path.join(ROOT, "data", "question_tags.json")
TOPICS = os.path.join(ROOT, "data", "topics.json")
QUESTIONS = os.path.join(ROOT, "data", "questions.json")
OUT = os.path.join(ROOT, "data", "related.json")

HOW_MANY = 4

STOP = set("""
a about above after again against all also an and any are as at be because been
before being below between both but by can could did do does doing down during each
few for from further had has have having here how i if in into is it its itself
just let may more most must no nor not now of off on once only or other our out
over own same shall should show so some such than that the their them then there
these they this those through to too under until up upon use using very was we
were what when where whether which while who whom why will with would you your
hence deduce find prove given write state explain obtain verify determine
consider suppose assume value values result results case cases part parts first
second third following form note answer show shows shown way where whose whereas
one two three four five six real number numbers positive negative integer integers
constant constants non zero greater less equal least exactly possible
""".split())

# Function and operator names worth keeping from inside the maths, and the
# word each one counts as.
FUNCTIONS = ["sin", "cos", "tan", "sec", "cosec", "csc", "cot", "sinh", "cosh", "tanh",
             "arcsin", "arccos", "arctan", "artanh", "arsinh", "arcosh", "ln", "log", "exp"]
MATHS_WORDS = {f: f for f in FUNCTIONS} | {
    "int": "integral", "sum": "sum", "prod": "product", "lim": "limit",
    "binom": "binomial", "infty": "infinity", "sqrt": "root", "det": "determinant",
}

MATHS = re.compile(r"\$\$[\s\S]+?\$\$|\$[^$]+?\$")


def stem(word):
    """Very light: plurals to singular, so "matrices" and "matrix" agree."""
    for end, new in (("ices", "ix"), ("ies", "y"), ("sses", "ss"), ("es", "e"), ("s", "")):
        if word.endswith(end) and len(word) - len(end) >= 3 and not word.endswith("ss"):
            return word[: -len(end)] + new
    return word


def prose_words(text):
    text = re.sub(r"\\(textit|textbf|emph|text)\{([^{}]*)\}", r"\2", text)
    words = re.findall(r"[a-zà-ÿ]+", text.lower())
    return [stem(w) for w in words if len(w) >= 3 and w not in STOP]


def maths_words(text):
    out = []
    for m in MATHS.finditer(text):
        for cmd in re.findall(r"\\([a-zA-Z]+)", m.group(0)):
            if cmd in MATHS_WORDS:
                out.append("∫" + MATHS_WORDS[cmd])   # marked, so "sum" in maths ≠ "sum" in prose
    return out


def section(number, paper_size):
    """Pure, mechanics or probability, from the question's place in its paper:
    1-8 pure, then 3 mechanics and 2 probability (13 questions, up to 2018),
    or 2 and 2 (12 questions, from 2019)."""
    if number <= 8:
        return "pure"
    mechanics = 3 if paper_size >= 13 else 2
    return "mechanics" if number <= 8 + mechanics else "probability"


def summary_pairs(summary):
    """Adjacent pairs of words in the summary, within one part (split at ';')."""
    pairs = []
    for part in re.split(r"[;:,]", summary):
        words = prose_words(part)
        pairs += [f"{a} {b}" for a, b in zip(words, words[1:])]
    return pairs


def features(entry, topics, ideas):
    words = Counter()
    # The summary says what is asked; the hidden keywords name the methods, which
    # the summary leaves out so as not to give them away. Both say what the
    # question is about, so both count double.
    about = "; ".join([entry["summary"], *entry.get("keywords", [])])
    for w in prose_words(about):
        words[w] += 2
    for pair in summary_pairs(about):
        words[pair] += 2
    prose = MATHS.sub(" ", entry["text"])
    for w in prose_words(prose):
        words[w] += 1
    for w in maths_words(entry["text"]):
        words[w] += 0.5
    for t in topics:
        words["topic:" + t] += 3
    # The ideas a question is built around (data/question_ideas.json) say how it is
    # done, which matters most to someone looking for practice: a strong feature.
    for slug in ideas.get("key", []):
        words["idea:" + slug] += 4
    for slug in ideas.get("uses", []):
        words["idea:" + slug] += 1
    return words


def main():
    text = json.load(open(TEXT, encoding="utf-8"))
    tags_by_file = json.load(open(TAGS, encoding="utf-8"))
    topic_groups = {k: v for k, v in json.load(open(TOPICS, encoding="utf-8")).items() if not k.startswith("_")}
    topic_of = {tag: name for name, tags in topic_groups.items() for tag in tags}
    questions = json.load(open(QUESTIONS, encoding="utf-8"))
    ideas_path = os.path.join(os.path.dirname(TEXT), "question_ideas.json")
    question_ideas = json.load(open(ideas_path, encoding="utf-8")) if os.path.exists(ideas_path) else {}
    paper_size = Counter((q["year"], q["paper"]) for q in questions)

    ids, vecs, meta = [], [], {}
    for q in questions:
        qid = f"{q['year']}-S{q['paper']}-Q{q['question']}"
        if qid not in text:
            continue
        topics = sorted({topic_of[t] for t in tags_by_file.get(q["file"], []) if t in topic_of})
        ids.append(qid)
        vecs.append(features(text[qid], topics, question_ideas.get(qid, {})))
        meta[qid] = (q["year"], q["paper"], section(q["question"], paper_size[(q["year"], q["paper"])]))

    n = len(ids)
    df = Counter(w for v in vecs for w in v)
    idf = {w: math.log(n / c) for w, c in df.items()}
    weighted = []
    for v in vecs:
        wv = {w: (1 + math.log(c)) * idf[w] for w, c in v.items() if idf[w] > 0}
        norm = math.sqrt(sum(x * x for x in wv.values())) or 1
        weighted.append({w: x / norm for w, x in wv.items()})

    related = {}
    for i, a in enumerate(ids):
        year, paper, part = meta[a]
        scores = []
        for j, b in enumerate(ids):
            by, bp, bpart = meta[b]
            if (by == year and bp == paper) or bpart != part:
                continue
            va, vb = weighted[i], weighted[j]
            small, big = (va, vb) if len(va) < len(vb) else (vb, va)
            score = sum(x * big.get(w, 0) for w, x in small.items())
            if abs(bp - paper) > 1:
                score *= 0.85
            scores.append((score, b))
        scores.sort(reverse=True)
        picked, years = [], set()
        for score, b in scores:
            if meta[b][0] in years:
                continue
            picked.append(b)
            years.add(meta[b][0])
            if len(picked) == HOW_MANY:
                break
        related[a] = picked

    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(related, f, ensure_ascii=False, indent=0, sort_keys=True)
        f.write("\n")
    print(f"wrote similar questions for {len(related)} questions to {os.path.relpath(OUT, ROOT)}")


if __name__ == "__main__":
    main()
