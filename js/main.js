/**
 * STEP question browser.
 *
 * Pages, by URL path (every path serves index.html; see firebase.json):
 *   /                  every question, with the search box and browse index
 *   /?q=<words>        the same, searched (see js/search.js for the words)
 *   /2021-S2           a whole paper on one page, ready to print
 *   /2021-S2-Q1        one question: image, text, topics, solution
 * Older #2021-S2-Q1 / #search/... / #topic/... links are redirected.
 *
 * Data:
 *   data/questions.json      the questions and their solution pages
 *   data/question_tags.json  Gemini's tags per question (optional)
 *   data/topics.json         the site's topics, each a group of those tags
 *   data/paper_links.json    examiners' reports, mark schemes, solutions and report pages (optional)
 *   data/question_text.json  each question's text and one-line summary (optional,
 *                            made by scripts/extract_text.py)
 */

import { createSearch, searchableText } from "./search.js";

const ROMAN = { 1: "I", 2: "II", 3: "III" };
const OCR_STEP_PAGE = "https://www.ocr.org.uk/students/step-mathematics/";

const mainEl   = document.getElementById("main");
const introEl  = document.getElementById("intro");
const themeBtn = document.getElementById("theme-toggle");

/** All questions, newest year first, then paper and question number ascending. */
let questions = [];

/** Topic names in display order, and the search built from them. */
let topics = [];
let search = null;
const slugOf = name => name.toLowerCase().replace(/ and /g, " ").replace(/[^a-z0-9]+/g, "-");

/** Every question's searchable text joined, to tell whether a word appears anywhere. */
let corpus = "";
let hasText = false;

const SITE = "https://steppaper.co.uk";
const DEFAULT_DESCRIPTION = document.querySelector('meta[name="description"]').content;

/** Title, description and canonical URL for the page being shown. */
function setPage(title, description = DEFAULT_DESCRIPTION, path = location.pathname) {
  document.title = title;
  document.querySelector('meta[name="description"]').content = description;
  document.querySelector('link[rel="canonical"]').href = SITE + path;
}

/** { "2021-S2": { "Mark scheme": url, ... } } */
let paperLinkData = {};

/** The current search. Kept when you visit a question and come back. */
let query = "";

/** Where "All questions" goes back to, and which row to scroll to there. */
let archiveUrl = "/";
let lastViewedId = null;

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** "2021-S2-Q1" — the canonical ID used across the project. */
function questionId(q) {
  return `${q.year}-S${q.paper}-Q${q.question}`;
}

function paperId(q) {
  return `${q.year}-S${q.paper}`;
}

function paperName(paper) {
  return `Paper ${ROMAN[paper] ?? paper}`;
}

function hasSolution(q) {
  return (q.solutions ?? []).length > 0;
}

function findById(id) {
  return questions.find(q => questionId(q) === id);
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function link(href, text, className) {
  const a = el("a", className, text);
  a.href = href;
  return a;
}

function textButton(text, onClick) {
  const b = el("button", "textbutton", text);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
}

function plural(n, word) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

function searchUrl(text) {
  return text.trim() ? `/?q=${encodeURIComponent(text.trim()).replace(/%20/g, "+")}` : "/";
}

/** Go to a page of this site without reloading. */
function navigate(url) {
  history.pushState(null, "", url);
  route();
}

function topicLink(name) {
  return link(searchUrl(name.toLowerCase()), name);
}

// ─── Theme ────────────────────────────────────────────────────────────────────
// The starting theme is set by the inline script in index.html.

function isDark() {
  return document.documentElement.dataset.theme === "dark";
}

function updateThemeButton() {
  themeBtn.textContent = isDark() ? "Light mode" : "Dark mode";
}

themeBtn.addEventListener("click", () => {
  const theme = isDark() ? "light" : "dark";
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem("theme", theme); } catch { /* private mode: not remembered */ }
  updateThemeButton();
});

updateThemeButton();

// ─── Searching ────────────────────────────────────────────────────────────────

