// Shutoff: the page. Every answer comes from Relate, running in a web worker, through the query files of the repo.
import { VIEW, ROOMS, PANELS, ICONS, GROUND_Y } from './layout.js';

const $ = (s, el = document) => el.querySelector(s);
const NS = 'http://www.w3.org/2000/svg';
const words = (name) => String(name).replace(/-/g, ' ');
const TYPE = { water: 'WATER_FROM', hot: 'HOT_FROM', power: 'POWER_FROM', gas: 'GAS_FROM' };
const SUPPLY_OF = Object.fromEntries(Object.entries(TYPE).map(([k, v]) => [v, k]));
const STOP = { water: 'stop-leak', hot: 'stop-leak', power: 'stop-power', gas: 'stop-gas' };
const LIMIT_MS = 2000;

const params = new URLSearchParams(location.search);
if (params.get('palette')) document.documentElement.dataset.palette = params.get('palette');

// ---- the engine in a worker, with a 2 second watchdog ----------------------------------------------------------

class Engine {
  constructor() { this.n = 0; this.wait = new Map(); this.restarts = 0; }
  start(mode) {
    this.ready = this._start(mode);
    return this.ready;
  }
  async _start(mode) {
    this.mode = mode;
    if (this.w) this.w.terminate();
    this.w = new Worker('./worker.js', { type: 'module' });
    this.w.onmessage = (e) => {
      const f = this.wait.get(e.data.id);
      if (f) { this.wait.delete(e.data.id); f(e.data); }
    };
    const r = await this.post({ op: 'open', mode, seed: SEED, queries: QUERIES }, 30000);
    if (!r.ok) throw new Error(r.error);
  }
  async send(msg, ms = LIMIT_MS) {
    // a question asked while the engine restarts waits for it
    try { await this.ready; } catch (e) { return { ok: false, error: String(e.message || e) }; }
    return this.post(msg, ms);
  }
  post(msg, ms) {
    return new Promise((resolve) => {
      const id = ++this.n;
      this.wait.set(id, resolve);
      setTimeout(async () => {
        if (!this.wait.has(id)) return;
        this.wait.delete(id);
        this.restarts += 1;
        for (const [, f] of this.wait) f({ ok: false, error: 'restarted' });
        this.wait.clear();
        this.start(this.mode);
        resolve({ ok: false, timeout: true, error: 'That question took too long. The engine was restarted.' });
      }, ms);
      this.w.postMessage({ id, ...msg });
    });
  }
  async ask(name, p = null) {
    const r = await this.send({ op: 'ask', name, params: p });
    if (!r.ok) throw new Error(r.error);
    return r.out;
  }
  async raw(q, p = null) { return this.send({ op: 'raw', q, params: p }); }
}

let SEED = '';
let QUERIES = {};
const db = new Engine();
const state = { supply: 'water', fixtures: [], controls: [], links: [], byName: {}, selected: null, tab: 'answer', zoom: null };

// ---- loading --------------------------------------------------------------------------------------------------

async function load(mode = 'demo') {
  setStatus('Loading the house');
  await db.start(mode);
  await refresh();
  setStatus('');
}

async function refresh() {
  const [fixtures, controls, links] = await Promise.all([db.ask('fixtures'), db.ask('controls'), db.ask('supply-links')]);
  state.fixtures = fixtures;
  state.controls = controls;
  state.links = links;
  state.byName = {};
  for (const f of fixtures) state.byName[f.name] = { ...f, kind2: 'Fixture' };
  for (const c of controls) state.byName[c.name] = { ...c, kind2: c.kind };
  state.feeds = {};
  for (const l of links) (state.feeds[l.from] ||= {})[l.type] = l.to;
  if (db.mode === 'demo') drawHouse(); else drawList();
  const counts = await db.ask('node-counts');
  document.body.dataset.counts = JSON.stringify(Object.fromEntries(counts.map((r) => [r.label, r.n])));
  renderTab();
}

function setStatus(t) { $('#status').textContent = t; }

// ---- the drawing ----------------------------------------------------------------------------------------------

function el(name, attrs = {}, parent = null) {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (parent) parent.appendChild(e);
  return e;
}

const pos = {};

