/**
 * One question: its summary, topics and difficulty, the image, the text version,
 * the worked solution (views/solution.js), links to the examiners' report and mark scheme, and the way to the
 * previous and next question.
 */

import { state } from "../state.js";
import { el, link, textButton, setPage, mainEl, introEl } from "../dom.js";
import { questionId, paperId, paperName, searchName, hasSolution, findById, officialFor, topicLink, results } from "../questions.js";
import { navigate } from "../router.js";
import { renderMaths, tagEquations, textWithFormatting } from "../maths.js";
import { openFullSize } from "../fullsize.js";
import { solutionSection, paperSolutions } from "./solution.js";

/** The idea page the visitor came from, while they are working through its list. */
function trailFor(q) {
  return state.trail?.ids.includes(questionId(q)) ? state.trail : null;
}

/**
 * The list Previous/Next walk through: the idea page's practice list when the
 * visitor came from one, else the archive's current filter results when the
 * question is one of them, otherwise every question.
 */
function navigationList(q) {
  const trail = trailFor(q);
  if (trail) return trail.ids.map(findById);
  const { list } = results();
  return list.includes(q) ? list : state.questions;
}

export function showQuestion(q) {
  const id = questionId(q);
  const list = navigationList(q);
  const index = list.indexOf(q);
  state.lastViewedId = id;
  const name = `${searchName(q.year, q.paper)} Question ${q.question}`;
  setPage(`${name} (${id}) · STEP Questions`,
          `${searchName(q.year, q.paper)} (${paperName(q.paper)}), Question ${q.question}` +
          (q.summary ? `: ${q.summary}.` : ".") +
          (hasSolution(q) ? " Worked solution and difficulty rating." : ""));
  introEl.hidden = true;

  const crumbs = el("p", "crumbs");
  const trail = trailFor(q);
  if (trail) crumbs.append(link("/ideas", "Ideas"), " / ", link(trail.url, trail.name));
  else crumbs.append(link(state.archiveUrl, "All questions"), ` / ${q.year} / `,
                     link(`/${paperId(q)}`, paperName(q.paper)));

  const heading = el("h1", "page__title", id);

  const topicsLine = el("p", "question__topics");
  q.tags.forEach((tag, i) => {
    if (i) topicsLine.append(", ");
    topicsLine.append(topicLink(tag));
  });

  const nav = el("nav", "question__nav");
  nav.setAttribute("aria-label", "Previous and next question");
  nav.append(navLink(list[index - 1], "prev"), navLink(list[index + 1], "next"));

  // No summary line and no difficulty here: the question is right below, and either
  // can tell you how hard it is or how to start before you have tried. The difficulty
  // is at the end of the solution, and the summary in the list and the page title.
  const figure = questionFigure(q);
  figure.append(el("figcaption", "question__enlarge", "Tap the question to enlarge it."));

  const article = el("article", "question");
  article.append(crumbs, heading, topicsLine, figure, textVersion(q),
                 solutionSection(q), examinersLine(q), similarQuestions(q), nav, paperLinks(q));

  mainEl.replaceChildren(article);
  window.scrollTo(0, 0);
}

/**
 * The question image. When it is shown much smaller than it was typeset
 * (on a phone), tapping it opens it full size to zoom and scroll around.
 */
export function questionFigure(q, alt = `STEP ${q.year} ${paperName(q.paper)}, Question ${q.question}` +
                                (q.summary ? `: ${q.summary}` : "")) {
  const figure = el("figure", "question__figure");
  const img = el("img");
  img.src = `/${q.file}`;
  img.alt = alt;
  img.addEventListener("click", () => {
    if (img.clientWidth < 700) openFullSize(img);
  });
  figure.append(img);
  return figure;
}

/**
 * The question as text, folded under the image: for screen readers, copying,
 * and search engines. Maths is rendered with KaTeX, loaded the first time it
 * is opened (KaTeX also writes MathML, which screen readers read aloud).
 */
function textVersion(q) {
  if (!q.text) return "";
  const details = el("details", "as-text");
  details.append(el("summary", "", "Question as text"));
  const body = el("div", "as-text__body");
  for (const para of tagEquations(q.text).split(/\n\s*\n/)) {
    const p = el("p");
    p.append(...textWithFormatting(para.trim()));
    body.append(p);
  }
  body.append(el("p", "as-text__note",
    "Transcribed automatically. If it differs from the image, the image is right."));
  details.append(body);
  details.addEventListener("toggle", () => {
    if (details.open && !body.dataset.rendered) {
      body.dataset.rendered = "yes";
      renderMaths(body);
    }
  });
  return details;
}

