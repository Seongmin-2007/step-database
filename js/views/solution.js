/**
 * The worked solution on a question's page, revealed a part at a time so you
 * can check part (i) without seeing part (ii).
 *
 * The solutions are AI-written (data/solutions_generated.json, split per paper
 * into data/solutions/2021-S2.json by scripts/split_solutions.py, which also puts
 * each question's examiners' points from data/examiners.json there). A paper's
 * file is only fetched the first time one of its solutions is opened.
 */

import { state } from "../state.js";
import { el, link, textButton } from "../dom.js";
import { questionId, paperId } from "../questions.js";
import { renderMaths, tagEquations, textWithFormatting } from "../maths.js";
import { countEvent } from "../analytics.js";
import { reportControl } from "../report.js";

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

/**
 * How a part's marks go, at the end of that part: "About 6 of 20 marks. A full
 * answer shows: ..." From the official mark scheme for 2023 on, otherwise an
 * estimate from the worked solution (data/marking.json).
 */
function marksFor(marking, label) {
  const part = marking?.parts?.[label];
  if (!part) return [];
  const official = marking.source === "scheme";
  const line = el("p", "solution__marks",
    label === "all" ? "A full answer shows:"   // one part: all 20 marks, nothing to split
    : official ? `${part.marks} of 20 marks in the mark scheme. A full answer shows:`
               : `About ${part.marks} of 20 marks. A full answer shows:`);
  const list = el("ul", "solution__marks-list");
  for (const need of part.needs) {
    const li = el("li");
    li.append(...textWithFormatting(need));
    list.append(li);
  }
  return [line, list];
}

/**
 * A part with a real result opens to its answer, so you can check yours before
 * reading how it was done; the working (and how the marks go) is one click further.
 * The answer is taken from this same working (data/answers.json), so they agree.
 */
function answerFirst(label, answer, working, onToggle) {
  const line = el("p", "solution__answer");
  if (label) line.append(el("strong", "", `(${label})`), " ");
  line.append("Answer: ", ...textWithFormatting(answer.replace(/[.\s]*$/, ".")));
  const box = el("div", "solution__working");
  box.hidden = true;
  box.append(...working);
  const toggle = textButton("Show the working", () => {
    box.hidden = !box.hidden;
    toggle.textContent = box.hidden ? "Show the working" : "Hide the working";
    toggle.setAttribute("aria-expanded", String(!box.hidden));
    onToggle();
  });
  toggle.setAttribute("aria-expanded", "false");
  const controls = el("p", "solution__working-toggle");
  controls.append(toggle);
  return [line, controls, box];
}

