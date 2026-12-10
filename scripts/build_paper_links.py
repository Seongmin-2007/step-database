"""
Build data/paper_links.json: for each paper, links to its examiners' report,
mark scheme and worked solutions, the page of the report and of the mark scheme
where each question starts, and the grade boundaries.

Sources (the site links to them; nothing is copied into this repository):
- Physics & Maths Tutor (PMT) hosts the reports, mark schemes and solutions
  for 2008–2022. Their grade boundaries for 2008–2016 are in the reports.
- OCR publishes an "explanation of results" for 2019 onwards, with that
  year's grade boundaries. 2017 and 2018 have no boundaries in either source.
- OCR also offers a ZIP of each year's papers, reports and mark schemes from
  2014 (2014–2018 in one file). The site links to those as whole downloads;
  they are the only source here for 2023 onwards.

To find the page numbers and boundaries the script downloads the PDFs to a
cache folder outside the project and reads their text.

Usage (from the project folder):

    pip install pypdf cryptography
    python3 scripts/build_paper_links.py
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
    sys.exit("Needs pypdf: pip install pypdf cryptography")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
QUESTIONS_FILE = os.path.join(ROOT, "data", "questions.json")
OUTPUT_FILE = os.path.join(ROOT, "data", "paper_links.json")
CACHE = os.path.join(tempfile.gettempdir(), "step-examiners-reports")
PMT = "https://pmt.physicsandmathstutor.com/download/Admissions/STEP/Solutions-and-Reports/"
OCR = "https://www.ocr.org.uk/Images/"
OCR_ZIPS = {  # OCR's downloads of each year's papers, reports and mark schemes
    **{y: "696434-step-past-papers-2014-2018.zip" for y in range(2014, 2019)},
    2019: "696590-2019-past-papers.zip",
    2020: "696589-2020-past-papers.zip",
    2021: "696588-2021-past-papers.zip",
    2022: "696587-2022-past-papers.zip",
    2023: "707102-2023-past-papers.zip",
    2024: "725753-2024-past-papers.zip",
    2025: "750486-2025-past-papers.zip",
}
OCR_RESULTS = {  # OCR's "explanation of results" for each year, with grade boundaries
    2019: "696510-explanation-of-results-for-step-2019.pdf",
    2020: "696511-explanation-of-results-for-step-2020.pdf",
    2021: "696512-explanation-of-results-for-step-2021.pdf",
    2022: "696513-explanation-of-results-for-step-2022.pdf",
    2023: "696514-explanation-of-results-for-step-2023.pdf",
    2024: "716229-explanation-of-results-for-step-2024.pdf",
    2025: "741440-explanation-of-results-for-step-2025.pdf",
}
ROMAN = {"I": 1, "II": 2, "III": 3}
GRADES = ["S", "1", "2", "3"]

ABOUT = ("For each paper, keyed like \"2021-S2\": \"links\" maps a label to a PDF (examiners' "
         "report, mark scheme, worked solutions, as hosted by Physics & Maths Tutor); "
         "\"shared\" is true when one file covers all three papers of that year; \"report\" "
         "and \"pages\" give the report page where each question's comments start, and "
         "\"scheme\" and \"scheme_pages\" the same for the mark scheme; \"boundaries\" are the "
         "lowest marks out of 120 for each grade, from \"boundaries_source\"; \"ocr_zip\" is OCR's "
         "download of that year's papers, reports and mark schemes (2014–2018 in one file). Made by scripts/build_paper_links.py; do not "
         "edit by hand.")


def files_for(year, paper):
    """PMT's file names for one paper as {label: file}, or {} if PMT has none."""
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
    if paper == 1 or year > 2022:
        return {}  # PMT has no Paper I from 2020, and nothing after 2022
    if year <= 2021:
        return {"Examiners' report": f"{year} STEP {paper} Examiners' Report.pdf",
                "Worked solutions": f"{year} STEP {paper} Solutions.pdf"}
    return {"Examiners' report and mark scheme":
            f"{year} STEP {paper} Examiners' Report and Mark Scheme.pdf"}


def pmt_url(name):
    return PMT + urllib.parse.quote(name)


def is_pdf(link):
    """True if the link answers with a PDF (checked without downloading it)."""
    request = urllib.request.Request(link, method="HEAD", headers={"User-Agent": "Mozilla/5.0"})
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            return response.status == 200 and "pdf" in response.headers.get("Content-Type", "")
    except Exception:
        return False


