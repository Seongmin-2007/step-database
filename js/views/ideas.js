/**
 * /ideas: the methods STEP questions are built on, in a suggested order (a plain
 * roadmap: three stages, no progress to track). /ideas/telescoping: one idea, what
 * it is, how to spot it, a small example, then real questions that need it, easier
 * first. The explanations (data/ideas.json) are loaded only for an idea's page.
 */

import { state } from "../state.js";
import { el, link, textButton, setPage, mainEl, introEl, plural } from "../dom.js";
import { questionId, findById } from "../questions.js";
import { navigate } from "../router.js";
import { renderMaths, textWithFormatting } from "../maths.js";
import { graphsFor } from "../graph.js";

const STAGES = {
  1: ["Foundations", "The tools nearly every STEP question leans on. Start here."],
  2: ["Core", "The techniques STEP expects you to reach for without being told."],
  3: ["Harder", "The ideas behind the most distinctive STEP questions."],
};
const AREAS = { mechanics: "Mechanics", probability: "Probability" };

/** Phrases in a search that mean someone is looking for an idea, for the archive's
 *  "There's a page on …" note. Matched at the start of words, so "telescop" finds
 *  "telescoping"; topic names alone (Vectors, Mechanics) are left out on purpose. */
const SPOT = {
  "completing-square": ["completing the square", "complete the square"],
  "discriminant": ["discriminant"],
  "factor-theorem": ["factor theorem", "polynomial division", "remainder theorem"],
  "trig-identities": ["trig identit", "trigonometric identit", "double angle", "compound angle"],
  "substitution": ["substitution"],
  "integration-by-parts": ["by parts"],
  "partial-fractions": ["partial fraction"],
  "geometric-series": ["geometric"],
  "forces-friction": ["friction", "resolving", "resolve forces"],
  "projectiles": ["projectile"],
  "distributions": ["binomial distribution", "poisson", "normal distribution", "geometric distribution"],
  "vieta": ["roots and coefficients", "vieta", "sum of roots", "product of roots"],
  "induction": ["induction"],
  "contradiction": ["contradiction"],
  "implicit-parametric": ["implicit", "parametric"],
  "reduction-formulae": ["reduction formula"],
  "first-order-de": ["first order", "integrating factor", "separable", "separating variables"],
  "binomial-series": ["binomial expansion", "binomial series", "binomial theorem"],
  "moments": ["moments", "taking moments", "equilibrium"],
  "momentum-collisions": ["momentum", "collision", "restitution"],
  "energy-work": ["energy", "work done", "work energy"],
  "conditional-probability": ["conditional", "bayes"],
  "inequalities": ["am gm", "amgm", "inequalit", "cauchy schwarz", "triangle inequality", "rearrangement", "convex", "concave", "jensen"],
  "monotonic-bounding": ["monotonic", "increasing function", "decreasing function", "bounding"],
  "telescoping": ["telescop"],
  "recurrences": ["recurrence"],
  "second-order-de": ["second order", "auxiliary equation"],
  "number-theory": ["modular", "modulo", "divisib", "congruen", "number theory"],
  "counting": ["inclusion exclusion", "combinatori", "counting"],
  "complex-numbers": ["complex number", "de moivre", "argand", "roots of unity"],
  "expectation-indicators": ["indicator", "linearity of expectation"],
  "symmetry": ["symmetr"],
  "curve-sketching": ["sketch", "asymptote", "stationary point", "turning point"],
  "triangle-geometry": ["sine rule", "cosine rule", "cyclic quadrilateral", "circumcircle", "incircle"],
  "hyperbolic-functions": ["hyperbolic", "sinh", "cosh", "tanh", "arsinh", "arcosh"],
  "conics-loci": ["conic", "ellipse", "parabola", "hyperbola", "locus", "loci"],
  "matrices": ["matrix", "matrices", "invariant line", "determinant", "transformation"],
  "limits-approximations": ["limit", "approximation", "small angle"],
  "circular-motion-shm": ["circular motion", "simple harmonic", "shm", "oscillation", "pendulum"],
  "variance-covariance": ["variance", "covariance", "correlation"],
  "fixed-points-iteration": ["fixed point", "iteration", "newton raphson", "cobweb"],
  "generating-functions": ["generating function", "pgf", "mgf"],
  "polar-coordinates": ["polar"],
};

