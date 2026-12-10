/**
 * STEP question browser.
 *
 * Loads data/questions.json (+ topic tags), lists every question grouped by
 * year and paper, and shows the selected question's image, tags and solution
 * with previous/next navigation. The sidebar can be filtered by question ID
 * or tag. The selected question is kept in the URL hash, e.g. #2021-S2-Q1.
 */

const QUESTIONS_JSON = "data/questions.json";
const TAGS_JSON      = "data/question_tags.json"; // { "<image path>": ["Algebra", ...] }
const ROMAN = { 1: "I", 2: "II", 3: "III" };

const listEl   = document.getElementById("paper-list");
const viewerEl = document.getElementById("viewer");
const searchEl = document.getElementById("search");
const countEl  = document.getElementById("search-count");
const themeBtn = document.getElementById("theme-toggle");

/** All questions, newest year first, then paper and question number ascending. */
let questions = [];

/** Questions matching the search box (all of them when it is empty). */
let visible = [];

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** "2021-S2-Q1" — the canonical ID used across the project. */
function questionId(q) {
  return `${q.year}-S${q.paper}-Q${q.question}`;
}

function imagePath(q) {
  return `assets/images/questions/${q.year}/S${q.paper}/Q${q.question}.png`;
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

// ─── Theme ────────────────────────────────────────────────────────────────────
// The starting theme is set by the inline script in index.html.

function isDark() {
  return document.documentElement.dataset.theme === "dark";
}

// Simple line icons (24×24, drawn with the current text colour).
const ICONS = {
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  sun:  '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
};

function updateThemeButton() {
  const dark = isDark();
  themeBtn.innerHTML =
    `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor"
          stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
       ${dark ? ICONS.sun : ICONS.moon}
     </svg>`;
  themeBtn.title = dark ? "Switch to light mode" : "Switch to dark mode";
  themeBtn.setAttribute("aria-label", themeBtn.title);
}

themeBtn.addEventListener("click", () => {
  const theme = isDark() ? "light" : "dark";
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem("theme", theme); } catch { /* private mode: not remembered */ }
  updateThemeButton();
});

updateThemeButton();

// ─── Search ───────────────────────────────────────────────────────────────────

/**
 * Matches "2021", "2021 S2", "2021-S2-Q1", "2021 2 1" and similar.
 * Groups: year, paper (optional), question (optional).
 */
const ID_PATTERN = /^(\d{4})(?:[\s-]*s?([1-3]))?(?:[\s-]*q?(\d{1,2}))?$/i;

/**
 * Build a test function for a search query.
 * - Something shaped like a question ID matches that year / paper / question exactly.
 * - Anything else matches tags containing the text (case-insensitive).
 */
