// Revier – Dorf & Kampf (Clash-of-Clans-Stil): Gebäude, Truppen, Simulation, Zeichnen
(function (root) {
  const GRID = 16, OFF = 3, N = GRID + 2 * OFF; // Dorf 16×16, Kampffeld 22×22
  const lv = (a, l) => a[Math.min(a.length, Math.max(1, l)) - 1];

  // ---------- Gebäude ----------
  const B = {
    burg:    { name: 'Burg',      icon: '🏰', size: 3, hp: [2000, 2500, 3000, 3600, 4300], text: 'Dein Rathaus. Fällt sie, gibt es einen Stern.' },
    kanone:  { name: 'Kanone',    icon: '💣', size: 2, hp: [420, 540, 660, 800, 950], dmg: [24, 32, 40, 50, 62], rate: .9, range: 4.5, def: true, cost: [150, 300, 600, 1000, 1600], text: 'Schiesst schwere Kugeln auf Bodentruppen in der Nähe.' },
    bogen:   { name: 'Bogenturm', icon: '🏹', size: 2, hp: [360, 460, 570, 690, 820], dmg: [13, 17, 22, 28, 35], rate: .55, range: 6, def: true, cost: [200, 400, 750, 1200, 1900], text: 'Grosse Reichweite, schnelle Pfeile.' },
    moerser: { name: 'Mörser',    icon: '🎯', size: 2, hp: [480, 600, 730, 870, 1020], dmg: [38, 50, 64, 80, 98], rate: 3, range: 8, min: 2.5, splash: 1.6, def: true, cost: [450, 800, 1300, 2000, 3000], text: 'Flächenschaden auf grosse Distanz, aber blind im Nahbereich.' },
    mine:    { name: 'Goldmine',  icon: '🪙', size: 2, hp: [300, 380, 460, 550, 650], prod: [20, 30, 45, 60, 80], cost: [100, 200, 400, 700, 1100], text: 'Produziert Coins pro Stunde (max. 8 Std. Lager).' },
    kaserne: { name: 'Kaserne',   icon: '⛺', size: 2, hp: [420, 520, 640, 760, 900], bonus: [.1, .2, .3, .4, .5], cost: [250, 500, 900, 1400, 2100], text: 'Mehr Truppenplätze: +10 % pro Stufe.' }
  };
  const LIMIT = {
    kanone: L => Math.min(4, 1 + Math.floor(L / 2)),
    bogen: L => Math.min(4, 1 + Math.floor(L / 2)),
    moerser: L => Math.min(2, Math.floor((L - 1) / 2)),
    mine: L => Math.min(3, 1 + Math.floor(L / 3)),
    kaserne: L => Math.min(2, 1 + Math.floor(L / 4)),
    burg: () => 1
  };
  const maxLevel = L => Math.min(5, 1 + Math.floor(L / 2));

  // ---------- Truppen ----------
  const U = {
    krieger: { name: 'Krieger', icon: '⚔️', space: 1, hp: 75, dps: 13, speed: 1.7, range: .6, text: 'Robuster Nahkämpfer, greift alles an.' },
    bogner:  { name: 'Bogner',  icon: '🏹', space: 1, hp: 32, dps: 9, speed: 1.9, range: 3.4, ranged: true, text: 'Schiesst aus Distanz, aber zerbrechlich.' },
    riese:   { name: 'Riese',   icon: '🗿', space: 5, hp: 480, dps: 15, speed: 1.0, range: .7, pref: 'def', text: 'Sehr zäh, geht zuerst auf Verteidigungen los.' }
  };

  function defaultBase() {
    return { b: [{ t: 'burg', l: 1, x: 6, y: 6 }, { t: 'kanone', l: 1, x: 3, y: 7 }, { t: 'bogen', l: 1, x: 10, y: 6 }, { t: 'mine', l: 1, x: 7, y: 11 }] };
  }
  // Daten anderer Spieler prüfen (Typen, Stufen, Positionen, Überlappungen)
  function clean(base) {
    const out = { b: [] };
    for (const x of (base && Array.isArray(base.b) ? base.b : []).slice(0, 40)) {
      if (!B[x.t]) continue;
      const it = { t: x.t, l: Math.min(5, Math.max(1, x.l | 0)), x: x.x | 0, y: x.y | 0 };
      if (canPlace(out, it.t, it.x, it.y)) out.b.push(it);
    }
    if (!out.b.some(x => x.t === 'burg')) { const d = defaultBase().b[0]; if (canPlace(out, 'burg', d.x, d.y)) out.b.unshift(d); else return defaultBase(); }
    return out;
  }
  function canPlace(base, t, x, y, skip = -1) {
    const s = B[t].size;
    if (x < 0 || y < 0 || x + s > GRID || y + s > GRID) return false;
    return base.b.every((o, i) => i === skip || x + s <= o.x || o.x + B[o.t].size <= x || y + s <= o.y || o.y + B[o.t].size <= y);
  }
  function freeSpot(base, t) {
    const s = B[t].size, c = (GRID - s) / 2; const spots = [];
    for (let y = 0; y <= GRID - s; y++) for (let x = 0; x <= GRID - s; x++) spots.push([x, y, Math.hypot(x - c, y - c)]);
    spots.sort((a, b) => a[2] - b[2]);
    const f = spots.find(([x, y]) => canPlace(base, t, x, y)); return f ? { x: f[0], y: f[1] } : null;
  }

  // ---------- Zeichnen ----------
  const COL = { grass: '#8bc56b', grass2: '#82bd62', pad: '#c9a96a', padDk: '#a98a52', ink: '#2a1f1a' };
  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function drawGround(c, T, n, off) {
    c.fillStyle = COL.grass; c.fillRect(0, 0, n * T, n * T);
    c.fillStyle = COL.grass2;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if ((x + y) % 2) c.fillRect(x * T, y * T, T, T);
    if (off) { c.strokeStyle = 'rgba(255,255,255,.18)'; c.lineWidth = 1; c.strokeRect(off * T + .5, off * T + .5, GRID * T - 1, GRID * T - 1); }
  }
  function drawBuilding(c, T, o, px, py, opts) {
    const d = B[o.t], s = d.size * T, cx = px + s / 2, cy = py + s / 2;
    if (o.dead) { c.fillStyle = 'rgba(60,50,40,.35)'; rr(c, px + T * .2, py + T * .2, s - T * .4, s - T * .4, T * .2); c.fill(); c.fillStyle = '#6b5d4f'; for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(px + s * (.25 + .12 * i), py + s * (.35 + (i % 2) * .3), T * .14, 0, 7); c.fill(); } return; }
    c.fillStyle = 'rgba(0,0,0,.18)'; rr(c, px + T * .18, py + T * .28, s - T * .3, s - T * .3, T * .25); c.fill();
    c.fillStyle = COL.pad; rr(c, px + T * .1, py + T * .1, s - T * .2, s - T * .2, T * .25); c.fill();
    c.strokeStyle = COL.padDk; c.lineWidth = Math.max(1, T * .06); c.stroke();
    c.save(); c.translate(cx, cy);
    const k = T / 20;
    if (o.t === 'burg') {
      if (opts.castleImg && opts.castleImg.complete && opts.castleImg.naturalWidth) c.drawImage(opts.castleImg, -s * .55, -s * .62, s * 1.1, s * 1.1);
      else { c.fillStyle = '#a7adb3'; c.fillRect(-s * .35, -s * .3, s * .7, s * .6); }
    } else if (o.t === 'kanone') {
      c.fillStyle = '#5b4632'; c.beginPath(); c.arc(0, 0, 13 * k, 0, 7); c.fill();
      c.rotate(o.angle || -Math.PI / 4);
      c.fillStyle = '#2f3237'; rr(c, -4 * k, -6 * k, 26 * k, 12 * k, 5 * k); c.fill();
      c.fillStyle = '#3d4148'; c.beginPath(); c.arc(0, 0, 9 * k, 0, 7); c.fill();
    } else if (o.t === 'bogen') {
      c.fillStyle = '#8a5a3a'; c.fillRect(-14 * k, -14 * k, 28 * k, 28 * k);
      c.fillStyle = '#a9714b'; c.fillRect(-11 * k, -11 * k, 22 * k, 22 * k);
      c.strokeStyle = '#6b4128'; c.lineWidth = 2 * k; c.beginPath(); c.moveTo(-11 * k, -11 * k); c.lineTo(11 * k, 11 * k); c.moveTo(11 * k, -11 * k); c.lineTo(-11 * k, 11 * k); c.stroke();
      c.fillStyle = '#d63384'; c.beginPath(); c.arc(0, -2 * k, 5 * k, 0, 7); c.fill();
      c.fillStyle = '#f6d7c3'; c.beginPath(); c.arc(0, -4 * k, 3 * k, 0, 7); c.fill();
    } else if (o.t === 'moerser') {
      c.fillStyle = '#7d868e'; c.beginPath(); c.arc(0, 0, 15 * k, 0, 7); c.fill();
      c.fillStyle = '#5c646b'; c.beginPath(); c.arc(0, 0, 10 * k, 0, 7); c.fill();
      c.fillStyle = '#23262a'; c.beginPath(); c.arc(0, 0, 6 * k, 0, 7); c.fill();
    } else if (o.t === 'mine') {
      c.fillStyle = '#6b4a2f'; c.beginPath(); c.moveTo(-15 * k, 12 * k); c.lineTo(0, -14 * k); c.lineTo(15 * k, 12 * k); c.closePath(); c.fill();
      c.fillStyle = '#2a1f1a'; c.beginPath(); c.arc(0, 8 * k, 6 * k, Math.PI, 0); c.fill();
      c.fillStyle = '#f2c14e'; for (const [x, y] of [[-8, 12], [-3, 14], [4, 13], [9, 11]]) { c.beginPath(); c.arc(x * k, y * k, 3 * k, 0, 7); c.fill(); }
    } else if (o.t === 'kaserne') {
      c.fillStyle = '#c0392b'; c.beginPath(); c.moveTo(-16 * k, 12 * k); c.lineTo(0, -14 * k); c.lineTo(16 * k, 12 * k); c.closePath(); c.fill();
      c.fillStyle = '#962d22'; c.beginPath(); c.moveTo(0, -14 * k); c.lineTo(16 * k, 12 * k); c.lineTo(0, 12 * k); c.closePath(); c.fill();
      c.fillStyle = '#2a1f1a'; c.beginPath(); c.moveTo(-5 * k, 12 * k); c.lineTo(0, 2 * k); c.lineTo(5 * k, 12 * k); c.fill();
      c.fillStyle = '#f2c14e'; c.fillRect(-1 * k, -22 * k, 1.6 * k, 9 * k); c.fillRect(0, -22 * k, 7 * k, 4 * k);
    }
    c.restore();
    // Stufe
    if (opts.levels !== false && o.t !== 'burg') {
      c.fillStyle = 'rgba(20,32,26,.85)'; c.beginPath(); c.arc(px + s - T * .3, py + s - T * .3, T * .26, 0, 7); c.fill();
      c.fillStyle = '#fff'; c.font = `700 ${Math.round(T * .34)}px Barlow, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(o.l, px + s - T * .3, py + s - T * .28);
    }
    if (o.hp != null && o.hp < o.max) hpBar(c, px + s * .15, py - T * .05, s * .7, T * .14, o.hp / o.max, '#5bd17a');
  }
  function hpBar(c, x, y, w, h, f, col) { c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(x, y, w, h); c.fillStyle = f > .3 ? col : '#e4572e'; c.fillRect(x, y, w * Math.max(0, f), h); }

  // Dorf zeichnen (Editor & Vorschau)
  function drawBase(cv, base, opts = {}) {
    const dpr = root.devicePixelRatio || 1, W = cv.clientWidth; cv.width = W * dpr; cv.height = W * dpr;
    const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const T = W / GRID; drawGround(c, T, GRID, 0);
    if (opts.grid) { c.strokeStyle = 'rgba(255,255,255,.15)'; c.lineWidth = 1; for (let i = 1; i < GRID; i++) { c.beginPath(); c.moveTo(i * T, 0); c.lineTo(i * T, W); c.moveTo(0, i * T); c.lineTo(W, i * T); c.stroke(); } }
    base.b.forEach((o, i) => {
      drawBuilding(c, T, o, o.x * T, o.y * T, opts);
      if (i === opts.sel) { c.strokeStyle = '#fff'; c.lineWidth = 3; c.setLineDash([6, 4]); c.strokeRect(o.x * T + 2, o.y * T + 2, B[o.t].size * T - 4, B[o.t].size * T - 4); c.setLineDash([]); }
    });
    if (opts.ghost) { const g = opts.ghost, s = B[g.t].size * T; c.fillStyle = g.ok ? 'rgba(91,209,122,.45)' : 'rgba(228,87,46,.5)'; c.fillRect(g.x * T, g.y * T, s, s); }
    return T;
  }

  // ---------- Kampf-Simulation ----------
  class Sim {
    constructor(base, defLevel, army, opts = {}) {
      this.opts = opts; this.time = 0; this.limit = 90; this.over = false;
      const mul = 1 + .05 * (Math.max(1, defLevel) - 1);
      this.bs = clean(base).b.map(o => {
        const d = B[o.t], hp = Math.round(lv(d.hp, o.l) * mul);
        return Object.assign({}, o, { gx: o.x + OFF, gy: o.y + OFF, size: d.size, hp, max: hp, cool: Math.random() * .5, angle: -Math.PI / 4 });
      });
      this.total = this.bs.length; this.units = []; this.shots = []; this.fx = [];
      this.left = Object.assign({}, army); this.deployed = 0;
      // Verbotene Zone: 1 Feld um jedes Gebäude
      this.block = new Set();
      for (const b of this.bs) for (let y = b.gy - 1; y < b.gy + b.size + 1; y++) for (let x = b.gx - 1; x < b.gx + b.size + 1; x++) this.block.add(x + ',' + y);
    }
    canDeploy(x, y) { return x >= 0 && y >= 0 && x < N && y < N && !this.block.has(Math.floor(x) + ',' + Math.floor(y)); }
    deploy(t, x, y) {
      if (this.over || !(this.left[t] > 0) || !this.canDeploy(x, y)) return false;
      this.left[t]--; this.deployed++;
      const u = U[t]; this.units.push({ t, x: x + (Math.random() - .5) * .3, y: y + (Math.random() - .5) * .3, hp: u.hp, max: u.hp, cool: 0, tgt: null, jx: (Math.random() - .5) * .5, jy: (Math.random() - .5) * .5 });
      return true;
    }
    get destroyed() { return this.bs.filter(b => b.dead).length; }
    get pct() { return Math.round(this.destroyed / this.total * 100); }
    get stars() { return (this.pct >= 50 ? 1 : 0) + (this.bs.some(b => b.t === 'burg' && b.dead) ? 1 : 0) + (this.pct >= 100 ? 1 : 0); }
    rectDist(x, y, b) { const dx = Math.max(b.gx - x, 0, x - (b.gx + b.size)), dy = Math.max(b.gy - y, 0, y - (b.gy + b.size)); return Math.hypot(dx, dy); }
    pick(u) {
      const def = U[u.t].pref === 'def';
      let alive = this.bs.filter(b => !b.dead);
      if (def && alive.some(b => B[b.t].def)) alive = alive.filter(b => B[b.t].def);
      let best = null, bd = 1e9;
      for (const b of alive) { const d = this.rectDist(u.x, u.y, b); if (d < bd) { bd = d; best = b; } }
      return best;
    }
    step(dt) {
      if (this.over) return;
      this.time += dt;
      // Truppen
      for (const u of this.units) {
        if (u.hp <= 0) continue;
        const d = U[u.t];
        if (!u.tgt || u.tgt.dead) u.tgt = this.pick(u);
        const b = u.tgt; if (!b) continue;
        const dist = this.rectDist(u.x, u.y, b);
        if (dist > d.range) {
          const tx = Math.min(Math.max(u.x, b.gx + .2), b.gx + b.size - .2) + u.jx * .5, ty = Math.min(Math.max(u.y, b.gy + .2), b.gy + b.size - .2) + u.jy * .5;
          const vx = tx - u.x, vy = ty - u.y, l = Math.hypot(vx, vy) || 1;
          u.x += vx / l * d.speed * dt; u.y += vy / l * d.speed * dt; u.walk = (u.walk || 0) + dt;
        } else {
          u.cool -= dt;
          if (u.cool <= 0) {
            u.cool = 1;
            if (d.ranged) this.shots.push({ kind: 'arrow', x: u.x, y: u.y, tx: b.gx + b.size / 2, ty: b.gy + b.size / 2, sp: 12, dmg: d.dps, b });
            else { this.hitB(b, d.dps); u.swing = .25; }
          }
        }
        if (u.swing) u.swing = Math.max(0, u.swing - dt);
      }
      // Verteidigung
      for (const b of this.bs) {
        const d = B[b.t]; if (b.dead || !d.def) continue;
        b.cool -= dt; if (b.cool > 0) continue;
        let tgt = null, td = 1e9;
        const cx = b.gx + b.size / 2, cy = b.gy + b.size / 2;
        for (const u of this.units) { if (u.hp <= 0) continue; const dd = Math.hypot(u.x - cx, u.y - cy); if (dd <= d.range && (!d.min || dd >= d.min) && dd < td) { td = dd; tgt = u; } }
        if (!tgt) continue;
        b.cool = d.rate; b.angle = Math.atan2(tgt.y - cy, tgt.x - cx);
        const dmg = lv(d.dmg, b.l);
        if (b.t === 'kanone') this.shots.push({ kind: 'ball', x: cx, y: cy, tx: tgt.x, ty: tgt.y, sp: 11, dmg, u: tgt });
        else if (b.t === 'bogen') this.shots.push({ kind: 'arrow', x: cx, y: cy - .4, tx: tgt.x, ty: tgt.y, sp: 15, dmg, u: tgt });
        else this.shots.push({ kind: 'mortar', x: cx, y: cy, sx: cx, sy: cy, tx: tgt.x, ty: tgt.y, sp: 5, dmg, area: d.splash });
      }
      // Geschosse
      for (const s of this.shots) {
        if (s.u && s.u.hp > 0) { s.tx = s.u.x; s.ty = s.u.y; }
        const vx = s.tx - s.x, vy = s.ty - s.y, l = Math.hypot(vx, vy), mv = s.sp * dt;
        if (l <= mv) {
          s.done = true;
          if (s.b) this.hitB(s.b, s.dmg);
          else if (s.area) { for (const u of this.units) if (u.hp > 0 && Math.hypot(u.x - s.tx, u.y - s.ty) <= s.area) u.hp -= s.dmg; this.fx.push({ x: s.tx, y: s.ty, r: s.area, t: 0, kind: 'boom' }); }
          else if (s.u) s.u.hp -= s.dmg;
        } else { s.x += vx / l * mv; s.y += vy / l * mv; }
      }
      this.shots = this.shots.filter(s => !s.done);
      for (const u of this.units) if (u.hp <= 0 && !u.deadFx) { u.deadFx = true; this.fx.push({ x: u.x, y: u.y, r: .5, t: 0, kind: 'poof' }); }
      this.units = this.units.filter(u => u.hp > 0);
      for (const f of this.fx) f.t += dt; this.fx = this.fx.filter(f => f.t < .6);
      // Ende?
      const noneLeft = Object.values(this.left).every(v => !v) && !this.units.length;
      if (this.time >= this.limit || this.destroyed === this.total || (noneLeft && this.deployed > 0)) this.over = true;
    }
    hitB(b, dmg) {
      if (b.dead) return; b.hp -= dmg;
      if (b.hp <= 0) { b.dead = true; b.hp = 0; this.fx.push({ x: b.gx + b.size / 2, y: b.gy + b.size / 2, r: b.size * .7, t: 0, kind: 'boom' }); }
    }
    draw(cv, opts = {}) {
      const dpr = root.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight, S = Math.min(W, H);
      if (cv.width !== W * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
      const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
      const T = S / N, ox = (W - S) / 2, oy = (H - S) / 2; this.view = { T, ox, oy };
      c.save(); c.translate(ox, oy);
      drawGround(c, T, N, OFF);
      if (opts.showBlock) { c.fillStyle = 'rgba(228,87,46,.16)'; for (const k of this.block) { const [x, y] = k.split(','); c.fillRect(x * T, y * T, T, T); } }
      for (const b of this.bs) drawBuilding(c, T, b, b.gx * T, b.gy * T, Object.assign({}, this.opts, { levels: false }));
      for (const u of this.units) this.drawUnit(c, T, u);
      for (const s of this.shots) {
        if (s.kind === 'ball') { c.fillStyle = '#1d1f22'; c.beginPath(); c.arc(s.x * T, s.y * T, T * .14, 0, 7); c.fill(); }
        else if (s.kind === 'arrow') { const a = Math.atan2(s.ty - s.y, s.tx - s.x); c.strokeStyle = '#4a3420'; c.lineWidth = Math.max(1, T * .06); c.beginPath(); c.moveTo(s.x * T, s.y * T); c.lineTo((s.x - Math.cos(a) * .45) * T, (s.y - Math.sin(a) * .45) * T); c.stroke(); }
        else { const tot = Math.hypot(s.tx - s.sx, s.ty - s.sy) || 1, k = 1 - Math.hypot(s.tx - s.x, s.ty - s.y) / tot, h = Math.sin(k * Math.PI) * 2.2; c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.arc(s.x * T, s.y * T, T * .14, 0, 7); c.fill(); c.fillStyle = '#23262a'; c.beginPath(); c.arc(s.x * T, (s.y - h) * T, T * .2, 0, 7); c.fill(); }
      }
      for (const f of this.fx) { const k = f.t / .6; c.fillStyle = f.kind === 'boom' ? `rgba(255,170,60,${.7 * (1 - k)})` : `rgba(255,255,255,${.6 * (1 - k)})`; c.beginPath(); c.arc(f.x * T, f.y * T, f.r * T * (.5 + k), 0, 7); c.fill(); }
      c.restore();
    }
    drawUnit(c, T, u) {
      const d = U[u.t], col = this.opts.color || '#e4572e', r = (u.t === 'riese' ? .42 : .26) * T, x = u.x * T, y = u.y * T - Math.abs(Math.sin((u.walk || 0) * 10)) * T * .06;
      c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(u.x * T, u.y * T + r * .8, r, r * .4, 0, 0, 7); c.fill();
      c.fillStyle = u.t === 'riese' ? '#c9a27a' : u.t === 'bogner' ? '#2f8f5b' : col; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
      c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 1; c.stroke();
      c.fillStyle = u.t === 'riese' ? '#8a5a3a' : '#f6d7c3'; c.beginPath(); c.arc(x, y - r * .25, r * .45, 0, 7); c.fill();
      if (u.t === 'krieger') { c.strokeStyle = '#dfe4e8'; c.lineWidth = Math.max(1.5, T * .07); const a = u.swing ? -1.6 : -.6; c.beginPath(); c.moveTo(x + r * .6, y); c.lineTo(x + r * .6 + Math.cos(a) * r * 1.3, y + Math.sin(a) * r * 1.3); c.stroke(); }
      if (u.t === 'bogner') { c.strokeStyle = '#6b4128'; c.lineWidth = Math.max(1, T * .05); c.beginPath(); c.arc(x + r * .7, y, r * .7, -1.2, 1.2); c.stroke(); }
      if (u.hp < u.max) hpBar(c, x - r, y - r * 1.6, r * 2, T * .09, u.hp / u.max, '#5bd17a');
    }
  }

  root.RevierBattle = { GRID, N, OFF, B, U, LIMIT, maxLevel, lv, defaultBase, clean, canPlace, freeSpot, drawBase, Sim };
})(this);
