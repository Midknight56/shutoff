// Shutoff: the page. Every answer comes from Relate, running in a web worker, through the query files of the repo.
import { VIEW, ROOMS, PANELS, ICONS, GROUND_Y } from './layout.js';

const $ = (s, el = document) => el.querySelector(s);
const NS = 'http://www.w3.org/2000/svg';
const words = (name) => String(name).replace(/-/g, ' ');
// A fixture's feeds: cold water, hot water, power and gas are separate. A leak can be on either water feed.
const FEED = { WATER_FROM: 'cold', HOT_FROM: 'hot', POWER_FROM: 'power', GAS_FROM: 'gas' };
const LINK = { cold: 'WATER_FROM', hot: 'HOT_FROM', power: 'POWER_FROM', gas: 'GAS_FROM' };
const FAMILY = { water: ['cold', 'hot'], power: ['power'], gas: ['gas'] };
const FEED_WORDS = { cold: 'cold water', hot: 'hot water', power: 'power', gas: 'gas' };
const STOP = { water: 'stop-leak', power: 'stop-power', gas: 'stop-gas' };
const GAP_QUERIES = ['gap-no-path', 'gap-no-path-power', 'gap-no-path-gas'];
const LIMIT_MS = 2000;

const params = new URLSearchParams(location.search);
if (params.get('palette')) document.documentElement.dataset.palette = params.get('palette');

// ---- the engine in a worker, with a 2 second watchdog ----------------------------------------------------------

