import { h, api, select } from "./util.js";

export const RECUR = [["none", "Mai"], ["daily", "Ogni giorno"], ["weekly", "Ogni settimana"], ["biweekly", "Ogni 2 settimane"],
  ["monthly", "Ogni mese"], ["bimonthly", "Ogni 2 mesi"], ["quarterly", "Ogni 3 mesi"], ["halfyearly", "Ogni 6 mesi"], ["yearly", "Ogni anno"]];

export const recurSelect = (value, props) => select(RECUR, value, { "aria-label": "Ripetizione", ...props });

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
