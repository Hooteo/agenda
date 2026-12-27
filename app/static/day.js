import { h, api, attempt, toast, today, addDays, dayName, money, autosave, pageField, savePage, dialog, field, select, tick, paintShift, iconOf, tagOf, noteOf, getCalendar, MOODS } from "./util.js";
import { getLabels, labelPicker } from "./labels.js";
import { noteField, recurSelect } from "./notes.js";
import { phraseFor } from "./phrases.js";

const GLASS = 250, GLASSES = 10;
const hour = (t) => +t.slice(0, 2);

export function mount(root, me, param) {
  const day = /^\d{4}-\d\d-\d\d$/.test(param || "") ? param : today();
  const go = (d) => { location.hash = `giorno/${d}`; };
  const slots = new Map(), untimed = h("div", { class: "slot-items" }), hours = h("div", { class: "hours" });
  const shiftBox = h("div", { class: "shifts" });
  let data;

  const load = () => attempt(async () => {
    data = await getCalendar(day, day);
    drawHours();
  });

  // ---- colonna degli orari: ogni riga ha già il suo campo, si scrive direttamente lì
  function slot(h24) {
    const items = h("div", { class: "slot-items" });
    const label = `${String(h24).padStart(2, "0")}:00`;
    const input = h("input", { type: "text", maxlength: 290, "aria-label": `Scrivi alle ${label}`, placeholder: "Scrivi…", enterkeyhint: "done" });
    addWriter(input, (text) => (/^(ore\s+)?\d{1,2}[:.]\d\d\s/i.test(text) ? text : `${label} ${text}`));
    const row = h("div", { class: "slot" }, h("span", { class: "hour" }, label), h("div", { class: "slot-body" }, items, input));
    slots.set(h24, { row, items });
    return row;
  }
  function addWriter(input, toText, extra, onsaved) {
    const send = async () => {
      const text = input.value.trim();
      if (!text) return;
      input.value = "";
      try {
        await api("POST", "/api/entries", { text: toText(text), date: day, kind: "event", ...extra?.() }, { keepalive: true });
      } catch (e) { input.value = text; toast(`Non salvato: ${e.message}`); return; }
      onsaved?.();
      load();
    };
    // Negli orari salva anche passando a un altro campo. Dove si sceglie il tipo no: prima va potuto scegliere.
    if (!extra) input.addEventListener("change", send);
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") send(); });
    writers.push(send);
    return send;
  }
  const writers = [];

  function drawHours() {
    const used = [...data.entries.filter((e) => e.time).map((e) => hour(e.time)), ...data.shifts.map((s) => hour(s.start))];
    const from = Math.min(7, ...used), to = Math.max(21, ...used);
    for (let i = 0; i < 24; i++) {
      // Le righe restano le stesse, così il campo in cui si scrive non perde il cursore.
      if (!slots.has(i)) hours.append(slot(i));
      const { row, items } = slots.get(i);
      row.hidden = i < from || i > to;
      const shift = data.shifts.find((s) => { const a = hour(s.start), b = hour(s.end) + (s.end.endsWith(":00") ? 0 : 1); return s.end > s.start ? i >= a && i < b : i >= a; });
      row.classList.toggle("on-shift", !!shift);
      if (shift) paintShift(row, shift);
      items.replaceChildren(...data.shifts.filter((s) => hour(s.start) === i).map((s) => paintShift(h("button", { class: "shift-line", onclick: () => editShift(s) },
        h("b", {}, iconOf(s.icon), ` ${s.label}`, s.note && h("small", { class: "note-line" }, s.note)), h("span", {}, `${s.start}–${s.end}`)), s)),
      ...data.entries.filter((e) => e.time && hour(e.time) === i).map(entry));
    }
    untimed.replaceChildren(...data.entries.filter((e) => !e.time).map(entry));
    shiftBox.replaceChildren(...data.shifts.map((s) => paintShift(h("button", { class: "shift", onclick: () => editShift(s) },
      iconOf(s.icon), h("span", {}, h("b", {}, s.label), ` ${s.start}–${s.end}`, s.note && ` · ${s.note}`)), s)),
      h("button", { onclick: () => editShift() }, data.shifts.length ? "+ Altro turno" : "+ Aggiungi turno"));
  }
  function entry(e) {
    const row = h("div", { class: `entry c-none${e.shared ? " shared" : ""}${e.done ? " done" : ""}` },
      e.kind === "todo" && h("button", { class: "check", role: "checkbox", "aria-checked": String(e.done), "aria-label": `Fatto: ${e.title}`,
        onclick: () => attempt(async () => { await api("PATCH", `/api/entries/${e.id}`, { done: !e.done, occurrence: day }); load(); }) }),
      h("button", { class: "text", onclick: () => editEntry(e) }, e.time && h("time", {}, e.time), e.title, e.recur !== "none" && " ↻"));
    const tag = tagOf(row, e);
    if (tag) row.querySelector(".text").prepend(tag);
    noteOf(row, e);
    return row;
  }
  const editEntry = (e) => attempt(async () => {
    const label = labelPicker(await getLabels(), e.label_id, { optional: true, onlabels: load, onchange: () => note.refresh() });
    const text = h("input", { type: "text", required: true, maxlength: 300, value: (e.time ? `${e.time} ` : "") + e.title, oninput: () => note.refresh() });
    const note = noteField(e.note, { about: () => ({ title: text.value, label_id: label.value() }) });
    const until = h("input", { type: "date", min: day, value: e.recur_until || "" }), noteAll = h("input", { type: "checkbox" });
    const recur = recurSelect(e.recur, { onchange: () => sync() }), untilField = field("Fino al (facoltativo)", until), all = tick("Stessa nota in tutte le ripetizioni", noteAll);
    const sync = () => { untilField.hidden = all.hidden = recur.value === "none"; };
    sync();
    note.refresh();
    const kind = select([["event", "Impegno"], ["todo", "Cosa da fare"]], e.kind), date = h("input", { type: "date", required: true, value: day });
    const shared = h("input", { type: "checkbox", checked: e.shared, disabled: !e.mine });
    const repeats = e.recur !== "none";
    dialog("Modifica voce", [field("Testo", text), note.el, h("div", { class: "two" }, field("Tipo", kind), field("Giorno", date)), h("div", { class: "two" }, field("Si ripete", recur), untilField), all, tick("Condiviso con tutti", shared), label.box,
      repeats && h("p", { class: "muted" }, "Il testo cambia in tutte le ripetizioni; nota, giorno ed eliminazione valgono solo per questa.")],
    async () => {
      const repeat = recur.value !== "none", extra = note.input.value.trim(), end = repeat ? until.value || null : null;
      await api("PATCH", `/api/entries/${e.id}`, { ...(recur.value !== e.recur && { recur: recur.value }), ...(repeat && end !== e.recur_until && { recur_until: end }),
        ...(extra !== e.note && { note: extra }), ...(repeat && noteAll.checked && { note: extra, note_all: true }), text: text.value, kind: kind.value, date: date.value, ...(e.mine && { shared: shared.checked }), ...(label.value() !== e.label_id && { label_id: label.value() }), occurrence: day });
      load();
    }, async () => { await api("DELETE", `/api/entries/${e.id}${repeats ? `?occurrence=${day}` : ""}`); load(); });
  });
  const editShift = (s) => attempt(async () => {
    const labels = await getLabels();
    const last = JSON.parse(localStorage.lastShift || "null") || {};
    const v = s || { start: "08:00", end: "13:00", ...last };
    const start = h("input", { type: "time", required: true, value: v.start }), end = h("input", { type: "time", required: true, value: v.end });
    const known = labels.some((l) => l.id === v.label_id);
    const label = labelPicker(labels, known ? v.label_id : s ? null : labels[0]?.id ?? null, { onlabels: load, onchange: () => note.refresh() });
    const note = noteField(s?.note, { about: () => ({ title: "", label_id: label.value() }) });
    note.refresh();
    dialog(s ? "Modifica turno" : "Nuovo turno", [h("div", { class: "two" }, field("Dalle", start), field("Alle", end)),
      s && !known && h("p", { class: "muted" }, `L'etichetta «${s.label}» non c'è più: il turno la tiene finché non ne scegli un'altra.`), label.box, field("Nota", note.el)], async () => {
      const body = { start: start.value.slice(0, 5), end: end.value.slice(0, 5), label_id: label.value() };
      if (!s && !body.label_id) throw new Error("Scegli o crea un'etichetta");
      await api(s ? "PUT" : "POST", `/api/shifts${s ? `/${s.id}` : ""}`, { ...body, note: note.input.value.trim(), date: day });
      localStorage.lastShift = JSON.stringify(body);
      load();
    }, s && (async () => { await api("DELETE", `/api/shifts/${s.id}`); load(); }));
  });

  // ---- riquadri della giornata
  function water(page) {
    let n = +page.water || 0;
    const box = h("div", { class: "glasses" }), total = h("span", { class: "muted" });
    const draw = () => {
      total.textContent = `${(n * GLASS / 1000).toLocaleString("it-IT")} litri`;
      box.replaceChildren(...Array.from({ length: GLASSES }, (_, i) => h("button", { class: i < n ? "full" : "", "aria-pressed": String(i < n), "aria-label": `${i + 1} bicchieri`,
        onclick: () => { const old = n; n = n === i + 1 ? i : i + 1; draw(); savePage(day, "water", String(n)).catch((e) => { n = old; draw(); toast(e.message); }); } })));
    };
    draw();
    return h("section", { class: "card" }, h("h2", {}, "Acqua ", total), box, h("p", { class: "muted" }, "Un bicchiere = 250 ml"));
  }
  function sport(page) {
    let v = page.sport || "";
    const group = h("div", { class: "group" });
    const draw = () => group.replaceChildren(...[["sport", "🏃 Sport"], ["rest", "🛋 Riposo"]].map(([k, t]) => h("button", { "aria-pressed": String(v === k),
      onclick: () => { const old = v; v = v === k ? "" : k; draw(); savePage(day, "sport", v).catch((e) => { v = old; draw(); toast(e.message); }); } }, t)));
    draw();
    return h("section", { class: "card" }, h("h2", {}, "Movimento"), group,
      pageField("input", day, "sport_note", page.sport_note, { type: "text", placeholder: "Es. corsa 5 km", "aria-label": "Che sport" }));
  }
  function mood() {
    let m = data.moods[day];
    const faces = h("div", { class: "faces" }), slot = h("div", {});
    const put = (score, note) => api("PUT", `/api/moods/${day}`, { score, note }, { keepalive: true });
    const note = autosave(h("input", { type: "text", maxlength: 500, placeholder: "Una nota sull'umore", "aria-label": "Nota sull'umore", value: m?.note || "" }), (t) => { m.note = t; return put(m.score, t); });
    const draw = () => {
      faces.replaceChildren(...MOODS.slice(1).map(([f, name], i) => h("button", { "aria-label": name, title: name, "aria-pressed": String(m?.score === i + 1),
        onclick: () => attempt(async () => {
          if (m?.score === i + 1) { await api("DELETE", `/api/moods/${day}`); m = null; note.value = ""; }
          else { await put(i + 1, note.value); m = { score: i + 1, note: note.value }; }
          draw();
        }) }, f)));
      slot.replaceChildren(...(m ? [note] : []));
    };
    draw();
    return h("section", { class: "card" }, h("h2", {}, "Umore"), faces, slot);
  }

  attempt(async () => {
    const [page, cal, labels] = await Promise.all([api("GET", `/api/pages/${day}`), getCalendar(day, day), getLabels()]);
    if (!root.isConnected || gone) return;
    data = cal;
    const kind = select([["todo", "Da fare"], ["event", "Impegno"]], "todo", { "aria-label": "Tipo" });
    const tag = select([["", "Senza etichetta"], ...labels.map((l) => [l.id, l.name])], "", { "aria-label": "Etichetta", hidden: !labels.length });
    const again = recurSelect("none"), extra = noteField("", { about: () => ({ title: free.value, label_id: +tag.value || null }), onenter: () => addFree() });
    again.options[0].textContent = "Non si ripete";
    tag.onchange = () => extra.refresh();
    const free = h("input", { type: "text", maxlength: 300, placeholder: "Cose da fare o impegni senza orario", "aria-label": "Aggiungi senza orario", oninput: () => extra.refresh(), enterkeyhint: "done" });
    const addFree = addWriter(free, (t) => t, () => ({ kind: kind.value, label_id: +tag.value || null, recur: again.value, note: extra.input.value.trim() }),
      () => { extra.input.value = ""; again.value = "none"; extra.refresh(); });
    drawHours();
    const area = (name, label, rows, placeholder) => field(label, pageField("textarea", day, name, page[name], { rows, placeholder }));
    root.replaceChildren(
      h("header", { class: "bar" }, h("h1", {}, dayName(day)), h("div", { class: "group" },
        h("button", { "aria-label": "Giorno precedente", onclick: () => go(addDays(day, -1)) }, "‹"),
        h("button", { onclick: () => go(today()) }, "Oggi"),
        h("button", { "aria-label": "Giorno successivo", onclick: () => go(addDays(day, 1)) }, "›")),
      h("input", { type: "date", value: day, "aria-label": "Vai al giorno", onchange: (e) => e.target.value && go(e.target.value) })),
      h("div", { class: "page wide day-page" },
        h("section", { class: "card schedule" }, shiftBox,
          h("div", { class: "free" }, untimed, h("div", { class: "free-add" }, free, extra.el, kind, tag, again, h("button", { class: "primary", onclick: addFree }, "Aggiungi"))), hours),
        h("div", { class: "day-side" },
          h("section", { class: "card phrase" }, pageField("textarea", day, "phrase", page.phrase || phraseFor(day), { rows: 2, "aria-label": "Frase del giorno" })),
          mood(),
          h("section", { class: "card menu" }, h("h2", {}, "Menù"), h("div", { class: "two" },
            area("breakfast", "Colazione", 2), area("lunch", "Pranzo", 2), area("snack", "Spuntino", 2), area("dinner", "Cena", 2))),
          h("div", { class: "pair" }, sport(page), water(page)),
          h("section", { class: "card notes" }, h("h2", {}, "Note"), pageField("textarea", day, "notes", page.notes, { rows: 6, "aria-label": "Note" })),
          h("p", { class: "muted" }, "Spese di oggi: ", h("b", {}, money(data.spend[day] || 0)), " · ", h("a", { href: "#spese" }, "apri le spese")))));
  });
  let gone = false;
  root.replaceChildren(h("header", { class: "bar" }, h("h1", {}, dayName(day))));
  return () => { gone = true; writers.forEach((send) => send()); };
}
