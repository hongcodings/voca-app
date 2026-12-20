'use strict';
/* 빨간시트 단어장 — 단어장과 문법장.
   데이터는 이 기기 브라우저(localStorage)에 저장되고,
   동기화를 켜면 내 GitHub 계정의 비밀 Gist와 서로 맞춰집니다. */

const APP_VERSION = '1.3.1';
const KEY = 'redsheet-voca-v1';
const KNOWN_STREAK = 3; // 연속으로 이만큼 맞히면 '외운 단어/문제'

// 두 가지 공책: 단어장과 문법장. 구조는 같고 칸(fields)만 달라요.
const BOOK = {
  word: {
    items: 'words', decks: 'decks', delI: 'delW', delD: 'delD',
    defId: 'default', defName: '기본 단어장', fields: ['en', 'ko', 'memo'],
    noun: '단어', name: '단어장', answer: '뜻',
  },
  grammar: {
    items: 'grammar', decks: 'gdecks', delI: 'delG', delD: 'delGD',
    defId: 'default-grammar', defName: '기본 문법장', fields: ['q', 'a', 'ex'],
    noun: '문제', name: '문법장', answer: '정답',
  },
};
const KINDS = ['word', 'grammar'];

/* ───────── 작은 도구 ───────── */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const norm = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
const shuffle = arr => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { /* 무시 */ } };
const byCreated = (a, b) => (a.created - b.created) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const sortObj = o => Object.fromEntries(Object.keys(o).sort().map(k => [k, o[k]]));
const oneLine = s => String(s || '').replace(/\s+/g, ' ').trim();

const ICON = {
  speak: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4 4 0 0 1 0 6"/><path d="M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>',
  edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19h3.5L18 9.5 14.5 6 5 15.5z"/><path d="M13 7.5l3.5 3.5"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  download: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14"/></svg>',
  upload: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15.5v-11M7.5 9L12 4.5 16.5 9M5 19.5h14"/></svg>',
  copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  reset: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4.5v4h4"/></svg>',
  trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 12.5h8L17 7"/></svg>',
  unlink: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 14.5l5-5"/><path d="M11 6.8l1.2-1.2a4 4 0 0 1 5.7 5.7L16.7 12.5"/><path d="M13 17.2l-1.2 1.2a4 4 0 0 1-5.7-5.7l1.2-1.2"/></svg>',
  install: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="3" width="11" height="18" rx="2.5"/><path d="M12 7.5v7M9 11.5l3 3 3-3"/></svg>',
  tick: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle class="o" cx="12" cy="12.5" r="8"/><path class="v" d="M7 12.6l3.3 3.6L18.6 6.4"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12.5l4 4 9-9.5"/></svg>',
  shuffle: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h3.5c4.5 0 4.5 10 9 10H20M4 17h3.5c1.6 0 2.6-1.2 3.4-2.8M13.1 9.8C13.9 8.2 14.9 7 16.5 7H20M17.5 4.5L20 7l-2.5 2.5M17.5 14.5L20 17l-2.5 2.5"/></svg>',
};
const CIRCLED = ['①', '②', '③', '④'];

/* ───────── 저장소 ───────── */
// 항목: updated = 내용(칸·공책)을 고친 시각, studied = 학습 기록이 바뀐 시각.
// 기기끼리 합칠 때 각각 더 최근 것을 택해요. del* 는 지운 항목·공책의 '지움 표시'.
const viewDefaults = () => ({ deck: 'all', lastDeck: null, hide: true, sort: 'old', filter: 'all' });
function freshDB() {
  const now = Date.now();
  return {
    v: 3,
    decks: [{ id: BOOK.word.defId, name: BOOK.word.defName, created: now, updated: 0 }],
    words: [], delW: {}, delD: {},
    gdecks: [{ id: BOOK.grammar.defId, name: BOOK.grammar.defName, created: now, updated: 0 }],
    grammar: [], delG: {}, delGD: {},
    settings: {
      book: 'word', word: viewDefaults(), grammar: viewDefaults(),
      autoSpeak: false, range: 'todo', dir: 'en2ko', count: 20,
    },
  };
}
const tomb = o => {
  const r = {};
  if (o && typeof o === 'object') for (const [k, t] of Object.entries(o)) if (+t > 0) r[k] = +t;
  return r;
};
const validItem = (k, x) => x && (k === 'word' ? (x.en && x.ko) : (x.q && x.a));
function cleanItem(k, x) {
  const right = x.right | 0, wrong = x.wrong | 0;
  const o = { id: String(x.id || uid()), deck: String(x.deck || '') };
  BOOK[k].fields.forEach(f => { o[f] = String(x[f] || ''); });
  return Object.assign(o, {
    created: +x.created || 1, updated: +x.updated || +x.created || 1,
    right, wrong, streak: x.streak | 0,
    last: x.last === 'right' || x.last === 'wrong' ? x.last : null,
    studied: +x.studied || ((right + wrong) ? (+x.created || 1) : 0),
  });
}
function migrate(d) {
  if (!d || !Array.isArray(d.decks) || !Array.isArray(d.words)) return freshDB();
  const s0 = d.settings || {};
  const pick = keys => Object.fromEntries(keys.filter(k => s0[k] !== undefined).map(k => [k, s0[k]]));
  const settings = Object.assign(freshDB().settings, pick(['autoSpeak', 'range', 'dir', 'count']));
  settings.book = s0.book === 'grammar' ? 'grammar' : 'word';
  // 예전 버전은 단어장 화면 설정이 맨 위에 있었어요
  settings.word = Object.assign(viewDefaults(), s0.word || pick(['deck', 'lastDeck', 'hide', 'sort', 'filter']));
  settings.grammar = Object.assign(viewDefaults(), s0.grammar || {});
  const out = { v: 3, settings };
  for (const k of KINDS) {
    const Bk = BOOK[k];
    out[Bk.delI] = tomb(d[Bk.delI]);
    out[Bk.delD] = tomb(d[Bk.delD]);
    out[Bk.decks] = (Array.isArray(d[Bk.decks]) ? d[Bk.decks] : []).filter(x => x && x.id).map(x => ({
      id: String(x.id), name: String(x.name || Bk.name).slice(0, 40), created: +x.created || 1,
      updated: x.updated != null ? (+x.updated || 0) : (x.name === Bk.defName ? 0 : (+x.created || 1)),
    }));
    out[Bk.items] = (Array.isArray(d[Bk.items]) ? d[Bk.items] : []).filter(x => validItem(k, x)).map(x => cleanItem(k, x));
  }
  // 예전 버전의 기본 단어장(무작위 아이디)을 모든 기기가 같은 아이디로 맞추기
  if (!out.decks.some(x => x.id === BOOK.word.defId)) {
    const dk = out.decks.filter(x => x.name === BOOK.word.defName).sort(byCreated)[0];
    if (dk) {
      const old = dk.id; dk.id = BOOK.word.defId;
      out.words.forEach(w => { if (w.deck === old) w.deck = BOOK.word.defId; });
      if (settings.word.deck === old) settings.word.deck = BOOK.word.defId;
      if (settings.word.lastDeck === old) settings.word.lastDeck = BOOK.word.defId;
    }
  }
  return normalize(out);
}
function normalizeBook(d, k) {
  const Bk = BOOK[k], delI = d[Bk.delI], delD = d[Bk.delD];
  let items = d[Bk.items].filter(x => !(delI[x.id] >= x.updated));
  let decks = d[Bk.decks].filter(x => !(delD[x.id] >= x.updated));
  const seenI = new Set(); items = items.filter(x => !seenI.has(x.id) && seenI.add(x.id));
  const seenD = new Set(); decks = decks.filter(x => !seenD.has(x.id) && seenD.add(x.id));
  decks.sort(byCreated);
  // 손대지 않은 빈 기본 공책은 다른 공책이 있으면 숨기기 (기기마다 생긴 기본 공책이 겹치지 않게)
  const used = new Set(items.map(x => x.deck));
  if (decks.length > 1) decks = decks.filter(x => !(x.id === Bk.defId && x.updated === 0 && !used.has(x.id)));
  if (!decks.length) decks.push({ id: Bk.defId, name: Bk.defName, created: Date.now(), updated: Date.now() });
  const ids = new Set(decks.map(x => x.id));
  items.forEach(x => { if (!ids.has(x.deck)) x.deck = decks[0].id; });
  items.sort(byCreated);
  const cutoff = Date.now() - 400 * 864e5; // 1년 넘은 지움 표시 정리
  for (const m of [delI, delD]) for (const key of Object.keys(m)) if (m[key] < cutoff) delete m[key];
  d[Bk.items] = items; d[Bk.decks] = decks;
  const v = d.settings && d.settings[k];
  if (v) {
    if (v.deck !== 'all' && !ids.has(v.deck)) v.deck = 'all';
    if (v.lastDeck && !ids.has(v.lastDeck)) v.lastDeck = null;
  }
}
function normalize(d) { KINDS.forEach(k => normalizeBook(d, k)); return d; }

// 기기끼리 주고받는 부분 (화면 설정 제외), 항상 같은 순서로
function part(d, k) {
  const Bk = BOOK[k];
  return {
    decks: d[Bk.decks].map(x => ({ id: x.id, name: x.name, created: x.created, updated: x.updated })).sort(byCreated),
    items: d[Bk.items].map(x => {
      const o = { id: x.id, deck: x.deck };
      Bk.fields.forEach(f => { o[f] = x[f]; });
      return Object.assign(o, {
        created: x.created, updated: x.updated,
        right: x.right, wrong: x.wrong, streak: x.streak, last: x.last, studied: x.studied,
      });
    }).sort(byCreated),
    delI: sortObj(d[Bk.delI]), delD: sortObj(d[Bk.delD]),
  };
}
const STATS_F = ['right', 'wrong', 'streak', 'last', 'studied'];
function newer(x, y, ts, fields) {
  const tx = x[ts] || 0, ty = y[ts] || 0;
  if (tx !== ty) return ty > tx ? y : x;
  return JSON.stringify(fields.map(f => y[f])) > JSON.stringify(fields.map(f => x[f])) ? y : x; // 동점이면 어느 기기에서나 같은 쪽
}
function mergePart(a, b, k) {
  const content = ['deck', ...BOOK[k].fields, 'updated'];
  const delI = { ...a.delI }, delD = { ...a.delD };
  for (const [id, t] of Object.entries(b.delI || {})) delI[id] = Math.max(delI[id] || 0, t);
  for (const [id, t] of Object.entries(b.delD || {})) delD[id] = Math.max(delD[id] || 0, t);
  const im = new Map();
  for (const x of [...a.items, ...b.items]) {
    const cur = im.get(x.id);
    if (!cur) { im.set(x.id, { ...x }); continue; }
    const c = newer(cur, x, 'updated', content), st = newer(cur, x, 'studied', STATS_F);
    const m = { ...cur, created: Math.min(cur.created, x.created) };
    content.forEach(f => { m[f] = c[f]; });
    STATS_F.forEach(f => { m[f] = st[f]; });
    im.set(x.id, m);
  }
  const dm = new Map();
  for (const x of [...a.decks, ...b.decks]) {
    const cur = dm.get(x.id);
    if (!cur) { dm.set(x.id, { ...x }); continue; }
    const n = newer(cur, x, 'updated', ['name', 'updated']);
    dm.set(x.id, { ...cur, name: n.name, updated: n.updated, created: Math.min(cur.created, x.created) });
  }
  return { decks: [...dm.values()], items: [...im.values()], delI, delD };
}
function applyPart(d, k, p) {
  const Bk = BOOK[k];
  d[Bk.decks] = p.decks; d[Bk.items] = p.items; d[Bk.delI] = p.delI; d[Bk.delD] = p.delD;
}

