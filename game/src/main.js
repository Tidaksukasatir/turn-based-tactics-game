// GRAVITAS — Skybound Tactics. An original turn-based tactics game, written for this entry.
// Four skybound heroes vs Warlord Vex's raiders on a 12x9 grid. Units act one at a time in
// speed (initiative) order, shown in the turn bar. Signature mechanic: ANTI-GRAVITY — a unit
// can invert its own gravity for a turn, floating over rivers and ruin walls with +2 movement,
// +2 damage from the high ground and a 25% dodge, until gravity snaps back at its next turn.
// Plain canvas + DOM, no libraries, no network: open game/index.html offline and play.

const COLS = 12, ROWS = 9, TILE = 64;
const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const $ = id => document.getElementById(id);

// Terrain: . plain  F forest(+2 DEF)  H hill(+2 ATK)  W river  # ruin wall  G gravity rune
const MAP = [
  '....F..F..H.',
  '..F...W...F.',
  '.H....W.#...',
  '....F.W.#.H.',
  '...G.....G..',
  '....F.W.#.F.',
  '.F....W.#...',
  '..H...W...F.',
  '....F..F..H.',
];
const TERRAIN = {
  '.': { name: 'Plains', cost: 1 },
  'F': { name: 'Forest', cost: 2, def: 2 },
  'H': { name: 'Hill', cost: 2, atk: 2 },
  'W': { name: 'River', cost: Infinity },
  '#': { name: 'Ruin wall', cost: Infinity },
  'G': { name: 'Gravity rune', cost: 1 },
};
const terrainAt = (x, y) => MAP[y][x];
const inBoard = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const key = (x, y) => x + ',' + y;

// Class table: hp, atk, def, move, weapon range [min,max], speed (initiative), glyph, colours.
const CLASSES = {
  knight:   { label: 'Knight',    face: '🛡️', hp: 34, atk: 11, def: 4, move: 4, range: [1, 1], spd: 5, body: '#3f7fe0', trim: '#ffd97a', grav: 1 },
  archer:   { label: 'Archer',    face: '🏹', hp: 22, atk: 10,  def: 2, move: 3, range: [2, 3], spd: 8, body: '#3fae6a', trim: '#eaffea', grav: 1 },
  mage:     { label: 'Storm Mage',face: '🔮', hp: 22, atk: 12, def: 1, move: 3, range: [1, 2], spd: 6, body: '#8a4fe0', trim: '#ffd6ff', grav: 1, magic: true },
  graviton: { label: 'Graviton',  face: '🪐', hp: 24, atk: 9,  def: 2, move: 4, range: [1, 2], spd: 7, body: '#0e9db8', trim: '#bffcff', grav: 3 },
  brute:    { label: 'Brute',     face: '👹', hp: 27, atk: 9, def: 3, move: 3, range: [1, 1], spd: 4, body: '#b03a3a', trim: '#ffb0a0', grav: 0 },
  skirm:    { label: 'Skirmisher',face: '🗡️', hp: 20, atk: 8,  def: 2, move: 5, range: [1, 1], spd: 9, body: '#c96a2e', trim: '#ffe0b0', grav: 0 },
  hexer:    { label: 'Hexer',     face: '🦇', hp: 18, atk: 9, def: 1, move: 3, range: [2, 3], spd: 6, body: '#6e2e8a', trim: '#e0b0ff', grav: 0, magic: true },
  warlord:  { label: 'Warlord',   face: '👑', hp: 38, atk: 12, def: 4, move: 3, range: [1, 1], spd: 5, body: '#7a1626', trim: '#ffd97a', grav: 0 },
};
let nextId = 1;
function makeUnit(cls, name, team, x, y) {
  const c = CLASSES[cls];
  return { id: nextId++, cls, name, team, x, y, px: x, py: y, hp: c.hp, maxHp: c.hp,
    atk: c.atk, def: c.def, move: c.move, range: c.range, spd: c.spd, magic: !!c.magic,
    gravCharges: c.grav, floating: false, acted: false, alive: true, flash: 0, lunge: 0, lx: 0, ly: 0 };
}

const G = {
  units: [], order: [], turnIdx: 0, round: 1, phase: 'title', // title | play | over
  active: null, moved: false, busy: false, hover: null, cursor: { x: 1, y: 4 },
  reach: new Map(), targets: [], particles: [], floaters: [], shake: 0, winner: null,
  sound: true, startedAt: 0,
};

function setupBattle() {
  G.gen = (G.gen || 0) + 1; // invalidate any pending AI from a previous battle
  nextId = 1;
  G.units = [
    makeUnit('knight', 'Ser Bram', 'player', 2, 4),
    makeUnit('archer', 'Lyra', 'player', 1, 2),
    makeUnit('mage', 'Odessa', 'player', 1, 6),
    makeUnit('graviton', 'Nix', 'player', 1, 4),
    makeUnit('skirm', 'Pike', 'enemy', 10, 2),
    makeUnit('brute', 'Maw', 'enemy', 9, 5),
    makeUnit('hexer', 'Vesper', 'enemy', 10, 6),
    makeUnit('warlord', 'Warlord Vex', 'enemy', 11, 4),
  ];
  G.round = 1; G.winner = null; G.particles = []; G.floaters = [];
  $('log').innerHTML = '';
  log('⚔️ Warlord Vex holds the far bank. Drive his raiders off the field!', 'sys');
  log('Tip: press <b>G</b> to invert gravity and float over the river and ruin wall.', 'grav');
  startRound();
}

