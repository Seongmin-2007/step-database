/**
 * /past-papers and /grade-boundaries: the two pages people search for most
 * ("STEP past papers", "STEP grade boundaries"). Kept the same as
 * past_papers_main and boundaries_main in scripts/build_pages.py, which make
 * the static pages search engines read.
 */

import { state } from "../state.js";
import { el, link, setPage, mainEl, introEl } from "../dom.js";
import { paperName } from "../questions.js";

const OCR_STEP_PAGE = "https://www.ocr.org.uk/students/step-mathematics/";
const GRADES = ["S", "1", "2", "3"];

/** {year: [papers]} for the papers on the site, newest year first. */
function papersByYear() {
  const years = {};
  for (const q of state.questions) (years[q.year] ??= new Set()).add(q.paper);
  return Object.entries(years).map(([y, p]) => [Number(y), [...p].sort()]).sort((a, b) => b[0] - a[0]);
}

function page(crumb, title, ...body) {
  introEl.hidden = true;
  const crumbs = el("p", "crumbs");
  crumbs.append(link(state.archiveUrl, "All questions"), ` / ${crumb}`);
  const article = el("article", "papers");
  article.append(crumbs, el("h1", "page__title", title), ...body);
  mainEl.replaceChildren(article);
  window.scrollTo(0, 0);
}

export function showPastPapers() {
  const years = papersByYear();
  const first = years.at(-1)[0], last = years[0][0];
  setPage("STEP Past Papers with Solutions (" + first + "–" + last + ") · STEP Questions",
          `Every STEP maths past paper from ${first} to ${last}, STEP 1, 2 and 3, with worked solutions to every ` +
          "question, the examiners' reports, mark schemes and grade boundaries.", "/past-papers");

  const intro = el("p", "", `Every STEP Mathematics paper from ${first} to ${last}. Each paper's page has all ` +
    "its questions with worked solutions, what the examiners said about each one, the official " +
    "examiners' report and mark scheme, and the grade boundaries. STEP 1 was last set in 2019.");
  const table = el("table", "papers__table");
  const head = el("tr");
  head.append(el("th", "", "Year"), ...[1, 2, 3].map(p => el("th", "", `STEP ${p}`)));
  table.append(head);
  for (const [year, papers] of years) {
    const row = el("tr");
    row.append(el("td", "", String(year)));
    for (const p of [1, 2, 3]) {
      const cell = el("td");
      cell.append(papers.includes(p) ? link(`/${year}-S${p}`, paperName(p)) : "–");
      row.append(cell);
    }
    table.append(row);
  }
  const more = el("p", "papers__note");
  more.append("The question papers themselves are published by ", link(OCR_STEP_PAGE, "OCR"),
              ". See also the ", link("/grade-boundaries", "grade boundaries"), " for every year, and the ",
              link("/ideas", "ideas"), " the questions are built on.");
  page("Past papers", "STEP past papers", intro, table, more);
}

export function showBoundaries() {
  setPage("STEP Grade Boundaries for Every Year · STEP Questions",
          "STEP 2 and STEP 3 grade boundaries (and STEP 1 to 2019) for every year since 2008: the lowest " +
          "mark out of 120 for grades S, 1, 2 and 3.", "/grade-boundaries");
  const intro = el("p", "", "The lowest mark out of 120 for each grade: your best six answers count, each out " +
    "of 20. S (Outstanding) is the top grade, then 1, 2 and 3. A typical Cambridge maths offer asks for " +
    "grade 1 in both STEP 2 and STEP 3. Boundaries for 2017 and 2018 were not published with the reports.");
  const tables = [];
  for (const p of [2, 3, 1]) {
    const rows = papersByYear().filter(([, papers]) => papers.includes(p))
      .map(([year]) => [year, state.paperLinks[`${year}-S${p}`]?.boundaries]).filter(([, b]) => b);
    if (!rows.length) continue;
    const table = el("table", "papers__table");
    const head = el("tr");
    head.append(el("th", "", "Year"), ...GRADES.map(g => el("th", "", g)));
    table.append(head);
    for (const [year, b] of rows) {
      const row = el("tr");
      const cell = el("td");
      cell.append(link(`/${year}-S${p}`, String(year)));
      row.append(cell, ...GRADES.map(g => el("td", "", String(b[g]))));
      table.append(row);
    }
    const ones = rows.filter(([y]) => y >= 2019).map(([, b]) => b["1"]);
    const note = ones.length > 1
      ? el("p", "papers__note", `Since 2019 a 1 in STEP ${p} has needed between ${Math.min(...ones)} and ${Math.max(...ones)}.`)
      : null;
    tables.push(el("h2", "", `STEP ${p}`), table, ...(note ? [note] : []));
  }
  const source = el("p", "papers__note");
  source.append("From the examiners' reports up to 2016 and OCR's explanation of results from 2019, " +
                "linked on each paper's page. Official information: ", link(OCR_STEP_PAGE, "OCR"), ".");
  page("Grade boundaries", "STEP grade boundaries", intro, ...tables, source);
}
