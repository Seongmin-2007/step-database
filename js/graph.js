/**
 * Graphs for the sketches a question asks for (data/graphs.json, checked by
 * scripts/graphs.py): drawn here as plain SVG. One curve is drawn in the page's ink;
 * several are told apart by colour, from style.css, so dark mode needs nothing extra.
 * Points carry a letter, and a key beside the drawing gives the coordinates and each
 * curve's equation, typeset by KaTeX like the rest of the solution.
 *
 * A graph is data, not a picture:
 *   { x: [min, max], y: [min, max], caption?,
 *     curves: [{ y: "27*x^3 - 27*x^2 + 4", domain? } | { x, y, t: [a, b] } | { r, theta: [a, b] }],
 *     points: [{ at: [x, y], label? }], asymptotes: [{ x } | { y }], fill?: [{ between: [f, g], x: [a, b] }] }
 * Expressions use only numbers, the variable, + - * / ^, brackets, pi, e and the
 * functions below, so drawing them never runs code from the data.
 */

import { el } from "./dom.js";
import { textWithFormatting } from "./maths.js";

const FUNCTIONS = {
  sqrt: Math.sqrt, abs: Math.abs, exp: Math.exp, ln: Math.log,
  sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
};
/** Functions of two arguments, for the piecewise curves STEP likes: min(x^2, 2*x). */
const PAIRS = { min: Math.min, max: Math.max };
const CONSTANTS = { pi: Math.PI, e: Math.E };

/** "27*x^3 - 4" → a tree: { n } a number, { v } the variable, { c } a constant,
 *  { op, a, b }, { neg }, { fn, args }. Throws on anything outside the whitelist. */
function parse(text, variable) {
  const tokens = text.match(/\d*\.?\d+(?:e[+-]?\d+)?|[a-z]+|[-+*/^(),]|\S/gi) ?? [];
  let i = 0;
  const peek = () => tokens[i];
  const take = expected => {
    const t = tokens[i++];
    if (expected && t !== expected) throw new Error(`expected ${expected} in ${text}`);
    return t;
  };
  function sum() {
    let a = product();
    while (peek() === "+" || peek() === "-") a = { op: take(), a, b: product() };
    return a;
  }
  function product() {
    let a = unary();
    while (peek() === "*" || peek() === "/") a = { op: take(), a, b: unary() };
    return a;
  }
  function unary() {
    if (peek() === "-") { take(); return { neg: unary() }; }
    if (peek() === "+") { take(); return unary(); }
    return power();
  }
  function power() {
    const a = atom();
    if (peek() !== "^") return a;
    take();
    return { op: "^", a, b: unary() };   // right-associative: 2^3^2 = 2^9
  }
  function atom() {
    const t = take();
    if (t === undefined) throw new Error(`unexpected end of ${text}`);
    if (t === "(") { const a = sum(); take(")"); return { group: a }; }
    if (/^[\d.]/.test(t)) return { n: Number(t) };
    if (t === variable) return { v: t };
    if (t in CONSTANTS) return { c: t };
    if (t in FUNCTIONS || t in PAIRS) {
      take("(");
      const args = [sum()];
      if (t in PAIRS) { take(","); args.push(sum()); }
      take(")");
      return { fn: t, args };
    }
    throw new Error(`unknown "${t}" in ${text}`);
  }
  const tree = sum();
  if (i < tokens.length) throw new Error(`unexpected "${tokens[i]}" in ${text}`);
  return tree;
}

/** The tree as a function of its variable. */
function evaluate(node) {
  if ("n" in node) { const n = node.n; return () => n; }
  if ("v" in node) return v => v;
  if ("c" in node) { const n = CONSTANTS[node.c]; return () => n; }
  if ("group" in node) return evaluate(node.group);
  if ("neg" in node) { const a = evaluate(node.neg); return v => -a(v); }
  if ("fn" in node) {
    const [a, b] = node.args.map(evaluate);
    if (node.fn in PAIRS) { const fn = PAIRS[node.fn]; return v => fn(a(v), b(v)); }
    const fn = FUNCTIONS[node.fn];
    return v => fn(a(v));
  }
  const a = evaluate(node.a), b = evaluate(node.b);
  switch (node.op) {
    case "+": return v => a(v) + b(v);
    case "-": return v => a(v) - b(v);
    case "*": return v => a(v) * b(v);
    case "/": return v => a(v) / b(v);
    default: return v => Math.pow(a(v), b(v));
  }
}

/** "27*x^3 - 4" → a function of `variable`; throws on anything outside the whitelist. */
export function compile(text, variable) {
  return evaluate(parse(text, variable));
}

const TEX_NAMES = { asin: "\\arcsin", acos: "\\arccos", atan: "\\arctan", ln: "\\ln", sin: "\\sin",
  cos: "\\cos", tan: "\\tan", sinh: "\\sinh", cosh: "\\cosh", tanh: "\\tanh", min: "\\min", max: "\\max" };

