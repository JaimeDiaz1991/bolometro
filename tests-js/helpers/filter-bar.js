// City and style filters are groups of toggle buttons (BOLO-110)
export const cityButtons = (root) => [...root.querySelectorAll("#filter-city button")];
export const styleButtons = (root) => [...root.querySelectorAll("#filter-style button")];
export const clickCity = (root, city) => cityButtons(root).find((b) => b.dataset.city === city).click();
export const clickStyle = (root, style) => styleButtons(root).find((b) => b.dataset.style === style).click();
export const pressedCity = (root) => root.querySelector('#filter-city [aria-pressed="true"]').dataset.city;
export const pressedStyle = (root) => root.querySelector('#filter-style [aria-pressed="true"]').dataset.style;
