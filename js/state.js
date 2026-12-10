/**
 * What the whole site shares, filled in once by loadData() in main.js.
 * One object rather than separate exports, so every module sees changes.
 */
export const state = {
  /** All questions, newest year first, then paper and question number ascending. */
  questions: [],
  /** Topic names in display order, and the search built from them (js/search.js). */
  topics: [],
  search: null,
  /** Every question's searchable text joined, to tell whether a word appears anywhere. */
  corpus: "",
  textWords: [],   // words the questions use, for typo suggestions
  hasText: false,
  /** data/paper_links.json: reports, mark schemes, boundaries per paper. */
  paperLinks: {},
  /** data/related.json: for each question ID, the IDs of similar questions. */
  related: {},
  /** The current search. Kept when you visit a question and come back. */
  query: "",
  /** Where "All questions" goes back to, and which row to scroll to there. */
  archiveUrl: "/",
  lastViewedId: null,
  /** data/ideas_index.json: the ideas, in roadmap order, without their explanations. */
  ideas: [],
  /** When a question was opened from an idea's list: { name, url, ids }, so Previous
   *  and Next follow that list and the way back leads there. Null otherwise. */
  trail: null,
};
