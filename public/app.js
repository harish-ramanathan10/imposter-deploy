import { BUILTIN_SETS } from './words.js';
import { setLenses } from './glass.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

const MIN_PLAYERS = 3;
const MAX_PLAYERS = 20;
const HOLD_MS = 650;
const FLIP_MS = 460;     // longest card flip of any style
const STYLES = ['playful', 'balanced', 'minimal', 'modern'];

// ------------------------------------------------------------
// Saved state. Everything the app needs to pick up where it left off,
// including a round in progress, is one object in localStorage.
// ------------------------------------------------------------
const STORE_KEY = 'imposter-save';

const freshState = () => ({
  players: [],          // { name, look }
  picked: [],           // keys of the chosen sets
  customSets: {},       // key -> { name, words }
  imposters: 1,
  used: {},             // set key -> words already played
  waits: { imposter: [], starter: [], set: [] },   // see pickFairly()
  style: 'balanced',
  theme: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
  installDismissed: false,
  round: null,          // see startRound()
});

const isObject = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const strings = (x) => (Array.isArray(x) ? x.filter((s) => typeof s === 'string' && s) : []);

function validRound(r) {
  if (!isObject(r) || !['deal', 'talk', 'result'].includes(r.phase)) return null;
  if (typeof r.word !== 'string' || typeof r.setName !== 'string') return null;
  if (!Array.isArray(r.cards) || r.cards.length < MIN_PLAYERS) return null;
  if (!r.cards.every((c) => isObject(c) && typeof c.name === 'string' && Number.isInteger(c.look))) return null;
  if (!Number.isInteger(r.turn) || !r.cards[r.turn] || !r.cards[r.starter]) return null;
  return { ...r, setsInPlay: strings(r.setsInPlay) };
}

// Checked field by field: one bad value should not cost people the rest of their save.
function loadState() {
  const state = freshState();
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(STORE_KEY));
    // Theme key used by the first version of the app
    if (localStorage.getItem('imposter-theme') === 'light') state.theme = 'light';
  } catch { /* unreadable or blocked: start fresh */ }
  if (!isObject(saved)) return state;

  if (Array.isArray(saved.players)) {
    state.players = saved.players
      .filter((p) => isObject(p) && typeof p.name === 'string' && p.name && Number.isInteger(p.look))
      .slice(0, MAX_PLAYERS);
  }
  for (const [key, set] of Object.entries(isObject(saved.customSets) ? saved.customSets : {})) {
    const words = strings(set?.words);
    if (typeof set?.name === 'string' && words.length) state.customSets[key] = { name: set.name, words };
  }
  state.picked = strings(saved.picked).filter((k) => BUILTIN_SETS[k] || state.customSets[k]);
  if (Number.isInteger(saved.imposters) && saved.imposters > 0) state.imposters = saved.imposters;
  for (const [key, words] of Object.entries(isObject(saved.used) ? saved.used : {})) state.used[key] = strings(words);
  if (saved.theme === 'light' || saved.theme === 'dark') state.theme = saved.theme;
  for (const kind of Object.keys(state.waits)) {
    const list = saved.waits?.[kind];
    if (Array.isArray(list)) {
      state.waits[kind] = list.filter((w) => Array.isArray(w) && typeof w[0] === 'string' && Number.isFinite(w[1]) && w[1] > 0);
    }
  }
  if (STYLES.includes(saved.style)) state.style = saved.style;
  state.installDismissed = saved.installDismissed === true;
  state.round = validRound(saved.round);
  return state;
}

let state = loadState();
let saveFailed = false;

function save() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
    saveFailed = false;
  } catch {
    if (!saveFailed) toast('This browser is blocking storage, so nothing will be saved.');
    saveFailed = true;
  }
}

const getSet = (key) => BUILTIN_SETS[key] || state.customSets[key];
const maxImposters = () => Math.max(1, state.players.length - 2);

