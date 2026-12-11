"""
The graphs that questions ask you to sketch, as data the site draws (js/graph.js):
data/graphs.json, keyed by question and the solution's part labels ("all" for a
solution in one part), each a list of graphs (several for "sketch for each case").

Drafted by Claude Haiku from the question and its worked solution. This script keeps
a graph only if:

- every expression uses only the variable, numbers, + - * / ^, pi, e and the functions
  js/graph.js knows, and parses;
- each curve can be seen: enough of it lies in the window, and the window is not so
  wide that the curves' shape is squashed into a corner;
- every marked point is in the window and lies on one of the curves;
- every vertical asymptote is one (the curve runs off near it), and every horizontal
  or oblique one is approached far out;
- each point's label has its maths in that part of the solution or an earlier one;
  a label that does not is dropped, and the point kept unlabelled.

    pip install sympy
    python3 scripts/graphs.py drafts.json ...    # check drafts, write data/graphs.json
"""

import json
import math
import os
import re
import sys

import sympy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from answers import PART, found, maths_in, part_texts, squash  # noqa: E402,F401

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "graphs.json")
FUNCTIONS = {"sqrt": sympy.sqrt, "abs": sympy.Abs, "exp": sympy.exp, "ln": sympy.log,
             "sin": sympy.sin, "cos": sympy.cos, "tan": sympy.tan, "asin": sympy.asin,
             "acos": sympy.acos, "atan": sympy.atan, "sinh": sympy.sinh, "cosh": sympy.cosh,
             "tanh": sympy.tanh, "min": sympy.Min, "max": sympy.Max}
TOKEN = re.compile(r"\d*\.?\d+(?:e[+-]?\d+)?|[a-z]+|[-+*/^(),]|\S", re.I)
ABOUT = ("For each part of a question that asks for a sketch, the graphs to draw (js/graph.js): "
         "window, curves (y = f(x), parametric or polar, as expressions with a small whitelist), "
         "key points with the solution's own labels, asymptotes, shaded regions and, where the "
         "question has constants, a caption giving the values chosen. Drafted by Claude Haiku "
         "and kept only if every point lies on its curve and every asymptote is real "
         "(scripts/graphs.py).")


def canonical(text):
    """Function names in lower case ("Min" → "min"), as js/graph.js expects them."""
    return re.sub(r"[A-Za-z]+", lambda m: m[0].lower() if m[0].lower() in FUNCTIONS else m[0], text)


def compile_expr(text, variable):
    """The expression as a float function of `variable`; raises on anything not allowed."""
    for token in TOKEN.findall(text):
        if token.isalpha() and token not in FUNCTIONS and token not in (variable, "pi", "e"):
            raise ValueError(f'"{token}" is not allowed in {text}')
        if not re.fullmatch(r"[\d.]+(?:e[+-]?\d+)?|[a-z]+|[-+*/^(),]", token, re.I):
            raise ValueError(f'"{token}" is not allowed in {text}')
    v = sympy.Symbol(variable)
    names = {**FUNCTIONS, variable: v, "pi": sympy.pi, "e": sympy.E}
    expr = sympy.sympify(text.replace("^", "**"), locals=names)
    if expr.free_symbols - {v}:
        raise ValueError(f"unknown names in {text}")
    f = sympy.lambdify(v, expr, modules="math")

    def safe(x):
        try:
            y = complex(f(x))
            return y.real if abs(y.imag) < 1e-9 else math.nan
        except (ValueError, ZeroDivisionError, OverflowError, TypeError):
            return math.nan
    return safe


