import { h, api, attempt, toast, toDate, today, addDays, addMonths, monday, daysIn, fmt, monthName, dayName,
  money, moneyShort, parseMoney, MOODS, paintShift, iconOf, tagOf, noteOf, getCalendar, ask } from "./util.js";
import { getLabels, labelPicker } from "./labels.js";
import { categorySelect } from "./categories.js";
import { turn } from "./diary.js";
import { noteField, recurSelect } from "./notes.js";
import { shiftDialog, shiftButtons } from "./shifts.js";

/** "08:00" diventa "8", "13:30" resta "13:30": nelle caselle lo spazio è poco */
const shortTime = (t) => t.replace(/^0/, "").replace(":00", "");

const ROW = 24; // altezza di una riga nella casella, uguale a --row in style.css

let root, grid, me, data, anchor = today(), view = "month", panel = null, loadId = 0;
let lastKind = "event", labels = [];

export function mount(el, user) {
  root = el; me = user; data = { entries: [], shifts: [], moods: {}, spend: {} };
  draw();
  load();
  attempt(async () => { labels = await getLabels(); panel?.tools(); });
  const fitter = new ResizeObserver(() => fit());
  fitter.observe(el);
  // Le voci condivise dagli altri compaiono da sole.
  const refresh = () => document.visibilityState === "visible" && !panel && !drag && load(true);
  const timer = setInterval(refresh, 60_000);
  const visibility = () => (document.visibilityState === "hidden" ? panel?.commit(true) : refresh());
  document.addEventListener("visibilitychange", visibility);
  return () => {
    panel?.finish();
    fitter.disconnect();
    clearInterval(timer);
    document.removeEventListener("visibilitychange", visibility);
  };
}

function range() {
  if (view === "week") return [monday(anchor), addDays(monday(anchor), 6)];
  const m = anchor.slice(0, 7);
  return [monday(`${m}-01`), addDays(monday(`${m}-${daysIn(m)}`), 6)];
}

async function load(quiet) {
  const id = ++loadId, [start, end] = range();
  try {
    const res = await getCalendar(start, end);
    if (id !== loadId) return;
    data = res;
    drawGrid();
    panel?.refresh();
  } catch (e) { if (!quiet) toast(e.message); }
}

function go(day) { anchor = day; data = { entries: [], shifts: [], moods: {}, spend: {} }; draw(); load(); }

function shift(n) {
  panel?.finish();
  if (view === "week") return turn(n, () => go(addDays(anchor, 7 * n)));
  const m = addMonths(anchor.slice(0, 7), n);
  turn(n, () => go(m === today().slice(0, 7) ? today() : `${m}-01`));
}

