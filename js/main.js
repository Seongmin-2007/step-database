/**
 * STEP question browser: loads the data, then hands over to the router.
 *
 * Pages, by URL path (every path serves index.html; see firebase.json):
 *   /                  every question, with the search box and browse index  views/archive.js
 *   /?q=<words>        the same, searched (see js/search.js for the words)
 *   /print?q=<words>   the questions a search finds, ready to print            views/worksheet.js
 *   /2021-S2           a whole paper on one page, ready to print               views/paper.js
 *   /2021-S2-Q1        one question: image, text, topics, solution            views/question.js, views/solution.js
 * Older #2021-S2-Q1 / #search/... / #topic/... links are redirected (router.js).
 *
 * Other modules: state.js (what every module shares), dom.js and questions.js
 * (helpers), search.js (the search language), maths.js (KaTeX), fullsize.js,
 * timer.js, theme.js, keys.js (keyboard shortcuts).
 *
 * Data:
 *   data/questions.json      the questions and their solution pages
 *   data/question_tags.json  Gemini's tags per question (optional)
 *   data/topics.json         the site's topics, each a group of those tags
 *   data/paper_links.json    examiners' reports, mark schemes, boundaries per paper (optional)
 *   data/question_text.json  each question's text, one-line summary and hidden search
 *                            keywords naming its methods (optional,
 *                            made by scripts/extract_text.py)
 *   data/related.json        similar questions for each (optional, scripts/related.py)
 *   data/solution_index.json each question's difficulty (1 to 5) and solution parts (optional,
 *                            scripts/split_solutions.py);
 *                            the solutions themselves are loaded per paper by views/solution.js
 */

import { createSearch, searchableText } from "./search.js";
import { state } from "./state.js";
import { el, link, mainEl, introEl } from "./dom.js";
import { questionId, hasSolution } from "./questions.js";
import { route, initRouter } from "./router.js";
import { initTimer } from "./timer.js";
import { initKeys } from "./keys.js";
import { reportControl } from "./report.js";
import "./theme.js";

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

/** Fill in state from the data files. False if the essential one is missing. */
async function loadData() {
  // Only the question list is essential; the rest degrade gracefully.
  const [questionsResult, tagsResult, topicsResult, linksResult, textResult, relatedResult, difficultyResult, ideasResult] = await Promise.allSettled([
    fetchJson("/data/questions.json"),
    fetchJson("/data/question_tags.json"),
    fetchJson("/data/topics.json"),
    fetchJson("/data/paper_links.json"),
    // Summaries and keywords only (about 23 KB): the full question text (about 180 KB)
    // is only needed to search the questions' wording, so it loads after the page shows.
    fetchJson("/data/question_summaries.json").catch(() => fetchJson("/data/question_text.json")),
    fetchJson("/data/related.json"),
    fetchJson("/data/solution_index.json"),
    fetchJson("/data/ideas_index.json"),
  ]);

  if (questionsResult.status === "rejected") {
    console.error("Could not load questions:", questionsResult.reason);
    return false;
  }
  for (const r of [tagsResult, topicsResult, linksResult]) {
    if (r.status === "rejected") console.error(r.reason);
  }
  if (textResult.status === "rejected") {
    console.info("No question text yet. Run scripts/extract_text.py to add it.");
  }

  const tagsByFile = tagsResult.value ?? {};
  const topicGroups = Object.entries(topicsResult.value ?? {}).filter(([name]) => !name.startsWith("_"));
  state.topics = topicGroups.map(([name]) => name);
  state.search = createSearch(topicGroups);
  const topicOfTag = new Map(topicGroups.flatMap(([name, tags]) => tags.map(t => [t, name])));
  state.paperLinks = linksResult.value ?? {};
  state.related = relatedResult.value ?? {};
  state.ideas = ideasResult.value ?? [];
  const ideaName = new Map(state.ideas.map(i => [i.slug, i.name]));

  const questions = questionsResult.value;
  const textById = textResult.value ?? {};
  const solutionIndex = difficultyResult.value ?? {};
  for (const q of questions) {
    q.tags = topicsFor(tagsByFile[q.file] ?? [], topicOfTag);
    q.difficulty = solutionIndex[questionId(q)]?.difficulty;
    q.parts = solutionIndex[questionId(q)]?.parts ?? [];
    q.hasExaminers = !!solutionIndex[questionId(q)]?.examiners;
    q.hasGraphs = !!solutionIndex[questionId(q)]?.graphs;
    q.ideas = (solutionIndex[questionId(q)]?.ideas ?? []).filter(s => ideaName.has(s));
    q.ideasUsed = (solutionIndex[questionId(q)]?.uses ?? []).filter(s => ideaName.has(s));
    const found = textById[questionId(q)];
    if (found) {
      q.keywords = found.keywords ?? [];
      q.summary = found.summary?.trim().replace(/\.$/, "");  // some end in a full stop, most don't
      // The keywords name the methods, which the summary leaves out so as not to give
      // them away: they are searched but never shown.
      // The ideas' names likewise, so "telescoping" finds every question tagged with it.
      const ideaWords = [...q.ideas, ...q.ideasUsed].map(s => ideaName.get(s));
      q.keywords = [...q.keywords, ...ideaWords.filter(w => !q.keywords.includes(w))];
      if (found.text) q.text = found.text;   // when the summaries file was missing
    }
  }
  questions.sort((a, b) => b.year - a.year || a.paper - b.paper || a.question - b.question);
  state.questions = questions;
  indexText();
  return true;
}