// ------------------------------------------------------------
// Faces: every player is a shape with eyes, and imposters wear a mask.
// Each style's CSS decides how much of this to show.
// ------------------------------------------------------------
const TINTS = ['#ffa8c5', '#ffd84d', '#8ccbff', '#b9e769', '#c9b6ff', '#ffab66', '#7fe0c3'];
const SHAPES = [
  '<circle cx="50" cy="50" r="44"/>',
  '<rect x="8" y="8" width="84" height="84" rx="24"/>',
  '<path d="M50 14 86 82H14Z" stroke-width="16"/>',
  '<path d="M50.0 4.8L52.9 5.6L55.6 7.8L57.8 10.6L59.8 13.3L61.9 15.1L64.2 15.7L67.1 15.3L70.5 14.5L74.1 14.0L77.3 14.4L79.7 16.1L81.1 18.9L81.4 22.4L81.3 26.0L81.2 29.2L81.9 31.6L83.6 33.4L86.4 34.9L89.6 36.6L92.5 38.6L94.3 41.2L94.5 44.1L93.2 47.2L91.0 50.0L88.6 52.5L86.8 54.8L86.2 57.2L86.7 59.8L88.0 62.9L89.4 66.3L89.9 69.7L89.1 72.6L87.0 74.7L83.8 75.9L80.2 76.5L76.9 76.9L74.3 77.7L72.6 79.4L71.5 82.2L70.5 85.5L69.2 88.9L67.2 91.5L64.5 92.7L61.4 92.5L58.2 91.0L55.1 89.1L52.5 87.4L50.0 86.8L47.5 87.4L44.9 89.1L41.8 91.0L38.6 92.5L35.5 92.7L32.8 91.5L30.8 88.9L29.5 85.5L28.5 82.2L27.4 79.4L25.7 77.7L23.1 76.9L19.8 76.5L16.2 75.9L13.0 74.7L10.9 72.6L10.1 69.7L10.6 66.3L12.0 62.9L13.3 59.8L13.8 57.2L13.2 54.8L11.4 52.5L9.0 50.0L6.8 47.2L5.5 44.1L5.7 41.2L7.5 38.6L10.4 36.6L13.6 34.9L16.4 33.4L18.1 31.6L18.8 29.2L18.7 26.0L18.6 22.4L18.9 18.9L20.3 16.1L22.7 14.4L25.9 14.0L29.5 14.5L32.9 15.3L35.8 15.7L38.1 15.1L40.2 13.3L42.2 10.6L44.4 7.8L47.1 5.6Z"/>',
  '<path d="M8 92V48a42 42 0 0 1 84 0v44Z"/>',
  '<path d="M50 14 86 50 50 86 14 50Z" stroke-width="16"/>',
];
const tint = (look) => TINTS[look % TINTS.length];

function face(look, masked = false) {
  const shape = look % SHAPES.length;
  const y = shape === 2 ? 60 : 47;
  const glance = masked ? 4.5 : 0;
  const eye = (x) => `<ellipse cx="${x}" cy="${y}" rx="8" ry="9.5" fill="#fff"/><circle cx="${x + glance}" cy="${y + 1}" r="4.4" fill="#0a2e25"/>`;
  const mask = masked
    ? `<path d="M20 ${y - 13}Q35 ${y - 19} 50 ${y - 11}Q65 ${y - 19} 80 ${y - 13}Q84 ${y + 13} 66 ${y + 14}Q55 ${y + 14} 50 ${y + 5}Q45 ${y + 14} 34 ${y + 14}Q16 ${y + 13} 20 ${y - 13}Z" fill="#0a2e25"/>`
    : '';
  const mouth = masked ? `M43 ${y + 23}Q54 ${y + 26} 60 ${y + 19}` : `M42 ${y + 19}Q50 ${y + 26} 58 ${y + 19}`;
  return `<svg class="face-svg" viewBox="0 0 100 100" aria-hidden="true" style="--tint:${tint(look)};--look:${look}"><g class="shape" stroke-width="0" stroke-linejoin="round">${SHAPES[shape]}</g><g class="features">${mask}<g class="eyes">${eye(37)}${eye(63)}</g><path d="${mouth}" fill="none" stroke="#0a2e25" stroke-width="4" stroke-linecap="round"/></g></svg>`;
}

const ICONS = {
  geography: '<path d="M2 26 12 9l7 11 4-6 9 12Z"/><circle cx="25" cy="7" r="3"/>',
  media: '<rect x="3" y="9" width="28" height="19" rx="4"/><path d="m11 3 6 6 6-6M14 14.5v8l7-4Z"/>',
  sports: '<circle cx="17" cy="17" r="13"/><path d="M17 4v26M4 17h26M8 7.5c5 5 5 14 0 19M26 7.5c-5 5-5 14 0 19"/>',
  games: '<rect x="5" y="5" width="24" height="24" rx="6"/><path d="M12 12h.01M22 12h.01M17 17h.01M12 22h.01M22 22h.01" stroke-width="4"/>',
  custom: '<path d="M6 28l2-7L23 6l5 5-15 15ZM19 10l5 5"/>',
  x: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3 3 13"/></svg>',
  tick: '<svg viewBox="0 0 16 16"><path d="M3 8.500 6.500 12 13 4.500"/></svg>',
};

