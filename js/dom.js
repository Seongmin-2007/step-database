/** Small helpers for building pages, shared by every view. */

export const mainEl  = document.getElementById("main");
export const introEl = document.getElementById("intro");

const SITE = "https://steppaper.co.uk";
const DEFAULT_DESCRIPTION = document.querySelector('meta[name="description"]').content;

/** Title, description and canonical URL for the page being shown. */
export function setPage(title, description = DEFAULT_DESCRIPTION, path = location.pathname) {
  document.title = title;
  document.querySelector('meta[name="description"]').content = description;
  document.querySelector('link[rel="canonical"]').href = SITE + path;
}

export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function link(href, text, className) {
  const a = el("a", className, text);
  a.href = href;
  return a;
}

/** A button that looks like a link: for actions that don't go anywhere. */
export function textButton(text, onClick) {
  const b = el("button", "textbutton", text);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
}

export function plural(n, word) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/** A page with one sentence on it, such as "There is no paper called …". */
export function showMessage(message) {
  setPage("STEP Questions");
  introEl.hidden = true;
  const p = el("p", "message", message + " ");
  p.append(link("/", "Back to all questions."));
  mainEl.replaceChildren(p);
}
