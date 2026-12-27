import { h, isOn } from "./util.js";

// Il gattino dorme sempre. Toccandolo arriva il cagnolino, lo sveglia con un buffetto e si addormenta lì vicino.
const CAT = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 140">
<g class="zzz"><text x="46" y="58">z</text><text x="58" y="42">z</text><text x="70" y="26">Z</text></g>
<g class="lie">
  <g class="breath">
    <path class="ink" fill="#e8892b" d="M58 132C44 74 92 25 148 25c55 0 84 42 82 82-1 17-12 25-30 25z"/>
    <path fill="#c4621a" d="M228 92c4 26-6 38-28 38H92c60-2 116-2 136-38z"/>
    <path class="stripe" d="M118 31c5 8 7 16 6 26M137 27c5 9 7 19 6 31M157 27c4 10 5 20 3 32M177 31c3 10 2 19-1 29M196 40c1 8-1 16-5 23M212 54c0 7-2 12-6 17"/>
    <path class="line" d="M150 122c-12-32 14-54 42-46"/>
    <path fill="#fff" d="M84 130c-2-20 10-40 26-50 2 18 12 34 24 50z"/>
    <path fill="#c9ccd3" d="M96 130c0-12 6-22 14-28 2 10 8 20 16 28z"/>
  </g>
  <path class="t ink" d="M216 106c0 16-22 17-50 16-20 0-34-2-46-5"/>
  <path class="t" stroke="#e8892b" d="M216 106c0 16-22 17-50 16-20 0-34-2-46-5"/>
  <path class="t b" stroke="#b9571a" stroke-dasharray="7 11" stroke-dashoffset="-8" d="M216 106c0 16-22 17-50 16-10 0-14 0-20-1"/>
  <path class="t" stroke="#f8d3ac" d="M129 119c-4 0-6-1-9-2"/>
  <path class="ink" fill="#fff" d="M84 118c12-6 30-3 31 7 0 6-5 8-12 8H78z"/>
  <path class="line thin" d="M103 124v7M94 123v8"/>
</g>
<g class="up">
  <path class="t ink" d="M206 62c16-6 26-18 22-34"/>
  <path class="t" stroke="#e8892b" d="M206 62c16-6 26-18 22-34"/>
  <path class="t b" stroke="#b9571a" stroke-dasharray="6 9" d="M206 62c16-6 26-18 23-28"/>
  <path class="ink" fill="#c4621a" d="M168 84c-4 16-4 30-4 48h20c0-16 4-28 10-40z"/>
  <path class="ink" fill="#c4621a" d="M96 104 22 116c-12 2-12 16 0 16l78-2z"/>
  <path class="ink" fill="#e8892b" d="M84 92c24 6 42-10 58-28 14-16 30-26 48-24 22 2 32 20 30 42-2 18-8 28-8 50h-22c0-14-4-26-14-32-20 14-46 24-72 27l-64 5c-14 1-16-15-2-18z"/>
  <path fill="#fff" d="M176 100c-20 14-46 24-72 27l-2-9c26-4 52-12 68-24z"/>
  <path class="ink" fill="#fff" d="M52 113 30 117c-14 3-14 16 0 15l24-2zM192 118h20l1 14h-22z"/>
  <path class="line thin" d="M36 122v8M44 121v8M202 125v6"/>
  <path class="stripe" d="M136 70c6 4 10 9 12 16M152 55c7 5 11 12 13 20M171 45c6 6 10 14 11 23M191 43c5 7 7 15 7 24"/>
