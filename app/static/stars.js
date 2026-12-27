import { h } from "./util.js";

const words = (v) => (v ? `${String(v).replace(".", ",")} su 5` : "Nessun voto");

function paint(value) {
  const full = h("span", { class: "full", "aria-hidden": "true" }, "★★★★★");
  full.style.width = `${(value || 0) * 20}%`;
  return h("span", { class: "star-row" }, h("span", { "aria-hidden": "true" }, "★★★★★"), full);
}

/** Voto da leggere */
export const stars = (value) => h("span", { class: "stars", role: "img", "aria-label": `Voto ${words(value)}` }, paint(value));

/** Voto da dare: si tocca la metà sinistra o destra di una stella, o si scorre col dito. */
export function starInput(value) {
  let v = value || null, full;
  const row = paint(v), text = h("span", { class: "muted" }), clear = h("button", { type: "button", onclick: () => set(null) }, "Togli");
  const slider = h("div", { class: "star-input", role: "slider", tabindex: 0, "aria-label": "Voto", "aria-valuemin": 0, "aria-valuemax": 5 }, row);
  function set(n) {
    v = n ? Math.min(5, Math.max(.5, n)) : null;
    full.style.width = `${(v || 0) * 20}%`;
    text.textContent = words(v);
    clear.hidden = !v;
    slider.setAttribute("aria-valuenow", v || 0);
    slider.setAttribute("aria-valuetext", words(v));
  }
  const point = (e) => { const r = row.getBoundingClientRect(); set(Math.max(1, Math.ceil((e.clientX - r.left) / r.width * 10)) / 2); };
  slider.onpointerdown = (e) => { slider.setPointerCapture(e.pointerId); point(e); };
  slider.onpointermove = (e) => { if (slider.hasPointerCapture(e.pointerId)) point(e); };
  slider.onkeydown = (e) => {
    const step = { ArrowRight: .5, ArrowUp: .5, ArrowLeft: -.5, ArrowDown: -.5 }[e.key];
    if (step) { e.preventDefault(); set((v || 0) + step); }
  };
  full = row.querySelector(".full");
  set(v);
  return { el: h("div", { class: "field" }, h("span", {}, "Voto"), h("div", { class: "star-line" }, slider, text, clear)), get value() { return v; } };
}