function load() {
  try { const raw = localStorage.getItem(KEY); if (raw) return migrate(JSON.parse(raw)); } catch (e) { /* 무시 */ }
  return freshDB();
}
let db = load();
const S = () => db.settings;
// 화면 설정만 바뀔 때
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); }
  catch (e) { toast('저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.'); }
}
// 항목·공책·학습 기록이 바뀔 때: 저장하고 다른 기기에도 보내기
function commit() { save(); markDirty(); }
let persistAsked = false;
function askPersist() {
  if (persistAsked) return; persistAsked = true;
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) { /* 무시 */ }
}

/* ───────── 데이터 도우미 ───────── */
const bk = () => S().book;                 // 지금 보는 공책: 'word' | 'grammar'
const B = (k = bk()) => BOOK[k];
const V = (k = bk()) => S()[k];            // 공책별 화면 설정
const decksOf = (k = bk()) => db[BOOK[k].decks];
const itemsOf = (k = bk()) => db[BOOK[k].items];
const deckById = (id, k = bk()) => decksOf(k).find(x => x.id === id);
const itemById = (id, k = bk()) => itemsOf(k).find(x => x.id === id);
const scopeItems = (k = bk()) => V(k).deck === 'all' ? itemsOf(k) : itemsOf(k).filter(x => x.deck === V(k).deck);
const status = w => w.streak >= KNOWN_STREAK ? 'known' : ((w.right + w.wrong === 0) ? 'new' : 'learning');
const isKnown = w => status(w) === 'known';
const defaultDeckId = (k = bk()) => (V(k).deck !== 'all' && deckById(V(k).deck, k)) ? V(k).deck
  : (deckById(V(k).lastDeck, k) ? V(k).lastDeck : decksOf(k)[0].id);

const FILTERS = [
  { id: 'all', label: () => '전체', test: () => true },
  { id: 'todo', label: k => `외울 ${BOOK[k].noun}`, test: w => !isKnown(w) },
  { id: 'known', label: k => `외운 ${BOOK[k].noun}`, test: isKnown },
  { id: 'wrong', label: k => `틀린 ${BOOK[k].noun}`, test: w => w.last === 'wrong' },
];
const filterTest = id => (FILTERS.find(f => f.id === id) || FILTERS[0]).test;

function record(k, id, ok) {
  const w = itemById(id, k); if (!w) return;
  if (ok) { w.right++; w.streak++; w.last = 'right'; }
  else { w.wrong++; w.streak = 0; w.last = 'wrong'; }
  w.studied = Date.now();
  commit();
}
function newItem(k, obj, created = Date.now()) {
  const o = { id: uid(), deck: obj.deck };
  BOOK[k].fields.forEach(f => { o[f] = obj[f] || ''; });
  return Object.assign(o, { created, updated: Date.now(), right: 0, wrong: 0, streak: 0, last: null, studied: 0 });
}

/* ───────── 발음(TTS) ───────── */
const TTS = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
let enVoice = null;
function pickVoice() {
  if (!TTS) return;
  const vs = speechSynthesis.getVoices();
  enVoice = vs.find(v => /^en[-_]US/i.test(v.lang)) || vs.find(v => /^en/i.test(v.lang)) || null;
}
if (TTS) { pickVoice(); speechSynthesis.addEventListener && speechSynthesis.addEventListener('voiceschanged', pickVoice); }
function speak(text) {
  if (!TTS || !text) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = (enVoice && enVoice.lang) || 'en-US';
    if (enVoice) u.voice = enVoice;
    u.rate = 0.92;
    speechSynthesis.speak(u);
  } catch (e) { /* 무시 */ }
}
const speakBtn = (en, cls = 'mini') => TTS
  ? `<button type="button" class="${cls}" data-speak="${esc(en)}" aria-label="${esc(en)} 발음 듣기">${ICON.speak}</button>` : '';