/** The questions the current search lets through, and the parsed search. */
function results() {
  const parsed = search.parse(query, { isTextWord: word => corpus.includes(` ${word}`) });
  return { parsed, list: questions.filter(q => search.matches(q, parsed)) };
}

// ─── Archive view ─────────────────────────────────────────────────────────────

function showArchive() {
  archiveUrl = searchUrl(query);
  setPage(query.trim() ? `${query.trim()} · STEP Questions` : "STEP Questions", undefined, "/");
  introEl.hidden = false;

  const input = el("input", "search__input");
  input.type = "search";
  input.placeholder = "Try: integration paper III";
  input.setAttribute("aria-label", "Search questions");
  input.setAttribute("aria-describedby", "search-readback");
  input.autocomplete = "off";
  input.spellcheck = false;
  input.value = query;

  const readback = el("p", "search__readback");
  readback.id = "search-readback";
  readback.setAttribute("aria-live", "polite");
  const notes = el("p", "search__notes");
  const index = el("details", "browse");
  index.open = matchMedia("(min-width: 760px)").matches;
  index.append(el("summary", "", "Browse topics, papers and years"));
  const indexBody = el("div", "browse__body");
  index.append(indexBody);
  const tableHolder = el("div", "archive");

  /** Change the search (from typing or a click) and redraw everything below the box. */
  function setQuery(text, { fromInput = false } = {}) {
    query = text;
    if (!fromInput) input.value = text;
    archiveUrl = searchUrl(query);
    history.replaceState(null, "", archiveUrl);
    setPage(query.trim() ? `${query.trim()} · STEP Questions` : "STEP Questions", undefined, "/");
    refresh();
  }

  /** Add words to the end of the search, as a click on the index does. */
  function addWords(words) {
    setQuery(`${query.trim()} ${words}`.trim());
  }

  function refresh() {
    const { parsed, list } = results();
    readback.replaceChildren(...describe(parsed, list));
    notes.replaceChildren(...explain(parsed));
    notes.hidden = !notes.childNodes.length;
    indexBody.replaceChildren(...browseRows(parsed, list, addWords));
    tableHolder.replaceChildren(list.length ? archiveTable(list) : "");
  }

  /** The sentence under the box: how the search was understood, and the count. */
  function describe(parsed, list) {
    const parts = [];
    if (parsed.code) {
      if (list.length) parts.push("Question ", link(`/${parsed.code}`, parsed.code), ".");
      else parts.push(`There is no question ${parsed.code}.`);
    } else if (search.isEmpty(parsed)) {
      parts.push(`All ${list.length} questions.`);
    } else {
      parts.push(`${sentenceFor(parsed)}: ${list.length}.`);
    }
    if (query.trim()) parts.push(" ", textButton("Clear", () => { setQuery(""); input.focus(); }));
    if (list.length > 1) {
      parts.push(" · ", textButton("Pick one for me", () => {
        navigate(`/${questionId(list[Math.floor(Math.random() * list.length)])}`);
      }));
    }
    return parts;
  }

  /** Words the search didn't understand, with a fix to click where there is one. */
  function explain(parsed) {
    const out = [];
    const replaceWord = (word, topic) =>
      setQuery(query.replace(new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i"),
                             topic.toLowerCase()));
    for (const { word, suggestion } of parsed.unknown) {
      if (out.length) out.push(" ");
      out.push(hasText ? `No question mentions “${word}”, so it was left out.` : `Didn't recognise “${word}”.`);
      if (suggestion) {
        out.push(" Did you mean ", textButton(suggestion, () => replaceWord(word, suggestion)), "?");
      }
    }
    for (const { word, topics: options } of parsed.ambiguous) {
      if (out.length) out.push(" ");
      out.push(`“${word}” could mean `);
      options.forEach((topic, i) => {
        if (i) out.push(i === options.length - 1 ? " or " : ", ");
        out.push(textButton(topic, () => replaceWord(word, topic)));
      });
      out.push(".");
    }
    return out;
  }

  input.addEventListener("input", () => setQuery(input.value, { fromInput: true }));
  input.addEventListener("keydown", e => {
    if (e.key === "Escape") setQuery("");
    if (e.key === "Enter") {
      const { parsed, list } = results();
      if (parsed.code && list.length) navigate(`/${parsed.code}`);
    }
  });

  const box = el("div", "search");
  box.append(input, readback, notes);
  mainEl.replaceChildren(box, index, tableHolder);
  refresh();

  // Coming back from a question: put it back in view.
  const row = lastViewedId && document.getElementById(`row-${lastViewedId}`);
  if (row) {
    row.classList.add("is-last");
    row.scrollIntoView({ block: "center" });
  } else {
    window.scrollTo(0, 0);
  }
}

