// Animática editorial específica del episodio, sin llamadas externas.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { character, COLORS as c } from "../../scripts/marca/bolazo.mjs";

const read = path => readFileSync(new URL(path, import.meta.url));
const { shots } = JSON.parse(read("./cola.json"));
const font = read("../../web/public/fonts/anton-latin-400-normal.woff2").toString("base64");
const poses = ["smug", "scream", "hearts", "scream", "smug"];
const inks = [c.amarillo,c.naranja,c.lima,c.azul,c.rosa];
const escape = s => s.replaceAll("&","&amp;").replaceAll("<","&lt;");
const frames = shots.map(({overlay}, i) => {
  const [a,b] = overlay.split(" · ").map(escape);
  const y = [235,80,-50,290,240][i];
  const pose = character({face: poses[i], hands:[[-195,120],[195,y]],
    front:'<g transform="translate(-195 90) rotate(-12)"><rect x="-45" y="-78" width="90" height="156" rx="14"/><circle cx="-19" cy="-53" r="11" fill="white"/></g>'});
  return `<section style="--bg:${inks[i]};--fg:${i===3?c.white:c.ink}">
  <header>BOLÓMETRO　✶　BOLAZO　/　01</header>
  <div>${i===1?b:a}</div><strong>${i===1?a:b}</strong>
  <svg viewBox="-350 -210 700 850"><g fill="${c.ink}" class="pose p${i}">${pose}</g></svg>
  <footer>RECREACIÓN　✷　0${i+1} / 05</footer></section>`;
}).join("");
const out = new URL("./salida/cola-503/",import.meta.url);
mkdirSync(out,{recursive:true});
writeFileSync(new URL("index.html",out),`<!doctype html><html lang="es"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Bolazo · La cola</title>
<style>@font-face{font-family:Anton;src:url(data:font/woff2;base64,${font})}
body{margin:0;background:#16120f;display:grid;place-items:center;height:100dvh}
main{width:min(100vw,56.25dvh);aspect-ratio:9/16;container-type:inline-size}
section{height:100%;background:var(--bg);color:var(--fg);text-align:center;overflow:hidden;font:6cqw Anton;text-transform:uppercase}
header,footer{font:bold 3cqw Arial;letter-spacing:.35cqw}
header{margin:16cqw auto 9cqw}section:first-child strong{font-size:13cqw;line-height:1.9}strong{display:block;font:19cqw/1.3 Anton;transform:rotate(-4deg);letter-spacing:-.4cqw}
svg{width:71%;display:block;margin:auto;filter:drop-shadow(0 1cqw white) drop-shadow(0 -1cqw white) drop-shadow(1cqw 1cqw #16120f)}
.pose{animation:bounce 1s infinite alternate ease-in-out}.p1{animation:shake .13s 12 alternate}.p2{animation:bounce .35s 6 alternate}
@keyframes bounce{to{transform:translateY(-42px)}}@keyframes shake{to{transform:translateX(21px)}}
@media(prefers-reduced-motion:reduce){.pose{animation:none}}</style>
<main>${frames}</main><script>
const slides=[...document.querySelectorAll("section")];
const times=${JSON.stringify(shots.map(s=>s.seconds*1000))};
let index=0,timer;
function show(){slides.forEach((s,i)=>s.hidden=i!==index);
clearTimeout(timer);timer=setTimeout(next,times[index])}
function next(){index=(index+1)%slides.length;show()}
document.onclick=next;show()</script></html>`);
