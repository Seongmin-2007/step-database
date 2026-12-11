# step-database

A database of STEP maths questions, with homemade solutions. Live at steppaper.co.uk.

## Run it locally

It is a static site with no build step. From this folder:

```bash
python3 scripts/serve.py
```

(Like Firebase, it serves `index.html` for every page path such as `/2021-S2-Q8`;
plain `python3 -m http.server` would return 404 for those.)

Then open http://localhost:8000.

## How it works

- `index.html`, `assets/style.css` and `js/`: the whole site, as plain ES modules with no
  build step. `js/main.js` loads the data and lists what every other module does: one file
  per page in `js/views/` (archive, question, paper, worksheet), the search language in
  `js/search.js`, and small shared pieces (`state.js`, `dom.js`, `questions.js`, `router.js`,
  `timer.js`, `keys.js`, `maths.js`, `fullsize.js`, `theme.js`). A new page is a new file in
  `js/views/` plus one line in `js/router.js`.
- `docs/features.md`: every feature, why it works the way it does, and what could be better.
- `data/questions.json`: the questions and their solution pages, generated from the
  image folders by `generate_questions.py`. The deploy runs it again, so the live site is
  always current; after adding images, run it yourself and commit the result so your copy
  matches.
- `assets/images/questions/{year}/S{paper}/Q{n}.png`: question images.
- `assets/images/solutions/{year}/S{paper}/Q{n}-{k}.jpg`: my scanned solution pages (hidden on
  the site for now, in favour of the AI-written solutions below).
- `data/question_tags.json`: topic tags for each question, generated with Gemini
  by `tag_generator.py`.
- `data/topics.json`: the topics the site shows, each a group of those tags. Edit it
  to rename, merge or split topics.
- `data/question_text.json`: each question's text (maths as LaTeX) and a one-line
  summary. Used for search, the table, screen readers and search engines.
  Made with Claude Haiku through the Batch API by `scripts/extract_text_claude.py`
  (run `ant auth login` or set `ANTHROPIC_API_KEY` first), or with Gemini by
  `scripts/extract_text.py`. Both share the prompt and a display check in
  `scripts/text_common.py`, and only redo questions that are missing or fail the check.
- `sitemap.xml`: every page, for search engines; written by `generate_questions.py`.
- `data/related.json`: four similar questions for each, by shared words and topics;
  written by `scripts/related.py`. Rerun it after the question text changes.
- `data/solutions_generated.json`: an AI-written worked solution and a difficulty (1 to 5)
  for every question, with the checks made and any assumptions (`flags`).
  `scripts/split_solutions.py` splits it into `data/solutions/{year}-S{paper}.json`, which
  a question page loads when its solution is opened, and `data/solution_index.json` (each
  question's difficulty and solution parts, loaded with the list). The deploy
  runs it; run it yourself to see the solutions locally. Not committed.
- `data/examiners.json`: for every question (2008 to 2025), 1 to 3 points on what the
  examiners' report said (common mistakes, what good answers did), summarised in our own
  words so the reports themselves are not republished; the site links to the full report.
  `scripts/examiners_text.py` cuts each question's text out of the reports (into
  `scripts/.examiners_raw.json`, not committed); the summaries were written from that
  with Claude Haiku. For 2023 to 2025 the reports come only inside OCR's ZIP of each
  year's papers (`ocr_zip` in `data/paper_links.json`), so there is no page to link to;
  their points were written the same way from the reports in those ZIPs.
  `scripts/split_solutions.py` puts them in each paper's file.
- `data/outcomes.json`: how many candidates tried each question and how they did, from
  the same report text, drafted by Claude Haiku with quotes as evidence and kept by
  `scripts/outcomes.py` only where every quote and number is in the report (the quotes
  are not kept). `scripts/.examiners_raw.json` must hold the 2023–2025 report text too
  for that check.
- `data/answers.json`: the final answer of each solution part that has one, drafted by
  Claude Haiku and kept by `scripts/answers.py` only where its maths is in that part of
  the solution, is not already given in the question, and renders in KaTeX
  (`KATEX_DIR` pointing at a folder with `npm i katex@0.16.11`).
- `data/idea_graphs.json`: graphs for the worked examples on the ideas pages, in the
  same form, checked with `scripts/graphs.py --ideas <drafts.json>` against each
  example's own text. Add `--check-only` to either run to see what would be kept
  without writing the data file.
- `data/graphs.json`: the graphs that sketch parts ask for, as data (window, curves as
  expressions, points, asymptotes, shaded regions), drawn by `js/graph.js` as SVG.
  Drafted by Claude Haiku and kept by `scripts/graphs.py` (`pip install sympy`) only if
  every point is on its curve, every asymptote is real, the window frames the shape and
  each label's maths is in the solution.
- `js/analytics.js`: visitor counts with GoatCounter (no cookies, so no cookie banner).
  Off until `GOATCOUNTER` is set to the site's code; the counts are then at
  `https://<code>.goatcounter.com`.
- A plain HTML page per question and paper (`2021-S2-Q8.html`, `2021-S2.html`), so
  search engines see the content without running JavaScript. Written by
  `scripts/build_pages.py` in the deploy workflow and not committed; run it
  locally to put them in `pages/`, where `scripts/serve.py` finds them. The home page
  gets the same treatment: at deploy, `index.html` is rewritten with every question
  listed in its `<main>` (locally, `pages/index.html`), which the app replaces on load. It also makes a
  page per topic (`/topics/integration`) and `/topics`, and per idea (`/ideas/telescoping`)
  and `/ideas`, all of which the sitemap lists.
- `data/ideas.json`: the 44 ideas (methods) of the Ideas pages, in roadmap order, each
  with an explanation, 2–6 `sections` (one sub-technique each, with its own worked example), cues for when to use it, a worked example,
  `step` (how STEP uses it), `step_example` and `mistakes`, the ideas to learn
  first (`before`) and optional `alternatives` (a question this idea gives another route
  through, shown at the end of that question's solution as "Another way"). Written by
  hand and checked. `data/question_ideas.json`: for each question, the ideas it is built
  around (`key`) and uses along the way (`uses`), tagged by Claude Haiku from the question
  and its solution. `scripts/split_solutions.py` puts both in `data/solution_index.json`
  and writes `data/ideas_index.json` (the ideas without their explanations); not committed.
  `scripts/related.py` counts shared key ideas strongly when finding similar questions.
- `data/paper_links.json`: for each paper, the examiners' report, mark scheme and worked
  solutions (2008–2022, as hosted by Physics & Maths Tutor), the report and mark-scheme page
  where each question starts, grade boundaries (2008–2016 from the reports, 2019–2025 from
  OCR's results statements; none were published with 2017–2018), and OCR's ZIP of each
  year's papers from 2014. Made by `scripts/build_paper_links.py`
  (`pip install pypdf cryptography`), which checks every link and reads the PDFs. Papers
  with nothing listed link to OCR's STEP page.

- `assets/fonts/`: Computer Modern Serif (CMU), the LaTeX font, served from the site itself
  under the SIL Open Font License (`assets/fonts/OFL.txt`).

Pages, by URL:

- `/2021-S2-Q1`: one question.
- `/2021-S2`: a whole paper on one page, ready to print.
- `/?q=integration+paper+III`: a search; the words it understands are listed in `js/search.js`.
- `/print?q=integration+paper+III`: the questions that search finds, one per printed page.

## Deploy

Pushing to `main` deploys to Firebase Hosting through GitHub Actions.
