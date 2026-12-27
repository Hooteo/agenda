import { h, isOn } from "./util.js";
import { showPets } from "./pets.js";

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

/** Riquadro nelle impostazioni */
export function lookCard() {
  const option = (key, label, note, onchange) => h("label", { class: "check-label look" },
    h("input", { type: "checkbox", checked: isOn(key), onchange: (e) => { localStorage[key] = e.target.checked ? "on" : "off"; onchange?.(); } }),
    h("span", {}, h("b", {}, label), h("span", { class: "muted sub" }, note)));
  return h("section", { class: "card" }, h("h2", {}, "Aspetto"),
    option("cat", "Gattino che dorme", "Resta acciambellato su tutte le pagine. Toccalo per svegliarlo.", showPets),
    option("dog", "Cagnolino che viene a trovarlo", "Arriva di corsa quando tocchi il gattino, poi si addormenta accanto a lui.", showPets),
    option("pageTurn", "Pagine che si girano", "Cambiando pagina, giorno o mese il foglio si volta come in un diario."),
    h("p", { class: "muted" }, "Queste scelte valgono solo su questo dispositivo."));
}