// ------------------------------------------------------------
// Toast, dialogs, theme
// ------------------------------------------------------------
let toastTimer;
function toast(message, action) {
  $('toastText').textContent = message;
  const btn = $('toastAction');
  btn.hidden = !action;
  btn.textContent = action?.label ?? '';
  btn.onclick = () => { hideToast(); action?.run(); };
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, action ? 5000 : 3000);
}
function hideToast() {
  clearTimeout(toastTimer);
  $('toast').classList.remove('show');
}

function confirmThen({ title, text, yes, run }) {
  $('confirmTitle').textContent = title;
  $('confirmText').textContent = text;
  $('confirmYes').textContent = yes;
  $('confirmYes').onclick = () => { $('confirm').close(); run(); };
  $('confirm').showModal();
}
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog || e.target.closest('[data-close]')) dialog.close();
  });
}

function applyTheme() {
  const root = document.documentElement;
  root.dataset.style = state.style;
  root.dataset.theme = state.theme;
  root.dataset.phase = state.round?.phase ?? 'setup';
  setLenses(state.style === 'modern');
  root.classList.toggle('caught', state.round?.phase === 'result');
  for (const b of document.querySelectorAll('[data-style-choice]')) {
    b.setAttribute('aria-pressed', b.dataset.styleChoice === state.style);
  }
  for (const b of document.querySelectorAll('[data-theme-choice]')) {
    b.setAttribute('aria-pressed', b.dataset.themeChoice === state.theme);
  }
  // Colours the phone's status bar to match
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue('--bg').trim();
}

// Replays a one-off CSS animation
function animate(el, name) {
  el.classList.remove(name);
  void el.offsetWidth;
  el.classList.add(name);
}

// ------------------------------------------------------------
// Screens. Which one shows follows from the saved round, so a
// reload always lands in the right place.
// ------------------------------------------------------------
let talkTimer;

function render() {
  const phase = state.round?.phase ?? 'setup';
  for (const el of document.querySelectorAll('.screen')) el.hidden = el.id !== `screen-${phase}`;
  clearInterval(talkTimer);
  hideToast();
  applyTheme();
  ({ setup: renderSetup, deal: renderDeal, talk: renderTalk, result: renderResult })[phase]();
}

// ---- Setup ----
function renderSetup() {
  renderPlayers();
  renderSets();
  renderInstall();
}

function renderPlayers() {
  const n = state.players.length;
  $('playerCount').textContent = n ? String(n) : '';
  $('playersEmpty').hidden = n > 0;
  $('playerList').innerHTML = state.players.map((p, i) => `
    <li class="player">${face(p.look)}<span>${esc(p.name)}</span>
      <button class="x" data-remove-player="${i}" aria-label="Remove ${esc(p.name)}">${ICONS.x}</button></li>`).join('');
  renderImposters();
}

function renderImposters() {
  // Shown clamped, but the preference is kept in case players come back
  const count = Math.min(state.imposters, maxImposters());
  if ($('impCount').textContent !== String(count)) {
    $('impCount').textContent = count;
    animate($('impCount'), 'bump');
  }
  $('impOf').textContent = state.players.length ? `of ${plural(state.players.length, 'player')}` : 'per round';
  $('impDown').disabled = count <= 1;
  $('impUp').disabled = count >= maxImposters();
  renderDealButton();
}

function renderDealButton() {
  const missing = MIN_PLAYERS - state.players.length;
  const btn = $('dealBtn');
  btn.disabled = missing > 0 || !state.picked.length;
  btn.textContent = missing > 0 ? `Add ${missing === MIN_PLAYERS ? missing : `${missing} more`} ${missing === 1 ? 'player' : 'players'}`
    : !state.picked.length ? 'Pick a word set' : 'Deal the cards';
}