/* ───────── 토스트 ───────── */
let toastTimer = null;
function toast(msg, action) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(msg)}</span>` + (action ? `<button type="button">${esc(action.label)}</button>` : '');
  el.hidden = false;
  if (action) $('button', el).onclick = () => { action.fn(); hideToast(); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, action ? 5000 : 2600);
}
function hideToast() { $('#toast').hidden = true; }

/* ───────── 탭과 공책 ───────── */
let tab = 'list';
let session = null;
const revealed = new Set();
function setTab(t) {
  if (t === 'quiz' && bk() === 'grammar') t = 'list';
  tab = t;
  closeSortMenu();
  $$('.tabs button').forEach(b => { if (b.dataset.tab === t) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  ['list', 'card', 'quiz', 'settings'].forEach(v => { $('#view-' + v).hidden = v !== t; });
  $('#fab').hidden = t !== 'list' || !scopeItems().length;
  if (t === 'list') renderList();
  if (t === 'card' || t === 'quiz') { if (!session || session.mode !== t) renderSetup(t); else renderSession(); }
  if (t === 'settings') renderSettings();
  window.scrollTo(0, 0);
}
function switchBook(k) {
  if (k === bk()) return;
  S().book = k; save();
  session = null; revealed.clear();
  $('#search').value = '';
  setTab(tab === 'quiz' && k === 'grammar' ? 'list' : tab);
}
function applyBookChrome() {
  const k = bk();
  $$('#bookSwitch button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.book === k)));
  $('#tabListLabel').textContent = B().name;
  $('.tabs [data-tab="quiz"]').hidden = k === 'grammar';
  $('#fab').setAttribute('aria-label', `${B().noun} 추가`);
  $('#search').placeholder = k === 'word' ? '단어나 뜻 찾기' : '문제, 정답, 설명에서 찾기';
  $('.sheet-label').textContent = `${B().answer} 가리기`;
  $('#view-list').setAttribute('aria-label', B().name);
}

/* ───────── 상단 ───────── */
function renderHeader() {
  applyBookChrome();
  const Bk = B();
  const sel = $('#deckSelect');
  sel.innerHTML =
    `<option value="all">모든 ${Bk.name}</option>` +
    decksOf().map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('') +
    `<option value="__new">+ 새 ${Bk.name} 만들기</option>`;
  sel.value = V().deck;
  $('#deckName').textContent = V().deck === 'all' ? `모든 ${Bk.name}` : (deckById(V().deck)?.name || `모든 ${Bk.name}`);
  const ws = scopeItems();
  const known = ws.filter(isKnown).length;
  $('#tally').innerHTML = ws.length
    ? `${Bk.noun} <b>${ws.length}</b>개 중 <b>${known}</b>개 외움`
    : (decksOf().length > 1 && V().deck === 'all' ? `${Bk.name} ${decksOf().length}개` : `아직 ${Bk.noun}가 없어요`);
}

function newDeck(k = bk()) {
  const Bk = BOOK[k];
  const name = (prompt(`새 ${Bk.name} 이름`, `${Bk.name} ${decksOf(k).length + 1}`) || '').trim();
  if (!name) return null;
  const x = { id: uid(), name: name.slice(0, 40), created: Date.now(), updated: Date.now() };
  decksOf(k).push(x); commit();
  return x;
}

/* ───────── 목록 ───────── */
const shuffleOrder = { word: null, grammar: null };
const SORTS = { old: '추가한 순', new: '최근 추가 순', abc: 'ABC 순', shuffle: '섞기' };
const sortsFor = k => k === 'word' ? ['old', 'new', 'abc', 'shuffle'] : ['old', 'new', 'shuffle'];

function visibleItems() {
  const k = bk();
  const q = norm($('#search').value);
  let ws = scopeItems().filter(filterTest(V().filter));
  if (q) ws = ws.filter(w => BOOK[k].fields.some(f => norm(w[f]).includes(q)));
  const sort = V().sort;
  if (sort === 'new') ws = ws.slice().sort((a, b) => b.created - a.created);
  else if (sort === 'abc' && k === 'word') ws = ws.slice().sort((a, b) => a.en.localeCompare(b.en, 'en', { sensitivity: 'base' }));
  else if (sort === 'shuffle') {
    if (!shuffleOrder[k]) shuffleOrder[k] = new Map(shuffle(itemsOf(k).map(w => w.id)).map((id, i) => [id, i]));
    const o = shuffleOrder[k];
    ws = ws.slice().sort((a, b) => (o.get(a.id) ?? 1e9) - (o.get(b.id) ?? 1e9));
  } else ws = ws.slice().sort((a, b) => a.created - b.created);
  return ws;
}

// 외움 체크 버튼 (목록 왼쪽 동그라미)
const tickBtn = (w, label) => `<button type="button" class="tick" data-tick aria-pressed="${isKnown(w)}" aria-label="${esc(label)} 외웠어요 체크">${ICON.tick}</button>`;

function rowHTML(w) {
  const covered = V().hide && !revealed.has(w.id);
  const cls = ['row', covered ? 'covered' : '', isKnown(w) ? 'known' : '', w.last === 'wrong' ? 'missed' : ''].join(' ');
  return `<li class="${cls}" data-id="${esc(w.id)}">
    <div class="head">
      ${tickBtn(w, w.en)}
      <button type="button" class="en" lang="en" data-edit aria-label="${esc(w.en)} 고치기"><span class="w">${esc(w.en)}</span></button>
      ${speakBtn(w.en)}
    </div>
    <button type="button" class="ko" data-flip aria-label="${covered ? esc(w.en) + ' 뜻 보기' : esc(w.ko)}">
      <span class="ink">${esc(w.ko)}</span>${w.memo ? `<span class="memo">${esc(w.memo)}</span>` : ''}
    </button>
  </li>`;
}
function gRowHTML(g) {
  const covered = V().hide && !revealed.has(g.id);
  const cls = ['gitem', covered ? 'covered' : '', isKnown(g) ? 'known' : '', g.last === 'wrong' ? 'missed' : ''].join(' ');
  return `<li class="${cls}" data-id="${esc(g.id)}">
    <div class="g-q">
      ${tickBtn(g, '이 문제')}
      <p class="g-qtext">${esc(g.q)}</p>
      <button type="button" class="mini" data-edit aria-label="이 문제 고치기">${ICON.edit}</button>
    </div>
    <button type="button" class="g-a" data-flip aria-label="${covered ? '정답 보기' : esc(oneLine(g.a))}">
      <span class="ink g-ans">${esc(g.a)}</span>${g.ex ? `<span class="g-ex">${esc(g.ex)}</span>` : ''}
    </button>
  </li>`;
}

function renderFilters() {
  const k = bk(), ws = scopeItems();
  $('#filters').innerHTML = FILTERS.map(f => {
    const n = ws.filter(f.test).length;
    if (f.id === 'wrong' && !n && V().filter !== 'wrong') return '';
    return `<button type="button" class="chip" data-filter="${f.id}" aria-pressed="${V().filter === f.id}">${f.label(k)}<span class="n">${n}</span></button>`;
  }).join('');
}

let listStale = false; // 추가 창이 열려 있는 동안에는 목록을 다시 그리지 않고 미뤄 두기
function renderList({ bodyOnly = false } = {}) {
  if (!bodyOnly) renderHeader();
  listStale = false;
  const k = bk();
  const list = $('#wordList'), empty = $('#listEmpty'), hint = $('#listHint');
  const tools = [$('.tools'), $('.filter-row')];
  hint.hidden = true;
  list.classList.toggle('glist', k === 'grammar');
  $('#sortBtn').classList.toggle('on', V().sort !== 'old');
  $('#sortBtn').title = '정렬: ' + SORTS[V().sort];
  updateSheetToggle();

  if (!scopeItems().length) {
    list.innerHTML = '';
    tools.forEach(t => { t.hidden = true; });
    empty.hidden = false;
    const deckName = V().deck !== 'all' ? deckById(V().deck)?.name : '';
    const none = !itemsOf().length;
    empty.innerHTML = k === 'word' ? `
      <h2>${deckName ? `'${esc(deckName)}'에 단어가 없어요` : '첫 단어를 적어 볼까요?'}</h2>
      <p>영단어와 뜻을 직접 적으면, 뜻을 빨간 시트로 가리고 외울 수 있어요.</p>
      <div class="stack">
        <button type="button" class="btn primary" data-empty="single">단어 추가</button>
        <button type="button" class="btn" data-empty="bulk">여러 개 한꺼번에 붙여넣기</button>
        ${none ? '<button type="button" class="btn ghost" data-empty="sample">예시 단어로 둘러보기</button>' : ''}
      </div>` : `
      <h2>${deckName ? `'${esc(deckName)}'에 문제가 없어요` : '틀린 문법 문제를 모아 둘까요?'}</h2>
      <p>모르거나 틀린 문제를 정답, 설명과 함께 적어 두면, 정답을 빨간 시트로 가리고 다시 풀어 볼 수 있어요.</p>
      <div class="stack">
        <button type="button" class="btn primary" data-empty="grammar">문법 문제 추가</button>
        ${none ? '<button type="button" class="btn ghost" data-empty="gsample">예시 문제로 둘러보기</button>' : ''}
      </div>`;
    $('#fab').hidden = true;
    return;
  }
  tools.forEach(t => { t.hidden = false; });
  $('#fab').hidden = tab !== 'list';
  renderFilters();
  const ws = visibleItems();
  if (!ws.length) {
    list.innerHTML = '';
    empty.hidden = false;
    const q = $('#search').value.trim();
    empty.innerHTML = q
      ? `<h2>'${esc(q)}'에 맞는 ${B().noun}가 없어요</h2><p>철자를 확인하거나 다른 말로 찾아보세요.</p>`
      : `<h2>여기에 해당하는 ${B().noun}가 없어요</h2><p>위에서 '전체'를 누르면 모두 볼 수 있어요.</p>`;
    return;
  }
  empty.hidden = true;
  list.innerHTML = ws.map(k === 'word' ? rowHTML : gRowHTML).join('');
  hint.textContent = k === 'word'
    ? '왼쪽 동그라미를 누르면 외운 단어로 체크돼요. 영단어를 누르면 고칠 수 있고, 가려진 뜻을 누르면 그 단어만 보여요.'
    : '왼쪽 동그라미를 누르면 외운 문제로 체크돼요. 연필을 누르면 고칠 수 있고, 가려진 정답을 누르면 그 문제만 보여요.';
  hint.hidden = false;
}

// 체크 버튼: 외웠어요 ↔ 다시 외울래요. 줄은 그 자리에 두고 표시만 바꿔요.
function toggleKnown(li) {
  const k = bk(), w = itemById(li.dataset.id, k); if (!w) return;
  const known = !isKnown(w);
  if (known) { w.streak = Math.max(w.streak, KNOWN_STREAK); if (w.last === 'wrong') w.last = null; buzz(12); }
  else w.streak = 0;
  w.studied = Date.now();
  commit();
  li.classList.toggle('known', known);
  li.classList.toggle('missed', w.last === 'wrong');
  $('[data-tick]', li).setAttribute('aria-pressed', String(known));
  renderHeader(); renderFilters();
}

function updateSheetToggle() { $('#sheetToggle').setAttribute('aria-pressed', String(!!V().hide)); }
function flipLabel(li, covered) {
  const btn = $('[data-flip]', li);
  if (bk() === 'word') {
    const en = $('.en .w', li).textContent;
    btn.setAttribute('aria-label', covered ? `${en} 뜻 보기` : $('.ink', li).textContent);
  } else btn.setAttribute('aria-label', covered ? '정답 보기' : oneLine($('.g-ans', li).textContent));
}
function toggleSheet() {
  V().hide = !V().hide; save();
  revealed.clear();
  updateSheetToggle();
  // 다시 그리지 않고 클래스만 바꿔서 시트가 미끄러지듯 움직이게 (화면 밖 줄은 브라우저가 그리지 않음)
  $$('#wordList > li').forEach(li => { li.classList.toggle('covered', V().hide); flipLabel(li, V().hide); });
}
function flipRow(li) {
  if (!V().hide) return;
  const id = li.dataset.id;
  if (revealed.has(id)) revealed.delete(id); else revealed.add(id);
  const cov = !revealed.has(id);
  li.classList.toggle('covered', cov);
  flipLabel(li, cov);
}

/* 정렬 메뉴: '섞기'는 누를 때마다 새로 섞어요 */
function openSortMenu() {
  const k = bk(), menu = $('#sortMenu');
  menu.innerHTML = sortsFor(k).map(v => {
    const on = V().sort === v;
    const label = v === 'shuffle' && on ? '다시 섞기' : SORTS[v];
    return `<button type="button" role="menuitemradio" aria-checked="${on}" data-sort="${v}"><span>${label}</span>${v === 'shuffle' ? ICON.shuffle : (on ? ICON.check : '')}</button>`;
  }).join('');
  menu.hidden = false;
  $('#sortBtn').setAttribute('aria-expanded', 'true');
  ($('[aria-checked="true"]', menu) || $('button', menu)).focus({ preventScroll: true });
}
function closeSortMenu() {
  const menu = $('#sortMenu');
  if (menu.hidden) return;
  menu.hidden = true;
  $('#sortBtn').setAttribute('aria-expanded', 'false');
}
function pickSort(v) {
  const k = bk();
  if (v === 'shuffle') shuffleOrder[k] = null; // 누를 때마다 새로
  V().sort = v; save();
  closeSortMenu();
  renderList({ bodyOnly: true });
  if (v === 'shuffle') toast('새로 섞었어요');
  $('#sortBtn').focus({ preventScroll: true });
}

/* ───────── 예시 ───────── */
const SAMPLE = [
  ['abandon', '버리다, 포기하다'], ['benefit', '이익, 혜택'], ['consider', '고려하다, 여기다'],
  ['decline', '줄어들다, 거절하다'], ['efficient', '효율적인'], ['frequent', '잦은, 빈번한'],
  ['generous', '너그러운, 후한'], ['hesitate', '망설이다'], ['improve', '나아지다, 개선하다'],
  ['journey', '여행, 여정'], ['knowledge', '지식'], ['maintain', '유지하다, 주장하다'],
];
const GSAMPLE = [
  ["I'm looking forward to ( see / seeing ) you again.", 'seeing',
    'look forward to의 to는 전치사라서 뒤에 동명사(-ing)가 와요.'],
  ['If I ( knew / had known ) the truth then, I would have told you.', 'had known',
    '과거 사실과 반대되는 일을 가정할 때는 가정법 과거완료를 써요.\nIf + 주어 + had p.p., 주어 + would have p.p.'],
  ['The number of students in this class ( is / are ) increasing.', 'is',
    "The number of + 복수명사는 '~의 수'라서 단수로 받아요.\nA number of + 복수명사는 '많은 ~'이라서 복수로 받아요."],
];
const isSample = w => SAMPLE.some(([en, ko]) => en === w.en && ko === w.ko);
const isGSample = g => GSAMPLE.some(([q, a]) => q === g.q && a === g.a);
function addSamples(k) {
  const deck = defaultDeckId(k), now = Date.now();
  if (k === 'word') SAMPLE.forEach(([en, ko], i) => db.words.push(newItem('word', { en, ko, deck }, now + i)));
  else GSAMPLE.forEach(([q, a, ex], i) => db.grammar.push(newItem('grammar', { q, a, ex, deck }, now + i)));
  commit(); renderList();
  toast(k === 'word' ? '예시 단어 12개를 넣었어요. 설정에서 언제든 지울 수 있어요.' : '예시 문제 3개를 넣었어요. 설정에서 언제든 지울 수 있어요.');
}

/* ───────── 추가/고치기 ───────── */
const ed = {
  dlg: $('#editor'), form: $('#edForm'), title: $('#edTitle'), seg: $('#edSeg'),
  en: $('#fEn'), ko: $('#fKo'), memo: $('#fMemo'), deck: $('#fDeck'), msg: $('#edMsg'),
  save: $('#edSave'), del: $('#edDelete'), bulk: $('#fBulk'), deckBulk: $('#fDeckBulk'),
  preview: $('#bulkPreview'), bulkAdd: $('#bulkAdd'),
  gQ: $('#gQ'), gA: $('#gA'), gEx: $('#gEx'), gDeck: $('#gDeck'), gMsg: $('#gMsg'), gSave: $('#gSave'), gDel: $('#gDelete'),
  book: 'word', editingId: null, added: 0,
  get editing() { return this.editingId ? itemById(this.editingId, this.book) : null; },
};
function deckOptions(k, sel) { return decksOf(k).map(x => `<option value="${esc(x.id)}"${x.id === sel ? ' selected' : ''}>${esc(x.name)}</option>`).join(''); }

function openEditor({ id = null, pane = 'single' } = {}) {
  const k = bk();
  ed.book = k;
  ed.editingId = id && itemById(id, k) ? id : null;
  ed.added = 0;
  const w = ed.editing;
  ed.title.textContent = w ? `${B(k).noun} 고치기` : (k === 'word' ? '단어 추가' : '문법 문제 추가');
  if (k === 'word') {
    ed.seg.hidden = !!w;
    ed.en.value = w ? w.en : '';
    ed.ko.value = w ? w.ko : '';
    ed.memo.value = w ? w.memo : '';
    ed.deck.innerHTML = deckOptions('word', w ? w.deck : defaultDeckId('word'));
    ed.deckBulk.innerHTML = deckOptions('word', defaultDeckId('word'));
    ed.save.textContent = w ? '저장' : '추가';
    ed.del.hidden = !w;
    setMsg(ed.msg, w ? statLine(w) : '');
    ed.bulk.value = '';
    updateBulkPreview();
    setPane(w ? 'single' : (pane === 'bulk' ? 'bulk' : 'single'));
    [ed.en, ed.ko].forEach(i => i.classList.remove('bad'));
  } else {
    ed.seg.hidden = true;
    ed.gQ.value = w ? w.q : '';
    ed.gA.value = w ? w.a : '';
    ed.gEx.value = w ? w.ex : '';
    ed.gDeck.innerHTML = deckOptions('grammar', w ? w.deck : defaultDeckId('grammar'));
    ed.gSave.textContent = w ? '저장' : '추가';
    ed.gDel.hidden = !w;
    setMsg(ed.gMsg, w ? statLine(w) : '');
    setPane('grammar');
    [ed.gQ, ed.gA].forEach(i => i.classList.remove('bad'));
  }
  if (typeof ed.dlg.showModal === 'function') ed.dlg.showModal(); else ed.dlg.setAttribute('open', '');
  setTimeout(() => {
    if (ed.editing) return;
    (k === 'grammar' ? ed.gQ : (pane === 'bulk' ? ed.bulk : ed.en)).focus();
  }, 60);
}
function statLine(w) {
  const n = w.right + w.wrong;
  if (!n) return '아직 시험 보지 않았어요.';
  return `${n}번 중 ${w.right}번 맞힘${isKnown(w) ? ', 외웠어요' : ''}`;
}
function closeEditor() { if (ed.dlg.open) ed.dlg.close(); else { ed.dlg.removeAttribute('open'); onEditorClosed(); } }
function onEditorClosed() { if (listStale) renderList(); }
function setMsg(el, text, err = false) { el.textContent = text; el.classList.toggle('err', err); }
function setPane(p) {
  $$('button', ed.seg).forEach(b => b.setAttribute('aria-selected', String(b.dataset.pane === p)));
  $('#paneSingle').hidden = p !== 'single';
  $('#paneBulk').hidden = p !== 'bulk';
  $('#paneGrammar').hidden = p !== 'grammar';
}

function submitSingle() {
  const en = ed.en.value.trim().replace(/\s+/g, ' ');
  const ko = ed.ko.value.trim();
  const memo = ed.memo.value.trim();
  const deck = ed.deck.value;
  ed.en.classList.toggle('bad', !en);
  ed.ko.classList.toggle('bad', !ko);
  if (!en || !ko) {
    setMsg(ed.msg, !en && !ko ? '영단어와 뜻을 적어 주세요.' : (!en ? '영단어를 적어 주세요.' : '뜻을 적어 주세요.'), true);
    (!en ? ed.en : ed.ko).focus();
    return;
  }
  if (ed.editingId) {
    const w = ed.editing;
    if (!w) { closeEditor(); toast('다른 기기에서 지운 단어예요'); renderList(); return; }
    if (w.en !== en || w.ko !== ko || w.memo !== memo || w.deck !== deck) {
      Object.assign(w, { en, ko, memo, deck, updated: Date.now() });
      commit();
    }
    closeEditor(); renderList();
    toast('저장했어요');
    return;
  }
  const dup = db.words.find(w => w.deck === deck && norm(w.en) === norm(en));
  if (dup && !confirm(`'${dup.en}'은(는) 이미 이 단어장에 있어요 (뜻: ${dup.ko}).\n그래도 추가할까요?`)) return;
  db.words.push(newItem('word', { en, ko, memo, deck }));
  V('word').lastDeck = deck;
  commit(); askPersist();
  ed.added++;
  setMsg(ed.msg, `'${en}' 추가했어요${ed.added > 1 ? ` (이번에 ${ed.added}개)` : ''}. 다음 단어를 적으세요.`);
  ed.en.value = ''; ed.ko.value = ''; ed.memo.value = '';
  ed.en.focus();
  listStale = true; renderHeader();
}

function submitGrammar() {
  const q = ed.gQ.value.trim(), a = ed.gA.value.trim(), ex = ed.gEx.value.trim(), deck = ed.gDeck.value;
  ed.gQ.classList.toggle('bad', !q);
  ed.gA.classList.toggle('bad', !a);
  if (!q || !a) {
    setMsg(ed.gMsg, !q && !a ? '문제와 정답을 적어 주세요.' : (!q ? '문제를 적어 주세요.' : '정답을 적어 주세요.'), true);
    (!q ? ed.gQ : ed.gA).focus();
    return;
  }
  if (ed.editingId) {
    const g = ed.editing;
    if (!g) { closeEditor(); toast('다른 기기에서 지운 문제예요'); renderList(); return; }
    if (g.q !== q || g.a !== a || g.ex !== ex || g.deck !== deck) {
      Object.assign(g, { q, a, ex, deck, updated: Date.now() });
      commit();
    }
    closeEditor(); renderList();
    toast('저장했어요');
    return;
  }
  const dup = db.grammar.find(g => g.deck === deck && norm(g.q) === norm(q));
  if (dup && !confirm('같은 문제가 이미 이 문법장에 있어요.\n그래도 추가할까요?')) return;
  db.grammar.push(newItem('grammar', { q, a, ex, deck }));
  V('grammar').lastDeck = deck;
  commit(); askPersist();
  ed.added++;
  setMsg(ed.gMsg, `문제를 추가했어요${ed.added > 1 ? ` (이번에 ${ed.added}개)` : ''}. 다음 문제를 적으세요.`);
  ed.gQ.value = ''; ed.gA.value = ''; ed.gEx.value = '';
  ed.gQ.focus();
  listStale = true; renderHeader();
}

function deleteEditing() {
  const k = ed.book, w = ed.editing; if (!w) return;
  if (!confirm(`${k === 'word' ? `'${w.en}'을(를)` : '이 문제를'} 지울까요?`)) return;
  db[BOOK[k].items] = itemsOf(k).filter(x => x.id !== w.id);
  db[BOOK[k].delI][w.id] = Date.now();
  commit(); closeEditor(); renderList();
  toast(k === 'word' ? `'${w.en}' 지웠어요` : '문제를 지웠어요', { label: '되돌리기', fn: () => {
    delete db[BOOK[k].delI][w.id];
    w.updated = Date.now();
    if (!itemById(w.id, k)) { itemsOf(k).push(w); itemsOf(k).sort(byCreated); }
    commit(); renderList();
  } });
}

/* 여러 줄 붙여넣기 해석 (단어장) */
const HANGUL = /[\u1100-\u11FF\u3131-\u318E\uAC00-\uD7A3]/;
const SEP_TAIL = /[\s\-–—:=,|·•/]+$/;
const SEP_HEAD = /^[\s\-–—:=,|·•/]+/;
function parseLine(line) {
  const t = line.replace(/^\s*(?:\d+\s*[.)]|[-*•·])\s+/, '').trim(); // 앞 번호·글머리표 떼기
  if (!t) return null;
  let en = '', ko = '';
  const m = t.match(HANGUL);
  if (m && m.index > 0) {
    let i = m.index;
    while (i > 0 && '([{〈<【「~∼～'.includes(t[i - 1])) i--;
    en = t.slice(0, i); ko = t.slice(i);
  } else if (m && m.index === 0) {
    // '사과 apple' 처럼 뜻이 먼저 온 경우
    const j = t.search(/[A-Za-z]/);
    if (j > 0) { ko = t.slice(0, j); en = t.slice(j); }
  } else {
    const s = t.match(/\t| [-–—=:|] |\s*[:=|]\s*/);
    if (s) { en = t.slice(0, s.index); ko = t.slice(s.index + s[0].length); }
  }
  en = en.replace(SEP_TAIL, '').replace(SEP_HEAD, '').trim();
  ko = ko.replace(SEP_HEAD, '').replace(SEP_TAIL, '').trim();
  if (!en || !ko || !/[A-Za-z]/.test(en)) return { bad: true, raw: t };
  return { en: en.replace(/\s+/g, ' '), ko };
}
function parseBulk(text) {
  const ok = [], bad = [];
  text.split(/\r?\n/).forEach(l => { const r = parseLine(l); if (!r) return; (r.bad ? bad : ok).push(r); });
  return { ok, bad };
}
let bulkTimer = null;
function updateBulkPreview() {
  const { ok, bad } = parseBulk(ed.bulk.value);
  ed.bulkAdd.disabled = !ok.length;
  ed.bulkAdd.textContent = ok.length ? `${ok.length}개 추가` : '추가';
  if (!ok.length && !bad.length) { ed.preview.innerHTML = ''; return; }
  const shown = ok.slice(0, 6);
  ed.preview.innerHTML =
    `<div>${ok.length}개를 알아봤어요${bad.length ? `, <span class="skip">${bad.length}줄은 뜻을 찾지 못해 건너뛰어요</span>` : ''}.</div>` +
    (shown.length ? `<ul>${shown.map(r => `<li><span class="p-en" lang="en">${esc(r.en)}</span><span class="p-ko">${esc(r.ko)}</span></li>`).join('')}</ul>` : '') +
    (ok.length > shown.length ? `<div style="margin-top:4px">외 ${ok.length - shown.length}개</div>` : '') +
    (bad.length ? `<div class="skip" style="margin-top:6px">건너뛰는 줄: ${bad.slice(0, 3).map(b => esc(b.raw)).join(', ')}${bad.length > 3 ? ' …' : ''}</div>` : '');
}
function submitBulk() {
  const { ok } = parseBulk(ed.bulk.value);
  if (!ok.length) return;
  const deck = ed.deckBulk.value;
  const have = new Set(db.words.filter(w => w.deck === deck).map(w => norm(w.en) + '\u0000' + norm(w.ko)));
  let added = 0, dup = 0;
  const now = Date.now();
  ok.forEach((r, i) => {
    const key = norm(r.en) + '\u0000' + norm(r.ko);
    if (have.has(key)) { dup++; return; }
    have.add(key);
    db.words.push(newItem('word', { en: r.en, ko: r.ko, deck }, now + i));
    added++;
  });
  V('word').lastDeck = deck;
  commit(); askPersist(); closeEditor(); renderList();
  toast(`${added}개 추가했어요${dup ? ` (이미 있는 ${dup}개는 건너뜀)` : ''}`);
}

/* ───────── 학습: 설정 화면 ───────── */
function rangePool(range, k = bk()) {
  const ws = scopeItems(k);
  if (range === 'all') return ws;
  if (range === 'wrong') return ws.filter(w => w.last === 'wrong');
  return ws.filter(w => !isKnown(w));
}
function distinctAnswers(dir) {
  return new Set(db.words.map(w => norm(dir === 'en2ko' ? w.ko : w.en))).size;
}

function renderSetup(mode) {
  renderHeader();
  const k = bk(), Bk = B(), view = $('#view-' + mode), st = S();
  const ranges = [['todo', `외울 ${Bk.noun}`], ['all', '전체'], ['wrong', `틀린 ${Bk.noun}`]];
  const dirs = [['en2ko', '영단어 보고 뜻 맞히기'], ['ko2en', '뜻 보고 영단어 맞히기']];
  const counts = [[10, '10개'], [20, '20개'], [50, '50개'], [0, '전부']];
  const pool = rangePool(st.range);
  const n = st.count ? Math.min(st.count, pool.length) : pool.length;
  let blocker = '';
  if (!itemsOf().length) blocker = `먼저 ${Bk.name} 탭에서 ${Bk.noun}를 추가해 주세요.`;
  else if (!scopeItems().length) blocker = `이 ${Bk.name}에는 ${Bk.noun}가 없어요. 위에서 다른 ${Bk.name}을 골라 보세요.`;
  else if (!pool.length) blocker = st.range === 'todo' ? `이 범위의 ${Bk.noun}를 모두 외웠어요. 범위를 '전체'로 바꿔 보세요.` : '이 범위에 해당하는 것이 없어요.';
  else if (mode === 'quiz' && distinctAnswers(st.dir) < 4) blocker = '퀴즈는 보기 4개가 필요해서, 뜻이 서로 다른 단어가 4개 이상 있어야 해요.';

  const group = (name, legend, items, cur) => `
    <fieldset class="opt-group"><legend>${legend}</legend><div class="chips">
      ${items.map(([v, label]) => {
        const extra = name === 'range' ? `<span class="n">${rangePool(v).length}</span>` : '';
        return `<button type="button" class="chip" data-set="${name}" data-val="${v}" aria-pressed="${String(cur) === String(v)}">${label}${extra}</button>`;
      }).join('')}
    </div></fieldset>`;

  const lede = mode === 'quiz'
    ? '보기 네 개 중에서 맞는 뜻을 고르세요. 끝나면 틀린 단어만 모아 다시 풀 수 있어요.'
    : (k === 'word'
      ? '단어를 보고 뜻을 떠올린 다음, 빨간 시트를 걷어 확인하세요. 모른 단어는 이번 학습 안에서 다시 나와요.'
      : '문제를 보고 정답을 떠올린 다음, 빨간 시트를 걷어 정답과 설명을 확인하세요. 모른 문제는 이번 학습 안에서 다시 나와요.');
  view.innerHTML = `
    <div class="setup">
      <h1>${mode === 'card' ? (k === 'word' ? '암기 카드' : '문법 카드') : '퀴즈'}</h1>
      <p class="lede">${lede}</p>
      ${group('range', '범위', ranges, st.range)}
      ${k === 'word' ? group('dir', '방향', dirs, st.dir) : ''}
      ${group('count', '개수', counts, st.count)}
      <button type="button" class="btn primary wide" data-act="start" ${blocker ? 'disabled' : ''}>
        ${blocker ? '시작할 수 없어요' : `${n}개 시작하기`}
      </button>
      ${blocker ? `<p class="note">${blocker}</p>` : ''}
    </div>`;
}

function startSession(mode, ids) {
  const st = S(), k = bk();
  if (!ids) {
    let pool = shuffle(rangePool(st.range));
    if (st.count) pool = pool.slice(0, st.count);
    ids = pool.map(w => w.id);
  } else ids = shuffle(ids);
  if (!ids.length) return;
  session = {
    mode, book: k, dir: k === 'word' ? st.dir : 'q2a', ids: ids.slice(), queue: ids.slice(), idx: 0,
    first: new Map(), done: new Set(), revealed: false, answered: false, opts: null,
  };
  renderSession();
}
function endSession() { const m = session && session.mode; session = null; if (m) renderSetup(m); }

const qText = (w, dir) => dir === 'en2ko' ? w.en : w.ko;
const aText = (w, dir) => dir === 'en2ko' ? w.ko : w.en;
const sItem = id => itemById(id, session.book);

function sessTop(done, total) {
  const pct = total ? Math.round(done / total * 100) : 0;
  return `<div class="sess-top">
    <button type="button" class="icon-btn" data-act="quit" aria-label="학습 그만하기">${ICON.close}</button>
    <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}"><i style="width:${pct}%"></i></div>
    <span class="count">${done} / ${total}</span>
  </div>`;
}

function renderSession() {
  if (!session) return;
  const view = $('#view-' + session.mode);
  if (session.result) { renderResult(view); return; }
  if (session.mode === 'card') renderCard(view); else renderQuiz(view);
}

/* 암기 카드 */
function currentCard() {
  while (session.queue.length && !sItem(session.queue[0])) session.queue.shift(); // 지워진 항목 건너뛰기
  return session.queue.length ? sItem(session.queue[0]) : null;
}
function renderCard(view) {
  const w = currentCard();
  if (!w) { finish(); return; }
  const dir = session.dir, g = session.book === 'grammar';
  session.revealed = false;
  const question = g
    ? `<span class="q-text q-g">${esc(w.q)}</span>`
    : `<span class="q-text ${dir === 'en2ko' ? 'q-en' : 'q-ko'}" ${dir === 'en2ko' ? 'lang="en"' : ''}>${esc(qText(w, dir))}</span>${dir === 'en2ko' ? speakBtn(w.en, 'icon-btn') : ''}`;
  const answer = g
    ? `<span class="ink g-ans">${esc(w.a)}</span>${w.ex ? `<span class="g-ex">${esc(w.ex)}</span>` : ''}`
    : `${dir === 'en2ko' ? `<span class="ink">${esc(w.ko)}</span>` : `<span class="a-en" lang="en">${esc(w.en)}</span>`}${w.memo ? `<span class="memo">${esc(w.memo)}</span>` : ''}`;
  view.innerHTML = `<div class="session">
    ${sessTop(session.done.size, session.ids.length)}
    <div class="card ${g ? 'gcard' : ''}" data-act="reveal">
      <div class="card-q">${question}</div>
      <div class="card-a covered" aria-live="polite">${answer}<span class="lift-hint" aria-hidden="true">눌러서 시트 걷기</span></div>
    </div>
    <div class="sess-actions" id="cardActions">
      <button type="button" class="btn primary wide" data-act="reveal">${g ? '정답 보기' : (dir === 'en2ko' ? '뜻 보기' : '영단어 보기')}</button>
    </div>
    ${session.first.has(w.id) ? `<p class="sess-hint">아까 몰랐던 ${B(session.book).noun}예요. 한 번 더 보세요.</p>` : ''}
  </div>`;
  if (!g && S().autoSpeak && dir === 'en2ko') speak(w.en);
}
function revealCard() {
  if (!session || session.revealed) return;
  const view = $('#view-card');
  const a = $('.card-a', view); if (!a) return;
  session.revealed = true;
  a.classList.remove('covered');
  const w = currentCard();
  if (session.book === 'word' && session.dir === 'ko2en' && w) {
    const q = $('.card-q', view);
    if (TTS && !$('[data-speak]', q)) q.insertAdjacentHTML('beforeend', speakBtn(w.en, 'icon-btn'));
    if (S().autoSpeak) speak(w.en);
  }
  $('#cardActions').innerHTML = `
    <button type="button" class="btn no" data-act="no">몰랐어요</button>
    <button type="button" class="btn yes" data-act="yes">알았어요</button>`;
  $('[data-act="yes"]', view).focus({ preventScroll: true });
}
function answerCard(knew) {
  if (!session || !session.revealed) return;
  const id = session.queue.shift();
  if (!session.first.has(id)) { session.first.set(id, knew); record(session.book, id, knew); }
  if (knew) session.done.add(id);
  else { session.queue.splice(Math.min(3, session.queue.length), 0, id); buzz(30); }
  if (!session.queue.length) finish(); else renderCard($('#view-card'));
}

/* 퀴즈 (단어장만) */
function buildOptions(w, dir) {
  const right = aText(w, dir);
  const seen = new Set([norm(right)]);
  const pick = [];
  const from = list => { for (const x of list) { if (pick.length >= 3) break; const t = aText(x, dir); const key = norm(t); if (seen.has(key)) continue; seen.add(key); pick.push(t); } };
  from(shuffle(scopeItems('word').filter(x => x.id !== w.id)));
  from(shuffle(db.words.filter(x => x.id !== w.id)));
  return shuffle([right, ...pick]).map(t => ({ t, ok: norm(t) === norm(right) }));
}
function renderQuiz(view) {
  while (session.idx < session.queue.length && !sItem(session.queue[session.idx])) session.idx++;
  if (session.idx >= session.queue.length) { finish(); return; }
  const w = sItem(session.queue[session.idx]);
  const dir = session.dir;
  session.answered = false;
  session.opts = buildOptions(w, dir);
  view.innerHTML = `<div class="session">
    ${sessTop(session.idx, session.queue.length)}
    <div class="quiz-q">
      <span class="q-text ${dir === 'en2ko' ? 'q-en' : 'q-ko'}" ${dir === 'en2ko' ? 'lang="en"' : ''}>${esc(qText(w, dir))}</span>
      ${dir === 'en2ko' ? speakBtn(w.en, 'icon-btn') : ''}
    </div>
    <ol class="opts">
      ${session.opts.map((o, i) => `<li><button type="button" class="opt" data-act="pick" data-i="${i}">
        <span class="num" aria-hidden="true">${CIRCLED[i]}</span>
        <span class="t ${dir === 'en2ko' ? 'ko-t' : 'en-t'}" ${dir === 'ko2en' ? 'lang="en"' : ''}>${esc(o.t)}</span>
      </button></li>`).join('')}
    </ol>
    <div class="sess-actions"><button type="button" class="btn primary wide" data-act="next" hidden>다음 문제</button></div>
  </div>`;
  if (S().autoSpeak && dir === 'en2ko') speak(w.en);
}
function pickOption(i) {
  if (!session || session.answered) return;
  const view = $('#view-quiz');
  const o = session.opts[i]; if (!o) return;
  session.answered = true;
  const id = session.queue[session.idx];
  const w = sItem(id);
  if (!session.first.has(id)) { session.first.set(id, o.ok); record(session.book, id, o.ok); }
  const btns = $$('.opt', view);
  btns.forEach((b, j) => { b.disabled = true; if (session.opts[j].ok) b.classList.add('right'); });
  if (!o.ok) { btns[i].classList.add('wrong'); buzz(60); }
  // 빨간 펜 채점: 맞으면 동그라미, 틀리면 빗금
  const q = $('.quiz-q', view);
  q.insertAdjacentHTML('afterbegin', o.ok
    ? '<svg class="mark" viewBox="0 0 120 120" aria-hidden="true"><path class="draw" d="M62 14c-30 0-50 20-50 46s22 46 50 46 48-20 46-46S88 12 56 16"/></svg>'
    : '<svg class="mark" viewBox="0 0 120 120" aria-hidden="true"><path class="draw" d="M24 104L98 14"/></svg>');
  if (session.dir === 'ko2en' && w && TTS && !$('[data-speak]', q)) q.insertAdjacentHTML('beforeend', speakBtn(w.en, 'icon-btn'));
  const next = $('[data-act="next"]', view);
  if (o.ok) session.timer = setTimeout(nextQuestion, 750);
  else { next.hidden = false; next.focus({ preventScroll: true }); }
}
function nextQuestion() {
  if (!session || session.mode !== 'quiz') return;
  clearTimeout(session.timer);
  session.idx++;
  renderQuiz($('#view-quiz'));
}

/* 결과 */
function finish() {
  const ids = session.ids.filter(id => session.first.has(id));
  const missed = ids.filter(id => session.first.get(id) === false);
  session.result = { total: ids.length, right: ids.length - missed.length, missed };
  renderSession();
}
function renderResult(view) {
  const r = session.result, g = session.book === 'grammar', noun = B(session.book).noun;
  const missedItems = r.missed.map(sItem).filter(Boolean);
  const perfect = r.total && !r.missed.length;
  const missLabel = session.mode === 'card' ? `몰랐던 ${noun}` : `틀린 ${noun}`;
  const review = g
    ? missedItems.map(w => `<li class="r-g"><span class="r-q">${esc(w.q)}</span><span class="r-a">${esc(w.a)}</span></li>`).join('')
    : missedItems.map(w => `<li><span class="r-en" lang="en">${esc(w.en)}</span><span class="r-ko">${esc(w.ko)}</span></li>`).join('');
  view.innerHTML = `<div class="result">
    <p class="score">${r.right}<small> / ${r.total}</small></p>
    <p class="lede">${perfect
      ? (session.mode === 'card' ? '처음 본 순간에 모두 떠올렸어요.' : '모두 맞혔어요.')
      : `${r.total}개 중 ${r.right}개를 ${session.mode === 'card' ? '바로 떠올렸어요' : '맞혔어요'}.`}</p>
    ${missedItems.length ? `<h2>${missLabel} ${missedItems.length}개</h2><ul class="review">${review}</ul>` : ''}
    <div class="stack">
      ${missedItems.length ? `<button type="button" class="btn primary" data-act="retry">${missLabel}만 다시</button>` : ''}
      <button type="button" class="btn ${missedItems.length ? '' : 'primary'}" data-act="again">새로 시작하기</button>
      <button type="button" class="btn ghost" data-act="tolist">${B(session.book).name}으로</button>
    </div>
  </div>`;
}

/* ───────── 설정 ───────── */
let installEvt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (tab === 'settings') renderSettings(); });
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

function deckPanel(k) {
  const count = id => itemsOf(k).filter(w => w.deck === id).length;
  return `<div class="panel">
      ${decksOf(k).map(x => `<div class="prow">
        <div class="grow"><div class="name">${esc(x.name)}</div><div class="sub">${BOOK[k].noun} ${count(x.id)}개</div></div>
        <button type="button" class="link" data-deck-rename="${k}:${esc(x.id)}">이름 바꾸기</button>
        <button type="button" class="link danger" data-deck-del="${k}:${esc(x.id)}">삭제</button>
      </div>`).join('')}
      <button type="button" class="action" data-act="newdeck" data-book="${k}">${ICON.plus}새 ${BOOK[k].name} 만들기</button>
    </div>`;
}

function renderSettings() {
  renderHeader();
  const view = $('#view-settings');
  const hasSamples = db.words.some(isSample) || db.grammar.some(isGSample);
  view.innerHTML = `<div class="settings">
    <h2>단어장</h2>
    ${deckPanel('word')}

    <h2>문법장</h2>
    ${deckPanel('grammar')}

    <h2 id="syncHead">PC·휴대폰 동기화</h2>
    <div id="syncPanel"></div>

    <h2>학습</h2>
    <div class="panel">
      ${TTS ? `<label class="prow"><div class="grow"><div class="name">발음 자동으로 듣기</div><div class="sub">단어 카드와 퀴즈에서 영단어가 나오면 읽어 줘요</div></div>
        <span class="switch"><input type="checkbox" id="autoSpeak" ${S().autoSpeak ? 'checked' : ''}><span></span></span></label>`
        : `<div class="prow"><div class="grow"><div class="sub">이 브라우저는 발음 듣기를 지원하지 않아요.</div></div></div>`}
      <div class="prow"><div class="grow"><div class="sub">목록 왼쪽 동그라미를 누르면 '외운' 것으로 체크되고, 다시 누르면 지워져요. 카드나 퀴즈에서 연속으로 ${KNOWN_STREAK}번 맞혀도 저절로 체크돼요. 틀리면 다시 '외울' 목록으로 돌아가요.</div></div></div>
    </div>

    <h2>백업과 옮기기</h2>
    <div class="panel">
      <button type="button" class="action" data-act="export">${ICON.download}백업 파일 저장</button>
      <button type="button" class="action" data-act="import">${ICON.upload}백업 파일 불러오기</button>
      <button type="button" class="action" data-act="copyall">${ICON.copy}지금 보는 ${B().name} 글자로 복사</button>
    </div>
    <p class="small">${sync.token
      ? '동기화를 켜 둬서 단어장과 문법장이 GitHub에도 저장돼요. 그래도 가끔 백업 파일을 저장해 두면 안심이에요.'
      : '동기화를 켜지 않으면 모든 내용이 이 기기의 브라우저 안에만 저장돼요. 브라우저 데이터를 지우면 사라지니, 가끔 백업 파일을 저장해 두세요.'}</p>

    <h2>홈 화면에 설치</h2>
    <div class="panel">
      ${isStandalone() ? `<div class="howto">지금 앱으로 실행 중이에요. 인터넷이 없어도 열려요.</div>` : `
        ${installEvt ? `<button type="button" class="action" data-act="install">${ICON.install}이 기기에 설치</button>` : ''}
        <div class="howto">
          <b>안드로이드 Firefox</b>
          <ol>
            <li>Firefox 메뉴(⋮)를 여세요. 새 버전은 화면 아래쪽에 있어요.</li>
            <li><b>홈 화면에 앱 추가</b> 또는 <b>설치</b>를 누르세요. 안 보이면 메뉴의 <b>더 보기</b> 안에 있어요.</li>
            <li>홈 화면에 생긴 '단어장' 아이콘으로 열면 앱처럼 전체 화면으로 열려요.</li>
          </ol>
        </div>
        <div class="howto"><b>PC (크롬·엣지)</b>
          <ol><li>주소창 오른쪽의 <b>설치</b> 아이콘을 누르거나, 브라우저 메뉴에서 <b>앱으로 설치</b>를 고르세요.</li></ol>
        </div>
        <div class="howto"><b>아이폰</b>
          <ol><li>공유 버튼을 누르고 <b>홈 화면에 추가</b>를 고르세요.</li></ol>
        </div>`}
    </div>

    <h2>초기화</h2>
    <div class="panel">
      ${hasSamples ? `<button type="button" class="action" data-act="rmsamples">${ICON.trash}예시 단어·문제 지우기</button>` : ''}
      <button type="button" class="action" data-act="resetstats">${ICON.reset}학습 기록만 지우기</button>
      <button type="button" class="action danger" data-act="wipe">${ICON.trash}모든 내용과 기록 지우기</button>
    </div>
    <p class="ver"><img src="icon-192.png" alt="" width="56" height="56">빨간시트 단어장 ${APP_VERSION}</p>
    <p class="ver-act"><button type="button" class="link" data-act="checkupdate">업데이트 확인</button></p>
  </div>`;
  renderSyncPanel();
}

function exportBackup() {
  const d = new Date();
  const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const blob = new Blob([JSON.stringify({ ...db, app: 'redsheet-voca', exported: d.toISOString() }, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `voca-backup-${stamp}.json`;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  toast('백업 파일을 저장했어요');
}
function importBackup(file) {
  const fr = new FileReader();
  fr.onload = () => {
    let d;
    try { d = JSON.parse(fr.result); } catch (e) { toast('이 파일은 단어장 백업 파일이 아니에요'); return; }
    if (!d || !Array.isArray(d.words) || !Array.isArray(d.decks)) { toast('이 파일은 단어장 백업 파일이 아니에요'); return; }
    const inc = migrate(JSON.parse(JSON.stringify({ ...d, settings: db.settings })));
    const before = db.words.length + db.grammar.length;
    KINDS.forEach(k => applyPart(db, k, mergePart(part(db, k), part(inc, k), k)));
    db = normalize(db);
    const added = Math.max(0, db.words.length + db.grammar.length - before);
    commit(); renderSettings(); renderHeader();
    toast(added ? `${added}개를 불러왔어요` : '새로 불러올 내용이 없어요. 이미 모두 있어요.');
  };
  fr.readAsText(file);
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); }
  catch (e) {
    const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e2) { /* 무시 */ }
    ta.remove();
  }
}
async function copyAll() {
  const k = bk(), ws = scopeItems();
  if (!ws.length) { toast('복사할 내용이 없어요'); return; }
  const text = k === 'word'
    ? ws.map(w => `${w.en}\t${w.ko}`).join('\n')
    : ws.map(g => `${g.q}\n정답: ${g.a}${g.ex ? `\n설명: ${g.ex}` : ''}`).join('\n\n');
  await copyText(text);
  toast(`${B().noun} ${ws.length}개를 복사했어요`);
}

/* ───────── PC·휴대폰 동기화 (GitHub 비밀 Gist) ───────── */
const SYNC_KEY = 'redsheet-voca-sync';            // 토큰은 이 기기에만, 백업 파일에도 안 들어가요
const GIST_FILE = 'redsheet-voca-sync.json';      // 단어장 (예전 버전과 같은 형식)
const GIST_FILE_G = 'redsheet-voca-grammar.json'; // 문법장 (따로 두어서 예전 버전이 건드리지 못하게)
const GIST_DESC = '빨간시트 단어장 동기화 데이터 (지우면 동기화가 끊겨요)';
const TOKEN_URL = 'https://github.com/settings/tokens/new?scopes=gist&description=' + encodeURIComponent('빨간시트 단어장 동기화');
let sync = (() => { try { return JSON.parse(localStorage.getItem(SYNC_KEY)) || {}; } catch (e) { return {}; } })();
const saveSync = () => { try { localStorage.setItem(SYNC_KEY, JSON.stringify(sync)); } catch (e) { /* 무시 */ } };
let syncState = 'off', syncTimer = null, syncRunning = null, syncAgain = false, dirty = false;
let connecting = false, connectMsg = '';

const SYNC_ICON = {
  cloud: '<path d="M7.2 18.5h9.9a4.1 4.1 0 0 0 .7-8.15 5.6 5.6 0 0 0-10.7-1.4A4.8 4.8 0 0 0 7.2 18.5z"/>',
  idle: '<path d="M9.6 13.9l1.9 1.9 3.4-3.7"/>',
  up: '<path d="M12 16.2v-4.6M10 13.4l2-2 2 2"/>',
  off: '<path d="M4 4.5l16 15"/>',
  error: '<path d="M12 11v3.2M12 16.4v.1"/>',
};
const syncIconSVG = st => `<svg viewBox="0 0 24 24" aria-hidden="true">${SYNC_ICON.cloud}${SYNC_ICON[st === 'busy' || st === 'pending' ? 'up' : st === 'offline' ? 'off' : st === 'error' ? 'error' : 'idle']}</svg>`;

function relTime(t) {
  if (!t) return '아직 안 했어요';
  const s = (Date.now() - t) / 1000;
  if (s < 45) return '방금';
  if (s < 3600) return `${Math.round(s / 60)}분 전`;
  if (s < 86400) return `${Math.round(s / 3600)}시간 전`;
  const d = new Date(t);
  return `${d.getMonth() + 1}월 ${d.getDate()}일 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
