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

/** The tree as TeX, for the key: "27*x^3 - 4" → "27x^{3} - 4", "sqrt(1-x)" → "\sqrt{1 - x}". */
function tex(node) {
  const inner = n => ("group" in n ? n.group : n);
  const sumLike = n => "op" in inner(n) && "+-".includes(inner(n).op);
  const wrap = n => (sumLike(n) || "neg" in inner(n) ? `\\left(${tex(inner(n))}\\right)` : tex(inner(n)));
  if ("n" in node) return String(Number(node.n.toPrecision(4)));
  if ("v" in node) return node.v === "theta" ? "\\theta" : node.v;
  if ("c" in node) return node.c === "pi" ? "\\pi" : "\\mathrm{e}";
  if ("group" in node) return `\\left(${tex(node.group)}\\right)`;
  if ("neg" in node) return `-${wrap(node.neg)}`;
  if ("fn" in node) {
    const args = node.args.map(a => tex(inner(a)));
    if (node.fn === "sqrt") return `\\sqrt{${args[0]}}`;
    if (node.fn === "abs") return `\\left|${args[0]}\\right|`;
    if (node.fn === "exp") return `\\mathrm{e}^{${args[0]}}`;
    const single = node.args.length === 1 && ["v", "c"].some(k => k in inner(node.args[0]));
    if (single && !(node.fn in PAIRS)) return `${TEX_NAMES[node.fn]} ${args[0]}`;   // \sin\theta, as in print
    return `${TEX_NAMES[node.fn]}\\left(${args.join(", ")}\\right)`;
  }
  const { op, a, b } = node;
  if (op === "+") return `${tex(a)} + ${tex(b)}`;
  if (op === "-") return `${tex(a)} - ${sumLike(b) ? wrap(b) : tex(b)}`;
  if (op === "/") return `\\frac{${tex(inner(a))}}{${tex(inner(b))}}`;
  if (op === "^") {
    const base = inner(a);
    const plain = "n" in base || "v" in base || "c" in base;
    return `${plain ? tex(base) : `\\left(${tex(base)}\\right)`}^{${tex(inner(b))}}`;
  }
  // a product: "2x", "x\sin(x)"; a dot only where two numbers would run together
  const left = wrap(a), right = wrap(b);
  const minusOne = n => ("neg" in inner(n) && inner(inner(n).neg).n === 1) || inner(n).n === -1;
  if (minusOne(a)) return `-${right}`;   // (-1)*pi → -\pi
  return /^[\d.]/.test(right) ? `${left} \\cdot ${right}` : `${left}${/^\\/.test(right) ? " " : ""}${right}`;
}

/** A curve's equation in TeX: "y = …", "x = …, \; y = …" or "r = …". */
function equation(curve) {
  if ("r" in curve) return `r = ${tex(parse(curve.r, "theta"))}`;
  if ("t" in curve) return `x = ${tex(parse(curve.x, "t"))},\\; y = ${tex(parse(curve.y, "t"))}`;
  return `y = ${tex(parse(curve.y, "x"))}`;
}

const W = 480, PAD = 14;   // drawing units; the SVG scales to the column

/** The points of a curve, as runs to draw: a run ends where the curve leaves the
 *  plane (a gap in its domain) or jumps across an asymptote. */