function draw() {
  const [start, end] = range();
  const title = view === "month" ? monthName(anchor.slice(0, 7))
    : `${fmt(start, { day: "numeric", month: "short" })} – ${fmt(end, { day: "numeric", month: "short", year: "numeric" })}`;
  const tab = (v, label) => h("button", { "aria-pressed": String(view === v), onclick: () => { view = v; go(anchor); } }, label);
  grid = h("div", { class: `grid ${view}` });
  root.replaceChildren(
    h("header", { class: "bar" },
      h("h1", {}, title),
      h("div", { class: "group" },
        h("button", { "aria-label": "Precedente", onclick: () => shift(-1) }, "‹"),
        h("button", { onclick: () => go(today()) }, "Oggi"),
        h("button", { "aria-label": "Successivo", onclick: () => shift(1) }, "›")),
      h("div", { class: "group" }, tab("month", "Mese"), tab("week", "Settimana")),
      h("button", { onclick: openSearch }, "Cerca")),
    h("div", { class: "weekdays", "aria-hidden": "true" }, ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"].map((d) => h("span", {}, d))),
    grid);
  drawGrid();
}

/** Eventi con inizio e fine: la stessa finestra della pagina del giorno */
const editShift = (day, s, draft, onsaved) => shiftDialog(day, s, async (saved) => {
  if (saved) onsaved?.();
  load(true);
  labels = await getLabels();
  panel?.tools();
}, draft);

const entriesOf = (day) => data.entries.filter((e) => e.date === day);

function drawGrid() {
  const [start, end] = range(), cells = [];
  for (let d = start; d <= end; d = addDays(d, 1)) cells.push(cell(d));
  grid.replaceChildren(...cells);
  fit();
}

function cell(day) {
  const mood = data.moods[day], cents = data.spend[day], past = day <= today();
  const other = view === "month" && day.slice(0, 7) !== anchor.slice(0, 7);
  return h("section", {
    class: `cell${other ? " other" : ""}${day === today() ? " today" : ""}${[0, 6].includes(toDate(day).getDay()) ? " weekend" : ""}`, "data-day": day,
    onclick: (e) => { if (!e.target.closest("button, .entry")) openPanel(day); },
  },
    h("div", { class: "cell-head" },
      h("button", { class: "num", "aria-label": `Apri ${dayName(day)}`, onclick: () => openPanel(day) },
        h("span", { class: "wd" }, fmt(day, { weekday: "short" })), h("b", {}, String(+day.slice(8)))),
      (cents || past) && h("button", { class: `spend${cents ? "" : " empty"}`, "aria-label": cents ? `Spese ${money(cents)}` : "Aggiungi spesa",
        onclick: () => openPanel(day, null, "spend") }, cents ? moneyShort(cents) : "€"),
      (mood || past) && h("button", { class: `mood${mood ? "" : " empty"}`, "aria-label": mood ? `Umore: ${MOODS[mood.score][1]}` : "Segna l'umore",
        onclick: () => openPanel(day, null, "mood") }, mood ? MOODS[mood.score][0] : "☺")),
    data.shifts.filter((s) => s.date === day).map((s) => {
      const tag = h("button", { class: "shift-tag", "aria-label": [`${s.label} ${s.start}–${s.end}`, s.recur !== "none" && "si ripete", s.note].filter(Boolean).join(", "),
        onclick: () => editShift(day, s) }, iconOf(s.icon), ` ${s.label} ${shortTime(s.start)}–${shortTime(s.end)}`, s.recur !== "none" && " ↻");
      noteOf(tag, s);
      return paintShift(tag, s);
    }),
    h("div", { class: "list" }, entriesOf(day).map((e) => entryRow(e, () => openPanel(day, e)))),
    h("button", { class: "more", hidden: true, onclick: () => openPanel(day, null, "none") }));
}

function entryRow(e, onopen) {
  const row = h("div", { class: `entry c-none${e.shared ? " shared" : ""}${e.done ? " done" : ""}` },
    e.kind === "todo" && h("button", { class: "check", role: "checkbox", "aria-checked": String(e.done), "aria-label": `Fatto: ${e.title}`,
      onclick: (ev) => { ev.stopPropagation(); toggle(e); } }),
    h("button", { class: "text", onclick: onopen, title: e.shared && e.owner ? `Condiviso da ${e.owner}` : null },
      e.time && h("time", {}, e.time), e.shared && h("span", { class: "sr" }, "Condiviso: "), e.title,
      e.recur !== "none" && h("span", { class: "rep", "aria-label": "si ripete" }, " ↻")));
  const tag = tagOf(row, e);
  if (tag) row.querySelector(".text").prepend(tag);
  noteOf(row, e);
  row.addEventListener("pointerdown", (ev) => startDrag(ev, e, row));
  return row;
}

/** Nasconde le voci che non stanno nella casella e mostra "+N". */
function fit() {
  const phone = innerWidth < 700;
  const sizes = [...grid.children].map((c) => c.querySelector(".list").clientHeight + (c.querySelector(".more").hidden ? 0 : ROW));
  [...grid.children].forEach((c, i) => {
    const rows = [...c.querySelectorAll(".entry")], more = c.querySelector(".more");
    const lines = rows.map((r) => (r.classList.contains("noted") ? 2 : 1)); // con la nota occupa due righe
    let room = phone ? Infinity : Math.floor(sizes[i] / ROW), left = 0;
    if (lines.reduce((a, b) => a + b, 0) > room) room = Math.max(0, room - 1);
    rows.forEach((r, n) => { room -= lines[n]; r.hidden = room < 0; left += r.hidden; });
    more.hidden = !left;
    more.textContent = `+${left}`;
    more.setAttribute("aria-label", `Mostra altre ${left} voci`);
  });
}

async function toggle(e) {
  e.done = !e.done;
  drawGrid();
  panel?.refresh();
  await attempt(() => api("PATCH", `/api/entries/${e.id}`, { done: e.done, occurrence: e.date }));
  load(true);
}

// ---------------------------------------------------------------- trascinamento
// Dito e Apple Pencil: tieni premuto e sposta. Mouse: trascina subito.
let drag = null;

function startDrag(ev, entry, row) {
  if (ev.button || drag || ev.target.closest(".check") || row.closest(".panel")) return;
  const d = drag = { entry, row, x: ev.clientX, y: ev.clientY, on: false, over: null, ghost: null };
  const begin = () => {
    d.on = true;
    d.ghost = row.cloneNode(true);
    d.ghost.classList.add("ghost");
    d.ghost.style.width = `${row.offsetWidth}px`;
    document.body.append(d.ghost);
    row.classList.add("dragging");
    place(d.x, d.y);
  };
  const place = (x, y) => {
    d.ghost.style.transform = `translate(${x - 20}px, ${y - 34}px)`;
    const over = document.elementFromPoint(x, y)?.closest(".cell") || null;
    if (over !== d.over) { d.over?.classList.remove("drop"); over?.classList.add("drop"); d.over = over; }
  };
  const hold = ev.pointerType === "mouse" ? null : setTimeout(begin, 350);
  const move = (e) => {
    const far = Math.hypot(e.clientX - d.x, e.clientY - d.y);
    if (!d.on) {
      if (hold === null && far > 5) begin();
      else if (far > 10) return end();
      else return;
    }
    place(e.clientX, e.clientY);
  };
  const stopScroll = (e) => { if (d.on) e.preventDefault(); };
  const drop = () => {
    const day = d.over?.dataset.day, moved = d.on && day && day !== entry.date;
    if (d.on) addEventListener("click", (e) => { e.stopPropagation(); e.preventDefault(); }, { capture: true, once: true });
    if (d.on) setTimeout(() => dispatchEvent(new Event("click")), 0); // se il browser non genera il click
    end();
    if (moved) moveEntry(entry, day);
  };
  const end = () => {
    clearTimeout(hold);
    d.ghost?.remove();
    d.over?.classList.remove("drop");
    row.classList.remove("dragging");
    removeEventListener("pointermove", move);
    removeEventListener("pointerup", drop);
    removeEventListener("pointercancel", end);
    removeEventListener("touchmove", stopScroll);
    drag = null;
  };
  addEventListener("pointermove", move);
  addEventListener("pointerup", drop);
  addEventListener("pointercancel", end);
  addEventListener("touchmove", stopScroll, { passive: false });
}

async function moveEntry(entry, day) {
  const from = entry.date;
  entry.date = day;
  drawGrid();
  const res = await attempt(() => api("PATCH", `/api/entries/${entry.id}`, { date: day, occurrence: from }));
  if (res) toast(`Spostato a ${dayName(day).toLowerCase()}`);
  load(true);
}

// ---------------------------------------------------------------- casella ingrandita
function openPanel(day, entry = null, focus = "text") {
  panel?.finish();
  const cellEl = grid.querySelector(`[data-day="${day}"]`);
  const fresh = () => ({ kind: lastKind, shared: false, label_id: null, recur: "none", recur_until: null, date: day });
  const textOf = (e) => (e.time ? `${e.time} ` : "") + e.title;
  let edit = null, draft = fresh();

  const list = h("div", { class: "panel-list" }), shifts = h("div", { class: "shifts" });
  const kinds = h("div", { class: "group kinds", role: "group", "aria-label": "Che cosa aggiungi" });
  const input = h("input", { class: "write", type: "text", maxlength: 300, enterkeyhint: "done", autocomplete: "off",
    "aria-label": "Scrivi impegno o cosa da fare", oninput: () => note.refresh(),
    onkeydown: (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); commit(); } } });
  const tools = h("div", { class: "tools" });
  const note = noteField("", { about: () => ({ title: input.value, label_id: draft.label_id }), onenter: () => commit(), onresize: () => place() });
  const amount = h("input", { type: "text", inputmode: "decimal", placeholder: "0,00", "aria-label": "Importo in euro",
    onkeydown: (e) => { if (e.key === "Enter") commitSpend(); } });
  const category = categorySelect(me, null, { "aria-label": "Categoria" });
  const what = h("input", { type: "text", placeholder: "Nota", maxlength: 200, "aria-label": "Nota della spesa",
    onkeydown: (e) => { if (e.key === "Enter") commitSpend(); } });
  const spent = h("span", {});
  const faces = h("div", { class: "faces" });
  const moodNote = h("input", { type: "text", maxlength: 500, placeholder: "Una nota sulla giornata", "aria-label": "Nota sull'umore",
    value: data.moods[day]?.note || "", onchange: () => commitMood() });

  const el = h("div", { class: "panel", role: "dialog", "aria-label": dayName(day) },
    h("header", {}, h("h2", {}, dayName(day)), h("a", { href: `#giorno/${day}` }, "Apri giornata"), h("button", { class: "close", "aria-label": "Chiudi", onclick: () => finish() }, "×")),
    shifts, list, kinds, input, note.el, tools,
    h("div", { class: "panel-row" }, h("h3", {}, "Umore"), faces, moodNote),
    h("div", { class: "panel-row" }, h("h3", {}, "Spese ", spent),
      h("div", { class: "spend-form" }, amount, category, what, h("button", { "aria-label": "Aggiungi spesa", onclick: () => commitSpend() }, "+"))));

  function load_(e) {
    edit = e;
    draft = e ? { kind: e.kind, shared: e.shared, label_id: e.label_id, recur: e.recur, recur_until: e.recur_until, date: e.date } : fresh();
    input.value = e ? textOf(e) : "";
    note.input.value = e?.note || "";
    note.refresh();
    drawList(); drawTools(); place();
  }
  function drawList() {
    shifts.replaceChildren(...shiftButtons(data.shifts.filter((s) => s.date === day), (s) => editShift(day, s)));
    shifts.hidden = !shifts.children.length;
    list.replaceChildren(...entriesOf(day).map((e) => {
      const row = entryRow(e, async () => { if (edit?.id === e.id) return; input.focus(); commit(); load_(e); });
      if (edit?.id === e.id) row.classList.add("editing");
      return row;
    }));
  }
  /** Nuovo evento. Quello che si stava scrivendo diventa la nota dell'evento, senza finire due volte nel calendario. */
  function newShift() {
    const text = [input.value, note.input.value].map((t) => t.trim()).filter(Boolean).join(" · ").slice(0, 200);
    editShift(day, null, text, () => load_(null));
  }
  function drawTools() {
    const keep = (e) => e.preventDefault(); // i pulsanti non chiudono la tastiera
    const set = (change) => { Object.assign(draft, change); drawTools(); place(); };
    const toggleBtn = (label, on, change, extra) => h("button", { "aria-pressed": String(on), onpointerdown: keep, onmousedown: keep,
      onclick: () => set(change), ...extra }, label);
    input.placeholder = draft.kind === "todo" ? "Scrivi una cosa da fare" : "Es. 15:30 dentista";
    kinds.replaceChildren(...[toggleBtn("Impegno", draft.kind === "event", { kind: "event" }), toggleBtn("Da fare", draft.kind === "todo", { kind: "todo" }),
      !edit && h("button", { "aria-haspopup": "dialog", onclick: newShift }, "Evento")].filter(Boolean));
    const recur = recurSelect(draft.recur, day, { onchange: (e) => set({ recur: e.target.value }) });
    tools.replaceChildren(...[
      toggleBtn("Condiviso", draft.shared, { shared: !draft.shared }, { disabled: !!edit && !edit.mine, class: "share" }),
      labelPicker(labels, draft.label_id, { optional: true, onlabels: (l) => { labels = l; load(true); }, onchange: (id) => { set({ label_id: id }); note.refresh(); } }).box,
      h("label", { class: "repeat" }, "Si ripete", recur), recur.days,
      draft.recur !== "none" && h("label", {}, "fino al ", h("input", { type: "date", min: day, value: draft.recur_until || "",
        onchange: (e) => { draft.recur_until = e.target.value || null; } })),
      draft.recur !== "none" && h("label", { class: "check-label" }, h("input", { type: "checkbox", checked: !!draft.note_all,
        onchange: (e) => { draft.note_all = e.target.checked; } }), "Stessa nota in tutte le ripetizioni"),
      edit && h("label", {}, "Sposta al ", h("input", { type: "date", value: draft.date,
        onchange: (e) => { if (e.target.value) draft.date = e.target.value; } })),
      edit && edit.recur !== "none" && h("p", { class: "muted" }, "Testo ed etichetta cambiano in tutte le ripetizioni. Nota, spunta e spostamento solo in questa."),
      h("div", { class: "actions" },
        edit && h("button", { class: "danger", onclick: () => remove(edit, edit.recur !== "none") }, edit.recur !== "none" ? "Elimina questa" : "Elimina"),
        edit && edit.recur !== "none" && h("button", { class: "danger", onclick: async () => await ask("Eliminare tutte le ripetizioni, anche quelle passate?") && remove(edit, false) }, "Elimina tutte"),
        h("button", { class: "primary", onpointerdown: keep, onmousedown: keep, onclick: () => commit() }, edit ? "Salva" : "Aggiungi")),
    ].filter(Boolean));
  }
  function drawExtra() {
    const mood = data.moods[day];
    faces.replaceChildren(...MOODS.slice(1).map(([face, name], i) => h("button", { "aria-label": name, title: name,
      "aria-pressed": String(mood?.score === i + 1), onclick: () => pickMood(i + 1) }, face)));
    moodNote.hidden = !mood;
    spent.textContent = data.spend[day] ? money(data.spend[day]) : "";
  }

  /** Salva quanto scritto. Se la rete non risponde il testo non va perso: si può riprovare. */
  function commit(leaving) {
    const e = edit, d = { ...draft };
    let text = input.value.trim(), extra = note.input.value.trim();
    if (!text && !e && extra) { // solo la nota: il titolo è l'etichetta, se c'è
      text = labels.find((l) => l.id === d.label_id)?.name || extra;
      if (text === extra) extra = "";
    }
    if (!text) { if (e) load_(null); return; }
    let send;
    if (e) {
      const body = {};
      if (text !== textOf(e)) body.text = text;
      for (const k of ["kind", "shared", "label_id", "recur", "recur_until", "date"]) if (d[k] !== e[k]) body[k] = d[k];
      if (body.recur === "none") delete body.recur_until;
      if (extra !== e.note) body.note = extra;
      if (d.note_all && d.recur !== "none") Object.assign(body, { note: extra, note_all: true });
      if (Object.keys(body).length) send = () => api("PATCH", `/api/entries/${e.id}`, { ...body, occurrence: e.date }, { keepalive: true });
    } else {
      lastKind = d.kind;
      if (d.recur === "none") d.recur_until = null;
      send = () => api("POST", "/api/entries", { ...d, text, note: extra }, { keepalive: true });
    }
    load_(null);
    if (send) save(send, text, leaving);
  }
  function commitSpend() {
    if (!amount.value.trim()) return;
    const cents = parseMoney(amount.value);
    if (!cents) { toast(`Importo non valido: «${amount.value}»`); return; }
    const body = { date: day, amount_cents: cents, category: category.value, note: what.value.trim() };
    localStorage.lastCategory = category.value;
    amount.value = what.value = "";
    save(() => api("POST", "/api/expenses", body, { keepalive: true }), money(cents));
  }
  function pickMood(score) {
    if (data.moods[day]?.score === score) {
      delete data.moods[day];
      moodNote.value = "";
      save(() => api("DELETE", `/api/moods/${day}`), "umore");
    } else {
      data.moods[day] = { score, note: moodNote.value.trim() };
      save(() => api("PUT", `/api/moods/${day}`, { score, note: moodNote.value.trim() }), "umore");
    }
    drawExtra(); drawGrid(); place();
  }
  function commitMood() {
    const mood = data.moods[day], note = moodNote.value.trim();
    if (!mood || mood.note === note) return;
    mood.note = note;
    save(() => api("PUT", `/api/moods/${day}`, { score: mood.score, note }, { keepalive: true }), note);
  }
  const outside = (e) => { if (!el.contains(e.target) && !e.target.closest("#toast, dialog")) finish(); };
  const escape = (e) => { if (e.key === "Escape" && !document.querySelector("dialog[open]")) finish(); };
  function finish() {
    if (panel?.el !== el) return;
    commit(); commitSpend(); commitMood();
    panel = null;
    el.remove();
    cellEl?.classList.remove("open");
    document.removeEventListener("pointerdown", outside, true);
    document.removeEventListener("keydown", escape);
    visualViewport?.removeEventListener("resize", place);
    visualViewport?.removeEventListener("scroll", place);
  }
  /** Accanto alla casella, sempre nella parte visibile sopra la tastiera dell'iPad. */
  function place() {
    const vv = visualViewport, box = grid.querySelector(`[data-day="${day}"]`)?.getBoundingClientRect();
    const top0 = (vv?.offsetTop || 0) + 8, left0 = (vv?.offsetLeft || 0) + 8;
    const height = (vv?.height || innerHeight) - 16, width = (vv?.width || innerWidth) - 16;
    el.style.maxHeight = `${height}px`;
    const at = box || { left: 0, top: 0, width: 0 };
    el.style.left = `${Math.max(left0, Math.min(at.left + at.width / 2 - el.offsetWidth / 2, left0 + width - el.offsetWidth))}px`;
    el.style.top = `${Math.max(top0, Math.min(at.top - 4, top0 + height - el.offsetHeight))}px`;
  }

  document.body.append(el);
  panel = { el, finish, commit, tools: () => { drawTools(); place(); }, refresh: () => { drawList(); drawExtra(); place(); } };
  drawExtra();
  load_(entry);
  if (focus === "text") input.focus({ preventScroll: true });
  if (focus === "spend") amount.focus({ preventScroll: true });
  document.addEventListener("pointerdown", outside, true);
  document.addEventListener("keydown", escape);
  visualViewport?.addEventListener("resize", place);
  visualViewport?.addEventListener("scroll", place);

  async function remove(e, onlyThis) {
    load_(null);
    const ok = await attempt(async () => { await api("DELETE", `/api/entries/${e.id}${onlyThis ? `?occurrence=${e.date}` : ""}`); return true; });
    if (ok && e.recur === "none") toast("Voce eliminata", () => save(async () => {
      const { id } = await api("POST", "/api/entries", { text: textOf(e), date: e.date, kind: e.kind, shared: e.shared, label_id: e.label_id, note: e.note });
      if (e.done) await api("PATCH", `/api/entries/${id}`, { done: true });
    }, e.title), "Annulla");
    load(true);
  }
}