def compile_implicit(text):
    """F(x, y) for a curve F(x, y) = 0, as a float function; raises on anything not allowed."""
    for token in TOKEN.findall(text):
        if token.isalpha() and token not in FUNCTIONS and token not in ("x", "y", "pi", "e"):
            raise ValueError(f'"{token}" is not allowed in {text}')
    x, y = sympy.symbols("x y")
    expr = sympy.sympify(text.replace("^", "**"), locals={**FUNCTIONS, "x": x, "y": y, "pi": sympy.pi, "e": sympy.E})
    if expr.free_symbols - {x, y}:
        raise ValueError(f"unknown names in {text}")
    f = sympy.lambdify((x, y), expr, modules="math")

    def safe(a, b):
        try:
            v = complex(f(a, b))
            return v.real if abs(v.imag) < 1e-9 else math.nan
        except (ValueError, ZeroDivisionError, OverflowError, TypeError):
            return math.nan
    return safe


def fits_equation(curve, implicit, window):
    """Whether the drawn curve lies on F(x, y) = 0: each sample's distance from it,
    |F| / |grad F|, is under 0.5% of the window's diagonal."""
    F = compile_implicit(implicit)
    (x0, x1), (y0, y1) = window
    diag = math.hypot(x1 - x0, y1 - y0)
    pts = [p for p in samples({**curve, "_window": (x0, x1)}, 400) if all(map(math.isfinite, p))
           and x0 <= p[0] <= x1 and y0 <= p[1] <= y1]
    if not pts:
        return False
    h, bad = 1e-6 * diag, 0
    for a, b in pts:
        v = F(a, b)
        gx = (F(a + h, b) - F(a - h, b)) / (2 * h)
        gy = (F(a, b + h) - F(a, b - h)) / (2 * h)
        g = math.hypot(gx, gy)
        if not math.isfinite(v) or (abs(v) > 1e-9 and (not g or abs(v) / g > 0.005 * diag)):
            bad += 1
    return bad <= 0.02 * len(pts)


def samples(curve, n=4000):
    """Points (x, y) along a curve, NaN where it is undefined."""
    if "r" in curve:
        r = compile_expr(curve["r"], "theta")
        a, b = curve["theta"]
        out = []
        for k in range(n + 1):
            th = a + (b - a) * k / n
            rv = r(th)
            out.append((rv * math.cos(th), rv * math.sin(th)) if rv >= 0 else (math.nan, math.nan))
        return out
    if "t" in curve:
        fx, fy = compile_expr(curve["x"], "t"), compile_expr(curve["y"], "t")
        a, b = curve["t"]
        return [(fx(a + (b - a) * k / n), fy(a + (b - a) * k / n)) for k in range(n + 1)]
    f = compile_expr(curve["y"], "x")
    a, b = curve.get("domain", curve["_window"])
    return [(a + (b - a) * k / n, f(a + (b - a) * k / n)) for k in range(n + 1)]


def text_numbers(text):
    """Every number the text writes: decimals, and fractions such as \\frac{5}{36}."""
    numbers = [float(n) for n in re.findall(r"(?<![\\\w])\d+(?:\.\d+)?", text)]
    # and fractions as the text writes them: \frac{5}{36}, \tfrac13, 5/36
    for a, b, c, d, e, f in re.findall(r"\\[dt]?frac\{(\d+)\}\{(\d+)\}|\\[dt]?frac(\d)(\d)|(?<![\w.])(\d+)/(\d+)(?![\d.])", text):
        num, den = (a, b) if a else (c, d) if c else (e, f)
        if int(den):
            numbers.append(int(num) / int(den))
    return numbers


