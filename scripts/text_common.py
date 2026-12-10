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

# A model sometimes writes a LaTeX command in its JSON without doubling the
# backslash, so the JSON reader turns "\frac" into a form feed and "rac", "\theta"
# into a tab and "heta", and so on. Each such character, and the backslash-letter
# it came from:
EATEN = {"\x0c": "\\f", "\x08": "\\b", "\t": "\\t", "\r": "\\r", "\x0b": "\\v", "\x07": "\\a"}
# "\n" becomes a real line break. Inside maths, a line break straight before one
# of these words was a command: "\neq", "\nu", "\not", "\nabla", "\neg", "\ne";
# before "leqslant"/"geqslant" it was a stray "n" in front of "\leqslant".
NEWLINE_BEFORE = re.compile(r"\n(leqslant|geqslant|eq|u|ot|abla|eg|e)(?![A-Za-z])")
# Slanted inequality signs that arrived garbled (U+2A7D/E shifted down by 0x27EC).
GARBLED = {"ʑ": r"\leqslant ", "ʒ": r"\geqslant "}


INLINE_LIMITS = re.compile(r"\\(sum|prod)(?!\\limits)(?=\s*[_^])")


DOUBLED = re.compile(r"(?<!\\)\\\\([A-Za-z]+)")


# \tag{...} is set as text, so a command inside it shows as its raw name.
TAG_SYMBOLS = {r"\star": "★", r"\bigstar": "★", r"\ast": "*", r"\dagger": "†", r"\ddagger": "‡"}
TAG = re.compile(r"\\tag(\*?)\{([^{}]*)\}")


def _tag(m):
    inner = m.group(2)
    for command, char in TAG_SYMBOLS.items():
        inner = inner.replace(command, char)
    return f"\\tag{m.group(1)}{{{inner}}}"


def repair(text):
    """Undo the damage above and set inline limits as the papers do. Safe to rerun."""
    for char, command in EATEN.items():
        text = text.replace(char, command)

    def in_maths(m):
        maths = NEWLINE_BEFORE.sub(
            lambda n: "\\" + n.group(1) if n.group(1).endswith("slant") else "\\n" + n.group(1),
            m.group(0))
        for char, command in GARBLED.items():
            maths = maths.replace(char, command)
        # A command written with a doubled backslash ("\\\\theta") draws a line
        # break and the word "theta". Outside a cases/aligned block a line break
        # means nothing, so it was always meant to be one backslash.
        if "\\begin{" not in maths:
            maths = DOUBLED.sub(r"\\\1", maths)
        # STEP papers set a sum's or product's limits above and below the sign
        # even in running text; inline TeX would put them beside it.
        if not maths.startswith("$$"):
            maths = INLINE_LIMITS.sub(r"\\\1\\limits", maths)
        return maths

    return TAG.sub(_tag, MATHS.sub(in_maths, text))


# Long command names a model sometimes invents ("\\thickslantcurlycurlyeq"); real
# ones this long are rare, so anything not listed here is reported.
LONG_COMMANDS_OK = {"blacktriangleright", "blacktriangleleft", "overrightarrow", "overleftarrow",
                    "leftrightarrow", "Leftrightarrow", "longrightarrow", "Longrightarrow",
                    "displaystyle", "scriptstyle", "underbrace", "overbrace", "operatorname",
                    "textstyle", "varepsilon", "mathbb"}

# Words a transcription never contains but a model "thinking aloud" does.
CHATTER = re.compile(r"\bwait,? no\b|\bactually,? (it|that|this)\b|\blet me\b|\bhmm\b", re.I)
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
    if re.search(r"[\x00-\x08\x0b-\x1f]", text) or any(ch in text for ch in GARBLED):
        found.append("damaged LaTeX (a command's backslash was lost)")
    invented = [c for c in re.findall(r"\\([A-Za-z]{12,})", text) if c not in LONG_COMMANDS_OK]
    if invented:
        found.append(f"a LaTeX command that doesn't exist: \\{invented[0]}")
    if any(DOUBLED.search(m.group(0)) and "\\begin{" not in m.group(0) for m in MATHS.finditer(text)):
        found.append("a command written with a doubled backslash")
    if CHATTER.search(text):
        found.append("the model's own working in the text")
    return found


# The one-line summaries shown in the table, all written to one style:
# at most 90 characters; what the question is about (topic, object, method), not
# the results it asks you to prove; maths in Unicode (x², √, tₙ, ≤), never TeX or
# ASCII (^, _, sqrt, <=); British spelling; no full stop.
SUMMARY_MAX = 90
ASCII_MATHS = re.compile(r"\^|_|\bsqrt\b|<=|>=|->|\*\*|\bpi\b|\blambda\b|\btheta\b|\balpha\b")
AMERICAN = re.compile(r"\b\w*(yz|yzing|yzed|izing|ization|ized|izes|ize)\b|\bcolor|\bcenter", re.I)
OPENERS = re.compile(r"^(this|the) question|^(show|prove|find)\b", re.I)


def summary_problems(summary):
    """Ways a summary breaks the house style, or [] if it follows it."""
    found = []
    if len(summary) > SUMMARY_MAX:
        found.append(f"summary longer than {SUMMARY_MAX} characters ({len(summary)})")
    if ASCII_MATHS.search(summary):
        found.append("ASCII maths in the summary (use x², √, tₙ, ≤)")
    if AMERICAN.search(summary) and not re.search(r"\b(size|prize|seize)s?\b", summary, re.I):
        found.append("American spelling in the summary")
    if OPENERS.search(summary):
        found.append("summary starts with 'The question' or an instruction")
    if summary.rstrip().endswith("."):
        found.append("summary ends with a full stop")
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
    return {"text": repair(data["text"]).strip(), "summary": " ".join(data["summary"].split())}
