import os
import json
import re

BASE_DIR = "assets/images/questions"
SOLUTIONS_DIR = "assets/images/solutions"
OUTPUT_FILE = "data/questions.json"


def find_solutions(year, step, question_num):
    """Solution pages for one question, e.g. .../2021/S2/Q1-1.jpg, Q1-2.jpg, in page order."""
    folder = os.path.join(SOLUTIONS_DIR, year, step)
    if not os.path.isdir(folder):
        return []
    pages = []
    for file in os.listdir(folder):
        match = re.fullmatch(rf'Q{question_num}-(\d+)\.jpg', file, re.I)
        if match:
            pages.append((int(match.group(1)), os.path.join(folder, file)))
    return [path for _, path in sorted(pages)]

print("Current dir:", os.getcwd())
print("BASE_DIR exists?", os.path.exists(BASE_DIR))

all_questions = []

for year in os.listdir(BASE_DIR):
    year_path = os.path.join(BASE_DIR, year)
    if not os.path.isdir(year_path):
        continue

    for step in os.listdir(year_path):
        step_path = os.path.join(year_path, step)
        if not os.path.isdir(step_path):
            continue

        # Extract paper/step number
        step_match = re.search(r'S(\d+)', step, re.I)
        if not step_match:
            continue
        paper = int(step_match.group(1))

        # Loop over question images
        for file in os.listdir(step_path):
            q_match = re.search(r'Q(\d+)\.png$', file, re.I)
            if not q_match:
                continue
            question_num = int(q_match.group(1))

            entry = {
                "year": int(year),
                "paper": paper,
                "question": question_num,
                "file": os.path.join(BASE_DIR, year, step, file)
            }
            solutions = find_solutions(year, step, question_num)
            if solutions:
                entry["solutions"] = solutions
            all_questions.append(entry)

# Sort by year, paper, question
all_questions.sort(key=lambda x: (x['year'], x['paper'], x['question']))

# Write JSON
with open(OUTPUT_FILE, "w") as f:
    json.dump(all_questions, f, indent=2)

# Sitemap for search engines: the home page, every paper and every question.
SITE = "https://steppaper.co.uk"
papers = sorted({(q["year"], q["paper"]) for q in all_questions})
urls = ["/"]
urls += [f"/{year}-S{paper}" for year, paper in papers]
urls += [f"/{q['year']}-S{q['paper']}-Q{q['question']}" for q in all_questions]
# A page per topic (made by scripts/build_pages.py); slugs as slugOf in js/questions.js.
with open("data/topics.json") as f:
    topic_names = [name for name in json.load(f) if not name.startswith("_")]
urls += ["/topics"] + [f"/topics/{re.sub(r'[^a-z0-9]+', '-', name.lower().replace(' and ', ' '))}"
                       for name in topic_names]
# A page per idea (made by scripts/build_pages.py from data/ideas.json).
with open("data/ideas.json") as f:
    urls += ["/ideas"] + [f"/ideas/{idea['slug']}" for idea in json.load(f)["ideas"]]
# The past papers and grade boundaries (js/views/papers.js).
urls += ["/past-papers", "/grade-boundaries"]
with open("sitemap.xml", "w") as f:
    f.write('<?xml version="1.0" encoding="UTF-8"?>\n')
    f.write('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n')
    for url in urls:
        f.write(f"  <url><loc>{SITE}{url}</loc></url>\n")
    f.write("</urlset>\n")