def problems(graph, part_text):
    """(reasons to drop the graph, notes about labels dropped)."""
    found_problems, notes = [], []
    try:
        (x0, x1), (y0, y1) = graph["x"], graph["y"]
        assert x0 < x1 and y0 < y1
    except (KeyError, ValueError, AssertionError, TypeError):
        return ["bad window"], notes
    w, h = x1 - x0, y1 - y0
    inside = lambda x, y: x0 - 1e-9 <= x <= x1 + 1e-9 and y0 - 1e-9 <= y <= y1 + 1e-9  # noqa: E731
    traces = []
    for curve in graph.get("curves") or []:
        try:
            pts = samples({**curve, "_window": (x0, x1)})
        except Exception as err:  # noqa: BLE001  anything wrong in an expression drops the graph
            return [f"bad curve: {err}"], notes
        seen = sum(1 for x, y in pts if math.isfinite(y) and inside(x, y))
        if seen < len(pts) * 0.05:
            found_problems.append(f"curve hardly in the window: {curve}")
        traces.append((curve, pts))
    # The window should frame what matters: the points and the parts of the curves that
    # are not flat against an axis should spread over a good share of it.
    # (a point on the x-axis itself, y = 0, counts: an intercept or a root locus there)
    xs = [p["at"][0] for p in graph.get("points") or []
          if abs(p["at"][1]) > 0.03 * h or abs(p["at"][1]) < 1e-9 or abs(p["at"][0]) < 0.03 * w]
    for _, pts in traces:
        xs += [x for x, y in pts if math.isfinite(y) and inside(x, y) and abs(y) > 0.03 * h]
    if xs and (max(xs) - min(xs)) < 0.4 * w:
        found_problems.append("window too wide: the interesting part fills under 40% of it")
    axes = graph.get("axes")
    if axes is not None and not (isinstance(axes, list) and len(axes) == 2 and
                                 all(isinstance(a, str) and len(a) <= 40 for a in axes)):
        found_problems.append(f"bad axes: {axes}")
    if not traces:
        # A plot of points alone (a distribution, points in the Argand plane): with no
        # curve to test them against, every coordinate must be a number the solution writes.
        if not graph.get("points"):
            return ["no curves and no points"], notes
        numbers = text_numbers(part_text)
        for p in graph["points"]:
            for v in p["at"]:
                if not any(abs(abs(v) - n) <= 1e-4 for n in numbers + [0.0]):
                    found_problems.append(f"point value not in the solution: {v}")

    for p in graph.get("points") or []:
        x, y = p["at"]
        if not inside(x, y):
            found_problems.append(f"point outside the window: {p['at']}")
            continue
        on = not traces   # a plot of points alone: checked against the solution's numbers above
        for curve, pts in traces:
            if "y" in curve and "t" not in curve:
                fy = compile_expr(curve["y"], "x")(x)
                on = on or (math.isfinite(fy) and abs(fy - y) <= 0.01 * h)
            else:
                on = on or min((math.hypot((px - x) / w, (py - y) / h) for px, py in pts
                                if math.isfinite(px) and math.isfinite(py)), default=9) <= 0.01
        written = p.get("label") and all(found(m, [squash(s) for s in maths_in(part_text)]) for m in maths_in(p["label"]))
        if not on and not (written and all(any(abs(abs(v) - n) <= 1e-4 for n in text_numbers(part_text) + [0.0]) for v in p["at"])):
            # off every curve: allowed only for a point the text writes out, such as a
            # circle's centre or a centre of mass, with both values among its numbers
            found_problems.append(f"point not on a curve: {p['at']}")
        if p.get("label") and not all(found(m, [squash(s) for s in maths_in(part_text)]) for m in maths_in(p["label"])):
            notes.append(f"label not in the solution, dropped: {p['label']}")
            del p["label"]

    functions = [compile_expr(c["y"], "x") for c, _ in traces if "y" in c and "t" not in c]
    # A curve that heads for a vertical asymptote must reach it: a domain that ends
    # short of it, with the curve still inside the window, leaves it hanging in mid-air.
    walls = [s["x"] for s in graph.get("asymptotes") or [] if isinstance(s.get("x"), (int, float))]
    for curve, _ in traces:
        if "y" not in curve or "t" in curve or not curve.get("domain"):
            continue
        f = compile_expr(curve["y"], "x")
        others = [o for o, _ in traces if o is not curve and o.get("domain") and "t" not in o]
        for side, e in enumerate(curve["domain"]):
            # another piece starting where this one ends (or ending where it starts) takes
            # over there: a function defined piece by piece
            if any(abs(o["domain"][1 - side] - e) < 0.002 * w for o in others):
                continue
            for c in walls:
                gap = abs(c - e)
                if 0.002 * w < gap < 0.15 * w and x0 < e < x1 and math.isfinite(f(e)) and y0 < f(e) < y1:
                    found_problems.append(f"curve stops short of its asymptote x = {c}: {curve['y']} ends at x = {e}")
    for curve, _ in traces:
        # The equation as the question or solution writes it ("$x(x^2+y^2)=-1$"), shown in
        # the key in place of the computed y = …: it must be in the text, and the drawn
        # curve must satisfy its plain form, "implicit" (F, with F(x, y) = 0 on the curve).
        if "equation" not in curve:
            continue
        written = all(found(m, [squash(t) for t in maths_in(part_text)]) for m in maths_in(curve["equation"]))
        try:
            fits = bool(curve.get("implicit")) and fits_equation(curve, curve["implicit"], (graph["x"], graph["y"]))
        except (ValueError, TypeError, sympy.SympifyError) as err:
            fits = False
            notes.append(f"implicit form not allowed: {err}")
        if not (written and fits):
            notes.append(f"equation {'not in the text' if not written else 'does not fit the curve'}, dropped: {curve['equation']}")
            curve.pop("equation", None)
            curve.pop("implicit", None)
    for curve, _ in traces:
        # a curve's name, like a point's, must be the solution's own
        if curve.get("label") and not all(found(m, [squash(t) for t in maths_in(part_text)]) for m in maths_in(curve["label"])):
            notes.append(f"curve label not in the solution, dropped: {curve['label']}")
            del curve["label"]
    paths = [(compile_expr(c["x"], "t"), compile_expr(c["y"], "t")) for c, _ in traces if "t" in c]
    sampled = [[(x, y) for x, y in pts if math.isfinite(x) and math.isfinite(y)]
               for c, pts in traces if "t" in c or "r" in c]

    def closes_in(gap, size, reach):
        """A parametric or polar curve heads for the line within its drawn range: its
        three farthest-out points (by `size`) leave the window, and the farther out
        they are, the nearer the line (`gap`), ending within 15% of the window."""
        for pts in sampled:
            far = sorted(pts, key=size)[-3:]
            if len(far) == 3 and size(far[-1]) > reach and gap(far[-1]) < 0.15 * reach * 2 \
                    and gap(far[2]) <= gap(far[1]) <= gap(far[0]) + 1e-9:
                return True
        return False
    for s in graph.get("asymptotes") or []:
        if isinstance(s.get("x"), (int, float)):
            # The curve runs off towards infinity as x nears the line: it keeps growing as
            # the gap shrinks, by more than the window's height. This holds for slow
            # blow-ups like ln|x - 2| as well as 1/(x - 2); a smooth curve barely moves.
            c = s["x"]
            def blows_up(f, side):
                v = [abs(f(c + side * d)) for d in (1e-3, 1e-6, 1e-9, 1e-12)]
                if not math.isfinite(v[-1]):
                    return True
                return all(math.isfinite(a) for a in v) and v == sorted(v) and v[-1] - v[0] > 0.5 * h
            if not any(blows_up(f, side) for f in functions for side in (1, -1)) and \
                    not closes_in(lambda p: abs(p[0] - c), lambda p: abs(p[1]), max(map(abs, graph["y"]))):
                found_problems.append(f"not an asymptote: x = {c}")
        elif "y" in s:
            target = (lambda X: s["y"]) if isinstance(s["y"], (int, float)) else compile_expr(s["y"], "x")
            # Far out, the curve is within 2% of the window's height of the line. Overflow
            # (e^x at x = 1000) only leaves fewer far points to test, as long as two remain.
            def approaches(pairs):
                good = [(X, Y) for X, Y in pairs if math.isfinite(X) and math.isfinite(Y)][-2:]
                return len(good) == 2 and all(abs(Y - target(X)) < 0.02 * h for X, Y in good)
            far = (30, 100, 300, 1e3, 1e4)
            ok = any(approaches([(sign * X, f(sign * X)) for X in far])
                     for f in functions for sign in (1, -1))
            ok = ok or any(approaches([(fx(sign * T), fy(sign * T)) for T in far])
                           for fx, fy in paths for sign in (1, -1))
            ok = ok or closes_in(lambda p: abs(p[1] - target(p[0])), lambda p: abs(p[0]),
                                 max(map(abs, graph["x"])))
            if not ok:
                found_problems.append(f"not an asymptote: y = {s['y']}")
    for region in graph.get("fill") or []:
        try:
            compile_expr(region["between"][0], "x"), compile_expr(region["between"][1], "x")
        except Exception as err:  # noqa: BLE001
            found_problems.append(f"bad fill: {err}")
    return found_problems, notes


