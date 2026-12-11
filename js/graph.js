/**
 * Graphs for the sketches a question asks for (data/graphs.json, checked by
 * scripts/graphs.py): drawn here as plain SVG, in the page's ink colour, so dark
 * mode and printing need nothing extra. Labels are HTML over the drawing, so KaTeX
 * typesets them like the rest of the solution.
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

/** "27*x^3 - 4" → a function of `variable`; throws on anything outside the whitelist. */
export function compile(text, variable) {
  const tokens = text.match(/\d*\.?\d+(?:e[+-]?\d+)?|[a-z]+|[-+*/^(),]|\S/gi) ?? [];
  let i = 0;
  const peek = () => tokens[i];
  const take = expected => {
    const t = tokens[i++];
    if (expected && t !== expected) throw new Error(`expected ${expected} in ${text}`);
    return t;
  };
  function sum() {
    let f = product();
    while (peek() === "+" || peek() === "-") {
      const op = take(), a = f, b = product();
      f = op === "+" ? v => a(v) + b(v) : v => a(v) - b(v);
    }
    return f;
  }
  function product() {
    let f = unary();
    while (peek() === "*" || peek() === "/") {
      const op = take(), a = f, b = unary();
      f = op === "*" ? v => a(v) * b(v) : v => a(v) / b(v);
    }
    return f;
  }
  function unary() {
    if (peek() === "-") { take(); const a = unary(); return v => -a(v); }
    if (peek() === "+") { take(); return unary(); }
    return power();
  }
  function power() {
    const base = atom();
    if (peek() !== "^") return base;
    take();
    const exponent = unary();   // right-associative: 2^3^2 = 2^9
    return v => Math.pow(base(v), exponent(v));
  }
  function atom() {
    const t = take();
    if (t === undefined) throw new Error(`unexpected end of ${text}`);
    if (t === "(") { const f = sum(); take(")"); return f; }
    if (/^[\d.]/.test(t)) { const n = Number(t); return () => n; }
    if (t === variable) return v => v;
    if (t in CONSTANTS) { const n = CONSTANTS[t]; return () => n; }
    if (t in FUNCTIONS) {
      const fn = FUNCTIONS[t];
      take("(");
      const arg = sum();
      take(")");
      return v => fn(arg(v));
    }
    if (t in PAIRS) {
      const fn = PAIRS[t];
      take("(");
      const a = sum();
      take(",");
      const b = sum();
      take(")");
      return v => fn(a(v), b(v));
    }
    throw new Error(`unknown "${t}" in ${text}`);
  }
  const f = sum();
  if (i < tokens.length) throw new Error(`unexpected "${tokens[i]}" in ${text}`);
  return f;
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
  ne: "translate(6px, calc(-100% - 2px))", nw: "translate(calc(-100% - 6px), calc(-100% - 2px))",
  se: "translate(6px, 4px)", sw: "translate(calc(-100% - 6px), 4px)",
};

/** Put each label in the first corner around its point where it overlaps no label
 *  already placed and stays inside the figure; points' own labels first. A label with
 *  no clear corner is left out: the point is still drawn, and still described for
 *  screen readers, but a pile of overlapping labels helps nobody. */
function untangle(frame) {
  const box = frame.getBoundingClientRect();
  if (!box.width) return;   // closed: nothing to measure yet
  const placed = [];
  const overlaps = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
  const fits = r => r.left >= box.left - 4 && r.right <= box.right + 4 && r.top >= box.top - 4 && r.bottom <= box.bottom + 4;
  for (const label of frame.querySelectorAll(".graph__label")) {
    label.style.visibility = "";
    const order = [label.dataset.prefer, ...Object.keys(CORNERS).filter(c => c !== label.dataset.prefer)];
    let clear = null;
    for (const corner of order) {
      label.style.transform = CORNERS[corner];
      const r = label.getBoundingClientRect();
      if (fits(r) && !placed.some(p => overlaps(p, r))) { clear = r; break; }
    }
    if (clear) placed.push(clear);
    else label.style.visibility = "hidden";   // keeps its size, so it is measured again on resize
  }
}

/** One graph: an SVG with its labels over it, and its caption. */
export function graphFigure(spec) {
  const [x0, x1] = spec.x, [y0, y1] = spec.y;
  // Keep the window's shape when it is reasonable, so circles look round.
  const H = Math.round(Math.min(1.1, Math.max(0.45, (y1 - y0) / (x1 - x0))) * W);
  const sx = x => PAD + (x - x0) / (x1 - x0) * (W - 2 * PAD);
  const sy = y => H - PAD - (y - y0) / (y1 - y0) * (H - 2 * PAD);
  const asymptotes = spec.asymptotes ?? [];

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
  for (const curve of spec.curves) {
    for (const run of runs(curve, spec, asymptotes)) {
      const d = run.map(([x, y], k) => `${k ? "L" : "M"}${sx(x).toFixed(1)},${sy(y).toFixed(1)}`).join("");
      plot.append(svgEl("path", { d, class: "graph__curve" }));
    }
  }
  for (const p of spec.points ?? []) {
    plot.append(svgEl("circle", { cx: sx(p.at[0]), cy: sy(p.at[1]), r: 3.2, class: "graph__point" }));
  }
  svg.append(plot);

  // Labels: HTML placed over the drawing, in percentages so they follow its size.
  // Screen readers get one description of the whole graph instead of loose labels.
  const frame = el("div", "graph__frame");
  frame.setAttribute("role", "img");
  frame.setAttribute("aria-label", describe(spec));
  frame.append(svg);
  const place = (x, y, content, cls) => {
    const label = el("span", `graph__label ${cls}`);
    label.setAttribute("aria-hidden", "true");
    label.append(...content);
    const left = sx(x) / W * 100, top = sy(y) / H * 100;
    label.style.left = `${left}%`;
    label.style.top = `${top}%`;
    // First guess: beside the point, on the side with room; untangle() moves it once
    // the maths is typeset and the labels can be measured.
    label.dataset.prefer = `${left > 70 ? "w" : "e"}${top < 18 ? "s" : "n"}`;
    label.style.transform = CORNERS[label.dataset.prefer];
    frame.append(label);
  };
  for (const p of spec.points ?? []) if (p.label) place(p.at[0], p.at[1], textWithFormatting(p.label), "");
  for (const curve of spec.curves) {
    if (!curve.label) continue;
    const run = runs(curve, spec, asymptotes).flat().filter(([x, y]) => x > x0 && x < x1 && y > y0 && y < y1);
    const at = run[Math.floor(run.length * 0.8)];
    if (at) place(at[0], at[1], textWithFormatting(curve.label), "graph__label--curve");
  }
  if (y0 <= 0 && 0 <= y1) place(x1, 0, ["x"], "graph__label--axis");
  if (x0 <= 0 && 0 <= x1) place(0, y1, ["y"], "graph__label--axis");

  // Labels change size when KaTeX typesets them and are 0 × 0 while their part is
  // closed, and the figure narrows with the column, so they are laid out again
  // whenever any of these changes size.
  let queued = false;
  const observer = new ResizeObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; untangle(frame); });
  });
  observer.observe(frame);   // a narrower column (a phone, two graphs side by side) crowds them
  for (const label of frame.querySelectorAll(".graph__label")) observer.observe(label);

  const figure = el("figure", "graph");
  figure.append(frame);
  if (spec.caption) {
    const caption = el("figcaption", "graph__caption");
    caption.append(...textWithFormatting(spec.caption));
    figure.append(caption);
  }
  return figure;
}

/** A part's graphs, side by side when there are several (the cases of a sketch). */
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