function runs(curve, win, asymptotes) {
  const [x0, x1] = win.x, [y0, y1] = win.y, h = y1 - y0;
  const out = [];
  let run = [];
  const push = (x, y) => {
    if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(y - (y0 + y1) / 2) > 6 * h) {
      if (run.length > 1) out.push(run);
      run = [];
      return;
    }
    const last = run.at(-1);
    if (last && Math.abs(y - last[1]) > 1.5 * h) {   // a jump: an asymptote between the two
      if (run.length > 1) out.push(run);
      run = [];
    }
    run.push([x, y]);
  };
  if ("r" in curve) {
    const r = compile(curve.r, "theta");
    const [a, b] = curve.theta;
    for (let k = 0; k <= 1200; k++) {
      const th = a + (b - a) * k / 1200, rv = r(th);
      if (rv < 0) push(NaN, NaN); else push(rv * Math.cos(th), rv * Math.sin(th));
    }
  } else if ("t" in curve) {
    const fx = compile(curve.x, "t"), fy = compile(curve.y, "t");
    const [a, b] = curve.t;
    for (let k = 0; k <= 1200; k++) { const t = a + (b - a) * k / 1200; push(fx(t), fy(t)); }
  } else {
    const f = compile(curve.y, "x");
    const a = Math.max(x0, curve.domain?.[0] ?? -Infinity), b = Math.min(x1, curve.domain?.[1] ?? Infinity);
    const walls = asymptotes.filter(s => typeof s.x === "number").map(s => s.x);
    let prev = null;
    for (let k = 0; k <= 1000; k++) {
      const x = a + (b - a) * k / 1000;
      if (prev !== null && walls.some(w => (prev - w) * (x - w) <= 0)) push(NaN, NaN);   // never join across x = c
      push(x, f(x));
      prev = x;
    }
  }
  if (run.length > 1) out.push(run);
  return out;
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
    "r" in c ? `r = ${expr(c.r)}` : "t" in c ? `x = ${expr(c.x)}, y = ${expr(c.y)}` : `y = ${expr(c.y)}`);
  let text = `Graph of ${curves.join(" and ")}`;
  const points = (spec.points ?? []).map(p => `(${num(p.at[0])}, ${num(p.at[1])})`);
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
  const placed = [];
  const overlaps = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
  const fits = r => r.left >= box.left - 2 && r.right <= box.right + 2 && r.top >= box.top - 2 && r.bottom <= box.bottom + 2;
  for (const label of frame.querySelectorAll(".graph__label")) {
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
  const keyOf = c => JSON.stringify("r" in c ? ["r", c.r] : "t" in c ? ["t", c.x, c.y] : ["y", c.y]);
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

const COLOURS = 4;   // --curve-1 … --curve-4 in style.css; more groups than that reuse them
const colour = g => `var(--curve-${(g % COLOURS) + 1})`;

/**
 * One graph: the drawing, and beside it a key. Curves are told apart by colour when
 * there are several, and the key gives each one's equation in that colour. Marked
 * points carry a letter on the drawing, A, B, C, …, and their coordinates are in the
 * key, so the drawing stays clear however many there are.
 */
export function graphFigure(spec) {
  const [x0, x1] = spec.x, [y0, y1] = spec.y;
  // Keep the window's shape when it is reasonable, so circles look round.
  const H = Math.round(Math.min(1.1, Math.max(0.45, (y1 - y0) / (x1 - x0))) * W);
  const sx = x => PAD + (x - x0) / (x1 - x0) * (W - 2 * PAD);
  const sy = y => H - PAD - (y - y0) / (y1 - y0) * (H - 2 * PAD);
  const asymptotes = spec.asymptotes ?? [];
  const dot = spec.curves.map(c => isDot(c, spec));
  const group = groups(spec.curves).map((g, i) => (dot[i] ? -1 : g));
  const coloured = new Set(group.filter(g => g >= 0)).size > 1;
  const paint = g => (coloured ? colour(g) : "var(--curve-1)");

  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, class: "graph__svg", "aria-hidden": "true" });
  const clip = `graph-clip-${Math.random().toString(36).slice(2, 8)}`;
  const defs = svgEl("defs");
  const rect = svgEl("clipPath", { id: clip });
  rect.append(svgEl("rect", { x: PAD, y: PAD, width: W - 2 * PAD, height: H - 2 * PAD }));
  defs.append(rect);
  svg.append(defs);
  const plot = svgEl("g", { "clip-path": `url(#${clip})` });

  for (const region of spec.fill ?? []) {
    const f = compile(region.between[0], "x"), g = compile(region.between[1], "x");
    const [a, b] = region.x, top = [], bottom = [];
    for (let k = 0; k <= 300; k++) {
      const x = a + (b - a) * k / 300;
      top.push(`${sx(x)},${sy(f(x))}`);
      bottom.unshift(`${sx(x)},${sy(g(x))}`);
    }
    plot.append(svgEl("polygon", { points: [...top, ...bottom].join(" "), class: "graph__fill" }));
  }
  // The axes, where they fall inside the window.
  if (y0 <= 0 && 0 <= y1) plot.append(svgEl("line", { x1: PAD, x2: W - PAD, y1: sy(0), y2: sy(0), class: "graph__axis" }));
  if (x0 <= 0 && 0 <= x1) plot.append(svgEl("line", { x1: sx(0), x2: sx(0), y1: PAD, y2: H - PAD, class: "graph__axis" }));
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
  const points = (spec.points ?? []).map(p => ({ ...p, paint: onCurve(p.at) }));
  for (const p of points) {
    plot.append(svgEl("circle", { cx: sx(p.at[0]), cy: sy(p.at[1]), r: 3.6, class: "graph__point", style: `fill: ${p.paint}` }));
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
    label.append(content);
    const left = sx(x) / W * 100, top = sy(y) / H * 100;
    label.style.left = `${left}%`;
    label.style.top = `${top}%`;
    label.dataset.prefer = prefer ?? `${left > 80 ? "w" : "e"}${top < 12 ? "s" : "n"}`;
    label.style.transform = CORNERS[label.dataset.prefer];
    frame.append(label);
    return label;
  };
  if (y0 <= 0 && 0 <= y1) place(x1, 0, "x", "graph__label--axis", "nw");
  if (x0 <= 0 && 0 <= x1) place(0, y1, "y", "graph__label--axis", "se");
  const named = points.filter(p => p.label);
  named.forEach((p, k) => {
    p.letter = String.fromCharCode(65 + k);   // A, B, C, …
    place(p.at[0], p.at[1], p.letter, "graph__label--point").style.color = p.paint;
  });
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
  if (coloured || spec.curves.some(c => c.label)) {
    const seen = new Set();
    spec.curves.forEach((curve, i) => {
      if (group[i] < 0 || seen.has(group[i])) return;
      seen.add(group[i]);
      const dt = el("dt", "graph__key-curve");
      dt.style.borderColor = paint(group[i]);
      const dd = el("dd");
      const pieces = spec.curves.filter((_, j) => group[j] === group[i]);
      const name = curve.label?.replace(/^\$|\$$/g, "");   // "$C_1$" → "C_1"
      const shown = name ? `$${name}${pieces.length === 1 ? `: ${equation(curve)}` : ""}$`
        : pieces.length === 1 ? `$${equation(curve)}$` : "";
      if (!shown) return;   // a piecewise curve with no name: its colour says enough
      dd.append(...textWithFormatting(shown));
      key.append(dt, dd);
    });
  }
  for (const p of named) {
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