/** A number as it would be printed: 0.75 → \frac{3}{4}, 0.785398 → \frac{\pi}{4},
 *  17.32051 → 10\sqrt{3}; otherwise to four figures. Data numbers are rounded to about
 *  six figures, so a match within 1e-5 is the number it stands for. */
function niceNumber(n) {
  const close = (a, b) => Math.abs(a - b) < 1e-5 * Math.max(1, Math.abs(b));
  if (close(n, Math.round(n))) return String(Math.round(n));
  const frac = (num, den, unit) => {
    const sign = num < 0 ? "-" : "";
    const size = Math.abs(num);
    const top = size === 1 && unit ? unit : `${size}${unit}`;
    return sign + (den === 1 ? top : `\\frac{${top}}{${den}}`);
  };
  for (const [unit, size] of [["", 1], ["\\pi", Math.PI], ["\\sqrt{2}", Math.SQRT2], ["\\sqrt{3}", Math.sqrt(3)]]) {
    for (let den = 1; den <= 12; den++) {
      const num = n / size * den;
      if (close(num, Math.round(num)) && Math.round(num) !== 0 && Math.abs(Math.round(num)) <= 60) {
        return frac(Math.round(num), den, unit);
      }
    }
  }
  return String(Number(n.toPrecision(4)));
}

/** The tree as TeX, for the key: "27*x^3 - 4" → "27x^{3} - 4", "sqrt(1-x)" → "\sqrt{1 - x}".
 *  `names` renames the variable: a curve given as x = t, y = f(t) is printed y = f(x). */
function tex(node, names = {}) {
  const t = n => tex(n, names);
  const inner = n => ("group" in n ? n.group : n);
  const sumLike = n => "op" in inner(n) && "+-".includes(inner(n).op);
  const wrap = n => (sumLike(n) || "neg" in inner(n) ? `\\left(${t(inner(n))}\\right)` : t(inner(n)));
  if ("n" in node) return niceNumber(node.n);
  if ("v" in node) { const v = names[node.v] ?? node.v; return v === "theta" ? "\\theta" : v; }
  if ("c" in node) return node.c === "pi" ? "\\pi" : "\\mathrm{e}";
  if ("group" in node) return `\\left(${t(node.group)}\\right)`;
  if ("neg" in node) return `-${wrap(node.neg)}`;
  if ("fn" in node) {
    const args = node.args.map(a => t(inner(a)));
    if (node.fn === "sqrt") return `\\sqrt{${args[0]}}`;
    if (node.fn === "abs") return `\\left|${args[0]}\\right|`;
    if (node.fn === "exp") return `\\mathrm{e}^{${args[0]}}`;
    const single = node.args.length === 1 && ["v", "c"].some(k => k in inner(node.args[0]));
    if (single && !(node.fn in PAIRS)) return `${TEX_NAMES[node.fn]} ${args[0]}`;   // \sin\theta, as in print
    return `${TEX_NAMES[node.fn]}\\left(${args.join(", ")}\\right)`;
  }
  const { op, a, b } = node;
  if (op === "+") return "neg" in inner(b) ? `${t(a)} - ${wrap(inner(b).neg)}` : `${t(a)} + ${t(b)}`;
  if (op === "-") return `${t(a)} - ${sumLike(b) ? wrap(b) : t(b)}`;
  if (op === "/") return `\\frac{${t(inner(a))}}{${t(inner(b))}}`;
  if (op === "^") {
    const base = inner(a);
    const plain = ("n" in base && Number.isInteger(base.n)) || "v" in base || "c" in base;
    return `${plain ? t(base) : `\\left(${t(base)}\\right)`}^{${t(inner(b))}}`;
  }
  // a product: "2x", "x\sin x"; a dot only where two numbers would run together
  const minusOne = n => ("neg" in inner(n) && inner(inner(n).neg).n === 1) || inner(n).n === -1;
  if (minusOne(a)) return `-${wrap(b)}`;   // (-1)*pi → -\pi
  if ("neg" in inner(a)) return `-${t({ op: "*", a: inner(a).neg, b })}`;   // (-3/5)*t → -\frac{3}{5}t
  const left = wrap(a), right = wrap(b);
  const numeric = s => /^(\d|\\frac)/.test(s);
  if (numeric(left) && numeric(right)) return `${left} \\cdot ${right}`;
  return `${left}${/^\\/.test(right) ? " " : ""}${right}`;
}

/** A curve's equation in TeX, as a solution would write it: "y = …" (also for a curve
 *  drawn as x = t, y = f(t)), "x = …" for x = g(t), y = t, else "x = …, y = …" or "r = …". */
function equation(curve) {
  if ("r" in curve) return `r = ${tex(parse(curve.r, "theta"))}`;
  if ("t" in curve) {
    if (curve.x.trim() === "t") return `y = ${tex(parse(curve.y, "t"), { t: "x" })}`;
    if (curve.y.trim() === "t") return `x = ${tex(parse(curve.x, "t"), { t: "y" })}`;
    return `x = ${tex(parse(curve.x, "t"))},\\; y = ${tex(parse(curve.y, "t"))}`;
  }
  return `y = ${tex(parse(curve.y, "x"))}`;
}

