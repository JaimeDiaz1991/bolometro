import { addMonths, daysWithConcerts, monthCells, monthOf, monthTitle } from "../../../web/src/date-range.js";

export function init(root) {
  const doc = root.ownerDocument;
  const { today, lang, clear } = root.dataset;
  const days = daysWithConcerts([...doc.querySelectorAll("li.concert")].map((li) => ({ date: li.dataset.date, dateEnd: li.dataset.end || null })));
  const box = doc.createElement("div");
  root.append(box);
  let month = monthOf(today);
  const button = (label, onClick) => {
    const el = doc.createElement("button");
    el.type = "button";
    el.textContent = label;
    el.addEventListener("click", onClick);
    return el;
  };
  const pick = (from, to) => doc.dispatchEvent(new doc.defaultView.CustomEvent("ssr:range", { detail: { from, to } }));
  const paint = () => {
    const title = doc.createElement("h2");
    title.textContent = monthTitle(month, lang);
    const move = (n) => () => {
      month = addMonths(month, n);
      paint();
    };
    // Only days of the month with concerts are clickable
    const cells = monthCells(month).filter(Boolean).map((iso) => {
      const el = button(String(Number(iso.slice(8))), () => pick(iso, iso));
      el.dataset.day = iso;
      el.disabled = iso < today || !days.has(iso);
      return el;
    });
    box.replaceChildren(title, button("‹", move(-1)), button("›", move(1)), ...cells, button(clear, () => pick("", "")));
  };
  paint();
}
