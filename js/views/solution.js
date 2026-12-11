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
import { graphsFor } from "../graph.js";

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
 * A part that asks for a sketch opens to the graph (data/graphs.json): for a sketch,
 * the graph is the answer. With both, the graph comes under the answer.
 */
function answerFirst(label, answer, working, onToggle, graphs) {
  const line = el("p", "solution__answer");
  if (label) line.append(el("strong", "", `(${label})`), " ");
  if (answer) line.append("Answer: ", ...textWithFormatting(answer.replace(/[.\s]*$/, ".")));
  else line.append("The graph:");
  const box = el("div", "solution__working");
  box.hidden = true;
  box.append(...working);
  const toggle = textButton("Show the working", onToggle);
  toggle.setAttribute("aria-expanded", "false");
  const controls = el("p", "solution__working-toggle");
  controls.append(toggle);
  /** Fold or unfold the working, as the section's state says. */
  const set = open => {
    box.hidden = !open;
    toggle.textContent = open ? "Hide the working" : "Show the working";
    toggle.setAttribute("aria-expanded", String(open));
  };
  return { nodes: [line, ...(graphs ? [graphs] : []), controls, box], box, set };
}

export function solutionSection(q) {
  if (q.difficulty == null) return "";
  const id = questionId(q);
  // The part labels come with the question list (data/solution_index.json), so the
  // row of parts is on screen before the solution itself has loaded.
  let labels = q.parts?.length >= 2 ? q.parts : [null];   // null: a question in one part
  // Each part is closed, open at its answer (or graph), or open with its working: `shown`
  // holds the open parts and `full` those whose working is open too. A part with neither
  // an answer nor a graph is never at its answer: opening it opens its working.
  let shown = new Set();
  let full = new Set();
  let built = null;      // { parts: [{ label, node, working? }], about }, once the paper's file is in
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

  /** Open exactly these parts, with the working of those in `nextFull`, loading the
   *  solution first if need be. */
  async function show(next, nextFull = []) {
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
    full = new Set([...nextFull].filter(l => shown.has(l)));
    const opened = built.parts.filter(p => shown.has(p.label) && !before.has(p.label));
    if (opened.some(p => p.hasAnswer)) countEvent("answer-shown");
    if (opened.some(p => p.hasGraph)) countEvent("graph-shown");
    for (const part of built.parts) {
      part.node.hidden = !shown.has(part.label);
      part.working?.set(full.has(part.label));
    }
    // Why it got its rating and the ideas it uses name the method, so they wait until
    // the whole solution is open: every part, and every answer's working.
    built.about.hidden = !labels.every(complete);
    body.hidden = !shown.size;
    if (shown.size && !body.dataset.rendered) {
      body.dataset.rendered = "yes";
      renderMaths(body);   // every part at once: a few kilobytes, so quick
    }
    renderControls();
  }

  /** Whether this part is open as far as it goes: its working is on screen. */
  function complete(label) {
    return shown.has(label) && (full.has(label) || !built.parts.find(p => p.label === label)?.working);
  }

  function build(entry) {
    const { lead, parts } = splitParts(entry.solution);
    labels = parts.map(p => p.label);   // the same as the index's, unless the data changed in between
    if (entry.flags.length) body.append(el("p", "solution__note", `Note: ${entry.flags.join(" ")}`));
    body.append(...paragraphs(lead));
    // a sketch the whole question rests on, drawn with the opening that describes it
    const leadGraphs = entry.graphs?.lead ? graphsFor(entry.graphs.lead) : null;
    if (leadGraphs) body.append(leadGraphs);
    built = { parts: parts.map(p => ({ label: p.label, node: el("div", "solution__part") })) };
    parts.forEach((part, i) => {
      const key = part.label ?? "all";
      const answer = entry.answers?.[key];
      const graphs = entry.graphs?.[key] ? graphsFor(entry.graphs[key]) : null;
      const working = [...paragraphs(part.paras), ...marksFor(entry.marking, key)];
      built.parts[i].hasAnswer = Boolean(answer);
      built.parts[i].hasGraph = Boolean(graphs);
      if (answer || graphs) {
        const label = part.label;
        const first = answerFirst(label, answer, working,
          () => show(shown, full.has(label) ? [...full].filter(l => l !== label) : [...full, label]), graphs);
        built.parts[i].working = first;
        built.parts[i].node.append(...first.nodes);
      } else {
        built.parts[i].node.append(...working);
      }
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
        // Opening a part shows its answer first; closing it folds its working again.
        const b = textButton(`(${label})`, () => on ? show([...shown].filter(l => l !== label), full)
                                                    : show([...shown, label], full));
        b.setAttribute("aria-pressed", String(on));
        b.setAttribute("aria-label", `Part (${label})`);
        controls.append(b, " ");
      }
      // "all" is for reading the whole solution: every part, with its working.
      const all = built ? labels.every(complete) : false;
      controls.append("· ", textButton(all ? "hide all" : "all", () => show(all ? [] : labels, all ? [] : labels)));
    }
    if (status) controls.append(el("span", "solution__error", ` ${status}`));
  }

  /**
   * The S key: one step further through the solution, in the order it reads, as the
   * buttons would go: open the next part (at its answer, if it has one), then its
   * working, then the part after; once everything is open, close it all.
   */
  section.revealNext = async () => {
    if (!built) {
      await show(shown, full);   // load it first: which parts have answers is in the file
      if (!built) return;
    }
    const next = labels.find(l => !complete(l));
    if (next === undefined) return show([], []);
    const opening = !shown.has(next);
    await show(opening ? [...shown, next] : shown, opening ? full : [...full, next]);
    const part = built.parts.find(p => p.label === next);
    const target = opening ? part.node : part.working?.box;
    target?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };
  return section;
}
