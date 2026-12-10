/**
 * STEP question browser.
 *
 * Views, chosen by the URL hash:
 *   (empty)            every question, with the search box and browse index
 *   #search/<words>    the same, searched (see js/search.js for the words)
 *   #topic/integration an older link: the same as #search/integration
 *   #2021-S2           a whole paper on one page, ready to print
 *   #2021-S2-Q1        one question: image, topics, solution
 *
 * Data:
 *   data/questions.json      the questions and their solution pages
 *   data/question_tags.json  Gemini's tags per question (optional)
 *   data/topics.json         the site's topics, each a group of those tags
 *   data/paper_links.json    official mark schemes / reports per paper (optional)
 */

import { createSearch } from "./search.js";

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

/** { "2021-S2": { "Mark scheme": url, ... } } */
let paperLinkData = {};

/** The current search. Kept when you visit a question and come back. */
let query = "";

/** Where "All questions" goes back to, and which row to scroll to there. */
let archiveHash = "#";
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

function searchHash(text) {
  return text.trim() ? `#search/${encodeURIComponent(text.trim())}` : "#";
}

function topicLink(name) {
  return link(searchHash(name.toLowerCase()), name);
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
  const parsed = search.parse(query);
  return { parsed, list: questions.filter(q => search.matches(q, parsed)) };
}

// ─── Archive view ─────────────────────────────────────────────────────────────

