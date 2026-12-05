// While the page is prerendered (Speculation Rules) it must not count visits or show notices: deferred until activation.
export function whenActivated(fn) {
  if (document.prerendering) document.addEventListener("prerenderingchange", () => fn(), { once: true });
  else fn();
}
