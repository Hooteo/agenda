import { h } from "./util.js";

// ---------------------------------------------------------------- preferenze (valgono per questo dispositivo)
const isOn = (key) => localStorage[key] !== "off";

// ---------------------------------------------------------------- pagina che si gira
const main = document.getElementById("main"), root = document.documentElement;
let last = 0;

/** Aspetta che la pagina nuova abbia il suo contenuto, ma non più di un attimo. */
const settled = () => new Promise((ok) => {
  const done = () => { watcher.disconnect(); clearTimeout(limit); setTimeout(ok, 30); };
  const watcher = new MutationObserver(done), limit = setTimeout(done, 350);
  watcher.observe(main, { childList: true, subtree: true });
});

/**
 * Esegue change() come se si girasse un foglio: avanti (dir > 0) o indietro (dir < 0).
 * Dove il browser non lo permette, o se l'effetto è spento, la pagina cambia e basta.
 */
export function turn(dir, change) {
  if (!dir || !document.startViewTransition || !isOn("pageTurn") || document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches) { change(); return; }
  const id = ++last;
  root.dataset.turn = dir > 0 ? "next" : "prev";
  const t = document.startViewTransition(() => { change(); return settled(); });
  t.ready.catch(() => {}); // saltata perché ne è partita un'altra
  t.finished.catch(() => {}).then(() => { if (id === last) delete root.dataset.turn; });
}

// ---------------------------------------------------------------- gattino
const CAT = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 140">
<g class="zzz"><text x="4" y="76">z</text><text x="-6" y="56">z</text><text x="-14" y="34">Z</text></g>
<g class="breath">
  <path class="ink" fill="#e8892b" d="M58 132C44 74 92 25 148 25c55 0 84 42 82 82-1 17-12 25-30 25z"/>
  <path fill="#c4621a" d="M228 92c4 26-6 38-28 38H92c60-2 116-2 136-38z"/>
  <path class="stripe" d="M118 31c5 8 7 16 6 26M137 27c5 9 7 19 6 31M157 27c4 10 5 20 3 32M177 31c3 10 2 19-1 29M196 40c1 8-1 16-5 23M212 54c0 7-2 12-6 17"/>
  <path class="line" d="M150 122c-12-32 14-54 42-46"/>
  <path fill="#fff" d="M84 130c-2-20 10-40 26-50 2 18 12 34 24 50z"/>
  <path fill="#c9ccd3" d="M96 130c0-12 6-22 14-28 2 10 8 20 16 28z"/>
</g>
<g class="tail">
  <path class="t ink" stroke-width="25" d="M216 106c0 16-22 17-50 16-20 0-34-2-46-5"/>
  <path class="t" stroke="#e8892b" stroke-width="20" d="M216 106c0 16-22 17-50 16-20 0-34-2-46-5"/>
  <path class="t b" stroke="#b9571a" stroke-width="20" stroke-dasharray="7 11" stroke-dashoffset="-8" d="M216 106c0 16-22 17-50 16-10 0-14 0-20-1"/>
  <path class="t" stroke="#f8d3ac" stroke-width="20" d="M129 119c-4 0-6-1-9-2"/>
</g>
<g class="paw">
  <path class="ink" fill="#fff" d="M84 118c12-6 30-3 31 7 0 6-5 8-12 8H78z"/>
  <path class="line thin" d="M103 124v7M94 123v8"/>
</g>
<g class="head">
  <path class="ink" fill="#e8892b" d="M27 84 22 44c12 4 22 11 30 20 9-3 19-3 27-1 7-10 17-18 29-22l-3 42c6 9 7 19 2 28-7 13-23 21-42 21s-36-8-42-21c-4-9-2-19 4-27z"/>
  <path fill="#d99a86" d="M30 74l-3-22c7 3 13 8 18 14-6 1-11 4-15 8zM86 66c4-7 10-12 17-16l-2 25c-4-4-9-7-15-9z"/>
  <path class="line hair" d="M33 72l-2-13M37 69l-4-11M97 71l2-13M92 68l5-10"/>
  <path class="stripe thin" d="M52 67c1 5 1 9 0 13M79 66c-1 5-1 9 1 13M43 72c1 3 1 6 0 9M89 71c-1 3 0 6 1 9M26 98c5 1 9 1 13 0M106 98c-5 1-9 1-13 0"/>
  <path fill="#fff" d="M66 63c-3 15-5 25-16 33-10 5-17 9-19 15 6 12 19 18 34 18s30-6 37-18c-3-6-10-10-19-15-11-8-14-18-17-33z"/>
  <path fill="#c9ccd3" d="M36 117c14 8 44 8 60 0-7 8-18 12-31 12s-23-4-29-12z"/>
  <path class="eye" d="M36 96c5 7 14 8 20 2M77 98c6 6 15 5 20-2"/>
  <path class="ink thin" fill="#f191a8" d="M61 104c3-2 9-2 12 0-1 4-3 6-6 7-3-1-5-3-6-7z"/>
  <path class="line thin" d="M67 111v3c-2 4-7 5-10 2M67 114c2 4 7 5 10 2"/>
  <path class="line hair" d="M42 109 16 104M42 113l-26 4M92 109l26-5M92 113l24 5"/>
</g></svg>`;

export function showCat() {
  document.getElementById("cat")?.remove();
  root.classList.toggle("has-cat", isOn("cat"));
  if (!isOn("cat")) return;
  const svg = new DOMParser().parseFromString(CAT, "image/svg+xml").documentElement;
  document.body.append(h("div", { id: "cat", "aria-hidden": "true" }, document.importNode(svg, true)));
}

/** Riquadro nelle impostazioni */
export function lookCard() {
  const option = (key, label, note, onchange) => h("label", { class: "check-label look" },
    h("input", { type: "checkbox", checked: isOn(key), onchange: (e) => { localStorage[key] = e.target.checked ? "on" : "off"; onchange?.(); } }),
    h("span", {}, h("b", {}, label), h("span", { class: "muted sub" }, note)));
  return h("section", { class: "card" }, h("h2", {}, "Aspetto"),
    option("cat", "Gattino che dorme", "Resta acciambellato su tutte le pagine.", showCat),
    option("pageTurn", "Pagine che si girano", "Cambiando pagina, giorno o mese il foglio si volta come in un diario."),
    h("p", { class: "muted" }, "Queste scelte valgono solo su questo dispositivo."));
}
