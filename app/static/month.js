import { h, api, attempt, toast, today, fmt, money, monthNav, pageField, upload, daysIn, paintShift, iconOf, tagOf, getCalendar, MOODS, ask } from "./util.js";
import { moodChart } from "./charts.js";
import { goalList } from "./goals.js";
import { stat } from "./expenses.js";

const num = (v) => v.toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function mount(root, me, param) {
  const month = /^\d{4}-\d\d$/.test(param || "") ? param : today().slice(0, 7);
  const head = monthNav(month, (m) => { location.hash = `mese/${m}`; });
  let gone = false;

  /** File del mese: scheda di allenamento o dieta */
  function monthFiles(kind, name) {
    const box = h("div", { class: "fill" });
    const load = async () => {
      const files = await api("GET", `/api/files?month=${month}&kind=${kind}`);
      const input = h("input", { type: "file", accept: "application/pdf,image/jpeg,image/png,image/webp", hidden: true, onchange: () => attempt(async () => {
        if (!input.files[0]) return;
        toast("Caricamento in corso…");
        await upload(input.files[0], month, kind);
        toast(`Caricata: ${name}`);
        load();
      }) });
      box.replaceChildren(...files.map((f) => h("div", { class: "workout" },
        f.mime.startsWith("image/") && h("a", { href: `/api/files/${f.id}`, target: "_blank" }, h("img", { src: `/api/files/${f.id}`, alt: f.name })),
        h("div", { class: "row" }, h("a", { class: "grow", href: `/api/files/${f.id}`, target: "_blank" }, f.name),
          h("button", { class: "danger", onclick: async () => await ask(`Eliminare «${f.name}»?`) && attempt(async () => {
            // Anche dopo un errore si rilegge l'elenco: il file potrebbe essere già stato eliminato.
            try { await api("DELETE", `/api/files/${f.id}`); } finally { attempt(load); }
          }) }, "Elimina")))),
      input, h("button", { onclick: () => input.click() }, `Carica ${files.length ? "un'altra " : ""}${name} (PDF o foto)`));
    };
    attempt(load);
    return box;
  }

  /** Eventi, impegni e cose da fare, giorno per giorno */
  function agenda({ entries, shifts }) {
    const days = [...new Set([...entries, ...shifts].map((x) => x.date))].sort();
    if (!days.length) return h("p", { class: "muted" }, "Nessun impegno in questo mese. Scrivili nel calendario o nella pagina del giorno.");
    return h("div", { class: "rows month-list" }, days.map((d) => h("a", { class: `row${d === today() ? " now" : ""}`, href: `#giorno/${d}` },
      h("span", { class: "when" }, fmt(d, { weekday: "short", day: "numeric" })),
      h("span", { class: "chips" },
        shifts.filter((s) => s.date === d).map((s) => paintShift(h("span", { class: "chip on" }, iconOf(s.icon), ` ${s.label} ${s.start}–${s.end}${s.note ? ` · ${s.note}` : ""}`), s)),
        entries.filter((e) => e.date === d).map((e) => tagged(e, h("span", { class: `chip c-none${e.shared ? " shared" : ""}${e.done ? " done" : ""}` },
          e.kind === "todo" && (e.done ? "✓ " : "○ "), e.time && h("b", {}, `${e.time} `), e.title, e.note && ` · ${e.note}`)))))));
  }
  const tagged = (e, el) => { const tag = tagOf(el, e); if (tag) el.prepend(tag); return el; };

  attempt(async () => {
    const [page, exp, mood, cal] = await Promise.all([api("GET", `/api/pages/${month}`), api("GET", `/api/expenses?month=${month}`), api("GET", `/api/moods?month=${month}`),
      getCalendar(`${month}-01`, `${month}-${daysIn(month)}`)]);
    if (gone) return;
    const total = exp.items.reduce((t, x) => t + x.amount_cents, 0), byCat = {};
    for (const x of exp.items) byCat[x.category] = (byCat[x.category] || 0) + x.amount_cents;
    const avg = mood.items.length ? mood.items.reduce((t, m) => t + m.score, 0) / mood.items.length : null;
    root.replaceChildren(head, h("div", { class: "page wide" },
      h("div", { class: "stats" },
        stat("Spese del mese", money(total), `mese precedente: ${money(exp.prev_total)}`),
        stat("Umore medio", avg ? `${num(avg)} su 5` : "–", mood.prev_avg ? `mese precedente: ${num(mood.prev_avg)}` : "nessun confronto col mese precedente"),
        stat("Giorni con umore segnato", String(mood.items.length), `giorni buoni (4 o 5): ${mood.items.filter((m) => m.score > 3).length}`)),
      h("section", { class: "card" }, h("h2", {}, "Impegni, eventi e cose da fare"), agenda(cal)),
      h("div", { class: "pair" },
        h("section", { class: "card" }, h("h2", {}, "Obiettivi del mese"), goalList(month, "", "Nuovo obiettivo")),
        h("section", { class: "card" }, h("h2", {}, "Cose preferite del mese"), pageField("textarea", month, "favorites", page.favorites, { rows: 6, "aria-label": "Cose preferite del mese", placeholder: "Un momento, una canzone, un piatto…" }))),
      h("section", { class: "card" }, h("h2", {}, "Andamento dell'umore"),
        mood.items.length ? [moodChart(month, mood.items),
          h("details", { class: "fill" }, h("summary", {}, "Vedi giorno per giorno"), h("div", { class: "rows" }, mood.items.map((m) => h("div", { class: "row" },
            h("span", { class: "muted when" }, fmt(m.date, { weekday: "short", day: "numeric" })), h("span", {}, MOODS[m.score][0]),
            h("span", { class: "grow" }, MOODS[m.score][1], m.note && h("span", { class: "muted" }, ` · ${m.note}`))))))]
          : h("p", { class: "muted" }, "Segna l'umore dal calendario o dalla pagina del giorno: qui comparirà il grafico.")),
      h("section", { class: "card" }, h("h2", {}, "Spese"),
        exp.items.length ? [
          h("p", {}, Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([c, v], i) => [i > 0 && " · ", `${c} `, h("b", {}, money(v))])),
          h("div", { class: "rows scroll" }, exp.items.map((x) => h("div", { class: "row" },
            h("span", { class: "muted when" }, fmt(x.date, { weekday: "short", day: "numeric" })),
            h("span", { class: "grow" }, x.category, x.note && h("span", { class: "muted" }, ` · ${x.note}`)), h("b", {}, money(x.amount_cents)))))]
          : h("p", { class: "muted" }, "Nessuna spesa in questo mese."),
        h("a", { href: `#spese/${month}` }, "Aggiungi o modifica le spese")),
      h("div", { class: "pair" },
        h("section", { class: "card" }, h("h2", {}, "Scheda di allenamento"), monthFiles("workout", "scheda")),
        h("section", { class: "card" }, h("h2", {}, "Dieta"), monthFiles("diet", "dieta"))),
      h("section", { class: "card" }, h("h2", {}, "Oroscopo del mese"), pageField("textarea", month, "horoscope", page.horoscope, { rows: 8, "aria-label": "Oroscopo del mese", placeholder: "Scrivi o incolla qui l'oroscopo del mese" }))));
  });
  root.replaceChildren(head);
  return () => { gone = true; };
}
