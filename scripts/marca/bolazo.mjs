// Fuente única de Bolazo (BOLO-209): personaje, caras, accesorios y escenas como cadenas SVG.
// Colores de tokens/brand.json. Las reglas de uso están en docs/marca.md.
import { readFileSync } from "node:fs";

const tokens = JSON.parse(
  readFileSync(new URL("../../tokens/brand.json", import.meta.url), "utf8"),
).brand;
export const COLORS = Object.fromEntries(
  Object.entries(tokens)
    .filter(([name]) => !name.startsWith("$"))
    .map(([name, token]) => [name, token.$value]),
);
const C = COLORS;
const INK = C.ink;

const PIN =
  "M0,-125 C80,-125 125,-70 122,0 C119,60 62,95 60,130 C58,165 175,210 175,300 C175,385 125,430 95,435 L-95,435 C-125,430 -175,385 -175,300 C-175,210 -58,165 -60,130 C-62,95 -119,60 -122,0 C-125,-70 -80,-125 0,-125 Z";
const PICK =
  "M0,-22 C18,-22 26,-12 20,4 C14,20 5,28 0,30 C-5,28 -14,20 -20,4 C-26,-12 -18,-22 0,-22Z";

// Acabado pegatina troquelada: borde blanco (16) y sombra dura tinta (14, 16).
const STICKER = `<filter id="stk" x="-20%" y="-20%" width="140%" height="140%"><feMorphology in="SourceAlpha" operator="dilate" radius="16" result="d"/><feFlood flood-color="${C.white}"/><feComposite in2="d" operator="in" result="w"/><feOffset in="d" dx="14" dy="16" result="sd"/><feFlood flood-color="${INK}" flood-opacity=".9"/><feComposite in2="sd" operator="in" result="s"/><feMerge><feMergeNode in="s"/><feMergeNode in="w"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;

const line = (d, width = 12, color = INK, extra = "") =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;

function eye(x, y, px = 0, py = 0, lid = 0, r = 30) {
  let s = `<ellipse cx="${x}" cy="${y}" rx="${r * 0.8}" ry="${r}" fill="${C.white}" stroke="${INK}" stroke-width="9"/><circle cx="${x + px}" cy="${y + py}" r="${r * 0.42}" fill="${INK}"/>`;
  if (lid) {
    s += `<path d="M${x - r * 0.85},${y - r * 1.05} L${x + r * 0.85},${y - r * 1.05} L${x + r * 0.85},${y - r + lid} Q${x},${y - r + lid + 6} ${x - r * 0.85},${y - r + lid} Z" fill="${C.cream}" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>`;
  }
  return s;
}

const heartEye = (x) =>
  `<path transform="translate(${x},-15) scale(1.5)" d="M0,12 C-24,-4 -16,-22 0,-12 C16,-22 24,-4 0,12 Z" fill="${C.coral}" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>`;
const blush = (x) =>
  `<ellipse cx="${x}" cy="25" rx="20" ry="11" fill="${C.colorete}" opacity=".8"/>`;

export const FACES = {
  smug:
    eye(-40, -15, 8, 6, 26) +
    eye(42, -15, 8, 6, 26) +
    line("M-70,-70 L-20,-62") +
    line("M20,-78 L70,-90") +
    line("M-25,50 Q20,62 52,32"),
  tongue:
    line("M-62,-28 L-30,-12 L-62,2", 11) +
    line("M62,-28 L30,-12 L62,2", 11) +
    `<path d="M-50,30 Q0,95 50,30 Z" fill="${INK}" stroke="${INK}" stroke-width="10" stroke-linejoin="round"/><path d="M-18,52 Q0,98 22,58 Z" fill="${C.lengua}" stroke="${INK}" stroke-width="8"/>`,
  scream:
    eye(-42, -18, 0, -4, 0, 27) +
    eye(42, -18, 0, -4, 0, 27) +
    line("M-72,-62 L-22,-50") +
    line("M72,-62 L22,-50") +
    `<ellipse cx="0" cy="55" rx="36" ry="44" fill="${INK}"/><ellipse cx="0" cy="78" rx="20" ry="13" fill="${C.lengua}"/>`,
  hearts:
    heartEye(-42) +
    heartEye(42) +
    `<path d="M-40,32 Q0,82 40,32 Z" fill="${INK}"/>` +
    blush(-80) +
    blush(80),
  cool:
    `<path d="M-95,-40 L95,-40 L88,-5 Q60,15 18,-8 L-18,-8 Q-60,15 -88,-5 Z" fill="${INK}"/><path d="M-70,-32 L-50,-32" stroke="${C.cian}" stroke-width="8" stroke-linecap="round"/>` +
    line("M-20,48 Q20,60 50,38"),
  gum:
    eye(-40, -10, 14, 4, 15) +
    eye(42, -10, 14, 4, 15) +
    line("M18,-58 L70,-72") +
    line("M-68,-50 L-22,-50") +
    `<circle cx="38" cy="58" r="46" fill="${C.rosa}" stroke="${INK}" stroke-width="9"/><path d="M22,40 Q30,30 42,32" stroke="${C.white}" stroke-width="9" fill="none" stroke-linecap="round"/>` +
    line("M-30,52 L5,54"),
};

function arm(sx, sy, hx, hy, bend) {
  const mx = (sx + hx) / 2;
  const my = (sy + hy) / 2;
  const dx = hy - sy;
  const dy = -(hx - sx);
  const n = Math.hypot(dx, dy) || 1;
  return line(`M${sx},${sy} Q${mx + (dx / n) * bend},${my + (dy / n) * bend} ${hx},${hy}`, 17);
}
const hand = (x, y) =>
  `<circle cx="${x}" cy="${y}" r="27" fill="${C.white}" stroke="${INK}" stroke-width="10"/>`;
const shoe = (x, y, rot, color) =>
  `<g transform="translate(${x},${y}) rotate(${rot})"><path d="M-48,-20 Q-50,-42 -20,-40 L10,-30 Q55,-24 58,4 L58,14 L-52,14 Z" fill="${C.white}" stroke="${INK}" stroke-width="10" stroke-linejoin="round"/><rect x="-54" y="6" width="114" height="18" rx="8" fill="${color}" stroke="${INK}" stroke-width="10"/></g>`;

const stripes = (path, color, id) =>
  `<clipPath id="${id}"><path d="${path}"/></clipPath><g clip-path="url(#${id})"><rect x="-200" y="108" width="400" height="20" fill="${color}"/><rect x="-200" y="143" width="400" height="20" fill="${color}"/></g>`;

export function character({
  face,
  stripe = C.coral,
  hands = [[-200, 250], [200, 250]],
  legs = [[-50, 520], [50, 520]],
  shoeColor = C.lima,
  shoeRot = [0, 0],
  back = "",
  front = "",
  headExtra = "",
}) {
  let s = back;
  legs.forEach(([x, y], i) => (s += line(`M${[-48, 48][i]},425 L${x},${y - 10}`, 17)));
  legs.forEach(([x, y], i) => (s += shoe(x, y, shoeRot[i], shoeColor)));
  hands.forEach(([x, y], i) => {
    const side = [-1, 1][i];
    s += arm(side * 150, 240, x, y, -side * 30);
  });
  s += `<path d="${PIN}" fill="${C.cream}" stroke="${INK}" stroke-width="13" stroke-linejoin="round"/>`;
  s += stripes(PIN, stripe, `pc${stripe.slice(1)}`);
  s += `<path d="${PIN}" fill="none" stroke="${INK}" stroke-width="13"/>`;
  s += FACES[face] + headExtra;
  hands.forEach(([x, y]) => (s += hand(x, y)));
  return s + front;
}

// --- Accesorios ---
const phone = (x, y, rot = 12) =>
  `<g transform="translate(${x},${y}) rotate(${rot})"><rect x="-42" y="-75" width="84" height="150" rx="16" fill="${INK}"/><rect x="-32" y="-62" width="64" height="118" rx="8" fill="${C.azul}"/><circle cx="18" cy="-48" r="8" fill="${C.coral}"/><path d="M-20,30 L0,-10 L20,30 Z" fill="${C.lima}"/></g>`;
const placard = `<g transform="translate(-245,-140) rotate(-10)"><path d="M0,40 L0,330" stroke="${C.madera}" stroke-width="16" stroke-linecap="round"/><rect x="-140" y="-110" width="280" height="150" rx="10" fill="${C.white}" stroke="${INK}" stroke-width="11"/><text x="0" y="6" text-anchor="middle" font-family="Anton" font-size="104" fill="${C.coral}">¡OTRA!</text></g>`;
const guitar = `<g transform="translate(10,300) rotate(-35)"><rect x="40" y="-16" width="300" height="32" fill="${C.mastil}" stroke="${INK}" stroke-width="10"/><path d="M330,-30 L400,-36 L400,36 L330,30 Z" fill="${INK}"/><path d="M-150,0 C-150,-95 -60,-95 -40,-55 C-20,-90 60,-80 60,0 C60,80 -20,90 -40,55 C-60,95 -150,95 -150,0Z" fill="${C.coral}" stroke="${INK}" stroke-width="11"/><circle cx="-45" cy="0" r="16" fill="${INK}"/><line x1="-120" y1="0" x2="400" y2="0" stroke="${C.white}" stroke-width="3"/></g>`;
const mouthPick = `<path transform="translate(55,50) rotate(-20)" d="M0,-26 C22,-26 30,-14 24,4 C16,24 6,32 0,34 C-6,32 -16,24 -24,4 C-30,-14 -22,-26 0,-26Z" fill="${C.amarillo}" stroke="${INK}" stroke-width="7"/>`;
const mic = `<g transform="translate(-150,60) rotate(-40)"><rect x="-14" y="10" width="28" height="120" rx="12" fill="${INK}"/><circle cx="0" cy="-10" r="40" fill="${C.metal}" stroke="${INK}" stroke-width="10"/><path d="M-28,-20 L28,-20 M-34,0 L34,0" stroke="${INK}" stroke-width="5"/></g>`;
const necklace = `<path d="M-55,170 Q0,240 55,170" fill="none" stroke="${INK}" stroke-width="6"/><path transform="translate(0,232)" d="${PICK}" fill="${C.lima}" stroke="${INK}" stroke-width="6"/>`;
const earring = `<g transform="translate(-125,40)"><circle r="9" fill="none" stroke="${INK}" stroke-width="6"/><path transform="translate(0,34)" d="${PICK}" fill="${C.lima}" stroke="${INK}" stroke-width="6"/></g>`;
const bucketHat = `<path d="M-92,-92 L-72,-168 Q0,-182 72,-168 L92,-92 Z" fill="${C.azul}" stroke="${INK}" stroke-width="10" stroke-linejoin="round"/><path d="M-150,-62 Q0,-118 150,-62 L120,-100 Q0,-128 -120,-100 Z" fill="${C.azul}" stroke="${INK}" stroke-width="10" stroke-linejoin="round"/><path d="M-80,-118 Q0,-132 80,-118" stroke="${C.lima}" stroke-width="10" fill="none"/>`;
const pass = `<path d="M-55,170 L0,270 L55,170" fill="none" stroke="${INK}" stroke-width="9"/><g transform="translate(0,315) rotate(-6)"><rect x="-60" y="-50" width="120" height="100" rx="12" fill="${C.amarillo}" stroke="${INK}" stroke-width="9"/><text x="0" y="22" text-anchor="middle" font-family="Anton" font-size="56" fill="${INK}">VIP</text></g>`;

// --- Decorados (en coordenadas de la escena 1080×1080) ---
const scatter = (points, shape) =>
  points.map(([x, y, r]) => shape(x, y, r)).join("");
const motion = scatter([[440, 880], [540, 900], [640, 880]], (x, y) =>
  line(`M${x},${y} L${x},${y + 70}`, 12, INK, 'opacity=".5"'),
);
const sweat = scatter(
  [[330, 250, -30], [760, 230, 30], [800, 330, 40]],
  (x, y, r) =>
    `<path transform="translate(${x},${y}) rotate(${r})" d="M0,-22 Q16,0 0,14 Q-16,0 0,-22Z" fill="${C.cian}" stroke="${INK}" stroke-width="6"/>`,
);
const flash = `<path transform="translate(800 150)" d="M0,-50 Q8,-8 50,0 Q8,8 0,50 Q-8,8 -50,0 Q-8,-8 0,-50Z" fill="${C.white}" stroke="${INK}" stroke-width="7"/>`;
const notes = scatter(
  [[800, 180, 10], [220, 200, -15]],
  (x, y, r) =>
    `<g transform="translate(${x},${y}) rotate(${r})"><ellipse cx="0" cy="40" rx="22" ry="16" fill="${C.white}"/><path d="M18,40 L18,-30 L50,-18" stroke="${C.white}" stroke-width="10" fill="none" stroke-linecap="round"/></g>`,
);
const bolts = scatter(
  [[820, 200, 15], [250, 170, -10], [870, 520, 25]],
  (x, y, r) =>
    `<path transform="translate(${x},${y}) rotate(${r}) scale(1.3)" d="M10,-40 L-14,4 L4,4 L-8,40 L20,-8 L2,-8 Z" fill="${C.white}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>`,
);
const crowd = Array.from({ length: 10 }, (_, i) => {
  const x = 130 + i * 95;
  const y = 760 + (i % 2) * 40;
  const hx = x + ((i % 3) - 1) * 20;
  const color = [C.amarillo, C.rosa, C.lima, C.cian][i % 4];
  return `<path d="M${x},1080 L${hx},${y}" stroke="${INK}" stroke-width="34" stroke-linecap="round"/><circle cx="${hx}" cy="${y - 14}" r="40" fill="${color}" stroke="${INK}" stroke-width="9"/>`;
}).join("");