/** "Questions on Integration and on Inequalities from Paper III, in 2015–2019, with my solution" */
function sentenceFor(parsed) {
  const topicText = parsed.groups.map(g => g.join(" or ")).join(" and on ");
  const parts = [];

  if (parsed.papers.size) {
    const names = [...parsed.papers].sort().map(p => ROMAN[p]);
    parts.push(`from ${names.length > 1 ? "Papers" : "Paper"} ${names.join(" and ")}`);
  }
  if (parsed.numbers.size) {
    parts.push(`numbered ${[...parsed.numbers].sort((a, b) => a - b).join(" or ")}`);
  }
  const years = [...[...parsed.years].sort().map(String), ...parsed.ranges.map(([a, b]) => `${a}–${b}`)];
  if (years.length) parts.push(`in ${years.join(" or ")}`);
  if (parsed.yearMin !== null && parsed.yearMax !== null) parts.push(`from ${parsed.yearMin} to ${parsed.yearMax}`);
  else if (parsed.yearMin !== null) parts.push(`from ${parsed.yearMin} on`);
  else if (parsed.yearMax !== null) parts.push(`up to ${parsed.yearMax}`);

  const applied = search.APPLIED.filter(t => topics.includes(t));
  const pureOnly = parsed.pure && applied.every(t => parsed.excluded.has(t));
  if (pureOnly) parts.push("pure only");
  const left = [...parsed.excluded].filter(t => !(pureOnly && applied.includes(t)));
  if (left.length) parts.push(`without ${left.join(" or ")}`);
  if (parsed.withSolution) parts.push("with my solution");
  const terms = [...parsed.words.map(w => w.label), ...parsed.phrases].map(t => `“${t}”`);
  if (terms.length) parts.push(`mentioning ${terms.join(" and ")}`);
  const notTerms = parsed.notWords.map(w => `“${w.label}”`);
  if (notTerms.length) parts.push(`not mentioning ${notTerms.join(" or ")}`);

  const subject = topicText ? `Questions on ${topicText}` : "Questions";
  return [subject, parts.join(", ")].filter(Boolean).join(" ");
}

/**
 * The browse index: what you could add to the search, with how many of the
 * current results each would leave. Entries that would leave none are hidden.
 */
function browseRows(parsed, list, addWords) {
  const rows = [];
  const row = (label, entries) => {
    const shown = entries.filter(e => e.count > 0 || e.count === undefined);
    if (!shown.length) return;
    const p = el("p", "browse__row");
    p.append(el("span", "browse__label", label));
    const items = el("span", "browse__items");
    shown.forEach((e, i) => {
      if (i) items.append(" · ");
      items.append(textButton(e.text, () => addWords(e.words)));
      if (e.count !== undefined) items.append(` ${e.count}`);
    });
    p.append(items);
    rows.push(p);
  };

  const inSearch = new Set(parsed.groups.flat());
  const topicEntries = [];
  const applied = search.APPLIED.filter(t => topics.includes(t));
  if (!parsed.pure && applied.length) {
    topicEntries.push({
      text: "Pure only",
      words: "pure",
      count: list.filter(q => !q.tags.some(t => applied.includes(t))).length,
    });
  }
  for (const topic of topics) {
    if (inSearch.has(topic) || parsed.excluded.has(topic)) continue;
    topicEntries.push({
      text: topic,
      words: topic.toLowerCase(),
      count: list.filter(q => q.tags.includes(topic)).length,
    });
  }
  row("Topics", topicEntries);

  if (!parsed.papers.size) {
    row("Papers", [1, 2, 3].map(p => ({
      text: ROMAN[p], words: `paper ${ROMAN[p]}`, count: list.filter(q => q.paper === p).length,
    })));
  }

  const yearsConstrained = parsed.years.size || parsed.ranges.length ||
    parsed.yearMin !== null || parsed.yearMax !== null;
  if (!yearsConstrained) {
    const years = [...new Set(list.map(q => q.year))].sort();
    row("Years", years.map(y => ({ text: String(y), words: String(y) })));
  }

  if (!parsed.withSolution) {
    row("Has", [{ text: "my solution", words: "with solution", count: list.filter(hasSolution).length }]);
  }
  return rows;
}

