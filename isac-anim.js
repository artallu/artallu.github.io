/* Illustrative animations for "The network as a third eye". Plain canvas, no libraries.
   These are schematic illustrations of the idea, not simulation output: 2D geometry, made-up positions. */
const ISAC = (() => {
  const C = { bg: "#0b1222", road: "#1a2438", lane: "#334155", build: "#273449", buildEdge: "#3b4a63",
    foot: "#222d42", bus: "#f59e0b", car: "#f1f5f9", ped: "#f43f5e", site: "#38bdf8", ok: "#38bdf8",
    bad: "#ef4444", warn: "#fbbf24", muted: "#94a3b8", text: "#e2e8f0" };
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------------- world (logical 900 x 420, y down = south) ----------------
  const W = 900, H = 420;
  const BUILD = [[0, 0, 250, 88], [280, 0, 330, 88], [640, 0, 260, 88], [0, 368, 220, 52], [250, 368, 360, 52],
    [640, 368, 260, 52]];
  const BUS = [430, 292, 140, 34];                       // x, y, w, h; faces west (front at x = 430)
  const SITES = [{ id: "A", x: 330, y: 96, kind: "lamp post" }, { id: "B", x: 236, y: 360, kind: "facade" },
    { id: "C", x: 650, y: 96, kind: "lamp post" }, { id: "D", x: 120, y: 92, kind: "facade" }];

  function segRect(ax, ay, bx, by, r) {               // does segment a-b cross rectangle r? (Liang-Barsky)
    const [x, y, w, h] = r; let t0 = 0, t1 = 1; const dx = bx - ax, dy = by - ay;
    const p = [-dx, dx, -dy, dy], q = [ax - x, x + w - ax, ay - y, y + h - ay];
    for (let i = 0; i < 4; i++) {
      if (p[i] === 0) { if (q[i] < 0) return false; continue; }
      const t = q[i] / p[i];
      if (p[i] < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; }
    }
    return t0 < t1 && t1 > 0.001 && t0 < 0.999;
  }
  const los = (a, b, obst) => !obst.some(r => segRect(a.x, a.y, b.x, b.y, r));

  function fit(cv) {                                   // scale the logical world into the canvas
    const g = cv.getContext("2d"); const s = Math.min(cv.width / W, cv.height / H);
    g.setTransform(s, 0, 0, s, (cv.width - W * s) / 2, (cv.height - H * s) / 2); return g;
  }

  function drawWorld(g) {
    g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
    g.fillStyle = C.foot; g.fillRect(0, 88, W, 36); g.fillRect(0, 330, W, 38);
    g.fillStyle = C.road; g.fillRect(0, 124, W, 206);
    g.strokeStyle = C.lane; g.setLineDash([18, 16]); g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, 227); g.lineTo(W, 227); g.stroke(); g.setLineDash([]);
    for (const [x, y, w, h] of BUILD) { g.fillStyle = C.build; g.fillRect(x, y, w, h);
      g.strokeStyle = C.buildEdge; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); }
    const [bx, by, bw, bh] = BUS;
    g.fillStyle = C.bus; g.fillRect(bx, by, bw, bh);
    g.fillStyle = "rgba(15,23,42,0.55)"; for (let i = 0; i < 6; i++) g.fillRect(bx + 14 + i * 20, by + 5, 12, 8);
    g.fillStyle = "#0f172a"; g.font = "bold 13px Inter, sans-serif"; g.fillText("BUS", bx + bw / 2 - 14, by + bh - 6);
  }

  function drawSite(g, s, on, t) {
    g.fillStyle = on ? C.site : "#475569";
    g.beginPath(); g.moveTo(s.x, s.y - 9); g.lineTo(s.x - 8, s.y + 6); g.lineTo(s.x + 8, s.y + 6); g.closePath(); g.fill();
    if (on && !reduce) {                               // sensing pulses
      for (let k = 0; k < 2; k++) {
        const ph = ((t * 0.6 + k * 0.5 + s.x * 0.001) % 1);
        g.strokeStyle = `rgba(56,189,248,${0.35 * (1 - ph)})`; g.lineWidth = 1.5;
        g.beginPath(); g.arc(s.x, s.y, 10 + ph * 120, 0, 2 * Math.PI); g.stroke();
      }
    }
    g.fillStyle = C.text; g.font = "12px 'JetBrains Mono', monospace"; g.fillText(s.id, s.x + 10, s.y - 6);
  }

  function drawCar(g, x, y, braking) {
    g.fillStyle = C.car; g.beginPath(); g.roundRect ? g.roundRect(x, y - 13, 46, 26, 6) : g.rect(x, y - 13, 46, 26); g.fill();
    g.fillStyle = "#0f172a"; g.fillRect(x + 8, y - 9, 10, 18);
    if (braking) { g.fillStyle = C.bad; g.fillRect(x + 43, y - 12, 4, 7); g.fillRect(x + 43, y + 5, 4, 7); }
  }
  function drawPed(g, p, t) {
    g.fillStyle = C.ped; g.beginPath(); g.arc(p.x, p.y, 7, 0, 2 * Math.PI); g.fill();
    g.strokeStyle = "rgba(244,63,94,0.5)"; g.lineWidth = 2; g.beginPath(); g.arc(p.x, p.y, 11 + 2 * Math.sin(t * 6), 0, 2 * Math.PI); g.stroke();
  }

  function shadow(g, eye) {                            // region the car cannot see behind the bus
    const [x, y, w, h] = BUS; const cs = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]];
    const ang = cs.map(([cx, cy]) => Math.atan2(cy - eye.y, cx - eye.x));
    let lo = 0, hi = 0; ang.forEach((a, i) => { if (a < ang[lo]) lo = i; if (a > ang[hi]) hi = i; });
    const far = 1400;
    g.fillStyle = "rgba(2,6,23,0.55)"; g.beginPath();
    g.moveTo(...cs[lo]); g.lineTo(eye.x + far * Math.cos(ang[lo]), eye.y + far * Math.sin(ang[lo]));
    g.lineTo(eye.x + far * Math.cos(ang[hi]), eye.y + far * Math.sin(ang[hi])); g.lineTo(...cs[hi]); g.closePath(); g.fill();
  }

  function label(g, txt, x, y, col) {
    g.font = "13px 'JetBrains Mono', monospace"; const w = g.measureText(txt).width + 14;
    g.fillStyle = "rgba(15,23,42,0.85)"; g.fillRect(x, y - 15, w, 22);
    g.strokeStyle = col; g.lineWidth = 1; g.strokeRect(x + 0.5, y - 14.5, w - 1, 21);
    g.fillStyle = col; g.fillText(txt, x + 7, y);
  }

  function controlsFor(cv, items) {
    const box = document.createElement("div"); box.className = "controls"; cv.insertAdjacentElement("afterend", box);
    items.forEach(el => box.appendChild(el)); return box;
  }
  function button(text, fn) { const b = document.createElement("button"); b.textContent = text; b.onclick = fn; return b; }

  // ---------------- 1. animated scene ----------------
  function scene(id, opts = {}) {
    const cv = document.getElementById(id); if (!cv) return;
    const g0 = cv.getContext("2d"); let t = 0, last = null, paused = reduce, car, ped, warned, braking, v;
    const on = SITES.map(() => true);
    function reset() { car = { x: 940, y: 262 }; v = 70; ped = { x: 405, y: 352 }; warned = false; braking = false; t = 0; }
    reset();
    if (!opts.compact) {
      const pb = button(paused ? "Play" : "Pause", () => { paused = !paused; pb.textContent = paused ? "Play" : "Pause"; });
      const items = [pb, button("Replay", reset)];
      SITES.forEach((s, i) => { const l = document.createElement("label"); const c = document.createElement("input");
        c.type = "checkbox"; c.checked = true; c.onchange = () => { on[i] = c.checked; reset(); };
        l.append(c, `site ${s.id}`); items.push(l); });
      controlsFor(cv, items);
    }
    function frame(ts) {
      const dt = last === null ? 0 : Math.min(0.05, (ts - last) / 1000); last = ts;
      if (!paused) {
        t += dt;
        if (t > 1.2 && ped.y > 112) ped.y -= 26 * dt;                      // steps out and crosses north
        if (braking) v = Math.max(0, v - 60 * dt);
        car.x -= v * dt;
        if (car.x < -80 || t > 16) reset();
      }
      const g = fit(cv); g0.clearRect(0, 0, cv.width, cv.height); drawWorld(g);
      const eye = { x: car.x, y: car.y };
      if (car.x > 570) shadow(g, eye);
      const obst = [BUS, ...BUILD];
      const pedVisibleToCar = car.x < 430 || los(eye, ped, obst);
      const seen = [];
      SITES.forEach((s, i) => {
        if (on[i] && t > 1.2 && los(s, ped, BUILD.concat([BUS]))) {
          seen.push(s); g.strokeStyle = "rgba(56,189,248,0.8)"; g.lineWidth = 1.6; g.setLineDash([6, 5]);
          g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(ped.x, ped.y); g.stroke(); g.setLineDash([]);
        }
      });
      SITES.forEach((s, i) => drawSite(g, s, on[i], t));
      if (seen.length >= 2 && !pedVisibleToCar && car.x > 440) warned = true;
      if (warned && !braking && car.x < 860) braking = true;
      if (warned) {                                                          // warning link from the nearest seeing site
        const s = (seen.length ? seen : SITES).reduce((a, b) => Math.hypot(a.x - car.x, a.y - car.y) < Math.hypot(b.x - car.x, b.y - car.y) ? a : b);
        g.strokeStyle = C.warn; g.lineWidth = 2; g.setLineDash([3, 6]); g.lineDashOffset = -t * 40;
        g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(car.x + 20, car.y); g.stroke(); g.setLineDash([]);
      }
      drawCar(g, car.x, car.y, braking);
      if (t > 0.3) drawPed(g, ped, t);
      if (!opts.compact) {
        label(g, pedVisibleToCar ? "car: pedestrian visible" : "car: pedestrian hidden by the bus", 12, 150,
          pedVisibleToCar ? C.ok : C.bad);
        label(g, `network: ${seen.length} site${seen.length === 1 ? "" : "s"} in line of sight`, 12, 178,
          seen.length >= 2 ? C.ok : C.muted);
        if (warned) label(g, "warning sent to the car", 12, 206, C.warn);
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  // ---------------- 2. sight lines and Doppler explorer ----------------
  function geometry(id) {
    const cv = document.getElementById(id); if (!cv) return;
    const on = SITES.map(() => true); let py = 352, heading = 90;
    const sl = document.createElement("input"); sl.type = "range"; sl.min = 0; sl.max = 100; sl.value = 0;
    sl.oninput = () => { py = 352 - 2.3 * sl.value; draw(); };
    const hd = document.createElement("select");
    [["walking north", 90], ["walking north-east", 45], ["walking east", 0]].forEach(([n, v]) => {
      const o = document.createElement("option"); o.textContent = n; o.value = v; hd.appendChild(o); });
    hd.style.background = "#1e293b"; hd.style.color = "#e2e8f0"; hd.onchange = () => { heading = +hd.value; draw(); };
    const lab = document.createElement("label"); lab.append("pedestrian position ", sl);
    const items = [lab, hd];
    SITES.forEach((s, i) => { const l = document.createElement("label"); const c = document.createElement("input");
      c.type = "checkbox"; c.checked = true; c.onchange = () => { on[i] = c.checked; draw(); }; l.append(c, `site ${s.id}`); items.push(l); });
    controlsFor(cv, items);

    function draw() {
      const g = fit(cv); cv.getContext("2d").clearRect(0, 0, cv.width, cv.height); drawWorld(g);
      const car = { x: 700, y: 262 }, ped = { x: 405, y: py }, obst = [BUS, ...BUILD];
      shadow(g, car);
      const vx = Math.cos(heading * Math.PI / 180), vy = -Math.sin(heading * Math.PI / 180);  // unit walking direction
      const rows = [];
      SITES.forEach((s, i) => {
        if (!on[i]) return;
        const vis = los(s, ped, obst);
        const dx = ped.x - s.x, dy = ped.y - s.y, r = Math.hypot(dx, dy);
        const vr = Math.abs((dx * vx + dy * vy) / r);                       // share of the speed that is radial
        const notch = vr < 0.35;
        const col = !vis ? C.bad : notch ? C.warn : C.ok;
        g.strokeStyle = col; g.lineWidth = 1.8; g.setLineDash(vis ? [] : [5, 6]);
        g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(ped.x, ped.y); g.stroke(); g.setLineDash([]);
        rows.push({ s, vis, vr, notch, col });
      });
      SITES.forEach((s, i) => drawSite(g, s, on[i], 0));
      const carSees = los(car, ped, obst);
      g.strokeStyle = carSees ? C.ok : C.bad; g.setLineDash([2, 5]); g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(car.x, car.y); g.lineTo(ped.x, ped.y); g.stroke(); g.setLineDash([]);
      drawCar(g, car.x, car.y, false); drawPed(g, ped, 0);
      g.strokeStyle = C.ped; g.lineWidth = 2; g.beginPath(); g.moveTo(ped.x, ped.y);                 // walking arrow
      g.lineTo(ped.x + 26 * vx, ped.y + 26 * vy); g.stroke();
      // panel: radial share per site
      const px = 690, py0 = 112; g.fillStyle = "rgba(15,23,42,0.88)"; g.fillRect(px - 10, py0 - 20, 215, 40 + 26 * rows.length);
      g.font = "12px 'JetBrains Mono', monospace"; g.fillStyle = C.text; g.fillText("site  sight  |v_r| / |v|", px, py0);
      rows.forEach((o, k) => {
        const y = py0 + 22 + 26 * k;
        g.fillStyle = C.text; g.fillText(o.s.id, px + 6, y + 4);
        g.fillStyle = o.vis ? C.ok : C.bad; g.fillText(o.vis ? "LOS" : "NLOS", px + 40, y + 4);
        g.fillStyle = "#334155"; g.fillRect(px + 92, y - 6, 100, 10);
        g.fillStyle = o.vis ? (o.notch ? C.warn : C.ok) : "#475569"; g.fillRect(px + 92, y - 6, 100 * o.vr, 10);
      });
      const useful = rows.filter(o => o.vis && !o.notch).length;
      label(g, carSees ? "car: pedestrian visible" : "car: pedestrian hidden", 12, 150, carSees ? C.ok : C.bad);
      label(g, `sites with sight and Doppler: ${useful}`, 12, 178, useful >= 2 ? C.ok : C.warn);
    }
    draw();
  }

  // ---------------- 3. conceptual range-Doppler map ----------------
  function rdmap(id) {
    const cv = document.getElementById(id); if (!cv) return;
    const NR = 96, ND = 64; let mti = false, cfar = false, paused = reduce, t = 0, last = null;
    const mk = (txt, fn) => { const l = document.createElement("label"); const c = document.createElement("input");
      c.type = "checkbox"; c.onchange = () => fn(c.checked); l.append(c, txt); return l; };
    const pb = button(paused ? "Play" : "Pause", () => { paused = !paused; pb.textContent = paused ? "Play" : "Pause"; });
    controlsFor(cv, [pb, mk("MTI (remove static echoes)", v => mti = v), mk("CFAR detections", v => cfar = v)]);
    const statics = Array.from({ length: 9 }, (_, i) => ({ r: 10 + i * 9.5 + (i % 3) * 2, a: 2.5 + (i % 4) }));
    let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
    function frame(ts) {
      const dt = last === null ? 0 : Math.min(0.05, (ts - last) / 1000); last = ts; if (!paused) t += dt;
      const targets = [{ r: 30 + 8 * Math.sin(t * 0.4), d: 4 + 2 * Math.sin(t * 0.7), a: 1.6, name: "pedestrian" },
        { r: (70 - 9 * t) % 80 + 12, d: -22, a: 3.0, name: "car" }];
      const P = new Float32Array(NR * ND);
      for (let i = 0; i < NR; i++) for (let j = 0; j < ND; j++) {
        const d = j - ND / 2; let p = 0.025 * (gauss() ** 2 + gauss() ** 2);
        if (!mti) for (const s of statics) p += s.a * Math.exp(-((i - s.r) ** 2) / 1.2 - (d ** 2) / 0.5);
        else for (const s of statics) p += 0.04 * s.a * Math.exp(-((i - s.r) ** 2) / 1.2 - (d ** 2) / 0.5);
        for (const q of targets) p += q.a * Math.exp(-((i - q.r) ** 2) / 1.5 - ((d - q.d) ** 2) / 1.2);
        P[i * ND + j] = p;
      }
      const g = cv.getContext("2d"); const cw = cv.width, ch = cv.height, m = { l: 56, b: 36, t: 14, r: 14 };
      g.fillStyle = C.bg; g.fillRect(0, 0, cw, ch);
      const cwid = (cw - m.l - m.r) / ND, chei = (ch - m.t - m.b) / NR;
      for (let i = 0; i < NR; i++) for (let j = 0; j < ND; j++) {
        const v = Math.max(0, Math.min(1, (10 * Math.log10(P[i * ND + j] + 1e-6) + 18) / 26));   // dB, 26 dB range
        g.fillStyle = `hsl(${225 - 190 * v}, 85%, ${6 + 52 * v}%)`;
        g.fillRect(m.l + j * cwid, ch - m.b - (i + 1) * chei, cwid + 0.5, chei + 0.5);
      }
      if (cfar) {                                       // cell-averaging CFAR, for illustration
        g.strokeStyle = "#f8fafc"; g.lineWidth = 1.2;
        for (let i = 4; i < NR - 4; i++) for (let j = 4; j < ND - 4; j++) {
          const c = P[i * ND + j]; let s = 0, n = 0;
          for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) {
            if (Math.abs(a) <= 1 && Math.abs(b) <= 1) continue; s += P[(i + a) * ND + j + b]; n++; }
          let peak = true; for (let a = -1; a <= 1 && peak; a++) for (let b = -1; b <= 1; b++) if (P[(i + a) * ND + j + b] > c) { peak = false; break; }
          if (peak && c > 12 * s / n && c > 0.5) g.strokeRect(m.l + (j - 1.5) * cwid, ch - m.b - (i + 2.5) * chei, 4 * cwid, 4 * chei);
        }
      }
      g.fillStyle = C.muted; g.font = "12px 'JetBrains Mono', monospace";
      g.fillText("Doppler (radial velocity)  →", m.l + (cw - m.l) / 2 - 110, ch - 10);
      g.fillText("0", m.l + (ND / 2) * cwid - 4, ch - m.b + 14);
      g.save(); g.translate(18, ch / 2 + 30); g.rotate(-Math.PI / 2); g.fillText("range  →", 0, 0); g.restore();
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  // ---------------- 4. pipeline highlighter ----------------
  function pipeline(id) {
    const el = document.getElementById(id); if (!el) return; const st = [...el.querySelectorAll(".stage")]; let k = 0;
    const step = () => { st.forEach((s, i) => s.classList.toggle("on", i === k)); k = (k + 1) % st.length; };
    step(); if (!reduce) setInterval(step, 1800);
    st.forEach((s, i) => s.addEventListener("mouseenter", () => { k = i; step(); }));
  }

  return { scene, geometry, rdmap, pipeline };
})();
