/**
 * The search box's language: plain words, no syntax to learn.
 *
 *   2021-S2-Q8                    that question
 *   2019, 2015-2019, 2015 to 2019 years
 *   since 2018, before 2012       open-ended years
 *   S3, paper 3, paper III, III   papers (bare "1"/"I" are too ambiguous)
 *   q8, question 8                question number
 *   integ, number theory, stats   topics: a topic's name, or the start of it
 *   integration inequalities      both topics ("and" also works)
 *   integration or inequalities   either topic
 *   no / without mechanics        leave a topic out
 *   pure                          leave out mechanics and probability
 *   with solution                 has my solution
 *   matrices, cauchy, "show that" words or "quoted phrases" in the question text
 *   no collisions                 leave out questions whose text mentions it
 *
 * Every other word is looked for in the questions' text (data/question_text.json),
 * so "matrices" finds questions about matrices rather than every "Geometry and
 * vectors" question. Only a word no question uses falls back to the old, broader
 * tags ("kinematics" → Mechanics). A word that is in neither is reported back,
 * with a suggestion when it looks like a typo. This module has no DOM code, so it
 * can be tested on its own.
 */

/** Short forms of topic names that are not the start of the name. */
const ALIASES = {
  stats: "Probability and statistics",
};

/** Everyday words for a topic. Like the old tags, used only when no question's
 *  text has the word, so "collisions" finds the questions about collisions. */
const FALLBACK_WORDS = {
  counting: "Combinatorics",
  projectiles: "Mechanics",
  forces: "Mechanics",
  collisions: "Mechanics",
  particles: "Mechanics",
  recurrence: "Sequences and series",
};

/** Topics that "pure" leaves out. */
const APPLIED = ["Mechanics", "Probability and statistics"];

const FILLER = new Set(["and", "the", "a", "an", "of", "on", "in", "all", "any",
  "questions", "question", "only", "with", "has", "have", "my", "step", "paper", "papers", "from",
  "to", "is", "are", "be", "it", "as", "at", "by", "for", "if", "about"]);
const NEGATE = new Set(["no", "not", "without", "except", "excluding", "nor"]);
const SOLUTION = new Set(["solution", "solutions", "solved", "answer", "answers"]);
const ROMAN = { i: 1, ii: 2, iii: 3 };

const words = text => text.toLowerCase().split(/[^a-z0-9]+/).filter(w => w && w !== "and");

const isYear = w => /^(19|20)\d\d$/.test(w ?? "");

/** "2", "ii", "s2" → 2; anything else → 0. */
function paperNumber(w) {
  if (!w) return 0;
  const m = w.match(/^s?([1-3])$/);
  return m ? Number(m[1]) : ROMAN[w] ?? 0;
}

/** Levenshtein distance, for "did you mean". */
function distance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const next = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = next;
    }
  }
  return row[b.length];
}

/**
 * @param topicGroups [[topicName, [tag, ...]], ...] from data/topics.json
 */
