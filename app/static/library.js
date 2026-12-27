import { h, api, attempt, today, fmt, field, select, dialog, tick } from "./util.js";
import { stars, starInput } from "./stars.js";

const TYPES = [["film", "Film"], ["serie", "Serie TV"], ["libro", "Libri"]];
const ONE = { film: "Film", serie: "Serie TV", libro: "Libro" };
const statuses = (type) => type === "libro" ? [["todo", "Da leggere"], ["doing", "Sto leggendo"], ["done", "Letto"]]
  : [["todo", "Da vedere"], ["doing", "Sto guardando"], ["done", type === "serie" ? "Vista" : "Visto"]];

export function mount(root) {
  let items = [], type = "", text = "";
  const list = h("div", { class: "library" }), chips = h("div", { class: "group" });
  const load = () => attempt(async () => { items = await api("GET", "/api/media"); draw(); });

  function edit(x) {
    const el = { title: h("input", { type: "text", required: true, maxlength: 300, autocomplete: "off", value: x?.title || "" }),
      type: select(Object.entries(ONE), x?.type || (type !== "fav" && type) || "film"),
      creator: h("input", { type: "text", maxlength: 200, value: x?.creator || "" }),
      status: h("select", {}), rating: starInput(x?.rating),
      season: h("input", { type: "number", min: 0, max: 999, inputmode: "numeric", value: x?.season ?? "" }),
      episode: h("input", { type: "number", min: 0, max: 9999, inputmode: "numeric", value: x?.episode ?? "" }),
      finished_on: h("input", { type: "date", value: x?.finished_on || "" }),
      favorite: h("input", { type: "checkbox", checked: !!x?.favorite }),
      notes: h("textarea", { rows: 3, maxlength: 2000, value: x?.notes || "" }) };
    const series = h("div", { class: "two" }, field("Stagione", el.season), field("Episodio", el.episode));
    const finished = field("Finito il", el.finished_on), who = field("", el.creator);
    const sync = () => {
      const current = el.status.value || x?.status || "todo";
      el.status.replaceChildren(...statuses(el.type.value).map(([v, t]) => h("option", { value: v }, t)));
      el.status.value = current;
      series.hidden = el.type.value !== "serie";
      finished.hidden = current !== "done";
      who.firstChild.textContent = el.type.value === "libro" ? "Autore" : el.type.value === "film" ? "Regista" : "Ideatore o piattaforma";
    };
    // Suggerimenti mentre si scrive il titolo
    const found = h("div", { class: "found" }), note = h("p", { class: "muted", role: "status" });
    let timer, turn = 0;
    const say = (t, some = []) => { note.textContent = t; note.hidden = !t; found.replaceChildren(...some); };
    const choose = (r) => { turn++; el.title.value = r.title; if (r.creator) el.creator.value = r.creator; say(""); };
    async function look() {
      const q = el.title.value.trim(), mine = ++turn;
      if (q.length < 2) return say("");
      say("Cerco…");
      try {
        const some = await api("GET", `/api/media/search?${new URLSearchParams({ type: el.type.value, q: q.slice(0, 100) })}`);
        if (mine !== turn) return; // nel frattempo il titolo è cambiato
        say(some.length ? "Tocca quello giusto, oppure continua a scrivere." : "Nessun risultato: puoi scrivere tu il titolo.",
          some.map((r) => h("button", { type: "button", onclick: () => choose(r) }, h("b", {}, r.title),
            h("span", { class: "muted sub" }, r.about || [r.creator, r.year].filter(Boolean).join(" · ")))));
      } catch (e) { if (mine === turn) say(e.message); }
    }
    say("");
    el.title.oninput = () => { clearTimeout(timer); turn++; timer = setTimeout(look, 600); };
    el.type.onchange = () => { sync(); if (!x && el.title.value) look(); };
    el.status.onchange = () => { if (el.status.value === "done" && !el.finished_on.value) el.finished_on.value = today(); sync(); };
    sync();
    const n = (i) => (i.value === "" ? null : +i.value);
    dialog(x ? "Modifica" : "Aggiungi alla libreria",
      [h("div", { class: "two" }, field("Tipo", el.type), field("Stato", el.status)), field("Titolo", el.title), note, found, who, series,
        el.rating.el, finished, tick("Tra i preferiti", el.favorite), field("Note", el.notes)],
      async () => {
        const serie = el.type.value === "serie";
        await api(x ? "PUT" : "POST", `/api/media${x ? `/${x.id}` : ""}`, { title: el.title.value, type: el.type.value, creator: el.creator.value,
          status: el.status.value, rating: el.rating.value, favorite: el.favorite.checked, season: serie ? n(el.season) : null, episode: serie ? n(el.episode) : null,
          finished_on: el.status.value === "done" ? el.finished_on.value || null : null, notes: el.notes.value });
        load();
      }, x && (async () => { await api("DELETE", `/api/media/${x.id}`); load(); }));
  }

  function draw() {
    chips.replaceChildren(...[["", "Tutti"], ...TYPES, ["fav", "♥ Preferiti"]].map(([v, t]) => h("button", { "aria-pressed": String(type === v), onclick: () => { type = v; draw(); } }, t)));
    const shown = items.filter((x) => (!type || x.type === type || (type === "fav" && x.favorite)) && `${x.title} ${x.creator}`.toLowerCase().includes(text));
    const groups = [["doing", "In corso"], ["todo", "Da iniziare"], ["done", "Finiti"]];
    list.replaceChildren(...groups.map(([st, label]) => {
      const some = shown.filter((x) => x.status === st);
      return h("section", { class: "card" }, h("h2", {}, label, h("span", { class: "muted" }, ` ${some.length}`)),
        some.length ? h("div", { class: "rows" }, some.map((x) => h("button", { class: "row", onclick: () => edit(x) },
          h("span", { class: "grow" }, h("b", {}, x.title), h("span", { class: "muted sub" }, [ONE[x.type], x.creator,
            x.season != null && `stagione ${x.season}`, x.episode != null && `episodio ${x.episode}`,
            x.finished_on && fmt(x.finished_on, { day: "numeric", month: "short", year: "numeric" })].filter(Boolean).join(" · ")),
            x.notes && h("span", { class: "sub" }, x.notes)),
          x.favorite ? h("span", { class: "stars", "aria-label": "Preferito" }, "♥") : null,
          x.rating && stars(x.rating))))
          : h("p", { class: "muted" }, "Niente qui."));
    }));
  }

  root.replaceChildren(h("header", { class: "bar" }, h("h1", {}, "Film, serie e libri"), chips,
    h("input", { type: "search", placeholder: "Cerca", "aria-label": "Cerca nella libreria", oninput: (e) => { text = e.target.value.trim().toLowerCase(); draw(); } }),
    h("button", { class: "primary", onclick: () => edit() }, "Aggiungi")), h("div", { class: "page wide" }, list));
  load();
}