/** The first idea a search seems to be asking about, if any. */
export function ideaForQuery(query) {
  const text = " " + query.toLowerCase().replace(/[^a-z0-9]+/g, " ") + " ";
  for (const idea of state.ideas) {
    if ((SPOT[idea.slug] ?? []).some(p => text.includes(" " + p))) return idea;
  }
  return null;
}

/** How many key questions an idea's page shows before "Show all". */
const FIRST = 8;

export const ideaUrl = slug => `/ideas/${slug}`;
export const findIdea = slug => state.ideas.find(i => i.slug === slug);

/** The questions built around an idea, then those that use it along the way,
 *  each easier first (by difficulty, then newest). */
export function ideaQuestions(slug) {
  const order = (a, b) => (a.difficulty ?? 3) - (b.difficulty ?? 3) || b.year - a.year ||
    a.paper - b.paper || a.question - b.question;
  return {
    key: state.questions.filter(q => q.ideas?.includes(slug)).sort(order),
    uses: state.questions.filter(q => q.ideasUsed?.includes(slug)).sort(order),
  };
}

/** The ideas mostly used in one topic's questions, in roadmap order: a way from
 *  "what it is about" (the topic page) to "how to start" (the idea pages). */
export function ideasForTopic(topic) {
  return state.ideas.filter(idea => {
    const { key } = ideaQuestions(idea.slug);
    const inTopic = key.filter(q => q.tags.includes(topic)).length;
    return inTopic >= 3 && inTopic * 2 >= key.length;
  });
}

/** A line of text with $maths$ and \textbf{} formatting, as a paragraph. */
function para(text, cls = "") {
  const p = el("p", cls);
  p.append(...textWithFormatting(text));
  return p;
}

/** Text with blank lines between paragraphs, as several paragraphs. */
function paras(text, cls = "") {
  return String(text).split(/\n\s*\n/).map(t => para(t.trim(), cls));
}

/** Formatted text in which question codes such as 2013-S3-Q8 become links. */
function withCodes(text) {
  return String(text).split(/(\b\d{4}-S[123]-Q\d+\b)/).flatMap((part, i) =>
    i % 2 && findById(part) ? [link(`/${part}`, part)] : textWithFormatting(part));
}

/** A bulleted list of formatted lines. */
function bullets(items, cls) {
  const list = el("ul", cls);
  for (const item of items) {
    const li = el("li");
    li.append(...withCodes(item));
    list.append(li);
  }
  return list;
}

const ROMAN_PAPER = { 1: "I", 2: "II", 3: "III" };

/** "Mostly Paper III": only when one paper clearly dominates the questions built on it. */
export function paperNote(key) {
  if (key.length < 5) return "";
  const counts = {};
  for (const q of key) counts[q.paper] = (counts[q.paper] ?? 0) + 1;
  const [paper, n] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  return n / key.length >= 0.6 ? `Mostly Paper ${ROMAN_PAPER[paper]} questions.` : "";
}

/** Easier first, in three bands, so nobody sees a number. */
const BANDS = [["To start", d => (d ?? 3) <= 2], ["Then", d => (d ?? 3) === 3], ["Harder", d => (d ?? 3) >= 4]];