</g>
<g class="head">
  <path class="ink" fill="#e8892b" d="M27 84 22 44c12 4 22 11 30 20 9-3 19-3 27-1 7-10 17-18 29-22l-3 42c6 9 7 19 2 28-7 13-23 21-42 21s-36-8-42-21c-4-9-2-19 4-27z"/>
  <path fill="#d99a86" d="M30 74l-3-22c7 3 13 8 18 14-6 1-11 4-15 8zM86 66c4-7 10-12 17-16l-2 25c-4-4-9-7-15-9z"/>
  <path class="line hair" d="M33 72l-2-13M37 69l-4-11M97 71l2-13M92 68l5-10"/>
  <path class="stripe thin" d="M52 67c1 5 1 9 0 13M79 66c-1 5-1 9 1 13M43 72c1 3 1 6 0 9M89 71c-1 3 0 6 1 9M26 98c5 1 9 1 13 0M106 98c-5 1-9 1-13 0"/>
  <path fill="#fff" d="M66 63c-3 15-5 25-16 33-10 5-17 9-19 15 6 12 19 18 34 18s30-6 37-18c-3-6-10-10-19-15-11-8-14-18-17-33z"/>
  <path fill="#c9ccd3" d="M36 117c14 8 44 8 60 0-7 8-18 12-31 12s-23-4-29-12z"/>
  <path class="eye shut" d="M36 96c5 7 14 8 20 2M77 98c6 6 15 5 20-2"/>
  <g class="open"><ellipse class="ink thin" fill="#a3b09a" cx="47" cy="95" rx="10" ry="8.500"/><ellipse class="ink thin" fill="#a3b09a" cx="86" cy="95" rx="10" ry="8.500"/>
    <ellipse fill="#1d1410" cx="45" cy="95" rx="4" ry="7"/><ellipse fill="#1d1410" cx="84" cy="95" rx="4" ry="7"/><circle fill="#fff" cx="48" cy="92" r="2.300"/><circle fill="#fff" cx="87" cy="92" r="2.300"/></g>
  <path class="ink thin yawn" fill="#c4475f" d="M56 114c6-3 16-3 22 0 1 9-4 16-11 16s-12-7-11-16z"/>
  <path class="ink thin" fill="#f191a8" d="M61 104c3-2 9-2 12 0-1 4-3 6-6 7-3-1-5-3-6-7z"/>
  <path class="line thin mouth" d="M67 111v3c-2 4-7 5-10 2M67 114c2 4 7 5 10 2"/>
  <path class="line hair" d="M42 109 16 104M42 113l-26 4M92 109l26-5M92 113l24 5"/>
</g></svg>`;

const leg = (name, d) => `<g class="leg ${name}"><path class="rim" d="${d}"/><path class="fur" d="${d}"/></g>`;
const DOG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 160"><g transform="translate(0 20)">
<g class="zzz"><text x="78" y="50">z</text><text x="64" y="34">z</text><text x="46" y="18">Z</text></g>
<g class="up">
  <g class="tail"><path class="coat" d="M52 72C34 74 22 66 10 50c-2 20 8 40 40 42z"/></g>
  ${leg("far back", "M64 86 58 108 66 127")}${leg("far front", "M108 88 110 127")}
  <path class="coat" d="M44 84c-2-18 14-26 34-24 14 1 24-2 34-14l24 14c0 22-8 40-26 42-16 2-26-4-40-2-14 2-24-2-26-16z"/>
  <path class="shine" d="M58 68c10-4 20-3 30-3"/>
  ${leg("near back", "M56 88 48 108 56 127")}${leg("near front", "M118 88 120 127")}
</g>
<g class="lie"><g class="breath">
  <path class="coat" d="M22 132C10 92 44 64 88 64c42 0 66 28 62 68z"/>
  <path class="shine" d="M50 84c12-8 24-10 38-10"/>
  <path class="seam" d="M58 128c-8-26 12-42 34-36"/></g>
  <path class="coat" d="M30 132c-18 0-22-14-14-26 6 12 26 12 58 14 10 1 10 12 0 12z"/>
  <path class="coat" d="M112 118c14-4 36-2 38 7 0 5-4 7-12 7h-26z"/>
</g>
<g class="head">
  <path class="coat" d="M120 36C112 20 108 2 110-14c14 6 24 18 28 34zM148 20c6-14 14-24 26-32 4 18 0 36-10 48z"/>
  <path class="inner" d="M122 24c-5-9-7-18-7-27 8 6 13 14 16 23zM154 21c4-9 9-16 16-22 1 12-2 23-7 31z"/>
  <path class="coat" d="M114 44c0-18 13-28 29-28 15 0 25 9 27 22 8 3 14 8 14 15 0 9-10 15-22 15-5 3-11 4-18 4-18 0-30-11-30-28z"/>
  <path class="brow" d="M129 31c4-3 8-3 11-1M155 29c3-2 6-1 8 1"/>
  <path class="closed" d="M127 45c4 5 11 5 15 0M154 44c3 4 9 4 12 0"/>
  <g class="open"><ellipse fill="#fff" cx="136" cy="43" rx="8" ry="8.500"/><ellipse fill="#fff" cx="159" cy="41" rx="6.500" ry="8"/><circle fill="#0a0c12" cx="138" cy="43" r="6.500"/><circle fill="#0a0c12" cx="161" cy="41" r="5.500"/><circle fill="#fff" cx="140" cy="40" r="2.400"/><circle fill="#fff" cx="163" cy="38" r="2"/></g>
  <path class="snap" d="M154 62c8 3 18 1 25-4 0 11-6 17-14 17-6 0-10-5-11-13z"/>
  <path class="smile" d="M152 61c9 4 20 2 28-4"/>
  <ellipse class="nose" cx="180" cy="48" rx="6.500" ry="5"/><circle fill="#c5cee2" cx="181" cy="46" r="1.500"/>
</g>
<text class="bark" x="184" y="26">Bau!</text>
</g></svg>`;

