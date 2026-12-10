# step-database

A database of STEP maths questions, with homemade solutions. Live at steppaper.co.uk.

## Run it locally

It is a static site with no build step. From this folder:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## How it works

- `index.html`, `assets/style.css`, `js/main.js`: the whole site.
- `data/questions.json`: the questions and their solution pages, generated from the
  image folders by `generate_questions.py` (CI runs it on every push to `main`).
- `assets/images/questions/{year}/S{paper}/Q{n}.png`: question images.
- `assets/images/solutions/{year}/S{paper}/Q{n}-{k}.jpg`: solution pages.
- `data/question_tags.json`: topic tags for each question, generated with Gemini
  by `tag_generator.py`.
- `data/topics.json`: the topics the site shows, each a group of those tags. Edit it
  to rename, merge or split topics.
- `data/paper_links.json`: official mark schemes and examiners' reports per paper.
  Papers without an entry link to OCR's STEP page.

Pages, by URL:

- `#2021-S2-Q1`: one question.
- `#2021-S2`: a whole paper on one page, ready to print.
- `#search/integration paper III`: a search; the words it understands are listed in `js/search.js`.

## Deploy

Pushing to `main` deploys to Firebase Hosting through GitHub Actions.