/** What search looks through: each question's text (once loaded), summary and keywords. */
function indexText() {
  const questions = state.questions;
  for (const q of questions) {
    if (q.summary || q.text) q.searchText = searchableText(`${q.text ?? ""} ${q.summary ?? ""} ${(q.keywords ?? []).join(" ")}`);
  }
  state.hasText = questions.some(q => q.text);
  state.corpus = questions.map(q => q.searchText ?? "").join("\n");
  // Words used in at least two questions, for "did you mean" on a misspelt word.
  const seen = new Map();
  for (const q of questions) {
    for (const w of new Set((q.searchText ?? "").split(" "))) {
      if (w.length >= 5 && !/\d/.test(w)) seen.set(w, (seen.get(w) ?? 0) + 1);
    }
  }
  state.textWords = [...seen].filter(([, n]) => n >= 2).map(([w]) => w);
}

/** The questions' full text, for searching their wording and showing snippets. */
let fullText = null;
function loadFullText() {
  fullText ??= fetchJson("/data/question_text.json").then(textById => {
    for (const q of state.questions) {
      const found = textById[questionId(q)];
      if (found?.text) q.text = found.text;
    }
    indexText();
    state.onFullText?.();   // a search on screen redraws with the new matches
  }).catch(err => console.error(err));
  return fullText;
}

async function init() {
  initTimer();
  initRouter();
  initKeys();
  rightsContact();

  if (!await loadData()) {
    const p = el("p", "message", "Could not load the question list. ");
    const retry = link(location.href, "Try again.");
    retry.addEventListener("click", e => { e.preventDefault(); location.reload(); });
    p.append(retry);
    mainEl.replaceChildren(p);
    return;
  }

  const { questions } = state;
  const years = questions.map(q => q.year);
  introEl.replaceChildren(
    `Every STEP question from ${Math.min(...years)} to ${Math.max(...years)}, ` +
    `${questions.length} in all` +
    (questions.some(hasSolution) ? ", each with a worked solution and what the examiners said." : "."));
  if (state.ideas.length) {
    introEl.append(" New to STEP? ", link("/ideas", "Start with the ideas, in order."));
  }

  // A search in the address (a shared link, or coming back to one) waits for the full
  // text, so it never says "No question uses ..." for a word only in a question's wording.
  if (new URLSearchParams(location.search).get("q")) await loadFullText();
  route();
  loadFullText();
}

init();

/** The footer's line for rights holders: the same small form as "Report a mistake",
 *  asking what they want changed or removed and how to reach them. */
function rightsContact() {
  const line = document.getElementById("rights");
  if (!line) return;
  const { opener, box } = reportControl("rights", {
    opener: "Tell us",
    label: "What would you like changed or removed, and how can we reach you?",
    placeholder: "For example: the question images from 2024 Paper 3; reply to …",
    subject: "Rights request about steppaper.co.uk",
    sending: "Send",
    thanks: "Thank you: sent. We will reply and act on it promptly.",
    again: "You have already sent a request today. Thank you!",
    event: "rights-request",
    page: () => location.href,
  });
  line.append(" ", opener, ".");
  line.after(box);
}