function drawHouse() {
  $('#drawing').hidden = false;
  $('#mylist').hidden = true;
  const svg = el('svg', { viewBox: `0 0 ${VIEW.w} ${VIEW.h}`, class: 'house', role: 'img',
    'aria-label': 'Cutaway drawing of the house' });
  const defs = el('defs', {}, svg);
  for (const [k, d] of Object.entries(ICONS)) { const s = el('symbol', { id: `i-${k}`, viewBox: '0 0 24 24' }, defs); el('path', { d }, s); }
  // ground, soil, roof
  el('rect', { x: 0, y: GROUND_Y, width: VIEW.w, height: VIEW.h - GROUND_Y, class: 'soil' }, svg);
  el('line', { x1: 0, y1: GROUND_Y, x2: VIEW.w, y2: GROUND_Y, class: 'grade' }, svg);
  el('path', { d: 'M140 150 L550 40 L960 150 Z', class: 'roof' }, svg);
  el('path', { d: 'M10 330 L90 290 L170 330 Z', class: 'roof' }, svg);
  const roomsG = el('g', { class: 'rooms' }, svg);
  const lines = el('g', { class: 'lines' }, svg);
  const items = el('g', { class: 'items' }, svg);
  state.svg = svg; state.linesG = lines;
  for (const [name, r] of Object.entries(ROOMS)) {
    const g = el('g', { class: 'room', 'data-room': name }, roomsG);
    el('rect', { x: r.x, y: r.y, width: r.w, height: r.h, class: name === 'yard' ? 'yard' : 'wall' }, g);
    const t = el('text', { x: r.x + 8, y: r.y + 17, class: 'roomname' }, g);
    t.textContent = words(r.label || name);
    g.addEventListener('click', () => zoomTo(name));
  }
  for (const [name, p] of Object.entries(PANELS)) {
    const g = el('g', { class: 'panelbox item', tabindex: 0, role: 'button', 'data-name': name,
      'aria-label': `${words(name)}, open the panel door` }, items);
    el('rect', { x: p.x, y: p.y, width: p.w, height: p.h, rx: 4 }, g);
    for (let i = 0; i < Math.floor((p.h - 12) / 8); i++) el('rect', { x: p.x + 6, y: p.y + 8 + i * 8, width: p.w - 12, height: 4, class: 'slot' }, g);
    pos[name] = { x: p.x + p.w / 2, y: p.y + p.h / 2 };
    const lt = el('text', { x: p.x + p.w / 2, y: p.y - 6, class: 'mainlabel', 'text-anchor': 'middle' }, g);
    lt.textContent = 'PANEL';
    g.addEventListener('click', (e) => { e.stopPropagation(); openPanel(name); });
  }
  // fixtures in a grid, valves on the floor of each room
  const perRoom = {};
  for (const f of state.fixtures) (perRoom[f.room] ||= { f: [], v: [] }).f.push(f);
  for (const c of state.controls) if (c.kind === 'Valve') (perRoom[c.room] ||= { f: [], v: [] }).v.push(c);
  for (const [room, { f, v }] of Object.entries(perRoom)) {
    const r = ROOMS[room];
    if (!r) continue;
    const panel = Object.values(PANELS).find((p) => p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h);
    const usable = (panel ? panel.x - r.x : r.w) - 8;
    const cols = Math.max(1, Math.floor(usable / 38));
    f.forEach((fx, i) => {
      const x = r.x + 26 + (i % cols) * 38;
      const y = r.y + 42 + Math.floor(i / cols) * 38;
      pos[fx.name] = { x, y };
      const g = el('g', { class: `fixture item${fx.critical ? ' critical' : ''}`, tabindex: 0, role: 'button', 'data-name': fx.name,
        'aria-label': `${words(fx.name)}${fx.critical ? ', critical' : ''}` }, items);
      el('circle', { cx: x, cy: y, r: 16, class: 'disc' }, g);
      el('use', { href: `#i-${ICONS[fx.kind] ? fx.kind : 'appliance'}`, x: x - 10, y: y - 10, width: 20, height: 20 }, g);
      el('title', {}, g).textContent = words(fx.name);
      g.addEventListener('click', (e) => { e.stopPropagation(); if (!zoomFirst(fx.room)) pickFixture(fx.name); });
    });
    const vcols = Math.max(1, Math.floor(usable / 30));
    v.forEach((c, i) => {
      const x = r.x + 20 + (i % vcols) * 30;
      const y = r.y + r.h - 18 - Math.floor(i / vcols) * 28;
      pos[c.name] = { x, y };
      const g = el('g', { class: `valve item sup-${c.supply}${c.main ? ' main' : ''}`, tabindex: 0, role: 'button', 'data-name': c.name,
        'aria-label': `${words(c.name)} valve${c.main ? ', main' : ''}` }, items);
      el('rect', { x: x - 9, y: y - 9, width: 18, height: 18, transform: `rotate(45 ${x} ${y})`, class: 'diamond' }, g);
      if (c.main) {
        el('circle', { cx: x, cy: y, r: 4, class: 'maindot' }, g);
        const t = el('text', { x, y: y - 16, class: 'mainlabel', 'text-anchor': 'middle' }, g);
        t.textContent = 'MAIN';
      }
      el('title', {}, g).textContent = words(c.name);
      g.addEventListener('click', (e) => { e.stopPropagation(); if (!zoomFirst(c.room)) pickControl(c.name); });
    });
  }
  // breakers sit in their panel
  for (const c of state.controls) if (c.kind === 'Breaker') {
    const p = Object.entries(PANELS).find(([n, b]) => ROOMS[c.room] && b.x >= ROOMS[c.room].x && b.x < ROOMS[c.room].x + ROOMS[c.room].w);
    pos[c.name] = p ? pos[p[0]] : { x: 0, y: 0 };
  }
  for (const it of items.querySelectorAll('.item')) it.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); it.dispatchEvent(new MouseEvent('click')); } });
  const legend = document.createElement('p');
  legend.className = 'legend';
  legend.innerHTML = '<span class="lg fx"></span>fixture <span class="lg fx crit"></span>critical <span class="lg dia"></span>valve <span class="lg pnl"></span>breaker panel';
  $('#drawing').replaceChildren(svg, legend);
  drawNetwork();
}