const W = 480, PAD = 24;   // drawing units; the SVG scales to the column. PAD leaves room
                           // for the numbers on an axis drawn along the edge

/** The points of a curve, as runs to draw: a run ends where the curve leaves the
 *  plane (a gap in its domain), jumps, or crosses a vertical asymptote. Next to every
 *  such break the curve is sampled again, closer and closer, so it runs right up to the
 *  asymptote or the edge of its domain instead of stopping a step short. */
function runs(curve, win, asymptotes) {
  const [x0, x1] = win.x, [y0, y1] = win.y, w = x1 - x0, h = y1 - y0;
  const midX = (x0 + x1) / 2, midY = (y0 + y1) / 2;
  let P, a, b, n, walls = [];
  if ("r" in curve) {
    const r = compile(curve.r, "theta");
    [a, b] = curve.theta;
    n = 1200;
    P = th => { const rv = r(th); return rv < 0 ? [NaN, NaN] : [rv * Math.cos(th), rv * Math.sin(th)]; };
  } else if ("t" in curve) {
    const fx = compile(curve.x, "t"), fy = compile(curve.y, "t");
    [a, b] = curve.t;
    n = 1200;
    P = t => [fx(t), fy(t)];
  } else {
    const f = compile(curve.y, "x");
    a = Math.max(x0, curve.domain?.[0] ?? -Infinity);
    b = Math.min(x1, curve.domain?.[1] ?? Infinity);
    n = 1000;
    P = x => [x, f(x)];
    walls = asymptotes.filter(s => typeof s.x === "number").map(s => s.x);
  }
  const bad = ([x, y]) => !Number.isFinite(x) || !Number.isFinite(y) ||
    Math.abs(y - midY) > 6 * h || Math.abs(x - midX) > 6 * w;
  const outside = ([x, y]) => Math.abs(y - midY) > 0.6 * h || Math.abs(x - midX) > 0.6 * w;
  const jump = (p, q) => Math.abs(q[1] - p[1]) > 1.5 * h || Math.abs(q[0] - p[0]) > 1.5 * w;
  const crosses = (s, t) => walls.some(c => (s - c) * (t - c) < 0 || (s !== c && t === c));
  // From s (on the curve) towards t, closer each step, while the curve stays whole.
  const march = (s, t, from) => {
    const out = [];
    let last = from;
    for (let j = 1; j <= 40; j++) {
      const u = s + (t - s) * (1 - 2 ** -j);
      const q = P(u);
      if (bad(q) || jump(last, q) || crosses(s, u)) break;
      out.push(q);
      last = q;
      if (outside(q)) break;   // off the edge: the clip cuts it there
    }
    return out;
  };

  const out = [];
  let run = [], prevS = null, prevP = null;
  for (let k = 0; k <= n; k++) {
    const sk = a + (b - a) * k / n, p = P(sk);
    const good = !bad(p);
    if (run.length && (!good || jump(prevP, p) || crosses(prevS, sk))) {
      run.push(...march(prevS, sk, prevP));   // up to the break
      if (run.length > 1) out.push(run);
      run = [];
    }
    if (good) {
      if (!run.length && prevS !== null) run = march(sk, prevS, p).reverse();   // back from the break
      run.push(p);
    }
    prevS = sk;
    prevP = p;
  }
  if (run.length > 1) out.push(run);
  return out;
}

/**
 * The ends of a function's pieces, as a textbook marks them: a filled dot where the
 * piece includes its end, an open one where it does not. The data says which by its
 * domain: an end given as the number itself is included, one nudged just short of it
 * (-3.0001 for -3) is not. Where two pieces meet at the same height nothing is marked,
 * unless both stop short of it: then it is a hole, as in x/(e^x - 1) at 0.
 */
function ends(spec) {
  const [x0, x1] = spec.x, [y0, y1] = spec.y, w = x1 - x0, h = y1 - y0;
  const round = e => {
    const r = Math.round(e * 1000) / 1000;
    const q = Math.round(e / (Math.PI / 12)) * (Math.PI / 12);
    return Math.abs(q - e) < Math.abs(r - e) ? q : r;
  };
  const found = [];   // { at, y, open, curve, side }
  spec.curves.forEach((curve, i) => {
    if (!curve.domain || "t" in curve || "r" in curve || isDot(curve, spec)) return;
    const f = compile(curve.y, "x");
    curve.domain.forEach((e, side) => {
      // data numbers have six or so figures (-3.141593 is -pi); a nudge is bigger than that
      const at = round(e), nudged = Math.abs(at - e) > 1e-5;
      if (nudged && Math.abs(at - e) > 0.002 * w) return;   // not a nudge: a plain end
      const y = f(e);
      if (!(at > x0 + 1e-9 && at < x1 - 1e-9) || !Number.isFinite(y) || y < y0 || y > y1) return;
      found.push({ at, y, open: nudged, curve: i, side });
    });
  });
  const marks = [];
  for (const end of found) {
    const partner = found.find(o => o !== end && o.curve !== end.curve && Math.abs(o.at - end.at) < 1e-6 && o.side !== end.side);
    if (partner && Math.abs(partner.y - end.y) < 0.01 * h) {
      // the pieces join: nothing, or one hole where both stop short
      if (end.open && partner.open && end.side === 1) marks.push({ x: end.at, y: end.y, open: true, curve: end.curve });
      continue;
    }
    if (partner || end.open) marks.push({ x: end.at, y: end.y, open: end.open, curve: end.curve });
  }
  return marks;
}

