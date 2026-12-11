/**
 * "Report a mistake" under a solution: a small box with an optional note, sent
 * to the site's owner by a form service (Formspree), so the visitor needs no
 * email app and never sees the address.
 *
 * Spam and floods are kept down in three layers:
 *   1. This browser: at most one report per question a day, 5 a day in all,
 *      and 30 seconds between reports. Notes are cut to 1,000 characters.
 *   2. A hidden "website" field that people never see but form-filling bots
 *      do; anything sent with it filled in is quietly dropped.
 *   3. The form service: it filters spam itself, and its free plan stops
 *      accepting reports after a fixed number a month, so however many arrive
 *      the inbox can only get that many.
 *
 * Until REPORT_FORM is set (the form's ID from formspree.io), the link opens
 * an email to the owner instead, as before.
 */

import { el, link, textButton } from "./dom.js";
import { countEvent } from "./analytics.js";

const REPORT_FORM = "";   // e.g. "xyzabcd" from https://formspree.io/f/xyzabcd
const REPORT_TO = "overpoweredassassin325@gmail.com";

const KEY = "step-reports";            // localStorage: [{ id, at }]
const DAY = 24 * 60 * 60 * 1000;
const PER_DAY = 5, GAP = 30 * 1000, MAX_NOTE = 1000;

function recent() {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return all.filter(r => Date.now() - r.at < DAY);
  } catch { return []; }
}

/** Why this browser can't send another report now, or null if it can. */
function blocked(id) {
  const sent = recent();
  if (sent.some(r => r.id === id)) return "You have already reported this question today. Thank you!";
  if (sent.length >= PER_DAY) return "You have sent several reports today. Thank you! Please try again tomorrow.";
  if (sent.length && Date.now() - Math.max(...sent.map(r => r.at)) < GAP)
    return "Please wait a few seconds before sending another report.";
  return null;
}

function remember(id) {
  try { localStorage.setItem(KEY, JSON.stringify([...recent(), { id, at: Date.now() }])); } catch { /* private mode */ }
}

/** The "Report a mistake" control for question `id`: a link-like button and the box it opens. */
export function reportControl(id) {
  if (!REPORT_FORM) {
    const mail = link(`mailto:${REPORT_TO}?subject=${encodeURIComponent(`Mistake in the solution to ${id}`)}` +
                      `&body=${encodeURIComponent(`Question: https://steppaper.co.uk/${id}\nPart: \nWhat is wrong: `)}`,
                      "Report a mistake");
    mail.addEventListener("click", () => countEvent("report-mistake"));
    return { opener: mail, box: el("div") };
  }

  const box = el("form", "report");
  box.hidden = true;
  const label = el("label", "report__label", "What’s wrong? (optional)");
  const note = el("textarea", "report__note");
  note.id = `report-${id}`;
  label.htmlFor = note.id;
  note.rows = 3;
  note.maxLength = MAX_NOTE;
  note.placeholder = "For example: in part (ii), the second line should be …";
  // The trap: hidden from people (and from screen readers), but bots fill it in.
  const trap = el("input", "report__trap");
  Object.assign(trap, { type: "text", name: "website", tabIndex: -1, autocomplete: "off" });
  trap.setAttribute("aria-hidden", "true");
  const status = el("p", "report__status");
  status.setAttribute("role", "status");
  const send = el("button", "report__send", "Send report");
  send.type = "submit";
  const cancel = textButton("Cancel", () => close());
  const actions = el("p", "report__actions");
  actions.append(send, " ", cancel);
  box.append(label, note, trap, actions, status);

  const opener = textButton("Report a mistake", () => {
    box.hidden = !box.hidden;
    status.textContent = box.hidden ? "" : (blocked(id) ?? "");
    send.disabled = Boolean(blocked(id));
    if (!box.hidden) note.focus();
  });
  opener.setAttribute("aria-expanded", "false");
  function close() {
    box.hidden = true;
    opener.setAttribute("aria-expanded", "false");
    opener.focus();
  }
  opener.addEventListener("click", () => opener.setAttribute("aria-expanded", String(!box.hidden)));

  box.addEventListener("submit", async e => {
    e.preventDefault();
    const why = blocked(id);
    if (why) { status.textContent = why; return; }
    if (trap.value) { box.replaceChildren(el("p", "report__status", "Thank you: sent.")); return; }
    send.disabled = true;
    status.textContent = "Sending…";
    try {
      const r = await fetch(`https://formspree.io/f/${REPORT_FORM}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          _subject: `Mistake in the solution to ${id}`,
          question: id,
          page: `https://steppaper.co.uk/${id}`,
          note: note.value.trim().slice(0, MAX_NOTE) || "(no note)",
        }),
      });
      if (!r.ok) throw new Error(`${r.status}`);
      remember(id);
      countEvent("report-mistake");
      box.replaceChildren(el("p", "report__status", "Thank you: sent. It will be checked and corrected."));
      opener.remove();
    } catch (err) {
      console.error("Report not sent:", err);
      status.textContent = "It could not be sent just now. Please try again later.";
      send.disabled = false;
    }
  });
  return { opener, box };
}