function renderSets() {
  const entries = [...Object.entries(BUILTIN_SETS), ...Object.entries(state.customSets)];
  $('setList').innerHTML = entries.map(([key, set]) => {
    const custom = !BUILTIN_SETS[key];
    return `<div class="set${custom ? ' custom' : ''}">
      <button class="set-pick" data-set="${esc(key)}" aria-pressed="${state.picked.includes(key)}">
        <span class="tick" aria-hidden="true">${ICONS.tick}</span>
        <svg class="set-icon" viewBox="0 0 34 34" aria-hidden="true">${ICONS[custom ? 'custom' : key]}</svg>
        <span class="set-name">${esc(set.name)}</span><span class="set-size">${set.words.length} words</span>
      </button>
      ${custom ? `<button class="x" data-remove-set="${esc(key)}" aria-label="Delete ${esc(set.name)}">${ICONS.x}</button>` : ''}
    </div>`;
  }).join('');
  renderSetCount();
}

function renderSetCount() {
  $('setCount').textContent = state.picked.length ? `${state.picked.length} picked` : '';
  renderDealButton();
}

$('playerForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = $('playerInput');
  const name = input.value.trim().replace(/\s+/g, ' ');
  input.focus();
  if (!name) return;
  if (state.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
    toast(`${name} is already playing.`);
    return;
  }
  if (state.players.length >= MAX_PLAYERS) {
    toast(`${MAX_PLAYERS} players is the most you can have.`);
    return;
  }
  const taken = new Set(state.players.map((p) => p.look));
  let look = 0;
  while (taken.has(look)) look++;
  state.players.push({ name, look });
  input.value = '';
  save();
  renderPlayers();
  $('playerList').lastElementChild.classList.add('new');
  askToKeepStorage();
});

$('playerList').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-remove-player]');
  if (!btn) return;
  const index = Number(btn.dataset.removePlayer);
  const [player] = state.players.splice(index, 1);
  save();
  renderPlayers();
  toast(`${player.name} removed.`, {
    label: 'Undo',
    run() {
      if (state.players.length >= MAX_PLAYERS || state.players.some((p) => p.name.toLowerCase() === player.name.toLowerCase())) return;
      state.players.splice(index, 0, player);
      save();
      renderPlayers();
    },
  });
});

$('setList').addEventListener('click', (e) => {
  const remove = e.target.closest('[data-remove-set]');
  if (remove) return removeSet(remove.dataset.removeSet);
  const pick = e.target.closest('[data-set]');
  if (!pick) return;
  const key = pick.dataset.set;
  const on = !state.picked.includes(key);
  state.picked = on ? [...state.picked, key] : state.picked.filter((k) => k !== key);
  pick.setAttribute('aria-pressed', on);
  save();
  renderSetCount();
});

function removeSet(key) {
  const set = state.customSets[key];
  const wasPicked = state.picked.includes(key);
  delete state.customSets[key];
  state.picked = state.picked.filter((k) => k !== key);
  save();
  renderSets();
  toast(`${set.name} deleted.`, {
    label: 'Undo',
    run() {
      state.customSets[key] = set;
      if (wasPicked) state.picked.push(key);
      save();
      renderSets();
    },
  });
}

function stepImposters(by) {
  const now = Math.min(state.imposters, maxImposters());
  state.imposters = Math.min(maxImposters(), Math.max(1, now + by));
  save();
  renderImposters();
}
$('impDown').addEventListener('click', () => stepImposters(-1));
$('impUp').addEventListener('click', () => stepImposters(1));

// ---- AI sets ----
// The Gemini key lives on the server; see functions/api/generate-set.js
let making = false;

$('makerForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (making) return;
  const input = $('makerInput');
  const theme = input.value.trim().replace(/\s+/g, ' ');
  const status = $('makerStatus');
  if (!theme) {
    status.textContent = 'Type a theme first.';
    input.focus();
    return;
  }
  if (navigator.onLine === false) {
    status.textContent = 'Making a set needs a connection. Your saved sets still work offline.';
    return;
  }
  making = true;
  $('makerBtn').disabled = true;
  input.blur();
  status.textContent = `Making “${theme}”. This can take a few seconds.`;
  try {
    const words = await requestWords(theme);
    const name = theme.replace(/(^|\s)(\S)/g, (m, gap, ch) => gap + ch.toUpperCase());
    const key = `custom_${Date.now().toString(36)}`;
    state.customSets[key] = { name, words };
    state.picked.push(key);
    save();
    renderSets();
    $('setList').lastElementChild.classList.add('new');
    if (input.value.trim().replace(/\s+/g, ' ') === theme) input.value = '';
    status.textContent = `“${name}” is ready with ${words.length} words.`;
  } catch (err) {
    status.textContent = err.message;
  } finally {
    making = false;
    $('makerBtn').disabled = false;
  }
});