/** One table, a <tbody> per paper, with the year as a heading row. */
function archiveTable(list) {
  const table = el("table", "archive__table");
  const head = el("thead");
  const headRow = el("tr");
  for (const [label, cls] of [["Question", "col-code"], [hasText ? "About" : "Topics", "col-topics"], ["Solution", "col-sol"]]) {
    headRow.append(el("th", cls, label));
  }
  head.append(headRow);
  table.append(head);

  let year = null, paper = null, body = null;
  for (const q of list) {
    if (q.year !== year || q.paper !== paper) {
      body = el("tbody");
      const label = el("tr", "archive__paper");
      const th = el("th");
      th.colSpan = 3;
      th.scope = "rowgroup";
      if (q.year !== year) th.append(el("span", "archive__year", String(q.year)));
      th.append(link(`/${paperId(q)}`, paperName(q.paper)));
      label.append(th);
      body.append(label);
      table.append(body);
      year = q.year;
      paper = q.paper;
    }

    const id = questionId(q);
    const row = el("tr");
    row.id = `row-${id}`;
    const code = el("td", "col-code");
    code.append(link(`/${id}`, id));
    row.append(
      code,
      aboutCell(q),
      el("td", "col-sol", hasSolution(q) ? plural(q.solutions.length, "page") : ""),
    );
    body.append(row);
  }
  return table;
}

/** What a question is about: its one-line summary, or its topics until it has one.
 *  Not both: two lines per row made the table hard to scan, and the topics are
 *  still in the browse index and on the question's page. */
function aboutCell(q) {
  const td = el("td", "col-topics");
  td.append(q.summary ? el("span", "about__summary", q.summary)
                      : el("span", "about__topics", q.tags.join(", ")));
  return td;
}

// ─── Question view ────────────────────────────────────────────────────────────

/**
 * The list Previous/Next walk through: the archive's current filter results
 * when the question is one of them, otherwise every question.
 */
function navigationList(q) {
  const { list } = results();
  return list.includes(q) ? list : questions;
}

function showQuestion(q) {
  const id = questionId(q);
  const list = navigationList(q);
  const index = list.indexOf(q);
  lastViewedId = id;
  setPage(`STEP ${q.year} ${paperName(q.paper)}, Question ${q.question} (${id}) · STEP Questions`,
          q.summary ? `STEP ${q.year} ${paperName(q.paper)}, Question ${q.question}: ${q.summary}`
                    : `STEP ${q.year} ${paperName(q.paper)}, Question ${q.question}, with topics${hasSolution(q) ? " and a worked solution" : ""}.`);
  introEl.hidden = true;

  const crumbs = el("p", "crumbs");
  crumbs.append(link(archiveUrl, "All questions"), ` / ${q.year} / `,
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
                 solutionSection(q), examinersLine(q), nav, paperLinks(q));

  mainEl.replaceChildren(article);
  window.scrollTo(0, 0);
}

/**
 * The question image. When it is shown much smaller than it was typeset
 * (on a phone), tapping it opens it full size to zoom and scroll around.
 */
