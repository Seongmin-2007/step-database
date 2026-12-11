# STEP Questions: features and design choices

Every feature on steppaper.co.uk, what it does, why it works the way it does,
and what could still be better. The guiding rule throughout: someone who has
never used the site should understand each page without instructions, and
nothing should be on screen that most visitors don't need.

Last reviewed: December 2026.

---

## Contents

1. [The home page: search and the question list](#1-the-home-page-search-and-the-question-list)
2. [Topic pages](#2-topic-pages) and [Ideas](#ideas-the-methods-and-a-light-roadmap)
3. [A question's page](#3-a-questions-page)
4. [A paper's page and the mock timer](#4-a-papers-page-and-the-mock-timer)
5. [Worksheets](#5-worksheets)
6. [Across the site](#6-across-the-site)
7. [Behind the scenes: data, search engines, visitor counts](#7-behind-the-scenes)
8. [Deliberately left out](#8-deliberately-left-out)
9. [Improvements, ranked](#9-improvements-ranked)

---

## 1. The home page: search and the question list

**What it is.** One search box, a sentence saying how the search was understood,
a "browse" index of things you could add to the search, and a table of every
matching question.

### The search box

- **Plain words, no syntax.** "integration paper III", "hard mechanics since 2015",
  "matrices no probability", "2019 q8". Anything that isn't a year, paper, topic
  or difficulty is looked for in the question's text, its summary and its hidden
  method keywords, so "cauchy" or "pgf" find the questions that use them.
- **It says what it understood.** Under the box: "Hard questions on Integration
  from Paper III (difficulty 4–5 of 5): 12." A newcomer learns the search
  language by watching this sentence, without reading any help.
- **It never fails silently.** A word no question uses is reported ("No question
  uses …"), with a "Did you mean …?" button for likely typos. A word that could
  mean two topics offers both.
- **A dead end offers the way out.** When nothing fits, the sentence names the
  words whose removal would give results, with counts: "No question fits all of
  it. Without "hard": 3 · Without "paper 1": 12." Pairs that only mean something
  together ("paper 1", "since 2024", "difficulty 5") are removed together.
- **"How to search", only when stuck.** After an unused word or a dead end, a
  button opens examples grouped by what they do (a topic, a paper or year, both,
  words in the question, difficulty, either or leave out, one question). Each
  example runs its search, so people learn by trying something that works rather
  than guessing. It stays open while they try more, until they hide it.
- **Results update as you type.** There is no search button to press.
- **Typing a question code goes straight there.** "2021-S2-Q8" then Enter.
- **"graph"** finds the questions whose solution draws a graph ("no graph" leaves them
  out); "sketch" is still a word of the question, so it finds every question that asks
  for one, drawn or not.

*Why:* a filter panel with dropdowns for topic, paper, year and difficulty would
take more screen space than the results and need several clicks. Typing is
faster for people who know what they want, and the browse index (below) covers
people who don't.

### The browse index

Rows of clickable words: **Topics** (with "Pure only"), **Difficulty** (Easy ·
Medium · Hard), **Graphs** (With a graph), **Papers**, **Years**, in the order people reach for them. Each shows how many of the current results
it would leave, and entries that would leave none disappear. Clicking one adds
its words to the search box, so the box is always the single source of truth.

- **Open on desktop, folded on phones**, where it would push the results off
  the first screen.
- **Difficulty is three bands, not five numbers**, because "easy / medium /
  hard" is a choice a beginner can make; "difficulty 2" needs the scale
  explained. Exact numbers still work in the box ("difficulty 4", "difficulty 2-3").
- **The only place difficulty is offered before a question is opened.** It is for
  choosing what to practise; nothing shows a question's rating next to it.

### The table

Columns: **Question** (the code) and **About** (the one-line summary). Grouped by year and paper, newest first, with each paper's heading
linking to the whole paper.

- **Summary, not topics, in the About column.** Showing both made two lines per
  row and the table hard to scan. Topics are in the browse index and on each
  question's page.
- **Every row shows why it matched.** Searched words are highlighted in the
  summary. When the summary doesn't have the word, a grey second line does: a
  snippet of the question's own text around the word (maths typeset; matrices and
  long equations shortened to "…"), or, for a method the summary leaves out,
  "Method: geometric series". Only text searches get the second line; a topic,
  year or difficulty search keeps one line per row. The method line isn't a
  spoiler: it only appears for someone who searched for that method.
- **No difficulty column.** A number seen before you start changes how you
  approach a question: a 5 can put you off trying, and struggling with a 1 feels
  worse than not knowing. The exam never tells you either.
- **Summaries never give the method away.** They say what the question is about
  and what it asks ("Areas between e⁻ˣ and e⁻ˣ sin x, and their infinite sum"),
  not how to do it ("summed as a geometric series"), unless the question itself
  names the method. The methods are kept as hidden keywords, so searching
  "geometric series" still finds it.
- **On phones** each row becomes two lines: the code, then the summary.
- **Coming back from a question** scrolls the table to the row you opened and
  highlights it, with your search kept.

### Actions next to the count

**Clear** · **Pick one for me** (a random question from the results) · **Print
these N** (only once the search has narrowed things down; nobody prints 608).

---

## 2. Topic pages

**What it is.** `/topics` lists the 15 topics with their counts.
`/topics/integration` is the question list already searched for Integration,
with a heading, a one-line introduction and a title of its own.

- **For a visitor, it's just the filtered list**, so it needs no new controls to
  learn. Changing the search turns it into an ordinary search: the heading goes
  and the address becomes the usual `/?q=...`.
- **For search engines, it's a proper page** ("STEP Integration questions (127)")
  that matches what people type into Google. Topic links on every question page
  point here, which tells Google these pages matter.

### Ideas: the methods, and a light roadmap

**What it is.** `/ideas` lists 44 methods STEP questions are built on (Completing the
square … Polar coordinates) in three stages, *Foundations*, *Core* and *Harder*:
one ruled line per idea with its question count and a one-line description, and a quiet
"All · Pure · Mechanics · Probability" filter row.
`/ideas/telescoping` explains one idea in short paragraphs, lists cues for when to reach
for it, says how STEP uses it (with links to example questions), works a small example
and then one real part of a STEP question, lists the common mistakes from the examiners'
reports, then lists real STEP questions that need it in three bands (*To start*, *Then*,
*Harder*), and ends with "Now try one without being told the method: Pick one for me" and
"Next idea". A line such as "Mostly Paper III questions." appears when one paper has 60%
or more of the idea's questions.

- **Every idea is split into sections.** After a short "The idea", each page has 2–6
  sections, one per sub-technique (for Completing the square: the basic move with a
  coefficient in front of $x^2$, least values and ranges, two variables, circles), each
  with its own worked example, and an "On this page" line at the top to jump to one.
  The outlines were written by hand, the text drafted by Claude Haiku from them, and
  every worked example checked by hand or with sympy.
- **Jensen lives under Inequalities.** Convexity and Jensen's inequality is a section of
  Inequalities rather than its own idea, since it is one more way of proving an
  inequality. The old address `/ideas/convexity-jensen` redirects there.
- **Where the extra content comes from.** "How STEP uses it", "Common mistakes" and the
  STEP example were drafted by Claude Haiku from the tagged questions, their examiners'
  points and their worked solutions, then read and checked by hand: mistakes that were
  about one question only, or misleading, were cut, and every worked example's algebra was
  checked. The AoPS wiki refused automated access, so it was not used.

- **Why a roadmap, but a light one.** A first-time visitor sees 608 questions and no
  place to start; an order answers that. A NeetCode-style map with progress ticks was
  rejected: STEP questions mix 2–3 ideas, the real skill is spotting the method unaided,
  and ticks are state to manage. So it's a plain list, with no tracking.
- **The questions are tagged, not guessed from words.** Each question's key ideas (at
  most 3) and the ideas it uses along the way (at most 3) were tagged by AI from the
  question and its solution (`data/question_ideas.json`), then rechecked against the
  worked solutions in a second pass, which also tagged the 12 newer ideas. A thin idea (fewer than 8 key
  questions) also lists the questions that use it along the way, after the key ones.
- **No difficulty numbers on the list**, only the order, for the same reason the
  difficulty is hidden elsewhere.
- **"Pick one for me"** picks a random question from the same area (pure, mechanics or
  probability) whose key ideas are all this one or earlier on the path, so it never needs
  an idea not yet met (any question in the area if that leaves fewer than 5): the
  method-spotting practice that labelling every question takes away.
- **"Next idea"** stays in the same area (pure, mechanics, probability), with "or switch
  to …" when the path's next idea is in another area.
- **"Start here"** marks the easiest practice question, and **"Print these N"** prints
  the list as a worksheet, one question per page, in the same order (`/print?idea=…`).
- **Working through the list.** Opening a question from an idea page makes Previous and
  Next (and the arrow keys) follow that idea's list, and the crumbs read "Ideas /
  Telescoping sums and products". Going back to the question list ends it.
- **How it connects, without adding clutter:**
  - *Solutions:* "Ideas used: …" and any "Another way, using …" appear at the end, only
    once every part is open, since they can name a later part's method.
  - *Search:* idea names are hidden search words, and a search naming a method (such
    as "telescoping") gets one note, "There's a page on Telescoping sums and products".
  - *Topic pages:* one line, "Ideas for integration: …", for ideas mostly used in that topic.
  - *Similar questions:* shared key ideas count strongly.
  - *Home:* the intro ends "New to STEP? Start with the ideas, in order." The footer
    links to Ideas.
  - *Search engines:* each idea has a static page and is in the sitemap.
- **"Another way"** is written by hand and each one checked (with sympy where there is
  algebra), so they are added in small batches (16 so far, listed in `data/ideas.json`). Each
  shows on the idea page as "It also works for" and at the end of the question's
  solution. Only routes that are genuinely different from the worked solution count.
- **Checked by hand.** Every explanation, cue and worked example was proofread and its
  arithmetic checked; every idea's list of key questions was read against the
  questions' summaries, and 18 tags that did not fit were removed.

---

## 3. A question's page

Top to bottom, in the order a student needs them:

1. **Where you are:** All questions / 2019 / Paper II.
2. **The code** as the heading (2019-S2-Q12).
3. **Topics**, each linking to its topic page.
4. **The question itself**, as the original typeset image. On a phone, tapping it
   opens it full size to zoom and scroll around, and a line under it says so.

No summary and no difficulty here: the question is right below, so the summary
only repeats it, and either can tell you how hard it is or how to start before you
have tried. The summary is still the page's title in Google and the row in the list.
5. **No "Question as text" fold.** It was removed so the page doesn't offer the
   transcription for copying; the text still drives search, and the static page
   search engines read still has it.
6. **The solution** (below).
7. **"What the examiners said"**, folded (below).
8. **The official PDFs** for this question: the examiners' report and mark scheme,
   each opening at this question's page.
9. **Similar questions**: four, with their summaries so you can tell which you want.
10. **Previous / next question**, within your current search if you came from one.
11. **The rest of the paper** as numbers 1 to 13.

### The worked solution

- **Revealed a part at a time.** The row "Show part (i) (ii) (iii) · all" is there
  from the start, so you can check part (ii) without opening part (i). Each part opens and closes on its own, and
  they always appear in order. Questions with one part just get Show / Hide.
  *Why:* the point of a solution is to check your work or get unstuck without
  spoiling the parts you haven't tried yet.
- **The difficulty, with its reason, appears only once every part is open**, at the
  end of the solution: by then it can't put you off or give anything away. The reason
  often names a later part's method ("(iii) is the standard bound …"), so showing
  it with part (i) gave part (iii) away. *(Fixed during this review.)*
- **Honest about being AI-written.** "Solution, written by AI" in the heading; at
  the end, "Written and checked by AI, so it may still contain mistakes; the mark
  scheme is the official answer." If the solver had to assume something the
  question leaves open, a note at the top says so.
- **"Report a mistake"** opens an email to the site with the question code
  already in the subject and blank lines for which part and what's wrong.
- **Loads only when opened**, and only that paper's file (about 40 KB), so the
  page itself stays fast.
- **Part labels in bold** as on the printed paper, so you can see where each
  part starts.
- **Long equations scroll sideways** inside their own box on phones instead of
  widening the page.
- **Keyboard:** S takes the next step, in the order the solution reads: the next
  part's answer, then its working, then the part after (a part with no answer opens
  straight to its working). Once everything is open, S closes it all.

### Answers to check

**What it is.** A part with a real result (a value, a condition, a count, a
sketch's key features) opens to "(ii) Answer: $x = 792$." and a quiet **Show the
working** under it; the working, with how the marks go, is one click further. A
part with no answer ("show that" parts and proofs) opens straight to its working.

- **Why:** most students want to check a number before reading a page of working;
  the answer lets them, without seeing how it was done.
- **No extra row of buttons:** it uses the part buttons already there, and it will
  suit sketch answers once diagrams exist.
- **Each part is closed, at its answer, or open with its working.** A part button
  opens its part at the answer; closing the part folds the working again, so it
  reopens at the answer. **all** is for reading the whole solution, so it opens every
  part with its working. The difficulty's reason and the ideas used wait until all of
  it is open, as they name the method.
- **The answer and the working cannot disagree.** Each answer was drafted by
  Claude Haiku from the worked solution and kept only if every piece of its maths
  appears in that same part of the solution (an equation's sides in the same
  display, in order) and renders in KaTeX. An answer already stated in the question
  is dropped too, as that part was a "show that" (`scripts/answers.py`,
  `data/answers.json`).
- **Counted:** opening a part with an answer counts as **answer-shown**.

### Graphs

**What it is.** A part that asks for a sketch opens to the graph, drawn: "(i) The
graph:" or, when the part also has an answer, under "(i) Answer: …". The curve,
asymptotes dashed, a region shaded when the question asks about one. Where the
question has constants, the graph picks typical values and says so ("With $a = 1$."),
with one graph per case, one under another.

- **Easy to read.** Each graph is drawn up to 560px wide, with a key beside it (under
  it on a phone). Marked points carry a letter on the drawing, **A**, **B**, **C**, and
  the key gives their coordinates as the solution writes them, so the drawing stays
  clear however many points there are.
- **A scale you can read.** Both axes are numbered: about one number every 70 units
  of drawing, at 1, 2 or 5 times a power of ten, or in multiples of $\pi$ where the
  solution's own coordinates on that axis are. Curves whose shape is geometry
  (parametric, polar, a circle written as $y = \pm\sqrt{\dots}$) keep equal scales, so
  a circle is round; the window is widened for them, never squashed. A plain
  $y = f(x)$ may use different scales on its axes, as printed graphs often do, and
  its numbers show it.
- **Always on its axes.** An axis that only just misses the drafter's window (within
  a third of it) is brought in; one far away is drawn along the edge, with its
  numbers saying where it is.
- **Jumps and holes as in a textbook.** Each piece of a function defined piece by
  piece ends in a filled dot where it includes its end and an open circle where it
  does not; a point a function skips, like $x/(\mathrm{e}^x - 1)$ at $0$, is an open
  circle. Near an asymptote, a gap in the domain or a jump the curve is sampled
  again closer and closer, so it runs right up to it.
- **Equations as a solution writes them.** The key prints each curve from the same
  expression it is drawn from, tidied: a curve drawn as $x = t$, $y = f(t)$ is
  given as $y = f(x)$, and numbers are shown as fractions and multiples of $\pi$,
  $\sqrt2$ and $\sqrt3$ where they are ($0.785398$ is $\tfrac{\pi}{4}$).
- **Colour only when it tells curves apart.** One curve is drawn in the page's ink.
  Several are blue, red and green as well, and the key gives each one's equation in its
  colour; a point takes the colour of the curve it is on. Pieces of one piecewise
  function, and the branches either side of an asymptote, share a colour. The colours
  are at least 4.5:1 against the page, with lighter ones in dark mode.

- **The graph is the answer, so no new button.** For a sketch, the picture is what
  you check your own against, so it takes the answer's place: the part buttons, **S**,
  **all** and "Show the working" work as before, with no fourth state to learn.
- **Never a spoiler:** it shows only once its part is opened, and its labels only use
  results from that part or an earlier one.
- **Drawn, not pictures.** Each graph is data (`data/graphs.json`): the window, the
  curves as expressions (y = f(x), parametric or polar), the points, the asymptotes.
  `js/graph.js` draws it as SVG in the page's ink, so dark mode and printing just
  work, and labels are typeset like the rest of the solution. Expressions use a short
  list of functions, so the data can never run code.
- **Checked before it is kept** (`scripts/graphs.py`, with sympy): every point lies on
  its curve, every asymptote is one (the curve really runs off along it, slowly for a
  logarithm, within its drawn range for a parametric or polar curve), a curve heading
  for an asymptote reaches it instead of stopping short in mid-air, the window frames
  the shape rather than squashing it, and each label's maths is in the solution. Drafted
  by Claude Haiku; a graph that failed went back once with the reason, and two whose
  window was still too wide were framed by hand (2010-S2-Q8, 2023-S3-Q3), as were three
  that stopped short of an asymptote (2012-S3-Q6, 2013-S1-Q2, 2014-S2-Q12). 164 graphs,
  covering all 94 questions that ask for a sketch, graph or drawing; one part is left
  out by hand (2019-S2-Q6 (ii), whose question says not to find the curve).
- **Not only curves.** A plot of values (a distribution, $p_r$ against $r$) is drawn as
  lines up from the axis, and each value must be a number the solution writes. Points
  named in the solution ($U$, $V$, $W$; $A$, $B$, $P$) are named on the drawing, with
  straight sides in ink and no key, so a triangle in the Argand plane or a vector
  diagram reads as a diagram. Axes can carry other names ($\mathrm{Re}$, $\mathrm{Im}$;
  $r$, $p_r$). A sketch the whole question rests on is drawn with the solution's
  opening, before part (i) (2019-S2-Q2). Shaded regions each have their own colour.
- **The halves of one curve** ($y=\pm\sqrt{\dots}$) share a colour and one key entry
  with $\pm$; a curve on an axis (a locus along the real axis) is never drawn in ink,
  where it would vanish into the axis; points with the same label, such as $(\pm2,-16)$,
  share a letter.
- **Equations as the question writes them.** The key names a curve by the equation the
  question or solution gives it: $x(x^2+y^2)=-1$, $(x+1)^2+y^2=1$, $r=2+\sec\theta$,
  not the $y=\pm\sqrt{\dots}$ or parametric form it is drawn from. Each such curve carries
  the written equation and a plain form $F(x,y)$ that is $0$ on it; the checker keeps the
  equation only if it is in the text and every drawn point satisfies $F=0$ (its distance
  from the curve, $|F|/|\nabla F|$, under 0.5% of the window), otherwise the key falls
  back to the drawn form. 47 curves in 20 parts carry one. The check also found a wrong
  graph: the oval in 2020-S2-Q2 (ii) had been drawn too thin, through the right two
  points but off its equation everywhere else; it is now drawn from the equation.
- **Points off the curves** are allowed only when the text writes them out, both
  values among its numbers: a circle's centre, a centre of mass. A point the curve
  leaves out (a locus with a point missing) is drawn hollow.
- **On the ideas pages too.** Worked examples on 28 ideas' pages are drawn (73 graphs)
  when a picture is what the working describes: curves and their key points, areas,
  intersections, tangents and normals, loci, polar curves, trajectories, cobwebs,
  distributions, the Argand plane, triangles. All six on Curve sketching; examples that
  are pure algebra, counting or proof have none. Drafted by Claude Haiku (Curve
  sketching by hand), kept in `data/idea_graphs.json` and checked the same way, against
  the example's own text (`scripts/graphs.py --ideas`). A STEP example reuses its
  question's graph when it is the same part. Looked over by eye as well: two were
  dropped (a lamina whose shading did not match its centres, velocities that need
  arrows), two reframed.
- **Letters that fit:** each letter sits at the first corner around its point that is
  clear of the others and inside the figure, measured again when the column narrows.
- **Read aloud:** each graph has a description, "Graph of y = …, marked points …,
  asymptotes …", built from the same data.
- **Found:** "graph" in the search, and the Graphs row in the browse index.
- **Counted** as **graph-shown**.

### How the marks go

**What it is.** Each part of a solution ends with a quiet line, "About 6 of 20 marks.
A full answer shows:", and 2–4 short points: the steps and results a marker looks
for. For 197 questions (2015–2019 and 2023–2025) it says "6 of 20 marks in the
mark scheme": the split is read from the official mark schemes (OCR's for 2023–2025,
the ones linked from Physics & Maths Tutor for 2015–2019; their points stay the
worked solution's, as the older schemes' maths did not survive PDF extraction). For
other years, which have no published scheme, the split is an estimate from the worked
solution, and the line under the solution says so. A question in one part just
says "A full answer shows:".

- **Why:** students mark their own attempts ("probably 15/20?"); this turns the
  solution into something to mark against, part by part.
- **No clutter, no spoilers:** it sits inside the part, so it only shows once that
  part is open, and never names a later part's method.
- **How it was made:** drafted by Claude Haiku (`data/marking.json`, built into the
  paper files and not served whole); every question's split adds to 20 and uses
  the solution's own part labels; the official ones were checked against the
  schemes' part totals, and two miscounts corrected by hand.

### Reporting a mistake

**What it is.** "Report a mistake" under a solution opens a small box: an optional
note ("What's wrong?") and **Send report**. The report reaches the owner's inbox
through a form service (Formspree), so the visitor needs no email app and the
address is never shown. Until the form's ID is set in `js/report.js`, the link opens
an email instead.

- **Kept from flooding the inbox, in three layers.** This browser can send at most
  one report per question a day, 5 a day in all, 30 seconds apart, with notes cut to
  1,000 characters. A hidden field that only bots fill in makes their reports vanish.
  And the form service filters spam and, on its free plan, stops after a fixed number
  of reports a month, a hard ceiling whatever happens.
- **The note is optional**, so reporting costs one click for someone in a hurry; the
  question's code and address are sent with it either way.

### What the examiners said

- **1 to 3 short points** for every question, 2008 to 2025 (608): the
  mistake most people made, the step most missed, what the best answers did.
- **Folded**, for the same reason as the solution: it often gives the method away.
- **In our own words, never quoted**, so the site doesn't republish Cambridge
  Assessment's reports; the full report is one click away.
- **How candidates did, in one line at the top:** how many tried it (most · many ·
  some · few) and how they did (did well · with mixed results · found it hard),
  with the report's own figure where it gives one ("Tried by about three-quarters;
  mean 12/20"). Shown only here, never in the list, the paper page or the
  difficulty filter: a question few chose but did well on may only have been tried
  by the strongest candidates, so popularity and scores do not measure difficulty.
  Drafted by Claude Haiku from the report text, with quotes as evidence; kept only
  where every quote and every number is in the report (`scripts/outcomes.py`,
  `data/outcomes.json`). Where the report says neither, there is no line.
- **The report and mark scheme links stay visible** outside the fold, because the
  solution points to the mark scheme as the official answer.

---

## 4. A paper's page and the mock timer

**What it is.** The whole paper on one page, ready to print or sit as a mock.

- **The rules in one line:** "12 questions, 3 hours. Answer as many as you like;
  your best six count."
- **Grade boundaries** where they were published (not for 2017–2018; the page
  says so rather than leaving a gap).
- **Print this paper · Start a 3-hour timer.**
- **The official PDFs** (report, mark scheme, worked solutions) and OCR's ZIP of
  each year's papers where there is one.
- **No difficulty ratings or summaries next to the questions, on purpose:** in the
  exam you have to judge which six to attempt yourself, and the mock should feel
  the same.

**The timer** is a single line pinned to the foot of the screen
("2019-S2 · 2:41:07 left · Pause · Stop"). It keeps running across pages, reloads
and tabs, so you can open a question's page mid-mock and come back. It isn't
printed.

---

## 5. Worksheets

"Print these N" on a search opens `/print?q=…`: the matching questions, one after
another, ready to print, with a heading saying what they are. It has its own
address, so a teacher can share or reopen the same worksheet. Search engines are
told not to index worksheets, since every question already has its own page.

---

## 6. Across the site

- **Typography:** Computer Modern, the font the papers themselves are set in, so
  the site and the question images look like one document. One accent colour
  (links), thin rules instead of boxes, no cards, gradients or icons.
- **Dark mode:** follows your device, with a switch in the footer that is
  remembered. Question images are recoloured to sit on the dark page.
- **Keyboard shortcuts** (listed in the footer only on devices with a keyboard):
  `/` search, `←` `→` previous and next question, `S` the solution a step at a time.
- **Links don't reload the page**, but every page has a real address you can
  bookmark, share or open in a new tab.
- **The footer says plainly** what was made with AI, where the examiners' points
  come from, and that visits are counted without cookies.
- **Whose is what.** The footer credits the questions to Cambridge University Press &
  Assessment, says the site is independent (not affiliated with or endorsed by them
  or OCR), and claims only what the site wrote: the solutions, answers, summaries,
  ideas and topics. "Own something shown here? Tell us" opens the same small form as
  "Report a mistake", asking what to change or remove and how to reply; it is counted
  as **rights-request**. Whether the question images may be shown at all is for
  Cambridge to say: asking them is still to do.

---

## 7. Behind the scenes

### Search engines

- **A plain HTML page for every question, paper, topic and idea**, built at each
  deploy, with the title, summary, topics, question text, worked solution and
  examiners' points, so Google sees the content without running JavaScript.
  Visitors get the interactive page on top.
- **Titles match how people search:** "STEP 2 2021 Question 4 Solution (2021-S2-Q4)",
  "STEP 2 2021 Paper: Questions and Solutions", and a home page title with "past
  paper". Descriptions name what the page has (worked solution, how the marks go,
  examiners' report, mark scheme, grade boundaries).
- **Pages for the biggest searches:** `/past-papers` (every paper by year, STEP 1–3)
  and `/grade-boundaries` (every year's boundaries in booktabs tables, with "since
  2019 a 1 has needed between … and …"), linked from the footer.
- **sitemap.xml** lists every address; **robots.txt** points to it, keeps worksheets
  out, and blocks crawlers that collect pages to train AI models (GPTBot, ClaudeBot,
  CCBot, Google-Extended and others) without affecting search engines.

### Visitor counts

GoatCounter, at steppaper.goatcounter.com. No cookies and nothing personal, so no
cookie banner. It counts every page view (including pages reached without a
reload), plus five actions: **solution-shown**, **answer-shown**, **graph-shown**,
**report-mistake** and **rights-request**.

### The data

| File | What it holds | Made by |
|---|---|---|
| `data/questions.json` | every question and its image | `generate_questions.py` (at each deploy) |
| `data/question_text.json` | each question's text and one-line summary | AI transcription, checked |
| `data/question_tags.json`, `data/topics.json` | tags per question; the 15 topics as groups of tags | AI tagging; topics edited by hand |
| `data/related.json` | four similar questions each | `scripts/related.py` (at each deploy) |
| `data/solutions_generated.json` | worked solution, difficulty and reason, checks, assumptions | AI, with sympy and numerical checks; 131 hardest or flagged re-checked by a second model |
| `data/examiners.json` | 1–3 points per question from the examiners' reports | `scripts/examiners_text.py`, then summarised by AI |
| `data/answers.json` | the final answer of each part that has one | drafted by AI, checked against the solution by `scripts/answers.py` |
| `data/outcomes.json` | how many tried each question and how they did | drafted by AI from the reports, checked by `scripts/outcomes.py` |
| `data/graphs.json` | the graphs sketch parts ask for, as data to draw | drafted by AI, checked by `scripts/graphs.py` (sympy) |
| `data/idea_graphs.json` | graphs for the ideas pages' worked examples | drafted by hand or AI, checked by `scripts/graphs.py --ideas` |
| `data/paper_links.json` | report, mark scheme and solutions links, page numbers, boundaries | `scripts/build_paper_links.py` |

At each deploy, `scripts/split_solutions.py` splits the solutions, answers,
examiners' points and outcomes into one small file per paper, and `scripts/build_pages.py` builds the
static pages.

---

## 8. Deliberately left out

- **Your own scanned solutions** are hidden, not deleted: the AI solutions cover
  every question in one consistent style. The images and data are still there.
- **"Your marks" and progress tracking** were tried and removed: the options
  (tried / redo / done) needed explaining, and a mark-entry form added clutter for
  a feature few would use without an account.
- **Accounts and sign-in:** nothing on the site needs one, and requiring one would
  stop most first-time visitors.
- **A filter panel with dropdowns:** the search box and browse index do the same
  job in less space.

---

## 9. Improvements, ranked

Found while going through every feature again. The two marked **done** were fixed
during this review; the rest are proposals.

### Done during this review

- **Spoiler in the solution:** the difficulty's reason showed with part (i) open
  and could name a later part's method. It now appears only once every part is open.
- **Maths size in the examiners' points:** it rendered larger than the text around
  it; it now matches the solution and question text.

### Done after the review

1. **Part buttons from the start**, from a small index of each question's parts
   loaded with the list (`data/solution_index.json`).
2. **"Tap the question to enlarge it."** under the image, on phones only.
3. **Browse rows reordered:** Topics, Difficulty, Papers, Years.
4. **Difficulty reasons' maths** put in `$…$` (109 reasons).
5. **Difficulty and summaries kept off the question page and list**, and summaries
   rewritten so they never give the method away (190 of 608 changed), with the
   methods moved into hidden search keywords.

### Worth considering (more work, or a judgement call)

5. ~~Examiners' points for 2023–2025.~~ **Done:** written from the reports in
   OCR's ZIPs. Those questions credit the OCR download instead of linking a report
   page, since OCR no longer publishes the reports as separate PDFs.
6. ~~A static home page for search engines.~~ **Done:** at deploy, the home page's
   HTML lists every question with its summary, by year and paper, instead of
   "Loading the question list…". The app replaces it with the searchable list on load.
7. **Solutions at the back of a worksheet**, as an option when printing: useful
   for teachers, invisible to everyone else.
8. **Decide what happens to your scanned solutions:** delete them, or bring them
   back as a small "My handwritten solution" link on the 18 questions that have one.

### Next up

- **Diagrams** (left for later). The two diagrams sketch questions asked for (a vector
  diagram, a triangle in the Argand plane) are drawn now, with named points and
  segments. Geometry figures and force diagrams in general could follow, adding arcs and
  arrows. What
  holds them back is checking: a graph can be tested against its equation, but a
  diagram can only be tested against the lengths and angles the solution states, which
  catches less. Worth it once the graphs have been used for a while. Curves given only
  implicitly (such as $y^2(y^2 - b^2) = x^2(x^2 - a^2)$) are left out of the graphs for
  the same kind of reason.
- **Hints before the solution.** A **Hint** button at the start of the solution's parts
  row, giving one short nudge per part, so a stuck student can carry on instead of
  opening the worked solution and ending the attempt. Aimed at the single clever step a
  question turns on. Needs a cheap Haiku run over the 608 questions and a check that
  every hint nudges rather than solves (no answers, no later parts' methods).
- **Save for later.** One **Save** toggle per question, kept in the browser, and one
  "Saved: …" line on the home page; optionally a private note on a saved question.
- **"Which idea?" spotting practice** and **sitting a whole paper as a mock** (choose
  6 of the questions, solutions locked until the end).

### Probably not worth it

- **Difficulty next to similar questions or on the paper page:** more numbers on
  screen for little gain, and on the paper page it would undermine the mock.
- **A pop-up or sound when the timer ends:** "Time is up" in the timer line is
  enough, and a sudden sound is the kind of surprise that frustrates people.