export function showIdeas() {
  state.trail = null;
  setPage("Ideas: the methods behind STEP questions · STEP Questions",
          "The methods STEP maths questions are built on, in a suggested order, each explained " +
          "with how to spot it and real STEP questions to practise.", "/ideas");
  introEl.hidden = true;

  const crumbs = el("p", "crumbs");
  crumbs.append(link(state.archiveUrl, "All questions"));
  const article = el("article", "ideas");
  article.append(crumbs, el("h1", "page__title", "Ideas"),
    el("p", "ideas__intro", "The methods STEP questions are built on, in a suggested order. " +
      "Each page explains the idea, shows when to use it, and lists real questions that need it."));

  // One quiet row: show only pure, mechanics or probability ideas.
  const filter = el("p", "ideas__filter");
  const choices = [["all", "All"], ["pure", "Pure"], ["mechanics", "Mechanics"], ["probability", "Probability"]];
  const buttons = choices.map(([area, label]) => {
    const b = textButton(label, () => show(area));
    b.dataset.area = area;
    return b;
  });
  buttons.forEach((b, i) => filter.append(i ? " · " : "", b));
  article.append(filter);
  const groups = [];
  function show(area) {
    for (const b of buttons) b.setAttribute("aria-pressed", String(b.dataset.area === area));
    for (const { heading, about, list } of groups) {
      let any = false;
      for (const li of list.children) {
        li.hidden = area !== "all" && li.dataset.area !== area;
        any ||= !li.hidden;
      }
      heading.hidden = about.hidden = list.hidden = !any;
    }
  }

  for (const stage of [1, 2, 3]) {
    const ideas = state.ideas.filter(i => i.stage === stage);
    if (!ideas.length) continue;
    const [name, about] = STAGES[stage];
    const heading = el("h2", "ideas__stage", `${stage}. ${name}`);
    const aboutEl = el("p", "ideas__about", about);
    article.append(heading, aboutEl);
    const list = el("ul", "ideas__list");
    groups.push({ heading, about: aboutEl, list });
    for (const idea of ideas) {
      const li = el("li");
      li.dataset.area = idea.area;
      li.append(link(ideaUrl(idea.slug), idea.name), " ",
                el("span", "ideas__count", plural(practiceFor(idea.slug).length, "question")));
      if (AREAS[idea.area]) li.append(" ", el("span", "ideas__area", AREAS[idea.area]));
      const blurb = el("span", "ideas__blurb");
      blurb.append(...textWithFormatting(idea.blurb));
      li.append(blurb);
      list.append(li);
    }
    article.append(list);
  }
  show("all");
  mainEl.replaceChildren(article);
  renderMaths(article);
  window.scrollTo(0, 0);
}

let full = null;
/** Graphs for the examples (data/idea_graphs.json); none if the file is missing. */
let ideaGraphs = null;
function loadIdeaGraphs() {
  ideaGraphs ??= fetch("/data/idea_graphs.json").then(r => (r.ok ? r.json() : {})).catch(() => ({}));
  return ideaGraphs;
}

function loadIdeas() {
  full ??= fetch("/data/ideas.json").then(r => {
    if (!r.ok) throw new Error(`ideas.json: ${r.status}`);
    return r.json();
  }).catch(err => { full = null; throw err; });
  return full;
}

/** The list an idea's page works through: a thin idea's also has the questions
 *  that use it along the way, after the key ones. */
export function practiceFor(slug) {
  const { key, uses } = ideaQuestions(slug);
  return key.length >= FIRST ? key : [...key, ...uses];
}

