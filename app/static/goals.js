import { h, api, attempt, today, checklist, pageField } from "./util.js";

/** Elenco di obiettivi di un mese o di un anno. */
export function goalList(period, area, placeholder) {
  const box = h("div", { class: "fill" });
  attempt(async () => {
    const all = await api("GET", "/api/goals");
    box.replaceChildren(checklist(all.filter((g) => g.period === period && g.area === area), placeholder,
      (id, v) => api(id ? "PUT" : "POST", `/api/goals${id ? `/${id}` : ""}`, { period, area, ...v }, { keepalive: true }),
      (id) => api("DELETE", `/api/goals/${id}`)));
  });
  return box;
}

export function mount(root, me, param) {
  const year = /^\d{4}$/.test(param || "") ? param : today().slice(0, 4);
  const go = (n) => { location.hash = `obiettivi/${+year + n}`; };
  const motto = h("div", { class: "fill" });
  attempt(async () => {
    const page = await api("GET", `/api/pages/${year}`);
    motto.replaceChildren(pageField("textarea", year, "motto", page.motto, { rows: 2, placeholder: "La frase o la parola che ti guida quest'anno", "aria-label": "Motto dell'anno" }));
  });
  root.replaceChildren(h("header", { class: "bar" }, h("h1", {}, `Obiettivi ${year}`), h("div", { class: "group" },
    h("button", { "aria-label": "Anno precedente", onclick: () => go(-1) }, "‹"), h("button", { "aria-label": "Anno successivo", onclick: () => go(1) }, "›"))),
  h("div", { class: "page wide" }, h("section", { class: "card phrase" }, motto),
    h("div", { class: "pair" },
      h("section", { class: "card" }, h("h2", {}, "Personali"), goalList(year, "personal", "Nuovo obiettivo personale")),
      h("section", { class: "card" }, h("h2", {}, "Professionali"), goalList(year, "professional", "Nuovo obiettivo professionale")))));
}