const svgEl = (name, attrs = {}) => {
  const node = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
};

/** The graph in words, for screen readers: "Graph of y = 27x^3 - 27x^2 + 4, marked
 *  points (0, 4) and (0.667, 0)." Built from the same data as the drawing. */
function describe(spec) {
  const expr = s => s.replace(/\*/g, "").replace(/\s+/g, " ");
  const num = n => String(Number(n.toPrecision(3)));
  const curves = spec.curves.map(c =>
    c.equation ? c.equation.replace(/\$/g, "").replace(/\\[a-z]+/gi, "").replace(/[{}]/g, "") : "r" in c ? `r = ${expr(c.r)}` : "t" in c ? `x = ${expr(c.x)}, y = ${expr(c.y)}` : `y = ${expr(c.y)}`);
  // each curve once, however many pieces it is drawn in
  const unique = [...new Set(curves)];
  let text = unique.length ? `Graph of ${unique.join(" and ")}` : "Plot";
  const points = (spec.points ?? []).map(p => `(${num(p.at[0])}, ${num(p.at[1])})${p.open ? " (left out)" : ""}`);
  if (points.length) text += `, marked points ${points.join(", ")}`;
  const lines = (spec.asymptotes ?? []).map(s => "x" in s ? `x = ${s.x}` : `y = ${typeof s.y === "string" ? expr(s.y) : s.y}`);
  if (lines.length) text += `, asymptotes ${lines.join(", ")}`;
  return `${text}.`;
}

/** Where a label can sit around its point: above or below, right or left. */
const CORNERS = {
  ne: "translate(5px, calc(-100% - 1px))", nw: "translate(calc(-100% - 5px), calc(-100% - 1px))",
  se: "translate(5px, 3px)", sw: "translate(calc(-100% - 5px), 3px)",
};

/** Put each letter in the first corner around its point where it overlaps no letter
 *  already placed and stays inside the figure. A letter is one character, so when
 *  no corner is clear it keeps its first choice: the key needs it to be there. */
function untangle(frame) {
  const box = frame.getBoundingClientRect();
  if (!box.width) return;   // closed: nothing to measure yet
  // The axes' names and numbers stay where they are; letters keep clear of them too.
  const placed = [...frame.querySelectorAll(".graph__tick, .graph__label--axis")].map(l => l.getBoundingClientRect());
  const overlaps = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
  const fits = r => r.left >= box.left - 2 && r.right <= box.right + 2 && r.top >= box.top - 2 && r.bottom <= box.bottom + 2;
  for (const label of frame.querySelectorAll(".graph__label--point")) {
    const order = [label.dataset.prefer, ...Object.keys(CORNERS).filter(c => c !== label.dataset.prefer)];
    let chosen = null;
    for (const corner of order) {
      label.style.transform = CORNERS[corner];
      const r = label.getBoundingClientRect();
      if (fits(r) && !placed.some(p => overlaps(p, r))) { chosen = r; break; }
    }
    if (!chosen) {
      label.style.transform = CORNERS[label.dataset.prefer];
      chosen = label.getBoundingClientRect();
    }
    placed.push(chosen);
  }
}

/**
 * Which curves are one thing to the reader, so they share a colour: the same label,
 * or with no label, the same expression (the branches either side of an asymptote)
 * or pieces that never overlap (a function defined piece by piece). Returns a group
 * number for each curve.
 */
function groups(curves) {
  const out = [], made = [];   // made: [{ label, keys: Set, spans: [[a, b]] }]
  // y = f and y = -f are the two halves of one curve (y^2 = …): the same thing
  // and pieces with one written equation ("x(x^2+y^2) = -1") are one curve
  const keyOf = c => JSON.stringify(c.equation ? ["eq", c.equation]
    : "r" in c ? ["r", c.r] : "t" in c ? ["t", c.x, c.y] : ["y", unsigned(c.y)]);
  const spanOf = c => ("y" in c && !("t" in c) ? c.domain ?? [-Infinity, Infinity] : null);
  for (const curve of curves) {
    const key = keyOf(curve), span = spanOf(curve);
    let g = made.findIndex(m => (curve.label ? m.label === curve.label
      : !m.label && (m.keys.has(key) || (span && m.spans.length === m.keys.size &&
          m.spans.every(([a, b]) => b <= span[0] + 1e-6 || span[1] <= a + 1e-6)))));
    if (g < 0) { made.push({ label: curve.label, keys: new Set(), spans: [] }); g = made.length - 1; }
    made[g].keys.add(key);
    if (span) made[g].spans.push(span);
    out.push(g);
  }
  return out;
}