export async function showIdea(slug) {
  const idea = findIdea(slug);
  const { key, uses } = ideaQuestions(slug);
  const practice = practiceFor(slug);
  const also = key.length >= FIRST ? uses : [];
  state.trail = { name: idea.name, url: ideaUrl(slug), ids: practice.map(questionId) };

  setPage(`${idea.name} in STEP: explanation and practice questions · STEP Questions`,
          `${idea.name}: ${idea.blurb} How to spot it, a worked example, and ` +
          `${plural(practice.length, "STEP question")} that need it.`, ideaUrl(slug));
  introEl.hidden = true;

  const crumbs = el("p", "crumbs");
  crumbs.append(link(state.archiveUrl, "All questions"), " / ", link("/ideas", "Ideas"));
  const article = el("article", "idea");
  const [stageName] = STAGES[idea.stage];
  article.append(crumbs, el("h1", "page__title", idea.name),
                 el("p", "idea__stage", `Stage ${idea.stage} · ${stageName}` +
                   (AREAS[idea.area] ? ` · ${AREAS[idea.area]}` : "")));
  const before = idea.before.map(findIdea).filter(Boolean);
  if (before.length) {
    const p = el("p", "idea__before", "You'll want first: ");
    before.forEach((b, i) => p.append(i ? " · " : "", link(ideaUrl(b.slug), b.name)));
    article.append(p);
  }
  const note = paperNote(key);
  if (note) article.append(el("p", "idea__paper", note));
  const body = el("div", "idea__body");
  body.append(el("p", "message", "Loading…"));
  article.append(body);

  // Practice: the list to work through, easier first, without numbers to put anyone off.
  const practiceSection = el("section", "idea__practice");
  practiceSection.append(el("h2", "", "Practice"),
    el("p", "idea__note", practice.length > 1
      ? "Real STEP questions that need it, easier ones first."
      : "A real STEP question that needs it."));
  // In bands (To start, Then, Harder), easier first; only the first FIRST shown at once.
  const bandLists = [];
  let shown = 0;
  for (const [label, test] of BANDS) {
    const qs = practice.filter(q => test(q.difficulty));
    if (!qs.length) continue;
    const heading = el("h3", "idea__band", label);
    const list = el("ol", "idea__questions");
    list.start = shown + 1;
    for (const q of qs) {
      const li = el("li");
      li.append(link(`/${questionId(q)}`, questionId(q)), " ", q.summary ?? "");
      // The easiest one: somewhere to begin, without a number to put anyone off.
      if (shown === 0 && practice.length > 1) li.append(" ", el("span", "idea__start", "Start here"));
      li.hidden = shown >= FIRST;
      shown++;
      list.append(li);
    }
    heading.hidden = list.hidden = [...list.children].every(li => li.hidden);
    bandLists.push([heading, list]);
    practiceSection.append(heading, list);
  }
  // On paper: the same list as a worksheet, one question per printed page.
  const sheet = el("p", "idea__print");
  sheet.append(link(`/print?idea=${slug}`, `Print these ${practice.length}`), " (one question per page)");
  if (practice.length > FIRST) {
    const more = textButton(`Show all ${practice.length}`, () => {
      for (const [heading, list] of bandLists) {
        heading.hidden = list.hidden = false;
        for (const li of list.children) li.hidden = false;
      }
      more.remove();
    });
    const p = el("p");
    p.append(more);
    practiceSection.append(p);
  }
  practiceSection.append(sheet);
  if (also.length) {
    const p = el("p", "idea__also", "Also uses it along the way: ");
    also.forEach((q, i) => p.append(i ? ", " : "", link(`/${questionId(q)}`, questionId(q))));
    p.append(".");
    practiceSection.append(p);
  }
  article.append(practiceSection);

  // Then: spot it unaided (STEP never says which method), or move on.
  const then = el("section", "idea__then");
  // Only questions built on this idea or ones before it on the path, so the practice
  // matches what has been covered; any question in the area if that leaves too few.
  const covered = new Set(state.ideas.slice(0, state.ideas.indexOf(idea) + 1).map(i => i.slug));
  const inArea = state.questions.filter(q => areaOf(q) === idea.area);
  const reachable = inArea.filter(q => q.ideas?.length && q.ideas.every(s => covered.has(s)));
  const pool = reachable.length >= 5 ? reachable : inArea;
  const pick = el("p");
  pick.append("Now try one without being told the method: ",
    textButton("Pick one for me", () => {
      state.trail = null;
      navigate(`/${questionId(pool[Math.floor(Math.random() * pool.length)])}`);
    }), ` (${idea.area === "pure" ? "any pure question" : `any ${idea.area} question`}).`);
  then.append(el("h2", "", "Then"), pick);
  // Next: stay in the same area (pure, mechanics, probability); offer the path's next if it differs.
  const later = state.ideas.slice(state.ideas.indexOf(idea) + 1);
  const next = later.find(i => i.area === idea.area);
  const onPath = later[0];
  if (next || onPath) {
    const p = el("p", "idea__next");
    if (next) p.append("Next idea: ", link(ideaUrl(next.slug), `${next.name} →`));
    if (onPath && onPath !== next) {
      p.append(next ? " · or switch to " : "Next idea: ", link(ideaUrl(onPath.slug), onPath.name),
               ` (${AREAS[onPath.area]?.toLowerCase() ?? "pure"})`);
    }
    then.append(p);
  }
  article.append(then);

  mainEl.replaceChildren(article);
  window.scrollTo(0, 0);

  try {
    const [data, graphs] = await Promise.all([loadIdeas(), loadIdeaGraphs()]);
    const content = data.ideas.find(i => i.slug === slug);
    if (!document.body.contains(body)) return;   // the visitor has moved on
    body.replaceChildren(...ideaBody(content, graphs[slug] ?? {}));
    renderMaths(article);
  } catch (err) {
    console.error(err);
    body.replaceChildren(el("p", "message", "Could not load the explanation. The questions below still work."));
  }
}

