/** A whole paper on one page: its rules, grade boundaries, timer, official PDFs and every question. */

import { state } from "../state.js";
import { el, link, textButton, plural, setPage, mainEl, introEl, showMessage } from "../dom.js";
import { questionId, paperId, paperName, searchName, officialFor } from "../questions.js";
import { questionFigure } from "./question.js";
import { startTimer } from "../timer.js";

const OCR_STEP_PAGE = "https://www.ocr.org.uk/students/step-mathematics/";

/** Under the paper's rules: its grade boundaries, where they were published. */
function boundariesLine(id, year) {
  const b = state.paperLinks[id]?.boundaries;
  const p = el("p", "paper__boundaries");
  if (b) p.append(`Grade boundaries, out of 120: S ${b.S}, 1: ${b["1"]}, 2: ${b["2"]}, 3: ${b["3"]}.`);
  else if (year === 2017 || year === 2018) p.append(`Grade boundaries for ${year} were not published with the reports.`);
  return p;
}

/** As paper_title in scripts/build_pages.py: "STEP 2 2021 Paper: Questions and Solutions". */
export function paperTitle(year, number, count) {
  const official = officialFor(year, number) ?? {};
  const has = [
    (official.links?.["Examiners' report"] || official.ocr_zip) && "the examiners' report",
    (official.links?.["Mark scheme"] || official.ocr_zip) && "mark scheme",
    official.boundaries && "grade boundaries",
  ].filter(Boolean);
  const list = has.length > 1 ? `${has.slice(0, -1).join(", ")} and ${has.at(-1)}` : has[0];
  return [`${searchName(year, number)} Paper: Questions and Solutions · STEP Questions`,
          `All ${count} questions of ${searchName(year, number)} (${paperName(number)}) with worked solutions` +
          (list ? `, ${list}.` : ".")];
}

export function showPaper(id) {
  const paper = state.questions.filter(q => paperId(q) === id);
  if (!paper.length) return showMessage(`There is no paper called “${id}”.`);
  const { year, paper: number } = paper[0];
  setPage(...paperTitle(year, number, paper.length));
  introEl.hidden = true;

  const crumbs = el("p", "crumbs");
  crumbs.append(link(state.archiveUrl, "All questions"), ` / ${year}`);

  const heading = el("h1", "page__title", `STEP ${year}, ${paperName(number)}`);

  const rules = el("p", "paper__rules",
    `${plural(paper.length, "question")}, 3 hours. Answer as many as you like; your best six count.`);

  const tools = el("p", "paper__tools");
  tools.append(textButton("Print this paper", () => window.print()), " · ",
               textButton("Start a 3-hour timer", () => startTimer(id)));

  const sources = el("p", "paper__tools");
  const official = officialFor(year, number);
  if (official?.links) {
    Object.entries(official.links).forEach(([label, url], i) => {
      sources.append(i ? ", " : "", link(url, label));
    });
    sources.append(official.shared ? ` (one PDF each for all three ${year} papers, on ${official.source})`
                                   : ` (${Object.keys(official.links).length > 1 ? "PDFs" : "a PDF"} on ${official.source})`);
  }
  if (official?.ocr_zip) {
    sources.append(official.links ? ". " : "",
                   link(official.ocr_zip, year <= 2018 ? "OCR's download for 2014–2018" : `OCR's download for ${year}`),
                   ": papers, examiners' reports and mark schemes, as a ZIP file.");
  }
  if (!official?.links && !official?.ocr_zip) {
    sources.append("Mark scheme and examiners' report: ", link(OCR_STEP_PAGE, "OCR's STEP page"));
  }

  const list = el("ol", "paper__questions");
  for (const q of paper) {
    const item = el("li", "paper__question");
    const label = el("h2", "paper__label");
    label.append(link(`/${questionId(q)}`, `Question ${q.question}`));
    item.append(label, questionFigure(q, `Question ${q.question}`));
    list.append(item);
  }

  mainEl.replaceChildren(crumbs, heading, rules, boundariesLine(id, year), tools, sources, list);
  window.scrollTo(0, 0);
}
