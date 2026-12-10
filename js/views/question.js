/**
 * One question: its summary and topics, the image, the text version, my
 * solution, links to the examiners' report and mark scheme, and the way to the
 * previous and next question.
 */

import { state } from "../state.js";
import { el, link, textButton, plural, setPage, mainEl, introEl } from "../dom.js";
import { questionId, paperId, paperName, hasSolution, findById, officialFor, topicLink, results } from "../questions.js";
import { navigate } from "../router.js";
import { renderMaths, tagEquations, textWithFormatting } from "../maths.js";
import { openFullSize } from "../fullsize.js";

/**
 * The list Previous/Next walk through: the archive's current filter results
 * when the question is one of them, otherwise every question.
 */
function navigationList(q) {
  const { list } = results();
  return list.includes(q) ? list : state.questions;
}

export function showQuestion(q) {
  const id = questionId(q);
  const list = navigationList(q);
  const index = list.indexOf(q);
  state.lastViewedId = id;
  setPage(`STEP ${q.year} ${paperName(q.paper)}, Question ${q.question} (${id}) · STEP Questions`,
          q.summary ? `STEP ${q.year} ${paperName(q.paper)}, Question ${q.question}: ${q.summary}`
                    : `STEP ${q.year} ${paperName(q.paper)}, Question ${q.question}, with topics${hasSolution(q) ? " and a worked solution" : ""}.`);
  introEl.hidden = true;

  const crumbs = el("p", "crumbs");
  crumbs.append(link(state.archiveUrl, "All questions"), ` / ${q.year} / `,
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

  const summaryLine = q.summary ? el("p", "question__summary", q.summary) : "";

  const article = el("article", "question");
  article.append(crumbs, heading, summaryLine, topicsLine, questionFigure(q), textVersion(q),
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

/** "For this question: what the examiners said (page 11), the mark scheme (page 27)",
 *  each opening its PDF at that page. */
function examinersLine(q) {
  const official = officialFor(q.year, q.paper);
  const parts = [];
  const reportPage = official?.pages?.[q.question];
  const schemePage = official?.scheme_pages?.[q.question];
  if (reportPage) parts.push([`${official.report}#page=${reportPage}`, "what the examiners said", reportPage]);
  if (schemePage) parts.push([`${official.scheme}#page=${schemePage}`, "the mark scheme", schemePage]);
  if (!parts.length) return document.createDocumentFragment();
  const p = el("p", "examiners", "For this question: ");
  parts.forEach(([url, label, page], i) => {
    p.append(i ? ", " : "", link(url, label), ` (page ${page})`);
  });
  p.append(`. PDFs on ${official.source}.`);
  return p;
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

/** Under the question: the rest of its paper, then the ones with solutions. */
function paperLinks(q) {
  const paper = state.questions.filter(o => o.year === q.year && o.paper === q.paper);
  const box = el("div", "paper-links");
  box.append(numberLine(`${paperName(q.paper)}, ${q.year}:`, paper, q));
  const solved = paper.filter(hasSolution);
  if (solved.length) box.append(numberLine("With solutions:", solved, q));  // only when there are some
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

/**
 * The solution, collapsed. The images are only added when it is first
 * opened, so they don't load until needed.
 */
function solutionSection(q) {
  const pages = q.solutions ?? [];
  if (!pages.length) return "";   // most questions: say nothing rather than "No solution yet"
  const section = el("section", "solution");

  const details = el("details");
  const summary = el("summary", "", "My solution");
  summary.append(el("span", "", ` (${plural(pages.length, "page")})`));
  details.append(summary);

  details.addEventListener("toggle", () => {
    if (!details.open || details.querySelector("img")) return;
    pages.forEach((src, i) => {
      const img = el("img");
      img.src = `/${src}`;
      img.alt = `Solution to ${questionId(q)}, page ${i + 1}`;
      img.loading = "lazy";
      details.append(img);
    });
  });

  section.append(details);
  return section;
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