/**
 * The explanation, in order: the idea, any longer sections (with "On this page" when there
 * are some), when to reach for it, how STEP uses it, a quick example, a STEP example,
 * common mistakes, other questions it works for. Every part after "the idea" is optional.
 */
function ideaBody(content, graphs = {}) {
  const out = [];
  const sections = content.sections ?? [];
  const heading = (text, id) => {
    const h = el("h2", "", text);
    if (id) h.id = id;
    return h;
  };
  if (sections.length) {
    const toc = el("p", "idea__toc", "On this page: ");
    sections.forEach((s, i) => {
      const a = el("a", "", s.title);
      a.href = `#part-${i + 1}`;
      a.addEventListener("click", ev => {
        ev.preventDefault();
        document.getElementById(`part-${i + 1}`)?.scrollIntoView();
      });
      toc.append(i ? " · " : "", a);
    });
    out.push(toc);
  }
  out.push(heading("The idea"), ...paras(content.explanation));
  sections.forEach((s, i) => {
    out.push(heading(s.title, `part-${i + 1}`), ...paras(s.text));
    if (s.example) out.push(exampleBlock(s.example, graphs[`section-${i + 1}`]));
  });
  out.push(heading("When to reach for it"), bullets(content.cues, "idea__cues"));
  if (content.step?.length) out.push(heading("How STEP uses it"), bullets(content.step, "idea__cues"));
  out.push(heading("A quick example"), exampleBlock(content.example, graphs.example));
  if (content.step_example && findById(content.step_example.id)) {
    const ex = content.step_example;
    const intro = el("p", "idea__example-source");
    intro.append("From ", link(`/${ex.id}`, ex.id), ex.part ? `, part ${ex.part}` : "", ":");
    const block = exampleBlock(ex, graphs.step_example);
    block.prepend(intro);
    out.push(heading("A STEP example"), block);
  }
  if (content.mistakes?.length) {
    out.push(heading("Common mistakes"),
             el("p", "idea__note", "From the examiners' reports on these questions."),
             bullets(content.mistakes, "idea__cues"));
  }
  out.push(...alternatives(content));
  return out;
}

/** A worked example, with its graph after the working: the picture the working describes. */
function exampleBlock(example, graphs) {
  const block = el("div", "idea__example");
  block.append(para(example.question, "idea__example-question"), ...paras(example.working));
  const figures = graphs?.length ? graphsFor(graphs) : null;
  if (figures) block.append(figures);
  return block;
}

/** "It also works for": questions where this idea is a different route from the usual one. */
function alternatives(content) {
  const alts = (content.alternatives ?? []).filter(a => findById(a.question));
  if (!alts.length) return [];
  const list = el("ul", "idea__alternatives");
  for (const a of alts) {
    const li = el("li");
    li.append(link(`/${a.question}`, a.question), ": ", ...textWithFormatting(a.how));
    list.append(li);
  }
  return [el("h2", "", "It also works for"), list];
}

/** Pure, mechanics or probability, from the question's topics. */
export function areaOf(q) {
  if (q.tags.includes("Mechanics")) return "mechanics";
  if (q.tags.includes("Probability and statistics")) return "probability";
  return "pure";
}
