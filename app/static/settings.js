import { h, api, attempt, toast, field, ask } from "./util.js";
import { labelsCard } from "./labels.js";
import { categoriesCard } from "./categories.js";
import { lookCard } from "./diary.js";

export function mount(root, me) {
  const people = h("div", { class: "rows" });
  const email = h("input", { type: "email", required: true, placeholder: "nome@gmail.com" });

  const load = () => attempt(async () => {
    const list = await api("GET", "/api/admin/people");
    people.replaceChildren(...list.map((p) => {
      const url = `/api/admin/people/${encodeURIComponent(p.email)}`;
      const act = (question, path, yes) => async () => await ask(question, yes) && attempt(async () => { await api("DELETE", path); load(); });
      return h("div", { class: "row" },
        h("span", { class: "grow" }, h("b", {}, p.name || p.email), h("span", { class: "muted sub" },
          [p.name && p.email, p.is_admin ? "amministratore" : !p.invited ? "accesso tolto" : !p.name && "non è ancora entrato"].filter(Boolean).join(" · "))),
        !p.is_admin && p.invited && h("button", { onclick: act(`Togliere l'accesso a ${p.email}? I suoi dati restano salvati.`, url, "Togli accesso") }, "Togli accesso"),
        !p.is_admin && !p.invited && h("button", { onclick: () => attempt(async () => { await api("POST", "/api/admin/people", { email: p.email }); load(); }) }, "Riammetti"),
        !p.is_admin && !p.invited && h("button", { class: "danger", onclick: act(`Eliminare per sempre tutti i dati privati di ${p.email}? Le voci del calendario condiviso restano.`, `${url}?delete_data=true`) }, "Elimina dati"));
    }));
  });

  const csv = [["calendario", "Calendario"], ["spese", "Spese"], ["umore", "Umore"], ["libreria", "Libreria"]];
  root.replaceChildren(h("header", { class: "bar" }, h("h1", {}, "Impostazioni")), h("div", { class: "page" },
    h("section", { class: "card" }, h("h2", {}, me.name), h("p", { class: "muted" }, me.email),
      h("button", { onclick: () => attempt(async () => { await api("POST", "/auth/logout"); location.href = "/"; }) }, "Esci")),
    labelsCard(attempt),
    categoriesCard(me),
    lookCard(),
    me.is_admin && h("section", { class: "card" }, h("h2", {}, "Persone"),
      h("p", { class: "muted" }, "Può entrare solo chi è in questo elenco, con il proprio account Google. Tutti vedono e modificano il calendario condiviso; il resto è privato."),
      h("form", { class: "inline-form", onsubmit: (e) => { e.preventDefault(); attempt(async () => {
        await api("POST", "/api/admin/people", { email: email.value });
        toast(`${email.value} ora può entrare. Mandagli tu l'indirizzo dell'app.`);
        email.value = ""; load();
      }); } }, field("Indirizzo Google", email), h("button", { class: "primary" }, "Invita")),
      people),
    h("section", { class: "card" }, h("h2", {}, "Esporta i tuoi dati"),
      h("div", { class: "links" }, csv.map(([f, t]) => h("a", { href: `/api/export/${f}.csv`, download: `${f}.csv` }, `${t} (CSV)`)),
        h("a", { href: "/api/export.json", download: "agenda.json" }, "Tutto (JSON)"))),
    h("section", { class: "card" }, h("h2", {}, "Sull'iPad"),
      h("p", {}, "Apri questa pagina in Safari, tocca Condividi e poi «Aggiungi alla schermata Home»."),
      h("p", {}, "Con Apple Pencil tocca una casella e scrivi a mano nel campo di testo: l'iPad converte la scrittura. Si attiva in Impostazioni › Apple Pencil."),
      h("p", {}, "Per spostare una voce tienila premuta e trascinala su un altro giorno."))));
  root.querySelector(".page").append(h("p", { class: "muted center" }, h("a", { href: "/termini" }, "Termini di servizio e privacy")));
  if (me.is_admin) load();
}