function drawNetwork() {
  if (!state.linesG) return;
  state.linesG.replaceChildren();
  const want = TYPE[state.supply];
  for (const l of state.links) {
    if (l.type !== want || !pos[l.from] || !pos[l.to]) continue;
    el('path', { d: elbow(pos[l.from], pos[l.to]), class: `net sup-${state.supply}` }, state.linesG);
  }
}

function elbow(a, b) { return `M${a.x} ${a.y} V${(a.y + b.y) / 2} H${b.x} V${b.y}`; }

// On a small screen the first tap zooms into the room, so the next tap hits the right thing.
function zoomFirst(room) {
  if (state.zoom || !state.svg || state.svg.getBoundingClientRect().width > 700) return false;
  zoomTo(room);
  return true;
}

function zoomTo(room) {
  if (!state.svg || state.svg.getBoundingClientRect().width > 700) return;
  const r = ROOMS[room];
  state.svg.setAttribute('viewBox', `${r.x - 12} ${r.y - 12} ${r.w + 24} ${r.h + 24}`);
  state.zoom = room;
  $('#whole').hidden = false;
}

function wholeHouse() {
  state.svg?.setAttribute('viewBox', `0 0 ${VIEW.w} ${VIEW.h}`);
  state.zoom = null;
  $('#whole').hidden = true;
}

// route from a thing up to a control, walking the feeds the store gave us (the answer itself came from Relate)
function route(from, to, types) {
  const out = [from];
  let at = from;
  for (let i = 0; i < 12 && at !== to; i++) {
    const f = state.feeds[at] || {};
    const next = types.map((t) => f[t]).find((n) => n && reaches(n, to, types, 12));
    if (!next) break;
    out.push(next);
    at = next;
  }
  return out;
}

function reaches(a, b, types, depth) {
  if (a === b) return true;
  if (depth === 0) return false;
  const f = state.feeds[a] || {};
  return types.some((t) => f[t] && reaches(f[t], b, types, depth - 1));
}

