"""
Write a plain HTML page for every question and every paper, so search engines
(and anyone without JavaScript) get the content straight away instead of an
empty page that JavaScript fills in.

Each page is index.html with its title, description and canonical address set,
and <main> filled with the question: its code, summary, topics,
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


def slug(name):
    """As slugOf in js/questions.js: "Algebra and polynomials" → "algebra-polynomials"."""
    return re.sub(r"[^a-z0-9]+", "-", name.lower().replace(" and ", " "))


def search_name(year, paper):
    """As searchName in js/questions.js: "STEP 2 2021", how people search for it."""
    return f"STEP {paper} {year}"


def e(text):
    return html.escape(str(text), quote=True)


def readable(text):
    """Question text for a page without KaTeX: formatting commands dropped,
    the maths left as LaTeX (still searchable, and readable enough)."""
    text = re.sub(r"\\(textit|textbf|emph|text|mathrm)\{([^{}]*)\}", r"\2", text)
    return text


def page(template, title, description, path, main, image=None):
    out = template
    # Link previews: the same title, description and address, and the question's image if any.
    # (The home page passes no title and keeps index.html's own.)
    if title:
        out = re.sub(r'(<meta property="og:title" content=")[^"]*(")',
                     lambda m: m.group(1) + e(title.replace(" · STEP Questions", "")) + m.group(2), out, count=1)
        out = re.sub(r'(<meta property="og:description" content=")[^"]*(")',
                     lambda m: m.group(1) + e(description) + m.group(2), out, count=1)
        out = re.sub(r'(<meta property="og:url" content=")[^"]*(")',
                     lambda m: m.group(1) + SITE + path + m.group(2), out, count=1)
    if image:
        out = out.replace('<meta name="twitter:card" content="summary">',
                          f'<meta name="twitter:card" content="summary_large_image">\n'
                          f'  <meta property="og:image" content="{SITE}/{e(image)}">\n'
                          f'  <meta property="og:image:alt" content="{e(title.split(" (")[0])}">', 1)
    out = re.sub(r"<title>.*?</title>", f"<title>{e(title)}</title>", out, count=1, flags=re.S)
    out = re.sub(r'(<meta name="description" content=")[^"]*(")',
                 lambda m: m.group(1) + e(description) + m.group(2), out, count=1)
    out = re.sub(r'(<link rel="canonical" href=")[^"]*(")',
                 lambda m: m.group(1) + SITE + path + m.group(2), out, count=1)
    out, n = re.subn(r'<main id="main">.*?</main>', lambda m: f'<main id="main">\n{main}\n  </main>',
                     out, count=1, flags=re.S)
    assert n == 1, "index.html has no <main id=\"main\">"
    return out


def question_main(q, info, topics, related, by_id, paper_list, solution=None, examiners=None):
    parts = [f'<article class="question">',
             f'<p class="crumbs"><a href="/">All questions</a> / {q["year"]} / '
             f'<a href="/{pid(q)}">Paper {ROMAN[q["paper"]]}</a></p>',
             f'<h1 class="page__title">{qid(q)}</h1>']
    if info.get("summary"):
        parts.append(f'<p class="question__summary">{e(info["summary"])}</p>')
    if topics:
        parts.append('<p class="question__topics">' + ", ".join(
            f'<a href="/topics/{slug(t)}">{e(t)}</a>' for t in topics) + "</p>")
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
    if examiners:
        parts.append('<details class="examiners"><summary>What the examiners said</summary><ul class="examiners__points">')
        parts += [f"<li>{e(readable(point))}</li>" for point in examiners]
        parts.append("</ul></details>")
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


def topic_main(topic, entries, solutions):
    years = [q["year"] for q, _ in entries]
    parts = ['<article class="topic">',
             '<p class="crumbs"><a href="/">All questions</a> / <a href="/topics">Topics</a></p>',
             f'<h1 class="page__title">{e(topic)}</h1>',
             f'<p class="topic__intro">All {len(entries)} STEP questions on {e(topic.lower())} '
             f'from {min(years)} to {max(years)}, newest first.</p>', "<ul>"]
    for q, info in entries:
        parts.append(f'<li><a href="/{qid(q)}">{qid(q)}</a> {e(info.get("summary", ""))}</li>')
    parts += ["</ul>", "</article>"]
    return "\n".join("    " + p for p in parts)


def topics_main(counts):
    parts = ['<article>', '<p class="crumbs"><a href="/">All questions</a></p>',
             '<h1 class="page__title">Topics</h1>', '<ul class="topics">']
    parts += [f'<li><a href="/topics/{slug(t)}">{e(t)}</a> <span class="topics__count">{n} questions</span></li>'
              for t, n in counts if n]
    parts += ["</ul>", "</article>"]
    return "\n".join("    " + p for p in parts)


OCR_STEP_PAGE = "https://www.ocr.org.uk/students/step-mathematics/"


def past_papers_main(papers):
    """/past-papers, as showPastPapers in js/views/papers.js."""
    years = sorted({y for y, _ in papers}, reverse=True)
    parts = ['<article class="papers">', '<p class="crumbs"><a href="/">All questions</a> / Past papers</p>',
             '<h1 class="page__title">STEP past papers</h1>',
             f"<p>Every STEP Mathematics paper from {years[-1]} to {years[0]}. Each paper's page has all its "
             "questions with worked solutions, what the examiners said about each one, the official examiners' "
             "report and mark scheme, and the grade boundaries. STEP 1 was last set in 2019.</p>",
             '<table class="papers__table">', "<tr><th>Year</th><th>STEP 1</th><th>STEP 2</th><th>STEP 3</th></tr>"]
    for y in years:
        cells = "".join(f'<td><a href="/{y}-S{p}">Paper {ROMAN[p]}</a></td>' if (y, p) in papers else "<td>–</td>"
                        for p in (1, 2, 3))
        parts.append(f"<tr><td>{y}</td>{cells}</tr>")
    parts += ["</table>",
              f'<p class="papers__note">The question papers themselves are published by <a href="{OCR_STEP_PAGE}">OCR</a>. '
              'See also the <a href="/grade-boundaries">grade boundaries</a> for every year, and the '
              '<a href="/ideas">ideas</a> the questions are built on.</p>', "</article>"]
    return "\n".join("    " + p for p in parts)


def boundaries_main(papers, links):
    """/grade-boundaries, as showBoundaries in js/views/papers.js."""
    parts = ['<article class="papers">', '<p class="crumbs"><a href="/">All questions</a> / Grade boundaries</p>',
             '<h1 class="page__title">STEP grade boundaries</h1>',
             "<p>The lowest mark out of 120 for each grade: your best six answers count, each out of 20. "
             "S (Outstanding) is the top grade, then 1, 2 and 3. A typical Cambridge maths offer asks for grade 1 "
             "in both STEP 2 and STEP 3. Boundaries for 2017 and 2018 were not published with the reports.</p>"]
    for p in (2, 3, 1):
        rows = [(y, links.get(f"{y}-S{p}", {}).get("boundaries")) for y in sorted({y for y, q in papers if q == p}, reverse=True)]
        rows = [(y, b) for y, b in rows if b]
        if not rows:
            continue
        parts += [f"<h2>STEP {p}</h2>", '<table class="papers__table">',
                  "<tr><th>Year</th>" + "".join(f"<th>{g}</th>" for g in "S123") + "</tr>"]
        parts += [f'<tr><td><a href="/{y}-S{p}">{y}</a></td>' + "".join(f"<td>{b[g]}</td>" for g in "S123") + "</tr>"
                  for y, b in rows]
        parts.append("</table>")
        ones = [b["1"] for y, b in rows if y >= 2019]
        if len(ones) > 1:
            parts.append(f'<p class="papers__note">Since 2019 a 1 in STEP {p} has needed between {min(ones)} and {max(ones)}.</p>')
    parts += ['<p class="papers__note">From the examiners\' reports up to 2016 and OCR\'s explanation of results from '
              f'2019, linked on each paper\'s page. Official information: <a href="{OCR_STEP_PAGE}">OCR</a>.</p>',
              "</article>"]
    return "\n".join("    " + p for p in parts)


def paper_title(year, paper, count, official):
    """As paperTitle in js/views/paper.js: "STEP 2 2021 Paper: Questions and Solutions"."""
    has = [x for x, ok in (("the examiners' report", official.get("links", {}).get("Examiners' report") or official.get("ocr_zip")),
                           ("mark scheme", official.get("links", {}).get("Mark scheme") or official.get("ocr_zip")),
                           ("grade boundaries", official.get("boundaries"))) if ok]
    return (f"{search_name(year, paper)} Paper: Questions and Solutions · STEP Questions",
            f"All {count} questions of {search_name(year, paper)} (Paper {ROMAN[paper]}) with worked solutions"
            + (", " + ", ".join(has[:-1]) + (" and " if len(has) > 1 else "") + has[-1] if has else "") + ".")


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


def home_main(papers, texts, topics):
    """The home page as plain HTML: every question with its summary, newest first,
    grouped by year and paper. The app replaces it with the searchable list as soon
    as it has loaded, so this is for search engines, link previews, and anyone whose
    JavaScript fails; it is the same content, not a different page for crawlers."""
    years = sorted({y for y, _ in papers})
    count = sum(len(lst) for lst in papers.values())
    parts = ['<article class="home">',
             f'<h1 class="page__title">Every STEP maths question, {years[0]} to {years[-1]}</h1>',
             f'<p>All {count} questions from STEP 1, 2 and 3, each with a worked solution, what the '
             f'examiners said, and similar questions to try next. By topic: ' +
             ", ".join(f'<a href="/topics/{slug(t)}">{e(t)}</a>' for t, n in topics if n) + ".</p>"]
    for year in reversed(years):
        parts.append(f"<h2>{year}</h2>")
        for paper in (1, 2, 3):
            lst = papers.get((year, paper))
            if not lst:
                continue
            parts.append(f'<h3><a href="/{year}-S{paper}">{search_name(year, paper)} (Paper {ROMAN[paper]})</a></h3>')
            parts.append("<ul>")
            parts += [f'<li><a href="/{qid(q)}">{qid(q)}</a> {e(texts.get(qid(q), {}).get("summary", ""))}</li>'
                      for q in lst]
            parts.append("</ul>")
    parts.append("</article>")
    return "\n".join("    " + p for p in parts)


STAGES = {1: "Foundations", 2: "Core", 3: "Harder"}


def ideas_main(ideas, counts):
    parts = ['<article class="ideas">', '<p class="crumbs"><a href="/">All questions</a></p>',
             '<h1 class="page__title">Ideas</h1>',
             '<p class="ideas__intro">The methods STEP questions are built on, in a suggested order. Each page '
             'explains the idea, shows when to use it, and lists real questions that need it.</p>']
    for stage, name in STAGES.items():
        parts += [f'<h2 class="ideas__stage">{stage}. {name}</h2>', '<ul class="ideas__list">']
        parts += [f'<li><a href="/ideas/{i["slug"]}">{e(i["name"])}</a> <span class="ideas__count">'
                  f'{counts[i["slug"]]} questions</span> <span class="ideas__blurb">{e(readable(i["blurb"]))}</span></li>'
                  for i in ideas if i["stage"] == stage]
        parts.append("</ul>")
    parts.append("</article>")
    return "\n".join("    " + p for p in parts)


def static_paras(text):
    return [f"<p>{e(readable(t.strip()))}</p>" for t in re.split(r"\n\s*\n", text) if t.strip()]


def idea_main(idea, practice, by_slug, difficulty):
    """The static /ideas/<slug>: the same parts in the same order as js/views/ideas.js."""
    parts = ['<article class="idea">',
             '<p class="crumbs"><a href="/">All questions</a> / <a href="/ideas">Ideas</a></p>',
             f'<h1 class="page__title">{e(idea["name"])}</h1>',
             f'<p class="idea__stage">Stage {idea["stage"]} · {STAGES[idea["stage"]]}</p>']
    before = [by_slug[b] for b in idea["before"] if b in by_slug]
    if before:
        parts.append("<p class=\"idea__before\">You'll want first: " + " · ".join(
            f'<a href="/ideas/{b["slug"]}">{e(b["name"])}</a>' for b in before) + "</p>")
    parts += ["<h2>The idea</h2>", *static_paras(idea["explanation"])]
    for s in idea.get("sections", []):
        parts += [f"<h2>{e(readable(s['title']))}</h2>", *static_paras(s["text"])]
        if s.get("example"):
            parts += static_paras(s["example"]["question"]) + static_paras(s["example"]["working"])
    def bullets(title, items):
        def li(c):
            html = e(readable(c))
            return "<li>" + re.sub(r"\b(\d{4}-S[123]-Q\d+)\b", r'<a href="/\1">\1</a>', html) + "</li>"
        return [f"<h2>{e(title)}</h2>", "<ul>", *[li(c) for c in items], "</ul>"]
    parts += bullets("When to reach for it", idea["cues"])
    if idea.get("step"):
        parts += bullets("How STEP uses it", idea["step"])
    parts += ["<h2>A quick example</h2>", *static_paras(idea["example"]["question"]),
              *static_paras(idea["example"]["working"])]
    ex = idea.get("step_example")
    if ex:
        parts += ["<h2>A STEP example</h2>",
                  f'<p>From <a href="/{ex["id"]}">{ex["id"]}</a>'
                  + (f', part {e(ex["part"])}' if ex.get("part") else "") + ":</p>",
                  *static_paras(ex["question"]),
                  *static_paras(ex["working"])]
    if idea.get("mistakes"):
        parts += bullets("Common mistakes", idea["mistakes"])
    parts.append("<h2>Practice</h2>")
    bands = [("To start", lambda d: d <= 2), ("Then", lambda d: d == 3), ("Harder", lambda d: d >= 4)]
    for label, test in bands:   # as js/views/ideas.js
        qs = [(q, info) for q, info in practice if test(difficulty.get(qid(q), 3))]
        if qs:
            parts += [f'<h3 class="idea__band">{label}</h3>', "<ol>",
                      *[f'<li><a href="/{qid(q)}">{qid(q)}</a> {e(info.get("summary", ""))}</li>' for q, info in qs],
                      "</ol>"]
    parts.append("</article>")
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
    examiners = load("examiners.json", {})
    links = {k: v for k, v in load("paper_links.json", {}).items() if not k.startswith("_")}
    topic_groups = {k: v for k, v in load("topics.json", {}).items() if not k.startswith("_")}
    topic_of = {tag: name for name, tags in topic_groups.items() for tag in tags}
    order = list(topic_groups)

    by_id = {qid(q): (q, texts.get(qid(q), {})) for q in questions}
    papers = {}
    for q in questions:
        papers.setdefault((q["year"], q["paper"]), []).append(q)
    for lst in papers.values():
        lst.sort(key=lambda q: q["question"])

    os.makedirs(os.path.join(out_dir, "topics"), exist_ok=True)
    os.makedirs(os.path.join(out_dir, "ideas"), exist_ok=True)
    written = 0
    by_topic = {}
    for q in questions:
        info = texts.get(qid(q), {})
        topics = sorted({topic_of[t] for t in tags_by_file.get(q["file"], []) if t in topic_of}, key=order.index)
        name = f"{search_name(q['year'], q['paper'])} Question {q['question']}"
        title = f"{name} Solution ({qid(q)}) · STEP Questions"   # as js/views/question.js
        description = (f"{name} (Paper {ROMAN[q['paper']]})" +
                       (f": {info['summary']}." if info.get("summary") else ".") +
                       (" Worked solution part by part, how the marks go, and what the examiners said."
                        if qid(q) in solutions else ""))
        main_html = question_main(q, info, topics, related, by_id, papers[(q["year"], q["paper"])],
                                  solutions.get(qid(q)), examiners.get(qid(q)))
        for t in topics:
            by_topic.setdefault(t, []).append((q, info))
        with open(os.path.join(out_dir, f"{qid(q)}.html"), "w", encoding="utf-8") as f:
            f.write(page(template, title, description, f"/{qid(q)}", main_html, image=q["file"]))
        written += 1

    for (year, paper), lst in sorted(papers.items()):
        title, description = paper_title(year, paper, len(lst), links.get(f"{year}-S{paper}", {}))
        with open(os.path.join(out_dir, f"{year}-S{paper}.html"), "w", encoding="utf-8") as f:
            f.write(page(template, title, description, f"/{year}-S{paper}",
                         paper_main(year, paper, lst, texts)))
        written += 1

    # /past-papers and /grade-boundaries: the most searched-for pages.
    first, last = min(y for y, _ in papers), max(y for y, _ in papers)
    with open(os.path.join(out_dir, "past-papers.html"), "w", encoding="utf-8") as f:
        f.write(page(template, f"STEP Past Papers with Solutions ({first}–{last}) · STEP Questions",
                     f"Every STEP maths past paper from {first} to {last}, STEP 1, 2 and 3, with worked solutions to "
                     "every question, the examiners' reports, mark schemes and grade boundaries.", "/past-papers",
                     past_papers_main(papers)))
    with open(os.path.join(out_dir, "grade-boundaries.html"), "w", encoding="utf-8") as f:
        f.write(page(template, "STEP Grade Boundaries for Every Year · STEP Questions",
                     "STEP 2 and STEP 3 grade boundaries (and STEP 1 to 2019) for every year since 2008: the lowest "
                     "mark out of 120 for grades S, 1, 2 and 3.", "/grade-boundaries", boundaries_main(papers, links)))
    written += 2

    # /topics/integration and /topics: the pages people searching for a topic land on.
    for topic in order:
        entries = sorted(by_topic.get(topic, []), key=lambda qi: (-qi[0]["year"], qi[0]["paper"], qi[0]["question"]))
        if not entries:
            continue
        years = [q["year"] for q, _ in entries]
        description = (f"All {len(entries)} STEP questions on {topic.lower()} from {min(years)} to {max(years)}, "
                       f"each with a summary, a difficulty rating and a worked solution.")
        with open(os.path.join(out_dir, "topics", f"{slug(topic)}.html"), "w", encoding="utf-8") as f:
            f.write(page(template, f"STEP {topic} questions ({len(entries)}) · STEP Questions", description,
                         f"/topics/{slug(topic)}", topic_main(topic, entries, solutions)))
        written += 1
    with open(os.path.join(out_dir, "topics.html"), "w", encoding="utf-8") as f:
        f.write(page(template, "STEP questions by topic · STEP Questions",
                     f"Every STEP maths question by topic: {', '.join(order)}.", "/topics",
                     topics_main([(t, len(by_topic.get(t, []))) for t in order])))
    written += 1

    # /ideas and /ideas/telescoping: each idea explained, with its questions easier first.
    ideas = load("ideas.json", {}).get("ideas", [])
    question_ideas = {k: v for k, v in load("question_ideas.json", {}).items() if not k.startswith("_")}
    by_slug = {i["slug"]: i for i in ideas}
    def easier_first(ids):
        found = [by_id[x] for x in ids if x in by_id]
        return sorted(found, key=lambda qi: (solutions.get(qid(qi[0]), {}).get("difficulty", 3), -qi[0]["year"],
                                             qi[0]["paper"], qi[0]["question"]))
    difficulty = {k: v.get("difficulty", 3) for k, v in solutions.items() if not k.startswith("_")}
    counts = {}
    for idea in ideas:
        key = easier_first([x for x, v in question_ideas.items() if idea["slug"] in v.get("key", [])])
        uses = easier_first([x for x, v in question_ideas.items() if idea["slug"] in v.get("uses", [])])
        practice = key if len(key) >= 8 else key + uses   # as js/views/ideas.js
        counts[idea["slug"]] = len(practice)
        description = (f"{idea['name']}: {readable(idea['blurb'])} How to spot it, a worked example, "
                       f"and {len(practice)} STEP questions that need it.")
        with open(os.path.join(out_dir, "ideas", f"{idea['slug']}.html"), "w", encoding="utf-8") as f:
            f.write(page(template, f"{idea['name']} in STEP: explanation and practice questions · STEP Questions",
                         description, f"/ideas/{idea['slug']}", idea_main(idea, practice, by_slug, difficulty)))
        written += 1
    if ideas:
        with open(os.path.join(out_dir, "ideas.html"), "w", encoding="utf-8") as f:
            f.write(page(template, "Ideas: the methods behind STEP questions · STEP Questions",
                         "The methods STEP maths questions are built on, in a suggested order, each explained "
                         "with how to spot it and real STEP questions to practise.", "/ideas",
                         ideas_main(ideas, counts)))
        written += 1

    # The home page last: at deploy it overwrites index.html, which the pages above were made from.
    # Its title and description are index.html's own.
    title = re.search(r"<title>(.*?)</title>", template, re.S).group(1)
    description = re.search(r'<meta name="description" content="([^"]*)"', template).group(1)
    home = page(template, "", "", "/", home_main(papers, texts, [(t, len(by_topic.get(t, []))) for t in order]))
    home = re.sub(r"<title>.*?</title>", f"<title>{title}</title>", home, count=1, flags=re.S)
    home = re.sub(r'(<meta name="description" content=")[^"]*(")', lambda m: m.group(1) + description + m.group(2), home, count=1)
    with open(os.path.join(out_dir, "index.html"), "w", encoding="utf-8") as f:
        f.write(home)
    written += 1

    print(f"wrote {written} pages to {os.path.relpath(out_dir, ROOT) or '.'}")


if __name__ == "__main__":
    main()