// --- Escenas ---
export const SCENES = {
  pogo: {
    bg: C.rosa,
    transform: "translate(540 330) rotate(-8)",
    deco: motion + sweat,
    body: { face: "tongue", stripe: INK, hands: [[-215, -60], [215, -80]], legs: [[-95, 505], [85, 470]], shoeRot: [-20, 15] },
  },
  groupie: {
    bg: C.lima,
    transform: "translate(540 380)",
    deco: flash,
    body: { face: "hearts", hands: [[-245, 160], [225, -110]], back: placard, front: phone(225, -150), shoeColor: C.rosa },
  },
  guitarra: {
    bg: C.azul,
    transform: "translate(540 330)",
    deco: notes,
    body: { face: "smug", stripe: C.lima, hands: [[-110, 370], [185, 150]], front: guitar + mouthPick, shoeColor: C.rosa },
  },
  micro: {
    bg: C.naranja,
    transform: "translate(540 330)",
    deco: bolts,
    body: { face: "scream", stripe: INK, hands: [[-115, 110], [230, -150]], front: mic + necklace, shoeColor: C.azul },
  },
  crowd: {
    bg: C.morado,
    transform: "translate(560 640) rotate(-84) scale(.8)",
    deco: crowd,
    body: { face: "cool", stripe: C.amarillo, hands: [[-80, -210], [-200, -150]], legs: [[-30, 520], [60, 500]], shoeColor: C.naranja },
  },
  pase: {
    bg: C.amarillo,
    transform: "translate(540 330)",
    deco: flash,
    body: { face: "smug", stripe: C.azul, hands: [[-215, 260], [215, 40]], front: pass + phone(235, -10), shoeColor: C.coral },
  },
  reojo: {
    bg: C.morado,
    transform: "translate(540 330)",
    deco: "",
    body: { face: "smug", stripe: C.amarillo, hands: [[-200, 290], [45, 100]] },
  },
  saludo: {
    bg: C.naranja,
    transform: "translate(540 330)",
    deco: bolts,
    body: { face: "gum", stripe: INK, hands: [[-200, 290], [225, -100]], shoeColor: C.azul },
  },
};

