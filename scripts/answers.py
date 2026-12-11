"""
The final answer of each part of each worked solution, so a student can check their
result before reading the working: data/answers.json.

    {"2021-S2-Q8": {"iii": "$T_0 = \\mathrm{e} - 1$; $T_1 = 3 - \\mathrm{e}$"}, ...}

Keyed by the solution's part labels ("all" for a solution in one part, as in
data/marking.json). A part with no answer ("show that" parts and proofs) is left out.

The answers were drafted by Claude Haiku from data/solutions_generated.json. This
script keeps only those it can check against the solution itself, so the answer and
the working cannot disagree:

- each piece of maths in the answer appears in that part of the solution (spacing,
  \\dfrac, \\left and alignment marks aside); an answer with no maths must appear in
  the part's text word for word;
- the part exists, and the answer is short (an answer, not working);
- the answer is not given in the question (data/question_text.json): when all of its
  maths is already there, the part was a "show that" and has nothing to check;
- every piece of maths renders in KaTeX 0.16.11, as on the site (needs node and
  KATEX_DIR set to a folder with node_modules/katex; skipped with a warning without).

    python3 scripts/answers.py drafts1.json drafts2.json ...   # check drafts, write the file
    python3 scripts/answers.py                                  # check the file as it is
"""

import json
import os
import re
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from split_solutions import PART  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "answers.json")
MATHS = re.compile(r"\$\$(.+?)\$\$|\$(.+?)\$", re.S)
MAX_LENGTH = 160
ABOUT = ("For each part of each worked solution (data/solutions_generated.json) with a real "
         "result (a value, a condition, a count, a sketch's key features), its final answer, "
         "drafted by Claude Haiku and kept only if every piece of its maths appears in that "
         "part of the solution, is not already given in the question, and renders in KaTeX (scripts/answers.py). Keyed by the "
         "solution's part labels, \"all\" for a solution in one part; parts with no answer "
         "(\"show that\" parts and proofs) are left out.")


def part_texts(solution):
    """Each part's paragraphs joined, as splitParts in js/views/solution.js cuts them."""
    lead, parts = [], {}
    order = []
    for para in (p.strip() for p in re.split(r"\n\s*\n", solution) if p.strip()):
        m = PART.match(para)
        if m and (not order or order[-1] != m.group(1)):
            order.append(m.group(1))
        if order:
            parts.setdefault(order[-1], []).append(para)
        else:
            lead.append(para)
    if len(order) < 2:
        return {"all": "\n\n".join(lead + [p for k in order for p in parts[k]])}
    return {k: "\n\n".join(v) for k, v in parts.items()}


def squash(tex):
    """Maths with the differences that do not change it taken out."""
    tex = re.sub(r"\\(?:displaystyle|textstyle|left|right|bigl|bigr|Bigl|Bigr|big|Big)\b", "", tex)
    tex = re.sub(r"\\[dt]frac", r"\\frac", tex)
    # LaTeX's short forms: \frac79 is \frac{7}{9}, \sqrt3 is \sqrt{3}.
    tex = re.sub(r"\\frac\s*(\d)\s*(\d)", r"\\frac{\1}{\2}", tex)
    tex = re.sub(r"\\frac\s*\{([^{}]*)\}\s*(\d)", r"\\frac{\1}{\2}", tex)
    tex = re.sub(r"\\sqrt\s*(\d)", r"\\sqrt{\1}", tex)
    tex = re.sub(r"\\[,;:! ]|&|\\\\|\\quad|\\qquad|\\text\{\s*\}", "", tex)
    return re.sub(r"\s+", "", tex)


def maths_in(text):
    return [a or b for a, b in MATHS.findall(text)]


