import { h, api, dialog, field, addIcons, iconOf, paintShift } from "./util.js";

const COLORS = [["#0f766e", "Verde acqua"], ["#2459c4", "Blu"], ["#2e7d32", "Verde"], ["#6b4bc4", "Viola"],
  ["#b83c0b", "Arancione"], ["#434a94", "Indaco"], ["#be2f6b", "Rosa"], ["#51606f", "Grigio"]];
// Proposte pronte, visibili prima di cercare
const COMMON = ["🏥", "💼", "🏠", "💻", "📞", "🌙", "🏫", "📚", "🏋️", "🏃", "🧘", "🏊", "🦷", "💊", "👶", "🐶", "🐱", "🛒", "🧹", "🍽️", "☕", "🎉", "🎂", "❤️", "✈️", "🚗", "🏖️", "💇", "🎵", "⭐"];

export async function getLabels() {
  const out = await api("GET", "/api/labels");
  addIcons(out.icons);
  return out.labels;
}

/** Finestra per creare o modificare un'etichetta. onsaved riceve l'id (null se eliminata). */
export function editLabel(label, onsaved) {
  const v = { name: "", icon: "⭐", color: COLORS[1][0], ...label };
  let timer, turn = 0;
  const name = h("input", { type: "text", required: true, maxlength: 60, value: v.name, placeholder: "Es. Palestra", oninput: () => draw() });
  const preview = h("div", { class: "shift label-preview" });
  const colors = h("div", { class: "label-colors", role: "group", "aria-label": "Colore" });
  const grid = h("div", { class: "icon-grid", role: "group", "aria-label": "Icone" });
  const note = h("p", { class: "muted", role: "status" }, "Le più usate");
  const query = h("input", { type: "search", maxlength: 40, placeholder: "Cerca: palestra, dentista, cane…", "aria-label": "Cerca un'icona", enterkeyhint: "search",
    oninput: () => { clearTimeout(timer); timer = setTimeout(search, 500); },
    onkeydown: (e) => { if (e.key === "Enter") { e.preventDefault(); clearTimeout(timer); search(); } } });

  function draw() {
    paintShift(preview, v).replaceChildren(iconOf(v.icon), h("b", {}, name.value || "Nome etichetta"));
    for (const b of colors.children) b.setAttribute("aria-pressed", String(b.dataset.color === v.color));
    paintShift(grid, v);
    for (const b of grid.children) b.setAttribute("aria-pressed", String(b.dataset.icon === v.icon));
  }
  const show = (names) => {
    grid.replaceChildren(...names.map((n) => h("button", { type: "button", "data-icon": n, "aria-label": n.replace(/^.*:/, "").replaceAll("-", " "),
      onclick: () => { v.icon = n; draw(); } }, iconOf(n))));
    draw();
  };
  async function search() {
    const q = query.value.trim(), mine = ++turn;
    if (q.length < 2) { note.textContent = "Le più usate"; show(COMMON); return; }
    note.textContent = "Cerco…";
    try {
      const { icons } = await api("GET", `/api/icons?${new URLSearchParams({ q })}`);
      if (mine !== turn) return; // nel frattempo è partita un'altra ricerca
      addIcons(icons);
      const names = Object.keys(icons);
      note.textContent = names.length ? `${names.length} icone per «${q}»` : `Nessuna icona per «${q}». Prova con una parola più semplice.`;
      show(names);
    } catch (e) { if (mine === turn) note.textContent = e.message; }
  }

  colors.append(...COLORS.map(([c, t]) => {
    const b = h("button", { type: "button", "data-color": c, "aria-label": t, title: t, onclick: () => { v.color = c; draw(); } });
    return paintShift(b, { color: c });
  }));
  show(COMMON);
  dialog(label ? "Modifica etichetta" : "Nuova etichetta", [preview, field("Nome", name), colors, field("Icona", query), note, grid,
    label && h("p", { class: "muted" }, "La modifica vale anche per quello che hai già scritto. Se la elimini, impegni ed eventi restano.")],
  async () => {
    const out = await api(label ? "PUT" : "POST", `/api/labels${label ? `/${label.id}` : ""}`, { name: name.value, icon: v.icon, color: v.color });
    await onsaved(label ? label.id : out.id);
  }, label && (async () => { await api("DELETE", `/api/labels/${label.id}`); await onsaved(null); }));
}

/**
 * Scelta dell'etichetta. value() è l'id scelto. optional: si può non sceglierne nessuna.
 * onchange(id) a ogni scelta; onlabels(elenco) quando le etichette sono state create o modificate.
 */
export function labelPicker(labels, selected, { optional, onchange, onlabels } = {}) {
  const box = h("div", { class: "label-picker", role: "group", "aria-label": "Etichetta" });
  const keep = (e) => e.preventDefault(); // toccare un'etichetta non chiude la tastiera
  const pick = (id) => { selected = id; draw(); onchange?.(id); };
  const refresh = async (id) => { labels = await getLabels(); onlabels?.(labels); pick(id ?? (optional ? null : labels[0]?.id ?? null)); };
  const draw = () => {
    const current = labels.find((l) => l.id === selected);
    box.replaceChildren(...[...labels.map((l) => paintShift(h("button", { type: "button", "aria-pressed": String(l.id === selected), onpointerdown: keep, onmousedown: keep,
      onclick: () => pick(optional && l.id === selected ? null : l.id) }, iconOf(l.icon), l.name), l)),
    h("button", { type: "button", class: "new", onclick: () => editLabel(null, refresh) }, labels.length ? "+ Nuova" : "+ Crea la tua prima etichetta"),
    current && h("button", { type: "button", class: "new", onclick: () => editLabel(current, refresh) }, `Modifica «${current.name}»`)].filter(Boolean));
  };
  draw();
  return { box, value: () => selected };
}

/** Riquadro nelle impostazioni */
export function labelsCard(attempt) {
  const box = h("div", { class: "label-picker" });
  const load = () => attempt(async () => {
    const labels = await getLabels();
    box.replaceChildren(...labels.map((l) => paintShift(h("button", { "aria-label": `Modifica ${l.name}`, "aria-pressed": "true", onclick: () => editLabel(l, load) }, iconOf(l.icon), l.name), l)),
      h("button", { class: "new", onclick: () => editLabel(null, load) }, "+ Nuova etichetta"));
  });
  load();
  return h("section", { class: "card" }, h("h2", {}, "Le tue etichette"),
    h("p", { class: "muted" }, "Le trovi pronte quando aggiungi impegni, cose da fare ed eventi. Toccane una per cambiarla o eliminarla. Ognuno ha le proprie."), box);
}
