import { h, api, flushAll } from "./util.js";
import * as calendar from "./calendar.js";
import * as expenses from "./expenses.js";
import * as day from "./day.js";
import * as month from "./month.js";
import * as places from "./places.js";
import * as plans from "./plans.js";
import * as board from "./board.js";
import * as goals from "./goals.js";
import * as library from "./library.js";
import * as settings from "./settings.js";

const PAGES = [["calendario", "Calendario", calendar], ["giorno", "Giorno", day], ["mese", "Mese", month], ["spese", "Spese", expenses],
  ["libreria", "Film e libri", library], ["locali", "Locali", places], ["feste-viaggi", "Feste e viaggi", plans],
  ["vision-board", "Vision board", board], ["obiettivi", "Obiettivi", goals], ["impostazioni", "Impostazioni", settings]];
const nav = document.getElementById("nav"), main = document.getElementById("main");
let me, unmount;

function route() {
  if (!me) return;
  const [hash, param] = location.hash.slice(1).split("/");
  flushAll();
  const [id, label, page] = PAGES.find(([p]) => p === hash) || PAGES[0];
  unmount?.();
  document.title = `${label} – Agenda`;
  nav.hidden = false;
  nav.replaceChildren(...PAGES.map(([p, t]) => h("a", { href: `#${p}`, "data-page": p, "aria-current": p === id ? "page" : null }, t)));
  main.className = id;
  document.documentElement.dataset.page = id;
  main.scrollTop = 0;
  unmount = page.mount(main, me, param);
  nav.querySelector("[aria-current]").scrollIntoView({ block: "nearest", inline: "center" });
}

async function login() {
  if (!me && main.className === "login") return;
  me = null;
  unmount?.();
  unmount = null;
  nav.hidden = true;
  main.className = "login";
  const error = { invito: "Questo indirizzo non è tra gli invitati. Chiedi all'amministratore di aggiungerlo.",
    google: "L'accesso con Google non è riuscito. Riprova.",
    configurazione: "Mancano le credenziali Google nel file .env: segui le istruzioni del README." }[new URLSearchParams(location.search).get("errore")];
  const { dev_login } = await fetch("/config").then((r) => r.json()).catch(() => ({}));
  main.replaceChildren(h("div", { class: "card" }, h("h1", {}, "Agenda"),
    h("p", { class: "muted" }, "Impegni, spese, umore e letture in un unico posto."),
    error && h("p", { class: "error", role: "alert" }, error),
    h("a", { class: "button primary", href: "/auth/login" }, "Accedi con Google"),
    dev_login && h("form", { action: "/auth/dev", class: "inline-form" },
      h("input", { name: "email", type: "email", required: true, placeholder: "Accesso di prova: email", "aria-label": "Email di prova" }), h("button", {}, "Entra"))));
}

addEventListener("hashchange", route);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flushAll(); });
addEventListener("agenda:logout", login);
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});

api("GET", "/api/me").then((user) => {
  me = user;
  if (location.search) history.replaceState(null, "", "/" + location.hash);
  route();
}).catch((e) => {
  if (main.className !== "login") main.replaceChildren(h("div", { class: "page" }, h("p", {}, `${e.message}.`),
    h("button", { onclick: () => location.reload() }, "Riprova")));
});
