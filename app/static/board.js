import { h, api, attempt, toast, upload, dialog, field, ask } from "./util.js";

// Posizioni e larghezze sono frazioni della larghezza della bacheca: l'aspetto resta uguale su ogni schermo.
export function mount(root) {
  let items = [];
  const board = h("div", { class: "board" });
  const load = () => attempt(async () => { items = await api("GET", "/api/board"); draw(); });
  const body = (i) => ({ file_id: i.file_id, text: i.text, x: i.x, y: i.y, w: i.w });
  const save = (i) => attempt(() => api("PUT", `/api/board/${i.id}`, body(i)));
  const spot = () => { const n = items.length; return { x: 0.03 + (n % 3) * 0.32, y: 0.03 + Math.floor(n / 3) * 0.3, w: 0.28 }; };

  async function addImages(files) {
    const images = [...files].filter((f) => f.type.startsWith("image/"));
    if (!images.length) return toast("Nessuna immagine trovata");
    toast("Caricamento in corso…");
    for (const f of images) {
      const { id } = await upload(f);
      const item = { file_id: id, text: "", ...spot() };
      item.id = (await api("POST", "/api/board", item)).id;
      items.push(item);
      draw();
    }
    toast(images.length > 1 ? "Immagini aggiunte" : "Immagine aggiunta");
  }
  async function pasteButton() {
    if (!navigator.clipboard?.read) return toast("Questo browser non permette di incollare: usa «Aggiungi foto»");
    let files = [];
    try {
      for (const c of await navigator.clipboard.read()) {
        const type = c.types.find((t) => t.startsWith("image/"));
        if (type) files.push(new File([await c.getType(type)], "incollata.png", { type }));
      }
    } catch { return toast("Copia prima un'immagine, poi tocca Incolla"); }
    await attempt(() => addImages(files));
  }
  function editText(item) {
    const text = h("textarea", { rows: 4, required: true, maxlength: 2000, value: item?.text || "" });
    dialog(item ? "Modifica testo" : "Nuovo testo", [field("Testo", text)], async () => {
      if (item) { await api("PUT", `/api/board/${item.id}`, { ...body(item), text: text.value }); }
      else await api("POST", "/api/board", { file_id: null, text: text.value, ...spot() });
      load();
    });
  }
  const remove = async (i) => await ask("Togliere questo elemento dalla vision board?", "Togli") && attempt(async () => {
    await api("DELETE", i.file_id ? `/api/files/${i.file_id}` : `/api/board/${i.id}`);
    load();
  });

  function place(el, i) { const W = board.clientWidth; el.style.left = `${i.x * W}px`; el.style.top = `${i.y * W}px`; el.style.width = `${i.w * W}px`; }
  function resizeBoard() {
    const bottom = Math.max(0, ...[...board.querySelectorAll(".pin")].map((el) => el.offsetTop + el.offsetHeight));
    board.style.height = `${Math.max(bottom + 120, root.clientHeight - 90)}px`;
  }
  function move(ev, el, i, resize) {
    if (ev.button || ev.target.closest(".pin-tools") && !resize) return;
    ev.preventDefault();
    ev.stopPropagation();
    const W = board.clientWidth, start = { ...i }, x = ev.clientX, y = ev.clientY;
    el.setPointerCapture(ev.pointerId);
    let moved = false;
    const onmove = (e) => {
      const dx = (e.clientX - x) / W, dy = (e.clientY - y) / W;
      if (Math.hypot(dx, dy) * W > 4) moved = true;
      if (!moved) return;
      if (resize) i.w = Math.min(1 - i.x, Math.max(0.1, start.w + dx));
      else { i.x = Math.min(1 - i.w, Math.max(0, start.x + dx)); i.y = Math.min(20, Math.max(0, start.y + dy)); }
      place(el, i);
    };
    const onend = () => {
      el.removeEventListener("pointermove", onmove);
      el.removeEventListener("pointerup", onend);
      el.removeEventListener("pointercancel", onend);
      if (moved) { resizeBoard(); save(i); } else if (!resize) {
        board.querySelectorAll(".pin.active").forEach((p) => p !== el && p.classList.remove("active"));
        el.classList.toggle("active");
      }
    };
    el.addEventListener("pointermove", onmove);
    el.addEventListener("pointerup", onend);
    el.addEventListener("pointercancel", onend);
  }
  function draw() {
    board.replaceChildren(...items.map((i) => {
      const el = h("div", { class: `pin${i.file_id ? "" : " text"}` },
        i.file_id ? h("img", { src: `/api/files/${i.file_id}`, alt: "", draggable: "false", onload: resizeBoard }) : h("p", {}, i.text),
        h("div", { class: "pin-tools" }, !i.file_id && h("button", { onclick: () => editText(i) }, "Modifica"), h("button", { class: "danger", onclick: () => remove(i) }, "Togli")),
        h("span", { class: "resize", title: "Ridimensiona", onpointerdown: (e) => move(e, el, i, true) }));
      el.addEventListener("pointerdown", (e) => move(e, el, i, false));
      place(el, i);
      return el;
    }), ...(items.length ? [] : [h("p", { class: "muted hint" }, "Aggiungi foto dal rullino, oppure in Safari tieni premuta un'immagine, scegli Copia e poi tocca Incolla qui.")]));
    resizeBoard();
  }
  const input = h("input", { type: "file", accept: "image/*", multiple: true, hidden: true, onchange: () => attempt(async () => { await addImages(input.files); input.value = ""; }) });
  const onpaste = (e) => { if (e.clipboardData.files.length && !document.querySelector("dialog")) attempt(() => addImages(e.clipboardData.files)); };
  board.addEventListener("dragover", (e) => e.preventDefault());
  board.addEventListener("drop", (e) => { e.preventDefault(); attempt(() => addImages(e.dataTransfer.files)); });
  document.addEventListener("paste", onpaste);
  const watch = new ResizeObserver(() => { [...board.querySelectorAll(".pin")].forEach((el, n) => place(el, items[n])); resizeBoard(); });
  root.replaceChildren(h("header", { class: "bar" }, h("h1", {}, "Vision board"), input,
    h("button", { onclick: () => editText() }, "Aggiungi testo"), h("button", { onclick: pasteButton }, "Incolla"),
    h("button", { class: "primary", onclick: () => input.click() }, "Aggiungi foto")), board);
  watch.observe(root);
  load();
  return () => { watch.disconnect(); document.removeEventListener("paste", onpaste); };
}