function questionFigure(q, alt = `STEP ${q.year} ${paperName(q.paper)}, Question ${q.question}` +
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

/** "$$ab + cd \\geqslant bc + ad$$ (*)" → the label inside the equation, as \\tag{*}. */
function tagEquations(text) {
  return text.replace(/\$\$([\s\S]+?)\$\$[ \t]*(?:\\q?quad[ \t]*)?\((\*{1,3}|\d{1,2})\)/g,
    (_, maths, label) => `$$${maths.trim()} \\tag{${label}}$$`);
}

/**
 * Text nodes for one paragraph, with \\textit{…}, \\emph{…} and \\textbf{…} outside
 * the maths turned into <em> and <strong>. Each $…$ / $$…$$ stays whole in one
 * text node, so KaTeX's auto-render can find it.
 */
function textWithFormatting(text) {
  const nodes = [];
  for (const part of text.split(/(\$\$[\s\S]+?\$\$|\$[^$]+?\$)/)) {
    if (!part) continue;
    if (part.startsWith("$")) { nodes.push(document.createTextNode(part)); continue; }
    let last = 0;
    for (const m of part.matchAll(/\\(textit|emph|textbf)\{([^{}]*)\}/g)) {
      nodes.push(document.createTextNode(part.slice(last, m.index)));
      nodes.push(el(m[1] === "textbf" ? "strong" : "em", "", m[2]));
      last = m.index + m[0].length;
    }
    nodes.push(document.createTextNode(part.slice(last)));
  }
  return nodes;
}

const KATEX = "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist";
let katexLoading = null;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = Object.assign(document.createElement("script"), { src, onload: resolve, onerror: reject });
    document.head.append(script);
  });
}

async function renderMaths(container) {
  katexLoading ??= (async () => {
    document.head.append(Object.assign(document.createElement("link"),
      { rel: "stylesheet", href: `${KATEX}/katex.min.css` }));
    await loadScript(`${KATEX}/katex.min.js`);
    await loadScript(`${KATEX}/contrib/auto-render.min.js`);
  })();
  try {
    await katexLoading;
    window.renderMathInElement(container, {
      delimiters: [{ left: "$$", right: "$$", display: true }, { left: "$", right: "$", display: false }],
      throwOnError: false,
    });
  } catch (e) {
    console.error("Could not load KaTeX; showing the LaTeX as it is.", e);
  }
}

let viewer = null;

function openFullSize(img) {
  if (!viewer) {
    viewer = el("dialog", "fullsize");
    viewer.setAttribute("aria-label", "Question at full size");
    const close = textButton("Close", () => viewer.close());
    close.classList.add("fullsize__close");
    viewer.append(close, el("img"));
    viewer.addEventListener("click", e => { if (e.target === viewer) viewer.close(); });
    document.body.append(viewer);
  }
  const big = viewer.querySelector("img");
  big.src = img.src;
  big.alt = img.alt;
  viewer.showModal();
  viewer.scrollTo(0, 0);
}