def is_zip(link):
    request = urllib.request.Request(link, method="HEAD", headers={"User-Agent": "Mozilla/5.0"})
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            return response.status == 200 and "zip" in response.headers.get("Content-Type", "")
    except Exception:
        return False


_text_cache = {}


def pages_text(link):
    """The text of each page of a PDF, downloaded once into the cache folder."""
    if link in _text_cache:
        return _text_cache[link]
    path = os.path.join(CACHE, urllib.parse.unquote(link.rsplit("/", 1)[1]))
    if not os.path.exists(path):
        os.makedirs(CACHE, exist_ok=True)
        request = urllib.request.Request(link, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(request, timeout=60) as response, open(path, "wb") as f:
            f.write(response.read())
    # The 2016 documents use \x03 in place of spaces.
    pages = [(p.extract_text() or "").replace("\x03", " ") for p in pypdf.PdfReader(path).pages]
    _text_cache[link] = pages
    return pages


def markers(line, loose=False):
    """Question numbers a line starts: "Q6", "Question 1", "Question1", "6. About",
    "SI-2015/Q1", and grouped ones such as "Qs.9-11" or "Qs12 & 13". With loose, also
    a bare number such as "6." or "3   (i)", which mark schemes put at the top of a page."""
    m = re.match(r"^\s*Qs\.?\s*(\d{1,2})\s*(?:-|–|&|and)\s*(\d{1,2})(?!\d)", line, re.I)
    if m:
        return list(range(int(m.group(1)), int(m.group(2)) + 1))
    m = (re.match(r"^\s*(?:Question|Q)\s*\.?\s*(\d{1,2})(?!\d)", line, re.I)
         or re.match(r"^\s*S\s*I{1,3}\s*[-/]\s*\d{2,4}\s*/\s*Q\s*(\d{1,2})(?!\d)", line)
         or re.match(r"^\s*(\d{1,2})\s*[.)]\s+\S", line)
         or (loose and re.match(r"^\s*(\d{1,2})\s*\.?(?:\s|$)", line)))
    return [int(m.group(1))] if m else []


def paper_ranges(pages):
    """{paper: (first page, last page)} from a year-wide file's contents list
    ("STEP Mathematics II 15")."""
    starts = {}
    for p in pages[:5]:
        for line in p.splitlines():
            m = re.match(r"\s*STEP Mathematics (I{1,3})\s+(\d+)\s*$", line)
            if m:
                starts[ROMAN[m.group(1)]] = int(m.group(2))
    ordered = sorted(starts.items(), key=lambda kv: kv[1])
    return {paper: (start, ordered[i + 1][1] - 1 if i + 1 < len(ordered) else len(pages))
            for i, (paper, start) in enumerate(ordered)}


TABLE = "Question Answer Mark"  # the header of each page of the 2022 mark schemes


def question_pages(pages, first, last, count, scheme):
    """The page each question starts on. Markers must come in order, so that a stray
    "3." inside a paragraph is not taken for question 3. In a mark scheme each
    question starts a page, so only the top lines of each page are read."""
    found, expect = {}, 1
    for p in range(first, min(last, len(pages)) + 1):
        text = pages[p - 1]
        in_table = TABLE in text
        lines = [l for l in text.splitlines() if l.strip()]
        if in_table:  # the question number is the first thing after the table header
            i = next(i for i, l in enumerate(lines) if TABLE in l)
            m = re.match(r"^\s*(\d{1,2})(?!\d)", lines[i + 1]) if i + 1 < len(lines) else None
            candidates = [[int(m.group(1))]] if m else []
        else:  # a bare number counts only as the first real line of a mark scheme page
            top = next((i for i, l in enumerate(lines)
                        if not re.search(r"Mark\s+Scheme|UCLES", l) and not re.fullmatch(r"\s*\D?\s*", l)), -1)
            candidates = [markers(l, loose=scheme and i == top) for i, l in enumerate(lines)]
        for ks in candidates:
            if ks and expect <= ks[0] <= min(expect + 1, count):  # allow one skipped
                for k in ks:
                    found[k] = p
                expect = ks[-1] + 1
    return found


def pages_for(link, paper, count, shared, scheme, combined=False):
    pages = pages_text(link)
    first, last = paper_ranges(pages)[paper] if shared else (1, len(pages))
    if combined:  # 2022: the report, then a title page "… Mark Scheme", then the scheme
        split = next(i for i, p in enumerate(pages, 1)
                     if i > 2 and "Mark Scheme" in " ".join(p.split()[:8]))
        first, last = (split + 1, last) if scheme else (first, split - 1)
    return question_pages(pages, first, last, count, scheme)


def boundaries_in(text, papers_in_order):
    """Grade boundaries from a results table: "120 81 65 43 29 0" (out of 120, then
    S, 1, 2, 3, U). Labelled tables ("STEP Mathematics II (9470) ... Grade boundaries")
    are read by label; otherwise the rows are taken as papers I, II, III in order."""
    row = r"(?<![\d.])120\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+0(?![\d.])"
    found = {}
    for m in re.finditer(r"STEP Mathematics (III|II|I)\b[^\n]*\n(?:(?!STEP Mathematics)[\s\S]){0,300}?"
                         r"Grade boundaries[\s\S]{0,80}?" + row, text):
        found[ROMAN[m.group(1)]] = [int(m.group(i)) for i in range(2, 6)]
    if not found:
        start = text.lower().find("grade boundaries")
        rows = re.findall(row, text[start:]) if start >= 0 else []
        found = {p: list(map(int, r)) for p, r in zip(papers_in_order, rows)}
    return {p: dict(zip(GRADES, b)) for p, b in found.items()
            if b == sorted(b, reverse=True)}  # S ≥ 1 ≥ 2 ≥ 3, or it was misread


def main():
    with open(QUESTIONS_FILE) as f:
        counts = collections.Counter((q["year"], q["paper"]) for q in json.load(f))

    out, problems = {"_about": ABOUT}, []
    checked = {}
    boundaries = {}  # (year, paper) -> ({grade: mark}, source url)
    for year in sorted({y for y, _ in counts}):
        if year <= 2016:
            link = pmt_url(f"{year} Examiners' Report.pdf")
            for p, b in boundaries_in("\n".join(pages_text(link)), [1, 2, 3]).items():
                boundaries[(year, p)] = (b, link)
        elif year in OCR_RESULTS:
            link = OCR + OCR_RESULTS[year]
            for p, b in boundaries_in("\n".join(pages_text(link)), []).items():
                boundaries[(year, p)] = (b, link)

    for (year, paper) in sorted(counts):
        pid, count = f"{year}-S{paper}", counts[(year, paper)]
        entry = {}
        links = {}
        for label, name in files_for(year, paper).items():
            link = pmt_url(name)
            if link not in checked:
                checked[link] = is_pdf(link)
            if checked[link]:
                links[label] = link
            else:
                problems.append(f"not found on PMT: {name}")
        if links:
            shared = year <= 2017
            entry.update(links=links, shared=shared, source="Physics & Maths Tutor")
            for label, link in links.items():
                combined = label.startswith("Examiners") and "mark scheme" in label
                if label.startswith("Examiners"):
                    entry["report"] = link
                    entry["pages"] = pages_for(link, paper, count, shared, False, combined)
                if "ark scheme" in label:
                    entry["scheme"] = link
                    entry["scheme_pages"] = pages_for(link, paper, count, shared, True, combined)
            for key in ("pages", "scheme_pages"):
                if key in entry:
                    missing = [n for n in range(1, count + 1) if n not in entry[key]]
                    if missing:
                        problems.append(f"{pid} {key}: no page for questions {missing}")
                    entry[key] = {str(k): v for k, v in sorted(entry[key].items())}
        if year in OCR_ZIPS:
            link = OCR + OCR_ZIPS[year]
            if link not in checked:
                checked[link] = is_zip(link)
            if checked[link]:
                entry["ocr_zip"] = link
            else:
                problems.append(f"not found on OCR: {OCR_ZIPS[year]}")
        if (year, paper) in boundaries:
            entry["boundaries"], entry["boundaries_source"] = boundaries[(year, paper)]
        if entry:
            out[pid] = entry
            print(f"{pid}: {', '.join(links) or 'no PDFs'}; report pages {len(entry.get('pages', {}))}, "
                  f"mark scheme pages {len(entry.get('scheme_pages', {}))}; "
                  f"boundaries {entry.get('boundaries', '-')}")

    with open(OUTPUT_FILE, "w") as f:
        json.dump(out, f, indent=1, ensure_ascii=False)
        f.write("\n")
    print(f"\nWrote {len(out) - 1} papers to {os.path.relpath(OUTPUT_FILE, ROOT)}.")
    for p in problems:
        print("  " + p)


if __name__ == "__main__":
    main()