function showArchive() {
  archiveHash = searchHash(query);
  document.title = query.trim() ? `${query.trim()} · STEP Questions` : "STEP Questions";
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
    archiveHash = searchHash(query);
    history.replaceState(null, "", archiveHash === "#" ? location.pathname : archiveHash);
    document.title = query.trim() ? `${query.trim()} · STEP Questions` : "STEP Questions";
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
      if (list.length) parts.push("Question ", link(`#${parsed.code}`, parsed.code), ".");
      else parts.push(`There is no question ${parsed.code}.`);
    } else if (search.isEmpty(parsed)) {
      parts.push(`All ${list.length} questions.`);
    } else {
      parts.push(`${sentenceFor(parsed)}: ${list.length}.`);
    }
    if (query.trim()) parts.push(" ", textButton("Clear", () => { setQuery(""); input.focus(); }));
    if (list.length > 1) {
      parts.push(" · ", textButton("Pick one for me", () => {
        location.hash = questionId(list[Math.floor(Math.random() * list.length)]);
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
      out.push(`Didn't recognise “${word}”.`);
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
      if (parsed.code && list.length) location.hash = parsed.code;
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

/** "Integration and Inequalities questions from Paper III, 2015–2019, with my solution" */
function sentenceFor(parsed) {
  const topicText = parsed.groups.map(g => g.join(" or ")).join(" and ");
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

  const subject = topicText ? `${topicText} questions` : "Questions";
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
  for (const [label, cls] of [["Question", "col-code"], ["Topics", "col-topics"], ["Solution", "col-sol"]]) {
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
      th.append(link(`#${paperId(q)}`, paperName(q.paper)));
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
    code.append(link(`#${id}`, id));
    row.append(
      code,
      el("td", "col-topics", q.tags.join(", ")),
      el("td", "col-sol", hasSolution(q) ? plural(q.solutions.length, "page") : ""),
    );
    body.append(row);
  }
  return table;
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
  document.title = `${id} · STEP Questions`;
  introEl.hidden = true;

  const crumbs = el("p", "crumbs");
  crumbs.append(link(archiveHash, "All questions"), ` / ${q.year} / `,
                link(`#${paperId(q)}`, paperName(q.paper)));

  const heading = el("h1", "page__title", id);

  const topicsLine = el("p", "question__topics");
  q.tags.forEach((tag, i) => {
    if (i) topicsLine.append(", ");
    topicsLine.append(topicLink(tag));
  });

  const nav = el("nav", "question__nav");
  nav.setAttribute("aria-label", "Previous and next question");
  nav.append(navLink(list[index - 1], "prev"), navLink(list[index + 1], "next"));

  const article = el("article", "question");
  article.append(crumbs, heading, topicsLine, questionFigure(q),
                 solutionSection(q), nav, paperLinks(q));

  mainEl.replaceChildren(article);
  window.scrollTo(0, 0);
}

/**
 * The question image. When it is shown much smaller than it was typeset
 * (on a phone), tapping it opens it full size to zoom and scroll around.
 */
function questionFigure(q, alt = `STEP ${q.year} ${paperName(q.paper)}, Question ${q.question}`) {
  const figure = el("figure", "question__figure");
  const img = el("img");
  img.src = q.file;
  img.alt = alt;
  img.addEventListener("click", () => {
    if (img.clientWidth < 700) openFullSize(img);
  });
  figure.append(img);
  return figure;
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

/** Under the question: the rest of its paper, then the ones with solutions. */
function paperLinks(q) {
  const paper = questions.filter(o => o.year === q.year && o.paper === q.paper);
  const box = el("div", "paper-links");
  box.append(
    numberLine(`${paperName(q.paper)}, ${q.year}:`, paper, q),
    numberLine("With solutions:", paper.filter(hasSolution), q, "none yet"),
  );
  return box;
}

function numberLine(label, list, current, emptyText) {
  const p = el("p", "", label);
  if (!list.length) p.append(` ${emptyText}`);
  for (const o of list) {
    p.append(" ");
    if (o === current) {
      const b = el("strong", "", String(o.question));
      b.setAttribute("aria-current", "page");
      p.append(b);
    } else {
      p.append(link(`#${questionId(o)}`, String(o.question)));
    }
  }
  return p;
}

/**
 * The solution, collapsed. The images are only added when it is first
 * opened, so they don't load until needed.
 */
function solutionSection(q) {
  const section = el("section", "solution");
  const pages = q.solutions ?? [];
  if (!pages.length) {
    section.append(el("p", "solution__missing", "No solution yet."));
    return section;
  }

  const details = el("details");
  const summary = el("summary", "", "My solution");
  summary.append(el("span", "", ` (${plural(pages.length, "page")})`));
  details.append(summary);

  details.addEventListener("toggle", () => {
    if (!details.open || details.querySelector("img")) return;
    pages.forEach((src, i) => {
      const img = el("img");
      img.src = src;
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
  const a = link(`#${id}`, direction === "prev" ? `← ${id}` : `${id} →`);
  a.rel = direction;
  return a;
}

// ─── Paper view: the whole paper, ready to print ──────────────────────────────

function showPaper(id) {
  const paper = questions.filter(q => paperId(q) === id);
  if (!paper.length) return showMessage(`There is no paper called “${id}”.`);
  const { year, paper: number } = paper[0];
  document.title = `${year} ${paperName(number)} · STEP Questions`;
  introEl.hidden = true;

  const crumbs = el("p", "crumbs");
  crumbs.append(link(archiveHash, "All questions"), ` / ${year}`);

  const heading = el("h1", "page__title", `STEP ${year}, ${paperName(number)}`);

  const rules = el("p", "paper__rules",
    `${plural(paper.length, "question")}, 3 hours. Answer as many as you like; your best six count.`);

  const tools = el("p", "paper__tools");
  tools.append(textButton("Print this paper", () => window.print()));
  tools.append(" · Mark scheme and examiners' report: ");
  const official = paperLinkData[id];
  if (official && Object.keys(official).length) {
    Object.entries(official).forEach(([label, url], i) => {
      tools.append(i ? ", " : "", link(url, label));
    });
  } else {
    tools.append(link(OCR_STEP_PAGE, "OCR's STEP page"));
  }

  const list = el("ol", "paper__questions");
  for (const q of paper) {
    const item = el("li", "paper__question");
    const label = el("h2", "paper__label");
    label.append(link(`#${questionId(q)}`, `Question ${q.question}`));
    item.append(label, questionFigure(q, `Question ${q.question}`));
    list.append(item);
  }

  mainEl.replaceChildren(crumbs, heading, rules, tools, list);
  window.scrollTo(0, 0);
}

function showMessage(message) {
  document.title = "STEP Questions";
  introEl.hidden = true;
  const p = el("p", "message", message + " ");
  p.append(link("#", "Back to all questions."));
  mainEl.replaceChildren(p);
}

// ─── Routing ──────────────────────────────────────────────────────────────────

/** Show whatever the URL hash names. */
function route() {
  const id = decodeURIComponent(location.hash.slice(1));

  if (!id || id.startsWith("search/")) {
    query = id.slice("search/".length);
    return showArchive();
  }
  if (id.startsWith("topic/")) {
    // Older topic links: search for that topic instead.
    const topic = topics.find(t => slugOf(t) === id.slice("topic/".length));
    if (!topic) return showMessage(`There is no topic called “${id.slice(6)}”.`);
    query = topic.toLowerCase();
    history.replaceState(null, "", searchHash(query));
    return showArchive();
  }
  if (/^\d{4}-S[1-3]$/.test(id)) return showPaper(id);

  const q = findById(id);
  if (!q) return showMessage(`There is no question called “${id}”.`);
  showQuestion(q);
}

function step(delta) {
  const q = findById(decodeURIComponent(location.hash.slice(1)));
  if (!q) return;
  const list = navigationList(q);
  const target = list[list.indexOf(q) + delta];
  if (target) location.hash = questionId(target);
}

document.addEventListener("keydown", e => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.target.closest("input, textarea, select")) return; // let form fields use arrows
  if (e.key === "ArrowLeft")  step(-1);
  if (e.key === "ArrowRight") step(+1);
});

window.addEventListener("hashchange", route);

// ─── Start ────────────────────────────────────────────────────────────────────

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status} ${res.statusText}`);
  return res.json();
}

/** Gemini's tags for one question, turned into the site's topics (no repeats). */
function topicsFor(tags, topicOfTag) {
  return [...new Set(tags.map(t => topicOfTag.get(t)).filter(Boolean))];
}

async function init() {
  // Only the question list is essential; the rest degrade gracefully.
  const [questionsResult, tagsResult, topicsResult, linksResult] = await Promise.allSettled([
    fetchJson("data/questions.json"),
    fetchJson("data/question_tags.json"),
    fetchJson("data/topics.json"),
    fetchJson("data/paper_links.json"),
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

  const tagsByFile = tagsResult.value ?? {};
  const topicGroups = Object.entries(topicsResult.value ?? {}).filter(([name]) => !name.startsWith("_"));
  topics = topicGroups.map(([name]) => name);
  search = createSearch(topicGroups);
  const topicOfTag = new Map(topicGroups.flatMap(([name, tags]) => tags.map(t => [t, name])));
  paperLinkData = linksResult.value ?? {};

  questions = questionsResult.value;
  for (const q of questions) q.tags = topicsFor(tagsByFile[q.file] ?? [], topicOfTag);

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