const svg = (viewBox, width, height, inner) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${viewBox}">${inner}</svg>\n`;
const sticker = (inner, transform = "") =>
  `<g filter="url(#stk)"><g transform="${transform}">${inner}</g></g>`;

/** Personaje suelto como pegatina, sin fondo (logo oficial). */
export function logoSvg() {
  return svg("-270 -160 540 760", 540, 760, `<defs>${STICKER}</defs>${sticker(character({ face: "smug" }))}`);
}

/** Solo la cabeza, con trazo grueso y pocos detalles para leerse a 16 y 32 px. */
export function faviconSvg() {
  const head =
    "M0,-125 C80,-125 125,-70 122,0 C119,60 62,95 60,130 L68,178 L-68,178 L-60,130 C-62,95 -119,60 -122,0 C-125,-70 -80,-125 0,-125 Z";
  const bigEye = (x) =>
    `<ellipse cx="${x}" cy="-18" rx="26" ry="34" fill="${INK}"/><circle cx="${x + 9}" cy="-30" r="9" fill="${C.white}"/>`;
  return svg(
    "-165 -140 330 330",
    64,
    64,
    `<path d="${head}" fill="${C.cream}"/>${stripes(head, C.coral, "fav")}<path d="${head}" fill="none" stroke="${INK}" stroke-width="22" stroke-linejoin="round"/>${bigEye(-44)}${bigEye(44)}<path d="M-48,36 Q0,104 48,36 Z" fill="${INK}" stroke="${INK}" stroke-width="12" stroke-linejoin="round"/>`,
  );
}

