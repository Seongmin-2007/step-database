/** Naming questions and papers, and looking them up. */

import { state } from "./state.js";
import { link } from "./dom.js";

export const ROMAN = { 1: "I", 2: "II", 3: "III" };

/** "2021-S2-Q1": the canonical ID used across the project. */
export function questionId(q) {
  return `${q.year}-S${q.paper}-Q${q.question}`;
}

export function paperId(q) {
  return `${q.year}-S${q.paper}`;
}

export function paperName(paper) {
  return `Paper ${ROMAN[paper] ?? paper}`;
}

/** Has a worked solution: the AI-written ones, which every question with a
 *  difficulty rating has. (My scanned solutions, q.solutions, are hidden for now.) */
/** "STEP 2 2021": how people search for a paper (the papers themselves say "Paper II"). */
export function searchName(year, paper) {
  return `STEP ${paper} ${year}`;
}

export function hasSolution(q) {
  return q.difficulty != null;
}

export function findById(id) {
  return state.questions.find(q => questionId(q) === id);
}

/** The examiners' report data for a question's paper, if there is any. */
export function officialFor(year, paper) {
  return state.paperLinks[`${year}-S${paper}`] ?? null;
}

export function searchUrl(text) {
  return text.trim() ? `/?q=${encodeURIComponent(text.trim()).replace(/%20/g, "+")}` : "/";
}

/** "Algebra and polynomials" → "algebra-polynomials", as in /topics/algebra-polynomials. */
export function slugOf(name) {
  return name.toLowerCase().replace(/ and /g, " ").replace(/[^a-z0-9]+/g, "-");
}

export function topicUrl(name) {
  return `/topics/${slugOf(name)}`;
}

export function topicLink(name) {
  return link(topicUrl(name), name);
}

/** The questions the current search lets through, and the parsed search. */
export function results(query = state.query) {
  const { search, corpus } = state;
  const parsed = search.parse(query, { isTextWord: word => corpus.includes(` ${word}`), textWords: state.textWords });
  return { parsed, list: state.questions.filter(q => search.matches(q, parsed)) };
}
