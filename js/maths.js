/** Question text with maths: LaTeX turned into rendered maths by KaTeX, loaded on first use. */

import { el } from "./dom.js";

/** "$$ab + cd \\geqslant bc + ad$$ (*)" → the label inside the equation, as \\tag{*}. */
export function tagEquations(text) {
  return text.replace(/\$\$([\s\S]+?)\$\$[ \t]*(?:\\q?quad[ \t]*)?\((\*{1,3}|\d{1,2})\)/g,
    (_, maths, label) => `$$${maths.trim()} \\tag{${label}}$$`);
}

/**
 * Text nodes for one paragraph, with \\textit{…}, \\emph{…} and \\textbf{…} outside
 * the maths turned into <em> and <strong>. Each $…$ / $$…$$ stays whole in one
 * text node, so KaTeX's auto-render can find it.
 */
export function textWithFormatting(text) {
  const nodes = [];
  for (const part of text.split(/(\$\$[\s\S]+?\$\$|\$[^$]+?\$)/)) {
    if (!part) continue;
    if (part.startsWith("$")) { nodes.push(document.createTextNode(part)); continue; }
    let last = 0;
    for (const m of part.matchAll(/\\(textit|emph|textbf)\{([^{}]*)\}/g)) {
      nodes.push(document.createTextNode(part.slice(last, m.index)));
      nodes.push(el(m[1] === "textbf" ? "strong" : "em", "", m[2]));
      last = m.index + m[0].length;
    }
    nodes.push(document.createTextNode(part.slice(last)));
  }
  return nodes;
}

const KATEX = "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist";
let katexLoading = null;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = Object.assign(document.createElement("script"), { src, onload: resolve, onerror: reject });
    document.head.append(script);
  });
}

export async function renderMaths(container) {
  katexLoading ??= (async () => {
    document.head.append(Object.assign(document.createElement("link"),
      { rel: "stylesheet", href: `${KATEX}/katex.min.css` }));
    await loadScript(`${KATEX}/katex.min.js`);
    await loadScript(`${KATEX}/contrib/auto-render.min.js`);
  })();
  try {
    await katexLoading;
    window.renderMathInElement(container, {
      delimiters: [{ left: "$$", right: "$$", display: true }, { left: "$", right: "$", display: false }],
      throwOnError: false,
    });
  } catch (e) {
    console.error("Could not load KaTeX; showing the LaTeX as it is.", e);
  }
}
