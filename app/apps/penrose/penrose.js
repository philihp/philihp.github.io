// Penrose Planetarium Dome viewer. Ported from the standalone page; viewer.jsx gives the
// markup (ids prefixed pd-) and this module wires it up. The tiling data is in /public/penrose.
import { parseSettings, formatSettings, detailOf, toRadians, toDegrees, toHeading } from './url-state.js'

const BASE = '/penrose/'
const SAVE_MS = 300 // Safari permits 100 history changes in 30 s

export function mount(root) {
  const $ = id => root.querySelector('#pd-' + id)
  const initial = parseSettings(window.location.search);
  const state = { area: initial.area, fix: initial.cut, layout: initial.layout, full: initial.layout, cut: initial.marks, view: initial.view, color: initial.color,
    seams: initial.borders, v4: initial.frame, yaw: toRadians(initial.yaw), pitch: toRadians(initial.pitch), sel: -1 };
  const PAL = { key: "#f0c060", shapes: ["#ff7a59", "#c86bd8", "#5fd0c0"], cut: "#ff5c4d", thick: "#e3d7c1", thin: "#3d6f94", seam: "#d1a85c", star: ["#d8a24a", "#c5654a", "#4f9a87", "#5a7fc0", "#9a6fb4"],
    sector: [["#e6c88f", "#8a6326"], ["#e7a993", "#8c3f2a"], ["#a9d8c4", "#2f6f5d"], ["#b4c6ea", "#34548f"], ["#d3b9e3", "#6a4585"]] };
  let D = null;
  const DATA = {};

  const rotXY = (k) => { const a = 2 * Math.PI * k / 5, c = Math.cos(a), s = Math.sin(a); return ([x, y]) => [c * x - s * y, s * x + c * y]; };
  const rotXYZ = (k) => { const r = rotXY(k); return ([x, y, z]) => [...r([x, y]), z]; };
  const chunk = (arr, n) => Array.from({ length: arr.length / n }, (_, i) => arr.slice(i * n, i * n + n));

  function expand(data) {
    const ks = [0, 1, 2, 3, 4];
    const merged = data.sections.flatMap((s, o) => ks.flatMap(k => (s.merged || []).map(m => ({
      shape: m.shape, section: o, src: m.src, xy: chunk(m.xy, 2).map(rotXY(k)), xyz: chunk(m.xyz, 3).map(rotXYZ(k)) }))));
    const rjSet = new Set(data.sections.flatMap((s, o) => (s.rejoin || []).map(r => o + ":" + r.src)));
    const fused = new Set((data.sections).flatMap((s, o) => (s.merged || []).flatMap(m => m.src.map(i => o + ":" + i))));
    const tiles = data.sections.flatMap((s, o) => ks.flatMap(k => s.tiles.map((t, i) => ({ rj: rjSet.has(o + ":" + i), fused: fused.has(o + ":" + i),
      kind: t.k, half: t.h === 1, star: (t.c + 2 * k) % 5, sector: k, section: o,
      xy: chunk(t.xy, 2).map(rotXY(k)), xyz: chunk(t.xyz, 3).map(rotXYZ(k)) }))));
    const seams = data.seams.flatMap(s => ks.map(k => ({ xy: chunk(s.xy, 2).map(rotXY(k)), xyz: chunk(s.xyz, 3).map(rotXYZ(k)),
      xyR: chunk(s.xy_rejoin || s.xy, 2).map(rotXY(k)), xyzR: chunk(s.xyz_rejoin || s.xyz, 3).map(rotXYZ(k)) })));
    const diamonds = data.sections.flatMap((s, o) => ks.flatMap(k => (s.rejoin || []).filter(r => r.own).map(r => ({
      section: o, xy: chunk(r.xy, 2).map(rotXY(k)), xyz: chunk(r.xyz, 3).map(rotXYZ(k)) }))));
    const hubs = chunk(data.hubs, 3), v4 = chunk(data.hubs_v4, 3);
    const edges = [...new Set(data.faces.flatMap(([a, b, c]) => [[a, b], [b, c], [c, a]].map(([p, q]) => p < q ? p + "," + q : q + "," + p)))].map(s => s.split(",").map(Number));
    const hubSet = new Set(data.faces.flat());
    return { tiles, merged, diamonds, seams, hubs, v4, edges, hubSet };
  }

  const sub = (a, b) => a.map((v, i) => v - b[i]);
  const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
  const norm = a => Math.hypot(...a);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = a => a.map(v => v / norm(a));

  function projector(view, size) {
    const R = size / 2 - 8, cx = size / 2, cy = size / 2;
    if (view === "master") {
      return p => { const th = Math.acos(Math.max(-1, Math.min(1, p[2]))), ph = Math.atan2(p[1], p[0]), r = R * th / (Math.PI / 2) * 0.97;
        return [cx + r * Math.cos(ph), cy - r * Math.sin(ph)]; };
    }
    const cy0 = Math.cos(state.yaw), sy0 = Math.sin(state.yaw), cp = Math.cos(state.pitch), sp = Math.sin(state.pitch);
    const fwd = [cp * cy0, cp * sy0, sp];
    const right = unit(cross(fwd, [0, 0, 1]));
    const up = cross(right, fwd);
    const f = R / Math.tan(55 * Math.PI / 180);
    return p => { const d = dot(p, fwd); if (d < 0.08) return null; return [cx + f * dot(p, right) / d, cy - f * dot(p, up) / d]; };
  }

  function tileColor(t) {
    if (state.color === "star") return t.kind === 1 ? PAL.star[t.star] : "#1d2230";
    if (state.color === "sector") return PAL.sector[t.sector][t.kind === 1 ? 0 : 1];
    return t.kind === 1 ? PAL.thick : PAL.thin;
  }

  function draw() {
    if (!D) return;
    const cv = $("sky"), dpr = window.devicePixelRatio || 1, size = Math.round(cv.clientWidth);
    cv.width = size * dpr; cv.height = size * dpr;
    const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, size, size);
    const plan = state.view === "plan";
    const Rr = size / 2 - 8, sPlan = Rr / 0.66;
    const P = plan ? (q => [size / 2 + q[0] * sPlan, size / 2 - q[1] * sPlan]) : projector(state.view, size);
    const pt = obj => plan ? P(obj.xy) : null;
    const poly = (pts, fill, stroke, lw) => {
      if (pts.some(p => !p)) return;
      g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.closePath();
      if (fill) { g.fillStyle = fill; g.fill(); }
      if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
    };
    if (state.view === "master") { g.beginPath(); g.arc(size / 2, size / 2, Rr, 0, 2 * Math.PI); g.fillStyle = "#07080c"; g.fill(); }
    const lw = state.view === "inside" ? 0.8 : 0.5;
    const penta = state.fix === "penta" && D.merged.length > 0;
    const rejoin = state.fix === "rejoin" && D.diamonds.length > 0;
    D.tiles.forEach(t => {
      if (penta && t.fused) return;
      if (rejoin && t.rj) return;
      const pts = plan ? t.xy.map(P) : t.xyz.map(P);
      const dim = state.sel >= 0 && t.section !== state.sel;
      g.globalAlpha = dim ? 0.35 : 1;
      poly(pts, tileColor(t), "#0b0d13", lw);
    });
    g.globalAlpha = 1;
    const ring = (pts, color) => {
      const c = pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]);
      g.beginPath(); g.arc(c[0], c[1], state.view === "inside" ? 18 : 12, 0, 2 * Math.PI); g.strokeStyle = color; g.lineWidth = 2; g.stroke();
    };
    if (penta) D.merged.forEach(m => {
      const pts = plan ? m.xy.map(P) : m.xyz.map(P);
      if (pts.some(p => !p)) return;
      poly(pts, PAL.shapes[m.shape], "#0b0d13", lw);
      if (state.cut) ring(pts, PAL.shapes[m.shape]);
    });
    if (rejoin) D.diamonds.forEach(m => {
      const pts = plan ? m.xy.map(P) : m.xyz.map(P);
      if (!pts.some(p => !p)) poly(pts, state.color === "two" ? PAL.thick : PAL.key, "#0b0d13", lw);
    });
    const halves = rejoin ? [] : D.tiles.filter(t => t.half && t.rj);
    if (!penta && state.fix === "halves") halves.forEach(t => { const pts = plan ? t.xy.map(P) : t.xyz.map(P); if (!pts.some(p => !p)) poly(pts, PAL.cut, "#0b0d13", lw); });
    const halfMarks = [];
    if (state.cut && rejoin) D.diamonds.forEach(m => { const pts = plan ? m.xy.map(P) : m.xyz.map(P); if (!pts.some(p => !p)) halfMarks.push(pts); });
    if (state.cut && !penta) halves.forEach(t => { const pts = plan ? t.xy.map(P) : t.xyz.map(P); if (!pts.some(p => !p)) halfMarks.push(pts); });
    const line = (pts, color, w) => {
      g.strokeStyle = color; g.lineWidth = w; g.lineJoin = "round"; g.beginPath();
      let pen = false;
      pts.forEach(p => { if (!p) { pen = false; return; } pen ? g.lineTo(...p) : g.moveTo(...p); pen = true; });
      g.stroke();
    };
    if (state.seams) D.seams.forEach(s => line(plan ? (rejoin ? s.xyR : s.xy).map(P) : (rejoin ? s.xyzR : s.xyz).map(P), PAL.seam, state.view === "inside" ? 2.4 : 1.6));
    if (state.v4 && !plan) {
      const seg = (a, b) => Array.from({ length: 13 }, (_, i) => { const t = i / 12; return unit(a.map((v, j) => v + (b[j] - v) * t)); });
      D.edges.forEach(([a, b]) => line(seg(D.v4[a], D.v4[b]).map(P), "rgba(255,255,255,0.75)", 1));
    }
    halfMarks.forEach(pts => ring(pts, rejoin ? PAL.key : PAL.cut));
    if (state.seams && !plan) D.hubs.forEach((h, i) => { if (!D.hubSet.has(i)) return; const q = P(h); if (q) { g.beginPath(); g.arc(q[0], q[1], state.view === "inside" ? 3.5 : 2.4, 0, 2 * Math.PI); g.fillStyle = PAL.seam; g.fill(); } });
    if (state.view === "master") {
      g.fillStyle = "#9aa1b0"; g.font = "14px 'Computer Modern', serif"; g.textAlign = "center";
      [["N", 0, -1], ["E", 1, 0], ["S", 0, 1], ["W", -1, 0]].forEach(([l, x, y]) => g.fillText(l, size / 2 + x * (Rr + 0.5) * 0.985, size / 2 + y * (Rr - 6) + 4));
    }
  }

  function legend() {
    const sw = (c, l) => `<span><span class="sw" style="background:${c}"></span>${l}</span>`;
    const items = state.color === "two" ? [sw(PAL.thick, "Thick rhomb, 72° / 108°"), sw(PAL.thin, "Thin rhomb, 36° / 144°")]
      : state.color === "star" ? PAL.star.map((c, i) => sw(c, `Thick, direction ${i * 36}°`)).concat(sw("#1d2230", "Thin"))
      : PAL.sector.map((c, i) => sw(c[0], `Sector ${i + 1}`));
    const seam = (state.seams ? [sw(PAL.seam, "Section border and hub")] : []).concat(!state.cut || !D.stats.cuts ? []
      : state.fix === "halves" ? [sw(PAL.cut, "Tile cut across its width (circled)")]
      : state.fix === "rejoin" ? [sw(PAL.key, "Rejoined diamond: whole thick rhomb, border goes around it (circled)")]
      : D.raw.shapes.map((sh, i) => sw(PAL.shapes[i], `Five-sided tile ${"ABC"[i]}`)));
    $("legend").innerHTML = items.concat(seam).join("");
  }

  function stats() {
    const s = D.stats, R = +$("radius").value || 5;
    const mm = v => Math.round(v * R * 1000);
    const fr = s.freq === 2 ? "V2" : "V4";
    $("s-hub-k").textContent = `Hub shift from true ${fr}`;
    $("t-v4-l").textContent = `Original ${fr} frame`;
    $("cat-title").textContent = `The ${s.section_types} section designs`;
    $("s-types-s").dataset.note = "";
    $("s-tiles").textContent = s.tiles.toLocaleString();
    $("s-kinds").textContent = `${s.thick.toLocaleString()} thick and ${s.thin.toLocaleString()} thin (ratio ${(s.thick / s.thin).toFixed(3)}, golden ratio 1.618)`;
    $("s-cuts-s").textContent = !s.cuts ? "No cuts along the width or the length"
      : state.fix === "halves" ? `${s.cuts} thick rhombs, each cut across its width into 2 halves at a hub. None cut along the length.`
      : state.fix === "rejoin" ? `0 cut inside the dome: ${s.diamonds} diamonds are whole again. Each sits in one section, and the border steps around it.` + (s.edge_halves ? ` ${s.edge_halves} tiles at the ${s.cap ? "edge of the tiled area" : "bottom edge"} are cut across their width.` : "")
      : `0 cut: the ${2 * s.cuts} halves join neighbor tiles as ${2 * s.cuts} five-sided tiles of 3 shapes.`;
    $("s-cuts").textContent = s.cuts && state.fix !== "halves" ? (s.edge_halves || 0) : s.cuts;
    if ($("shapes")) $("shapes").hidden = !(s.cuts && state.fix === "penta");
    $("s-types").textContent = `${s.section_types} × 5`;
    $("s-types-s").textContent = `${s.sections} sections, ${s.hubs} hubs, ${s.seams} seams` + (s.freq === 2 ? ". Each section is 4 triangles of the V4 dome (the V2 frame)." : "");
    $("s-edge").textContent = `${mm(s.edge_min)}–${mm(s.edge_max)} mm`;
    $("s-ang").textContent = `≤ ${s.angle_err_max.toFixed(1)}°`;
    $("s-hub").textContent = `${Math.round(s.hub_move_med * s.strut_v4_mean * R * 100)} cm median`;
    $("s-hub-s").textContent = `Largest ${Math.round(s.hub_move_max * s.strut_v4_mean * R * 100)} cm. ` + (s.cap
      ? `The edge of the tiled area follows tile edges and reaches up to ${Math.round(s.cap_over * R * 100)} cm past the top of the wall rows.`
      : `The bottom zigzag dips up to ${Math.round(s.base_dip * R * 100)} cm below the springline.`);
  }

  function catalog() {
    const R = +$("radius").value || 5;
    const H = D.hubs;
    $("catalog").innerHTML = D.raw.sections.map((s, o) => `<div class="card${state.sel === o ? " sel" : ""}" data-o="${o}" tabindex="0" role="button" aria-label="Section S${String(o + 1).padStart(2, "0")}">
      <div class="t"><b>S${String(o + 1).padStart(2, "0")}</b><span>× 5</span></div>
      <canvas id="pd-cat-${o}"></canvas>
      <div class="m">${s.thick} thick · ${s.thin} thin</div>
      <div class="m">corners ${[[0, 1], [1, 2], [2, 0]].map(([a, b]) => (norm(sub(H[s.hubs[a]], H[s.hubs[b]])) * R).toFixed(2)).join(" · ")} m</div></div>`).join("");
    D.raw.sections.forEach((s, o) => {
      const cv = $("cat-" + o), dpr = window.devicePixelRatio || 1, w = cv.clientWidth || 150;
      cv.width = w * dpr; cv.height = w * dpr;
      const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const cen = unit(s.hubs.map(h => H[h]).reduce((a, b) => a.map((v, i) => v + b[i])));
      const ex = unit(cross([0, 0, 1], cen).some(v => Math.abs(v) > 1e-9) ? cross([0, 0, 1], cen) : [1, 0, 0]);
      const ey = cross(cen, ex);
      const flat = p => { const d = dot(p, cen); return [dot(p, ex) / d, dot(p, ey) / d]; };
      const pm = state.fix === "penta" && s.merged && s.merged.length;
      const skip = new Set(pm ? s.merged.flatMap(m => m.src) : []);
      const rj = state.fix === "rejoin" && s.rejoin && s.rejoin.length;
      const rjs = new Set((s.rejoin || []).map(r => r.src));
      const items = s.tiles.map((t, i) => ({ xyz: t.xyz, fill: skip.has(i) || (rj && rjs.has(i)) ? null : t.h ? (state.fix === "halves" ? PAL.cut : PAL.thick) : t.k === 1 ? PAL.thick : PAL.thin }))
        .concat(rj ? s.rejoin.filter(r => r.own).map(r => ({ xyz: r.xyz, fill: PAL.key })) : [])
        .concat(pm ? s.merged.map(m => ({ xyz: m.xyz, fill: PAL.shapes[m.shape] })) : []).filter(x => x.fill);
      const tiles = items.map(t => chunk(t.xyz, 3).map(flat));
      const all = tiles.flat();
      const xs = all.map(p => p[0]), ys = all.map(p => p[1]);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const sc = (w - 12) / Math.max(x1 - x0, y1 - y0), ox = (w - (x1 - x0) * sc) / 2, oy = (w - (y1 - y0) * sc) / 2;
      tiles.forEach((pts, i) => {
        g.beginPath(); pts.forEach(([x, y], j) => { const X = ox + (x - x0) * sc, Y = w - (oy + (y - y0) * sc); j ? g.lineTo(X, Y) : g.moveTo(X, Y); });
        g.closePath(); g.fillStyle = items[i].fill; g.fill(); g.strokeStyle = "#0b0d13"; g.lineWidth = 0.6; g.stroke();
      });
    });
    root.querySelectorAll(".card").forEach(c => {
      const pick = () => { const o = +c.dataset.o; state.sel = state.sel === o ? -1 : o; root.querySelectorAll(".card").forEach(x => x.classList.toggle("sel", +x.dataset.o === state.sel)); draw(); };
      c.onclick = pick; c.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } };
    });
  }

  const press = (name, value) => root.querySelectorAll(`[data-${name}]`).forEach(b => b.setAttribute("aria-pressed", String(b.dataset[name] === value)));

  function setView(v) {
    state.view = v;
    press("view", v);
    $("hint").textContent = v === "master" ? "Dome master is the fisheye view a planetarium projector uses: zenith in the center, horizon at the rim."
      : v === "inside" ? "You stand at the center of the dome. Drag to look around."
      : "The flat tiling before the map to the sphere. The borders show where each section goes.";
    $("sky").style.cursor = v === "inside" ? "grab" : "default";
    draw();
  }

  root.querySelectorAll("[data-view]").forEach(b => b.onclick = () => setView(b.dataset.view));
  root.querySelectorAll("[data-color]").forEach(b => b.onclick = () => {
    state.color = b.dataset.color;
    press("color", state.color);
    legend(); draw();
  });
  $("t-seams").onchange = e => { state.seams = e.target.checked; legend(); draw(); };
  $("t-v4").onchange = e => { state.v4 = e.target.checked; draw(); };
  $("t-cut").onchange = e => { state.cut = e.target.checked; legend(); draw(); };
  let SIZES = [];
  const SIZE_CACHE = {};
  let FULL = 0;
  function sizeLabel(i) { const z = SIZES[i]; return `${z.tiles.toLocaleString()} tiles · ${Math.round(100 * z.tiles / SIZES[FULL].tiles)}% of ${SIZES[FULL].tiles.toLocaleString()}`; }
  function loadSize(i) {
    const z = SIZES[i];
    $("size-o").textContent = sizeLabel(i);
    if (i === FULL) { $("g-layout").hidden = false; return setLayout(state.full || "zero"); }
    const go = d => { if (+$("size").value === i) { DATA.big = d; setLayout("big", true); save(); } };
    if (SIZE_CACHE[z.file]) return go(SIZE_CACHE[z.file]);
    $("size-o").textContent = sizeLabel(i) + " · loading";
    load(z.file).then(d => { SIZE_CACHE[z.file] = d; $("size-o").textContent = sizeLabel(i); go(d); })
      .catch(() => { $("size-o").textContent = "This size did not load. Move the slider to try again."; });
  }
  $("size").oninput = e => loadSize(+e.target.value);
  function useArea(A) {
    press("area", state.area);
    DATA.zero = A.zero; DATA.cuts = A.cuts; SIZES = A.sizes;
    FULL = Math.max(0, SIZES.findIndex(z => z.file === A.full)); $("size").max = Math.max(0, SIZES.length - 1);
  }
  root.querySelectorAll("[data-area]").forEach(b => b.onclick = () => {
    const A = AREA[b.dataset.area]; if (!A) return;
    state.area = b.dataset.area;
    const i = +$("size").value, pos = i - FULL;
    useArea(A);
    $("size").value = Math.max(0, Math.min(SIZES.length - 1, FULL + pos));
    if (+$("size").value === FULL) { setLayout(state.full || "zero"); } else { loadSize(+$("size").value); }
  });
  function setLayout(l, ready) {
    state.layout = l; state.sel = -1;
    press("layout", l);
    if (l !== "big") { state.full = l; $("size").value = FULL; $("size-o").textContent = SIZES.length ? sizeLabel(FULL) : ""; }
    $("g-layout").hidden = l === "big";
    if (SIZES.length) $("layout-l").textContent = `Layout at ${SIZES[FULL].tiles.toLocaleString()} tiles`;
    D = DATA[l]; $("g-fix").hidden = !D.stats.cuts; legend(); stats(); catalog(); shapesPanel(); draw();
  }
  root.querySelectorAll("[data-fix]").forEach(b => b.onclick = () => {
    state.fix = b.dataset.fix;
    press("fix", state.fix);
    legend(); stats(); catalog(); draw();
  });
  function shapesPanel() {
    if (!$("shape-cards")) return;
    const sh = D.raw.shapes || [];
    if (!sh.length) return;
    const reps = sh.map((_, i) => D.raw.sections.flatMap(s => s.merged || []).find(m => m.shape === i));
    $("shape-cards").innerHTML = sh.map((x, i) => `<div class="card" style="cursor:default"><div class="t"><b>Shape ${"ABC"[i]}</b><span>× ${x.count}</span></div><canvas id="pd-shp-${i}"></canvas>
      <div class="m">corners ${x.angles.join("° · ")}°</div><div class="m">${x.angles.some(a => a > 180) ? "one inward corner" : "convex"} · half thick + ${reps[i].neighbour} rhomb</div></div>`).join("");
    reps.forEach((m, i) => {
      const cv = $("shp-" + i), dpr = window.devicePixelRatio || 1, w = cv.clientWidth || 150;
      cv.width = w * dpr; cv.height = w * dpr;
      const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const p = chunk(m.xy, 2), xs = p.map(q => q[0]), ys = p.map(q => q[1]);
      const x0 = Math.min(...xs), y0 = Math.min(...ys), sc = (w - 24) / Math.max(Math.max(...xs) - x0, Math.max(...ys) - y0);
      const ox = (w - (Math.max(...xs) - x0) * sc) / 2, oy = (w - (Math.max(...ys) - y0) * sc) / 2;
      g.beginPath(); p.forEach(([x, y], j) => { const X = ox + (x - x0) * sc, Y = w - (oy + (y - y0) * sc); j ? g.lineTo(X, Y) : g.moveTo(X, Y); });
      g.closePath(); g.fillStyle = PAL.shapes[i]; g.fill(); g.strokeStyle = "#ece6d8"; g.lineWidth = 1; g.stroke();
    });
  }
  root.querySelectorAll("[data-layout]").forEach(b => b.onclick = () => setLayout(b.dataset.layout));
  $("radius").oninput = () => { stats(); catalog(); };

  let drag = null;
  $("sky").addEventListener("pointerdown", e => { if (state.view !== "inside") return; drag = [e.clientX, e.clientY]; $("sky").setPointerCapture(e.pointerId); $("sky").style.cursor = "grabbing"; });
  $("sky").addEventListener("pointermove", e => {
    if (!drag) return;
    const k = 0.006;
    state.yaw += (e.clientX - drag[0]) * k;
    state.pitch = Math.max(0.05, Math.min(Math.PI / 2, state.pitch + (e.clientY - drag[1]) * k));
    drag = [e.clientX, e.clientY]; draw();
  });
  $("sky").addEventListener("pointerup", () => { drag = null; if (state.view === "inside") $("sky").style.cursor = "grab"; });
  const onResize = () => draw();
  window.addEventListener("resize", onResize);

  const load = f => fetch(BASE + f).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(raw => Object.assign(expand(raw), { raw, stats: raw.stats }));
  const AREA = {};

  // The address keeps the settings. The listeners are on the root, so they run after the
  // handler of the control. replaceState adds no entry for the Back button.
  let live = true, timer = null;
  const settings = () => ({
    area: state.area, detail: SIZES.length ? detailOf(SIZES[+$("size").value].file) : initial.detail, layout: state.full,
    view: state.view, color: state.color, borders: state.seams, frame: state.v4, marks: state.cut, cut: state.fix,
    radius: parseFloat($("radius").value), section: state.sel + 1, yaw: toHeading(state.yaw), pitch: toDegrees(state.pitch),
  });
  function save() {
    clearTimeout(timer);
    if (!live || !D) return;
    timer = setTimeout(() => {
      const { pathname, search, hash } = window.location, next = formatSettings(settings(), search);
      if (next !== search) window.history.replaceState(null, "", pathname + next + hash);
    }, SAVE_MS);
  }
  const SAVE_ON = ["click", "input", "change", "keydown", "pointerup"];
  SAVE_ON.forEach(type => root.addEventListener(type, save));

  // Set the controls that do not need the data.
  ["area", "layout", "color", "fix"].forEach(name => press(name, state[name]));
  $("t-seams").checked = state.seams; $("t-v4").checked = state.v4; $("t-cut").checked = state.cut;
  $("radius").value = initial.radius;
  setView(state.view);

  // Show the tile size and the section of the address. If that size does not load, show the full size.
  function start() {
    const at = SIZES.findIndex(z => detailOf(z.file) === initial.detail), i = at < 0 ? FULL : at;
    const show = () => {
      if (i !== FULL && SIZE_CACHE[SIZES[i].file]) { $("size").value = i; loadSize(i); } else setLayout(state.full);
      if (initial.section > 0 && initial.section <= D.raw.sections.length) { state.sel = initial.section - 1; catalog(); draw(); }
    };
    if (i === FULL) return show();
    return load(SIZES[i].file).then(d => { SIZE_CACHE[SIZES[i].file] = d; }).catch(() => {}).then(show);
  }
  Promise.all([load("dome.json"), load("dome15.json"), fetch(BASE + "sizes.json").then(r => r.json()).catch(() => null),
    load("cap_dome.json"), load("cap_dome15.json"), fetch(BASE + "cap_sizes.json").then(r => r.json()).catch(() => null)]).then(([a, b, idx, ca, cb, cidx]) => {
    AREA.all = { zero: a, cuts: b, sizes: idx || [], full: "dome.json" };
    AREA.cap = { zero: ca, cuts: cb, sizes: cidx || [], full: "cap_dome.json" };
    useArea(AREA[state.area]);
    return start();
  }).catch(err => { $("lede").innerHTML += ` <span class="err">The dome data did not load (${err.message}). Reload the page to try again.</span>`; });
  return () => {
    live = false;
    clearTimeout(timer);
    window.removeEventListener('resize', onResize);
    SAVE_ON.forEach(type => root.removeEventListener(type, save));
  }
}
