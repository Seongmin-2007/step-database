/** /topics: every topic, with how many questions it has. */

import { state } from "../state.js";
import { el, link, setPage, mainEl, introEl } from "../dom.js";
import { topicUrl } from "../questions.js";

export function showTopics() {
  setPage("STEP questions by topic · STEP Questions",
          `Every STEP maths question from 2008 to 2025, by topic: ${state.topics.join(", ")}.`, "/topics");
  introEl.hidden = true;

  const crumbs = el("p", "crumbs");
  crumbs.append(link(state.archiveUrl, "All questions"));
  const list = el("ul", "topics");
  for (const topic of state.topics) {
    const questions = state.questions.filter(q => q.tags.includes(topic));
    if (!questions.length) continue;
    const item = el("li");
    item.append(link(topicUrl(topic), topic), " ", el("span", "topics__count", `${questions.length} questions`));
    list.append(item);
  }
  const article = el("article");
  article.append(crumbs, el("h1", "page__title", "Topics"),
                 el("p", "", "A question can be on more than one topic."), list);
  mainEl.replaceChildren(article);
  window.scrollTo(0, 0);
}
