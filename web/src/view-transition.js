// Same-document View Transitions (BOLO-90) for card -> concert page. Progressive enhancement: without support or with
// prefers-reduced-motion: reduce, update() runs as is. Names are set by JS and only on the
// clicked card, so two elements never share a view-transition-name (that would abort the transition).
import { CONCERT_SEGMENT, stripLangPrefix } from "./shared/paths.ts";

export const MAX_WAIT_MS = 1000;
// [name, selectors in order of preference]; the first selector that matches wins
const TARGETS = [["concert-date", [".date-block"]], ["concert-band", [".band a", ".band"]]];

const supported = () => typeof document.startViewTransition === "function" && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const isConcertPath = () => stripLangPrefix(location.pathname).path.startsWith(`/${CONCERT_SEGMENT}/`);

function setNames(root) {
  const set = [];
  for (const [name, selectors] of TARGETS) {
    const node = selectors.map((s) => root?.querySelector(s)).find(Boolean);
    if (node) { node.style.viewTransitionName = name; set.push(node); }
  }
  return set;
}

/**
 * `from`: clicked link (its `li` card gets the names). `onUpdated`: called after update, inside the transition.
 * An error in update() rejects only the returned promise; transition rejections (AbortError...) are absorbed.
 */
export async function withTransition(update, { from = null, onUpdated } = {}) {
  let running = null;
  // update runs once, whatever happens, and synchronously the first time (no transition = same behaviour as before)
  const run = () => (running ??= (() => { try { return Promise.resolve(update()); } catch (e) { return Promise.reject(e); } })());
  if (!supported()) return run();
  const card = from?.closest?.("li");
  const named = card ? setNames(card) : [];
  const cleanup = () => { for (const n of named) n.style.removeProperty("view-transition-name"); };
  const callback = async () => {
    let timer;
    // Wait cap: a slow render must not leave the screen frozen
    await Promise.race([run().catch(() => {}), new Promise((r) => { timer = setTimeout(r, MAX_WAIT_MS); })]);
    clearTimeout(timer);
    cleanup();
    if (named.length && isConcertPath()) named.push(...setNames(document.querySelector("main") ?? document.body));
    onUpdated?.();
  };
  let transition;
  try {
    transition = document.startViewTransition(callback);
  } catch {
    cleanup();
    return run();
  }
  try {
    await Promise.allSettled([transition?.ready, transition?.updateCallbackDone, transition?.finished].map((p) => Promise.resolve(p).catch(() => {})));
  } finally {
    cleanup();
  }
  return run(); // propagates an update error to whoever awaits
}
