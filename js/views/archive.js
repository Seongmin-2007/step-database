/**
 * The home page: the search box, the sentence saying how it was understood,
 * the browse index, and the table of matching questions. A topic's page
 * (/topics/integration) is the same, searched for that topic, with a heading:
 * the page search engines find for "STEP integration questions".
 */

import { state } from "../state.js";
import { el, link, textButton, setPage, mainEl, introEl } from "../dom.js";
import { ROMAN, questionId, paperId, paperName, searchUrl, topicUrl, results } from "../questions.js";
import { navigate } from "../router.js";
import { BAND_NAMES } from "../search.js";
import { renderMaths } from "../maths.js";
import { ideaForQuery, ideasForTopic } from "./ideas.js";

export function showArchive({ topic } = {}) {
  state.trail = null;
  state.archiveUrl = topic ? topicUrl(topic) : searchUrl(state.query);
  let landing = topic ? topicHeading(topic) : null;
  if (!topic) setPage(state.query.trim() ? `${state.query.trim()} · STEP Questions` : HOME_TITLE, undefined, "/");
  introEl.hidden = Boolean(topic);

  const input = el("input", "search__input");
  input.type = "search";
  input.placeholder = "Try: integration paper III";
  input.setAttribute("aria-label", "Search questions");
  input.setAttribute("aria-describedby", "search-readback");
  input.autocomplete = "off";
  input.spellcheck = false;
  input.value = state.query;

  const readback = el("p", "search__readback");
  readback.id = "search-readback";
  readback.setAttribute("aria-live", "polite");
  const notes = el("p", "search__notes");
  const help = helpPanel(text => { setQuery(text); input.focus(); });
  help.hidden = true;
  const index = el("details", "browse");
  index.open = matchMedia("(min-width: 760px)").matches;
  index.append(el("summary", "", "Browse topics, papers and years"));
  const indexBody = el("div", "browse__body");
  index.append(indexBody);
  const tableHolder = el("div", "archive");

  /** Change the search (from typing or a click) and redraw everything below the box. */
  function setQuery(text, { fromInput = false } = {}) {
    state.query = text;
    if (!fromInput) input.value = text;
    state.archiveUrl = searchUrl(state.query);
    history.replaceState(null, "", state.archiveUrl);
    setPage(state.query.trim() ? `${state.query.trim()} · STEP Questions` : HOME_TITLE, undefined, "/");
    if (landing) {   // a changed search is no longer the topic's page
      landing.remove();
      landing = null;
      introEl.hidden = false;
    }
    refresh();
  }

  /** Add words to the end of the search, as a click on the index does. */
  function addWords(words) {
    setQuery(`${state.query.trim()} ${words}`.trim());
  }

  // When the questions' full text arrives (just after the page shows), redraw a search
  // already typed, so words found only in a question's wording match too.
  state.onFullText = () => { if (tableHolder.isConnected && state.query.trim()) refresh(); };

  function refresh() {
    const { parsed, list } = results();
    readback.replaceChildren(...describe(parsed, list));
    notes.replaceChildren(...explain(parsed, list));
    notes.hidden = !notes.childNodes.length;
    indexBody.replaceChildren(...browseRows(parsed, list, addWords));
    tableHolder.replaceChildren(list.length ? archiveTable(list, highlighter(parsed), reasonFor(parsed)) : "");
    // Snippets of question text can hold maths; KaTeX is loaded only if one does.
    if (tableHolder.querySelector(".about__why--maths")) renderMaths(tableHolder);
  }

  /** Show or hide the examples, from the "How to search" button in the notes. */
  function toggleHelp() {
    help.hidden = !help.hidden;
    refresh();
    if (!help.hidden) help.querySelector("button")?.focus();
  }

  /** The sentence under the box: how the search was understood, and the count. */
  function describe(parsed, list) {
    const parts = [];
    if (parsed.code) {
      if (list.length) parts.push("Question ", link(`/${parsed.code}`, parsed.code), ".");
      else parts.push(`There is no question ${parsed.code}.`);
    } else if (state.search.isEmpty(parsed)) {
      parts.push(`All ${list.length} questions.`);
    } else if (!list.length) {
      // A dead end: say which single change would give results, rather than just "0".
      parts.push(`${sentenceFor(parsed)}: none.`);
      const ways = waysOut(state.query);
      if (ways.length) {
        parts.push(" No question fits all of it. ");
        ways.forEach(({ removed, query, count }, i) => {
          parts.push(i ? " · " : "", textButton(`Without “${removed}”`, () => setQuery(query)), `: ${count}`);
        });
        parts.push(".");
      }
    } else {
      parts.push(`${sentenceFor(parsed)}: ${list.length}.`);
    }
    if (state.query.trim()) parts.push(" ", textButton("Clear", () => { setQuery(""); input.focus(); }));
    if (list.length > 1) {
      parts.push(" · ", textButton("Pick one for me", () => {
        navigate(`/${questionId(list[Math.floor(Math.random() * list.length)])}`);
      }));
      // Only once the search has narrowed things down: nobody prints all 608.
      // A real link, so the worksheet has its own address to share or reopen.
      if (!state.search.isEmpty(parsed)) {
        parts.push(" · ", link(`/print${searchUrl(state.query).slice(1)}`, `Print these ${list.length}`));
      }
    }
    return parts;
  }

  /** Words the search didn't understand, with a fix to click where there is one. */
  function explain(parsed, list) {
    const out = [];
    const replaceWord = (word, topic) =>
      setQuery(state.query.replace(new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i"),
                             topic.toLowerCase()));
    for (const { word, suggestion } of parsed.unknown) {
      if (out.length) out.push(" ");
      out.push(state.hasText ? `No question uses “${word}”, so it was left out.` : `Didn't recognise “${word}”.`);
      if (suggestion) {
        out.push(" Did you mean ", textButton(suggestion, () => replaceWord(word, suggestion)), "?");
      }
    }
    for (const { word, topics: options } of parsed.ambiguous) {
      if (out.length) out.push(" ");
      out.push(`“${word}” could mean `);
      options.forEach((topic, i) => {
        if (i) out.push(i === options.length - 1 ? " or " : ", ");
        out.push(textButton(topic, () => replaceWord(word, topic)));
      });
      out.push(".");
    }
    // A search for a method: point to its explanation, once, without taking over.
    const idea = ideaForQuery(state.query);
    if (idea) {
      if (out.length) out.push(" ");
      out.push("There's a page on ", link(`/ideas/${idea.slug}`, idea.name), ".");
    }
    // Stuck: offer the examples, so people learn the search instead of guessing.
    const stuck = parsed.unknown.length || parsed.ambiguous.length || (!list.length && !parsed.code);
    if (stuck || !help.hidden) {
      if (out.length) out.push(" ");
      out.push(textButton(help.hidden ? "How to search" : "Hide the examples", toggleHelp));
    }
    return out;
  }

  input.addEventListener("input", () => setQuery(input.value, { fromInput: true }));
  input.addEventListener("keydown", e => {
    if (e.key === "Escape") setQuery("");
    if (e.key === "Enter") {
      const { parsed, list } = results();
      if (parsed.code && list.length) navigate(`/${parsed.code}`);
    }
  });

  const box = el("div", "search");
  box.append(input, readback, notes, help);
  mainEl.replaceChildren(...(landing ? [landing] : []), box, index, tableHolder);
  refresh();

  // Coming back from a question: put it back in view.
  const row = state.lastViewedId && document.getElementById(`row-${state.lastViewedId}`);
  if (row) {
    row.classList.add("is-last");
    row.scrollIntoView({ block: "center" });
  } else {
    window.scrollTo(0, 0);
  }
}