function syncStatusText() {
  if (syncState === 'busy') return '동기화하는 중…';
  if (syncState === 'error') return sync.err || '동기화하지 못했어요.';
  if (syncState === 'offline') return '인터넷에 연결되면 동기화할게요.';
  if (syncState === 'pending') return '고친 내용을 곧 올려요.';
  return `마지막 동기화: ${relTime(sync.lastSync)}`;
}
function setSyncState(st) {
  syncState = sync.token ? st : 'off';
  const b = $('#syncBtn');
  b.hidden = syncState === 'off';
  if (b.hidden) return;
  b.className = 'sync-btn ' + syncState;
  b.innerHTML = syncIconSVG(syncState);
  const label = '동기화: ' + syncStatusText();
  b.title = label; b.setAttribute('aria-label', label);
  if (tab === 'settings') renderSyncPanel();
}
function markDirty() {
  if (!sync.token) return;
  dirty = true;
  if (syncState !== 'busy' && syncState !== 'error') setSyncState(navigator.onLine ? 'pending' : 'offline');
  scheduleSync(2500);
}
function scheduleSync(ms) {
  if (!sync.token || sync.fatal) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => { syncNow(); }, ms);
}

function syncError(e) {
  if (e && e.status === 401) return { msg: '토큰이 맞지 않거나 만료됐어요. 새 토큰을 만들어 다시 연결해 주세요.', fatal: true };
  if (e && e.scope) return { msg: "이 토큰에는 Gist 권한이 없어요. 'gist'에 체크해서 토큰을 다시 만들어 주세요.", fatal: true };
  if (e && e.rate) return { msg: 'GitHub 요청 한도를 넘었어요. 잠시 뒤에 다시 시도해 주세요.' };
  if (e && e.parse) return { msg: 'GitHub에 저장된 동기화 데이터를 읽지 못했어요. Gist 파일이 손상됐을 수 있어요.' };
  if (e && e.status) return { msg: `GitHub에서 오류가 났어요 (${e.status}). 잠시 뒤에 다시 시도해 주세요.` };
  return { msg: '인터넷에 연결되지 않아 동기화하지 못했어요.', offline: true };
}