/** A "curve" that never moves: a parametric one whose x and y do not use t, or one
 *  defined on a sliver of the window. It is a point, so it is drawn and listed as one. */
function isDot(curve, spec) {
  if ("t" in curve) return !/\bt\b/.test(curve.x) && !/\bt\b/.test(curve.y);
  const d = curve.domain;
  return !("r" in curve) && Array.isArray(d) && d[1] - d[0] < 0.002 * (spec.x[1] - spec.x[0]);
}

/** A straight segment, drawn as x = a + (c - a)t, y = b + (d - b)t: a side of a figure,
 *  not a curve, so it is drawn in ink and kept out of the key. */
function isSegment(curve) {
  if (!("t" in curve)) return false;
  const fx = compile(curve.x, "t"), fy = compile(curve.y, "t");
  const [a, b] = curve.t;
  const lerp = (f, k) => Math.abs(f(a + (b - a) * k) - (f(a) + (f(b) - f(a)) * k)) < 1e-9 * (1 + Math.abs(f(a)) + Math.abs(f(b)));
  return [0.25, 0.5, 0.75].every(k => lerp(fx, k) && lerp(fy, k));
}

/** "-sqrt(1-x^2)" → "sqrt(1-x^2)": an expression without its leading minus sign. */
const unsigned = e => e.trim().replace(/^-\s*/, "").replace(/^\((.*)\)$/, "$1");

/** Whether two curves are the halves y = f and y = -f of one curve. */
const halves = (a, b) => "y" in a && "y" in b && !("t" in a) && !("t" in b) &&
  a.y.trim() !== b.y.trim() && unsigned(a.y) === unsigned(b.y);

/** A curve lying on the x-axis (y = 0): part of a locus on the real axis, say. */
const onAxis = c => "y" in c && !("t" in c) && c.y.trim() === "0";

const COLOURS = 4;   // --curve-1 … --curve-4 in style.css; more groups than that reuse them
const colour = g => `var(--curve-${(g % COLOURS) + 1})`;

/** Curves whose shape is geometry (circles, loops, paths): a parametric or polar curve,
 *  or a branch of a conic written as y = ±sqrt(... x^2 ...). These keep equal scales. */
const geometric = spec => spec.curves.some(c => "t" in c || "r" in c || /sqrt\([^)]*x\s*\^\s*2/.test(c.y ?? ""));

/**
 * The window to draw. The drafter's window is kept, with two changes: an axis that only
 * just misses it is brought in (within a third of the window), so the graph sits on its
 * axes; and a geometric graph is widened, never squashed, to a shape the page can show,
 * so a circle is drawn round. A plain y = f(x) may have different scales on its axes, as
 * graphs in print often do: the numbers on the axes say so.
 */
function frameFor(spec) {
  let [x0, x1] = spec.x, [y0, y1] = spec.y;
  const bring = (lo, hi) => (lo > 0 && lo < (hi - lo) / 3 ? [0, hi] : hi < 0 && -hi < (hi - lo) / 3 ? [lo, 0] : [lo, hi]);
  [x0, x1] = bring(x0, x1);
  [y0, y1] = bring(y0, y1);
  if (geometric(spec)) {
    const ratio = (y1 - y0) / (x1 - x0);
    if (ratio < 0.45) { const grow = (0.45 * (x1 - x0) - (y1 - y0)) / 2; y0 -= grow; y1 += grow; }
    if (ratio > 1.1) { const grow = ((y1 - y0) / 1.1 - (x1 - x0)) / 2; x0 -= grow; x1 += grow; }
  }
  return { x: [x0, x1], y: [y0, y1] };
}

/** Whether an axis is counted in multiples of pi: the solution's own coordinates on it
 *  are (every marked point off the origin there is a multiple of pi/12, and its label
 *  says pi), or the window ends on multiples of pi/4. */
function piScale(spec, axis) {
  const piMultiple = v => v !== 0 && Math.abs(v / (Math.PI / 12) - Math.round(v / (Math.PI / 12))) < 1e-3;
  const marked = (spec.points ?? []).filter(p => p.label && Math.abs(p.at[axis]) > 1e-9);
  if (marked.length && marked.every(p => piMultiple(p.at[axis])) && marked.some(p => p.label.includes("\\pi"))) return true;
  const ends = axis ? spec.y : spec.x;
  return ends.every(e => e !== 0 && Math.abs(e / (Math.PI / 4) - Math.round(e / (Math.PI / 4))) < 1e-3);
}

/** Numbered ticks for an axis from lo to hi, drawn `length` units long: one every 70
 *  units or so (2 to 7), at 1, 2 or 5 times a power of ten, or at multiples of pi/12 …
 *  8pi when the axis is counted in pi. */