async function requestWords(phrase) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60_000);
  let res;
  let data = null;
  try {
    res = await fetch('/api/generate-set', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phrase }),
      signal: controller.signal,
    });
    data = await res.json().catch(() => null);
  } catch {
    throw new Error('Could not reach the server. Check your connection and try again.');
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) throw new Error(data?.error || 'Could not make that set. Try again.');
  const seen = new Set();
  const words = strings(data?.words).map((w) => w.trim()).filter((w) => {
    const key = w.toLowerCase();
    return w && !seen.has(key) && seen.add(key);
  }).slice(0, 50);
  if (words.length < 10) throw new Error('That theme came back too short. Try something broader.');
  return words;
}

// ------------------------------------------------------------
// A round
// ------------------------------------------------------------
const random = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
const randomInt = (n) => Math.floor(random() * n);

// Pure chance feels rigged: with five players, someone is the imposter twice in a row
// one time in five. So each pick leans towards whoever has waited longest. It never
// rules anyone out, or "it was me last time" would become proof of innocence.
//
// `waits` holds [name, picks since their last turn] pairs, and is updated in place.
function pickFairly(waits, names, count) {
  const since = new Map(waits);
  const usualWait = names.length / count;
  const pool = names.map((name) => ({
    name,
    weight: Math.min(2.5, Math.max(0.25, (since.get(name) ?? usualWait) / usualWait)),
  }));
  const chosen = [];
  while (chosen.length < count) {
    let at = random() * pool.reduce((sum, p) => sum + p.weight, 0);
    let i = 0;
    while (i < pool.length - 1 && (at -= pool[i].weight) >= 0) i++;
    chosen.push(pool.splice(i, 1)[0].name);
  }
  const next = names.map((name) => [name, chosen.includes(name) ? 1 : (since.get(name) ?? usualWait) + 1]);
  waits.splice(0, waits.length, ...next);
  return chosen;
}

// Choose the set first, then a word from it. That way we always know which set
// the word came from, and a big set does not crowd out a small one.
function drawWord() {
  const [key] = pickFairly(state.waits.set, state.picked, 1);
  const set = getSet(key);
  let used = state.used[key] ?? [];
  let left = set.words.filter((w) => !used.includes(w));
  if (!left.length) {
    // Whole set played: start over, without repeating the last word straight away
    used = set.words.length > 1 ? used.slice(-1) : [];
    left = set.words.filter((w) => !used.includes(w));
  }
  const word = left[randomInt(left.length)];
  state.used[key] = [...used, word];
  return { word, setName: set.name };
}

function startRound() {
  if (state.players.length < MIN_PLAYERS || !state.picked.length) {
    state.round = null;
    save();
    render();
    return;
  }
  const { word, setName } = drawWord();
  const count = Math.min(state.imposters, maxImposters());
  const names = state.players.map((p) => p.name);
  const guilty = pickFairly(state.waits.imposter, names, count);
  const [starter] = pickFairly(state.waits.starter, names, 1);
  state.round = {
    phase: 'deal',
    word,
    setName,
    setsInPlay: state.picked.map((k) => getSet(k).name),
    cards: state.players.map((p) => ({ name: p.name, look: p.look, imposter: guilty.includes(p.name) })),
    turn: 0,
    seen: false,          // has the current player looked at their card?
    starter: names.indexOf(starter),
    talkStarted: null,
  };
  save();
  render();
}
$('dealBtn').addEventListener('click', startRound);
$('againBtn').addEventListener('click', startRound);

function leaveRound() {
  state.round = null;
  save();
  render();
}
$('setupBtn').addEventListener('click', leaveRound);
for (const b of document.querySelectorAll('[data-end]')) {
  b.addEventListener('click', () => {
    closeCard();
    confirmThen({
      title: 'End this round?',
      text: 'The cards are thrown away. Your players and sets stay.',
      yes: 'End round',
      run: leaveRound,
    });
  });
}

