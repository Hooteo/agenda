import { h, api, attempt, fmt, money, parseMoney, field, select, dialog, checklist } from "./util.js";

const KINDS = { party: { name: "Festa", many: "Feste", icon: "🎉", sections: ["Da fare", "Invitati", "Menù e spesa"] },
  trip: { name: "Viaggio", many: "Viaggi", icon: "✈️", sections: ["Prenotazioni", "Da vedere", "Valigia"] } };
const when = (p) => [p.date_from, p.date_to].filter((d, i, a) => d && a.indexOf(d) === i).map((d) => fmt(d, { day: "numeric", month: "long", year: "numeric" })).join(" – ");

export function mount(root, me, param) {
  const page = h("div", { class: "page wide" });
  let plans = [], items = [];
  const load = () => attempt(async () => {
    [plans, items] = await Promise.all([api("GET", "/api/plans"), api("GET", "/api/plan-items")]);
    draw();
  });
  function edit(p, kind) {
    const title = h("input", { type: "text", required: true, maxlength: 300, value: p?.title || "" }), place = h("input", { type: "text", maxlength: 200, value: p?.place || "" });
    const type = select(Object.entries(KINDS).map(([k, v]) => [k, v.name]), p?.kind || kind || "party");
    const from = h("input", { type: "date", value: p?.date_from || "" }), to = h("input", { type: "date", value: p?.date_to || "" });
    const budget = h("input", { type: "text", inputmode: "decimal", placeholder: "0,00", value: p?.budget_cents ? (p.budget_cents / 100).toFixed(2).replace(".", ",") : "" });
    const notes = h("textarea", { rows: 4, maxlength: 2000, value: p?.notes || "" });
    dialog(p ? "Modifica" : "Nuova organizzazione", [field("Titolo", title), h("div", { class: "two" }, field("Tipo", type), field("Luogo", place)),
      h("div", { class: "two" }, field("Dal", from), field("Al", to)), field("Budget €", budget), field("Note", notes)], async () => {
      const cents = budget.value.trim() ? parseMoney(budget.value) : null;
      if (budget.value.trim() && !cents) throw new Error("Budget non valido");
      if (from.value && to.value && to.value < from.value) throw new Error("La data di fine viene prima dell'inizio");
      const res = await api(p ? "PUT" : "POST", `/api/plans${p ? `/${p.id}` : ""}`, { kind: type.value, title: title.value, place: place.value,
        date_from: from.value || null, date_to: to.value || null, budget_cents: cents, notes: notes.value });
      if (p) load(); else location.hash = `feste-viaggi/${res.id}`;
    }, p && (async () => { await api("DELETE", `/api/plans/${p.id}`); location.hash = "feste-viaggi"; }));
  }
  function draw() {
    const p = plans.find((x) => String(x.id) === param);
    if (p) {
      const kind = KINDS[p.kind];
      page.replaceChildren(h("section", { class: "card" }, h("h2", {}, `${kind.icon} ${p.title}`),
        h("p", { class: "muted" }, [when(p), p.place, p.budget_cents && `budget ${money(p.budget_cents)}`].filter(Boolean).join(" · ") || "Data e luogo da decidere"),
        p.notes && h("p", { class: "pre" }, p.notes),
        h("div", { class: "actions" }, h("a", { class: "button center", href: "#feste-viaggi" }, "‹ Tutte"), h("button", { onclick: () => edit(p) }, "Modifica"))),
      h("div", { class: "library" }, kind.sections.map((section) => h("section", { class: "card" }, h("h2", {}, section),
        h("div", { class: "fill" }, checklist(items.filter((i) => i.plan_id === p.id && i.section === section), "Aggiungi",
          (id, v) => api(id ? "PUT" : "POST", `/api/plan-items${id ? `/${id}` : ""}`, { plan_id: p.id, section, ...v }, { keepalive: true }),
          (id) => api("DELETE", `/api/plan-items/${id}`)))))));
      return;
    }
    page.replaceChildren(h("div", { class: "pair" }, Object.entries(KINDS).map(([k, kind]) => {
      const some = plans.filter((x) => x.kind === k).sort((a, b) => (a.date_from || "9").localeCompare(b.date_from || "9"));
      return h("section", { class: "card" }, h("h2", {}, `${kind.icon} ${kind.many}`),
        some.length ? h("div", { class: "rows" }, some.map((x) => {
          const mine = items.filter((i) => i.plan_id === x.id);
          return h("a", { class: "row", href: `#feste-viaggi/${x.id}` }, h("span", { class: "grow" }, h("b", {}, x.title), h("span", { class: "muted sub" }, [when(x), x.place].filter(Boolean).join(" · "))),
            mine.length > 0 && h("span", { class: "muted" }, `${mine.filter((i) => i.done).length}/${mine.length}`));
        })) : h("p", { class: "muted" }, k === "party" ? "Compleanni, cene, ricorrenze da organizzare." : "Le prossime partenze, anche solo sognate."),
        h("button", { onclick: () => edit(null, k) }, k === "party" ? "Nuova festa" : "Nuovo viaggio"));
    })));
  }
  root.replaceChildren(h("header", { class: "bar" }, h("h1", {}, "Feste e viaggi")), page);
  load();
}