# Graphs that pass every check but should not be shown, with why: the checks can't
# see these.
LEFT_OUT = {
    ("2019-S2-Q6", "ii"): "the question says not to find this solution; the curve was "
                          "worked out by the drafter, not taken from the worked solution",
}


def tidy(graph):
    """Function names in lower case, and a single shaded region as a list of one."""
    for curve in graph.get("curves") or []:
        for key in ("x", "y", "r"):
            if isinstance(curve.get(key), str):
                curve[key] = canonical(curve[key])
    for line in graph.get("asymptotes") or []:
        if isinstance(line.get("y"), str):
            line["y"] = canonical(line["y"])
    if isinstance(graph.get("fill"), dict):
        graph["fill"] = [graph["fill"]]
    for region in graph.get("fill") or []:
        if isinstance(region, dict) and isinstance(region.get("between"), list):
            region["between"] = [canonical(e) if isinstance(e, str) else e for e in region["between"]]
    return graph


def lead_text(solution):
    """The paragraphs before the first part's "(i)", as js/views/solution.js shows them."""
    lead = []
    for para in (p.strip() for p in re.split(r"\n\s*\n", solution) if p.strip()):
        if PART.match(para):
            break
        lead.append(para)
    return "\n\n".join(lead)


def main(paths, write=True):
    with open(os.path.join(ROOT, "data", "solutions_generated.json"), encoding="utf-8") as f:
        solutions = {k: v["solution"] for k, v in json.load(f).items() if not k.startswith("_")}
    drafts = {}
    for path in paths:
        with open(path, encoding="utf-8") as f:
            # Later files replace earlier ones part by part, so a retry of one part
            # leaves the question's other parts as they were.
            for k, v in json.load(f).items():
                if not k.startswith("_"):
                    drafts.setdefault(k, {}).update(v or {})
    with open(os.path.join(ROOT, "data", "question_text.json"), encoding="utf-8") as f:
        questions = {k: v["text"] for k, v in json.load(f).items() if not k.startswith("_")}
    kept, report = {}, []
    for qid, parts in sorted(drafts.items()):
        # "lead": the solution's opening, before its first part (a sketch the whole
        # question rests on, as in 2019-S2-Q2)
        texts = {"lead": lead_text(solutions[qid]), **part_texts(solutions[qid])}
        order = list(texts)
        for label, graphs in (parts or {}).items():
            if label not in texts:
                report.append(f"dropped {qid} ({label}): no such part")
                continue
            # Labels may come from this part or an earlier one ("use your graph from (i)"),
            # never a later one, which would give its results away.
            # (and the question, which names its curves: "the curve x(x^2+y^2) = -1")
            so_far = "\n\n".join([questions.get(qid, "")] + [texts[k] for k in order[:order.index(label) + 1]])
            if (qid, label) in LEFT_OUT:
                report.append(f"left out {qid} ({label}): {LEFT_OUT[qid, label]}")
                continue
            for i, graph in enumerate(graphs):
                why, notes = problems(tidy(graph), so_far)
                report += [f"note {qid} ({label}) #{i + 1}: {n}" for n in notes]
                if why:
                    report.append(f"dropped {qid} ({label}) #{i + 1}: {'; '.join(why)}")
                else:
                    kept.setdefault(qid, {}).setdefault(label, []).append(graph)
    if write:
        with open(OUT, "w", encoding="utf-8") as f:
            json.dump({"_about": ABOUT, **kept}, f, ensure_ascii=False, indent=1)
    total = sum(len(g) for parts in kept.values() for g in parts.values())
    print(f"kept {total} graphs for {len(kept)} questions")
    print("\n".join(report))