function light(path, offNames, controlName, flagged = []) {
  if (!state.svg) return;
  state.svg.querySelectorAll('.lit, .off, .pulse, .chosen, .flag').forEach((e) => e.classList.remove('lit', 'off', 'pulse', 'chosen', 'flag'));
  for (const n of flagged) state.svg.querySelector(`[data-name="${n}"]`)?.classList.add('flag');
  state.svg.querySelectorAll('.route').forEach((e) => e.remove());
  const offSet = new Set(offNames);
  for (const it of state.svg.querySelectorAll('.item')) if (offSet.has(it.dataset.name)) it.classList.add('off');
  for (let i = 0; i + 1 < path.length; i++) {
    const a = pos[path[i]], b = pos[path[i + 1]];
    const f = state.feeds[path[i]] || {};
    const t = Object.keys(f).find((k) => f[k] === path[i + 1]);
    if (a && b) el('path', { d: elbow(a, b), class: `route sup-${SUPPLY_OF[t] || state.supply}` }, state.linesG);
  }
  const c = state.svg.querySelector(`[data-name="${controlName}"]`) ||
    state.svg.querySelector(`[data-name="${panelOf(controlName)}"]`);
  c?.classList.add('pulse');
  state.svg.querySelector(`[data-name="${path[0]}"]`)?.classList.add('chosen');
}

function panelOf(name) {
  const c = state.byName[name];
  if (!c || c.kind !== 'Breaker') return null;
  return Object.keys(PANELS).find((p) => ROOMS[c.room] && PANELS[p].x >= ROOMS[c.room].x && PANELS[p].x < ROOMS[c.room].x + ROOMS[c.room].w);
}

// ---- answers --------------------------------------------------------------------------------------------------

async function pickFixture(name) {
  const fx = state.byName[name];
  const have = Object.keys(state.feeds[name] || {}).map((t) => SUPPLY_OF[t]);
  let supply = state.supply;
  let note = '';
  const fits = (s) => have.includes(s) || (s === 'water' && have.includes('hot')) || (s === 'hot' && have.includes('water'));
  if (!fits(supply) && have.length) {
    supply = have.includes('water') || have.includes('hot') ? 'water' : have[0];
    note = `${cap(words(name))} has no ${state.supply === 'hot' ? 'hot water' : state.supply}. Showing ${supply === 'hot' ? 'hot water' : supply}.`;
    setSupply(supply, false);
  }
  showTab('answer');
  const found = await safe(() => db.ask(STOP[supply], { fixture: name }));
  if (!found) return;
  if (!found.length) {
    renderPanel(`<h2>${words(name)}</h2><p class="warn">Nothing in the record stops this. See Gaps.</p>`);
    light([name], [], null);
    return;
  }
  const offs = {};
  for (const c of found) offs[c.control] = await safe(() => db.ask('goes-off', { control: c.control }));
  state.selected = { name, supply, found, offs, note, pick: found[0].control };
  renderAnswer();
}

function renderAnswer() {
  const s = state.selected;
  if (!s) { renderPanel(START); return; }
  const c = state.byName[s.pick];
  const off = s.offs[s.pick] || [];
  const main = s.found.find((x) => x.main);
  const verb = s.supply === 'power' ? 'Switch off' : 'Close';
  const types = s.supply === 'power' ? ['POWER_FROM'] : s.supply === 'gas' ? ['GAS_FROM'] : ['HOT_FROM', 'WATER_FROM'];
  light(route(s.name, s.pick, types), off.map((x) => x.name), s.pick);
  const crit = off.filter((x) => x.critical);
  renderPanel(`
    ${s.note ? `<p class="note">${s.note}</p>` : ''}
    <p class="for">${s.supply === 'power' ? 'Power fault at' : s.supply === 'gas' ? 'Gas at' : 'Leak at'} <b>${words(s.name)}</b></p>
    <h2 class="do">${verb} <span>${words(s.pick)}</span></h2>
    <p class="where">${c.kind === 'Breaker' ? `In the ${words(panelOf(s.pick) || 'panel')}, ` : ''}${words(c.room)}</p>
    ${c.picture ? `<img class="card" src="${c.picture}" alt="Picture card of ${words(s.pick)}">` : '<p class="warn">No picture of this one yet.</p>'}
    <p class="offline"><b>${off.length}</b> ${off.length === 1 ? 'thing goes' : 'things go'} off with it${crit.length ? `, <b class="crit">${crit.length} critical</b>` : ''}.</p>
    <div class="chips" role="group" aria-label="Every control that stops it, nearest first">
      ${s.found.map((x) => `<button class="chip${x.control === s.pick ? ' on' : ''}" data-pick="${x.control}">
        <span>${words(x.control)}</span><small>${x.steps} ${x.steps === 1 ? 'step' : 'steps'} up, ${(s.offs[x.control] || []).length} off${x.main ? ', main' : ''}</small></button>`).join('')}
    </div>
    ${main && main.control !== s.pick ? `<p class="compare">The main, ${words(main.control)}, would turn off ${(s.offs[main.control] || []).length}.</p>` : ''}
    ${safety(s.supply)}
    <details><summary>What goes off</summary><ul class="offlist">${off.map((x) => `<li${x.critical ? ' class="crit"' : ''}>${words(x.name)}</li>`).join('')}</ul></details>`);
  for (const b of document.querySelectorAll('[data-pick]')) b.addEventListener('click', () => { s.pick = b.dataset.pick; renderAnswer(); });
}

