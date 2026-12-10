/**
 * STEP question browser.
 *
 * Two views, chosen by the URL hash:
 *   (empty)       the archive: every question in one table, grouped by year
 *                 and paper, filterable by text, paper and "has a solution".
 *   #2021-S2-Q1   one question: its image, topics, solution and neighbours.
 *
 * Data: data/questions.json (+ optional topic tags in data/question_tags.json).
 */

const QUESTIONS_JSON = "data/questions.json";
const TAGS_JSON      = "data/question_tags.json"; // { "<image path>": ["Algebra", ...] }
const ROMAN = { 1: "I", 2: "II", 3: "III" };

const mainEl   = document.getElementById("main");
const introEl  = document.getElementById("intro");
const themeBtn = document.getElementById("theme-toggle");

/** All questions, newest year first, then paper and question number ascending. */
let questions = [];

/** Archive filters. Kept here so they survive a visit to a question and back. */
const filters = { text: "", paper: 0, solvedOnly: false };

/** The last question opened, so the archive can scroll back to it. */
let lastViewedId = null;

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** "2021-S2-Q1" — the canonical ID used across the project. */
function questionId(q) {
  return `${q.year}-S${q.paper}-Q${q.question}`;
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

function plural(n, word) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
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

// ─── Filtering ────────────────────────────────────────────────────────────────

/**
 * Matches "2021", "2021 S2", "2021-S2-Q1", "2021 2 1" and similar.
 * Groups: year, paper (optional), question (optional).
 */
const ID_PATTERN = /^(\d{4})(?:[\s-]*s?([1-3]))?(?:[\s-]*q?(\d{1,2}))?$/i;

/**
 * Build a test function for the search text.
 * - Something shaped like a question ID matches that year / paper / question exactly.
 * - Anything else matches topics containing the text (case-insensitive).
 */
function textMatcher(query) {
  const text = query.trim().toLowerCase();
  if (!text) return () => true;

  const id = text.match(ID_PATTERN);
  if (id) {
    const [, year, paper, question] = id.map(Number);
    return q =>
      q.year === year &&
      (!paper    || q.paper === paper) &&
      (!question || q.question === question);
  }

  return q => q.tags.some(tag => tag.toLowerCase().includes(text));
}

/** The questions the archive filters currently let through. */
function filtered() {
  const matchesText = textMatcher(filters.text);
  return questions.filter(q =>
    matchesText(q) &&
    (!filters.paper || q.paper === filters.paper) &&
    (!filters.solvedOnly || hasSolution(q)));
}

// ─── Archive view ─────────────────────────────────────────────────────────────

function showArchive() {
  document.title = "STEP Questions";
  introEl.hidden = false;

  const search = el("input", "filters__search");
  search.type = "search";
  search.placeholder = "Search: 2021 S2, or a topic";
  search.setAttribute("aria-label", "Search by question or topic");
  search.autocomplete = "off";
  search.value = filters.text;

  const paperLinks = el("span", "filters__group");
  paperLinks.append(el("span", "filters__label", "Paper"));
  for (const [value, label] of [[0, "all"], [1, "I"], [2, "II"], [3, "III"]]) {
    const b = el("button", "textbutton", label);
    b.type = "button";
    b.setAttribute("aria-pressed", String(filters.paper === value));
    b.addEventListener("click", () => { filters.paper = value; refresh(); });
    paperLinks.append(b);
  }

  const solved = el("button", "textbutton", "only ones with solutions");
  solved.type = "button";
  solved.setAttribute("aria-pressed", String(filters.solvedOnly));
  solved.addEventListener("click", () => { filters.solvedOnly = !filters.solvedOnly; refresh(); });

  const count = el("p", "filters__count");
  const tableHolder = el("div", "archive");

  const filterRow = el("div", "filters");
  filterRow.append(search, paperLinks, solved);

  function refresh() {
    for (const b of paperLinks.querySelectorAll("button")) {
      b.setAttribute("aria-pressed", String(b.textContent === (ROMAN[filters.paper] ?? "all")));
    }
    solved.setAttribute("aria-pressed", String(filters.solvedOnly));

    const list = filtered();
    const filtering = list.length !== questions.length;
    count.hidden = !filtering;
    count.textContent =
      list.length === 0 ? (filters.text ? `No questions match “${filters.text}”. ` : "No questions match these filters. ")
      : list.length === 1 ? "1 question matches. "
      : `${list.length} questions match. `;
    if (filtering) count.append(clearButton());
    tableHolder.replaceChildren(list.length ? archiveTable(list) : "");
  }

  function clearButton() {
    const b = el("button", "textbutton", "Show all questions.");
    b.type = "button";
    b.addEventListener("click", () => {
      Object.assign(filters, { text: "", paper: 0, solvedOnly: false });
      search.value = "";
      refresh();
      search.focus();
    });
    return b;
  }

  search.addEventListener("input", () => { filters.text = search.value; refresh(); });
  search.addEventListener("keydown", e => {
    if (e.key === "Escape") { search.value = filters.text = ""; refresh(); }
  });

  mainEl.className = "page page--archive";
  mainEl.replaceChildren(filterRow, count, tableHolder);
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
      const th = el("th", "", "");
      th.colSpan = 3;
      th.scope = "rowgroup";
      if (q.year !== year) th.append(el("span", "archive__year", String(q.year)));
      th.append(el("span", "archive__paper-name", paperName(q.paper)));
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
    code.append(link(`#${id}`, id, "code"));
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
  const list = filtered();
  return list.includes(q) ? list : questions;
}

function showQuestion(q) {
  const id = questionId(q);
  const list = navigationList(q);
  const index = list.indexOf(q);
  lastViewedId = id;
  document.title = `${id} · STEP Questions`;
  introEl.hidden = true;

  // Heading: the code, then the topics as links back to the archive.
  const crumbs = el("p", "crumbs");
  crumbs.append(link("#", "All questions"), ` / ${q.year} / ${paperName(q.paper)}`);

  const heading = el("h1", "question__code", id);

  const topics = el("p", "question__topics");
  q.tags.forEach((tag, i) => {
    if (i) topics.append(", ");
    const a = link("#", tag);
    a.title = `All questions on ${tag}`;
    a.addEventListener("click", () => {
      Object.assign(filters, { text: tag, paper: 0, solvedOnly: false });
    });
    topics.append(a);
  });

  // The question image, with the rest of its paper in the margin.
  const figure = el("figure", "question__figure");
  const img = el("img");
  img.src = q.file;
  img.alt = `STEP ${q.year} ${paperName(q.paper)}, Question ${q.question}`;
  figure.append(img);


  const nav = el("nav", "question__nav");
  nav.setAttribute("aria-label", "Previous and next question");
  nav.append(navLink(list[index - 1], "prev"), navLink(list[index + 1], "next"));

  const article = el("article", "question");
  article.append(crumbs, heading, topics, figure, solutionSection(q), nav, paperLinks(q));

  mainEl.className = "page page--question";
  mainEl.replaceChildren(article);
  window.scrollTo(0, 0);
}

/**
 * Under the question: the rest of its paper, then the ones with solutions.
 * Two plain lines say what they are, so nothing needs a key.
 */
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
  summary.append(el("span", "solution__pages", ` (${plural(pages.length, "page")})`));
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
  const a = link(`#${id}`, direction === "prev" ? `← ${id}` : `${id} →`, `question__${direction}`);
  a.rel = direction;
  return a;
}

function showMessage(message) {
  document.title = "STEP Questions";
  introEl.hidden = true;
  const p = el("p", "message", message + " ");
  p.append(link("#", "Back to all questions."));
  mainEl.className = "page";
  mainEl.replaceChildren(p);
}

// ─── Routing ──────────────────────────────────────────────────────────────────

/** Show whatever the URL hash names. */
function route() {
  const id = decodeURIComponent(location.hash.slice(1));
  if (!id) return showArchive();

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
  if (e.target.closest("input, textarea")) return; // let the search box use arrows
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

async function init() {
  // Tags are optional: if they fail to load, the site still works without them.
  const [questionsResult, tagsResult] = await Promise.allSettled([
    fetchJson(QUESTIONS_JSON),
    fetchJson(TAGS_JSON),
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
  if (tagsResult.status === "rejected") {
    console.error("Could not load tags:", tagsResult.reason);
  }

  const tagsByFile = tagsResult.value ?? {};
  questions = questionsResult.value;
  for (const q of questions) q.tags = tagsByFile[q.file] ?? [];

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