const alive = team => G.units.filter(u => u.alive && (!team || u.team === team));
const unitAt = (x, y) => G.units.find(u => u.alive && u.x === x && u.y === y);

function startRound() {
  for (const u of G.units) u.acted = false;
  G.order = alive().sort((a, b) => b.spd - a.spd || (a.team === 'player' ? -1 : 1) || a.id - b.id);
  G.turnIdx = 0;
  $('round').textContent = G.round;
  beginTurn();
}

async function beginTurn() {
  while (G.turnIdx < G.order.length && !G.order[G.turnIdx].alive) G.turnIdx++;
  if (checkEnd()) return;
  if (G.turnIdx >= G.order.length) {
    G.round++; log(`— Round ${G.round} —`, 'sys'); startRound(); return;
  }
  const u = G.active = G.order[G.turnIdx];
  G.moved = false; G.cursor = { x: u.x, y: u.y };
  // Gravity snaps back at the start of your next turn.
  if (u.floating) {
    u.floating = false;
    if (!isFinite(TERRAIN[terrainAt(u.x, u.y)].cost)) {
      const spot = nearestPassable(u);
      u.hp -= 3; addFloater(u, '-3 fall!', '#5ff2ff'); burst(u, '#5ff2ff', 16);
      log(`⬇ Gravity snaps back — ${u.name} crashes down for 3 and scrambles to solid ground.`, 'grav');
      if (spot) { u.x = spot.x; u.y = spot.y; }
      if (u.hp <= 0) { kill(u); }
    } else {
      log(`⬇ ${u.name}'s gravity returns to normal.`, 'grav');
    }
    if (checkEnd()) return;
    if (!u.alive) { G.turnIdx++; beginTurn(); return; }
  }
  refreshReach();
  renderSide(); renderTurnbar();
  if (u.team === 'enemy' && G.phase === 'play') {
    G.busy = true; const gen = G.gen;
    await sleep(520);
    if (gen === G.gen) await enemyAct(u);
  }
  else { G.busy = false; }
}

function nearestPassable(u) {
  for (let r = 1; r < 6; r++)
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++)
      if (Math.abs(x - u.x) + Math.abs(y - u.y) === r &&
          isFinite(TERRAIN[terrainAt(x, y)].cost) && !unitAt(x, y)) return { x, y };
  return null;
}

function checkEnd() {
  if (G.phase !== 'play') return G.phase === 'over';
  if (!alive('enemy').length) return endBattle('player'), true;
  if (!alive('player').length) return endBattle('enemy'), true;
  return false;
}

function endBattle(winner) {
  G.phase = 'over'; G.winner = winner; G.busy = false;
  const secs = Math.round((performance.now() - G.startedAt) / 1000);
  const survivors = alive('player').length;
  showOverlay(winner === 'player'
    ? `<h1>VICTORY</h1><h2>THE SKY IS OURS</h2>
       <p>Warlord Vex's raiders are routed in <b>${G.round} rounds</b> (${secs}s),
       with ${survivors} of your 4 heroes still standing. Gravity, it turns out,
       is just a suggestion.</p>
       <button id="ov-btn">↻ Play again</button><div class="keys">or press R</div>`
    : `<h1 style="color:#ff8f8f">DEFEAT</h1><h2>GRAVITY WINS THIS TIME</h2>
       <p>Your skybound squad has fallen in round ${G.round}. Float earlier,
       strike from the high ground, and keep Lyra and Odessa out of reach.</p>
       <button id="ov-btn">↻ Try again</button><div class="keys">or press R</div>`);
  sfx(winner === 'player' ? 'win' : 'lose');
  renderSide(); renderTurnbar();
}

// Movement: Dijkstra over terrain costs. Floating units pay 1 everywhere and may end a move
// over river/wall; grounded units cannot enter them at all. Allies can be passed through,
// enemies block. Returns Map key -> {cost, path:[{x,y}...]} including the start tile.
function computeReach(u) {
  const budget = u.move + (u.floating ? 2 : 0);
  const best = new Map([[key(u.x, u.y), { cost: 0, path: [{ x: u.x, y: u.y }] }]]);
  const queue = [{ x: u.x, y: u.y, cost: 0 }];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    const curPath = best.get(key(cur.x, cur.y)).path;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBoard(x, y)) continue;
      const occ = unitAt(x, y);
      if (occ && occ.team !== u.team) continue;
      let step = u.floating ? 1 : TERRAIN[terrainAt(x, y)].cost;
      if (!isFinite(step)) continue;
      const cost = cur.cost + step;
      if (cost > budget) continue;
      const k = key(x, y);
      if (!best.has(k) || cost < best.get(k).cost) {
        best.set(k, { cost, path: [...curPath, { x, y }] });
        queue.push({ x, y, cost });
      }
    }
  }
  // Cannot stop on another unit.
  for (const [k] of [...best]) {
    const [x, y] = k.split(',').map(Number);
    const occ = unitAt(x, y);
    if (occ && occ !== u) best.delete(k);
  }
  return best;
}