export const HOME_TITLE = "STEP Questions: every STEP maths past paper question, with worked solutions";

/** Heading, title and description for a topic's page. */
function topicHeading(topic) {
  const list = state.questions.filter(q => q.tags.includes(topic));
  const years = list.map(q => q.year);
  const span = list.length ? ` from ${Math.min(...years)} to ${Math.max(...years)}` : "";
  const sentence = `All ${list.length} STEP questions on ${topic.toLowerCase()}${span}`;
  setPage(`STEP ${topic} questions (${list.length}) · STEP Questions`,
          `${sentence}, each with a summary, a difficulty rating and a worked solution.`, topicUrl(topic));

  const header = el("header", "topic");
  const crumbs = el("p", "crumbs");
  crumbs.append(link("/", "All questions"), " / ", link("/topics", "Topics"));
  header.append(crumbs, el("h1", "page__title", topic),
                el("p", "topic__intro", `${sentence}, newest first. Narrow them down with the search box, ` +
                                        `or open one to see its solution.`));
  const ideas = ideasForTopic(topic);
  if (ideas.length) {
    const line = el("p", "topic__ideas", `Ideas for ${topic.toLowerCase()}: `);
    ideas.forEach((idea, i) => line.append(i ? " · " : "", link(`/ideas/${idea.slug}`, idea.name)));
    header.append(line);
  }
  return header;
}

