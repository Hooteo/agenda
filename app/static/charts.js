import { h, s, daysIn, fmt, money, moneyShort, MOODS } from "./util.js";

/** Grafico che si ridisegna alla larghezza reale, con suggerimento al tocco del giorno. */
function dayChart(month, label, height, left, draw, tip) {
  const box = h("div", { class: "chart" }), bubble = h("div", { class: "tip", hidden: true });
  const n = daysIn(month);
  const day = (i) => `${month}-${String(i + 1).padStart(2, "0")}`;
  const render = () => {
    const width = box.clientWidth;
    if (!width) return;
    const step = (width - left - 8) / n, x = (i) => left + step * (i + 0.5);
    const guide = s("line", { class: "guide", y1: 8, y2: height - 24, visibility: "hidden" });
    const every = step < 20 ? 5 : 1;
    const show = (e) => {
      const i = Math.floor((e.clientX - box.getBoundingClientRect().left - left) / step);
      const text = i >= 0 && i < n ? tip(day(i)) : null;
      bubble.hidden = !text;
      guide.setAttribute("visibility", text ? "visible" : "hidden");
      if (!text) return;
      guide.setAttribute("x1", x(i)); guide.setAttribute("x2", x(i));
      bubble.replaceChildren(h("b", {}, text), h("span", {}, fmt(day(i), { weekday: "short", day: "numeric", month: "short" })));
      bubble.style.left = `${Math.min(Math.max(x(i), bubble.offsetWidth / 2), width - bubble.offsetWidth / 2)}px`;
    };
    const hide = () => { bubble.hidden = true; guide.setAttribute("visibility", "hidden"); };
    const svg = s("svg", { width, height, role: "img", "aria-label": label, onpointermove: show, onpointerdown: show, onpointerleave: hide },
      draw({ x, step, width, height, day, n }), guide,
      Array.from({ length: n }, (_, i) => (every === 1 || i === 0 || (i + 1) % every === 0) &&
        s("text", { x: x(i), y: height - 6, "text-anchor": "middle" }, String(i + 1))));
    box.replaceChildren(svg, bubble);
  };
  new ResizeObserver(render).observe(box);
  return box;
}

export function moodChart(month, items) {
  const by = Object.fromEntries(items.map((m) => [m.date, m]));
  const y = (score) => 196 - (score - 1) * 44;
  return dayChart(month, "Andamento dell'umore nel mese", 236, 86, ({ x, width, day, n }) => {
    const grid = [1, 2, 3, 4, 5].map((v) => [
      s("line", { class: "gridline", x1: 86, x2: width - 8, y1: y(v), y2: y(v) }),
      s("text", { x: 76, y: y(v) + 4, "text-anchor": "end" }, MOODS[v][1])]);
    // La linea si interrompe nei giorni non segnati, senza inventare valori.
    let path = "", prev = false;
    const dots = [];
    for (let i = 0; i < n; i++) {
      const m = by[day(i)];
      if (m) {
        path += `${prev ? "L" : "M"}${x(i)} ${y(m.score)}`;
        dots.push(s("circle", { class: "point", cx: x(i), cy: y(m.score), r: 5 }));
      }
      prev = !!m;
    }
    return [grid, s("path", { class: "line", d: path }), dots];
  }, (d) => by[d] && `${MOODS[by[d].score][0]} ${MOODS[by[d].score][1]}`);
}

export function spendChart(month, byDay) {
  const max = Math.max(...Object.values(byDay), 100) / 100;
  const pow = 10 ** Math.floor(Math.log10(max / 2)), unit = [1, 2, 5, 10].map((k) => k * pow).find((u) => u * 3 >= max);
  const top = unit * Math.ceil(max / unit), y = (v) => 176 - (v / top) * 160;
  return dayChart(month, "Spese giorno per giorno", 200, 64, ({ x, step, width, day, n }) => {
    const ticks = [];
    for (let v = 0; v <= top + unit / 100; v += unit) ticks.push(v);
    const w = Math.min(24, step - 2);
    return [
      ticks.map((v) => [s("line", { class: v ? "gridline" : "axis", x1: 64, x2: width - 8, y1: y(v), y2: y(v) }),
        s("text", { x: 56, y: y(v) + 4, "text-anchor": "end" }, moneyShort(Math.round(v * 100)))]),
      Array.from({ length: n }, (_, i) => {
        const cents = byDay[day(i)];
        if (!cents) return null;
        const y0 = y(cents / 100), height = 176 - y0, r = Math.min(4, height, w / 2), l = x(i) - w / 2;
        return s("path", { class: "column", d: `M${l} 176V${y0 + r}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}V176z` });
      })];
  }, (d) => byDay[d] && money(byDay[d]));
}
