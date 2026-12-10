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
- `data/questions.json`: the list of questions, generated from the image folders by
  `generate_questions.py` (CI runs it on every push to `main`).
- `assets/images/questions/{year}/S{paper}/Q{n}.png`: question images.
- `assets/images/solutions/{year}/S{paper}/Q{n}-{k}.jpg`: solution images (not shown yet).
- `data/question_tags.json`: topic tags for each question (not shown yet).

Each question has an ID like `2021-S2-Q1`, and opening `#2021-S2-Q1` links straight to it.

## Deploy

Pushing to `main` deploys to Firebase Hosting through GitHub Actions.