/**
 * What the examiners said, folded away because it often gives the method away:
 * a few points summarised from the examiners' report. Then, always in view, the
 * report and mark scheme themselves, each opening its PDF at this question's page.
 */
function examinersLine(q) {
  const official = officialFor(q.year, q.paper);
  const reportPage = official?.pages?.[q.question];
  const schemePage = official?.scheme_pages?.[q.question];
  const sources = [];
  if (reportPage) sources.push([`${official.report}#page=${reportPage}`, "the examiners' report", reportPage]);
  if (schemePage) sources.push([`${official.scheme}#page=${schemePage}`, "the mark scheme", schemePage]);
  const out = document.createDocumentFragment();
  if (!sources.length && !q.hasExaminers) return out;

  // From 2023 the reports come only inside OCR's download of the year's papers,
  // so there is no page to link to: the points say where they came from instead.
  const source = el("p", "examiners__source");
  if (reportPage) source.append("Summarised from the examiners' report, linked below.");
  else if (official?.ocr_zip) source.append("Summarised from the examiners' report in ",
                                            link(official.ocr_zip, `OCR's ${q.year} past papers download`), " (ZIP).");
  else source.append("Summarised from the examiners' report.");

  if (reportPage || q.hasExaminers) {
    const details = el("details", "examiners");
    details.append(el("summary", "", "What the examiners said"));
    const body = el("div", "examiners__body");
    details.append(body);
    details.addEventListener("toggle", async () => {
      if (!details.open || body.dataset.loaded) return;
      body.dataset.loaded = "yes";
      let points = [];
      try {
        points = (await paperSolutions(paperId(q)))[questionId(q)]?.examiners ?? [];
      } catch (err) {
        console.error(err);
        delete body.dataset.loaded;   // try again next time it is opened
      }
      const list = el("ul", "examiners__points");
      for (const point of points) {
        const li = el("li");
        li.append(...textWithFormatting(point));
        list.append(li);
      }
      body.replaceChildren(points.length ? list : el("p", "", "The report says nothing specific about this question."),
                           source);
      renderMaths(body);
    });
    out.append(details);
  }

  if (!sources.length) return out;
  const line = el("p", "examiners__links", "For this question: ");
  sources.forEach(([url, label, page], i) => {
    line.append(i ? " and " : "", link(url, label), ` (page ${page})`);
  });
  line.append(`. PDFs on ${official.source}.`);
  out.append(line);
  return out;
}

/** Questions on similar mathematics from other papers (data/related.json), each
 *  with its summary so you can tell which one you want. */
function similarQuestions(q) {
  const others = (state.related[questionId(q)] ?? []).map(findById).filter(Boolean);
  if (!others.length) return "";
  const section = el("section", "similar");
  section.append(el("h2", "similar__title", "Similar questions"));
  const list = el("ul", "similar__list");
  for (const o of others) {
    const item = el("li");
    item.append(link(`/${questionId(o)}`, questionId(o)));
    if (o.summary) item.append(" ", el("span", "similar__summary", o.summary));
    list.append(item);
  }
  section.append(list);
  return section;
}

/** Under the question: the rest of its paper. */
function paperLinks(q) {
  const paper = state.questions.filter(o => o.year === q.year && o.paper === q.paper);
  const box = el("div", "paper-links");
  box.append(numberLine(`${paperName(q.paper)}, ${q.year}:`, paper, q));
  return box;
}

function numberLine(label, list, current) {
  const p = el("p", "", label);
  for (const o of list) {
    p.append(" ");
    if (o === current) {
      const b = el("strong", "", String(o.question));
      b.setAttribute("aria-current", "page");
      p.append(b);
    } else {
      p.append(link(`/${questionId(o)}`, String(o.question)));
    }
  }
  return p;
}

/** "← 2021-S2-Q7" / "2021-S2-Q9 →", or an empty slot at either end. */
function navLink(q, direction) {
  if (!q) return el("span");
  const id = questionId(q);
  const a = link(`/${id}`, direction === "prev" ? `← ${id}` : `${id} →`);
  a.rel = direction;
  return a;
}

export function currentQuestion() {
  return findById(decodeURIComponent(location.pathname.slice(1)));
}

export function step(delta) {
  const q = currentQuestion();
  if (!q) return;
  const list = navigationList(q);
  const target = list[list.indexOf(q) + delta];
  if (target) navigate(`/${questionId(target)}`);
}
