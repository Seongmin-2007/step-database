/**
 * The worked solution on a question's page, revealed a part at a time so you
 * can check part (i) without seeing part (ii).
 *
 * The solutions are AI-written (data/solutions_generated.json, split per paper
 * into data/solutions/2021-S2.json by scripts/split_solutions.py, which also puts
 * each question's examiners' points from data/examiners.json there). A paper's
 * file is only fetched the first time one of its solutions is opened.
 */

import { el, link, textButton } from "../dom.js";
import { questionId, paperId } from "../questions.js";
import { renderMaths, tagEquations, textWithFormatting } from "../maths.js";
import { countEvent } from "../analytics.js";

const REPORT_TO = "overpoweredassassin325@gmail.com";

const papers = new Map();   // "2021-S2" → promise of that paper's solutions

export function paperSolutions(id) {
  if (!papers.has(id)) {
    const loading = fetch(`/data/solutions/${id}.json`).then(res => {
      if (!res.ok || !res.headers.get("content-type")?.includes("json")) throw new Error(`no solutions for ${id}`);
      return res.json();
    });
    loading.catch(() => papers.delete(id));   // let a later click try again
    papers.set(id, loading);
  }
  return papers.get(id);
}

/** A paragraph that starts a part: "(ii) Using (i), ...", sometimes in \textbf. */
const PART = /^(?:\\textbf\{)?\(([ivx]+)\)/;

/**
 * The solution cut into parts at its (i), (ii), ... paragraphs. Paragraphs
 * before the first label (notation set up for the whole question) come back
 * as `lead`; a repeated label carries on the same part.
 */
export function splitParts(text) {
  const lead = [], parts = [];
  for (const para of tagEquations(text).split(/\n\s*\n/).map(p => p.trim()).filter(Boolean)) {
    const label = para.match(PART)?.[1];
    if (label && label !== parts.at(-1)?.label) parts.push({ label, paras: [para] });
    else if (parts.length) parts.at(-1).paras.push(para);
    else lead.push(para);
  }
  return parts.length >= 2 ? { lead, parts } : { lead: [], parts: [{ label: null, paras: [...lead, ...parts.flatMap(p => p.paras)] }] };
}

/** Paragraphs of the solution, with a part's opening "(ii)" in bold as on the paper. */
function paragraphs(paras) {
  return paras.map(para => {
    const p = el("p");
    const label = para.match(/^\([ivx]+\)/)?.[0];
    if (label) p.append(el("strong", "", label));
    p.append(...textWithFormatting(label ? para.slice(label.length) : para));
    return p;
  });
}

export function solutionSection(q) {
  if (q.difficulty == null) return "";
  const id = questionId(q);
  const section = el("section", "solution");
  section.setAttribute("aria-labelledby", "solution-title");
  const title = el("h2", "solution__title", "Solution");
  title.id = "solution-title";
  title.append(el("span", "solution__by", " written by AI"));
  const controls = el("p", "solution__controls");
  const body = el("div", "solution__body");
  body.id = "solution-body";
  body.hidden = true;
  section.append(title, controls, body);

  let built = null;   // { lead, parts: [{ label, node, button }], all }

  // Until the paper's file arrives there is one button; it then becomes the row of parts.
  const first = textButton("Show solution", () => open(null));
  controls.append(first);

  async function open(label) {
    if (!built) {
      first.disabled = true;
      first.textContent = "Loading…";
      try {
        build((await paperSolutions(paperId(q)))[id]);
        countEvent("solution-shown");
      } catch (err) {
        console.error(err);
        first.disabled = false;
        first.textContent = "Show solution";
        controls.append(el("span", "solution__error", " Could not load it. Try again."));
        return;
      }
    }
    if (label === null) showOnly(built.parts.length === 1 ? built.parts : [built.parts[0]]);
    else toggle(built.parts.find(p => p.label === label));
  }

  function build(entry) {
    const { lead, parts } = splitParts(entry.solution);
    if (entry.flags.length) {
      const note = el("p", "solution__note", `Note: ${entry.flags.join(" ")}`);
      body.append(note);
    }
    body.append(...paragraphs(lead));
    built = { parts: parts.map(p => ({ ...p, node: el("div", "solution__part") })) };
    for (const part of built.parts) {
      part.node.hidden = true;
      part.node.append(...paragraphs(part.paras));
      body.append(part.node);
    }
    // Why it got its rating: only once every part is open, since it often names the later parts' methods.
    const about = el("p", "solution__about", `Difficulty ${q.difficulty} of 5: ${entry.difficulty_reason.replace(/\.?$/, ".")}`);
    built.about = about;
    const caveat = el("p", "solution__about",
      "Written and checked by AI, so it may still contain mistakes; the mark scheme is the official answer. ");
    const report = link(`mailto:${REPORT_TO}?subject=${encodeURIComponent(`Mistake in the solution to ${id}`)}` +
                       `&body=${encodeURIComponent(`Question: https://steppaper.co.uk/${id}\nPart: \nWhat is wrong: `)}`,
                       "Report a mistake");
    report.addEventListener("click", () => countEvent("report-mistake"));
    caveat.append(report, ".");
    body.append(about, caveat);
    renderControls();
  }

  /** "Show part (i) (ii) (iii), all" or, with one part, "Show solution" / "Hide solution". */
  function renderControls() {
    controls.replaceChildren();
    const { parts } = built;
    if (parts.length === 1) {
      const shown = !parts[0].node.hidden;
      const b = textButton(shown ? "Hide solution" : "Show solution", () => showOnly(shown ? [] : parts));
      b.setAttribute("aria-expanded", String(shown));
      b.setAttribute("aria-controls", body.id);
      controls.append(b);
      return;
    }
    controls.append("Show part ");
    for (const part of parts) {
      const b = textButton(`(${part.label})`, () => toggle(part));
      b.setAttribute("aria-pressed", String(!part.node.hidden));
      b.setAttribute("aria-label", `Part (${part.label})`);
      controls.append(b, " ");
    }
    const allShown = parts.every(p => !p.node.hidden);
    controls.append("· ", textButton(allShown ? "hide all" : "all", () => showOnly(allShown ? [] : parts)));
  }

  function toggle(part) {
    const shown = built.parts.filter(p => !p.node.hidden);
    showOnly(part.node.hidden ? [...shown, part] : shown.filter(p => p !== part));
  }

  function showOnly(list) {
    for (const part of built.parts) part.node.hidden = !list.includes(part);
    built.about.hidden = list.length < built.parts.length;
    body.hidden = !list.length;
    if (list.length && !body.dataset.rendered) {
      body.dataset.rendered = "yes";
      renderMaths(body);   // every part at once: a few kilobytes, so quick
    }
    renderControls();
  }

  /** The S key: show the next hidden part, or hide everything once all are shown. */
  section.revealNext = () => {
    if (!built) return open(null);
    const next = built.parts.find(p => p.node.hidden);
    showOnly(next ? [...built.parts.filter(p => !p.node.hidden), next] : []);
    if (next) next.node.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };
  return section;
}
