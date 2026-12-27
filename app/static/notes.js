import { h, api, select, toDate } from "./util.js";

export const RECUR = [["none", "Mai"], ["daily", "Ogni giorno"], ["days:12345", "Dal lunedì al venerdì"], ["weekly", "Ogni settimana"], ["biweekly", "Ogni 2 settimane"],
  ["monthly", "Ogni mese"], ["bimonthly", "Ogni 2 mesi"], ["quarterly", "Ogni 3 mesi"], ["halfyearly", "Ogni 6 mesi"], ["yearly", "Ogni anno"]];

const WEEK = ["Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato", "Domenica"];

/** Menu della ripetizione. `el.days` sono i pulsanti dei giorni della settimana, da mettere accanto:
 *  scrivono nell'ultima opzione, così `el.value` è sempre il valore da salvare ("days:135"). */
export function recurSelect(value, day, props) {
  const preset = RECUR.some(([v]) => v === value);
  const el = select([...RECUR, [preset ? `days:${toDate(day).getDay() || 7}` : value, "Giorni a scelta…"]], value, { "aria-label": "Ripetizione", ...props });
  const own = el.options[el.options.length - 1], days = h("div", { class: "week-days", role: "group", "aria-label": "Giorni in cui si ripete" });
  const keep = (e) => e.preventDefault(); // la tastiera resta aperta
  const flip = (n) => {
    const on = el.value.slice(5), next = on.includes(n) ? on.replace(n, "") : [...on, n].sort().join("");
    if (!next) return; // almeno un giorno
    if (next !== "12345") own.value = `days:${next}`;
    el.value = `days:${next}`;
    el.dispatchEvent(new Event("change"));
  };
  el.sync = () => {
    days.hidden = !el.value.startsWith("days:");
    days.replaceChildren(...WEEK.map((name, i) => h("button", { type: "button", title: name, "aria-label": name, "aria-pressed": String(el.value.slice(5).includes(i + 1) && !days.hidden),
      onpointerdown: keep, onmousedown: keep, onclick: () => flip(String(i + 1)) }, name[0])));
  };
  el.addEventListener("change", el.sync);
  el.days = days;
  el.sync();
  return el;
}

/** Campo della nota, con le note già usate per la stessa etichetta o lo stesso titolo da toccare. */
export function noteField(value, { about, onenter, onresize } = {}) {
  let timer, turn = 0;
  const input = h("input", { type: "text", maxlength: 200, autocomplete: "off", enterkeyhint: "done", "aria-label": "Nota",
    placeholder: "Nota: tipo di lezione, sala…", value: value || "",
    onkeydown: (e) => { if (onenter && e.key === "Enter" && !e.isComposing) { e.preventDefault(); onenter(); } } });
  const used = h("div", { class: "used-notes" });
  const keep = (e) => e.preventDefault(); // toccando un suggerimento la tastiera resta aperta
  /** Da chiamare quando cambiano titolo o etichetta */
  function refresh() {
    clearTimeout(timer);
    const mine = ++turn;
    timer = setTimeout(async () => {
      const { title, label_id } = about();
      let notes = [];
      if (title.trim().length > 1 || label_id) {
        const q = new URLSearchParams({ title: title.trim(), ...(label_id && { label_id }) });
        notes = await api("GET", `/api/notes?${q}`).catch(() => []); // sono solo suggerimenti
      }
      if (mine !== turn) return;
      used.replaceChildren(...notes.map((n) => h("button", { type: "button", onpointerdown: keep, onmousedown: keep, onclick: () => { input.value = n; } }, n)));
      onresize?.();
    }, 350);
  }
  return { el: h("div", { class: "note-field" }, input, used), input, refresh };
}