// Tiles the active unit could attack from any reachable tile (for the red overlay),
// plus the enemies actually in range from where it stands now.
function attackTilesFrom(u, x, y) {
  const out = [];
  for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) {
    const d = Math.abs(tx - x) + Math.abs(ty - y);
    if (d >= u.range[0] && d <= u.range[1]) out.push({ x: tx, y: ty });
  }
  return out;
}
function refreshReach() {
  const u = G.active;
  G.reach = (u && !G.moved) ? computeReach(u) : new Map();
  G.targets = u ? alive(u.team === 'player' ? 'enemy' : 'player')
    .filter(e => { const d = dist(u, e); return d >= u.range[0] && d <= u.range[1]; }) : [];
}
const threatTiles = () => {
  const u = G.active, seen = new Set(), out = [];
  if (!u || u.team !== 'player') return out;
  for (const { path } of G.reach.values()) {
    const end = path[path.length - 1];
    for (const t of attackTilesFrom(u, end.x, end.y)) {
      const k = key(t.x, t.y);
      if (!seen.has(k) && !G.reach.has(k)) { seen.add(k); out.push(t); }
    }
  }
  return out;
};

// ---------- actions ----------
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function moveAlong(u, path) {
  for (const step of path.slice(1)) {
    const from = { x: u.px, y: u.py };
    const t0 = performance.now(), dur = u.floating ? 130 : 160;
    await new Promise(done => {
      const tick = now => {
        const t = Math.min(1, (now - t0) / dur);
        u.px = from.x + (step.x - from.x) * t;
        u.py = from.y + (step.y - from.y) * t;
        if (u.floating && Math.random() < .6)
          G.particles.push({ x: u.px, y: u.py + .35, vx: (Math.random() - .5) * .02, vy: .03,
            life: 26, col: '#5ff2ff', r: 2.4 });
        t < 1 ? requestAnimationFrame(tick) : done();
      };
      requestAnimationFrame(tick);
    });
    u.x = step.x; u.y = step.y;
  }
  u.px = u.x; u.py = u.y;
  // Landing on a gravity rune inverts gravity for free.
  if (terrainAt(u.x, u.y) === 'G' && !u.floating && u.team === 'player') {
    u.floating = true;
    log(`🌀 ${u.name} steps on a gravity rune — weightless until their next turn!`, 'grav');
    burst(u, '#5ff2ff', 22); sfx('grav');
    addFloater(u, 'ANTI-GRAVITY!', '#5ff2ff');
  }
}

async function playerMoveTo(x, y) {
  const u = G.active, entry = G.reach.get(key(x, y));
  if (!entry || G.busy) return;
  G.busy = true;
  await moveAlong(u, entry.path);
  G.moved = true; G.busy = false;
  refreshReach(); renderSide();
  sfx('step');
}

function damageRoll(att, def) {
  let atk = att.atk + (att.floating ? 2 : 0) + (TERRAIN[terrainAt(att.x, att.y)].atk || 0);
  let guard = att.magic ? Math.floor(def.def / 2) : def.def;
  if (!def.floating) guard += TERRAIN[terrainAt(def.x, def.y)].def || 0;
  let dmg = Math.max(1, atk - guard + Math.floor(Math.random() * 3) - 1);
  const crit = Math.random() < 0.1;
  if (crit) dmg = Math.round(dmg * 1.5);
  return { dmg, crit };
}

async function strike(att, def, isCounter = false) {
  att.lx = Math.sign(def.x - att.x) * .28; att.ly = Math.sign(def.y - att.y) * .28; att.lunge = 1;
  sfx(att.magic ? 'zap' : 'hit');
  await sleep(190);
  if (def.floating && Math.random() < 0.25) {
    addFloater(def, 'DODGED!', '#5ff2ff');
    log(`💨 ${def.name} drifts aside — the blow misses the weightless target.`, 'grav');
    await sleep(320); return;
  }
  const { dmg, crit } = damageRoll(att, def);
  def.hp -= dmg; def.flash = 1; G.shake = crit ? 7 : 3.5;
  addFloater(def, (crit ? 'CRIT ' : '') + '-' + dmg, crit ? '#ffd97a' : '#ff8f8f');
  burst(def, crit ? '#ffd97a' : '#ff6b6b', crit ? 20 : 12);
  log(`${isCounter ? '↩ Counter! ' : ''}${att.name} hits ${def.name} for ${dmg}${crit ? ' (critical!)' : ''}` +
      `${att.floating ? ' from the high ground ⬆' : ''}. ${def.name} HP ${Math.max(0, def.hp)}/${def.maxHp}`,
      def.team === 'enemy' ? 'good' : 'bad');
  await sleep(380);
  if (def.hp <= 0) kill(def);
}

function kill(u) {
  u.alive = false; u.hp = 0;
  burst(u, u.team === 'player' ? '#7ab8ff' : '#ffb84d', 30);
  addFloater(u, '💀', '#ffffff');
  log(`💀 ${u.name} is defeated!`, u.team === 'enemy' ? 'good' : 'bad');
  sfx('die');
}

async function attackTarget(att, def) {
  await strike(att, def);
  // Counterattack if the defender survives and the attacker is inside its weapon range.
  if (def.alive && att.alive) {
    const d = dist(att, def);
    if (d >= def.range[0] && d <= def.range[1]) await strike(def, att, true);
  }
}

async function endTurn() {
  const u = G.active;
  if (u) u.acted = true;
  G.turnIdx++;
  renderTurnbar();
  await sleep(120);
  beginTurn();
}

async function playerAttack(def) {
  if (G.busy) return;
  G.busy = true;
  await attackTarget(G.active, def);
  G.busy = false;
  if (!checkEnd()) endTurn();
}