async function gh(path, opts = {}) {
  let res;
  try {
    res = await fetch('https://api.github.com' + path, {
      method: opts.method || 'GET', cache: 'no-store',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: 'Bearer ' + sync.token,
        ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
  } catch (e) { throw { network: true }; }
  if (!res.ok) {
    const err = { status: res.status };
    if (res.status === 403 && res.headers.get('x-ratelimit-remaining') === '0') err.rate = true;
    throw err;
  }
  return res.status === 204 ? null : res.json();
}

// Gist 파일 ↔ 앱 데이터
function wordFile() {
  const p = part(db, 'word');
  return JSON.stringify({ app: 'redsheet-voca', v: 2, savedAt: new Date().toISOString(), decks: p.decks, words: p.items, delW: p.delI, delD: p.delD });
}
function grammarFile() {
  const p = part(db, 'grammar');
  return JSON.stringify({ app: 'redsheet-voca', kind: 'grammar', v: 1, savedAt: new Date().toISOString(), decks: p.decks, items: p.items, delI: p.delI, delD: p.delD });
}
function readWordFile(o) {
  if (!o || !Array.isArray(o.words) || !Array.isArray(o.decks)) throw { parse: true };
  return part(migrate({ decks: o.decks, words: o.words, delW: o.delW, delD: o.delD }), 'word');
}
function readGrammarFile(o) {
  if (!o || !Array.isArray(o.items) || !Array.isArray(o.decks)) throw { parse: true };
  return part(migrate({ decks: [], words: [], gdecks: o.decks, grammar: o.items, delG: o.delI, delGD: o.delD }), 'grammar');
}

// 내 Gist 중에서 단어장 파일을 찾고, 없으면 비밀 Gist를 새로 만들어요
async function ensureGist() {
  if (sync.gistId) return;
  try {
    let found = null;
    for (let page = 1; page <= 10 && !found; page++) {
      const list = await gh(`/gists?per_page=100&page=${page}`);
      found = list.find(g => g.files && g.files[GIST_FILE]);
      if (list.length < 100) break;
    }
    if (found) sync.gistId = found.id;
    else {
      const g = await gh('/gists', { method: 'POST', body: {
        description: GIST_DESC, public: false,
        files: { [GIST_FILE]: { content: wordFile() }, [GIST_FILE_G]: { content: grammarFile() } },
      } });
      sync.gistId = g.id;
    }
  } catch (e) {
    if (e.status === 403 && !e.rate) e.scope = true;
    if (e.status === 404 || e.status === 422) e.scope = true;
    throw e;
  }
  saveSync();
}
async function readGistFile(g, name) {
  const f = g.files && g.files[name];
  if (!f) return null;
  let text = f.content;
  if (f.truncated && f.raw_url) text = await (await fetch(f.raw_url, { cache: 'no-store' })).text();
  try { return JSON.parse(text); } catch (e) { throw { parse: true }; }
}

async function syncNow({ manual = false } = {}) {
  if (!sync.token) return false;
  if (syncRunning) { syncAgain = true; return syncRunning; }
  clearTimeout(syncTimer);
  if (!navigator.onLine) { setSyncState('offline'); if (manual) toast('인터넷에 연결되면 동기화할게요'); return false; }
  setSyncState('busy');
  let ok = false;
  syncRunning = (async () => {
    try {
      await ensureGist();
      let rw = null, rg = null;
      try {
        const g = await gh('/gists/' + sync.gistId);
        const ow = await readGistFile(g, GIST_FILE), og = await readGistFile(g, GIST_FILE_G);
        rw = ow ? readWordFile(ow) : null;
        rg = og ? readGrammarFile(og) : null;
      } catch (e) {
        if (e.status !== 404) throw e;
        sync.gistId = null; saveSync(); // Gist가 지워졌으면 새로 만들기
        await ensureGist();
      }
      dirty = false;
      const bw = JSON.stringify(part(db, 'word')), bg = JSON.stringify(part(db, 'grammar'));
      if (rw) applyPart(db, 'word', mergePart(part(db, 'word'), rw, 'word'));
      if (rg) applyPart(db, 'grammar', mergePart(part(db, 'grammar'), rg, 'grammar'));
      if (rw || rg) { db = normalize(db); save(); }
      const aw = JSON.stringify(part(db, 'word')), ag = JSON.stringify(part(db, 'grammar'));
      const files = {};
      if (aw !== (rw && JSON.stringify(rw))) files[GIST_FILE] = { content: wordFile() };
      if (ag !== (rg && JSON.stringify(rg))) files[GIST_FILE_G] = { content: grammarFile() };
      if (Object.keys(files).length) await gh('/gists/' + sync.gistId, { method: 'PATCH', body: { files } });
      sync.lastSync = Date.now(); sync.err = null; sync.fatal = false; saveSync();
      ok = true;
      setSyncState(dirty ? 'pending' : 'idle');
      const changed = bw !== aw || bg !== ag;
      if (changed) afterRemoteChange();
      if (manual) toast(changed ? '다른 기기에서 바뀐 내용을 받아왔어요' : '동기화했어요');
    } catch (e) {
      const info = syncError(e);
      sync.err = info.offline ? null : info.msg;
      sync.fatal = !!info.fatal;
      saveSync();
      setSyncState(info.offline ? 'offline' : 'error');
      if (manual) toast(info.msg);
    } finally {
      syncRunning = null;
      if (ok && (syncAgain || dirty)) scheduleSync(800);
      syncAgain = false;
    }
    return ok;
  })();
  return syncRunning;
}

// 다른 기기에서 받아온 내용을 화면에 반영 (지금 하고 있는 일은 방해하지 않게)
function afterRemoteChange() {
  renderHeader();
  if (tab === 'list') { if (ed.dlg.open) listStale = true; else renderList(); }
  else if ((tab === 'card' || tab === 'quiz') && !session) renderSetup(tab);
  else if (tab === 'settings') {
    const a = document.activeElement;
    if (!(a && a.closest && a.closest('#view-settings input'))) renderSettings();
  }
}

async function connectSync(token) {
  token = String(token || '').trim();
  if (!token) { connectMsg = '토큰을 붙여넣어 주세요.'; renderSyncPanel(); return; }
  if (!navigator.onLine) { connectMsg = '인터넷에 연결된 상태에서 연결해 주세요.'; renderSyncPanel(); return; }
  const prev = sync;
  sync = { token };
  connecting = true; connectMsg = ''; renderSyncPanel();
  try {
    const u = await gh('/user');
    sync.login = u.login;
    await ensureGist();
    saveSync();
    connecting = false;
    const ok = await syncNow();
    toast(ok ? `@${sync.login} 계정으로 동기화를 켰어요` : '연결은 됐지만 아직 동기화하지 못했어요');
  } catch (e) {
    sync = prev && prev.token ? prev : {};
    saveSync();
    connectMsg = syncError(e).msg;
  } finally {
    connecting = false;
    setSyncState(sync.token ? (sync.err ? 'error' : syncState === 'busy' ? 'idle' : syncState) : 'off');
    if (tab === 'settings') renderSettings();
  }
}
function disconnectSync() {
  if (!confirm('이 기기의 동기화를 끌까요?\n이 기기에 있는 내용은 그대로 남고, GitHub에 저장된 데이터도 지워지지 않아요.')) return;
  clearTimeout(syncTimer);
  sync = {}; saveSync(); dirty = false; connectMsg = '';
  setSyncState('off');
  renderSettings();
  toast('이 기기의 동기화를 껐어요');
}

function renderSyncPanel() {
  const el = $('#syncPanel'); if (!el) return;
  if (!sync.token || connecting) {
    el.innerHTML = `
      <div class="panel">
        <div class="howto">
          <p class="lead-in">PC와 휴대폰에 같은 GitHub 토큰을 넣으면, 어느 쪽에서 고쳐도 단어장·문법장과 학습 기록이 서로 맞춰져요. 데이터는 내 GitHub 계정의 비밀 Gist에 저장돼요.</p>
          <ol>
            <li><a href="${TOKEN_URL}" target="_blank" rel="noopener">GitHub 토큰 만들기</a>를 여세요. <b>gist</b>만 체크된 채로 열려요.</li>
            <li><b>Expiration</b>(만료 기간)을 고르세요. <b>No expiration</b>처럼 길게 잡으면 다시 만들 일이 없어요.</li>
            <li>맨 아래 <b>Generate token</b>을 누르고, <b>ghp_</b>로 시작하는 토큰을 복사해 아래에 붙여넣으세요.</li>
          </ol>
        </div>
        <form class="token-row" id="tokenForm">
          <input id="tokenInput" type="password" placeholder="ghp_로 시작하는 토큰" autocomplete="off" autocapitalize="none" spellcheck="false" aria-label="GitHub 토큰" ${connecting ? 'disabled' : ''}>
          <button type="submit" class="btn primary" ${connecting ? 'disabled' : ''}>${connecting ? '연결 중…' : '연결'}</button>
        </form>
        ${connectMsg ? `<p class="sync-err" role="alert">${esc(connectMsg)}</p>` : ''}
      </div>
      <p class="small">토큰은 이 기기에만 저장되고, Gist 말고는 GitHub 계정에 손댈 수 없어요. GitHub은 토큰을 다시 보여 주지 않으니, 다른 기기에 넣을 때까지 잘 보관해 두세요.</p>`;
    return;
  }
  el.innerHTML = `
    <div class="panel">
      <div class="prow">
        <span class="sync-dot ${syncState}">${syncIconSVG(syncState)}</span>
        <div class="grow"><div class="name">GitHub @${esc(sync.login || '')}</div>
          <div class="sub ${syncState === 'error' ? 'err' : ''}">${esc(syncStatusText())}</div></div>
        <button type="button" class="link" data-act="syncnow" ${syncState === 'busy' ? 'disabled' : ''}>지금 동기화</button>
      </div>
      <button type="button" class="action" data-act="copytoken">${ICON.copy}다른 기기에 넣을 토큰 복사</button>
      <button type="button" class="action danger" data-act="disconnect">${ICON.unlink}이 기기의 동기화 끄기</button>
    </div>
    <p class="small">${sync.fatal
      ? "'이 기기의 동기화 끄기'를 누른 뒤, 새 토큰으로 다시 연결해 주세요."
      : '다른 기기에서 같은 토큰으로 연결하면 양쪽 내용이 합쳐져요. 앱을 열 때와 고친 뒤 몇 초 안에 알아서 맞춰지고, 인터넷이 없을 때 고친 것도 나중에 올라가요.'}</p>`;
}

/* ───────── 이벤트 연결 ───────── */
$('#deckSelect').addEventListener('change', e => {
  const v = e.target.value;
  if (v === '__new') {
    const x = newDeck();
    V().deck = x ? x.id : V().deck;
  } else V().deck = v;
  save(); revealed.clear();
  if (session) session = null;
  setTab(tab);
});
$('#bookSwitch').addEventListener('click', e => {
  const b = e.target.closest('[data-book]'); if (b) switchBook(b.dataset.book);
});

let searchTimer = null;
$('#search').addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => renderList({ bodyOnly: true }), 140);
});
$('#sortBtn').addEventListener('click', e => {
  e.stopPropagation();
  if ($('#sortMenu').hidden) openSortMenu(); else closeSortMenu();
});
$('#sortMenu').addEventListener('click', e => {
  const b = e.target.closest('[data-sort]'); if (b) pickSort(b.dataset.sort);
});
$('#sortMenu').addEventListener('keydown', e => {
  const items = $$('#sortMenu button'), i = items.indexOf(document.activeElement);
  if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
  else if (e.key === 'Escape') { closeSortMenu(); $('#sortBtn').focus(); }
});
document.addEventListener('pointerdown', e => { if (!e.target.closest('.sort-wrap')) closeSortMenu(); });
$('#sheetToggle').addEventListener('click', toggleSheet);
$('#filters').addEventListener('click', e => {
  const b = e.target.closest('[data-filter]'); if (!b) return;
  V().filter = b.dataset.filter; save(); renderList({ bodyOnly: true });
});

