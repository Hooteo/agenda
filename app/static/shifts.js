import { h, api, attempt, dialog, field, select, paintShift, iconOf } from "./util.js";
import { getLabels, labelPicker } from "./labels.js";
import { noteField, recurSelect } from "./notes.js";

/** Gli eventi del giorno (tabella shifts: lavoro, palestra, corsi…): toccandone uno si modifica */
export const shiftButtons = (shifts, open) => shifts.map((s) => paintShift(h("button", { class: "shift", onclick: () => open(s) },
    iconOf(s.icon), h("span", {}, h("b", {}, s.label), ` ${s.start}–${s.end}`, s.recur !== "none" && " ↻", s.note && ` · ${s.note}`)), s));

/** Crea o modifica un evento con inizio e fine. `draft` è la nota già scritta altrove. */
export const shiftDialog = (day, s, reload, draft = "") => attempt(async () => {
  const labels = await getLabels();
  const last = JSON.parse(localStorage.lastShift || "null") || {};
  const v = s || { start: "08:00", end: "13:00", ...last };
  const start = h("input", { type: "time", required: true, value: v.start }), end = h("input", { type: "time", required: true, value: v.end });
  const known = labels.some((l) => l.id === v.label_id);
  const label = labelPicker(labels, known ? v.label_id : s ? null : labels[0]?.id ?? null, { onlabels: () => reload(), onchange: () => note.refresh() });
  const note = noteField(s?.note ?? draft, { about: () => ({ title: "", label_id: label.value() }) });
  note.refresh();
  const repeats = !!s && s.recur !== "none";
  const recur = recurSelect(s?.recur || "none", day, { onchange: () => sync() }), until = h("input", { type: "date", min: day, value: s?.recur_until || "" });
  const untilField = field("Fino al (facoltativo)", until), repeat = h("div", { class: "fill" }, h("div", { class: "two" }, field("Si ripete", recur), untilField), recur.days);
  const scope = select([["one", "Solo questo giorno"], ["next", "Da questo giorno in poi"]], "one", { onchange: () => sync() });
  // Cambiando un giorno solo, la ripetizione degli altri non si tocca.
  const sync = () => {
    repeat.hidden = repeats && scope.value === "one";
    untilField.hidden = recur.value === "none";
    until.disabled = repeat.hidden || untilField.hidden;
  };
  sync();
  dialog(s ? "Modifica evento" : "Nuovo evento", [h("div", { class: "two" }, field("Dalle", start), field("Alle", end)),
    s && !known && h("p", { class: "muted" }, `L'etichetta «${s.label}» non c'è più: qui resta finché non ne scegli un'altra.`), label.box, field("Nota", note.el),
    repeats && field("Salva o elimina", scope), repeat], async () => {
    const body = { start: start.value.slice(0, 5), end: end.value.slice(0, 5), label_id: label.value() };
    if (!s && !body.label_id) throw new Error("Scegli o crea un'etichetta");
    await api(s ? "PUT" : "POST", `/api/shifts${s ? `/${s.id}` : ""}`, { ...body, note: note.input.value.trim(), date: day,
      recur: recur.value, recur_until: until.disabled ? null : until.value || null, ...(repeats && { occurrence: day, scope: scope.value }) });
    localStorage.lastShift = JSON.stringify(body);
    reload(true);
  }, s && (async () => { await api("DELETE", `/api/shifts/${s.id}${repeats ? `?occurrence=${day}&scope=${scope.value}` : ""}`); reload(); }));
});