function ticks(lo, hi, pi, length) {
  const want = (hi - lo) / Math.min(7, Math.max(2, Math.round(length / 70)));
  let step;
  if (pi) {
    step = [1 / 12, 1 / 6, 1 / 4, 1 / 3, 1 / 2, 1, 2, 4, 8].map(k => k * Math.PI).find(s => s >= want * 0.8) ?? 8 * Math.PI;
  } else {
    const mag = 10 ** Math.floor(Math.log10(want));
    step = [1, 2, 5, 10].map(m => m * mag).find(s => s >= want * 0.8) ?? 10 * mag;
  }
  const out = [];
  for (let k = Math.ceil(lo / step - 1e-9); k * step <= hi + 1e-9; k++) {
    const at = k * step;
    // keep clear of the window's very edges, where the number would hang off
    if (at - lo < 0.04 * (hi - lo) || hi - at < 0.04 * (hi - lo)) continue;
    out.push({ at: Math.abs(at) < 1e-12 ? 0 : at, text: `$${pi ? niceNumber(at) : String(Number(at.toPrecision(6)))}$` });
  }
  return out;
}

/**
 * One graph: the drawing, and beside it a key. Curves are told apart by colour when
 * there are several, and the key gives each one's equation in that colour. Marked
 * points carry a letter on the drawing, A, B, C, …, and their coordinates are in the
 * key, so the drawing stays clear however many there are.
 */
