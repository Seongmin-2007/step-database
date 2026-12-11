/**
 * /print?q=<words>: every question a search finds, one per printed page, like
 * a paper page. "Print these" under the search box links here.
 * /print?idea=<slug>: an idea page's practice list, in its order (easier first).
 */

import { state } from "../state.js";
import { el, link, textButton, plural, setPage, mainEl, introEl } from "../dom.js";
import { questionId, searchUrl, results } from "../questions.js";
import { describeSearch } from "./archive.js";
import { questionFigure } from "./question.js";
import { findIdea, practiceFor, ideaUrl } from "./ideas.js";

export function showWorksheet(query) {
  state.query = query;
  state.archiveUrl = searchUrl(query);
  const { parsed, list } = results(query);
  if (state.search.isEmpty(parsed)) {
    // Nothing (or nothing understood) to narrow it down: don't offer all 608.
    setPage("Worksheet · STEP Questions");
    introEl.hidden = true;
    const p = el("p", "message",
      query.trim() ? `Nothing in “${query.trim()}” narrows down the questions, so there is no worksheet to print. `
                   : "A worksheet prints the questions a search finds. ");
    p.append(link(state.archiveUrl, query.trim() ? "Change the search." : "Search first."));
    mainEl.replaceChildren(p);
    return;
  }
  showSheet(describeSearch(parsed), list, link(state.archiveUrl, "Back to the search"));
}

export function showIdeaWorksheet(slug) {
  const idea = findIdea(slug);
  if (!idea) return showWorksheet("");
  showSheet(`Questions on ${idea.name.toLowerCase()}, easier first`, practiceFor(slug),
            link(ideaUrl(slug), `Back to ${idea.name}`));
}

function showSheet(what, list, back) {
  setPage(`Worksheet: ${what} · STEP Questions`,
          `${what}: ${plural(list.length, "STEP question")} on one page, ready to print.`);
  introEl.hidden = true;

  const crumbs = el("p", "crumbs");
  crumbs.append(back);

  const heading = el("h1", "page__title", "Worksheet");
  const about = el("p", "paper__rules", `${what}: ${plural(list.length, "question")}, one per printed page.`);

  const tools = el("p", "paper__tools");
  if (list.length) tools.append(textButton("Print these", () => window.print()));

  const items = el("ol", "paper__questions");
  for (const q of list) {
    const item = el("li", "paper__question");
    const label = el("h2", "paper__label");
    label.append(link(`/${questionId(q)}`, questionId(q)));
    item.append(label, questionFigure(q, questionId(q)));
    items.append(item);
  }

  mainEl.replaceChildren(crumbs, heading, about, tools, items);
  window.scrollTo(0, 0);
}