// Your house lives in one of two browser stores. A restore writes the other one, and only then becomes live.
const SLOTS = ['house', 'house-b'];
function liveSlot() { try { return SLOTS.includes(localStorage.getItem('shutoff-slot')) ? localStorage.getItem('shutoff-slot') : 'house'; } catch (e) { return 'house'; } }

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
    const r = await this.post({ op: 'open', mode, slot: liveSlot(), seed: SEED, queries: QUERIES }, 30000);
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
  async ask(name, p = null, ms = LIMIT_MS) {
    const r = await this.send({ op: 'ask', name, params: p }, ms);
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

// The house you opened last comes back after a reload (your own house, or the demo).
function lastHouse() {
  try { return localStorage.getItem('shutoff-house') === 'mine' ? 'mine' : 'demo'; } catch (e) { return 'demo'; }
}

async function load(mode = 'demo') {
  setStatus('Loading the house');
  try { localStorage.setItem('shutoff-house', mode); } catch (e) { /* private window: the demo opens next time */ }
  document.body.dataset.house = mode;
  $('#which').textContent = mode === 'mine' ? 'My house' : 'Demo house (invented)';
  $('#which').className = `which-house ${mode}`;
  state.editCtl = null; state.editFx = null;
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
  for (const l of links) (state.feeds[l.from] ||= {})[FEED[l.type]] = l.to;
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
  const want = FAMILY[state.supply].map((f) => LINK[f]);
  for (const l of state.links) {
    if (!want.includes(l.type) || !pos[l.from] || !pos[l.to]) continue;
    const f = FEED[l.type];
    el('path', { d: elbow(pos[l.from], pos[l.to]), class: `net sup-${f === 'cold' ? 'water' : f}` }, state.linesG);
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


// ---- lighting a route: the routes are the ones Relate returned, node by node, with the link type of each hop ----

function light(paths, offNames, controls = [], flagged = []) {
  if (!state.svg) return;
  state.svg.querySelectorAll('.lit, .off, .pulse, .chosen, .flag').forEach((e) => e.classList.remove('lit', 'off', 'pulse', 'chosen', 'flag'));
  for (const n of flagged) state.svg.querySelector(`[data-name="${n}"]`)?.classList.add('flag');
  state.svg.querySelectorAll('.route').forEach((e) => e.remove());
  const offSet = new Set(offNames);
  for (const it of state.svg.querySelectorAll('.item')) if (offSet.has(it.dataset.name)) it.classList.add('off');
  const drawn = new Set();
  for (const p of paths) {
    for (let i = 0; i + 1 < p.route.length; i++) {
      const key = `${p.route[i]}>${p.route[i + 1]}`;
      const a = pos[p.route[i]], b = pos[p.route[i + 1]];
      if (drawn.has(key) || !a || !b) continue;
      drawn.add(key);
      const f = FEED[p.links[i]];
      el('path', { d: elbow(a, b), class: `route sup-${f === 'cold' ? 'water' : f}`, 'data-hop': key }, state.linesG);
    }
  }
  for (const c of controls) {
    (state.svg.querySelector(`[data-name="${c}"]`) || state.svg.querySelector(`[data-name="${panelOf(c)}"]`))?.classList.add('pulse');
  }
  if (paths[0]) state.svg.querySelector(`[data-name="${paths[0].route[0]}"]`)?.classList.add('chosen');
}

function panelOf(name) {
  const c = state.byName[name];
  if (!c || c.kind !== 'Breaker') return null;
  return c.panel || null;
}

// ---- answers --------------------------------------------------------------------------------------------------

function offQuery(name) {
  const c = state.byName[name];
  if (c && c.kind === 'Breaker') return 'goes-off-power';
  return c && c.supply === 'gas' ? 'goes-off-gas' : 'goes-off';
}

// What loses a feed when this control is off: each fixture, the feeds it loses, and the feeds it keeps.
// null means the question failed. The page then says "Impact unavailable", never 0.
async function goesOff(control) {
  try {
    const rows = await db.ask(offQuery(control), { control });
    const by = {};
    for (const r of rows) (by[r.name] ||= { name: r.name, kind: r.kind, critical: !!r.critical, lost: [] }).lost.push(FEED[r.feed]);
    return Object.values(by).map((x) => ({ ...x, lost: x.lost.sort(),
      keeps: Object.keys(state.feeds[x.name] || {}).filter((f) => !x.lost.includes(f)).sort() }));
  } catch (e) {
    setStatus(`Impact unavailable: ${e.message || e}`);
    return null;
  }
}

// A fixture goes dark when it keeps no feed of the supply it lost (a tap that loses hot but keeps cold still runs).
const kin = (f) => (f === 'hot' ? 'cold' : f);
function dark(x) { return !x.keeps.some((k) => x.lost.some((l) => kin(l) === kin(k))); }

function offLabel(x) {
  const keep = x.keeps.filter((k) => k === 'cold' || k === 'hot');
  return x.lost.length === 1 && keep.length && (x.lost[0] === 'cold' || x.lost[0] === 'hot') ? ` (${x.lost[0]} only, ${keep[0]} stays)` : '';
}

const supplyWord = (s) => (s === 'water' ? 'water' : s === 'power' ? 'power' : 'gas');

async function pickFixture(name, feed = 'water') {
  const have = state.feeds[name] || {};
  let supply = state.supply;
  let note = '';
  const fits = (s) => FAMILY[s].some((f) => have[f]);
  if (!fits(supply) && Object.keys(have).length) {
    const was = supply;
    supply = ['water', 'power', 'gas'].find(fits);
    note = `${cap(words(name))} has no ${supplyWord(was)}. Showing ${supplyWord(supply)}.`;
    setSupply(supply, false);
  }
  showTab('answer');
  const mine = FAMILY[supply].filter((f) => have[f]);
  // the feeds the record says this fixture should have; a lost one cannot be cut, so no answer is complete
  const fx = state.byName[name] || {};
  const need = [...new Set([...(fx.needs || []).filter((f) => FAMILY[supply].includes(f)), ...mine])]
    .sort((a, b) => ['cold', 'hot', 'power', 'gas'].indexOf(a) - ['cold', 'hot', 'power', 'gas'].indexOf(b));
  if (need.length < 2) feed = 'water';
  const want = supply === 'water' && feed !== 'water' ? [feed] : need;
  const unresolved = want.filter((f) => !have[f]);
  const rows = await safe(() => db.ask(STOP[supply], { fixture: name }));
  if (!rows) return;
  if (!rows.length || !mine.length) {
    state.selected = null;
    const lost = (need.length ? need : FAMILY[supply]).filter((f) => !have[f]);
    renderPanel(`<h2>${words(name)}</h2><p class="unresolved">Cannot confirm a full shutoff. ${lost.length
      ? lost.map((f) => `No ${FEED_WORDS[f]} feed in the record.`).join(' ') : `Nothing in the record stops its ${supplyWord(supply)}.`} See Gaps.</p>${safety(supply)}`);
    light([], [], [], [name]);
    return;
  }
  const by = {};
  for (const r of rows) {
    const o = (by[r.control] ||= { control: r.control, main: !!r.main, routes: {}, links: {}, steps: {} });
    const f = FEED[r.feed];
    o.routes[f] = r.route; o.links[f] = r.links; o.steps[f] = r.steps;
  }
  const all = Object.values(by);
  for (const o of all) {
    o.cuts = Object.keys(o.routes).sort();
    o.full = !unresolved.length && want.every((f) => o.routes[f]);
    o.remains = mine.filter((f) => !o.routes[f]);
    o.near = Math.max(...want.filter((f) => o.steps[f] !== undefined).map((f) => o.steps[f]), 0);
    o.off = await goesOff(o.control);
  }
  // nearest first; a tie goes to the one that turns off fewer things, then by name
  const order = (a, b) => a.near - b.near || (a.off ? a.off.length : 1e9) - (b.off ? b.off.length : 1e9) || a.control.localeCompare(b.control);
  const options = all.filter((o) => o.full).sort(order);
  const partial = all.filter((o) => !o.full).sort((a, b) => Math.min(...Object.values(a.steps)) - Math.min(...Object.values(b.steps)) || a.control.localeCompare(b.control));
  let pair = null;
  if (want.length > 1 && !unresolved.length) {
    const ctl = want.map((f) => have[f]).filter((c) => by[c]);
    if (ctl.length === want.length && new Set(ctl).size === ctl.length) {
      const offs = ctl.map((c) => by[c].off);
      let off = null;
      if (offs.every(Boolean)) {
        const m = {};
        for (const list of offs) for (const x of list) {
          const y = (m[x.name] ||= { ...x, lost: [] });
          y.lost = [...new Set([...y.lost, ...x.lost])].sort();
        }
        off = Object.values(m).map((x) => ({ ...x, keeps: Object.keys(state.feeds[x.name] || {}).filter((f) => !x.lost.includes(f)).sort() }))
          .sort((a, b) => a.name.localeCompare(b.name));
      }
      pair = { control: 'pair', controls: ctl, off, cuts: [...want], remains: [], main: false, full: true,
        paths: want.map((f) => ({ route: by[have[f]].routes[f], links: by[have[f]].links[f] })) };
    }
  }
  // lead with a single valve that cuts every feed; else with the nearest valve of each feed together
  const pick = options[0] ? options[0].control : pair ? 'pair' : partial[0].control;
  state.selected = { name, supply, feed, mine, want, unresolved, options, partial, pair, note, pick };
  renderAnswer();
}

function optionOf(s, name) {
  if (name === 'pair') return s.pair;
  return s.options.find((o) => o.control === name) || s.partial.find((o) => o.control === name);
}

function cutsText(s, o) {
  const cut = o.cuts.filter((f) => s.mine.includes(f));
  if (o.controls) return `<p class="cuts">Together they cut ${andList(cut.map((f) => FEED_WORDS[f]))}.</p>`;
  const stays = o.remains.map((f) => `${cap(FEED_WORDS[f])} still comes from ${words(state.feeds[s.name][f])}.`).join(' ');
  if (!o.remains.length) return `<p class="cuts">Cuts ${andList(cut.map((f) => FEED_WORDS[f]))}.</p>`;
  const short = s.want.some((f) => !o.cuts.includes(f));
  return `<p class="cuts${short ? ' warn' : ''}">Cuts ${andList(cut.map((f) => FEED_WORDS[f]))} only. ${stays}</p>`;
}

function whereText(name) {
  const c = state.byName[name];
  if (!c) return '';
  const at = c.kind === 'Breaker' && panelOf(name) ? `In the ${words(panelOf(name))}, ${words(c.room)}` : cap(words(c.room));
  return `<p class="where">${at}</p>${c.spot ? `<p class="spot">${esc(c.spot)}</p>` : ''}`;
}

function pictureOf(name) {
  const c = state.byName[name];
  return c && c.picture ? `<img class="card" src="${c.picture}" alt="Picture of ${words(name)}">` : '<p class="warn">No picture of this one yet.</p>';
}

function offText(off, lead = '') {
  if (!off) return '<p class="offline unavailable">Impact unavailable. That question did not answer. Tap again.</p>';
  const crit = off.filter((x) => x.critical);
  return `<p class="offline">${lead}<b>${off.length}</b> ${off.length === 1 ? 'thing loses' : 'things lose'} supply${crit.length ? `, <b class="crit">${crit.length} critical</b>` : ''}.</p>`;
}

function chipText(s, o) {
  const cut = o.cuts.filter((f) => s.mine.includes(f));
  const what = s.mine.length < 2 ? '' : cut.length === s.mine.length ? 'cuts all, ' : `${cut.join(' and ')} only, `;
  return `${o.near || Math.min(...Object.values(o.steps))} ${(o.near || 1) === 1 ? 'step' : 'steps'} up, ${what}${o.off ? `${o.off.length} off` : 'impact unavailable'}${o.main ? ', main' : ''}`;
}

function renderAnswer() {
  const s = state.selected;
  if (!s) { renderPanel(START); return; }
  if (db.mode === 'mine') localStorage.setItem('shutoff-practised', '1');
  const o = optionOf(s, s.pick);
  const verb = s.supply === 'power' ? 'Switch off' : 'Close';
  const ctl = o.controls || [o.control];
  const paths = o.paths || s.mine.filter((f) => o.routes[f]).map((f) => ({ route: o.routes[f], links: o.links[f] }));
  light(paths, (o.off || []).filter(dark).map((x) => x.name), ctl);
  const main = s.options.find((x) => x.main);
  const what = s.supply === 'power' ? 'Power fault at' : s.supply === 'gas' ? 'Gas at' : 'Leak at';
  const choose = s.supply === 'water' && s.mine.length > 1 ? `<div class="which" role="group" aria-label="Which water is leaking?">
      <span>Which water?</span>${[['cold', 'Cold'], ['hot', 'Hot'], ['water', 'Not sure']].map(([k, t]) =>
      `<button data-feed="${k}" aria-pressed="${s.feed === k}">${t}</button>`).join('')}</div>` : '';
  const feedsLine = s.mine.length > 1 ? `<p class="feeds">It has ${s.mine.length} feeds: ${s.mine.map((f) => `${FEED_WORDS[f]} from <b>${words(state.feeds[s.name][f])}</b>`).join(', ')}.</p>` : '';
  const pairHint = s.pair && s.pick !== 'pair' ? `<p class="pairhint">Or close both nearest valves:</p>
      <div class="chips"><button class="chip" data-pick="pair"><span>${s.pair.controls.map(words).join(' + ')}</span><small>cuts all, ${s.pair.off ? `${s.pair.off.length} off` : 'impact unavailable'}</small></button></div>` : '';
  const chips = [...s.options, ...s.partial].map((x) => `<button class="chip${x.control === s.pick ? ' on' : ''}${x.full ? '' : ' partial'}" data-pick="${x.control}">
        <span>${words(x.control)}</span><small>${chipText(s, x)}</small></button>`).join('');
  renderPanel(`
    ${s.note ? `<p class="note">${s.note}</p>` : ''}
    <p class="for">${what} <b>${words(s.name)}</b></p>
    ${choose}${feedsLine}
    ${s.unresolved.length ? `<p class="unresolved">Cannot confirm a full shutoff. ${s.unresolved.map((f) => `No ${FEED_WORDS[f]} feed in the record.`).join(' ')}</p>` : ''}
    <h2 class="do">${verb} ${ctl.map((c) => `<span>${words(c)}</span>`).join(' and ')}</h2>
    ${cutsText(s, o)}
    ${ctl.length === 1 ? whereText(ctl[0]) + pictureOf(ctl[0]) : ctl.map((c) => `<h3>${words(c)}</h3>${whereText(c)}${pictureOf(c)}`).join('')}
    ${offText(o.off)}
    ${pairHint}
    <div class="chips" role="group" aria-label="Every control on its feeds, nearest first">${chips}</div>
    ${main && main.control !== s.pick ? `<p class="compare">The main, ${words(main.control)}, would turn off ${main.off ? main.off.length : 'an unknown number of'}.</p>` : ''}
    ${safety(s.supply)}
    ${o.off ? `<details><summary>What loses supply</summary><ul class="offlist">${o.off.map((x) => `<li${x.critical ? ' class="crit"' : ''}>${words(x.name)}${offLabel(x)}</li>`).join('')}</ul></details>` : ''}
    <button id="feeds-btn" class="feedsbtn">What feeds this?</button>`);
  for (const b of document.querySelectorAll('[data-pick]')) b.addEventListener('click', () => { s.pick = b.dataset.pick; renderAnswer(); });
  for (const b of document.querySelectorAll('[data-feed]')) b.addEventListener('click', () => pickFixture(s.name, b.dataset.feed));
  $('#feeds-btn').addEventListener('click', () => renderFeeds(s.name));
}

function safety(supply) {
  if (supply === 'gas') return '<p class="safety">Smell gas? Close it only if you can do so safely, leave the house, and call your gas company or a licensed gas fitter from outside. Do not relight anything.</p>';
  if (supply === 'power') return '<p class="safety">Switch off only. Call a licensed electrician for any wiring work.</p>';
  return '';
}

// "What feeds this?": every valve and breaker the fixture depends on, each with the shortest route Relate found.
async function renderFeeds(name) {
  showTab('answer');
  const rows = await safe(() => db.ask('depends-on', { fixture: name }));
  if (!rows) return;
  if (!rows.length) { renderPanel(`<h2>${words(name)}</h2><p class="warn">Nothing in the record feeds this. See Gaps.</p>`); return; }
  light(rows.map((r) => ({ route: r.route, links: r.links })), [], rows.map((r) => r.control));
  const far = rows.reduce((a, b) => (b.steps > a.steps ? b : a), rows[0]);
  const hops = (r) => r.route.map((n, i) => (i === 0 ? `<span>${words(n)}</span>` :
    `<i class="hop sup-${FEED[r.links[i - 1]] === 'cold' ? 'water' : FEED[r.links[i - 1]]}">${FEED_WORDS[FEED[r.links[i - 1]]]}</i><span>${words(n)}</span>`)).join('');
  renderPanel(`<p class="for">What feeds</p><h2 class="do"><span>${words(name)}</span></h2>
    <p>Every valve and breaker it depends on, nearest first, with the route Relate returned, up to 12 links. The longest is ${far.steps} steps, to ${words(far.control)}.</p>
    ${far.steps >= 12 ? '<p class="unresolved">Incomplete: a route reaches the 12 link limit, so the record may go further.</p>' : ''}
    <ol class="routes">${rows.map((r) => `<li data-control="${r.control}" data-steps="${r.steps}"><b>${words(r.control)}</b>
      <small>${r.kind.toLowerCase()}${r.main ? ', main' : ''}, ${r.steps} ${r.steps === 1 ? 'step' : 'steps'}</small>
      <div class="hops">${hops(r)}</div></li>`).join('')}</ol>
    <div class="row"><button id="back-answer">Back to the answer</button></div>`);
  $('#back-answer').addEventListener('click', () => (state.selected && state.selected.name === name ? renderAnswer() : pickFixture(name)));
}

async function pickControl(name) {
  showTab('answer');
  const off = await goesOff(name);
  const c = state.byName[name];
  state.selected = null;
  light([], (off || []).filter(dark).map((x) => x.name), [name]);
  renderPanel(`
    <p class="for">${c.kind === 'Breaker' ? 'Breaker' : 'Valve'}${c.main ? ', the main' : ''}${c.amps ? `, ${c.amps} amps` : ''}</p>
    <h2 class="do"><span>${words(name)}</span></h2>
    ${whereText(name)}${pictureOf(name)}
    ${offText(off, c.kind === 'Breaker' ? 'Switch it off and ' : 'Close it and ')}
    ${safety(c.supply === 'gas' ? 'gas' : c.kind === 'Breaker' ? 'power' : '')}
    ${off ? `<ul class="offlist">${off.map((x) => `<li${x.critical ? ' class="crit"' : ''}>${words(x.name)}${offLabel(x)}</li>`).join('')}</ul>` : ''}`);
}

function openPanel(panel) {
  showTab('answer');
  const room = Object.keys(ROOMS).find((r) => PANELS[panel].x >= ROOMS[r].x && PANELS[panel].x < ROOMS[r].x + ROOMS[r].w &&
    PANELS[panel].y >= ROOMS[r].y && PANELS[panel].y < ROOMS[r].y + ROOMS[r].h);
  const list = state.controls.filter((c) => c.kind === 'Breaker' && c.room === room).sort((a, b) => (b.main === true) - (a.main === true) || (a.slot || 0) - (b.slot || 0));
  renderPanel(`<p class="for">Panel door open</p><h2 class="do"><span>${words(panel)}</span></h2>
    <div class="breakers">${list.map((b) => `<button class="brk${b.main ? ' main' : ''}" data-brk="${b.name}"><span>${b.slot ? `${b.slot}. ` : ''}${words(b.name)}</span><small>${b.amps} A</small></button>`).join('')}</div>`);
  for (const b of document.querySelectorAll('[data-brk]')) b.addEventListener('click', () => pickControl(b.dataset.brk));
}

async function safe(fn) {
  try { return await fn(); } catch (e) {
    setStatus(String(e.message || e));
    return null;
  }
}

function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); }
function andList(a) { return a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`; }

// ---- tabs -----------------------------------------------------------------------------------------------------

const START = `<h2>Tap what is leaking.</h2><p>Pick a supply at the top. Tap a tap, a toilet or an appliance in the drawing.
  You see the valve or breaker that stops it, where it is, its picture, and what else goes off.</p>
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
    else if ((await db.ask('goes-off-power', { control: r.breaker })).length) off.push(r.breaker);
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
    <p class="safety">Gas: leave it as it is.</p>`);
  light([], [], []);
}

async function renderGaps() {
  const g = await safe(async () => {
    const path = [];
    for (const q of GAP_QUERIES) path.push(...(await db.ask(q)).map((r) => r.name));
    return {
      path: [...new Set(path)].sort(),
      unused: (await db.ask('gap-unused')).map((r) => r.name),
      pic: (await db.ask('gap-no-picture')).map((r) => r.name),
      mixed: (await db.ask('gap-mixed-critical')).map((r) => r.name),
      missing: await db.ask('gap-no-feed'),
    };
  });
  if (!g) return;
  const lost = {};
  for (const r of g.missing) (lost[r.name] ||= []).push(r.supply ? FEED_WORDS[FEED[r.supply]] : null);
  const total = g.path.length + g.unused.length + g.pic.length + g.mixed.length + Object.keys(lost).length;
  const sec = (title, why, list) => list.length ? `<h3>${title}</h3><p class="why">${why}</p><div class="findrow">${list
    .map((n) => `<button class="find gap" data-gap="${n}">${words(n)}</button>`).join('')}</div>` : '';
  renderPanel(`<h2>${total ? `${total} gaps in the record` : 'No gaps in the record'}</h2>
    ${sec('No way back to a main', 'A feed with no line back to a main of its own supply.', g.path)}
    ${sec('Feeds nothing', 'A valve or breaker with nothing under it. Spare, or a missing line?', g.unused)}
    ${sec('No picture', 'Take a photo so the next person knows what to look for.', g.pic)}
    ${sec('Critical beside ordinary', 'A critical thing shares a breaker. A trip on one plug stops it too.', g.mixed)}
    ${Object.keys(lost).length ? `<h3>Missing a feed</h3><p class="why">A fixture with no feed at all, or without a feed the record says it should have.</p>
      <ul class="missing">${Object.entries(lost).map(([n, l]) => `<li><button class="find gap" data-gap="${n}">${words(n)}</button>
      ${l[0] ? l.map((x) => `No ${x} feed in the record.`).join(' ') : 'No feed in the record.'}</li>`).join('')}</ul>` : ''}`);
  light([], [], [], [...g.path, ...g.unused, ...g.pic, ...g.mixed, ...Object.keys(lost)].map((n) => panelOf(n) || n));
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

// A photo is made small (640 px, JPEG) before it goes into the record, so an export stays light.
async function shrink(file) {
  const img = await createImageBitmap(file);
  const k = Math.min(1, 640 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.72);
}

const slug = (s) => String(s).trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const opt = (list, sel = '') => list.map((n) => `<option value="${n}"${n === sel ? ' selected' : ''}>${words(n)}</option>`).join('');

async function drawMine(token) {
  const mine = db.mode === 'mine';
  if (!mine) {
    renderPanel(`<h2>Your own house</h2><p>Add your rooms, valves, breakers and fixtures, with a photo and the exact
      spot of each valve. They stay in this browser, on this device, after a reload. Nothing is sent anywhere.</p>
      <button id="go-mine" class="big">Open my house</button>`);
    $('#go-mine').addEventListener('click', async () => { state.selected = null; await load('mine'); showTab('mine'); renderMine(); });
    return;
  }
  const rooms = (await db.ask('export-nodes')).filter((r) => r.labels.includes('Room')).map((r) => r.props.name);
  if (token !== mineRenders) return;
  const ctls = state.controls;
  const ec = state.editCtl ? state.byName[state.editCtl] : null;
  const ef = state.editFx ? state.byName[state.editFx] : null;
  const ff = ef ? state.feeds[ef.name] || {} : {};
  const of = (pred) => ctls.filter(pred).map((c) => c.name);
  const unsure = (key) => ef && !ff[key] && (ef.needs || []).includes(key);
  const feedSel = (label, key, list) => `<label>${label} <select name="${key}"><option value="">none</option><option value="?"${unsure(key) ? ' selected' : ''}>not sure yet</option>${opt(list, ff[key] || '')}</select></label>`;
  // first setup: a room, the main valve with its spot and photo, one fixture, then one practice lookup
  const mainV = ctls.find((c) => c.kind === 'Valve' && c.main && c.supply === 'water');
  const steps = [
    ['room', 'Add a room.', rooms.length > 0],
    ['main', 'Add the water main, with its exact spot and a photo.', !!(mainV && mainV.spot && mainV.picture)],
    ['fixture', 'Add one fixture and pick where its water comes from.', state.fixtures.some((f) => state.feeds[f.name])],
    ['practice', 'Practise: tap the fixture and find its valve.', localStorage.getItem('shutoff-practised') === '1'],
  ];
  const fed = state.fixtures.find((f) => state.feeds[f.name]);
  const setup = steps.every((x) => x[2])
    ? '<p id="setup-done" class="why">First setup done. Your house answers the same questions as the demo.</p>'
    : `<section class="setup"><h3>First setup</h3><ol id="setup">${steps.map(([k, t, ok]) =>
      `<li data-step="${k}"${ok ? ' class="done"' : ''}>${t}${k === 'practice' && fed && !ok
        ? ` <button type="button" id="practice" class="ghost">Practise with ${words(fed.name)}</button>` : ''}</li>`).join('')}</ol></section>`;
  const upFor = ec ? (ec.kind === 'Breaker' ? of((c) => c.kind === 'Breaker' && c.name !== ec.name)
    : ec.supply === 'hot' ? [...of((c) => c.supply === 'hot' && c.name !== ec.name), ...state.fixtures.filter((f) => f.heater).map((f) => f.name)]
      : of((c) => c.kind === 'Valve' && c.supply === ec.supply && c.name !== ec.name)) : [...ctls.map((c) => c.name), ...state.fixtures.map((f) => f.name)];
  renderPanel(`<h2>My house</h2>
    ${setup}
    <form id="f-room" class="form"><h3>Add a room</h3>
      <label>Name <input name="name" required maxlength="40" placeholder="kitchen"></label>
      <label>Floor <select name="floor"><option>basement</option><option selected>ground</option><option>upper</option><option>outside</option></select></label>
      <button>Add room</button></form>
    <form id="f-control" class="form"><h3>${ec ? `Change ${words(ec.name)}` : 'Add a valve or breaker'}</h3>
      <label>Name <input name="name" required maxlength="40" placeholder="water main" ${ec ? `value="${ec.name}" readonly` : ''}></label>
      ${ec ? '' : `<label>Kind <select name="kind"><option value="Valve">valve</option><option value="Breaker">breaker</option></select></label>
      <label>Supply <select name="supply"><option value="water">water (cold)</option><option value="hot">hot water</option><option>gas</option><option>power</option></select></label>`}
      <label class="tick"><input type="checkbox" name="main" ${ec && ec.main ? 'checked' : ''}> It is the main</label>
      <label>Room <select name="room" required>${opt(rooms, ec ? ec.room : '')}</select></label>
      <label>Fed by <select name="from"><option value="">nothing (a main)</option>${upFor.map((n) => {
        const t = state.byName[n] || {};
        const now = ec && state.feeds[ec.name] ? Object.values(state.feeds[ec.name])[0] : '';
        return `<option value="${n}" data-k="${t.kind2 || ''}" data-s="${t.supply || ''}" data-h="${t.heater ? 1 : ''}"${n === now ? ' selected' : ''}>${words(n)}</option>`;
      }).join('')}</select></label>
      <label>Exact spot <input name="spot" maxlength="120" placeholder="under the sink, left side" value="${ec && ec.spot ? esc(ec.spot) : ''}"></label>
      <label>Photo <input name="photo" type="file" accept="image/*" capture="environment"></label>
      <button ${rooms.length ? '' : 'disabled'}>${ec ? 'Save changes' : 'Add control'}</button>
      ${ec ? '<button type="button" id="cancel-ctl" class="ghost">Cancel</button>' : ''}</form>
    <form id="f-fixture" class="form"><h3>${ef ? `Change ${words(ef.name)}` : 'Add a fixture'}</h3>
      <label>Name <input name="name" required maxlength="40" placeholder="kitchen tap" ${ef ? `value="${ef.name}" readonly` : ''}></label>
      <label>Kind <select name="kind">${Object.keys(ICONS).map((k) => `<option${ef && ef.kind === k ? ' selected' : ''}>${k}</option>`).join('')}</select></label>
      <label class="tick"><input type="checkbox" name="critical" ${ef && ef.critical ? 'checked' : ''}> Must not lose power</label>
      <label class="tick"><input type="checkbox" name="heater" ${ef && ef.heater ? 'checked' : ''}> It heats water (a water heater)</label>
      <label>Room <select name="room" required>${opt(rooms, ef ? ef.room : '')}</select></label>
      ${feedSel('Cold water from', 'cold', of((c) => c.kind === 'Valve' && c.supply === 'water'))}
      ${feedSel('Hot water from', 'hot', of((c) => c.kind === 'Valve' && c.supply === 'hot'))}
      ${feedSel('Power from', 'power', of((c) => c.kind === 'Breaker'))}
      ${feedSel('Gas from', 'gas', of((c) => c.kind === 'Valve' && c.supply === 'gas'))}
      <button ${ctls.length && rooms.length ? '' : 'disabled'}>${ef ? 'Save changes' : 'Add fixture'}</button>
      ${ef ? '<button type="button" id="cancel-fx" class="ghost">Cancel</button>' : ''}</form>
    ${ctls.length || state.fixtures.length ? `<h3>In your house</h3><ul class="things">
      ${ctls.map((c) => `<li><span>${words(c.name)} <small>${c.kind === 'Breaker' ? 'breaker' : `${c.supply === 'water' ? 'cold' : c.supply} valve`}${c.picture ? ', photo' : ''}</small></span>
        <button data-edit-ctl="${c.name}">Change</button><button class="ghost" data-del-ctl="${c.name}">Remove</button></li>`).join('')}
      ${state.fixtures.map((f) => `<li><span>${words(f.name)} <small>${Object.keys(state.feeds[f.name] || {}).join(', ') || 'no feed'}</small></span>
        <button data-edit-fx="${f.name}">Change</button><button class="ghost" data-del-fx="${f.name}">Remove</button></li>`).join('')}</ul>` : ''}
    <div class="row"><button id="export" class="big">Save as house.cypher</button><button id="go-demo">Back to the demo house</button></div>
    <form id="f-import" class="form"><h3>Open a saved house</h3>
      <label>A house.cypher from this page <input name="file" type="file" accept=".cypher,text/plain" required></label>
      <button>Replace my house with this file</button></form>
    <p class="why">The saved file carries the photos. On a computer, <code>python -m shutoff import house.cypher --to store/mine</code> turns it into notes, a .rl file and the photo files.</p>`);
  // a new control can only be fed by one of its own supply: a breaker by a breaker, a hot valve by a hot valve or
  // the heater, a cold or gas valve by a valve of that supply (the query refuses the rest too)
  const fit = () => {
    const f = $('#f-control');
    if (ec) return;
    const k = f.kind.value, sup = k === 'Breaker' ? 'power' : f.supply.value;
    f.supply.disabled = k === 'Breaker';
    for (const o of f.from.options) {
      if (!o.value) continue;
      const ok = k === 'Breaker' ? o.dataset.k === 'Breaker'
        : sup === 'hot' ? (o.dataset.k === 'Valve' && o.dataset.s === 'hot') || (o.dataset.k === 'Fixture' && o.dataset.h === '1')
          : o.dataset.k === 'Valve' && o.dataset.s === sup;
      o.hidden = !ok; o.disabled = !ok;
      if (!ok && o.selected) f.from.value = '';
    }
  };
  if (!ec) { $('#f-control').kind.addEventListener('change', fit); $('#f-control').supply.addEventListener('change', fit); fit(); }
  const done = async (what) => {
    setStatus(`Saved ${words(what)}.`);
    state.editCtl = null; state.editFx = null;
    await refresh(); showTab('mine'); renderMine();
  };
  $('#f-room').addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    if (await safe(() => db.ask('add-room', { name: slug(d.name), floor: d.floor }))) done(slug(d.name));
  });
  $('#f-control').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const d = Object.fromEntries(fd);
    const name = slug(d.name);
    const spot = d.spot && d.spot.trim() ? d.spot.trim() : null;
    const deep = await chainTooLong(name, [d.from]);
    if (deep === null) return;
    if (deep) { setStatus(`Not saved: ${deep}.`); return; }
    const r = ec
      ? await safe(() => db.ask('edit-control', { name, main: !!d.main, room: d.room, from: d.from || '', spot }))
      : await safe(() => db.ask('add-control', { name, kind: d.kind, supply: d.kind === 'Breaker' ? 'power' : d.supply,
        main: !!d.main, room: d.room, from: d.from || '', spot }));
    if (!r) return;
    if (!r[0] || r[0].why !== 'ok') { setStatus(refused(r[0] && r[0].why)); return; }
    const photo = fd.get('photo');
    if (photo && photo.size) {
      const file = await safe(() => shrink(photo));
      if (!file || !(await safe(() => db.ask('set-picture', { name, file }, 5000)))) return;
    }
    done(name);
  });
  $('#f-fixture').addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    const name = slug(d.name);
    const deep = await chainTooLong(name, [d.cold, d.hot, d.power, d.gas]);
    if (deep === null) return;
    if (deep) { setStatus(`Not saved: ${deep}.`); return; }
    const r = await safe(() => db.ask('save-fixture', { name, kind: d.kind, critical: !!d.critical, heater: !!d.heater,
      room: d.room, cold: d.cold || '', hot: d.hot || '', power: d.power || '', gas: d.gas || '' }));
    if (!r) return;
    if (!r[0] || r[0].why !== 'ok') { setStatus(refused(r[0] && r[0].why)); return; }
    done(name);
  });
  $('#f-import').addEventListener('submit', async (e) => {
    e.preventDefault();
    const file = new FormData(e.target).get('file');
    const text = await file.text();
    const r = await restoreText(text);
    if (!r.ok) { setStatus(`That file did not open. Your house is unchanged. (${r.error})`); return; }
    setStatus(`Opened ${file.name}.`);
    await refresh(); showTab('mine'); renderMine();
  });
  $('#practice')?.addEventListener('click', () => pickFixture(fed.name));
  $('#cancel-ctl')?.addEventListener('click', () => { state.editCtl = null; renderMine(); });
  $('#cancel-fx')?.addEventListener('click', () => { state.editFx = null; renderMine(); });
  for (const b of document.querySelectorAll('[data-edit-ctl]')) b.addEventListener('click', () => { state.editCtl = b.dataset.editCtl; state.editFx = null; renderMine(); });
  for (const b of document.querySelectorAll('[data-edit-fx]')) b.addEventListener('click', () => { state.editFx = b.dataset.editFx; state.editCtl = null; renderMine(); });
  // a remove takes two taps: the first one asks
  const twoTap = (b, query, name) => b.addEventListener('click', async () => {
    if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = 'Tap again to remove'; return; }
    if (await safe(() => db.ask(query, { name }))) { setStatus(`Removed ${words(name)}.`); await refresh(); showTab('mine'); renderMine(); }
  });
  for (const b of document.querySelectorAll('[data-del-ctl]')) twoTap(b, 'remove-control', b.dataset.delCtl);
  for (const b of document.querySelectorAll('[data-del-fx]')) twoTap(b, 'remove-fixture', b.dataset.delFx);
  $('#export').addEventListener('click', exportHouse);
  $('#go-demo').addEventListener('click', async () => { await load('demo'); showTab('answer'); renderTab(); });
}

function lit(v) {
  if (Array.isArray(v)) return `[${v.map(lit).join(', ')}]`;
  if (typeof v === 'boolean') return String(v);
  if (typeof v === 'number') return String(v);
  if (v === null || v === undefined) return 'null';
  return `'${String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

async function seedText() {
  const nodes = await db.ask('export-nodes');
  const links = await db.ask('export-links');
  const out = ['// A house exported from the Shutoff page. Photos are kept inside it.'];
  for (const n of nodes) {
    const keys = Object.keys(n.props).filter((k) => !['type', 'labels', 'body'].includes(k)).sort((a, b) => (a !== 'name') - (b !== 'name') || a.localeCompare(b));
    out.push(`CREATE (:${n.labels.sort()[0]} {${keys.map((k) => `${k}: ${lit(n.props[k])}`).join(', ')}});`);
  }
  for (const l of links) out.push(`MATCH (a:${l.a_label} {name: ${lit(l.a)}}), (b:${l.b_label} {name: ${lit(l.b)}}) CREATE (a)-[:${l.type}]->(b);`);
  return out.join('\n') + '\n';
}

// Lookups stop at 12 links, so a save that would make a chain of 12 or more is refused. Returns the reason, '' when
// the save is fine, or null when the check itself failed (the page already said why).
async function chainTooLong(name, ups) {
  const names = ups.filter((u) => u && u !== '?');
  if (!names.length) return '';
  const up = await safe(() => db.ask('chain-up', { names }));
  const down = up && await safe(() => db.ask('chain-down', { name }));
  if (!up || !down) return null;
  const total = up[0].up + 1 + down[0].down;
  return total >= 12 ? `that would make a chain of ${total} links; lookups stop at 12` : '';
}

// Open a saved house: write it into the other store and check it there. Only a full success switches the live store.
async function restoreText(text, ms = 10000) {
  const target = SLOTS.find((x) => x !== liveSlot());
  const r = await db.send({ op: 'restore', text, target }, ms);
  if (!r.ok) return r;
  try { localStorage.setItem('shutoff-slot', target); } catch (e) { return { ok: false, error: e.message }; }
  await db.start('mine');
  return { ok: true };
}

// Why a save was refused, in words. The query checks the feed in the same statement and changes nothing.
function refused(why) {
  return {
    loop: 'Not saved: that feed would make a loop.',
    supply: 'Not saved: that feed is the wrong supply. Hot water comes from a hot valve or a water heater; cold water and gas from a valve of the same supply; power from a breaker.',
    missing: 'Not saved: that feed is not in the record.',
    taken: 'Not saved: that name is taken.',
    heater: 'Not saved: hot valves are fed by this water heater. Move them first.',
  }[why] || 'Not saved.';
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
  const mains = state.controls.filter((c) => c.kind === 'Valve' && c.main && c.supply === 'water');
  const main = mains[0];
  // what each water main cuts: fixture -> the water feeds it loses
  const cut = {}, offs = {};
  for (const m of mains) {
    const off = await goesOff(m.name);
    offs[m.name] = off;
    cut[m.name] = off && Object.fromEntries(off.map((x) => [x.name, x.lost]));
  }
  // every water feed a fixture should have (its needs, and its links) that closing THIS main does not cut
  const loose = [];
  if (main && cut[main.name]) {
    for (const f of state.fixtures) {
      const want = [...new Set([...(f.needs || []), ...Object.keys(state.feeds[f.name] || {})])].filter((x) => x === 'cold' || x === 'hot').sort();
      for (const w of want) {
        if ((cut[main.name][f.name] || []).includes(w)) continue;
        const other = mains.find((m) => m !== main && cut[m.name] && (cut[m.name][f.name] || []).includes(w));
        const why = !(state.feeds[f.name] || {})[w] ? `no ${FEED_WORDS[w]} feed in the record`
          : other ? `${FEED_WORDS[w]} comes from ${words(other.name)}` : `${FEED_WORDS[w]} does not reach any main in the record`;
        loose.push(`<li data-loose="${f.name}">${words(f.name)}: ${why}</li>`);
      }
    }
  }
  if (main) light([], [], [main.name]);
  renderPanel(`<p class="house-of">${db.mode === 'mine' ? 'Your house' : 'Demo house (invented)'}</p>
    <h2 class="urgent">Tap the thing that leaks.</h2>
    <p>You get the valve that stops it, and how much of the house goes off with it.</p>
    ${main ? `<h3>Cannot tell where? Close the main.</h3>
    <p class="do small"><span>${words(main.name)}</span>, ${words(main.room)}</p>
    ${main.spot ? `<p class="spot">${esc(main.spot)}</p>` : ''}
    ${main.picture ? `<img class="card" src="${main.picture}" alt="Picture of ${words(main.name)}">` : ''}
    ${offText(offs[main.name], 'Closing it: ')}
    ${cut[main.name] === null ? '<p class="warn">Could not check what the main does not feed.</p>' : loose.length
      ? `<p class="warn">Closing ${words(main.name)} may not stop these:</p><ul class="loose">${loose.join('')}</ul>` : ''}`
    : '<p class="warn">No water main in the record yet.</p>'}`);
});

// For tests and for anyone at the console: run one statement through the same watchdog.
window.shutoff = { raw: (q, p) => db.raw(q, p), ask: (n, p) => db.ask(n, p), restarts: () => db.restarts, seedText, restore: restoreText };

(async () => {
  try {
    [SEED, QUERIES] = await Promise.all([fetch('seed.cypher').then((r) => r.text()), fetch('queries.json').then((r) => r.json())]);
    await load(lastHouse());
    document.body.dataset.ready = '1';
  } catch (e) {
    setStatus(`The house did not load: ${e.message || e}`);
  }
  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('sw.js');
    // ready = the service worker is active, which it only becomes after every file of the build is in the cache
    navigator.serviceWorker.ready.then(() => { const n = $('#netstate'); n.textContent = 'Available offline'; n.hidden = false; });
  }
})();