/** The examiners' report data for a question's paper, if there is any. */
function officialFor(year, paper) {
  return paperLinkData[`${year}-S${paper}`] ?? null;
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

/** Under the paper's rules: its grade boundaries, where they were published. */
function boundariesLine(id, year) {
  const b = paperLinkData[id]?.boundaries;
  const p = el("p", "paper__boundaries");
  if (b) p.append(`Grade boundaries, out of 120: S ${b.S}, 1: ${b["1"]}, 2: ${b["2"]}, 3: ${b["3"]}.`);
  else if (year === 2017 || year === 2018) p.append(`Grade boundaries for ${year} were not published with the reports.`);
  return p;
}

/** Under the question: the rest of its paper, then the ones with solutions. */
function paperLinks(q) {
  const paper = questions.filter(o => o.year === q.year && o.paper === q.paper);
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

// ─── Mock timer: 3 hours, kept across pages and reloads ───────────────────────

const TIMER_KEY = "mockTimer";
const timerEl = el("div", "timer");
timerEl.hidden = true;
let timerTick = null;

function timerState() {
  try { return JSON.parse(localStorage.getItem(TIMER_KEY)); } catch { return null; }
}

function saveTimer(state) {
  if (state) localStorage.setItem(TIMER_KEY, JSON.stringify(state));
  else localStorage.removeItem(TIMER_KEY);
  renderTimer();
}

function startTimer(paper) {
  saveTimer({ paper, end: Date.now() + 3 * 60 * 60 * 1000 });
}

function clock(ms) {
  const s = Math.ceil(ms / 1000);
  const two = n => String(n).padStart(2, "0");
  return `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
}

/** A line at the foot of the screen: "2021-S2 · 2:41:07 left · Pause · Stop". */
function renderTimer() {
  clearInterval(timerTick);
  const state = timerState();
  if (!state) { timerEl.hidden = true; return; }
  timerEl.hidden = false;
  const paused = state.paused != null;
  const left = () => Math.max(0, paused ? state.paused : state.end - Date.now());
  const time = el("span", "timer__time");
  const show = () => { time.textContent = left() ? `${clock(left())} left${paused ? " (paused)" : ""}` : "Time is up"; };
  show();
  const pause = paused
    ? textButton("Resume", () => saveTimer({ paper: state.paper, end: Date.now() + state.paused }))
    : textButton("Pause", () => saveTimer({ paper: state.paper, paused: left() }));
  timerEl.replaceChildren(link(`/${state.paper}`, state.paper), " · ", time, " · ",
                          ...(left() ? [pause, " · "] : []), textButton("Stop", () => saveTimer(null)));
  if (!paused && left()) {
    timerTick = setInterval(() => {
      show();
      if (!left()) renderTimer();  // drop the Pause button once time is up
    }, 1000);
  }
}

// ─── Paper view: the whole paper, ready to print ──────────────────────────────

function showPaper(id) {
  const paper = questions.filter(q => paperId(q) === id);
  if (!paper.length) return showMessage(`There is no paper called “${id}”.`);
  const { year, paper: number } = paper[0];
  setPage(`STEP ${year} ${paperName(number)} · STEP Questions`,
          `All ${paper.length} questions of STEP ${year} ${paperName(number)} on one page, ready to print.`);
  introEl.hidden = true;

  const crumbs = el("p", "crumbs");
  crumbs.append(link(archiveUrl, "All questions"), ` / ${year}`);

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

function showMessage(message) {
  setPage("STEP Questions");
  introEl.hidden = true;
  const p = el("p", "message", message + " ");
  p.append(link("/", "Back to all questions."));
  mainEl.replaceChildren(p);
}

// ─── Routing ──────────────────────────────────────────────────────────────────

/** Show whatever page the URL names. */
function route() {
  if (redirectOldLink()) return;
  const path = decodeURIComponent(location.pathname.slice(1)).replace(/\/$/, "");

  if (!path || path === "index.html") {
    query = new URLSearchParams(location.search).get("q") ?? "";
    return showArchive();
  }
  if (/^\d{4}-S[1-3]$/.test(path)) return showPaper(path);

  const q = findById(path);
  if (!q) return showMessage(`There is no page called “${path}”.`);
  showQuestion(q);
}

/** Links from before real URLs: #2021-S2-Q1, #search/words, #topic/slug. */
function redirectOldLink() {
  const old = decodeURIComponent(location.hash.slice(1));
  if (!old) return false;
  let url = `/${old}`;
  if (old.startsWith("search/")) url = searchUrl(old.slice("search/".length));
  if (old.startsWith("topic/")) {
    const topic = topics.find(t => slugOf(t) === old.slice("topic/".length));
    url = searchUrl(topic ? topic.toLowerCase() : "");
  }
  history.replaceState(null, "", url);
  route();
  return true;
}

function currentQuestion() {
  return findById(decodeURIComponent(location.pathname.slice(1)));
}

function step(delta) {
  const q = currentQuestion();
  if (!q) return;
  const list = navigationList(q);
  const target = list[list.indexOf(q) + delta];
  if (target) navigate(`/${questionId(target)}`);
}

// Links within the site change the page without reloading it.
document.addEventListener("click", e => {
  const a = e.target.closest("a[href]");
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (a.target || a.hasAttribute("download")) return;
  const url = new URL(a.href);
  if (url.origin !== location.origin || url.pathname.startsWith("/assets/")) return;
  e.preventDefault();
  navigate(url.pathname + url.search);
});

window.addEventListener("popstate", route);

document.addEventListener("keydown", e => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.target.closest("input, textarea, select")) return; // let form fields use arrows
  if (e.key === "ArrowLeft")  step(-1);
  if (e.key === "ArrowRight") step(+1);
});


// ─── Start ────────────────────────────────────────────────────────────────────

async function fetchJson(url) {
  const res = await fetch(url);
  // A missing file comes back as the site's own page (Firebase serves
  // index.html for every unknown path), so check it really is JSON.
  if (!res.ok || !res.headers.get("content-type")?.includes("json")) {
    throw new Error(`${url} is missing`);
  }
  return res.json();
}

/** Gemini's tags for one question, turned into the site's topics (no repeats). */
function topicsFor(tags, topicOfTag) {
  return [...new Set(tags.map(t => topicOfTag.get(t)).filter(Boolean))];
}

async function init() {
  document.body.append(timerEl);
  renderTimer();
  addEventListener("storage", e => { if (e.key === TIMER_KEY) renderTimer(); });  // other tabs
  // Only the question list is essential; the rest degrade gracefully.
  const [questionsResult, tagsResult, topicsResult, linksResult, textResult] = await Promise.allSettled([
    fetchJson("/data/questions.json"),
    fetchJson("/data/question_tags.json"),
    fetchJson("/data/topics.json"),
    fetchJson("/data/paper_links.json"),
    fetchJson("/data/question_text.json"),
  ]);

  if (questionsResult.status === "rejected") {
    console.error("Could not load questions:", questionsResult.reason);
    const p = el("p", "message", "Could not load the question list. ");
    const retry = link(location.href, "Try again.");
    retry.addEventListener("click", e => { e.preventDefault(); location.reload(); });
    p.append(retry);
    mainEl.replaceChildren(p);
    return;
  }
  for (const r of [tagsResult, topicsResult, linksResult]) {
    if (r.status === "rejected") console.error(r.reason);
  }
  if (textResult.status === "rejected") {
    console.info("No question text yet. Run scripts/extract_text.py to add it.");
  }

  const tagsByFile = tagsResult.value ?? {};
  const topicGroups = Object.entries(topicsResult.value ?? {}).filter(([name]) => !name.startsWith("_"));
  topics = topicGroups.map(([name]) => name);
  search = createSearch(topicGroups);
  const topicOfTag = new Map(topicGroups.flatMap(([name, tags]) => tags.map(t => [t, name])));
  paperLinkData = linksResult.value ?? {};

  questions = questionsResult.value;
  const textById = textResult.value ?? {};
  for (const q of questions) {
    q.tags = topicsFor(tagsByFile[q.file] ?? [], topicOfTag);
    const found = textById[questionId(q)];
    if (found) {
      q.text = found.text;
      q.summary = found.summary?.trim().replace(/\.$/, "");  // some end in a full stop, most don't
      q.searchText = searchableText(`${found.text} ${found.summary}`);
    }
  }
  hasText = questions.some(q => q.text);
  corpus = questions.map(q => q.searchText ?? "").join("\n");

  questions.sort((a, b) =>
    b.year - a.year || a.paper - b.paper || a.question - b.question);

  const years = questions.map(q => q.year);
  introEl.textContent =
    `Every STEP question from ${Math.min(...years)} to ${Math.max(...years)}, ` +
    `${questions.length} in all. ${questions.filter(hasSolution).length} of them ` +
    `have my worked solutions so far.`;

  route();
}

init();