/** "All questions", or what sentenceFor says: for headings outside the archive. */
export function describeSearch(parsed) {
  return state.search.isEmpty(parsed) ? "All questions" : sentenceFor(parsed);
}

/** "Questions on Integration and on Inequalities from Paper III, in 2015–2019" */
function sentenceFor(parsed) {
  const topicText = parsed.groups.map(g => g.join(" or ")).join(" and on ");
  const parts = [];

  if (parsed.papers.size) {
    const names = [...parsed.papers].sort().map(p => ROMAN[p]);
    parts.push(`from ${names.length > 1 ? "Papers" : "Paper"} ${names.join(" and ")}`);
  }
  if (parsed.numbers.size) {
    parts.push(`numbered ${[...parsed.numbers].sort((a, b) => a - b).join(" or ")}`);
  }
  const years = [...[...parsed.years].sort().map(String), ...parsed.ranges.map(([a, b]) => `${a}–${b}`)];
  if (years.length) parts.push(`in ${years.join(" or ")}`);
  if (parsed.yearMin !== null && parsed.yearMax !== null) parts.push(`from ${parsed.yearMin} to ${parsed.yearMax}`);
  else if (parsed.yearMin !== null) parts.push(`from ${parsed.yearMin} on`);
  else if (parsed.yearMax !== null) parts.push(`up to ${parsed.yearMax}`);

  const applied = state.search.APPLIED.filter(t => state.topics.includes(t));
  const pureOnly = parsed.pure && applied.every(t => parsed.excluded.has(t));
  if (pureOnly) parts.push("pure only");
  const left = [...parsed.excluded].filter(t => !(pureOnly && applied.includes(t)));
  if (left.length) parts.push(`without ${left.join(" or ")}`);
  const terms = [...parsed.words.map(w => w.label), ...parsed.phrases].map(t => `“${t}”`);
  if (terms.length) parts.push(`mentioning ${terms.join(" and ")}`);
  if (parsed.graphs === true) parts.push("with a graph in the solution");
  if (parsed.graphs === false) parts.push("without a graph");
  const notTerms = parsed.notWords.map(w => `“${w.label}”`);
  if (notTerms.length) parts.push(`not mentioning ${notTerms.join(" or ")}`);

  // "Hard questions on Integration from Paper I (difficulty 4–5 of 5)"
  const { band, numbers } = difficultyText([...(parsed.difficulty ?? [])].sort());
  if (numbers && !band) parts.push(`with difficulty ${numbers} of 5`);
  const subject = `${band ?? "Questions"}${band ? " questions" : ""}${topicText ? ` on ${topicText}` : ""}`;
  return [subject, parts.join(", "), band ? `(difficulty ${numbers} of 5)` : ""].filter(Boolean).join(" ");
}

/** { band: "Hard" when the levels are exactly a band, numbers: "4–5" / "4" / "1 or 4" }. */
function difficultyText(levels) {
  if (!levels.length) return {};
  const band = BAND_NAMES.find(([, b]) => b.join() === levels.join())?.[0];
  const contiguous = levels.at(-1) - levels[0] === levels.length - 1;
  const numbers = levels.length === 1 ? String(levels[0])
    : contiguous ? `${levels[0]}–${levels.at(-1)}` : levels.join(" or ");
  return { band, numbers };
}

/**
 * The browse index: what you could add to the search, with how many of the
 * current results each would leave. Entries that would leave none are hidden.
 */
