/**
 * Which page a URL shows. Every path serves index.html (see firebase.json),
 * and links within the site change the page without reloading it.
 */

import { state } from "./state.js";
import { showMessage } from "./dom.js";
import { findById, searchUrl, slugOf } from "./questions.js";
import { showArchive } from "./views/archive.js";
import { showPaper } from "./views/paper.js";
import { showQuestion } from "./views/question.js";
import { showWorksheet, showIdeaWorksheet } from "./views/worksheet.js";
import { showTopics } from "./views/topics.js";
import { showIdeas, showIdea, findIdea } from "./views/ideas.js";
import { showPastPapers, showBoundaries } from "./views/papers.js";
import { countPage } from "./analytics.js";

/** Go to a page of this site without reloading. */
export function navigate(url) {
  history.pushState(null, "", url);
  route();
}

/** Show whatever page the URL names. */
export function route() {
  if (redirectOldLink()) return;
  countPage();
  const path = decodeURIComponent(location.pathname.slice(1)).replace(/\/$/, "");

  if (!path || path === "index.html") {
    state.query = new URLSearchParams(location.search).get("q") ?? "";
    return showArchive();
  }
  if (path === "print") {
    const params = new URLSearchParams(location.search);
    if (params.has("idea")) return showIdeaWorksheet(params.get("idea"));
    return showWorksheet(params.get("q") ?? "");
  }
  if (/^\d{4}-S[1-3]$/.test(path)) return showPaper(path);
  if (path === "topics") return showTopics();
  if (path === "past-papers") return showPastPapers();
  if (path === "grade-boundaries") return showBoundaries();
  if (path === "ideas") return showIdeas();
  if (path.startsWith("ideas/")) {
    // Ideas that were merged into another keep their old address working.
    const moved = { "convexity-jensen": "inequalities" };
    const slug = moved[path.slice("ideas/".length)] ?? path.slice("ideas/".length);
    if (!findIdea(slug)) return showMessage(`There is no idea called “${slug}”.`);
    return showIdea(slug);
  }
  if (path.startsWith("topics/")) {
    const topic = state.topics.find(t => slugOf(t) === path.slice("topics/".length));
    if (!topic) return showMessage(`There is no topic called “${path.slice("topics/".length)}”.`);
    state.query = topic.toLowerCase();
    return showArchive({ topic });
  }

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
    const topic = state.topics.find(t => slugOf(t) === old.slice("topic/".length));
    url = searchUrl(topic ? topic.toLowerCase() : "");
  }
  history.replaceState(null, "", url);
  route();
  return true;
}

export function initRouter() {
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
}
