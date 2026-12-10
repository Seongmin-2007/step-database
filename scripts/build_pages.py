"""
Write a plain HTML page for every question and every paper, so search engines
(and anyone without JavaScript) get the content straight away instead of an
empty page that JavaScript fills in.

Each page is index.html with its title, description and canonical address set,
and <main> filled with the question: its code, summary, topics, difficulty,
image, text, worked solution,
similar questions and links to the rest of its paper. The site's JavaScript
still loads on top and replaces <main> with the full interactive page, so
visitors see no difference.

The pages are named 2021-S2-Q8.html and 2021-S2.html. They are build output,
not committed (see .gitignore):

    python3 scripts/build_pages.py            # into pages/, for scripts/serve.py
    python3 scripts/build_pages.py .          # next to index.html (the deploy does this)

On the live site they sit next to index.html, where Firebase serves them at
/2021-S2-Q8 and /2021-S2 ("cleanUrls" in firebase.json) and still sends every
other address to index.html.
"""

import html
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = "https://steppaper.co.uk"
ROMAN = {1: "I", 2: "II", 3: "III"}


def load(name, default=None):
    path = os.path.join(ROOT, "data", name)
    if not os.path.exists(path):
        return default
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def qid(q):
    return f"{q['year']}-S{q['paper']}-Q{q['question']}"


def pid(q):
    return f"{q['year']}-S{q['paper']}"


def e(text):
    return html.escape(str(text), quote=True)


def readable(text):
    """Question text for a page without KaTeX: formatting commands dropped,
    the maths left as LaTeX (still searchable, and readable enough)."""
    text = re.sub(r"\\(textit|textbf|emph|text|mathrm)\{([^{}]*)\}", r"\2", text)
    return text


def page(template, title, description, path, main):
    out = template
    out = re.sub(r"<title>.*?</title>", f"<title>{e(title)}</title>", out, count=1, flags=re.S)
    out = re.sub(r'(<meta name="description" content=")[^"]*(")',
                 lambda m: m.group(1) + e(description) + m.group(2), out, count=1)
    out = re.sub(r'(<link rel="canonical" href=")[^"]*(")',
                 lambda m: m.group(1) + SITE + path + m.group(2), out, count=1)
    out, n = re.subn(r'<main id="main">.*?</main>', lambda m: f'<main id="main">\n{main}\n  </main>',
                     out, count=1, flags=re.S)
    assert n == 1, "index.html has no <main id=\"main\">"
    return out


def question_main(q, info, topics, related, by_id, paper_list, solution=None):
    parts = [f'<article class="question">',
             f'<p class="crumbs"><a href="/">All questions</a> / {q["year"]} / '
             f'<a href="/{pid(q)}">Paper {ROMAN[q["paper"]]}</a></p>',
             f'<h1 class="page__title">{qid(q)}</h1>']
    if info.get("summary"):
        parts.append(f'<p class="question__summary">{e(info["summary"])}</p>')
    if topics:
        parts.append('<p class="question__topics">' + ", ".join(
            f'<a href="/?q={e(t.lower().replace(" ", "+"))}">{e(t)}</a>' for t in topics) +
            (f' · Difficulty {solution["difficulty"]} of 5' if solution else "") + "</p>")
    alt = f"STEP {q['year']} Paper {ROMAN[q['paper']]}, Question {q['question']}"
    if info.get("summary"):
        alt += f": {info['summary']}"
    parts.append(f'<figure class="question__figure"><img src="/{e(q["file"])}" alt="{e(alt)}"></figure>')
    if info.get("text"):
        parts.append('<section class="as-text"><h2>Question as text</h2>')
        for para in re.split(r"\n\s*\n", readable(info["text"])):
            if para.strip():
                parts.append(f"<p>{e(para.strip())}</p>")
        parts.append("</section>")
    if solution:
        # Collapsed, and replaced by the part-at-a-time version once the site's JavaScript runs.
        parts.append('<section class="solution"><details><summary>Solution, written by AI</summary>')
        for para in re.split(r"\n\s*\n", readable(solution["solution"])):
            if para.strip():
                parts.append(f"<p>{e(para.strip())}</p>")
        parts.append("</details></section>")
    others = [by_id[r] for r in related.get(qid(q), []) if r in by_id]
    if others:
        parts.append('<section class="similar"><h2 class="similar__title">Similar questions</h2><ul class="similar__list">')
        for o, oinfo in others:
            summary = f' <span class="similar__summary">{e(oinfo.get("summary", ""))}</span>' if oinfo.get("summary") else ""
            parts.append(f'<li><a href="/{qid(o)}">{qid(o)}</a>{summary}</li>')
        parts.append("</ul></section>")
    parts.append(f'<p>Paper {ROMAN[q["paper"]]}, {q["year"]}: ' + " ".join(
        f"<strong>{o['question']}</strong>" if o is q else f'<a href="/{qid(o)}">{o["question"]}</a>'
        for o in paper_list) + "</p>")
    parts.append("</article>")
    return "\n".join("    " + p for p in parts)