export function solutionSection(q) {
  if (q.difficulty == null) return "";
  const id = questionId(q);
  // The part labels come with the question list (data/solution_index.json), so the
  // row of parts is on screen before the solution itself has loaded.
  let labels = q.parts?.length >= 2 ? q.parts : [null];   // null: a question in one part
  let shown = new Set();
  let built = null;      // { parts: [{ label, node }], about }, once the paper's file is in
  let loading = null;
  let status = "";       // "Loading…" or a failure, after the buttons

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
  renderControls();

  function load() {
    loading ??= paperSolutions(paperId(q)).then(solutions => {
      build(solutions[id]);
      countEvent("solution-shown");
    });
    loading.catch(() => { loading = null; });   // let a later click try again
    return loading;
  }

  /** Show exactly these parts, loading the solution first if need be. */
  async function show(next) {
    if (!built) {
      status = "Loading…";
      renderControls();
      try {
        await load();
      } catch (err) {
        console.error(err);
        status = "Could not load it. Try again.";
        renderControls();
        return;
      }
      status = "";
    }
    const before = shown;
    shown = new Set([...next].filter(l => labels.includes(l)));
    if (built.parts.some(p => p.hasAnswer && shown.has(p.label) && !before.has(p.label))) countEvent("answer-shown");
    for (const part of built.parts) part.node.hidden = !shown.has(part.label);
    showAbout();
    body.hidden = !shown.size;
    if (shown.size && !body.dataset.rendered) {
      body.dataset.rendered = "yes";
      renderMaths(body);   // every part at once: a few kilobytes, so quick
    }
    renderControls();
  }

  /** Why it got its rating and the ideas it uses name the method, so they wait until
   *  every part is open and every answer's working is shown. */
  function showAbout() {
    built.about.hidden = shown.size < built.parts.length ||
      [...body.querySelectorAll(".solution__working")].some(w => w.hidden);
  }

  function build(entry) {
    const { lead, parts } = splitParts(entry.solution);
    labels = parts.map(p => p.label);   // the same as the index's, unless the data changed in between
    if (entry.flags.length) body.append(el("p", "solution__note", `Note: ${entry.flags.join(" ")}`));
    body.append(...paragraphs(lead));
    built = { parts: parts.map(p => ({ label: p.label, node: el("div", "solution__part") })) };
    parts.forEach((part, i) => {
      const working = [...paragraphs(part.paras), ...marksFor(entry.marking, part.label ?? "all")];
      const answer = entry.answers?.[part.label ?? "all"];
      built.parts[i].hasAnswer = Boolean(answer);
      built.parts[i].node.append(...(answer ? answerFirst(part.label, answer, working, showAbout) : working));
      body.append(built.parts[i].node);
    });
    // Why it got its rating, the ideas it is built on and another way to do it: only
    // once every part is open, since each can name the later parts' methods.
    built.about = el("div");
    const rating = el("p", "solution__about", `Difficulty ${q.difficulty} of 5: `);
    rating.append(...textWithFormatting(entry.difficulty_reason.replace(/\.?$/, ".")));
    built.about.append(rating);
    const ideas = [...(q.ideas ?? []), ...(q.ideasUsed ?? [])]
      .map(slug => state.ideas.find(i => i.slug === slug)).filter(Boolean);
    if (ideas.length) {
      const line = el("p", "solution__about", "Ideas used: ");
      ideas.forEach((idea, i) => line.append(i ? " · " : "", link(`/ideas/${idea.slug}`, idea.name)));
      line.append(".");
      built.about.append(line);
    }
    for (const alt of entry.alternatives ?? []) {
      const line = el("p", "solution__about", "Another way, using ");
      line.append(link(`/ideas/${alt.idea}`, alt.name), ": ", ...textWithFormatting(alt.how));
      built.about.append(line);
    }
    const caveat = el("p", "solution__about",
      "Written and checked by AI, so it may still contain mistakes; the mark scheme is the official answer"
      + (entry.marking?.source === "estimate" ? ", and the marks for each part are an estimate. " : ". "));
    const report = reportControl(id);
    caveat.append(report.opener, ".");
    body.append(built.about, caveat, report.box);
  }

  /** "Show part (i) (ii) (iii) · all" or, with one part, "Show solution" / "Hide solution". */
  function renderControls() {
    controls.replaceChildren();
    if (labels.length === 1) {
      const open = shown.size > 0;
      const b = textButton(open ? "Hide solution" : "Show solution", () => show(open ? [] : labels));
      b.setAttribute("aria-expanded", String(open));
      b.setAttribute("aria-controls", body.id);
      controls.append(b);
    } else {
      controls.append("Show part ");
      for (const label of labels) {
        const on = shown.has(label);
        const b = textButton(`(${label})`, () => show(on ? [...shown].filter(l => l !== label) : [...shown, label]));
        b.setAttribute("aria-pressed", String(on));
        b.setAttribute("aria-label", `Part (${label})`);
        controls.append(b, " ");
      }
      const all = shown.size === labels.length;
      controls.append("· ", textButton(all ? "hide all" : "all", () => show(all ? [] : labels)));
    }
    if (status) controls.append(el("span", "solution__error", ` ${status}`));
  }

  /** The S key: show the next hidden part, or hide everything once all are shown. */
  section.revealNext = async () => {
    const next = labels.find(l => !shown.has(l));
    await show(next === undefined ? [] : [...shown, next]);
    const node = built?.parts.find(p => p.label === next)?.node;
    if (node && labels.length > 1) node.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };
  return section;
}
