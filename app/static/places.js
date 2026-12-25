import { h, api, attempt, field, select, dialog, tick } from "./util.js";

const KINDS = [["ristorante", "Ristorante"], ["bar", "Bar o locale"], ["spiaggia", "Spiaggia"], ["altro", "Altro"]];
const FILTERS = [["", "Tutti", () => true], ["todo", "Da provare", (x) => !x.visited], ["fav", "♥ Preferiti", (x) => x.favorite], ["summer", "☀ Estate", (x) => x.summer]];

export function mount(root) {
  let items = [], filter = "";
  const chips = h("div", { class: "group" }), list = h("div", { class: "card" });
  const load = () => attempt(async () => { items = await api("GET", "/api/places"); draw(); });
  function edit(x) {
    const name = h("input", { type: "text", required: true, maxlength: 300, value: x?.name || "" }), city = h("input", { type: "text", maxlength: 200, value: x?.city || "" });
    const kind = select(KINDS, x?.kind || "ristorante"), notes = h("textarea", { rows: 3, maxlength: 2000, value: x?.notes || "" });
    const box = (on) => h("input", { type: "checkbox", checked: !!on });
    const visited = box(x?.visited), favorite = box(x?.favorite), summer = box(x ? x.summer : filter === "summer");
    dialog(x ? "Modifica locale" : "Nuovo locale", [field("Nome", name), h("div", { class: "two" }, field("Tipo", kind), field("Città o zona", city)),
      tick("Già provato", visited), tick("Tra i preferiti", favorite), tick("Per l'estate", summer), field("Note", notes)], async () => {
      await api(x ? "PUT" : "POST", `/api/places${x ? `/${x.id}` : ""}`, { name: name.value, city: city.value, kind: kind.value, notes: notes.value,
        visited: visited.checked, favorite: favorite.checked, summer: summer.checked });
      load();
    }, x && (async () => { await api("DELETE", `/api/places/${x.id}`); load(); }));
  }
  function draw() {
    chips.replaceChildren(...FILTERS.map(([k, t]) => h("button", { "aria-pressed": String(filter === k), onclick: () => { filter = k; draw(); } }, t)));
    const shown = items.filter(FILTERS.find(([k]) => k === filter)[2]).sort((a, b) => a.name.localeCompare(b.name, "it"));
    list.replaceChildren(shown.length ? h("div", { class: "rows" }, shown.map((x) => h("button", { class: "row", onclick: () => edit(x) },
      h("span", { class: "grow" }, h("b", {}, x.name), h("span", { class: "muted sub" }, [KINDS.find(([k]) => k === x.kind)[1], x.city, x.visited ? "provato" : "da provare"].filter(Boolean).join(" · ")),
        x.notes && h("span", { class: "sub" }, x.notes)),
      x.summer ? h("span", { "aria-label": "Per l'estate" }, "☀") : null, x.favorite ? h("span", { class: "stars", "aria-label": "Preferito" }, "♥") : null)))
      : h("p", { class: "muted" }, items.length ? "Nessun locale con questo filtro." : "Aggiungi i posti che ami o che vuoi provare."));
  }
  root.replaceChildren(h("header", { class: "bar" }, h("h1", {}, "Locali e ristoranti"), chips, h("button", { class: "primary", onclick: () => edit() }, "Aggiungi")), h("div", { class: "page" }, list));
  load();
}
