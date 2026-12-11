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
  "inequalities": ["am gm", "amgm", "inequalit"],
  "monotonic-bounding": ["monotonic", "increasing function", "decreasing function", "bounding"],
  "telescoping": ["telescop"],
  "recurrences": ["recurrence"],
  "second-order-de": ["second order", "auxiliary equation", "simple harmonic"],
  "number-theory": ["modular", "modulo", "divisib", "congruen", "number theory"],
  "counting": ["inclusion exclusion", "combinatori", "counting"],
  "complex-numbers": ["complex number", "de moivre", "argand", "roots of unity"],
  "expectation-indicators": ["indicator", "linearity of expectation"],
  "symmetry": ["symmetr"],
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

  for (const stage of [1, 2, 3]) {
    const ideas = state.ideas.filter(i => i.stage === stage);
    if (!ideas.length) continue;
    const [name, about] = STAGES[stage];
    article.append(el("h2", "ideas__stage", `${stage}. ${name}`), el("p", "ideas__about", about));
    const list = el("ul", "ideas__list");
    for (const idea of ideas) {
      const li = el("li");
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
  mainEl.replaceChildren(article);
  renderMaths(article);
  window.scrollTo(0, 0);
}

let full = null;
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
  const body = el("div", "idea__body");
  body.append(el("p", "message", "Loading…"));
  article.append(body);

  // Practice: the list to work through, easier first, without numbers to put anyone off.
  const practiceSection = el("section", "idea__practice");
  practiceSection.append(el("h2", "", "Practice"),
    el("p", "idea__note", practice.length > 1
      ? "Real STEP questions that need it, easier ones first."
      : "A real STEP question that needs it."));
  const list = el("ol", "idea__questions");
  practice.forEach((q, i) => {
    const li = el("li");
    li.append(link(`/${questionId(q)}`, questionId(q)), " ", q.summary ?? "");
    // The easiest one: somewhere to begin, without a number to put anyone off.
    if (i === 0 && practice.length > 1) li.append(" ", el("span", "idea__start", "Start here"));
    if (i >= FIRST) li.hidden = true;
    list.append(li);
  });
  practiceSection.append(list);
  // On paper: the same list as a worksheet, one question per printed page.
  const sheet = el("p", "idea__print");
  sheet.append(link(`/print?idea=${slug}`, `Print these ${practice.length}`), " (one question per page)");
  if (practice.length > FIRST) {
    const more = textButton(`Show all ${practice.length}`, () => {
      for (const li of list.children) li.hidden = false;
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
  const pool = state.questions.filter(q => areaOf(q) === idea.area);
  const pick = el("p");
  pick.append("Now try one without being told the method: ",
    textButton("Pick one for me", () => {
      state.trail = null;
      navigate(`/${questionId(pool[Math.floor(Math.random() * pool.length)])}`);
    }), ` (${idea.area === "pure" ? "any pure question" : `any ${idea.area} question`}).`);
  then.append(el("h2", "", "Then"), pick);
  const next = state.ideas[state.ideas.indexOf(idea) + 1];
  if (next) {
    const p = el("p", "idea__next");
    p.append("Next idea: ", link(ideaUrl(next.slug), `${next.name} →`));
    then.append(p);
  }
  article.append(then);

  mainEl.replaceChildren(article);
  window.scrollTo(0, 0);

  try {
    const data = await loadIdeas();
    const content = data.ideas.find(i => i.slug === slug);
    if (!document.body.contains(body)) return;   // the visitor has moved on
    const cues = el("ul", "idea__cues");
    for (const cue of content.cues) {
      const li = el("li");
      li.append(...textWithFormatting(cue));
      cues.append(li);
    }
    const example = el("div", "idea__example");
    example.append(para(content.example.question, "idea__example-question"),
                   para(content.example.working));
    body.replaceChildren(
      el("h2", "", "The idea"), para(content.explanation),
      el("h2", "", "When to reach for it"), cues,
      el("h2", "", "A quick example"), example,
      ...alternatives(content));
    renderMaths(article);
  } catch (err) {
    console.error(err);
    body.replaceChildren(el("p", "message", "Could not load the explanation. The questions below still work."));
  }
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
