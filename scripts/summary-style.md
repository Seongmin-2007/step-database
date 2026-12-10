# How to write a question summary

Every question has a one-line summary. It appears in the archive table's
"About" column, under similar questions, in the page title and description
search engines show, and in the words that search can find. It is read
*before* the question is attempted, so it must never help solve it. `summary_problems()` in `text_common.py` checks
the mechanical rules below; the rest needs judgement.

## What a summary is for

A student scanning a list of 600 questions should be able to tell, from the
summary alone, what the question is about and whether it is the kind of
question they want to practise. So a summary names the **mathematics**, not
the **answers**.

## The rules

1. **At most 90 characters**, one line. Aim for 50 to 80.
2. **A noun phrase, not a sentence.** Start with a capital letter. No full
   stop at the end. Never start with "This question", "The question",
   "Show", "Prove" or "Find".
3. **Lead with the main object or setting**, then what is asked or the twist:
   "Two particles on a smooth cylinder joined by a string; …", not
   "Equation of motion, contact and tension for particles on …".
4. **Never give the method away.** Name a technique, substitution, trick,
   theorem or key idea only if the question itself names it ("Using the
   substitution x = 1/u, …" allows "substitution x = 1/u"). Finding the
   method is the student's job. Describe the objects and the setting instead:
   "A cubic with a parameter; its turning points", not "… via the substitution
   x = u + q/u".
5. **Name the mathematics, not the results.** Leave out what the question
   asks you to prove or the value it asks you to find. The one exception is
   a well-known named result that the question is built around
   ("the decimal expansion of 1/89", "Hölder's inequality").
6. **At most two parts**, separated by "; ". If a question has four parts,
   summarise what ties them together, or the two most substantial.
7. **Use the words students search for** for the *setting*: the standard name
   of the topic or object (pgf, SHM, projectile, collision, centre of mass,
   Poisson distribution, roots of unity, functional equation, recurrence,
   sketching). Techniques the question leaves you to find (induction,
   integration by parts, AM–GM) go in the question's hidden `keywords`
   instead: search finds them, the screen never shows them.
8. **Keep maths short and in Unicode**: x², xⁿ, tₙ, √x, ≤, ≥, ≠, π, θ, Σ, ∫,
   eˣ. No TeX, no `$`, `^`, `_`, `sqrt`, `<=`, and no spelled-out Greek
   ("theta"). A formula longer than about 12 characters should become words
   ("a cubic with three real roots").
9. **No unexplained letters.** "find g and h" or "the sum of Aₙ" mean
   nothing out of context. Say what the thing is instead.
10. **No filler**: "various", "investigate", "explore", "several results",
   "and more".
11. **British spelling** (analyse, generalise, behaviour, centre), an en
    dash for ranges (1–6), × for multiplication.

## Examples

| Question | Before | After |
|---|---|---|
| 2011-S3-Q9 | Particles on a fixed cylinder joined by a string: θ equation of motion, contact-loss angle β, string tension | Two particles on a smooth cylinder joined by a string; when one loses contact |
| 2023-S2-Q5 | Iterations x(n+1) = (x_n+2)/(x_n+1) and y(n+1) = (y_n²+2)/(2y_n) converging to √2; bounds on x_10 and y_10 | Two iterations converging to √2; how fast the error shrinks |
| 2016-S3-Q8 | Functional equations: find f(x) from f(x)+(1−x)f(−x)=x²; K(K(x))=x; find g and h | Functional equations, including functions that are their own inverse |
| 2014-S1-Q12 | Casino game with a coin and a die; show E(X²) = k + 13(k−1)²/6; find k and the expected payout in w | Casino game with a coin and a die; expectation and variance of the winnings |
| 2022-S2-Q3 | Fibonacci inequality; sum Sₙ = Σ Fᵣ/10ʳ and its limit 10/89; find r/s with given decimal start | Fibonacci numbers; the series Σ Fᵣ/10ʳ and the decimal expansion of 1/89 |
| 2012-S1-Q6 | Flagpole on a circular path: cot α cot β = cot²φ; then a cotangent inequality and φ ≤ ½(α+β) | Angles of elevation of a flagpole from a circular path; a cotangent inequality |
| 2024-S3-Q11 | Binomial identities; expected value of the larger of heads and tails in 2n tosses; optimal n for a betting game | Coin tossing: the expected larger of heads and tails; choosing n in a betting game |
| 2021-S3-Q6 | Derivative of f_α(x) = arctan((x tan α + 1)/(tan α − x)) and sketches; g(x) = tanh⁻¹(sin x) − sinh⁻¹(tan x) | Inverse trigonometric and hyperbolic functions; differentiating and sketching |
| 2010-S2-Q8 | Curves e⁻ˣ and e⁻ˣsin x: sketch, areas Aₙ between successive contacts, and sum of Aₙ | Areas between e⁻ˣ and e⁻ˣ sin x, summed as a geometric series |
| 2008-S3-Q2 | Sums Sₖ(n) = Σ rᵏ via a telescoping identity; S₃ and S₄, and polynomial properties | Sums of powers Σ rᵏ from a binomial identity; their polynomial form |