export function sceneSvg(name) {
  const scene = SCENES[name];
  if (!scene) throw new Error(`Escena desconocida: ${name}`);
  return svg(
    "0 0 1080 1080",
    1080,
    1080,
    `<defs>${STICKER}</defs><rect width="1080" height="1080" fill="${scene.bg}"/>${scene.deco}${sticker(character(scene.body), scene.transform)}`,
  );
}

/** Foto de perfil: gorro de pescador, pendiente de púa y pompa de chicle. */
export function profileSvg() {
  const body = character({
    face: "gum",
    stripe: INK,
    hands: [[-200, 330], [200, 330]],
    headExtra: earring + bucketHat,
    shoeColor: C.azul,
  });
  return svg(
    "0 0 1080 1080",
    1080,
    1080,
    `<defs>${STICKER}</defs><rect width="1080" height="1080" fill="${C.naranja}"/>${sticker(body, "translate(540 600) scale(2.05)")}`,
  );
}

/** Personaje de una escena como pegatina, sin fondo ni adornos, para componer otras piezas. */
export function scenePose(name, transform) {
  return `<defs>${STICKER}</defs>${sticker(character(SCENES[name].body), transform)}`;
}

/** Imagen social 1200x630: Bolazo y el nombre (en Anton), sin artistas. */
export function ogSvg() {
  const text = (y, size, value) =>
    `<text x="525" y="${y}" font-family="Anton" font-size="${size}" fill="${INK}">${value}</text>`;
  return svg(
    "0 0 1200 630",
    1200,
    630,
    `<defs>${STICKER}</defs><rect width="1200" height="630" fill="${C.naranja}"/>${sticker(character({ face: "smug" }), "translate(270 150) scale(.75)")}${text(335, 140, "BOLÓMETRO")}${text(420, 48, "QUIÉN TOCA, DÓNDE Y CUÁNDO")}`,
  );
}