function safety(supply) {
  if (supply === 'gas') return '<p class="safety">Smell gas? Close it if you can do so safely, leave the house, and call your gas company or a licensed gas fitter from outside. Do not relight anything.</p>';
  if (supply === 'power') return '<p class="safety">Switch off only. Call a licensed electrician for any wiring work.</p>';
  return '';
}

async function pickControl(name) {
  showTab('answer');
  const off = await safe(() => db.ask('goes-off', { control: name }));
  if (!off) return;
  const c = state.byName[name];
  state.selected = null;
  light([name], off.map((x) => x.name), name);
  const crit = off.filter((x) => x.critical);
  renderPanel(`
    <p class="for">${c.kind === 'Breaker' ? 'Breaker' : 'Valve'}${c.main ? ', the main' : ''}</p>
    <h2 class="do"><span>${words(name)}</span></h2>
    <p class="where">${words(c.room)}${c.amps ? `, ${c.amps} amps` : ''}</p>
    ${c.picture ? `<img class="card" src="${c.picture}" alt="Picture card of ${words(name)}">` : '<p class="warn">No picture of this one yet.</p>'}
    <p class="offline">${c.kind === 'Breaker' ? 'Switch it off' : 'Close it'} and <b>${off.length}</b> ${off.length === 1 ? 'thing goes' : 'things go'} off${crit.length ? `, <b class="crit">${crit.length} critical</b>` : ''}.</p>
    ${safety(c.supply === 'gas' ? 'gas' : c.kind === 'Breaker' ? 'power' : '')}
    <ul class="offlist">${off.map((x) => `<li${x.critical ? ' class="crit"' : ''}>${words(x.name)}</li>`).join('')}</ul>`);
}

function openPanel(panel) {
  showTab('answer');
  const room = Object.keys(ROOMS).find((r) => PANELS[panel].x >= ROOMS[r].x && PANELS[panel].x < ROOMS[r].x + ROOMS[r].w &&
    PANELS[panel].y >= ROOMS[r].y && PANELS[panel].y < ROOMS[r].y + ROOMS[r].h);
  const list = state.controls.filter((c) => c.kind === 'Breaker' && c.room === room).sort((a, b) => (b.main === true) - (a.main === true));
  renderPanel(`<p class="for">Panel door open</p><h2 class="do"><span>${words(panel)}</span></h2>
    <div class="breakers">${list.map((b) => `<button class="brk${b.main ? ' main' : ''}" data-brk="${b.name}"><span>${words(b.name)}</span><small>${b.amps} A</small></button>`).join('')}</div>`);
  for (const b of document.querySelectorAll('[data-brk]')) b.addEventListener('click', () => pickControl(b.dataset.brk));
}

async function safe(fn) {
  try { return await fn(); } catch (e) {
    setStatus(String(e.message || e));
    return null;
  }
}

function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

// ---- tabs -----------------------------------------------------------------------------------------------------

const START = `<h2>Tap what is leaking.</h2><p>Pick a supply at the top. Tap a tap, a toilet or an appliance in the drawing.
  You see the valve or breaker that stops it, its picture, and what else goes off.</p>
  <p>Tap a diamond (a valve) or a panel box to see what it turns off.</p>`;

