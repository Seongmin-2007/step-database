/**
 * Which page a URL shows. Every path serves index.html (see firebase.json),
 * and links within the site change the page without reloading it.
 */

import { state } from "./state.js";
import { showMessage } from "./dom.js";
import { findById, searchUrl } from "./questions.js";
import { showArchive } from "./views/archive.js";
import { showPaper } from "./views/paper.js";
import { showQuestion } from "./views/question.js";
import { showWorksheet } from "./views/worksheet.js";

const slugOf = name => name.toLowerCase().replace(/ and /g, " ").replace(/[^a-z0-9]+/g, "-");

/** Go to a page of this site without reloading. */
export function navigate(url) {
  history.pushState(null, "", url);
  route();
}

/** Show whatever page the URL names. */
export function route() {
  if (redirectOldLink()) return;
  const path = decodeURIComponent(location.pathname.slice(1)).replace(/\/$/, "");

  if (!path || path === "index.html") {
    state.query = new URLSearchParams(location.search).get("q") ?? "";
    return showArchive();
  }
  if (path === "print") return showWorksheet(new URLSearchParams(location.search).get("q") ?? "");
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
