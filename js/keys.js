/**
 * Keyboard shortcuts, listed in the footer on devices with a keyboard:
 *   /        jump to the search box (from any page)
 *   ← →      previous and next question (within the current search)
 *   s        on a question: the next step of the solution (a part's answer, then its
 *            working, then the next part), then hide it all
 * Esc already clears the search box and closes the full-size image.
 */

import { state } from "./state.js";
import { navigate } from "./router.js";
import { step } from "./views/question.js";

function focusSearch() {
  let input = document.querySelector(".search__input");
  if (!input) {
    navigate(state.archiveUrl);
    input = document.querySelector(".search__input");
  }
  input?.focus();
  input?.select();
}

export function initKeys() {
  document.addEventListener("keydown", e => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
    if (e.target.closest?.("input, textarea, select, [contenteditable]")) return;  // typing, not a shortcut
    if (document.querySelector("dialog[open]")) return;                         // full-size image is open
    if (e.key === "/") { e.preventDefault(); focusSearch(); }
    else if (e.key === "ArrowLeft") step(-1);
    else if (e.key === "ArrowRight") step(+1);
    else if (e.key === "s" || e.key === "S") document.querySelector(".solution")?.revealNext();
  });
}