function renderPanel(html) {
  $('#panel').innerHTML = html;
  if (window.innerWidth <= 900 && state.userActed) $('#panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
document.addEventListener('click', () => { state.userActed = true; }, { capture: true });

function showTab(tab) {
  state.tab = tab;
  for (const b of document.querySelectorAll('[data-tab]')) b.setAttribute('aria-selected', String(b.dataset.tab === tab));
}

async function renderTab() {
  const t = state.tab;
  if (t === 'answer') { if (state.selected) renderAnswer(); else renderPanel(START); return; }
  if (t === 'find') return renderFind();
  if (t === 'away') return renderAway();
  if (t === 'gaps') return renderGaps();
  if (t === 'mine') return renderMine();
}

function renderFind() {
  const rooms = {};
  for (const f of state.fixtures) (rooms[f.room] ||= []).push(f);
  renderPanel(`<h2>Find it</h2>${Object.keys(rooms).sort().map((r) => `<h3>${words(r)}</h3><div class="findrow">${rooms[r]
    .map((f) => `<button class="find" data-fx="${f.name}">${words(f.name)}</button>`).join('')}</div>`).join('')}`);
  for (const b of document.querySelectorAll('[data-fx]')) b.addEventListener('click', () => pickFixture(b.dataset.fx));
}

async function awayPlan() {
  const breakers = await db.ask('away-breakers');
  const feeds = Object.fromEntries((await db.ask('breaker-feeds')).map((r) => [r.breaker, r.fed_by]));
  const off = [], keep = [];
  for (const r of breakers) {
    if (r.critical > 0) keep.push(r.breaker);
    else if ((await db.ask('goes-off', { control: r.breaker })).length) off.push(r.breaker);
  }
  const close = state.controls.filter((c) => c.kind === 'Valve' && c.main && c.supply === 'water').map((c) => c.name);
  return { close, off: off.filter((b) => !off.includes(feeds[b])), keep };
}

async function renderAway() {
  const plan = await safe(awayPlan);
  if (!plan) return;
  renderPanel(`<h2>Away for two weeks</h2>
    <h3>Close</h3><ul class="todo">${plan.close.map((n) => `<li><label><input type="checkbox"> ${words(n)}</label></li>`).join('')}</ul>
    <h3>Switch off</h3><ul class="todo">${plan.off.map((n) => `<li><label><input type="checkbox"> ${words(n)}</label></li>`).join('')}</ul>
    <h3>Keep on</h3><ul class="keep">${plan.keep.map((n) => `<li>${words(n)}</li>`).join('')}</ul>
    <p class="safety">Gas: leave it as it is. If it is closed, a licensed gas fitter turns it back on.</p>`);
  light([], [], null);
}

async function renderGaps() {
  const g = await safe(async () => ({
    path: [...new Set((await db.ask('gap-no-path')).map((r) => r.name))],
    unused: (await db.ask('gap-unused')).map((r) => r.name),
    pic: (await db.ask('gap-no-picture')).map((r) => r.name),
    mixed: (await db.ask('gap-mixed-critical')).map((r) => r.name),
  }));
  if (!g) return;
  const total = g.path.length + g.unused.length + g.pic.length + g.mixed.length;
  const sec = (title, why, list) => list.length ? `<h3>${title}</h3><p class="why">${why}</p><div class="findrow">${list
    .map((n) => `<button class="find gap" data-gap="${n}">${words(n)}</button>`).join('')}</div>` : '';
  renderPanel(`<h2>${total ? `${total} gaps in the record` : 'No gaps in the record'}</h2>
    ${sec('No way back to a main', 'Nothing in the record shows what feeds these.', g.path)}
    ${sec('Feeds nothing', 'A valve or breaker with nothing under it. Spare, or a missing line?', g.unused)}
    ${sec('No picture', 'Take a photo so the next person knows what to look for.', g.pic)}
    ${sec('Critical beside ordinary', 'A critical thing shares a breaker. A trip on one plug stops it too.', g.mixed)}`);
  light([], [], null, [...g.path, ...g.unused, ...g.pic, ...g.mixed].map((n) => panelOf(n) || n));
  for (const b of document.querySelectorAll('[data-gap]')) b.addEventListener('click', () => {
    const n = b.dataset.gap;
    if (state.byName[n]?.kind2 === 'Fixture') pickFixture(n); else pickControl(n);
  });
}

// ---- my house: the durable browser store -------------------------------------------------------------------------

let mineRenders = 0;
async function renderMine() {
  const token = ++mineRenders;
  $('#panel').dataset.busy = '1';
  try { await drawMine(token); } finally { if (token === mineRenders) $('#panel').dataset.busy = '0'; }
}

async function drawMine(token) {
  const mine = db.mode === 'mine';
  if (!mine) {
    renderPanel(`<h2>Your own house</h2><p>Add your rooms, valves, breakers and fixtures. They stay in this browser,
      on this device, after a reload. Nothing is sent anywhere.</p>
      <button id="go-mine" class="big">Open my house</button>`);
    $('#go-mine').addEventListener('click', async () => { state.selected = null; await load('mine'); showTab('mine'); renderMine(); });
    return;
  }
  const rooms = (await db.ask('export-nodes')).filter((r) => r.labels.includes('Room')).map((r) => r.props.name);
  if (token !== mineRenders) return;
  const controls = state.controls.map((c) => c.name);
  const opt = (list) => list.map((n) => `<option value="${n}">${words(n)}</option>`).join('');
  renderPanel(`<h2>My house</h2>
    <form id="f-room" class="form"><h3>Add a room</h3>
      <label>Name <input name="name" required maxlength="40" placeholder="kitchen"></label>
      <label>Floor <select name="floor"><option>basement</option><option selected>ground</option><option>upper</option><option>outside</option></select></label>
      <button>Add room</button></form>
    <form id="f-control" class="form"><h3>Add a valve or breaker</h3>
      <label>Name <input name="name" required maxlength="40" placeholder="water main"></label>
      <label>Kind <select name="kind"><option value="Valve">valve</option><option value="Breaker">breaker</option></select></label>
      <label>Supply <select name="supply"><option>water</option><option value="hot">hot water</option><option>gas</option><option>power</option></select></label>
      <label class="tick"><input type="checkbox" name="main"> It is the main</label>
      <label>Room <select name="room" required>${opt(rooms)}</select></label>
      <label>Fed by <select name="from"><option value="">nothing (a main)</option>${opt(controls)}</select></label>
      <button ${rooms.length ? '' : 'disabled'}>Add control</button></form>
    <form id="f-fixture" class="form"><h3>Add a fixture</h3>
      <label>Name <input name="name" required maxlength="40" placeholder="kitchen tap"></label>
      <label>Kind <select name="kind">${Object.keys(ICONS).map((k) => `<option>${k}</option>`).join('')}</select></label>
      <label class="tick"><input type="checkbox" name="critical"> Must not lose power</label>
      <label>Room <select name="room" required>${opt(rooms)}</select></label>
      <label>Supply <select name="supply"><option>water</option><option value="hot">hot water</option><option>gas</option><option>power</option></select></label>
      <label>Fed by <select name="from" required>${opt(controls)}</select></label>
      <button ${controls.length ? '' : 'disabled'}>Add fixture</button></form>
    <div class="row"><button id="export" class="big">Save as house.cypher</button><button id="go-demo">Back to the demo house</button></div>
    <p class="why">Turn the saved file into notes and a .rl file with <code>python -m shutoff import house.cypher --to store/mine</code>.</p>`);
  const slug = (s) => String(s).trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const submit = (id, query, shape) => $(id).addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    const r = await safe(() => db.ask(query, shape(fd)));
    if (r) { setStatus(`Saved ${words(slug(fd.name))}.`); await refresh(); showTab('mine'); renderMine(); }
  });
  submit('#f-room', 'add-room', (d) => ({ name: slug(d.name), floor: d.floor }));
  submit('#f-control', 'add-control', (d) => ({ name: slug(d.name), kind: d.kind, supply: d.kind === 'Breaker' ? 'power' : d.supply,
    main: !!d.main, room: d.room, from: d.from || '' }));
  submit('#f-fixture', 'add-fixture', (d) => ({ name: slug(d.name), kind: d.kind, critical: !!d.critical, room: d.room,
    supply: d.supply, from: d.from }));
  $('#export').addEventListener('click', exportHouse);
  $('#go-demo').addEventListener('click', async () => { await load('demo'); showTab('answer'); renderTab(); });
}

