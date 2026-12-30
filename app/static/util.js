// ---- DOM: i testi passano sempre da nodi di testo, mai da innerHTML
function build(el, props, kids) {
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "value") el.value = v;
    else if (k === "checked") el.checked = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...kids.flat(Infinity).filter((c) => c != null && c !== false));
  return el;
}
export const h = (tag, props, ...kids) => build(document.createElement(tag), props, kids);
export const s = (tag, props, ...kids) => build(document.createElementNS("http://www.w3.org/2000/svg", tag), props, kids);

// ---- rete
export async function api(method, path, body, opts = {}) {
  let res;
  try {
    res = await fetch(path, {
      method, ...opts,
      headers: { "X-Agenda": "1", ...(body && { "Content-Type": "application/json" }) },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new Error("Connessione assente");
  }
  if (res.status === 401) {
    dispatchEvent(new Event("agenda:logout"));
    throw new Error("Accesso scaduto: entra di nuovo");
  }
  if (!res.ok) {
    const detail = (await res.json().catch(() => ({}))).detail;
    throw new Error(typeof detail === "string" ? detail : res.status === 422 ? "Controlla i dati inseriti" : "Errore del server");
  }
  return res.status === 204 ? null : res.json();
}

let toastTimer;
export function toast(text, action, label, sticky) {
  const box = document.getElementById("toast");
  clearTimeout(toastTimer);
  const close = () => box.replaceChildren();
  box.replaceChildren(h("div", {}, h("span", {}, text),
    action && h("button", { onclick: () => { close(); action(); } }, label),
    sticky && h("button", { onclick: close, "aria-label": "Chiudi" }, "×")));
  if (!sticky) toastTimer = setTimeout(close, 6000);
}
/** Esegue un'azione e mostra l'eventuale errore. */
export async function attempt(fn) {
  try { return await fn(); } catch (e) { toast(e.message); }
}

// ---- date come testo "AAAA-MM-GG", senza problemi di fuso orario
export const toDate = (iso) => new Date(`${iso}T12:00:00`);
export const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const today = () => iso(new Date());
export const addDays = (day, n) => { const d = toDate(day); d.setDate(d.getDate() + n); return iso(d); };
export const addMonths = (month, n) => { const d = toDate(`${month}-01`); d.setMonth(d.getMonth() + n); return iso(d).slice(0, 7); };
export const daysIn = (month) => { const d = toDate(`${month}-01`); return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); };
export const monday = (day) => addDays(day, -((toDate(day).getDay() + 6) % 7));
export const fmt = (day, options) => toDate(day).toLocaleDateString("it-IT", options);
const cap = (t) => t[0].toUpperCase() + t.slice(1);
export const monthName = (month) => cap(fmt(`${month}-01`, { month: "long", year: "numeric" }));
export const dayName = (day) => cap(fmt(day, { weekday: "long", day: "numeric", month: "long" }));

// ---- soldi
const eur = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR", useGrouping: "always" });
const eur0 = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR", useGrouping: "always", maximumFractionDigits: 0 });
export const money = (cents) => eur.format(cents / 100);
export const moneyShort = (cents) => (cents % 100 ? eur : eur0).format(cents / 100);
/** "12,50", "12.50", "1.234,50" -> centesimi; null se non valido */
export function parseMoney(text) {
  let t = text.replace(/[€\s]/g, "");
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  return /^\d+(\.\d{1,2})?$/.test(t) && +t > 0 ? Math.round(+t * 100) : null;
}

/** Colore dell'etichetta di un evento */
export const paintShift = (el, shift) => { el.style.setProperty("--shift", shift.color); return el; };

// ---- icone delle etichette: un'emoji, oppure "raccolta:nome" con il disegno mandato dal server
const icons = new Map();
/** I disegni a un solo colore diventano bianchi, perché stanno sempre sul colore dell'etichetta. */
export const addIcons = (map) => { for (const [k, svg] of Object.entries(map || {})) icons.set(k, `data:image/svg+xml,${encodeURIComponent(svg.replaceAll("currentColor", "#fff"))}`); };
export const iconOf = (name) => (icons.has(name) ? h("img", { class: "icon", src: icons.get(name), alt: "" }) : h("span", { class: "icon-emoji", "aria-hidden": "true" }, name.includes(":") ? "•" : name));
/** Colora una voce con la sua etichetta e ne ritorna l'icona, da mettere prima del testo. */
export function tagOf(el, e) {
  if (!e.icon) return null;
  el.classList.add("labelled");
  paintShift(el, e);
  return h("span", { class: "tag-icon", title: e.label || null }, iconOf(e.icon));
}
/** Seconda riga di un impegno o di un evento: che lezione è, in quale sala… */
export function noteOf(el, x) {
  if (!x.note) return;
  el.classList.add("noted");
  (el.querySelector(".text") || el).append(h("span", { class: "note-line" }, x.note));
}
/** Impegni, eventi, umore e spese di un periodo */
export async function getCalendar(start, end) {
  const out = await api("GET", `/api/calendar?start=${start}&end=${end}`);
  addIcons(out.icons);
  return out;
}

export const MOODS = [null, ["😞", "Pessimo"], ["🙁", "Giù"], ["😐", "Così così"], ["🙂", "Bene"], ["😄", "Ottimo"]];

// ---- pezzi riusati nelle pagine
export function monthNav(month, go, extra) {
  return h("header", { class: "bar" },
    h("h1", {}, monthName(month)),
    h("div", { class: "group" },
      h("button", { "aria-label": "Mese precedente", onclick: () => go(addMonths(month, -1)) }, "‹"),
      h("button", { onclick: () => go(today().slice(0, 7)) }, "Oggi"),
      h("button", { "aria-label": "Mese successivo", onclick: () => go(addMonths(month, 1)) }, "›")),
    extra);
}
export const field = (label, control) => h("label", { class: "field" }, h("span", {}, label), control);
export const select = (options, value, props) => {
  const el = h("select", props, options.map(([v, t]) => h("option", { value: v }, t)));
  el.value = value;
  return el;
};
/** Scelte dell'aspetto: valgono per questo dispositivo e sono accese finché non si spengono. */
export const isOn = (key) => localStorage[key] !== "off";
/** Domanda di conferma: true se si accetta. Non si usa confirm(): dopo tante conferme di fila il browser
 *  può smettere di mostrarla (succede con Chrome su iPad) e i pulsanti Elimina sembrano rotti. */
export const ask = (question, yes = "Elimina") => new Promise((done) => {
  let ok = false;
  const el = h("dialog", { class: "ask", role: "alertdialog", "aria-label": question, onclose: () => { el.remove(); done(ok); } },
    h("p", {}, question),
    h("div", { class: "actions" },
      h("button", { type: "button", onclick: () => el.close() }, "Annulla"),
      h("button", { type: "button", class: "danger", onclick: () => { ok = true; el.close(); } }, yes)));
  document.body.append(el);
  el.showModal();
});
/** Finestra con modulo. onsave può lanciare un errore: la finestra resta aperta. */
export function dialog(title, fields, onsave, ondelete) {
  const el = h("dialog", { onclose: () => el.remove() },
    h("form", { onsubmit: async (e) => {
      e.preventDefault();
      try { await onsave(); el.close(); } catch (err) { error.textContent = err.message; }
    } }, h("h2", {}, title), fields,
      h("p", { class: "error", role: "alert" }),
      h("div", { class: "actions" },
        ondelete && h("button", { type: "button", class: "danger", onclick: async () => {
          if (!await ask("Eliminare definitivamente?")) return;
          try { await ondelete(); el.close(); } catch (err) { error.textContent = err.message; }
        } }, "Elimina"),
        h("button", { type: "button", onclick: () => el.close() }, "Annulla"),
        h("button", { class: "primary" }, "Salva"))));
  const error = el.querySelector(".error");
  document.body.append(el);
  el.showModal();
  return el;
}

// ---- campi che si salvano da soli mentre si scrive
const pending = new Set();
/** Salva subito tutto quello che è ancora in attesa (cambio pagina, app in secondo piano). */
export const flushAll = () => pending.forEach((flush) => flush());

export function autosave(control, send) {
  let timer, saved = control.value, chain = Promise.resolve();
  const flush = () => {
    clearTimeout(timer);
    pending.delete(flush);
    const value = control.value;
    if (value === saved) return;
    const before = saved;
    saved = value;
    // In fila: un salvataggio lento non può sovrascrivere quello successivo.
    chain = chain.then(() => send(value)).catch((e) => {
      if (saved === value) saved = before;
      toast(`Non salvato: ${e.message}.`, () => { if (control.value === value) flush(); else attempt(() => send(value)); }, "Riprova", true);
    });
  };
  control.addEventListener("input", () => { clearTimeout(timer); pending.add(flush); timer = setTimeout(flush, 800); });
  control.addEventListener("change", flush);
  return control;
}
export const savePage = (period, name, body) => api("PUT", `/api/pages/${period}/${name}`, { body }, { keepalive: true });
export const pageField = (tag, period, name, value, props) =>
  autosave(h(tag, { maxlength: 10000, ...props, value: value || "" }), (v) => savePage(period, name, v));

/** Rimpicciolisce le foto prima dell'invio; i PDF partono così come sono. */
export async function upload(file, month, kind) {
  let data = file, name = file.name || "immagine.jpg";
  if (file.type.startsWith("image/")) {
    const img = await createImageBitmap(file).catch(() => { throw new Error("Immagine non leggibile"); });
    const k = Math.min(1, 1600 / Math.max(img.width, img.height));
    const canvas = h("canvas", { width: Math.round(img.width * k), height: Math.round(img.height * k) });
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    data = await new Promise((ok) => canvas.toBlob(ok, "image/jpeg", 0.85));
    name = name.replace(/\.\w+$/, "") + ".jpg";
  }
  const res = await fetch(`/api/files?${new URLSearchParams({ name: name.slice(0, 200), ...(month && { month }), ...(kind && { kind }) })}`,
    { method: "POST", headers: { "X-Agenda": "1" }, body: data }).catch(() => { throw new Error("Connessione assente"); });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(typeof out.detail === "string" ? out.detail : "Caricamento non riuscito");
  return out;
}

/**
 * Elenco da spuntare con riga per aggiungere. save(id|null, campi) crea o modifica, remove(id) elimina.
 * Il campo per aggiungere non viene mai ricreato, così sull'iPad la tastiera resta aperta.
 */
export function checklist(items, placeholder, save, remove) {
  const list = h("div", {});
  const input = h("input", { type: "text", maxlength: 300, placeholder, "aria-label": placeholder, enterkeyhint: "done" });
  const values = (x) => ({ text: x.text, done: !!x.done });
  const row = (x) => {
    const check = h("button", { class: "check", role: "checkbox", "aria-checked": String(!!x.done), "aria-label": `Fatto: ${x.text}`,
      onclick: () => attempt(async () => {
        await save(x.id, { ...values(x), done: !x.done });
        x.done = !x.done;
        el.classList.toggle("done", x.done);
        check.setAttribute("aria-checked", String(x.done));
      }) });
    const text = autosave(h("input", { type: "text", maxlength: 300, value: x.text, "aria-label": "Testo" }), async (v) => {
      if (!v.trim()) return;
      await save(x.id, { ...values(x), text: v.trim() });
      x.text = v.trim();
    });
    const el = h("div", { class: `todo${x.done ? " done" : ""}` }, check, text,
      h("button", { class: "plain", "aria-label": `Elimina: ${x.text}`, onclick: () => attempt(async () => { await remove(x.id); el.remove(); }) }, "×"));
    return el;
  };
  const add = async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    input.value = "";
    try { list.append(row({ text, done: false, ...(await save(null, { text, done: false })) })); } catch (err) { input.value = text; toast(err.message); }
  };
  list.append(...items.map(row));
  return h("div", { class: "checklist" }, list, h("form", { onsubmit: add }, input, h("button", { "aria-label": "Aggiungi" }, "+")));
}
/** Casella da spuntare con etichetta, per i moduli */
export const tick = (label, input) => h("label", { class: "check-label" }, input, ` ${label}`);
