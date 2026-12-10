"""
Build data/paper_links.json: the examiners' reports, mark schemes and worked
solutions for each paper, and the page of the report where each question's
comments start.

The PDFs are the ones Physics & Maths Tutor (PMT) hosts. The site links to
them there; nothing is copied into this repository. To find the page numbers
the script downloads the reports to a cache folder outside the project and
reads their text.

Usage (from the project folder):

    pip install pypdf
    python3 scripts/build_paper_links.py

Papers PMT does not have (2023 onwards, and Paper I from 2020) are left out;
the site links those to OCR's STEP page instead.
"""

import collections
import json
import os
import re
import sys
import tempfile
import urllib.parse
import urllib.request

try:
    import pypdf
except ImportError:
    sys.exit("Needs pypdf: pip install pypdf")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
QUESTIONS_FILE = os.path.join(ROOT, "data", "questions.json")
OUTPUT_FILE = os.path.join(ROOT, "data", "paper_links.json")
CACHE = os.path.join(tempfile.gettempdir(), "step-examiners-reports")
BASE = "https://pmt.physicsandmathstutor.com/download/Admissions/STEP/Solutions-and-Reports/"
SOURCE = "Physics & Maths Tutor"
ROMAN = {"I": 1, "II": 2, "III": 3}

ABOUT = ("Examiners' reports, mark schemes and worked solutions for each paper, keyed like "
         "\"2021-S2\", as hosted by Physics & Maths Tutor. \"links\" maps a label to a URL; "
         "\"report\" is the examiners' report and \"pages\" the page of it where each "
         "question's comments start. \"shared\" is true when one file covers all three papers "
         "of that year. Papers with no entry link to OCR's STEP page instead. Made by "
         "scripts/build_paper_links.py; do not edit by hand.")


def files_for(year, paper):
    """PMT's file names for one paper: (report, {label: file}), or None if PMT has none."""
    if year <= 2017:  # one file per year, covering all three papers
        files = {"Examiners' report": f"{year} Examiners' Report.pdf"}
        if year >= 2015:
            files["Mark scheme"] = f"{year} Mark Scheme.pdf"
        files["Worked solutions"] = f"{year} Solutions.pdf"
        return files
    if year <= 2019:
        return {"Examiners' report": f"{year} STEP {paper} Examiners' Report.pdf",
                "Mark scheme": f"{year} STEP {paper} Mark Scheme.pdf",
                "Worked solutions": f"{year} STEP {paper} Solutions.pdf"}
    if paper == 1:
        return None  # PMT has no Paper I from 2020
    if year <= 2021:
        return {"Examiners' report": f"{year} STEP {paper} Examiners' Report.pdf",
                "Worked solutions": f"{year} STEP {paper} Solutions.pdf"}
    if year == 2022:
        return {"Examiners' report and mark scheme":
                f"{year} STEP {paper} Examiners' Report and Mark Scheme.pdf"}
    return None


def url(name):
    return BASE + urllib.parse.quote(name)


def is_pdf(link):
    """True if the link answers with a PDF (checked without downloading it)."""
    request = urllib.request.Request(link, method="HEAD", headers={"User-Agent": "step-database"})
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            return response.status == 200 and "pdf" in response.headers.get("Content-Type", "")
    except Exception:
        return False


def pages_text(name):
    path = os.path.join(CACHE, name)
    if not os.path.exists(path):
        os.makedirs(CACHE, exist_ok=True)
        request = urllib.request.Request(url(name), headers={"User-Agent": "step-database"})
        with urllib.request.urlopen(request, timeout=60) as response, open(path, "wb") as f:
            f.write(response.read())
    # The 2016 report uses \x03 in place of spaces.
    return [(p.extract_text() or "").replace("\x03", " ") for p in pypdf.PdfReader(path).pages]


def markers(line):
    """Question numbers whose comments a line starts: "Q6", "Question 1", "Question1",
    "6. About", and grouped ones such as "Qs.9-11" or "Qs12 & 13"."""
    m = re.match(r"^\s*Qs\.?\s*(\d{1,2})\s*(?:-|–|&|and)\s*(\d{1,2})(?!\d)", line, re.I)
    if m:
        return list(range(int(m.group(1)), int(m.group(2)) + 1))
    m = (re.match(r"^\s*(?:Question|Q)\s*\.?\s*(\d{1,2})(?!\d)", line, re.I)
         or re.match(r"^\s*(\d{1,2})\s*[.)]\s+\S", line))
    return [int(m.group(1))] if m else []


def paper_ranges(pages, shared):
    """{paper: (first page, last page)} of each paper's part of a report."""
    if not shared:
        return None
    starts = {}
    for p in pages[:5]:  # the contents list: "STEP Mathematics II 15"
        for line in p.splitlines():
            m = re.match(r"\s*STEP Mathematics (I{1,3})\s+(\d+)\s*$", line)
            if m:
                starts[ROMAN[m.group(1)]] = int(m.group(2))
    ordered = sorted(starts.items(), key=lambda kv: kv[1])
    return {paper: (start, ordered[i + 1][1] - 1 if i + 1 < len(ordered) else len(pages))
            for i, (paper, start) in enumerate(ordered)}


def question_pages(pages, first, last, count):
    """The page each question's comments start on, reading markers in order so that a
    stray "3." inside a paragraph is not taken for question 3."""
    found, expect = {}, 1
    for p in range(first, min(last, len(pages)) + 1):
        if "Question Answer Mark" in pages[p - 1]:
            break  # the mark scheme half of a combined file
        for line in pages[p - 1].splitlines():
            ks = markers(line)
            if ks and expect <= ks[0] <= min(expect + 1, count):  # allow one skipped
                for k in ks:
                    found[k] = p
                expect = ks[-1] + 1
    return found


def main():
    with open(QUESTIONS_FILE) as f:
        counts = collections.Counter((q["year"], q["paper"]) for q in json.load(f))

    out, missing, broken = {"_about": ABOUT}, [], []
    checked = {}
    for (year, paper) in sorted(counts):
        files = files_for(year, paper)
        if not files:
            continue
        pid = f"{year}-S{paper}"
        links = {}
        for label, name in files.items():
            if name not in checked:
                checked[name] = is_pdf(url(name))
            if checked[name]:
                links[label] = url(name)
            else:
                broken.append(name)
        if not links:
            continue
        shared = year <= 2017
        entry = {"links": links, "shared": shared, "source": SOURCE}

        report = next(name for label, name in files.items() if label.startswith("Examiners"))
        if checked.get(report):
            pages = pages_text(report)
            first, last = (paper_ranges(pages, shared) or {paper: (1, len(pages))})[paper]
            found = question_pages(pages, first, last, counts[(year, paper)])
            entry["report"] = url(report)
            entry["pages"] = {str(k): v for k, v in sorted(found.items())}
            missing += [f"{pid}-Q{n}" for n in range(1, counts[(year, paper)] + 1) if n not in found]
        out[pid] = entry
        print(f"{pid}: {', '.join(links)}; {len(entry.get('pages', {}))} question pages")

    with open(OUTPUT_FILE, "w") as f:
        json.dump(out, f, indent=1, ensure_ascii=False)
        f.write("\n")
    print(f"\nWrote {len(out) - 1} papers to {os.path.relpath(OUTPUT_FILE, ROOT)}.")
    if broken:
        print("Not found on PMT (left out): " + "; ".join(broken))
    if missing:
        print("No page found for: " + " ".join(missing))


if __name__ == "__main__":
    main()
