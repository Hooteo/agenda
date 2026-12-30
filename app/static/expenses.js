import { h, api, attempt, toast, today, fmt, money, moneyShort, parseMoney, monthNav, field, select, dialog, daysIn, ask } from "./util.js";
import { spendChart } from "./charts.js";
import { categorySelect } from "./categories.js";
import { turn } from "./diary.js";

export function mount(root, me, param) {
  let month = /^\d{4}-\d\d$/.test(param || "") ? param : today().slice(0, 7), seq = 0;
  const load = () => attempt(async () => {
    const id = ++seq, data = await api("GET", `/api/expenses?month=${month}`);
    if (id === seq) draw(data);
  });
  const go = (m) => turn((m > month) - (m < month), () => { month = m; load(); });

  const cents = (input) => {
    const v = parseMoney(input.value);
    if (!v) throw new Error("Scrivi un importo valido, ad esempio 12,50");
    return v;
  };
  const moneyInput = (value) => h("input", { type: "text", inputmode: "decimal", placeholder: "0,00", value: value ? (value / 100).toFixed(2).replace(".", ",") : "" });

  function addForm() {
    const day = month === today().slice(0, 7) ? today() : `${month}-01`;
    const amount = moneyInput(), date = h("input", { type: "date", value: day, required: true });
    const cat = categorySelect(me), note = h("input", { type: "text", maxlength: 200 });
    const monthly = h("input", { type: "checkbox" });
    return h("form", { class: "card inline-form", onsubmit: (e) => {
      e.preventDefault();
      attempt(async () => {
        const body = { amount_cents: cents(amount), category: cat.value, note: note.value.trim() };
        localStorage.lastCategory = cat.value;
        if (monthly.checked) {
          await api("POST", "/api/recurring", { ...body, day: +date.value.slice(8) });
          toast(`Spesa fissa salvata: ogni mese, il giorno ${+date.value.slice(8)}`);
        } else await api("POST", "/api/expenses", { ...body, date: date.value });
        load();
      });
    } }, field("Importo €", amount), field("Categoria", cat), field("Giorno", date), field("Nota", note),
      h("label", { class: "check-label" }, monthly, " Ogni mese"), h("button", { class: "primary" }, "Aggiungi spesa"));
  }

  function editExpense(x) {
    const amount = moneyInput(x.amount_cents), date = h("input", { type: "date", value: x.date, required: true });
    const cat = categorySelect(me, x.category), note = h("input", { type: "text", maxlength: 200, value: x.note });
    dialog("Modifica spesa", [field("Importo €", amount), field("Categoria", cat), field("Giorno", date), field("Nota", note)],
      async () => { await api("PUT", `/api/expenses/${x.id}`, { amount_cents: cents(amount), category: cat.value, date: date.value, note: note.value.trim() }); load(); },
      async () => { await api("DELETE", `/api/expenses/${x.id}`); load(); });
  }

  function editBudget(category, value) {
    const amount = moneyInput(value);
    dialog(`Budget per ${category}`, [field("Importo al mese €", amount), h("p", { class: "muted" }, "Lascia vuoto per togliere il budget.")],
      async () => { await api("PUT", "/api/budgets", { category, amount_cents: amount.value.trim() ? cents(amount) : 0 }); load(); });
  }

  function draw({ items, prev_total, budgets, recurring }) {
    const total = items.reduce((t, x) => t + x.amount_cents, 0), byDay = {}, byCat = {};
    for (const x of items) {
      byDay[x.date] = (byDay[x.date] || 0) + x.amount_cents;
      byCat[x.category] = (byCat[x.category] || 0) + x.amount_cents;
    }
    const budget = Object.values(budgets).reduce((a, b) => a + b, 0), diff = total - prev_total;
    const days = month === today().slice(0, 7) ? +today().slice(8) : daysIn(month);
    // Comprende le categorie eliminate che hanno ancora spese nel mese.
    const rows = [...new Set([...me.categories, ...Object.keys(byCat)])].filter((c) => byCat[c] || budgets[c]).sort((a, b) => (byCat[b] || 0) - (byCat[a] || 0));
    const top = Math.max(...Object.values(byCat), 1);
    const unused = me.categories.filter((c) => !rows.includes(c));

    root.replaceChildren(monthNav(month, go), h("div", { class: "page" },
      addForm(),
      h("div", { class: "stats" },
        stat("Totale del mese", money(total), prev_total ? `${diff > 0 ? "+" : diff < 0 ? "−" : ""}${money(Math.abs(diff))} sul mese precedente intero` : "Nessuna spesa nel mese precedente"),
        stat("Media al giorno", money(total / days), `su ${days} giorni`),
        budget > 0 && stat("Budget complessivo", money(budget), "somma dei budget per categoria")),
      h("section", { class: "card" }, h("h2", {}, "Giorno per giorno"),
        items.length ? spendChart(month, byDay) : h("p", { class: "muted" }, "Ancora nessuna spesa in questo mese.")),
      h("section", { class: "card" }, h("h2", {}, "Per categoria"),
        h("div", { class: "cats" }, rows.map((c) => {
          const v = byCat[c] || 0, b = budgets[c], over = b && v > b;
          const fill = h("i", { class: over ? "over" : "" });
          fill.style.width = `${Math.min(100, (v / (b || top)) * 100)}%`;
          const gone = !me.categories.includes(c);
          return h("button", { class: "cat", disabled: gone, onclick: () => editBudget(c, b), "aria-label": `${c}: ${money(v)}${b ? ` su ${money(b)}` : ""}. Modifica budget` },
            h("span", {}, c), h("span", { class: `track${b ? " has-budget" : ""}` }, fill), h("b", {}, money(v)),
            h("span", { class: "muted" }, over ? `⚠ ${money(v - b)} oltre` : b ? `restano ${money(b - v)}` : gone ? "eliminata" : "imposta budget"));
        })),
        unused.length > 0 && select([["", "Imposta un budget per…"], ...unused.map((c) => [c, c])], "", { "aria-label": "Imposta un budget",
          onchange: (e) => { if (e.target.value) editBudget(e.target.value); e.target.value = ""; } })),
      h("section", { class: "card" }, h("h2", {}, "Tutte le spese"),
        items.length ? h("div", { class: "rows" }, items.map((x) => h("button", { class: "row", onclick: () => editExpense(x) },
          h("span", { class: "muted when" }, fmt(x.date, { weekday: "short", day: "numeric" })),
          h("span", { class: "grow" }, x.category, x.note && h("span", { class: "muted" }, ` · ${x.note}`)), h("b", {}, money(x.amount_cents)))))
          : h("p", { class: "muted" }, "Le spese aggiunte qui o dal calendario compariranno in questo elenco.")),
      recurring.length > 0 && h("section", { class: "card" }, h("h2", {}, "Spese fisse"),
        h("div", { class: "rows" }, recurring.map((x) => h("div", { class: "row" },
          h("span", { class: "muted when" }, `il ${x.day}`),
          h("span", { class: "grow" }, x.category, x.note && h("span", { class: "muted" }, ` · ${x.note}`)), h("b", {}, moneyShort(x.amount_cents)),
          h("button", { class: "danger", onclick: async () => await ask("Interrompere questa spesa fissa? Quelle già registrate restano.", "Interrompi") &&
            attempt(async () => { await api("DELETE", `/api/recurring/${x.id}`); load(); }) }, "Interrompi")))))));
  }
  root.replaceChildren(monthNav(month, go));
  load();
}

export const stat = (label, value, note) => h("div", { class: "card stat" }, h("span", {}, label), h("strong", {}, value), h("span", { class: "muted" }, note));
