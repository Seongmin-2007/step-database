/**
 * Visitor counts with GoatCounter (goatcounter.com): no cookies and nothing
 * personal stored, so the site needs no cookie banner. Counts each page shown,
 * and a few actions worth knowing about (opening a solution, reporting a mistake).
 *
 * Off until GOATCOUNTER is set to the site's code: the "steppaper" in
 * https://steppaper.goatcounter.com, chosen when signing up. The counts are
 * then at that address.
 */

const GOATCOUNTER = "steppaper";

let ready = null;

function load() {
  if (!GOATCOUNTER) return null;
  ready ??= new Promise(resolve => {
    window.goatcounter = { no_onload: true };   // pages are counted by countPage, as the URL changes
    const script = document.createElement("script");
    script.async = true;
    script.src = "https://gc.zgo.at/count.js";
    script.dataset.goatcounter = `https://${GOATCOUNTER}.goatcounter.com/count`;
    script.onload = () => resolve(window.goatcounter);
    script.onerror = () => resolve(null);   // blocked by an ad blocker: fine
    document.head.append(script);
  });
  return ready;
}

/** Count the page now showing. Called by the router on every page change. */
export function countPage() {
  const path = location.pathname + location.search;
  load()?.then(gc => gc?.count?.({ path }));
}

/** Count an action, such as "solution-shown". */
export function countEvent(name) {
  load()?.then(gc => gc?.count?.({ path: name, title: name, event: true }));
}