function activateGravity() {
  const u = G.active;
  if (!u || u.team !== 'player' || G.busy || G.phase !== 'play') return;
  if (u.floating) { log(`${u.name} is already weightless.`, 'grav'); return; }
  if (u.gravCharges <= 0) { log(`${u.name} has no anti-gravity charges left.`, 'bad'); sfx('no'); return; }
  u.gravCharges--; u.floating = true;
  log(`⬆ ${u.name} inverts gravity! +2 move, floats over river & walls, +2 damage, 25% dodge — until their next turn.`, 'grav');
  addFloater(u, 'ANTI-GRAVITY!', '#5ff2ff');
  burst(u, '#5ff2ff', 26); sfx('grav');
  refreshReach(); renderSide();
}

// ---------- enemy AI ----------
// Scores every reachable tile x every attackable hero: damage and kills first, then
// closing distance, then defensive terrain. Falls back to advancing on the nearest hero.
async function enemyAct(u) {
  if (!u.alive || checkEnd()) { G.busy = false; return; }
  const heroes = alive('player');
  const reach = computeReach(u);
  let best = null;
  for (const { path } of reach.values()) {
    const end = path[path.length - 1];
    const terrainDef = TERRAIN[terrainAt(end.x, end.y)].def || 0;
    for (const h of heroes) {
      const d = Math.abs(end.x - h.x) + Math.abs(end.y - h.y);
      if (d < u.range[0] || d > u.range[1]) continue;
      const probe = { ...u, x: end.x, y: end.y };
      const expected = Math.max(1, u.atk - (u.magic ? Math.floor(h.def / 2) : h.def));
      let score = expected * 3 + terrainDef * 2 + (h.hp <= expected ? 60 : 0)
        + (h.floating ? -6 : 0) + Math.random() * 2;
      // Prefer not to eat a counter from a healthy melee hero when ranged options exist.
      if (d === 1 && h.range[0] === 1 && h.hp > expected) score -= 4;
      if (!best || score > best.score) best = { score, path, target: h };
      void probe;
    }
  }
  if (!best) {
    let bestScore = -Infinity;
    for (const { path } of reach.values()) {
      const end = path[path.length - 1];
      const nearest = Math.min(...heroes.map(h => Math.abs(end.x - h.x) + Math.abs(end.y - h.y)));
      const score = -nearest * 4 + (TERRAIN[terrainAt(end.x, end.y)].def || 0) * 2 + Math.random();
      if (score > bestScore) { bestScore = score; best = { path, target: null }; }
    }
  }
  if (best && best.path.length > 1) await moveAlong(u, best.path);
  if (best && best.target && best.target.alive) await attackTarget(u, best.target);
  else log(`${u.name} advances.`, '');
  G.busy = false;
  if (!checkEnd()) endTurn();
}

// ---------- input ----------
function tileFromEvent(e) {
  const r = canvas.getBoundingClientRect();
  const x = Math.floor((e.clientX - r.left) / TILE), y = Math.floor((e.clientY - r.top) / TILE);
  return inBoard(x, y) ? { x, y } : null;
}
canvas.addEventListener('mousemove', e => { G.hover = tileFromEvent(e); if (G.hover) G.cursor = G.hover; });
canvas.addEventListener('click', async e => {
  if (G.phase !== 'play' || G.busy) return;
  const t = tileFromEvent(e); if (!t) return;
  const u = G.active;
  if (!u || u.team !== 'player') return;
  const clicked = unitAt(t.x, t.y);
  if (clicked && clicked.team === 'enemy' && G.targets.includes(clicked)) return playerAttack(clicked);
  if (!G.moved && G.reach.has(key(t.x, t.y)) && !(t.x === u.x && t.y === u.y)) return playerMoveTo(t.x, t.y);
  renderSide(clicked || u);
});

document.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (k === 'r') return startBattle();
  if (k === 'm') return toggleSound();
  if (G.phase === 'title' && (k === 'enter' || k === ' ')) return startBattle();
  if (G.phase !== 'play' || G.busy) return;
  const u = G.active;
  // Arrow keys move the cursor; W is reserved for Wait, G for anti-gravity.
  const moves = { arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0] };
  if (k === 'g') return activateGravity();
  if (k === ' ') { e.preventDefault(); if (u && u.team === 'player') endTurn(); return; }
  if (moves[k]) {
    G.cursor.x = Math.max(0, Math.min(COLS - 1, G.cursor.x + moves[k][0]));
    G.cursor.y = Math.max(0, Math.min(ROWS - 1, G.cursor.y + moves[k][1]));
    G.hover = { ...G.cursor };
    return;
  }
  if (k === 'w') { if (u && u.team === 'player') endTurn(); return; }
  if (k === 'enter') {
    if (!u || u.team !== 'player') return;
    const t = G.cursor, clicked = unitAt(t.x, t.y);
    if (clicked && clicked.team === 'enemy' && G.targets.includes(clicked)) playerAttack(clicked);
    else if (!G.moved && G.reach.has(key(t.x, t.y))) playerMoveTo(t.x, t.y);
  }
});
$('btn-grav').addEventListener('click', activateGravity);
$('btn-wait').addEventListener('click', () => {
  if (G.phase === 'play' && !G.busy && G.active && G.active.team === 'player') endTurn();
});
$('btn-restart').addEventListener('click', startBattle);
$('btn-sound').addEventListener('click', toggleSound);