export function createSearch(topicGroups) {
  const topicNames = topicGroups.map(([name]) => name);

  // Every name a topic can be found by. Its own name and short forms come first;
  // its old tags only when the question text has nothing better.
  const vocab = [];
  for (const [name, tags] of topicGroups) {
    vocab.push({ topic: name, words: words(name), own: true });
    for (const tag of tags) vocab.push({ topic: name, words: words(tag), own: false });
  }
  for (const [alias, name] of Object.entries(ALIASES)) {
    if (topicNames.includes(name)) vocab.push({ topic: name, words: [alias], own: true });
  }
  for (const [word, name] of Object.entries(FALLBACK_WORDS)) {
    if (topicNames.includes(name)) vocab.push({ topic: name, words: [word], own: false });
  }

  /** Topics a phrase (list of words) names. Whole-word matches beat prefixes. */
  function topicsFor(phrase, own) {
    const exact = new Set(), prefix = new Set();
    for (const { topic, words: nw, own: isOwn } of vocab) {
      if (isOwn !== own) continue;
      for (let j = 0; j + phrase.length <= nw.length; j++) {
        const fits = phrase.every((p, k) => nw[j + k].startsWith(p) && (p.length >= 3 || nw[j + k] === p));
        if (!fits) continue;
        (phrase.every((p, k) => nw[j + k] === p) ? exact : prefix).add(topic);
      }
    }
    return [...(exact.size ? exact : prefix)];
  }

  /** The closest topic (by any of its words) to a misspelt word, if close enough. */
  function suggest(word) {
    if (word.length < 4) return null;
    let best = null, bestDistance = word.length >= 7 ? 3 : 2;
    for (const { topic, words: nw } of vocab) {
      for (const w of nw) {
        const d = distance(word, w);
        if (d < bestDistance) { best = topic; bestDistance = d; }
      }
    }
    return best;
  }

  /**
   * @param isTextWord  (word) => true if some question's text contains it.
   *                    Without it, words that aren't understood are reported.
   */
  function parse(query, { isTextWord = () => false } = {}) {
    const result = {
      code: null,
      years: new Set(), ranges: [], yearMin: null, yearMax: null,
      papers: new Set(), numbers: new Set(),
      groups: [], excluded: new Set(), pure: false, withSolution: false,
      words: [],      // [{ term, label }] searched for in the question text
      notWords: [],   // [{ term, label }] the text must not mention
      phrases: [],    // "quoted phrases", searched for as they are
      unknown: [],    // [{ word, suggestion }]
      ambiguous: [],  // [{ word, topics }]
    };

    // "Quoted phrases" first, so their words aren't read as topics.
    query = query.replace(/["“”]([^"“”]+)["“”]?/g, (_, phrase) => {
      const clean = searchableText(phrase).trim();
      if (clean) result.phrases.push(clean);
      return " ";
    });

    const t = query.toLowerCase()
      .replace(/[–—]/g, "-")
      .replace(/(\d{4})\s*-\s*(\d{4})/g, "$1-$2")   // "2015 - 2019" → "2015-2019"
      .split(/[\s,;]+/)
      .filter(Boolean);

    let negate = false, either = false;

    for (let i = 0; i < t.length; i++) {
      const w = t[i];
      let m;

      if ((m = w.match(/^(\d{4})-s([1-3])-q(\d{1,2})$/))) {
        result.code = `${m[1]}-S${m[2]}-Q${Number(m[3])}`;
      } else if ((m = w.match(/^(\d{4})-s([1-3])$/))) {
        result.years.add(Number(m[1]));
        result.papers.add(Number(m[2]));
      } else if ((m = w.match(/^(\d{4})-(\d{4})$/))) {
        const [a, b] = [Number(m[1]), Number(m[2])].sort((x, y) => x - y);
        result.ranges.push([a, b]);
      } else if (isYear(w)) {
        if (["to", "until", "-"].includes(t[i + 1]) && isYear(t[i + 2])) {
          const [a, b] = [Number(w), Number(t[i + 2])].sort((x, y) => x - y);
          result.ranges.push([a, b]);
          i += 2;
        } else {
          result.years.add(Number(w));
        }
      } else if (["since", "after", "from"].includes(w) && isYear(t[i + 1])) {
        result.yearMin = Number(t[++i]) + (w === "after" ? 1 : 0);
      } else if (["before", "until", "up"].includes(w)) {
        if (w === "up" && t[i + 1] === "to") i++;
        if (isYear(t[i + 1])) result.yearMax = Number(t[++i]) - (w === "before" ? 1 : 0);
        else result.unknown.push({ word: w, suggestion: null });
      } else if (["paper", "papers", "step"].includes(w) && paperNumber(t[i + 1])) {
        result.papers.add(paperNumber(t[++i]));
        // "paper 2 or 3", "papers II and III"
        while (["or", "and"].includes(t[i + 1]) && paperNumber(t[i + 2])) {
          result.papers.add(paperNumber(t[i + 2]));
          i += 2;
        }
      } else if (/^s[1-3]$/.test(w) || w === "ii" || w === "iii") {
        result.papers.add(paperNumber(w));
      } else if ((m = w.match(/^q(\d{1,2})$/))) {
        result.numbers.add(Number(m[1]));
      } else if (w === "question" && /^\d{1,2}$/.test(t[i + 1] ?? "")) {
        result.numbers.add(Number(t[++i]));
      } else if (SOLUTION.has(w)) {
        result.withSolution = true;
      } else if (w === "pure") {
        result.pure = true;
      } else if (NEGATE.has(w)) {
        negate = true;
      } else if (w === "or") {
        either = true;
      } else if (FILLER.has(w)) {
        // nothing
      } else {
        // Try the longest phrase first ("number theory" before "number"), and for
        // each: a topic's own name, then the question text, then the old tags.
        let matched = false;
        for (let n = Math.min(4, t.length - i); n >= 1 && !matched; n--) {
          const raw = t.slice(i, i + n);
          if (raw.some(x => x === "or" || NEGATE.has(x))) continue;
          const phrase = raw.filter(x => x !== "and");
          if (!phrase.length || raw[raw.length - 1] === "and") continue;
          let topics = topicsFor(phrase, true);
          if (!topics.length) {
            const term = textTerm(raw.join(" "), isTextWord);
            if (term) {
              (negate ? result.notWords : result.words).push({ term, label: raw.join(" ") });
              if (!["or", "nor"].includes(t[i + n])) negate = false;
              either = false;
              matched = true;
              i += n - 1;
              break;
            }
            topics = topicsFor(phrase, false);
          }
          if (!topics.length) continue;
          matched = true;
          i += n - 1;

          if (topics.length > 1) {
            result.ambiguous.push({ word: raw.join(" "), topics });
          } else if (negate) {
            result.excluded.add(topics[0]);
            // "no mechanics or statistics" leaves both out
            if (!["or", "nor"].includes(t[i + 1])) negate = false;
            either = false;
          } else if (either && result.groups.length) {
            result.groups[result.groups.length - 1].push(topics[0]);
            either = false;
          } else {
            result.groups.push([topics[0]]);
            either = false;
          }
        }
        if (!matched) result.unknown.push({ word: w, suggestion: suggest(w) });
      }
    }

    if (result.pure) for (const topic of APPLIED) if (topicNames.includes(topic)) result.excluded.add(topic);
    return result;
  }

  /** Does question q ({ year, paper, question, tags, solutions }) fit the parsed search? */
  function matches(q, s) {
    if (s.code) return `${q.year}-S${q.paper}-Q${q.question}` === s.code;
    if (s.years.size || s.ranges.length) {
      if (!s.years.has(q.year) && !s.ranges.some(([a, b]) => q.year >= a && q.year <= b)) return false;
    }
    if (s.yearMin !== null && q.year < s.yearMin) return false;
    if (s.yearMax !== null && q.year > s.yearMax) return false;
    if (s.papers.size && !s.papers.has(q.paper)) return false;
    if (s.numbers.size && !s.numbers.has(q.question)) return false;
    if (!s.groups.every(group => group.some(topic => q.tags.includes(topic)))) return false;
    if (q.tags.some(topic => s.excluded.has(topic))) return false;
    if (s.withSolution && !(q.solutions ?? []).length) return false;
    if (s.words.length || s.phrases.length) {
      if (!q.searchText) return false;
      if (![...s.words.map(w => w.term), ...s.phrases].every(term => q.searchText.includes(` ${term}`))) return false;
    }
    if (q.searchText && s.notWords.some(w => q.searchText.includes(` ${w.term}`))) return false;
    return true;
  }

  /** True when the search narrows anything down. */
  function isEmpty(s) {
    return !s.code && !s.years.size && !s.ranges.length && s.yearMin === null &&
      s.yearMax === null && !s.papers.size && !s.numbers.size && !s.groups.length &&
      !s.excluded.size && !s.withSolution && !s.words.length && !s.phrases.length &&
      !s.notWords.length;
  }

  return { parse, matches, isEmpty, APPLIED };
}