// ---- Press and hold ----
function onHold(el, done) {
  let timer = null;
  const cancel = () => {
    clearTimeout(timer);
    timer = null;
    el.classList.remove('holding');
  };
  el.style.setProperty('--hold', `${HOLD_MS}ms`);
  el.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0 || timer || el.classList.contains('open')) return;
    // Keep the hold alive if the finger drifts off the edge
    try { el.setPointerCapture(e.pointerId); } catch { /* not essential */ }
    // Where the finger is, for styles that light up from there
    const box = el.getBoundingClientRect();
    el.style.setProperty('--x', `${e.clientX - box.left}px`);
    el.style.setProperty('--y', `${e.clientY - box.top}px`);
    el.classList.add('holding');
    timer = setTimeout(() => { cancel(); done(); }, HOLD_MS);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(type, cancel);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  // Keyboards and screen readers send a click with no pointer behind it
  el.addEventListener('click', (e) => { if (e.detail === 0 && !timer) done(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancel(); });
}

// ---- Deal ----
const card = $('card');
let wipeTimer;

function renderDeal() {
  const { cards, turn } = state.round;
  const player = cards[turn];
  $('dealTurn').textContent = `Card ${turn + 1} of ${cards.length}`;
  $('cardFront').style.setProperty('--tint', tint(player.look));
  $('cardArt').innerHTML = face(player.look);
  $('cardName').textContent = player.name;
  fitName();
  closeCard();
  renderPassButton();
}

const fitName = () => fitText($('cardName'), 56, 2.1);
// Names are measured again once the style's typeface has arrived
document.fonts?.ready.then(() => { if (state.round?.phase === 'deal') fitName(); });

function renderPassButton() {
  const { cards, turn, seen } = state.round;
  const btn = $('passBtn');
  const next = cards[turn + 1];
  btn.disabled = !seen;
  btn.textContent = !seen ? `Hand the phone to ${cards[turn].name}`
    : next ? `Hide and pass to ${next.name}` : 'Hide and start talking';
}

function openCard() {
  const round = state.round;
  if (round?.phase !== 'deal' || card.classList.contains('open')) return;
  const { imposter } = round.cards[round.turn];
  const several = round.setsInPlay.length > 1;
  clearTimeout(wipeTimer);
  // The secret is only on the page while the card is face up
  $('cardBack').innerHTML = `
    <span class="back-label">${imposter ? 'You are the' : 'Your word is'}</span>
    <span class="back-word">${imposter ? 'Imposter' : esc(round.word)}</span>
    <span class="back-set">${imposter ? 'The word’s category' : 'Category'}
      <strong>${esc(round.setName)}</strong>
      ${several ? `<small>1 of ${round.setsInPlay.length} sets in play</small>` : ''}</span>`;
  fitText($('cardBack').querySelector('.back-word'), 52, 3, $('cardBack'));
  card.classList.add('open');
  round.seen = true;
  save();
  renderPassButton();
}

function closeCard() {
  card.classList.remove('open', 'holding');
  clearTimeout(wipeTimer);
  wipeTimer = setTimeout(() => { $('cardBack').textContent = ''; }, FLIP_MS);
}

// Shrink big text until its longest word fits on a line, it takes at most `lines` lines,
// and the box around it (if given) no longer overflows
function fitText(el, size, lines, box) {
  // Centred content spills out of both ends, so compare positions rather than scrollHeight
  const spills = () => box && (box.firstElementChild.offsetTop < 12
    || box.lastElementChild.offsetTop + box.lastElementChild.offsetHeight > box.clientHeight - 12);
  for (let px = size; px >= 18; px -= 2) {
    el.style.fontSize = `${px}px`;
    if (!spills() && longestWord(el, px) <= el.clientWidth && el.offsetHeight <= px * 1.1 * lines) return;
  }
}
const ruler = document.createElement('canvas').getContext('2d');
function longestWord(el, px) {
  ruler.font = `${px}px ${getComputedStyle(el).fontFamily}`;
  return Math.max(...el.textContent.split(/\s+/).map((w) => ruler.measureText(w).width)) + 2;
}

onHold(card, openCard);

$('passBtn').addEventListener('click', () => {
  const round = state.round;
  if (round?.phase !== 'deal' || !round.seen) return;
  if (round.turn + 1 < round.cards.length) {
    round.turn++;
    round.seen = false;
  } else {
    round.phase = 'talk';
    round.talkStarted = Date.now();
    closeCard();
  }
  save();
  render();
});