$('#wordList').addEventListener('click', e => {
  const sp = e.target.closest('[data-speak]'); if (sp) { speak(sp.dataset.speak); return; }
  const li = e.target.closest('#wordList > li'); if (!li) return;
  if (e.target.closest('[data-tick]')) { toggleKnown(li); return; }
  if (e.target.closest('[data-edit]')) { openEditor({ id: li.dataset.id }); return; }
  if (e.target.closest('[data-flip]')) flipRow(li);
});
$('#listEmpty').addEventListener('click', e => {
  const b = e.target.closest('[data-empty]'); if (!b) return;
  const v = b.dataset.empty;
  if (v === 'sample') addSamples('word');
  else if (v === 'gsample') addSamples('grammar');
  else openEditor({ pane: v });
});
$('#fab').addEventListener('click', () => openEditor());

$$('.tabs button').forEach(b => b.addEventListener('click', () => setTab(b.dataset.tab)));

// 편집 시트
ed.form.addEventListener('submit', e => {
  e.preventDefault();
  if (!$('#paneSingle').hidden) submitSingle();
  else if (!$('#paneGrammar').hidden) submitGrammar();
});
ed.en.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); ed.ko.focus(); } });
ed.ko.addEventListener('keydown', e => { if (e.key === 'Enter' && e.isComposing) e.preventDefault(); });
ed.gA.addEventListener('keydown', e => { if (e.key === 'Enter' && e.isComposing) e.preventDefault(); });
[ed.gQ, ed.gEx].forEach(t => t.addEventListener('keydown', e => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.isComposing) { e.preventDefault(); submitGrammar(); }
}));
ed.del.addEventListener('click', deleteEditing);
ed.gDel.addEventListener('click', deleteEditing);
ed.bulk.addEventListener('input', () => { clearTimeout(bulkTimer); bulkTimer = setTimeout(updateBulkPreview, 120); });
ed.bulkAdd.addEventListener('click', submitBulk);
ed.seg.addEventListener('click', e => { const b = e.target.closest('[data-pane]'); if (b) { setPane(b.dataset.pane); (b.dataset.pane === 'bulk' ? ed.bulk : ed.en).focus(); } });
ed.dlg.addEventListener('click', e => { if (e.target === ed.dlg || e.target.closest('[data-close]')) closeEditor(); });
ed.dlg.addEventListener('close', onEditorClosed);
[ed.en, ed.ko].forEach(i => i.addEventListener('input', () => { i.classList.remove('bad'); if (ed.msg.classList.contains('err')) setMsg(ed.msg, ''); }));
[ed.gQ, ed.gA].forEach(i => i.addEventListener('input', () => { i.classList.remove('bad'); if (ed.gMsg.classList.contains('err')) setMsg(ed.gMsg, ''); }));