function browseRows(parsed, list, addWords) {
  const rows = [];
  const row = (label, entries) => {
    const shown = entries.filter(e => e.count > 0 || e.count === undefined);
    if (!shown.length) return;
    const p = el("p", "browse__row");
    p.append(el("span", "browse__label", label));
    const items = el("span", "browse__items");
    shown.forEach((e, i) => {
      if (i) items.append(" · ");
      items.append(textButton(e.text, () => addWords(e.words)));
      if (e.count !== undefined) items.append(` ${e.count}`);
    });
    p.append(items);
    rows.push(p);
  };

  const inSearch = new Set(parsed.groups.flat());
  const topicEntries = [];
  const applied = state.search.APPLIED.filter(t => state.topics.includes(t));
  if (!parsed.pure && applied.length) {
    topicEntries.push({
      text: "Pure only",
      words: "pure",
      count: list.filter(q => !q.tags.some(t => applied.includes(t))).length,
    });
  }
  for (const topic of state.topics) {
    if (inSearch.has(topic) || parsed.excluded.has(topic)) continue;
    topicEntries.push({
      text: topic,
      words: topic.toLowerCase(),
      count: list.filter(q => q.tags.includes(topic)).length,
    });
  }
  row("Topics", topicEntries);

  // Offered for choosing what to practise, but never shown next to a question.
  if (!parsed.difficulty?.size && list.some(q => q.difficulty != null)) {
    row("Difficulty", BAND_NAMES.map(([name, levels]) => ({
      text: name, words: name.toLowerCase(), count: list.filter(q => levels.includes(q.difficulty)).length,
    })));
  }

  // The questions whose solution draws the graph they ask you to sketch.
  if (parsed.graphs == null && list.some(q => q.hasGraphs)) {
    row("Graphs", [{ text: "With a graph", words: "graph", count: list.filter(q => q.hasGraphs).length }]);
  }

  if (!parsed.papers.size) {
    row("Papers", [1, 2, 3].map(p => ({
      text: ROMAN[p], words: `paper ${ROMAN[p]}`, count: list.filter(q => q.paper === p).length,
    })));
  }

  const yearsConstrained = parsed.years.size || parsed.ranges.length ||
    parsed.yearMin !== null || parsed.yearMax !== null;
  if (!yearsConstrained) {
    const years = [...new Set(list.map(q => q.year))].sort();
    row("Years", years.map(y => ({ text: String(y), words: String(y) })));
  }
  return rows;
}

/** One table, a <tbody> per paper, with the year as a heading row. */
function archiveTable(list, highlight, reason) {
  const table = el("table", "archive__table");
  const head = el("thead");
  const headRow = el("tr");
  const columns = [["Question", "col-code"], [state.hasText ? "About" : "Topics", "col-topics"]];
  for (const [label, cls] of columns) {
    headRow.append(el("th", cls, label));
  }
  head.append(headRow);
  table.append(head);

  let year = null, paper = null, body = null;
  for (const q of list) {
    if (q.year !== year || q.paper !== paper) {
      body = el("tbody");
      const label = el("tr", "archive__paper");
      const th = el("th");
      th.colSpan = columns.length;
      th.scope = "rowgroup";
      if (q.year !== year) th.append(el("span", "archive__year", String(q.year)));
      th.append(link(`/${paperId(q)}`, paperName(q.paper)));
      label.append(th);
      body.append(label);
      table.append(body);
      year = q.year;
      paper = q.paper;
    }

    const id = questionId(q);
    const row = el("tr");
    row.id = `row-${id}`;
    const code = el("td", "col-code");
    code.append(link(`/${id}`, id));
    row.append(
      code,
      aboutCell(q, highlight, reason),
    );
    body.append(row);
  }
  return table;
}

/** What a question is about: its one-line summary, or its topics until it has one.
 *  Not both: two lines per row made the table hard to scan, and the topics are
 *  still in the browse index and on the question's page. */
function aboutCell(q, highlight, reason) {
  const td = el("td", "col-topics");
  if (q.summary) {
    const span = el("span", "about__summary");
    span.append(...highlight(q.summary));
    td.append(span);
  } else {
    td.append(el("span", "about__topics", q.tags.join(", ")));
  }
  const why = reason(q);
  if (why) td.append(why);
  return td;
}

