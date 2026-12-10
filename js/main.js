/**
 * Minimal STEP question browser.
 *
 * Loads data/questions.json, lists every question grouped by year and paper,
 * and shows the selected question's image with previous/next navigation.
 * The selected question is kept in the URL hash, e.g. #2021-S2-Q1.
 */

const QUESTIONS_JSON = "data/questions.json";
const TAGS_JSON      = "data/question_tags.json"; // { "<image path>": ["Algebra", ...] }
const ROMAN = { 1: "I", 2: "II", 3: "III" };

const listEl   = document.getElementById("paper-list");
const viewerEl = document.getElementById("viewer");

/** All questions, newest year first, then paper and question number ascending. */
let questions = [];

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** "2021-S2-Q1" — the canonical ID used across the project. */
function questionId(q) {
  return `${q.year}-S${q.paper}-Q${q.question}`;
}

function imagePath(q) {
  return `assets/images/questions/${q.year}/S${q.paper}/Q${q.question}.png`;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// ─── Sidebar ──────────────────────────────────────────────────────────────────

/** Build the year → paper → question-button list. */
function renderSidebar() {
  listEl.replaceChildren();

  let currentYear = null;
  let currentPaper = null;
  let grid = null;

  for (const q of questions) {
    if (q.year !== currentYear) {
      currentYear = q.year;
      currentPaper = null;
      listEl.append(el("h2", "paper-list__year", String(q.year)));
    }
    if (q.paper !== currentPaper) {
      currentPaper = q.paper;
      listEl.append(el("h3", "paper-list__paper", `Paper ${ROMAN[q.paper] ?? q.paper}`));
      grid = el("div", "paper-list__grid");
      listEl.append(grid);
    }

    const link = el("a", "paper-list__q", String(q.question));
    link.href = `#${questionId(q)}`;
    link.dataset.id = questionId(q);
    link.title = questionId(q);
    grid.append(link);
  }
}

function highlightInSidebar(id) {
  listEl.querySelector(".active")?.classList.remove("active");
  const link = listEl.querySelector(`[data-id="${id}"]`);
  if (link) {
    link.classList.add("active");
    link.scrollIntoView({ block: "nearest" });
  }
}

// ─── Viewer ───────────────────────────────────────────────────────────────────

function showQuestion(index) {
  const q = questions[index];
  const id = questionId(q);

  const title = el("h1", "question-title",
    `${q.year} · Paper ${ROMAN[q.paper] ?? q.paper} · Q${q.question}`);

  const tags = el("div", "tags");
  for (const tag of q.tags) tags.append(el("span", "tag", tag));

  const img = el("img");
  img.src = imagePath(q);
  img.alt = `STEP ${q.year} Paper ${q.paper} Question ${q.question}`;
  const card = el("div", "question-content");
  card.append(img);

  const prev = navLink(index - 1, "← Previous");
  const next = navLink(index + 1, "Next →");
  const nav = el("div", "question-nav");
  nav.append(prev, next);

  viewerEl.replaceChildren(title, tags, card, solutionSection(q), nav);
  viewerEl.parentElement.scrollTop = 0;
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

  const details = el("details", "solution");
  const summary = el("summary", "btn",
    `Show solution (${pages.length} page${pages.length === 1 ? "" : "s"})`);
  details.append(summary);

  details.addEventListener("toggle", () => {
    summary.textContent = details.open
      ? "Hide solution"
      : `Show solution (${pages.length} page${pages.length === 1 ? "" : "s"})`;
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

/** A link to the question at `index`, or a disabled placeholder at either end. */
function navLink(index, label) {
  const q = questions[index];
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
  document.title = "STEP Questions";
  highlightInSidebar(null);
}

// ─── Routing ──────────────────────────────────────────────────────────────────

/** Show whatever question the URL hash names. */
function route() {
  const id = decodeURIComponent(location.hash.slice(1));
  if (!id) return showEmpty("← Select a question to begin");

  const index = questions.findIndex(q => questionId(q) === id);
  if (index === -1) return showEmpty(`No question called “${id}”.`);
  showQuestion(index);
}

function step(delta) {
  const id = location.hash.slice(1);
  const index = questions.findIndex(q => questionId(q) === id);
  const target = questions[index + delta];
  if (index !== -1 && target) location.hash = questionId(target);
}

document.addEventListener("keydown", e => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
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
  route();
}

init();
