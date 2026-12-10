/** The mock timer: 3 hours, pinned to the foot of the screen, kept across pages, reloads and tabs. */

import { el, link, textButton } from "./dom.js";

const TIMER_KEY = "mockTimer";
const timerEl = el("div", "timer");
timerEl.hidden = true;
let timerTick = null;

function timerState() {
  try { return JSON.parse(localStorage.getItem(TIMER_KEY)); } catch { return null; }
}

function saveTimer(state) {
  if (state) localStorage.setItem(TIMER_KEY, JSON.stringify(state));
  else localStorage.removeItem(TIMER_KEY);
  renderTimer();
}

export function startTimer(paper) {
  saveTimer({ paper, end: Date.now() + 3 * 60 * 60 * 1000 });
}

function clock(ms) {
  const s = Math.ceil(ms / 1000);
  const two = n => String(n).padStart(2, "0");
  return `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
}

/** A line at the foot of the screen: "2021-S2 · 2:41:07 left · Pause · Stop". */
function renderTimer() {
  clearInterval(timerTick);
  const state = timerState();
  if (!state) { timerEl.hidden = true; return; }
  timerEl.hidden = false;
  const paused = state.paused != null;
  const left = () => Math.max(0, paused ? state.paused : state.end - Date.now());
  const time = el("span", "timer__time");
  const show = () => { time.textContent = left() ? `${clock(left())} left${paused ? " (paused)" : ""}` : "Time is up"; };
  show();
  const pause = paused
    ? textButton("Resume", () => saveTimer({ paper: state.paper, end: Date.now() + state.paused }))
    : textButton("Pause", () => saveTimer({ paper: state.paper, paused: left() }));
  timerEl.replaceChildren(link(`/${state.paper}`, state.paper), " · ", time, " · ",
                          ...(left() ? [pause, " · "] : []), textButton("Stop", () => saveTimer(null)));
  if (!paused && left()) {
    timerTick = setInterval(() => {
      show();
      if (!left()) renderTimer();  // drop the Pause button once time is up
    }, 1000);
  }
}

export function initTimer() {
  document.body.append(timerEl);
  renderTimer();
  addEventListener("storage", e => { if (e.key === TIMER_KEY) renderTimer(); });  // other tabs
}