/** The searched-for words as one regular expression, matched at the start of words
 *  as the search matches them; null when the search has no words. */
function termPattern(parsed) {
  const escape = t => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // "w.term" covers a visitor whose browser still has the previous search.js cached.
  const terms = [...parsed.words.flatMap(w => w.terms ?? [w.term]), ...parsed.phrases]
    .filter(t => t && t.trim().length >= 2);
  if (!terms.length) return null;
  // A term ending in a space was a short word, matched whole; others match the
  // start of a word ("matri" in "matrix").
  const parts = terms.map(t =>
    t.endsWith(" ") ? `${escape(t.trim())}\\b` : `${escape(t.trim()).replace(/ /g, "\\W+")}[\\p{L}]*`);
  return new RegExp(`(?<![\\p{L}\\d])(?:${parts.join("|")})`, "giu");
}

/**
 * Why a row matched, when the summary doesn't show it: the searched word in a
 * snippet of the question's text, or, for a method the summary leaves out (the
 * hidden keywords), "Method: …". Nothing when the summary has the word, or when
 * the search has no words (a topic, year or difficulty alone): one line per row.
 * Returns (q) => node or null.
 */
function reasonFor(parsed) {
  const re = termPattern(parsed);
  if (!re) return () => null;
  const found = text => { re.lastIndex = 0; return re.exec(text); };
  // A search for an idea already says "There's a page on …", which explains why
  // these questions are here: no need for a "Method:" line under every row.
  const idea = ideaForQuery(state.query);
  return q => {
    if (!q.summary || found(q.summary)) return null;
    const m = q.text && found(q.text);
    if (m) return snippet(q.text, m.index, m[0].length, re);
    const keyword = !idea && q.keywords?.find(k => found(k));
    if (keyword) {
      const p = el("span", "about__why");
      p.append("Method: ", el("b", "about__match", keyword));
      return p;
    }
    return null;
  };
}

/** About a dozen words either side of a match in the question's text, with the
 *  searched words in bold. Short maths stays (and is typeset); long maths, such as
 *  a displayed equation, becomes "…", so the line stays a line. */
function snippet(text, at, length, re) {
  const flat = text.replace(/\$\$([\s\S]+?)\$\$/g, (_, m) => `$${m.replace(/\\tag\{[^}]*\}/g, "")}$`)
    .replace(/\\(textit|textbf|emph)\{([^{}]*)\}/g, "$2").replace(/\s+/g, " ");
  // The same match in the flattened text: near the same place, so search from a little before.
  re.lastIndex = Math.max(0, Math.min(at, flat.length) - 60);
  const m = re.exec(flat) ?? { index: 0, 0: "" };
  const maths = [...flat.matchAll(/\$[^$]+?\$/g)].map(x => [x.index, x.index + x[0].length]);
  const inside = i => maths.find(([a, b]) => i > a && i < b);
  let start = Math.max(0, m.index - 70), end = Math.min(flat.length, m.index + m[0].length + 70);
  // Never cut through maths: leave out the part-cut piece at either end.
  if (inside(start)) start = Math.min(inside(start)[1], m.index);
  if (inside(end)) end = Math.max(inside(end)[0], m.index + m[0].length);
  if (start > 0 && flat[start - 1] !== " ") start = flat.indexOf(" ", start) + 1 || start;
  if (end < flat.length && flat[end] !== " ") { const sp = flat.lastIndexOf(" ", end); end = sp > m.index ? sp : end; }
  const piece = flat.slice(start, end).trim().replace(/^\d+\s+(?=\S)/, "");   // the question's own number
  const span = el("span", "about__why");
  if (start > 0) span.append("… ");
  for (const part of piece.split(/(\$[^$]+?\$)/)) {
    if (!part) continue;
    if (part.startsWith("$")) {
      // Long or multi-line maths (a matrix, a displayed equation) would make the row tall.
      if (part.length > 60 || /\\begin|\\\\/.test(part)) {
        if (!/…\s*$/.test(span.textContent)) span.append("…");
        continue;
      }
      span.append(part);
      span.classList.add("about__why--maths");
      continue;
    }
    re.lastIndex = 0;
    let last = 0;
    for (const hit of part.matchAll(re)) {
      span.append(part.slice(last, hit.index), el("b", "about__match", hit[0]));
      last = hit.index + hit[0].length;
    }
    span.append(part.slice(last));
  }
  if (end < flat.length) span.append(" …");
  return span;
}