async function save(send, label) {
  try {
    await send();
  } catch (e) {
    toast(`Non salvato: «${label}». ${e.message}`, () => save(send, label), "Riprova", true);
    return;
  }
  load(true);
}

// ---------------------------------------------------------------- ricerca
function openSearch() {
  const results = h("div", { class: "results" });
  let timer;
  const el = h("dialog", { class: "search", onclose: () => el.remove() },
    h("div", { class: "bar" },
      h("input", { type: "search", placeholder: "Cerca tra impegni e cose da fare", "aria-label": "Cerca", oninput: (e) => {
        clearTimeout(timer);
        const q = e.target.value.trim();
        timer = setTimeout(() => attempt(async () => {
          const found = q.length < 2 ? [] : await api("GET", `/api/search?q=${encodeURIComponent(q)}`);
          results.replaceChildren(...found.map((r) => h("button", { onclick: () => { el.close(); view = "month"; go(r.date); } },
            h("span", {}, r.title, r.note && h("span", { class: "note-line" }, r.note)), h("span", { class: "muted" }, fmt(r.date, { day: "numeric", month: "short", year: "numeric" }), r.time && ` ${r.time}`))));
          if (q.length >= 2 && !found.length) results.replaceChildren(h("p", { class: "muted" }, "Nessun risultato"));
        }), 250);
      } }),
      h("button", { onclick: () => el.close() }, "Chiudi")),
    results);
  document.body.append(el);
  el.showModal();
}