def paper_main(year, paper, paper_list, texts):
    parts = ['<article class="paper">',
             f'<p class="crumbs"><a href="/">All questions</a> / {year}</p>',
             f'<h1 class="page__title">STEP {year} Paper {ROMAN[paper]}</h1>',
             "<ul>"]
    for q in paper_list:
        summary = texts.get(qid(q), {}).get("summary", "")
        parts.append(f'<li><a href="/{qid(q)}">{qid(q)}</a> {e(summary)}</li>')
    parts += ["</ul>", "</article>"]
    return "\n".join("    " + p for p in parts)


def main():
    out_dir = os.path.join(ROOT, sys.argv[1]) if len(sys.argv) > 1 else os.path.join(ROOT, "pages")
    with open(os.path.join(ROOT, "index.html"), encoding="utf-8") as f:
        template = f.read()
    questions = load("questions.json")
    texts = load("question_text.json", {})
    related = load("related.json", {})
    tags_by_file = load("question_tags.json", {})
    solutions = load("solutions_generated.json", {})
    topic_groups = {k: v for k, v in load("topics.json", {}).items() if not k.startswith("_")}
    topic_of = {tag: name for name, tags in topic_groups.items() for tag in tags}
    order = list(topic_groups)

    by_id = {qid(q): (q, texts.get(qid(q), {})) for q in questions}
    papers = {}
    for q in questions:
        papers.setdefault((q["year"], q["paper"]), []).append(q)
    for lst in papers.values():
        lst.sort(key=lambda q: q["question"])

    os.makedirs(out_dir, exist_ok=True)
    written = 0
    for q in questions:
        info = texts.get(qid(q), {})
        topics = sorted({topic_of[t] for t in tags_by_file.get(q["file"], []) if t in topic_of}, key=order.index)
        name = f"STEP {q['year']} Paper {ROMAN[q['paper']]}, Question {q['question']}"
        title = f"{name} ({qid(q)}) · STEP Questions"
        description = f"{name}: {info['summary']}" if info.get("summary") else f"{name}."
        main_html = question_main(q, info, topics, related, by_id, papers[(q["year"], q["paper"])],
                                  solutions.get(qid(q)))
        with open(os.path.join(out_dir, f"{qid(q)}.html"), "w", encoding="utf-8") as f:
            f.write(page(template, title, description, f"/{qid(q)}", main_html))
        written += 1

    for (year, paper), lst in sorted(papers.items()):
        name = f"STEP {year} Paper {ROMAN[paper]}"
        description = f"All {len(lst)} questions of {name}, each with a one-line summary."
        with open(os.path.join(out_dir, f"{year}-S{paper}.html"), "w", encoding="utf-8") as f:
            f.write(page(template, f"{name} · STEP Questions", description, f"/{year}-S{paper}",
                         paper_main(year, paper, lst, texts)))
        written += 1

    print(f"wrote {written} pages to {os.path.relpath(out_dir, ROOT) or '.'}")


if __name__ == "__main__":
    main()