// ---------- side panel / turn bar / log ----------
function log(html, cls) {
  const el = document.createElement('div');
  if (cls) el.className = cls;
  el.innerHTML = html;
  const box = $('log'); box.appendChild(el); box.scrollTop = box.scrollHeight;
  while (box.children.length > 60) box.removeChild(box.firstChild);
}
function renderTurnbar() {
  const bar = $('turnbar');
  bar.innerHTML = '<span class="lbl">TURN ORDER</span>' + G.order.map(u =>
    `<div class="chip ${u.team} ${u === G.active && G.phase === 'play' ? 'active' : ''} ` +
    `${u.acted ? 'done' : ''} ${u.alive ? '' : 'dead'}">
       <span class="face">${CLASSES[u.cls].face}</span><span class="nm">${u.name.split(' ').pop()}</span>
     </div>`).join('');
}
function renderSide(focus) {
  const u = focus || G.active;
  const card = $('unitcard');
  if (!u) { card.innerHTML = '<h3>Unit</h3><p>—</p>'; return; }
  const c = CLASSES[u.cls];
  const pct = Math.max(0, Math.round(u.hp / u.maxHp * 100));
  const terr = TERRAIN[terrainAt(u.x, u.y)].name;
  let status;
  if (G.phase === 'over') status = G.winner === 'player' ? '🏆 Victory!' : '💀 Defeat.';
  else if (u !== G.active) status = `Standing on ${terr}.`;
  else if (u.team === 'enemy') status = `Enemy turn — ${u.name} is moving…`;
  else if (G.targets.length && G.moved) status = '🎯 Click a <b style="color:#ff8f8f">red-ringed enemy</b> to attack, or Wait (W).';
  else if (G.targets.length) status = '🎯 Enemy in range! Click them to attack now, or move first (blue tiles).';
  else if (G.moved) status = 'Moved. No enemy in weapon range — Wait (W) to end the turn.';
  else status = `Your move: click a <b style="color:#7ab8ff">blue tile</b> to move` +
    (u.gravCharges > 0 && !u.floating ? ', or press <span class="cyan">G</span> to float over everything.' : '.');
  card.innerHTML = `
    <div class="head"><span class="face">${c.face}</span>
      <div><div class="name">${u.name}</div>
      <div class="cls">${c.label.toUpperCase()} · ${u.team === 'player' ? 'SKYBOUND' : 'RAIDER'} · ${terr}</div></div></div>
    <div class="hpbar ${pct <= 35 ? 'low' : ''}"><i style="width:${pct}%"></i></div>
    <div style="font-size:12px;color:#aebbf2">HP <b style="color:#fff">${Math.max(0, u.hp)}</b> / ${u.maxHp}
      ${u.floating ? ' · <span style="color:#5ff2ff;font-weight:700">⬆ WEIGHTLESS</span>' : ''}</div>
    <div class="stats">
      <div><b>${u.atk}${u.floating ? '+2' : ''}</b>ATK</div><div><b>${u.def}</b>DEF</div>
      <div><b>${u.move}${u.floating ? '+2' : ''}</b>MOVE</div>
      <div><b>${u.range[0] === u.range[1] ? u.range[0] : u.range[0] + '–' + u.range[1]}</b>RANGE</div>
    </div>
    <div class="status">${status}</div>
    ${u.team === 'player' ? `<div class="status">🪐 Anti-gravity charges: <span class="cyan">${'●'.repeat(u.gravCharges)}${'○'.repeat(Math.max(0, c.grav - u.gravCharges))}</span></div>` : ''}`;
  const mine = G.phase === 'play' && G.active && G.active.team === 'player' && !G.busy;
  $('btn-grav').disabled = !(mine && !G.active.floating && G.active.gravCharges > 0);
  $('btn-wait').disabled = !mine;
}
function showOverlay(html) {
  const ov = $('overlay'); ov.innerHTML = `<div class="panel">${html}</div>`; ov.classList.add('show');
  const btn = $('ov-btn'); if (btn) btn.addEventListener('click', startBattle);
}
function hideOverlay() { $('overlay').classList.remove('show'); }

// ---------- sound (synthesised, no files) ----------
let audio = null;
function sfx(kind) {
  if (!G.sound) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const t = audio.currentTime;
    const tone = (f0, f1, dur, type = 'sine', vol = .12, at = 0) => {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = type; o.frequency.setValueAtTime(f0, t + at);
      o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + at + dur);
      g.gain.setValueAtTime(vol, t + at); g.gain.exponentialRampToValueAtTime(.001, t + at + dur);
      o.connect(g).connect(audio.destination); o.start(t + at); o.stop(t + at + dur);
    };
    if (kind === 'hit') tone(220, 70, .16, 'square', .1);
    else if (kind === 'zap') tone(900, 180, .22, 'sawtooth', .07);
    else if (kind === 'grav') { tone(300, 1200, .45, 'sine', .12); tone(450, 1800, .45, 'triangle', .06, .05); }
    else if (kind === 'step') tone(160, 120, .07, 'triangle', .05);
    else if (kind === 'die') tone(400, 50, .5, 'triangle', .14);
    else if (kind === 'no') tone(140, 110, .15, 'square', .07);
    else if (kind === 'win') [523, 659, 784, 1046].forEach((f, i) => tone(f, f, .35, 'triangle', .12, i * .13));
    else if (kind === 'lose') [392, 330, 262, 196].forEach((f, i) => tone(f, f, .4, 'triangle', .12, i * .16));
  } catch { /* audio is optional */ }
}
function toggleSound() {
  G.sound = !G.sound;
  $('btn-sound').innerHTML = G.sound ? '🔊 Sound <kbd>M</kbd>' : '🔇 Muted <kbd>M</kbd>';
}