/**
 * For a search with no results, the words whose removal would give some: each
 * word, and each pair that only means something together ("paper 1",
 * "difficulty 4", "no mechanics"). At most four, in the order they were typed.
 */
function waysOut(query) {
  const tokens = query.match(/"[^"]*"|\S+/g) ?? [];
  const meaningful = words => {
    const { parsed } = results(words);
    return !state.search.isEmpty(parsed) && !parsed.unknown.length;
  };
  // A topic, year, paper, difficulty and so on, not just a word looked for in the text:
  // "since" is a word some questions use, but "since 2024" is a year range.
  const structural = words => {
    const { parsed } = results(words);
    return !state.search.isEmpty({ ...parsed, words: [], phrases: [], notWords: [] });
  };
  const out = [];
  const seen = new Set();
  const tryRemoving = (from, count) => {
    const removed = tokens.slice(from, from + count).join(" ");
    const rest = [...tokens.slice(0, from), ...tokens.slice(from + count)].join(" ");
    if (!rest || seen.has(rest)) return;
    const n = results(rest).list.length;
    if (n) { seen.add(rest); out.push({ removed, query: rest, count: n, from }); }
  };
  // Pairs first, where the first word means nothing structural alone: "paper 1", "difficulty 4",
  // "no mechanics", "since 2018" ("integration paper" would be the wrong pair). Their
  // words are then not offered one at a time: "without 5" would make no sense.
  const paired = new Set();
  for (let i = 0; i + 1 < tokens.length; i++) {
    if (paired.has(i) || structural(tokens[i])) continue;
    const pair = `${tokens[i]} ${tokens[i + 1]}`;
    const { parsed } = results(pair);
    // The first word must be taken up by the pair: in "matrix 2008", "matrix" is
    // still a word of its own, so the two are offered separately.
    if (!structural(pair) || parsed.words.length || parsed.unknown.length) continue;
    paired.add(i).add(i + 1);
    tryRemoving(i, 2);
  }
  tokens.forEach((t, i) => { if (!paired.has(i) && meaningful(t)) tryRemoving(i, 1); });
  return out.sort((a, b) => a.from - b.from).slice(0, 4);
}

/** Examples to click, grouped by what they do. Each runs that search. */
const EXAMPLES = [
  ["A topic", ["integration", "mechanics", "number theory"]],
  ["A paper or year", ["paper 3", "2019", "2015-2019", "since 2018"]],
  ["Both", ["integration paper 3", "probability since 2020"]],
  ["Words in the question", ["matrix", "\"show that\"", "cauchy"]],
  ["Difficulty", ["easy", "hard", "difficulty 4"]],
  ["With a graph drawn", ["graph", "graph paper 1", "no graph"]],
  ["Either, or leave out", ["integration or inequalities", "pure", "no mechanics"]],
  ["One question", ["2021-S2-Q8", "q8 2019"]],
];

function helpPanel(run) {
  const panel = el("div", "search__help");
  panel.append(el("p", "search__help-intro",
    "Type plain words; each one narrows the list. Try one of these:"));
  const list = el("dl", "search__help-list");
  for (const [label, examples] of EXAMPLES) {
    const dd = el("dd");
    examples.forEach((ex, i) => dd.append(i ? " · " : "", textButton(ex, () => run(ex))));
    list.append(el("dt", "", label), dd);
  }
  panel.append(list);
  return panel;
}

/**
 * Marks the searched-for words where a summary uses them, so a row shows why it
 * matched. Returns (text) => [nodes]. Words found only in the full question text
 * leave the summary as it is.
 */
function highlighter(parsed) {
  const re = termPattern(parsed);
  if (!re) return text => [text];
  return text => {
    const out = [];
    let at = 0;
    for (const m of text.matchAll(re)) {
      if (m.index > at) out.push(text.slice(at, m.index));
      out.push(el("b", "about__match", m[0]));
      at = m.index + m[0].length;
    }
    if (at < text.length) out.push(text.slice(at));
    return out;
  };
}
