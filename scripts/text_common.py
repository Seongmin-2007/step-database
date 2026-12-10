"""
What the two extraction scripts share: the prompt, the output file, and a
check that a transcription will display properly on the site.

    scripts/extract_text_claude.py   Claude Haiku, through the Batch API (half price)
    scripts/extract_text.py          Gemini, one request at a time
"""

import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
QUESTIONS_FILE = os.path.join(ROOT, "data", "questions.json")
OUTPUT_FILE = os.path.join(ROOT, "data", "question_text.json")

PROMPT = r"""This image is one question from a STEP mathematics exam paper.

Return JSON with two fields, "text" and "summary".

"text": the complete question, transcribed exactly.
- Keep every word. Do not solve, shorten, explain or correct anything.
- Put ALL mathematics inside dollar signs, however small: single letters ($x$, $n$),
  functions ($\mathrm{f}(x)$), numbers that are part of maths ($n = 2$), inequalities
  ($0 < x < 2\pi$). Inline maths is $...$; equations displayed on their own line are $$...$$.
  Never write a LaTeX command, ^, _, <=, >= or a Greek letter outside dollar signs.
- Use \leqslant and \geqslant for the slanted inequality signs the papers use.
- If an equation is labelled, e.g. (*) or (1), put the label inside the displayed maths
  with \tag: $$ab + cd \geqslant bc + ad \tag{*}$$
  When the text later refers to it, write (*) as plain text.
- For words in italics or bold outside the maths, use \textit{...} or \textbf{...}.
  Use no other text-mode LaTeX: no \begin{...}, \item, \\, \[ \] or \( \).
- Keep the question number and part labels such as (i), (ii), (a) as plain text at the
  start of their paragraph.
- Separate paragraphs and parts with a blank line.
- If there is a diagram, describe it in one sentence in square brackets,
  e.g. [Diagram: a particle on a smooth plane inclined at angle $\alpha$.]

"summary": one line of at most 100 characters saying what the question is about,
for someone scanning a list of questions.
- Plain text, no LaTeX and no dollar signs. Unicode symbols are fine (∫, √, ≤, π, ⁿ).
- Start with the substance, e.g. "Integrals Tₙ of tⁿ(1−t)ⁿeᵗ/n!; recurrence and a limit equal to e".
- Do not start with "This question" or "The question".
"""

# JSON Schema for the answer (both APIs accept this shape).
SCHEMA = {
    "type": "object",
    "properties": {
        "text": {"type": "string"},
        "summary": {"type": "string"},
    },
    "required": ["text", "summary"],
    "additionalProperties": False,
}

MATHS = re.compile(r"\$\$[\s\S]+?\$\$|\$[^$]+?\$")
ALLOWED_MARKUP = re.compile(r"\\(textit|textbf|emph)\{[^{}]*\}")


def problems(entry):
    """
    Reasons this transcription won't display properly, or [] if it looks fine.
    Catches maths written outside dollar signs, which the site can't repair.
    """
    text, summary = entry.get("text", ""), entry.get("summary", "")
    found = []
    if not text.strip() or not summary.strip():
        found.append("empty text or summary")
    if text.replace("$$", "").count("$") % 2:
        found.append("unbalanced $ signs")
    outside = ALLOWED_MARKUP.sub("", MATHS.sub(" ", text))
    outside = re.sub(r"\[Diagram:[^\]]*\]", " ", outside)
    command = re.search(r"\\[A-Za-z]+", outside)
    if command:
        found.append(f"LaTeX outside maths: {command.group(0)}")
    if re.search(r"\w\^|\w_\{|<=|>=|[α-ωΑ-Ω]", outside):
        found.append("maths outside dollar signs")
    if "$" in summary or re.search(r"\\[A-Za-z]+", summary):
        found.append("LaTeX in the summary")
    return found


def question_id(q):
    return f"{q['year']}-S{q['paper']}-Q{q['question']}"


def sort_key(qid):
    year, paper, number = qid.split("-")
    return (int(year), int(paper[1:]), int(number[1:]))


def load_questions():
    with open(QUESTIONS_FILE) as f:
        return json.load(f)


def load_results():
    if os.path.exists(OUTPUT_FILE):
        with open(OUTPUT_FILE) as f:
            return json.load(f)
    return {}


def save_results(results):
    ordered = dict(sorted(results.items(), key=lambda kv: sort_key(kv[0])))
    tmp = OUTPUT_FILE + ".tmp"
    with open(tmp, "w") as f:
        json.dump(ordered, f, indent=2, ensure_ascii=False)
        f.write("\n")
    os.replace(tmp, OUTPUT_FILE)  # never leave a half-written file


def clean(data):
    """The model's JSON answer, tidied: text trimmed, summary on one line."""
    return {"text": data["text"].strip(), "summary": " ".join(data["summary"].split())}