// Never leave a secret showing in the app switcher or on a phone that was put down
document.addEventListener('visibilitychange', () => { if (document.hidden) closeCard(); });

// ---- Talk ----
function renderTalk() {
  const { cards, starter, setsInPlay } = state.round;
  $('talkArt').innerHTML = face(cards[starter].look);
  $('talkName').textContent = `${cards[starter].name} goes first`;
  $('talkSets').textContent = `${setsInPlay.length > 1 ? 'Sets' : 'Set'} in play: ${setsInPlay.join(', ')}`;
  $('revealLabel').textContent = `Hold to reveal the imposter${cards.filter((c) => c.imposter).length > 1 ? 's' : ''}`;
  tickTalk();
  talkTimer = setInterval(tickTalk, 1000);
}
function tickTalk() {
  const s = Math.max(0, Math.floor((Date.now() - (state.round?.talkStarted ?? Date.now())) / 1000));
  // After an hour the phone was put away, and the number means nothing
  $('talkClock').textContent = s < 3600 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : '';
}

onHold($('revealBtn'), () => {
  if (state.round?.phase !== 'talk') return;
  state.round.phase = 'result';
  save();
  render();
});

// ---- Result ----
function renderResult() {
  const { cards, word, setName } = state.round;
  const guilty = cards.filter((c) => c.imposter);
  $('resultLead').textContent = guilty.length > 1 ? 'The imposters were' : 'The imposter was';
  $('culprits').classList.toggle('many', guilty.length > 1);
  $('culprits').innerHTML = guilty.map((c, i) => `<li style="--i:${i}">${face(c.look, true)}<span>${esc(c.name)}</span></li>`).join('');
  $('resultWord').textContent = word;
  $('resultSet').textContent = `from ${setName}`;
}

// ------------------------------------------------------------
// Settings
// ------------------------------------------------------------
$('settingsBtn').addEventListener('click', () => $('settings').showModal());

$('settings').addEventListener('click', (e) => {
  const choice = e.target.closest('[data-theme-choice], [data-style-choice]');
  if (!choice) return;
  state.theme = choice.dataset.themeChoice ?? state.theme;
  state.style = choice.dataset.styleChoice ?? state.style;
  save();
  // Cross-fade between looks where the browser can
  if (document.startViewTransition) document.startViewTransition(applyTheme);
  else applyTheme();
});

const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

// iPhones have no full-screen mode for web pages, so the option only appears where it works
$('fullscreenRow').hidden = standalone || !document.fullscreenEnabled;
$('fullscreenBtn').addEventListener('click', () => {
  const change = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  change?.catch?.(() => toast('This browser would not go full screen.'));
});
document.addEventListener('fullscreenchange', () => {
  $('fullscreenBtn').textContent = document.fullscreenElement ? 'Turn off' : 'Turn on';
});

$('eraseBtn').addEventListener('click', () => {
  $('settings').close();
  confirmThen({
    title: 'Erase everything?',
    text: 'This removes your players and any sets you made from this phone. It can’t be undone.',
    yes: 'Erase',
    run() {
      state = { ...freshState(), theme: state.theme, style: state.style, installDismissed: state.installDismissed };
      save();
      render();
    },
  });
});

// ------------------------------------------------------------
// Living on the phone: install, offline, protected storage
// ------------------------------------------------------------
let installPrompt = null;
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function renderInstall() {
  const offer = !standalone && !state.installDismissed && (installPrompt || isIOS);
  $('installBanner').hidden = !offer;
  $('installBtn').hidden = !installPrompt;
  $('installText').textContent = installPrompt
    ? 'Install Imposter to open it from your home screen and play offline.'
    : 'Keep Imposter on your phone: tap Share, then Add to Home Screen. It works offline and remembers your group.';
}
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
  renderInstall();
});
addEventListener('appinstalled', () => { installPrompt = null; renderInstall(); });
$('installBtn').addEventListener('click', async () => {
  const prompt = installPrompt;
  installPrompt = null;
  await prompt?.prompt();
  renderInstall();
});
$('installDismissBtn').addEventListener('click', () => {
  state.installDismissed = true;
  save();
  renderInstall();
});

// Ask the browser not to clear the save when the phone runs low on space
function askToKeepStorage() {
  if (state.players.length === MIN_PLAYERS) navigator.storage?.persist?.().catch(() => {});
}

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(console.warn);

render();