const root = document.documentElement;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const calm = matchMedia("(prefers-reduced-motion: reduce)");
let run = 0; // cambia quando si spegne o riparte: la scenetta in corso si ferma

function draw(id, svg, pose) {
  const drawing = document.importNode(new DOMParser().parseFromString(svg, "image/svg+xml").documentElement, true);
  const el = h("div", { id, class: pose, "aria-hidden": "true" }, drawing);
  document.body.append(el);
  return el;
}

function glide(dog, from, to, ms, easing) {
  dog.style.transform = `translateX(${to}px)`;
  dog.animate([{ transform: `translateX(${from}px)` }, { transform: `translateX(${to}px)` }], { duration: ms, easing });
  return wait(ms);
}

function settle(on) {
  root.classList.toggle("has-dog", on); // le linguette lasciano il posto al cagnolino
  document.querySelector("#nav [aria-current]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
}

/** I passi della scenetta: [posa del cane, posa del gatto, durata, spostamento del cane] */
const VISIT = [["stand bark", "sleep", 700, 0], ["stand pat", "sleep", 420, 8], ["stand pat", "sleep awake bump", 900, 8], ["stand", "sleep awake", 700, -12],
  ["stand wag", "stretch", 2600, -14], ["stand wag", "sleep awake", 900, -8], ["stand", "sleep", 900, 0], ["sleep", "sleep", 0, 0]];

async function visit(cat, dog, alive) {
  if (dog.className === "away") {
    dog.className = "run bark";
    const far = dog.getBoundingClientRect().right + 20;
    await glide(dog, -far, 0, Math.max(1300, far * 2.4), "cubic-bezier(.3, .3, .5, 1)");
  }
  let at = 0;
  for (const [pose, mate, time, x] of VISIT) {
    if (!alive()) return;
    dog.className = pose;
    cat.className = mate;
    if (x !== at) glide(dog, at, x, 180, "ease-out");
    at = x;
    await wait(time);
  }
}

/** Senza cagnolino il gattino si stiracchia e basta. */
async function alone(cat, alive) {
  for (const [mate, time] of [["sleep awake", 700], ["stretch", 2600], ["sleep awake", 700], ["sleep", 0]]) {
    if (!alive()) return;
    cat.className = mate;
    await wait(time);
  }
}

export function showPets() {
  const mine = ++run, alive = () => mine === run;
  document.getElementById("cat")?.remove();
  document.getElementById("dog")?.remove();
  root.classList.toggle("has-cat", isOn("cat"));
  root.classList.remove("has-dog");
  if (!isOn("cat")) return;
  const cat = draw("cat", CAT, "sleep"), dog = isOn("dog") && draw("dog", DOG, "away");
  const asleep = () => { dog.className = "sleep"; sessionStorage.dog = "here"; settle(true); };
  if (dog && sessionStorage.dog) asleep(); // ricaricando la pagina resta dov'era
  let busy = false;
  const touch = async () => {
    if (busy) return;
    busy = true;
    if (!calm.matches) await (dog ? visit(cat, dog, alive) : alone(cat, alive));
    if (dog && alive()) asleep();
    busy = false;
  };
  cat.removeAttribute("aria-hidden");
  for (const [k, v] of [["role", "button"], ["tabindex", "0"], ["aria-label", dog ? "Gattino che dorme: chiama il cagnolino" : "Gattino che dorme: sveglialo"]]) cat.setAttribute(k, v);
  cat.onclick = touch;
  cat.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); touch(); } };
}