function makeMatcher(query) {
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

/** Filter the sidebar to the questions matching the search box. */
function applySearch() {
  const matches = makeMatcher(searchEl.value);
  visible = questions.filter(matches);
  const visibleIds = new Set(visible.map(questionId));

  for (const link of listEl.querySelectorAll(".paper-list__q")) {
    link.hidden = !visibleIds.has(link.dataset.id);
  }
  // Hide papers, then years, that have nothing left to show.
  for (const group of listEl.querySelectorAll(".paper-list__paper-group, .paper-list__year-group")) {
    group.hidden = !group.querySelector(".paper-list__q:not([hidden])");
  }

  const filtering = searchEl.value.trim() !== "";
  countEl.hidden = !filtering;
  countEl.textContent = visible.length === 0
    ? "No matching questions"
    : `${visible.length} question${visible.length === 1 ? "" : "s"}`;

  route(); // previous/next depend on what is visible
}

function searchFor(text) {
  searchEl.value = text;
  applySearch();
}

searchEl.addEventListener("input", applySearch);
searchEl.addEventListener("keydown", e => {
  if (e.key === "Escape") searchFor("");
});

// ─── Sidebar ──────────────────────────────────────────────────────────────────

/** Build the year → paper → question-button list. */
function renderSidebar() {
  listEl.replaceChildren();

  let yearGroup = null;
  let paperGroup = null;
  let grid = null;

  for (const q of questions) {
    if (!yearGroup || yearGroup.dataset.year !== String(q.year)) {
      yearGroup = el("section", "paper-list__year-group");
      yearGroup.dataset.year = q.year;
      yearGroup.append(el("h2", "paper-list__year", String(q.year)));
      listEl.append(yearGroup);
      paperGroup = null;
    }
    if (!paperGroup || paperGroup.dataset.paper !== String(q.paper)) {
      paperGroup = el("div", "paper-list__paper-group");
      paperGroup.dataset.paper = q.paper;
      grid = el("div", "paper-list__grid");
      paperGroup.append(el("h3", "paper-list__paper", `Paper ${ROMAN[q.paper] ?? q.paper}`), grid);
      yearGroup.append(paperGroup);
    }

    const link = el("a", "paper-list__q", String(q.question));
    link.href = `#${questionId(q)}`;
    link.dataset.id = questionId(q);
    link.title = [questionId(q), ...q.tags].join("\n");
    grid.append(link);
  }
}

function highlightInSidebar(id) {
  listEl.querySelector(".active")?.classList.remove("active");
  const link = id && listEl.querySelector(`[data-id="${id}"]`);
  if (link) {
    link.classList.add("active");
    link.scrollIntoView({ block: "nearest" });
  }
}

// ─── Viewer ───────────────────────────────────────────────────────────────────

/**
 * The list Previous/Next walk through: the search results when the current
 * question is one of them, otherwise every question.
 */
function navigationList(q) {
  return visible.includes(q) ? visible : questions;
}

function showQuestion(q) {
  const id = questionId(q);
  const list = navigationList(q);
  const index = list.indexOf(q);

  const title = el("h1", "question-title",
    `${q.year} · Paper ${ROMAN[q.paper] ?? q.paper} · Q${q.question}`);

  const tags = el("div", "tags");
  for (const tag of q.tags) {
    const chip = el("button", "tag", tag);
    chip.type = "button";
    chip.title = `Show all questions tagged “${tag}”`;
    chip.addEventListener("click", () => searchFor(tag));
    tags.append(chip);
  }

  const img = el("img");
  img.src = imagePath(q);
  img.alt = `STEP ${q.year} Paper ${q.paper} Question ${q.question}`;
  const card = el("div", "question-content");
  card.append(img);

  const nav = el("div", "question-nav");
  nav.append(navLink(list[index - 1], "← Previous"), navLink(list[index + 1], "Next →"));

  // Re-rendering the same question (e.g. after a search) keeps the scroll
  // position and an open solution; a new question starts at the top.
  const sameQuestion = viewerEl.dataset.id === id;
  const solution = sameQuestion
    ? viewerEl.querySelector(".solution, .solution-missing")
    : solutionSection(q);

  viewerEl.replaceChildren(title, tags, card, solution, nav);
  viewerEl.dataset.id = id;
  if (!sameQuestion) viewerEl.parentElement.scrollTop = 0;
  document.title = `${id} · STEP Questions`;
  highlightInSidebar(id);
}

/**
 * A collapsible "Show solution" box. The solution images are only added
 * to the page when it is first opened, so they don't load until needed.
 */
function solutionSection(q) {
  const pages = q.solutions ?? [];
  if (!pages.length) return el("p", "solution-missing", "No solution yet.");

  const label = `Show solution (${pages.length} page${pages.length === 1 ? "" : "s"})`;
  const details = el("details", "solution");
  const summary = el("summary", "btn", label);
  details.append(summary);

  details.addEventListener("toggle", () => {
    summary.textContent = details.open ? "Hide solution" : label;
    if (!details.open || details.querySelector("img")) return;
    pages.forEach((src, i) => {
      const img = el("img");
      img.src = src;
      img.alt = `Solution to ${questionId(q)}, page ${i + 1}`;
      img.loading = "lazy";
      details.append(img);
    });
  });

  return details;
}

/** A link to question `q`, or a disabled placeholder when there is none. */
function navLink(q, label) {
  if (!q) {
    const span = el("span", "btn btn--disabled", label);
    span.setAttribute("aria-disabled", "true");
    return span;
  }
  const link = el("a", "btn", label);
  link.href = `#${questionId(q)}`;
  return link;
}

function showEmpty(message) {
  viewerEl.replaceChildren(el("p", "viewer__empty", message));
  delete viewerEl.dataset.id;
  document.title = "STEP Questions";
  highlightInSidebar(null);
}

// ─── Routing ──────────────────────────────────────────────────────────────────

/** Show whatever question the URL hash names. */
function route() {
  const id = decodeURIComponent(location.hash.slice(1));
  if (!id) return showEmpty("← Select a question to begin");

  const q = findById(id);
  if (!q) return showEmpty(`No question called “${id}”.`);
  showQuestion(q);
}

function step(delta) {
  const q = findById(location.hash.slice(1));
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
    showEmpty("Could not load the question list.");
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

  renderSidebar();
  applySearch(); // also shows the question named in the URL
}

init();