// ---------- rendering ----------
function burst(u, col, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = .01 + Math.random() * .045;
    G.particles.push({ x: u.px + .5, y: u.py + .5, vx: Math.cos(a) * v, vy: Math.sin(a) * v - .015,
      life: 30 + Math.random() * 22, col, r: 2 + Math.random() * 2.6 });
  }
}
function addFloater(u, text, col) {
  G.floaters.push({ x: u.px + .5, y: u.py - .1, text, col, life: 62 });
}
const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635; h = (h ^ (h >> 13)) * 1274126177; return ((h ^ (h >> 16)) >>> 0) / 4294967295; };

function drawTile(x, y, now) {
  const px = x * TILE, py = y * TILE, t = terrainAt(x, y), h = hash(x, y);
  const checker = (x + y) % 2 === 0;
  if (t === 'W') {
    const g = ctx.createLinearGradient(px, py, px, py + TILE);
    g.addColorStop(0, '#1d5f9e'); g.addColorStop(1, '#123f70');
    ctx.fillStyle = g; ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = 'rgba(160,220,255,.5)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 12 + i * 20 + Math.sin(now / 500 + x + i * 2) * 2.5;
      ctx.beginPath();
      ctx.moveTo(px + 6 + (i % 2) * 14, wy);
      ctx.quadraticCurveTo(px + 20 + (i % 2) * 14, wy - 5, px + 34 + (i % 2) * 14, wy);
      ctx.stroke();
    }
  } else if (t === '#') {
    ctx.fillStyle = checker ? '#5a5348' : '#4e473d'; ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = '#6e6557'; ctx.fillRect(px + 4, py + 6, TILE - 8, 20);
    ctx.fillStyle = '#7d7466'; ctx.fillRect(px + 4, py + 30, TILE - 8, 18);
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(px + 4, py + 48, TILE - 8, 10);
    ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.lineWidth = 1.5;
    ctx.strokeRect(px + 4, py + 6, TILE - 8, 20); ctx.strokeRect(px + 4, py + 30, TILE - 8, 18);
    ctx.beginPath(); ctx.moveTo(px + 20 + h * 22, py + 6); ctx.lineTo(px + 16 + h * 22, py + 26); ctx.stroke();
    ctx.fillStyle = '#3f7a3a'; // moss
    ctx.beginPath(); ctx.ellipse(px + 12 + h * 36, py + 10, 9, 4, 0, 0, 7); ctx.fill();
  } else {
    ctx.fillStyle = t === 'G' ? '#274b57' : checker ? '#79a856' : '#6f9e4e';
    ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = 'rgba(255,255,220,.10)';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + hash(x * 9 + i, y) * 56 + 3, py + hash(x, y * 7 + i) * 56 + 3, 3, 6);
    if (t === 'F') {
      for (const [ox, oy, s] of [[18, 40, 1], [42, 34, 1.25], [30, 52, .85]]) {
        ctx.fillStyle = '#5a4028'; ctx.fillRect(px + ox - 2.5, py + oy - 8, 5, 10);
        ctx.fillStyle = '#2e6b34';
        ctx.beginPath(); ctx.moveTo(px + ox, py + oy - 34 * s);
        ctx.lineTo(px + ox - 13 * s, py + oy - 6); ctx.lineTo(px + ox + 13 * s, py + oy - 6); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#3c8a44';
        ctx.beginPath(); ctx.moveTo(px + ox, py + oy - 34 * s);
        ctx.lineTo(px + ox - 8 * s, py + oy - 14); ctx.lineTo(px + ox + 8 * s, py + oy - 14); ctx.closePath(); ctx.fill();
      }
    } else if (t === 'H') {
      ctx.fillStyle = '#9a7b4f';
      ctx.beginPath(); ctx.moveTo(px + 6, py + 54); ctx.quadraticCurveTo(px + 32, py + 8, px + 58, py + 54); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#b08d5c';
      ctx.beginPath(); ctx.moveTo(px + 18, py + 54); ctx.quadraticCurveTo(px + 34, py + 20, px + 50, py + 54); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e8e2d4';
      ctx.beginPath(); ctx.moveTo(px + 26, py + 26); ctx.quadraticCurveTo(px + 32, py + 15, px + 38, py + 26);
      ctx.quadraticCurveTo(px + 32, py + 31, px + 26, py + 26); ctx.fill();
    } else if (t === 'G') {
      const pulse = .65 + Math.sin(now / 320) * .35;
      ctx.strokeStyle = `rgba(95,242,255,${pulse})`; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(px + 32, py + 32, 21, 0, 7); ctx.stroke();
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(px + 32, py + 32, 13, now / 700, now / 700 + 4.4); ctx.stroke();
      ctx.fillStyle = `rgba(95,242,255,${pulse})`;
      ctx.font = 'bold 17px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('⬆', px + 32, py + 32 + Math.sin(now / 320) * 2.5);
      for (let i = 0; i < 3; i++) {
        const a = now / 900 + i * 2.1;
        ctx.beginPath(); ctx.arc(px + 32 + Math.cos(a) * 21, py + 32 + Math.sin(a) * 21, 2.6, 0, 7); ctx.fill();
      }
    }
  }
  ctx.strokeStyle = 'rgba(20,30,20,.18)'; ctx.lineWidth = 1;
  ctx.strokeRect(px + .5, py + .5, TILE - 1, TILE - 1);
}