/**
 * The form of a word or phrase to look for in the question text, or null if no
 * question has it. Text is matched at the start of words, so a plural is cut back
 * to what it shares with its singular: "matrices" → "matri" finds "matrix" too.
 */
function textTerm(phrase, isTextWord) {
  const clean = searchableText(phrase).trim();   // "cauchy-schwarz" → "cauchy schwarz"
  if (!clean) return null;
  const singular = clean.replace(/ices$/, "ix").replace(/ies$/, "y").replace(/(ch|sh|x|z|ss)es$/, "$1").replace(/s$/, "");
  let shared = 0;
  while (shared < clean.length && clean[shared] === singular[shared]) shared++;
  const term = shared >= 4 && shared < clean.length ? clean.slice(0, shared) : clean;
  return isTextWord(term) ? term : null;
}

/**
 * Question text made searchable: lower case, LaTeX commands kept as words
 * (\\cos → cos), braces and other markup turned into spaces.
 */
export function searchableText(text) {
  return " " + text.toLowerCase()
    .replace(/\\(textit|textbf|emph|text|mathrm|mathbf|tag)\b/g, " ")  // markup, not words
    .replace(/\\([a-z]+)/g, " $1 ")
    .replace(/[^a-z0-9\u00c0-\u024f\u0370-\u03ff]+/g, " ")
    .replace(/\s+/g, " ") + " ";
}
