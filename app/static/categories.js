import { h, api, attempt, dialog, field, select } from "./util.js";

const NEW = "+";

/** Ricarica l'elenco dal server: "me" è lo stesso oggetto usato da tutte le pagine. */
async function refresh(me) {
  const { categories, own_categories } = await api("GET", "/api/me");
  Object.assign(me, { categories, own_categories });
}

/** Finestra per creare o rinominare una categoria. */
function editCategory(me, category, ondone) {
  const name = h("input", { type: "text", required: true, maxlength: 40, value: category?.name || "", placeholder: "Es. Animali, Regali, Figli" });
  const done = async () => { await refresh(me); await ondone(name.value.trim()); };
  return dialog(category ? "Modifica categoria" : "Nuova categoria di spesa", [field("Nome", name),
    category && h("p", { class: "muted" }, "Il nuovo nome vale anche per le spese già scritte. Se la elimini, quelle spese restano con il nome che hanno.")],
  async () => { await api(category ? "PUT" : "POST", `/api/categories${category ? `/${category.id}` : ""}`, { name: name.value }); await done(); },
  category && (async () => { await api("DELETE", `/api/categories/${category.id}`); await done(); }));
}

/** Menu delle categorie, con l'ultima riga per crearne una senza lasciare quello che si sta scrivendo. */
export function categorySelect(me, value, props) {
  let current = value;
  const list = () => [...new Set([...me.categories, ...(value ? [value] : [])])];
  if (!current) current = me.categories.includes(localStorage.lastCategory) ? localStorage.lastCategory : me.categories[0];
  const fill = () => {
    el.replaceChildren(...list().map((c) => h("option", { value: c }, c)), h("option", { value: NEW }, "+ Nuova categoria…"));
    el.value = current;
  };
  const el = select([], "", { ...props, onchange: () => {
    if (el.value !== NEW) { current = el.value; return; }
    el.value = current;
    editCategory(me, null, (name) => { current = me.categories.find((c) => c.toLowerCase() === name.toLowerCase()) || current; fill(); });
  } });
  fill();
  return el;
}

/** Riquadro nelle impostazioni */
export function categoriesCard(me) {
  const box = h("div", { class: "label-picker" });
  const draw = () => box.replaceChildren(
    ...me.own_categories.map((c) => h("button", { "aria-label": `Modifica ${c.name}`, onclick: () => editCategory(me, c, draw) }, c.name)),
    h("button", { class: "new", onclick: () => editCategory(me, null, draw) }, "+ Nuova categoria"));
  draw();
  attempt(async () => { await refresh(me); draw(); });
  return h("section", { class: "card" }, h("h2", {}, "Le tue categorie di spesa"),
    h("p", { class: "muted" }, "Si aggiungono a quelle già pronte. Toccane una per rinominarla o eliminarla. Ognuno ha le proprie."), box);
}