def problem(answer, part_text, question_text=""):
    """Why this answer cannot be kept, or None."""
    if not isinstance(answer, str) or not answer.strip():
        return "empty"
    if len(answer) > MAX_LENGTH:
        return "too long"
    if answer.replace("$$", "").count("$") % 2:
        return "unbalanced $"
    pieces = maths_in(answer)
    if not pieces:
        words = re.sub(r"\s+", " ", answer.strip().rstrip(".")).lower()
        return None if words in re.sub(r"\s+", " ", part_text).lower() else "words not in the solution"
    segments = [squash(m) for m in maths_in(part_text)]
    for piece in pieces:
        if not found(piece, segments):
            return f"not in the solution: {piece}"
    given = [squash(m) for m in maths_in(question_text)]
    if all(found(piece, given) for piece in pieces):
        return "given in the question"
    return None


RELATION = re.compile(r"=|<|>|\\[lg]eq(?:slant)?\b|\\[lg]e\b|\\neq?\b|\\approx\b")


def found(piece, segments):
    """Whether this maths is in one of the segments: as it is, or, for an equation or
    inequality, with each side in the same segment in order, so "T_0 = e - 1" is found in
    "T_0 = \\int_0^1 e^t dt = e - 1" (a chain the answer shortens), but no side is invented."""
    whole = squash(piece)
    if any(whole in s for s in segments):
        return True
    sides = [squash(x) for x in RELATION.split(piece)]
    if len(sides) < 2 or not all(sides):
        return False
    for s in segments:
        at = 0
        for side in sides:
            at = s.find(side, at)
            if at < 0:
                break
            at += len(side)
        else:
            return True
    return False


RENDER = """
const katex = require(process.env.KATEX_DIR + "/node_modules/katex");
const bad = [];
for (const tex of JSON.parse(require("fs").readFileSync(0, "utf8"))) {
  try { katex.renderToString(tex, { throwOnError: true }); } catch (e) { bad.push(tex); }
}
console.log(JSON.stringify(bad));
"""


def unrenderable(pieces):
    """The pieces KaTeX cannot render, or None if it could not be run."""
    if not os.environ.get("KATEX_DIR"):
        return None
    out = subprocess.run(["node", "-e", RENDER], input=json.dumps(pieces), capture_output=True,
                         text=True, check=True)
    return set(json.loads(out.stdout))


def main(paths):
    with open(os.path.join(ROOT, "data", "solutions_generated.json"), encoding="utf-8") as f:
        solutions = {k: v["solution"] for k, v in json.load(f).items() if not k.startswith("_")}
    with open(os.path.join(ROOT, "data", "question_text.json"), encoding="utf-8") as f:
        questions = {k: v.get("text", "") for k, v in json.load(f).items() if not k.startswith("_")}
    drafts = {}
    sources = paths or [OUT]
    for path in sources:
        with open(path, encoding="utf-8") as f:
            drafts.update({k: v for k, v in json.load(f).items() if not k.startswith("_")})

    kept, dropped = {}, []
    for qid in sorted(drafts):
        if qid not in solutions:
            dropped.append((qid, "-", "no such question"))
            continue
        texts = part_texts(solutions[qid])
        for label, answer in (drafts[qid] or {}).items():
            if answer is None:
                continue
            why = "no such part" if label not in texts else problem(answer, texts[label], questions.get(qid, ""))
            if why:
                dropped.append((qid, label, why))
            else:
                kept.setdefault(qid, {})[label] = answer.strip()

    bad = unrenderable(sorted({p for parts in kept.values() for a in parts.values() for p in maths_in(a)}))
    if bad is None:
        print("KATEX_DIR not set: did not check that the maths renders")
    else:
        for qid, parts in list(kept.items()):
            for label, answer in list(parts.items()):
                if any(p in bad for p in maths_in(answer)):
                    dropped.append((qid, label, "does not render"))
                    del parts[label]
            if not parts:
                del kept[qid]

    order = lambda k: (k[:7], int(k.split("Q")[1]))  # noqa: E731
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump({"_about": ABOUT, **{k: kept[k] for k in sorted(kept, key=order)}},
                  f, ensure_ascii=False, indent=1)
    total = sum(len(v) for v in kept.values())
    print(f"kept {total} answers for {len(kept)} of {len(solutions)} questions; dropped {len(dropped)}")
    for qid, label, why in dropped:
        print(f"  dropped {qid} ({label}): {why}")


if __name__ == "__main__":
    main(sys.argv[1:])
