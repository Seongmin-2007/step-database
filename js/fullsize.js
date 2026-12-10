/** A question image at full size, for phones, where it is shown much smaller than typeset. */

import { el, textButton } from "./dom.js";

let viewer = null;

export function openFullSize(img) {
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