IDEAS_OUT = os.path.join(ROOT, "data", "idea_graphs.json")
IDEAS_ABOUT = ("Graphs for the worked examples on the /ideas pages, keyed by idea slug, then "
               "by example: example, section-1, section-2, ... (the example in that section), "
               "step_example. Each is checked by scripts/graphs.py --ideas against the text of "
               "its own example, as question graphs are against their solution; a STEP "
               "example reuses its question's graph from graphs.json when it is the same part.")


def example_text(example, intro=""):
    return "\n\n".join(t for t in (intro, example.get("question", ""), example.get("working", "")) if t)


def main_ideas(paths, write=True):
    """Check graphs drafted for the ideas' examples; write data/idea_graphs.json."""
    with open(os.path.join(ROOT, "data", "ideas.json"), encoding="utf-8") as f:
        ideas = {i["slug"]: i for i in json.load(f)["ideas"]}
    with open(OUT, encoding="utf-8") as f:
        question_graphs = json.load(f)
    drafts = {}
    for path in paths:
        with open(path, encoding="utf-8") as f:
            for k, v in json.load(f).items():
                if not k.startswith("_"):
                    drafts.setdefault(k, {}).update(v or {})
    kept, report = {}, []
    for slug, idea in ideas.items():
        texts = {}
        if idea.get("example"):
            texts["example"] = example_text(idea["example"])
        for n, section in enumerate(idea.get("sections") or [], 1):
            if section.get("example"):
                texts[f"section-{n}"] = example_text(section["example"], section.get("text", ""))
        for key, graphs in drafts.get(slug, {}).items():
            if key not in texts:
                report.append(f"dropped {slug} ({key}): no such example")
                continue
            for i, graph in enumerate(graphs):
                why, notes = problems(tidy(graph), texts[key])
                report += [f"note {slug} ({key}) #{i + 1}: {n}" for n in notes]
                if why:
                    report.append(f"dropped {slug} ({key}) #{i + 1}: {'; '.join(why)}")
                else:
                    kept.setdefault(slug, {}).setdefault(key, []).append(graph)
        # The STEP example: its question's own graph, already checked, when the example
        # is that part (a different part's graph could give away what the example leaves out).
        ex = idea.get("step_example") or {}
        part = re.sub(r"[()]", "", ex.get("part") or "") or "all"
        if question_graphs.get(ex.get("id"), {}).get(part):
            kept.setdefault(slug, {})["step_example"] = question_graphs[ex["id"]][part]
    if write:
        with open(IDEAS_OUT, "w", encoding="utf-8") as f:
            json.dump({"_about": IDEAS_ABOUT, **kept}, f, ensure_ascii=False, indent=1)
    total = sum(len(g) for parts in kept.values() for g in parts.values())
    print(f"kept {total} graphs for {len(kept)} ideas")
    print("\n".join(report))


if __name__ == "__main__":
    # --check-only: report what would be kept, without writing the data file (for trying
    # out drafts, or planted mistakes, without replacing the real graphs)
    args = sys.argv[1:]
    write = "--check-only" not in args
    args = [a for a in args if a != "--check-only"]
    if args[:1] == ["--ideas"]:
        main_ideas(args[1:], write)
    else:
        main(args, write)