// 학습 화면들 (카드 / 퀴즈)
['card', 'quiz'].forEach(mode => {
  $('#view-' + mode).addEventListener('click', e => {
    const sp = e.target.closest('[data-speak]'); if (sp) { e.stopPropagation(); speak(sp.dataset.speak); return; }
    const set = e.target.closest('[data-set]');
    if (set) {
      const key = set.dataset.set; let v = set.dataset.val;
      if (key === 'count') v = +v;
      S()[key] = v; save(); renderSetup(mode); return;
    }
    const a = e.target.closest('[data-act]'); if (!a) return;
    switch (a.dataset.act) {
      case 'start': startSession(mode); break;
      case 'quit': if (!session || session.result || confirm('학습을 그만할까요? 지금까지 답한 기록은 남아요.')) endSession(); break;
      case 'reveal': if (session && session.revealed) return; revealCard(); break;
      case 'yes': answerCard(true); break;
      case 'no': answerCard(false); break;
      case 'pick': pickOption(+a.dataset.i); break;
      case 'next': nextQuestion(); break;
      case 'retry': startSession(mode, session.result.missed.filter(id => sItem(id))); break;
      case 'again': endSession(); break;
      case 'tolist': session = null; setTab('list'); break;
    }
  });
});

// 키보드 (PC·태블릿)
document.addEventListener('keydown', e => {
  if (!session || session.result || ed.dlg.open) return;
  if (e.target.closest && e.target.closest('input, textarea, select')) return;
  if (session.mode === 'card' && tab === 'card') {
    if (!session.revealed && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); revealCard(); }
    else if (session.revealed && (e.key === 'ArrowRight' || e.key === 'k')) answerCard(true);
    else if (session.revealed && (e.key === 'ArrowLeft' || e.key === 'j')) answerCard(false);
  } else if (session.mode === 'quiz' && tab === 'quiz') {
    if (/^[1-4]$/.test(e.key)) pickOption(+e.key - 1);
    else if (session.answered && e.key === 'Enter') { e.preventDefault(); nextQuestion(); }
  }
});