function lit(v) {
  if (typeof v === 'boolean') return String(v);
  if (typeof v === 'number') return String(v);
  if (v === null || v === undefined) return 'null';
  return `'${String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

async function seedText() {
  const nodes = await db.ask('export-nodes');
  const links = await db.ask('export-links');
  const out = ['// A house exported from the Shutoff page.'];
  for (const n of nodes) {
    const keys = Object.keys(n.props).filter((k) => !['type', 'labels', 'body'].includes(k)).sort((a, b) => (a !== 'name') - (b !== 'name') || a.localeCompare(b));
    out.push(`CREATE (:${n.labels.sort()[0]} {${keys.map((k) => `${k}: ${lit(n.props[k])}`).join(', ')}});`);
  }
  for (const l of links) out.push(`MATCH (a:${l.a_label} {name: ${lit(l.a)}}), (b:${l.b_label} {name: ${lit(l.b)}}) CREATE (a)-[:${l.type}]->(b);`);
  return out.join('\n') + '\n';
}

async function exportHouse() {
  const text = await safe(seedText);
  if (!text) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  a.download = 'house.cypher';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function drawList() {
  $('#drawing').hidden = true;
  const box = $('#mylist');
  box.hidden = false;
  state.svg = null; state.linesG = null;
  const rooms = {};
  for (const f of state.fixtures) (rooms[f.room] ||= { f: [], c: [] }).f.push(f);
  for (const c of state.controls) (rooms[c.room] ||= { f: [], c: [] }).c.push(c);
  box.innerHTML = Object.keys(rooms).length ? Object.entries(rooms).map(([r, v]) => `<section class="myroom"><h3>${words(r)}</h3>
    ${v.c.map((c) => `<button class="find ctl" data-ctl="${c.name}">${words(c.name)}</button>`).join('')}
    ${v.f.map((f) => `<button class="find" data-fx="${f.name}">${words(f.name)}</button>`).join('')}</section>`).join('')
    : '<p class="empty">Your house is empty. Add a room, then a main valve, then a fixture.</p>';
  for (const b of box.querySelectorAll('[data-fx]')) b.addEventListener('click', () => pickFixture(b.dataset.fx));
  for (const b of box.querySelectorAll('[data-ctl]')) b.addEventListener('click', () => pickControl(b.dataset.ctl));
}

// ---- controls -------------------------------------------------------------------------------------------------

function setSupply(s, redraw = true) {
  state.supply = s;
  for (const b of document.querySelectorAll('[data-supply]')) b.setAttribute('aria-pressed', String(b.dataset.supply === s));
  $('#hint').textContent = s === 'power' ? 'Tap what has no power.' : s === 'gas' ? 'Tap the gas appliance.' : 'Tap what is leaking.';
  drawNetwork();
  if (redraw && state.selected) pickFixture(state.selected.name);
}

for (const b of document.querySelectorAll('[data-supply]')) b.addEventListener('click', () => setSupply(b.dataset.supply));
for (const b of document.querySelectorAll('[data-tab]')) b.addEventListener('click', () => { showTab(b.dataset.tab); renderTab(); });
$('#whole').addEventListener('click', wholeHouse);
$('#leak').addEventListener('click', async () => {
  setSupply('water', false);
  showTab('answer');
  state.selected = null;
  const main = state.controls.find((c) => c.kind === 'Valve' && c.main && c.supply === 'water');
  const off = main ? await safe(() => db.ask('goes-off', { control: main.name })) : [];
  if (main) light([main.name], [], main.name);
  renderPanel(`<h2 class="urgent">Tap the thing that leaks.</h2>
    <p>You get the nearest valve. That keeps the rest of the house running.</p>
    ${main ? `<h3>Cannot tell where? Close the main.</h3>
    <p class="do small"><span>${words(main.name)}</span>, ${words(main.room)}</p>
    ${main.picture ? `<img class="card" src="${main.picture}" alt="Picture card of ${words(main.name)}">` : ''}
    <p class="offline">All the water goes off: <b>${(off || []).length}</b> things.</p>` : '<p class="warn">No water main in the record yet.</p>'}`);
});

// For tests and for anyone at the console: run one statement through the same watchdog.
window.shutoff = { raw: (q, p) => db.raw(q, p), ask: (n, p) => db.ask(n, p), restarts: () => db.restarts, seedText };

(async () => {
  try {
    [SEED, QUERIES] = await Promise.all([fetch('seed.cypher').then((r) => r.text()), fetch('queries.json').then((r) => r.json())]);
    await load('demo');
    document.body.dataset.ready = '1';
  } catch (e) {
    setStatus(`The house did not load: ${e.message || e}`);
  }
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
})();