export function graphFigure(spec) {
  spec = { ...spec, ...frameFor(spec) };
  const [x0, x1] = spec.x, [y0, y1] = spec.y;
  const H = Math.round(Math.min(1.1, Math.max(0.45, (y1 - y0) / (x1 - x0))) * W);
  const sx = x => PAD + (x - x0) / (x1 - x0) * (W - 2 * PAD);
  const sy = y => H - PAD - (y - y0) / (y1 - y0) * (H - 2 * PAD);
  const asymptotes = spec.asymptotes ?? [];
  const dot = spec.curves.map(c => isDot(c, spec));
  const segment = spec.curves.map((c, i) => !dot[i] && isSegment(c));
  // groups: -1 a point drawn as a curve, -2 a straight side; the rest are curves
  const group = groups(spec.curves).map((g, i) => (dot[i] ? -1 : segment[i] ? -2 : g));
  // in order of first appearance, but a curve lying on an axis never takes the ink,
  // which would hide it against the axis
  const curveGroups = [...new Set(group.filter(g => g >= 0))]
    .sort((a, b) => spec.curves.some((c, i) => group[i] === a && onAxis(c)) - spec.curves.some((c, i) => group[i] === b && onAxis(c)));
  const coloured = curveGroups.length > 1;
  const rank = new Map(curveGroups.map((g, k) => [g, k]));   // colours in order, none skipped
  const paint = g => (coloured && g >= 0 ? colour(rank.get(g)) : "var(--curve-1)");

  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, class: "graph__svg", "aria-hidden": "true" });
  const clip = `graph-clip-${Math.random().toString(36).slice(2, 8)}`;
  const defs = svgEl("defs");
  const rect = svgEl("clipPath", { id: clip });
  rect.append(svgEl("rect", { x: PAD, y: PAD, width: W - 2 * PAD, height: H - 2 * PAD }));
  defs.append(rect);
  svg.append(defs);
  const plot = svgEl("g", { "clip-path": `url(#${clip})` });

  for (const [k, region] of (spec.fill ?? []).entries()) {
    const f = compile(region.between[0], "x"), g = compile(region.between[1], "x");
    const [a, b] = region.x, top = [], bottom = [];
    for (let k = 0; k <= 300; k++) {
      const x = a + (b - a) * k / 300;
      top.push(`${sx(x)},${sy(f(x))}`);
      bottom.unshift(`${sx(x)},${sy(g(x))}`);
    }
    // several regions (two areas compared) each in their own colour
    plot.append(svgEl("polygon", { points: [...top, ...bottom].join(" "), class: "graph__fill", style: `fill: ${colour(k)}` }));
  }
  // The axes: through 0, or along the nearer edge when 0 is out of view (the numbers
  // on it then say where it is).
  const xAxisAt = y0 <= 0 && 0 <= y1 ? 0 : y0 > 0 ? y0 : y1;
  const yAxisAt = x0 <= 0 && 0 <= x1 ? 0 : x0 > 0 ? x0 : x1;
  svg.append(svgEl("line", { x1: PAD, x2: W - PAD, y1: sy(xAxisAt), y2: sy(xAxisAt), class: "graph__axis" }));
  svg.append(svgEl("line", { x1: sx(yAxisAt), x2: sx(yAxisAt), y1: PAD, y2: H - PAD, class: "graph__axis" }));
  const xTicks = ticks(x0, x1, piScale(spec, 0), W - 2 * PAD), yTicks = ticks(y0, y1, piScale(spec, 1), H - 2 * PAD);
  for (const t of xTicks) svg.append(svgEl("line", { x1: sx(t.at), x2: sx(t.at), y1: sy(xAxisAt) - 3, y2: sy(xAxisAt) + 3, class: "graph__axis" }));
  for (const t of yTicks) svg.append(svgEl("line", { x1: sx(yAxisAt) - 3, x2: sx(yAxisAt) + 3, y1: sy(t.at), y2: sy(t.at), class: "graph__axis" }));
  for (const s of asymptotes) {
    if (typeof s.x === "number") plot.append(svgEl("line", { x1: sx(s.x), x2: sx(s.x), y1: PAD, y2: H - PAD, class: "graph__asymptote" }));
    else if (typeof s.y === "number") plot.append(svgEl("line", { x1: PAD, x2: W - PAD, y1: sy(s.y), y2: sy(s.y), class: "graph__asymptote" }));
    else if (typeof s.y === "string") {
      const f = compile(s.y, "x");
      plot.append(svgEl("line", { x1: sx(x0), x2: sx(x1), y1: sy(f(x0)), y2: sy(f(x1)), class: "graph__asymptote" }));
    }
  }
  const traced = spec.curves.map((curve, i) => (dot[i] ? [] : runs(curve, spec, asymptotes)));
  traced.forEach((curveRuns, i) => {
    for (const run of curveRuns) {
      const d = run.map(([x, y], k) => `${k ? "L" : "M"}${sx(x).toFixed(1)},${sy(y).toFixed(1)}`).join("");
      plot.append(svgEl("path", { d, class: "graph__curve", style: `stroke: ${paint(group[i])}` }));
    }
  });
  // A point takes the colour of the curve it is on.
  const onCurve = ([px, py]) => {
    let best = null, gap = 6;   // within 6 drawing units
    traced.forEach((curveRuns, i) => {
      for (const run of curveRuns) for (const [x, y] of run) {
        const d = Math.hypot(sx(x) - sx(px), sy(y) - sy(py));
        if (d < gap) { gap = d; best = i; }
      }
    });
    return best === null ? "var(--curve-1)" : paint(group[best]);
  };
  // A "curve" that never moves is a point the drafter drew as a curve: drawn as one.
  const dotPoints = spec.curves.filter((c, i) => dot[i]).map(c => {
    if ("t" in c) return { at: [compile(c.x, "t")(0), compile(c.y, "t")(0)] };
    const m = (c.domain[0] + c.domain[1]) / 2;
    return { at: [m, compile(c.y, "x")(m)] };
  });
  const points = [...(spec.points ?? []), ...dotPoints.filter(d => !(spec.points ?? []).some(p =>
    Math.abs(p.at[0] - d.at[0]) < 1e-6 * W && Math.abs(p.at[1] - d.at[1]) < 1e-6 * W))]
    .map(p => ({ ...p, paint: onCurve(p.at) }));
  // Where a piece of a function ends: filled if it includes the end, open if not. A
  // marked point there is the filled dot already.
  for (const m of ends(spec)) {
    const marked = points.some(p => Math.hypot(sx(p.at[0]) - sx(m.x), sy(p.at[1]) - sy(m.y)) < 2);
    if (m.open) plot.append(svgEl("circle", { cx: sx(m.x), cy: sy(m.y), r: 3.6, class: "graph__end", style: `stroke: ${paint(group[m.curve])}` }));
    else if (!marked) plot.append(svgEl("circle", { cx: sx(m.x), cy: sy(m.y), r: 3.6, class: "graph__point", style: `fill: ${paint(group[m.curve])}` }));
  }
  for (const p of points) {
    // a plot of values (a distribution): each drawn as a line up from the axis
    if (spec.stems) plot.append(svgEl("line", { x1: sx(p.at[0]), x2: sx(p.at[0]), y1: sy(xAxisAt), y2: sy(p.at[1]), class: "graph__stem" }));
    // "open": a point marked because the curve leaves it out (a hole), drawn hollow
    plot.append(svgEl("circle", p.open
      ? { cx: sx(p.at[0]), cy: sy(p.at[1]), r: 3.6, class: "graph__end", style: `stroke: ${p.paint}` }
      : { cx: sx(p.at[0]), cy: sy(p.at[1]), r: 3.6, class: "graph__point", style: `fill: ${p.paint}` }));
  }
  svg.append(plot);

  // Letters and axis names: HTML over the drawing, in percentages so they follow its
  // size. Screen readers get one description of the whole graph instead.
  const frame = el("div", "graph__frame");
  frame.setAttribute("role", "img");
  frame.setAttribute("aria-label", describe(spec));
  frame.append(svg);
  const place = (x, y, content, cls, prefer) => {
    const label = el("span", `graph__label ${cls}`);
    label.setAttribute("aria-hidden", "true");
    label.append(...(typeof content === "string" ? [content] : content));
    const left = sx(x) / W * 100, top = sy(y) / H * 100;
    label.style.left = `${left}%`;
    label.style.top = `${top}%`;
    label.dataset.prefer = prefer ?? `${left > 80 ? "w" : "e"}${top < 12 ? "s" : "n"}`;
    label.style.transform = CORNERS[label.dataset.prefer];
    frame.append(label);
    return label;
  };
  const axisName = (x, y, name, side, cls = "graph__label--axis") => {
    const label = el("span", `graph__label ${cls}`);
    label.append(...textWithFormatting(name));
    label.setAttribute("aria-hidden", "true");
    label.style.left = `${sx(x) / W * 100}%`;
    label.style.top = `${sy(y) / H * 100}%`;
    label.style.transform = side;
    frame.append(label);
  };
  // the axes' names: x and y, or others the data gives ("$\\mathrm{Re}$", "$r$", "$p_r$")
  axisName(x1, xAxisAt, spec.axes?.[0] ?? "x", "translate(4px, -50%)");
  axisName(yAxisAt, y1, spec.axes?.[1] ?? "y", "translate(-50%, calc(-100% - 4px))");
  // The numbers along each axis: below the x-axis, left of the y-axis; none at the origin,
  // where the two axes cross.
  for (const t of xTicks) {
    if (t.at === 0 && yAxisAt === 0) continue;
    axisName(t.at, xAxisAt, t.text, "translate(-50%, 5px)", "graph__tick");
  }
  for (const t of yTicks) {
    if (t.at === 0 && xAxisAt === 0) continue;
    axisName(yAxisAt, t.at, t.text, "translate(calc(-100% - 6px), -50%)", "graph__tick");
  }
  // A point whose label is a name ("$U$", "$P_1$") is named on the drawing, as in a
  // diagram; one whose label is its coordinates gets a letter, and the key says where.
  const isName = label => /^\$?[A-Za-z](?:_\{?\w{1,3}\}?)?'?\$?$/.test(label.trim());
  const named = points.filter(p => p.label && !isName(p.label));
  for (const p of points.filter(p => p.label && isName(p.label))) {
    place(p.at[0], p.at[1], textWithFormatting(p.label), "graph__label--point").style.color = p.paint;
  }
  // A, B, C, …; points with the same label, such as (±2, −16), share a letter
  const letters = new Map();
  for (const p of named) {
    if (!letters.has(p.label)) letters.set(p.label, String.fromCharCode(65 + letters.size));
    p.letter = letters.get(p.label);
    place(p.at[0], p.at[1], p.letter, "graph__label--point").style.color = p.paint;
  }
  let queued = false;
  const observer = new ResizeObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; untangle(frame); });
  });
  observer.observe(frame);

  // The key: each curve (once per colour) with its equation, then the lettered points.
  const key = el("dl", "graph__key");
  key.setAttribute("aria-hidden", "true");   // the frame's description says all this
  if (coloured || spec.curves.some(c => c.label || c.equation)) {
    const seen = new Set();
    spec.curves.forEach((curve, i) => {
      if (group[i] < 0 || seen.has(group[i])) return;
      seen.add(group[i]);
      const dt = el("dt", "graph__key-curve");
      dt.style.borderColor = paint(group[i]);
      const dd = el("dd");
      const pieces = spec.curves.filter((_, j) => group[j] === group[i]);
      const both = pieces.length === 2 && halves(pieces[0], pieces[1]);   // y = ±f
      const name = curve.label?.replace(/^\$|\$$/g, "");   // "$C_1$" → "C_1"
      const plusMinus = () => equation(pieces.find(c => !c.y.trim().startsWith("-")) ?? curve).replace(/^y = /, "y = \\pm ");
      // one equation when every piece has it (a curve broken only by its asymptotes)
      const same = pieces.every(c => equation(c) === equation(curve));
      // the equation as the question or solution writes it, when the data gives it
      // (checked to fit the curve); otherwise the one the curve is drawn from
      const written = pieces.every(c => c.equation === curve.equation) && curve.equation?.replace(/^\$|\$$/g, "");
      const eq = written || (same ? equation(curve) : both ? plusMinus() : "");
      const shown = name ? `$${name}${eq ? `: ${eq}` : ""}$` : eq ? `$${eq}$` : "";
      if (!shown) return;   // a piecewise curve with no name: its colour says enough
      dd.append(...textWithFormatting(shown));
      key.append(dt, dd);
    });
  }
  for (const p of named.filter((p, k) => named.findIndex(q => q.letter === p.letter) === k)) {
    const dt = el("dt", "graph__key-point", p.letter);
    dt.style.color = p.paint;
    const dd = el("dd");
    dd.append(...textWithFormatting(p.label));
    key.append(dt, dd);
  }

  const figure = el("figure", "graph");
  figure.append(frame);
  if (key.childElementCount) figure.append(key);
  if (spec.caption) {
    const caption = el("figcaption", "graph__caption");
    caption.append(...textWithFormatting(spec.caption));
    figure.append(caption);
  }
  return figure;
}

/** A part's graphs, one under another (the cases of a sketch), each at a readable size. */
export function graphsFor(specs) {
  const row = el("div", "graphs");
  for (const spec of specs) {
    try {
      row.append(graphFigure(spec));
    } catch (err) {
      console.error("Could not draw a graph:", err);   // the checker should have caught it
    }
  }
  return row.childElementCount ? row : null;
}