// 설정
$('#view-settings').addEventListener('click', e => {
  const ren = e.target.closest('[data-deck-rename]');
  if (ren) {
    const [k, id] = ren.dataset.deckRename.split(/:(.*)/s);
    const x = deckById(id, k); if (!x) return;
    const name = (prompt(`${BOOK[k].name} 이름`, x.name) || '').trim();
    if (name && name !== x.name) { x.name = name.slice(0, 40); x.updated = Date.now(); commit(); renderSettings(); }
    return;
  }
  const del = e.target.closest('[data-deck-del]');
  if (del) {
    const [k, id] = del.dataset.deckDel.split(/:(.*)/s);
    const Bk = BOOK[k], x = deckById(id, k); if (!x) return;
    if (decksOf(k).length === 1) { toast(`${Bk.name}은 하나 이상 있어야 해요`); return; }
    const n = itemsOf(k).filter(w => w.deck === x.id).length;
    if (!confirm(n ? `'${x.name}'과(와) 안에 있는 ${Bk.noun} ${n}개를 지울까요?\n지운 뒤에는 되돌릴 수 없어요.` : `'${x.name}'을(를) 지울까요?`)) return;
    const now = Date.now();
    itemsOf(k).filter(w => w.deck === x.id).forEach(w => { db[Bk.delI][w.id] = now; });
    db[Bk.delD][x.id] = now;
    db[Bk.decks] = decksOf(k).filter(d => d.id !== x.id);
    db[Bk.items] = itemsOf(k).filter(w => w.deck !== x.id);
    if (V(k).deck === x.id) V(k).deck = 'all';
    commit(); renderSettings(); toast(`'${x.name}'을(를) 지웠어요`);
    return;
  }
  const a = e.target.closest('[data-act]'); if (!a) return;
  switch (a.dataset.act) {
    case 'newdeck': { const k = a.dataset.book || bk(); const x = newDeck(k); if (x) { renderSettings(); toast(`'${x.name}'을(를) 만들었어요`); } break; }
    case 'export': exportBackup(); break;
    case 'syncnow': syncNow({ manual: true }); break;
    case 'checkupdate': checkUpdate(); break;
    case 'disconnect': disconnectSync(); break;
    case 'copytoken': copyText(sync.token || '').then(() => toast('토큰을 복사했어요. 내 기기에만 붙여넣으세요.')); break;
    case 'import': $('#importFile').click(); break;
    case 'copyall': copyAll(); break;
    case 'install': if (installEvt) { installEvt.prompt(); installEvt.userChoice.finally(() => { installEvt = null; renderSettings(); }); } break;
    case 'rmsamples': {
      const now = Date.now();
      const gw = db.words.filter(isSample), gg = db.grammar.filter(isGSample);
      gw.forEach(w => { db.delW[w.id] = now; });
      gg.forEach(g => { db.delG[g.id] = now; });
      db.words = db.words.filter(w => !isSample(w));
      db.grammar = db.grammar.filter(g => !isGSample(g));
      commit(); renderSettings(); toast(`예시 ${gw.length + gg.length}개를 지웠어요`); break;
    }
    case 'resetstats':
      if (!confirm('맞힌 횟수, 외운 표시 같은 학습 기록을 단어장과 문법장 모두 지울까요? 내용은 그대로 남아요.')) return;
      { const now = Date.now(); [...db.words, ...db.grammar].forEach(w => { w.right = 0; w.wrong = 0; w.streak = 0; w.last = null; w.studied = now; }); }
      commit(); renderSettings(); toast('학습 기록을 지웠어요'); break;
    case 'wipe': {
      const total = db.words.length + db.grammar.length;
      if (!confirm(`단어장과 문법장의 ${total}개와 모든 학습 기록을 지울까요?${sync.token ? '\n동기화된 다른 기기에서도 지워져요.' : ''}\n지운 뒤에는 되돌릴 수 없어요. 먼저 백업 파일을 저장해 두는 걸 권해요.`)) return;
      const now = Date.now(), fresh = freshDB();
      for (const k of KINDS) {
        const Bk = BOOK[k];
        Object.assign(fresh[Bk.delI], db[Bk.delI], Object.fromEntries(itemsOf(k).map(w => [w.id, now])));
        Object.assign(fresh[Bk.delD], db[Bk.delD], Object.fromEntries(decksOf(k).map(x => [x.id, now])));
        fresh[Bk.decks][0].updated = now + 1; // 지움 표시보다 새 기본 공책이 나중
      }
      fresh.settings.book = bk();
      db = fresh;
      commit(); session = null; revealed.clear(); renderSettings(); toast('모두 지웠어요'); break;
    }
  }
});
$('#view-settings').addEventListener('change', e => {
  if (e.target.id === 'autoSpeak') { S().autoSpeak = e.target.checked; save(); if (e.target.checked) speak('Hello'); }
});
$('#view-settings').addEventListener('submit', e => {
  if (e.target.id !== 'tokenForm') return;
  e.preventDefault();
  connectSync($('#tokenInput').value);
});
$('#importFile').addEventListener('change', e => { const f = e.target.files && e.target.files[0]; if (f) importBackup(f); e.target.value = ''; });

// 다른 탭에서 바뀐 내용 반영
window.addEventListener('storage', e => {
  if (e.key === KEY) { db = load(); afterRemoteChange(); }
  if (e.key === SYNC_KEY) { try { sync = JSON.parse(e.newValue) || {}; } catch (er) { sync = {}; } setSyncState(sync.token ? 'idle' : 'off'); }
});

// 자동 동기화: 앱을 다시 볼 때, 인터넷이 다시 될 때, 앱을 닫기 전
document.addEventListener('visibilitychange', () => {
  if (!sync.token) return;
  if (document.visibilityState === 'visible') { if (dirty || Date.now() - (sync.lastSync || 0) > 15000) syncNow(); }
  else if (dirty) syncNow();
});
window.addEventListener('online', () => { if (sync.token) syncNow(); });
window.addEventListener('offline', () => { if (sync.token) setSyncState('offline'); });
$('#syncBtn').addEventListener('click', () => {
  if (syncState === 'error') { setTab('settings'); setTimeout(() => $('#syncHead') && $('#syncHead').scrollIntoView({ block: 'start' }), 50); }
  else syncNow({ manual: true });
});
setInterval(() => { if (sync.token && syncState === 'idle') setSyncState('idle'); }, 30000); // '몇 분 전' 갱신

/* ───────── 시작 ───────── */
setTab('list');
setSyncState(sync.token ? (sync.fatal ? 'error' : 'idle') : 'off');
if (sync.token && !sync.fatal) syncNow();

/* ───────── 새 버전 받기 ───────── */
let swReg = null;
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
      .then(r => { swReg = r; })
      .catch(() => { /* 미리보기 등에서는 무시 */ });
  });
  // 앱을 다시 볼 때마다 새 버전이 있는지 확인
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && swReg) swReg.update().catch(() => {});
  });
}
// 서버의 버전을 직접 확인하고, 다르면 저장해 둔 앱 파일만 지우고 다시 열기 (내용은 그대로)
async function checkUpdate() {
  let latest = null;
  try {
    const txt = await (await fetch('sw.js?check=' + Date.now(), { cache: 'no-store' })).text();
    const m = txt.match(/VERSION\s*=\s*'v([\d.]+)'/);
    latest = m ? m[1] : null;
  } catch (e) { toast('인터넷에 연결된 상태에서 다시 눌러 주세요'); return; }
  if (!latest) { toast('서버에서 버전을 확인하지 못했어요'); return; }
  if (latest === APP_VERSION) { toast(`지금이 최신 버전이에요 (${APP_VERSION})`); return; }
  toast(`새 버전 ${latest}로 바꿀게요`);
  try {
    if (dirty && sync.token) await syncNow();
    if (swReg) await swReg.update().catch(() => {});
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('redsheet-voca-')).map(k => caches.delete(k)));
  } catch (e) { /* 무시 */ }
  setTimeout(() => location.reload(), 700);
}