function drawUnit(u, now) {
  const c = CLASSES[u.cls];
  const bob = u.floating ? Math.sin(now / 260 + u.id) * 4 - 13 : Math.sin(now / 600 + u.id * 2) * 1.2;
  const cx = (u.px + .5) * TILE + u.lx * u.lunge * TILE;
  const groundY = (u.py + .82) * TILE;
  const cy = (u.py + .52) * TILE + bob + u.ly * u.lunge * TILE;
  // shadow (shrinks and fades as the unit floats higher)
  ctx.fillStyle = u.floating ? 'rgba(0,0,0,.18)' : 'rgba(0,0,0,.32)';
  ctx.beginPath(); ctx.ellipse(cx, groundY, u.floating ? 13 : 19, 6, 0, 0, 7); ctx.fill();
  if (u.floating) {
    ctx.strokeStyle = 'rgba(95,242,255,.85)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(cx, groundY, 20 + Math.sin(now / 240) * 2.5, 8, 0, 0, 7); ctx.stroke();
    ctx.fillStyle = 'rgba(95,242,255,.9)'; ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center'; ctx.fillText('⬆', cx + 20, cy - 16 + Math.sin(now / 240) * 2);
  }
  // active ring
  if (u === G.active && G.phase === 'play') {
    ctx.strokeStyle = '#ffd97a'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.ellipse(cx, groundY, 24 + Math.sin(now / 200) * 2, 10, 0, 0, 7); ctx.stroke();
  }
  // body: rounded token with class colour, trim sash, face glyph
  const R = u.cls === 'warlord' ? 23 : 20;
  const g = ctx.createRadialGradient(cx - 7, cy - 9, 4, cx, cy, R + 4);
  g.addColorStop(0, '#ffffff'); g.addColorStop(.25, c.body); g.addColorStop(1, c.body);
  ctx.fillStyle = u.flash > 0 ? '#ffffff' : g;
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = u.team === 'player' ? '#bfe0ff' : '#ffb0a0'; ctx.stroke();
  ctx.fillStyle = c.trim;
  ctx.beginPath(); ctx.arc(cx, cy, R - 3.5, Math.PI * .18, Math.PI * .82); ctx.lineTo(cx, cy); ctx.closePath();
  ctx.globalAlpha = .5; ctx.fill(); ctx.globalAlpha = 1;
  ctx.font = `${u.cls === 'warlord' ? 25 : 22}px sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(c.face, cx, cy - 1);
  // name + HP bar
  ctx.font = 'bold 10.5px sans-serif';
  ctx.fillStyle = 'rgba(0,0,0,.55)';
  const label = u.name.split(' ').pop();
  const w = ctx.measureText(label).width + 8;
  ctx.beginPath(); ctx.roundRect(cx - w / 2, cy - R - 17, w, 13, 4); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillText(label, cx, cy - R - 10);
  const bw = 42, pct = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(cx - bw / 2 - 1, groundY + 4, bw + 2, 7);
  ctx.fillStyle = pct > .5 ? '#3ddc84' : pct > .28 ? '#ffb84d' : '#ff5c5c';
  ctx.fillRect(cx - bw / 2, groundY + 5, bw * pct, 5);
  if (u.flash > 0) u.flash = Math.max(0, u.flash - .06);
  if (u.lunge > 0) u.lunge = Math.max(0, u.lunge - .09);
}

function render(now) {
  ctx.save();
  if (G.shake > 0) {
    ctx.translate((Math.random() - .5) * G.shake, (Math.random() - .5) * G.shake);
    G.shake *= .82; if (G.shake < .3) G.shake = 0;
  }
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTile(x, y, now);
  // range overlays
  const u = G.active;
  if (G.phase === 'play' && u && u.team === 'player' && !G.busy) {
    ctx.fillStyle = 'rgba(255,70,70,.20)';
    for (const t of threatTiles()) ctx.fillRect(t.x * TILE + 2, t.y * TILE + 2, TILE - 4, TILE - 4);
    for (const [k] of G.reach) {
      const [x, y] = k.split(',').map(Number);
      if (x === u.x && y === u.y) continue;
      ctx.fillStyle = 'rgba(70,150,255,.38)';
      ctx.beginPath(); ctx.roundRect(x * TILE + 3, y * TILE + 3, TILE - 6, TILE - 6, 8); ctx.fill();
      ctx.strokeStyle = 'rgba(160,210,255,.8)'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    // path preview to hovered reachable tile
    if (G.hover && G.reach.has(key(G.hover.x, G.hover.y))) {
      const path = G.reach.get(key(G.hover.x, G.hover.y)).path;
      ctx.strokeStyle = '#ffe29a'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath();
      path.forEach((p, i) => i ? ctx.lineTo((p.x + .5) * TILE, (p.y + .5) * TILE)
                               : ctx.moveTo((p.x + .5) * TILE, (p.y + .5) * TILE));
      ctx.stroke();
      for (const p of path.slice(1)) {
        ctx.fillStyle = '#ffe29a';
        ctx.beginPath(); ctx.arc((p.x + .5) * TILE, (p.y + .5) * TILE, 4, 0, 7); ctx.fill();
      }
    }
    for (const e of G.targets) {
      ctx.strokeStyle = '#ff4545'; ctx.lineWidth = 3.5;
      const p = 4 + Math.sin(now / 180) * 2;
      ctx.beginPath(); ctx.roundRect(e.x * TILE + p, e.y * TILE + p, TILE - 2 * p, TILE - 2 * p, 10); ctx.stroke();
      ctx.fillStyle = '#ff4545'; ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('⚔', (e.x + .5) * TILE, e.y * TILE + 12);
    }
  }
  // cursor
  if (G.phase === 'play' && G.hover) {
    ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 2.5;
    ctx.strokeRect(G.hover.x * TILE + 1.5, G.hover.y * TILE + 1.5, TILE - 3, TILE - 3);
  }
  const sorted = [...alive()].sort((a, b) => a.py - b.py);
  for (const unit of sorted) drawUnit(unit, now);
  // particles + floaters
  G.particles = G.particles.filter(p => p.life > 0);
  for (const p of G.particles) {
    p.x += p.vx; p.y += p.vy; p.life--;
    ctx.globalAlpha = Math.min(1, p.life / 22); ctx.fillStyle = p.col;
    ctx.beginPath(); ctx.arc(p.x * TILE, p.y * TILE, p.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  G.floaters = G.floaters.filter(f => f.life > 0);
  for (const f of G.floaters) {
    f.y -= .012; f.life--;
    ctx.globalAlpha = Math.min(1, f.life / 26);
    ctx.font = 'bold 19px sans-serif'; ctx.textAlign = 'center';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.65)';
    ctx.strokeText(f.text, f.x * TILE, f.y * TILE);
    ctx.fillStyle = f.col; ctx.fillText(f.text, f.x * TILE, f.y * TILE);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  requestAnimationFrame(render);
}

// ---------- boot / title ----------
function startBattle() {
  hideOverlay();
  G.phase = 'play'; G.startedAt = performance.now();
  setupBattle();
}
function showTitle() {
  G.phase = 'title';
  setupBattle(); G.phase = 'title'; G.busy = true;
  showOverlay(`
    <h1>GRAVITAS</h1><h2>SKYBOUND TACTICS</h2>
    <p>Warlord Vex's raiders hold the far bank, behind a river and a ruined wall.
    Your four skybound heroes each carry a charge of <span class="cyan">anti-gravity</span>:
    press <b>G</b> and a hero floats clean over the river and the wall — faster,
    striking down from the high ground, hard to hit — until gravity snaps back.</p>
    <p>Units act in speed order (see the turn bar). Move on blue tiles, attack
    red-ringed enemies, use forest and hills, and rout every raider.</p>
    <button id="ov-btn">⚔️ Begin the battle</button>
    <div class="keys">Mouse hover + click · Arrow keys + Enter · G anti-gravity · W wait · R restart · M sound</div>`);
  renderTurnbar(); renderSide(G.units[0]);
}
showTitle();
requestAnimationFrame(render);

// Screenshot / test hooks (invisible in normal play): ?shot=battle|gravity|end stages a scene.
const shot = new URLSearchParams(location.search).get('shot');
if (shot === 'battle' || shot === 'gravity' || shot === 'end') {
  startBattle();
  if (shot === 'gravity') {
    // Stage mid-battle: Nix weightless over the river, squad advanced, a raider wounded.
    const nix = G.units.find(u => u.name === 'Nix');
    nix.x = 6; nix.y = 3; nix.px = 6; nix.py = 3; nix.floating = true; nix.gravCharges = 1;
    const bram = G.units.find(u => u.name === 'Ser Bram');
    bram.x = 5; bram.y = 4; bram.px = 5; bram.py = 4; bram.hp = 27;
    const maw = G.units.find(u => u.name === 'Maw');
    maw.hp = 13;
    G.round = 3; $('round').textContent = 3;
    // Make it Nix's turn so her floating move range is on show.
    G.order = [nix, ...G.order.filter(u => u !== nix)];
    G.turnIdx = 0; G.active = nix; G.moved = false; G.busy = false;
    refreshReach(); renderSide(); renderTurnbar();
    log('⬆ Nix inverts gravity and drifts over the river toward Maw!', 'grav');
  }
  if (shot === 'end') {
    for (const e of alive('enemy')) { e.hp = 1; }
    const bram = G.units.find(u => u.name === 'Ser Bram');
    bram.x = 10; bram.y = 4; bram.px = 10; bram.py = 4; bram.hp = 17;
    G.units.find(u => u.name === 'Lyra').hp = 14;
    G.units.find(u => u.name === 'Odessa').hp = 6;
    G.units.find(u => u.name === 'Nix').hp = 9;
    G.round = 6; $('round').textContent = 6;
    G.startedAt = performance.now() - 95000;
    for (const e of alive('enemy')) if (e.name !== 'Warlord Vex') { e.alive = false; e.hp = 0; }
    G.order = [bram, ...G.order.filter(u => u !== bram && u.alive)];
    G.turnIdx = 0; G.active = bram; G.moved = true; G.busy = false;
    refreshReach(); renderSide(); renderTurnbar();
  }
}
window.__game = G; // headless play-test handle
window.__ready = true;
