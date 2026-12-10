// Revier – Kampf-Tab: Dorf bauen, Armee, Gegner angreifen (läuft innerhalb der App)
{
  const A = window.Revier, R = window.RevierBattle, $ = A.$;
  const COOLDOWN = 6 * 36e5, POP_PER_TROOP = 20, MINE_CAP_H = 8, START_COINS = 300;
  const fmt = n => Math.round(n).toLocaleString('de-CH');

  // ---------- Werte des Spielers ----------
  const lvl = p => Math.max(1, p.level | 0 || 1);
  const coins = p => (p.coins ?? START_COINS);
  const baseOf = p => R.clean(p.base || R.defaultBase());
  function capacity(p) {
    const b = baseOf(p).b, bonus = b.filter(x => x.t === 'kaserne').reduce((s, x) => s + R.lv(R.B.kaserne.bonus, x.l), 0);
    return Math.min(200, Math.floor(A.popOf(p.id) / POP_PER_TROOP * (1 + bonus)));
  }
  function armyOf(p) {
    const a = Object.assign({ krieger: 0, bogner: 0, riese: 0 }, p.army || {}), cap = capacity(p);
    for (const k in a) a[k] = Math.max(0, a[k] | 0);
    // Wenn die Bevölkerung geschrumpft ist: Armee automatisch verkleinern
    let used = space(a); for (const k of ['riese', 'bogner', 'krieger']) while (used > cap && a[k] > 0) { a[k]--; used -= R.U[k].space; }
    return a;
  }
  const space = a => Object.entries(a).reduce((s, [k, n]) => s + R.U[k].space * n, 0);
  function mineGold(p) {
    const b = baseOf(p).b.filter(x => x.t === 'mine'); if (!b.length) return 0;
    const h = Math.min(MINE_CAP_H, (Date.now() - (p.mineAt || Date.now() - 36e5)) / 36e5);
    return Math.floor(b.reduce((s, x) => s + R.lv(R.B.mine.prod, x.l), 0) * h);
  }
  const save = patch => A.S.commit({ player: patch }).catch(e => A.toast('Fehler: ' + e.message));

  // ---------- Übersicht ----------
  function renderTop() {
    const me = A.me, pop = A.popOf(me.id), cap = capacity(me), g = mineGold(me);
    $('kLevel').textContent = lvl(me); $('kCoins').textContent = fmt(coins(me)); $('kTroops').textContent = cap;
    const counting = Object.values(A.state.zones).some(z => z.owner === me.id && z.pop == null);
    $('kPop').textContent = `👥 ${fmt(pop)} Einwohner in deinem Reich (${fmt(pop / 4)} Häuser × 4 Personen)${counting ? ' · Volkszählung läuft…' : ''}`;
    const rate = baseOf(me).b.filter(x => x.t === 'mine').reduce((s, x) => s + R.lv(R.B.mine.prod, x.l), 0);
    $('kCollect').textContent = g ? `Gold einsammeln (+${fmt(g)} 🪙)` : rate ? `Goldmine füllt sich… (${rate} 🪙/Std)` : 'Bau eine Goldmine für Coins';
    $('kCollect').disabled = !g;
  }
  $('kCollect').onclick = async () => {
    const g = mineGold(A.me); if (!g) return;
    await save({ coins: coins(A.me) + g, mineAt: Date.now() }); A.toast(`+${fmt(g)} Coins eingesammelt 🪙`);
  };

  // ---------- Dorf bauen ----------
  let base = null, sel = -1, placing = null, moving = -1, ghost = null;
  const vc = $('vCanvas');
  function drawVillage() {
    if (!base) base = baseOf(A.me);
    R.drawBase(vc, base, { grid: true, sel, ghost, castleImg: castleImg(A.me) });
    $('vHint').textContent = placing ? `Tippe auf einen freien Platz für: ${R.B[placing].name}` : moving >= 0 ? `Tippe auf den neuen Platz für: ${R.B[base.b[moving].t].name}` : '';
  }
  function renderShop() {
    const L = lvl(A.me), c = coins(A.me);
    $('shop').innerHTML = Object.entries(R.B).filter(([t]) => t !== 'burg').map(([t, d]) => {
      const have = base.b.filter(x => x.t === t).length, lim = R.LIMIT[t](L), cost = d.cost[0];
      const note = lim === 0 ? `ab Level ${t === 'moerser' ? 3 : 1}` : have >= lim ? `${have}/${lim} · Max.` : `${have}/${lim} · ${fmt(cost)} 🪙`;
      return `<button type="button" data-t="${t}" aria-pressed="${placing === t}" ${have >= lim || c < cost ? 'disabled' : ''}><span class="i">${d.icon}</span><span class="n">${d.name}</span><span class="c">${note}</span></button>`;
    }).join('');
  }
  $('shop').onclick = e => { const b = e.target.closest('button[data-t]'); if (!b) return; placing = placing === b.dataset.t ? null : b.dataset.t; moving = -1; sel = -1; renderShop(); drawVillage(); };
  const tileOf = ev => { const r = vc.getBoundingClientRect(), T = r.width / R.GRID; return { x: Math.floor((ev.clientX - r.left) / T), y: Math.floor((ev.clientY - r.top) / T) }; };
  vc.addEventListener('pointermove', ev => {
    const t = placing || (moving >= 0 ? base.b[moving].t : null); if (!t) return;
    const { x, y } = tileOf(ev), s = R.B[t].size, gx = x - Math.floor(s / 2), gy = y - Math.floor(s / 2);
    ghost = { t, x: gx, y: gy, ok: R.canPlace(base, t, gx, gy, moving) }; drawVillage();
  });
  vc.addEventListener('pointerup', async ev => {
    const { x, y } = tileOf(ev);
    if (placing || moving >= 0) {
      const t = placing || base.b[moving].t, s = R.B[t].size, gx = x - Math.floor(s / 2), gy = y - Math.floor(s / 2);
      if (!R.canPlace(base, t, gx, gy, moving)) { A.toast('Dort ist kein Platz.'); return; }
      if (placing) {
        const cost = R.B[t].cost[0]; if (coins(A.me) < cost) return A.toast('Zu wenig Coins.');
        base.b.push({ t, l: 1, x: gx, y: gy }); placing = null; ghost = null;
        await save({ base, coins: coins(A.me) - cost }); A.toast(`${R.B[t].name} gebaut! 🔨`);
      } else { Object.assign(base.b[moving], { x: gx, y: gy }); moving = -1; ghost = null; await save({ base }); }
      renderShop(); drawVillage(); return;
    }
    sel = base.b.findIndex(o => x >= o.x && x < o.x + R.B[o.t].size && y >= o.y && y < o.y + R.B[o.t].size);
    drawVillage(); if (sel >= 0) buildingSheet(sel);
  });
  const BURG_UP = [0, 800, 1600, 3000, 5000];
  function buildingSheet(i) {
    const o = base.b[i], d = R.B[o.t], L = lvl(A.me), maxL = R.maxLevel(L), next = o.l + 1;
    const upCost = o.t === 'burg' ? BURG_UP[o.l] : d.cost[o.l];
    const canUp = next <= maxL && next <= 5 && coins(A.me) >= upCost;
    const stat = [`❤️ ${fmt(R.lv(d.hp, o.l))}`, d.dmg && `💥 ${R.lv(d.dmg, o.l)}`, d.range && `📏 ${d.range}`, d.prod && `🪙 ${R.lv(d.prod, o.l)}/Std`, d.bonus && `⚔️ +${Math.round(R.lv(d.bonus, o.l) * 100)} %`].filter(Boolean).join(' · ');
    const refund = o.t === 'burg' ? 0 : Math.round(d.cost.slice(0, o.l).reduce((a, b) => a + b, 0) / 2);
    A.openSheet(`<h3>${d.icon} ${d.name} · Stufe ${o.l}</h3><p class="lead" style="margin:4px 0">${d.text}</p><p style="margin:6px 0 12px">${stat}</p>
      <div class="row" style="flex-wrap:wrap">
        <button class="btn gold" id="bUp" ${canUp ? '' : 'disabled'}>${next > 5 ? 'Maximal' : next > maxL ? `Stufe ${next} ab Level ${2 * (next - 1)}` : `Upgrade: ${fmt(upCost)} 🪙`}</button>
        <button class="btn ghost" id="bMove">Verschieben</button>
        ${o.t === 'burg' ? '' : `<button class="btn ghost" id="bSell" style="color:#b3261e">Verkaufen (+${fmt(refund)})</button>`}
      </div>`);
    $('bUp').onclick = async () => { o.l = next; A.closeSheet(); await save({ base, coins: coins(A.me) - upCost }); A.toast(`${d.name} auf Stufe ${next}! ⬆️`); sel = -1; renderShop(); drawVillage(); };
    $('bMove').onclick = () => { A.closeSheet(); moving = i; sel = -1; placing = null; drawVillage(); };
    if ($('bSell')) $('bSell').onclick = async () => { base.b.splice(i, 1); A.closeSheet(); sel = -1; await save({ base, coins: coins(A.me) + refund }); renderShop(); drawVillage(); };
  }
  const imgCache = {};
  function castleImg(p) {
    const svg = A.castleHTML(p, 'happy', false).replace(/^<div[^>]*>/, '').replace(/<\/div>$/, '');
    const hit = imgCache[p.id]; if (hit && hit.key === svg) return hit.img;
    const img = new Image(); img.onload = () => { if (!sim && !$('pageKampf').classList.contains('hidden')) drawVillage(); };
    img.src = 'data:image/svg+xml;utf8,' + encodeURIComponent(svg.replace('<svg ', '<svg width="120" height="120" ')); imgCache[p.id] = { key: svg, img }; return img;
  }

  // ---------- Armee ----------
  function renderArmy() {
    const a = armyOf(A.me), cap = capacity(A.me), used = space(a);
    $('capFill').style.width = (cap ? Math.min(100, used / cap * 100) : 0) + '%';
    $('capTxt').textContent = cap ? `${used} von ${cap} Truppenplätzen belegt` : 'Noch keine Truppenplätze – erobere Gebiet mit Häusern darin.';
    $('army').innerHTML = Object.entries(R.U).map(([k, u]) => `<div class="unit"><span class="i">${u.icon}</span><div><b>${u.name}</b><small>${u.text} · ${u.space} Platz${u.space > 1 ? 'e' : ''}</small></div>
      <div class="step"><button type="button" data-k="${k}" data-d="-1" aria-label="${u.name} weniger">−</button><b>${a[k]}</b><button type="button" data-k="${k}" data-d="1" aria-label="${u.name} mehr" ${used + u.space > cap ? 'disabled' : ''}>+</button></div></div>`).join('');
  }
  $('army').onclick = async e => {
    const b = e.target.closest('button[data-k]'); if (!b) return;
    const a = armyOf(A.me), k = b.dataset.k, d = +b.dataset.d;
    if (d > 0 && space(a) + R.U[k].space > capacity(A.me)) return;
    a[k] = Math.max(0, a[k] + d); A.me.army = a; renderArmy(); clearTimeout(armyT); armyT = setTimeout(() => save({ army: a }), 600);
  };
  let armyT;

  // ---------- Gegner ----------
  function renderFoes() {
    const me = A.me, last = me.lastAttacks || {}, a = armyOf(me), now = Date.now();
    const foes = Object.values(A.state.players).filter(p => p.id !== me.id).sort((x, y) => lvl(y) - lvl(x));
    $('foes').innerHTML = foes.map(p => {
      const wait = (last[p.id] || 0) + COOLDOWN - now, b = baseOf(p).b;
      return `<div class="foe">${A.castleHTML(p, 'happy', false)}<div><b>${A.esc(p.name)}</b><small>Level ${lvl(p)} · ${b.length} Gebäude · 👥 ${fmt(A.popOf(p.id))}</small></div>
        <button class="btn ${wait > 0 ? 'ghost' : 'gold'}" data-id="${A.esc(p.id)}" ${wait > 0 || !space(a) ? 'disabled' : ''}>${wait > 0 ? `in ${Math.ceil(wait / 36e5)} Std` : 'Angreifen'}</button></div>`;
    }).join('') || '<p class="lead">Noch keine anderen Spieler. Lade deine Freunde ein!</p>';
  }
  $('foes').onclick = e => { const b = e.target.closest('button[data-id]'); if (b) startBattle(b.dataset.id); };

  // ---------- Kampf ----------
  let sim = null, pick = 'krieger', raf = 0, foe = null, holding = null;
  const bc = $('bCanvas');
  function startBattle(id) {
    foe = A.state.players[id]; const a = armyOf(A.me);
    if (!foe || !space(a)) return A.toast('Stell zuerst eine Armee zusammen.');
    sim = new R.Sim(foe.base || R.defaultBase(), lvl(foe), a, { castleImg: castleImg(foe), color: A.me.color });
    pick = Object.keys(a).find(k => a[k] > 0) || 'krieger';
    $('bWho').textContent = `Angriff auf ${foe.name} (Level ${lvl(foe)})`;
    $('battle').classList.remove('hidden'); $('bTip').classList.remove('hidden');
    renderUnits(); let t0 = performance.now();
    const loop = t => {
      const dt = Math.min(.05, (t - t0) / 1000); t0 = t;
      if (holding) holding.t -= dt, holding.t <= 0 && (dropAt(holding.x, holding.y), holding.t = .12);
      sim.step(dt); sim.draw(bc, { showBlock: !sim.deployed || !!holding }); hud();
      if (sim.over) return endBattle();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
  }
  function renderUnits() {
    $('bUnits').innerHTML = Object.entries(R.U).map(([k, u]) => `<button type="button" data-k="${k}" aria-pressed="${pick === k}" ${sim.left[k] ? '' : 'disabled'}><span class="i">${u.icon}</span>${u.name} ×${sim.left[k] || 0}</button>`).join('');
  }
  $('bUnits').onclick = e => { const b = e.target.closest('button[data-k]'); if (b) { pick = b.dataset.k; renderUnits(); } };
  function hud() {
    const r = Math.max(0, sim.limit - sim.time);
    $('bTime').textContent = `${Math.floor(r / 60)}:${String(Math.floor(r % 60)).padStart(2, '0')}`;
    $('bStars').textContent = '★'.repeat(sim.stars) + '☆'.repeat(3 - sim.stars); $('bPct').textContent = sim.pct + ' %';
  }
  function fieldPos(ev) { const r = bc.getBoundingClientRect(), v = sim.view; return { x: (ev.clientX - r.left - v.ox) / v.T, y: (ev.clientY - r.top - v.oy) / v.T }; }
  function dropAt(x, y) {
    if (!sim.left[pick]) { const k = Object.keys(sim.left).find(k => sim.left[k] > 0); if (!k) return; pick = k; }
    if (sim.deploy(pick, x, y)) { $('bTip').classList.add('hidden'); renderUnits(); }
    else if (!sim.canDeploy(x, y)) { $('bTip').textContent = 'Nicht so nah an Gebäuden – nur im hellen Bereich'; $('bTip').classList.remove('hidden'); }
  }
  bc.addEventListener('pointerdown', ev => { if (!sim) return; const p = fieldPos(ev); dropAt(p.x, p.y); holding = { x: p.x, y: p.y, t: .35 }; });
  bc.addEventListener('pointermove', ev => { if (holding) { const p = fieldPos(ev); holding.x = p.x; holding.y = p.y; } });
  for (const e of ['pointerup', 'pointercancel', 'pointerleave']) bc.addEventListener(e, () => holding = null);
  $('bEnd').onclick = () => { if (sim) sim.over = true; };

  async function endBattle() {
    cancelAnimationFrame(raf); holding = null;
    const stars = sim.stars, pct = sim.pct, win = stars > 0, me = A.me;
    const gain = win ? 60 * stars + 15 * lvl(foe) : 10, newLevel = win ? lvl(me) + 1 : lvl(me);
    const last = Object.assign({}, me.lastAttacks || {}, { [foe.id]: Date.now() });
    setTimeout(() => $('battle').classList.add('hidden'), 600);
    try {
      await A.S.commit({
        player: { coins: coins(me) + gain, level: newLevel, wins: (me.wins || 0) + (win ? 1 : 0), battles: (me.battles || 0) + 1, lastAttacks: last, lastActive: Date.now() },
        feed: { kind: 'battle', def: foe.id, stars, pct, win, level: newLevel, coins: gain }
      });
      if (foe.ntfy && stars) A.ntfy(foe.ntfy, 'Revier: Dein Dorf wurde überfallen!', `${me.name} hat ${pct} % deines Dorfs zerstört (${'⭐'.repeat(stars)}). Bau deine Verteidigung aus!`);
    } catch (e) { A.toast('Fehler beim Speichern: ' + e.message, 5000); }
    A.openSheet(`<div style="max-width:150px;margin:-6px auto 0">${A.castleHTML(me, win ? 'celebrate' : 'sad', false)}</div>
      <h3 style="text-align:center">${win ? 'Sieg!' : 'Niederlage'}</h3>
      <div class="bigstars">${[1, 2, 3].map(i => `<span class="${i <= stars ? '' : 'off'}">⭐</span>`).join('')}</div>
      <p class="lead" style="text-align:center">${pct} % zerstört · +${gain} 🪙${win ? ` · <b>Level ${newLevel}</b> ⬆️` : ''}</p>
      <button class="btn" id="closeS" style="width:100%">Weiter</button>`);
    $('closeS').onclick = A.closeSheet;
    sim = null; render();
  }

  // ---------- Öffnen & Aktualisieren ----------
  let opened = false;
  function render() {
    if (!A.me || $('pageKampf').classList.contains('hidden')) return;
    if (!placing && moving < 0) base = baseOf(A.me);
    renderTop(); renderShop(); drawVillage(); renderArmy(); renderFoes();
  }
  window.RevierKampf = {
    open() {
      if (!opened) { opened = true; if (!A.me.base || A.me.coins == null) save({ base: baseOf(A.me), coins: coins(A.me), level: lvl(A.me), mineAt: A.me.mineAt || Date.now() }); }
      render();
    },
    render() { if (!sim) render(); }
  };
  addEventListener('resize', () => { if (!$('pageKampf').classList.contains('hidden')) drawVillage(); });
}
