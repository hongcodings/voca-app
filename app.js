'use strict';
/* 빨간시트 단어장 — 데이터는 이 기기 브라우저(localStorage)에 저장되고,
   동기화를 켜면 내 GitHub 계정의 비밀 Gist와 서로 맞춰집니다. */

const APP_VERSION = '1.2.1';
const KEY = 'redsheet-voca-v1';
const KNOWN_STREAK = 3; // 연속으로 이만큼 맞히면 '외운 단어'
const DEFAULT_ID = 'default'; // 기본 단어장은 모든 기기에서 같은 아이디
const DEFAULT_NAME = '기본 단어장';

/* ───────── 작은 도구 ───────── */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const norm = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
const shuffle = arr => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { /* 무시 */ } };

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
};
const CIRCLED = ['①', '②', '③', '④'];

/* ───────── 저장소 ───────── */
// 단어: updated = 내용(영단어·뜻·메모·단어장)을 고친 시각, studied = 학습 기록이 바뀐 시각
// 기기끼리 합칠 때 각각 더 최근 것을 택해요. delW / delD 는 지운 단어·단어장의 '지움 표시'.
const byCreated = (a, b) => (a.created - b.created) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
function freshDB() {
  return {
    v: 2,
    decks: [{ id: DEFAULT_ID, name: DEFAULT_NAME, created: Date.now(), updated: 0 }],
    words: [],
    delW: {}, delD: {},
    settings: {
      deck: 'all', lastDeck: null, hide: true, sort: 'old', filter: 'all',
      autoSpeak: false, range: 'todo', dir: 'en2ko', count: 20,
    },
  };
}
function migrate(d) {
  if (!d || !Array.isArray(d.decks) || !Array.isArray(d.words)) return freshDB();
  const out = { v: 2 };
  out.settings = Object.assign(freshDB().settings, d.settings || {});
  const tomb = o => {
    const r = {};
    if (o && typeof o === 'object') for (const [k, t] of Object.entries(o)) if (+t > 0) r[k] = +t;
    return r;
  };
  out.delW = tomb(d.delW); out.delD = tomb(d.delD);
  out.decks = d.decks.filter(k => k && k.id).map(k => ({
    id: String(k.id), name: String(k.name || '단어장').slice(0, 40), created: +k.created || 1,
    updated: k.updated != null ? (+k.updated || 0) : (k.name === DEFAULT_NAME ? 0 : (+k.created || 1)),
  }));
  const words = d.words.filter(w => w && w.en && w.ko).map(w => {
    const right = w.right | 0, wrong = w.wrong | 0;
    return {
      id: String(w.id || uid()), deck: String(w.deck || ''),
      en: String(w.en), ko: String(w.ko), memo: String(w.memo || ''),
      created: +w.created || 1, updated: +w.updated || +w.created || 1,
      right, wrong, streak: w.streak | 0,
      last: w.last === 'right' || w.last === 'wrong' ? w.last : null,
      studied: +w.studied || ((right + wrong) ? (+w.created || 1) : 0),
    };
  });
  // 예전 버전의 기본 단어장(무작위 아이디)을 모든 기기가 같은 아이디로 맞추기
  if (!out.decks.some(k => k.id === DEFAULT_ID)) {
    const k = out.decks.filter(x => x.name === DEFAULT_NAME).sort(byCreated)[0];
    if (k) {
      const old = k.id; k.id = DEFAULT_ID;
      words.forEach(w => { if (w.deck === old) w.deck = DEFAULT_ID; });
      if (out.settings.deck === old) out.settings.deck = DEFAULT_ID;
      if (out.settings.lastDeck === old) out.settings.lastDeck = DEFAULT_ID;
    }
  }
  out.words = words;
  return normalize(out);
}
function normalize(d) {
  // 지움 표시가 더 최근이면 지운 것으로
  d.words = d.words.filter(w => !(d.delW[w.id] >= w.updated));
  d.decks = d.decks.filter(k => !(d.delD[k.id] >= k.updated));
  // 같은 아이디 중복 정리
  const seenW = new Set(); d.words = d.words.filter(w => !seenW.has(w.id) && seenW.add(w.id));
  const seenD = new Set(); d.decks = d.decks.filter(k => !seenD.has(k.id) && seenD.add(k.id));
  d.decks.sort(byCreated);
  // 손대지 않은 빈 기본 단어장은 다른 단어장이 있으면 숨기기 (기기마다 생긴 기본 단어장이 겹치지 않게)
  const used = new Set(d.words.map(w => w.deck));
  if (d.decks.length > 1) d.decks = d.decks.filter(k => !(k.id === DEFAULT_ID && k.updated === 0 && !used.has(k.id)));
  if (!d.decks.length) d.decks.push({ id: DEFAULT_ID, name: DEFAULT_NAME, created: Date.now(), updated: Date.now() });
  const ids = new Set(d.decks.map(k => k.id));
  d.words.forEach(w => { if (!ids.has(w.deck)) w.deck = d.decks[0].id; });
  d.words.sort(byCreated);
  // 1년도 더 된 지움 표시는 정리
  const cutoff = Date.now() - 400 * 864e5;
  for (const m of [d.delW, d.delD]) for (const k of Object.keys(m)) if (m[k] < cutoff) delete m[k];
  if (d.settings.deck !== 'all' && !ids.has(d.settings.deck)) d.settings.deck = 'all';
  if (d.settings.lastDeck && !ids.has(d.settings.lastDeck)) d.settings.lastDeck = null;
  return d;
}
// 기기끼리 주고받는 부분만 (설정 제외), 항상 같은 순서로
function syncPart(d) {
  const sortObj = o => Object.fromEntries(Object.keys(o).sort().map(k => [k, o[k]]));
  return {
    decks: d.decks.map(k => ({ id: k.id, name: k.name, created: k.created, updated: k.updated })).sort(byCreated),
    words: d.words.map(w => ({
      id: w.id, deck: w.deck, en: w.en, ko: w.ko, memo: w.memo, created: w.created, updated: w.updated,
      right: w.right, wrong: w.wrong, streak: w.streak, last: w.last, studied: w.studied,
    })).sort(byCreated),
    delW: sortObj(d.delW), delD: sortObj(d.delD),
  };
}
const CONTENT_F = ['deck', 'en', 'ko', 'memo', 'updated'];
const STATS_F = ['right', 'wrong', 'streak', 'last', 'studied'];
const DECK_F = ['name', 'updated'];
function newer(x, y, ts, fields) {
  const tx = x[ts] || 0, ty = y[ts] || 0;
  if (tx !== ty) return ty > tx ? y : x;
  return JSON.stringify(fields.map(f => y[f])) > JSON.stringify(fields.map(f => x[f])) ? y : x; // 동점이면 어느 기기에서나 같은 쪽
}
function mergeData(a, b) {
  const delW = { ...a.delW }, delD = { ...a.delD };
  for (const [k, t] of Object.entries(b.delW || {})) delW[k] = Math.max(delW[k] || 0, t);
  for (const [k, t] of Object.entries(b.delD || {})) delD[k] = Math.max(delD[k] || 0, t);
  const wm = new Map();
  for (const w of [...a.words, ...b.words]) {
    const cur = wm.get(w.id);
    if (!cur) { wm.set(w.id, { ...w }); continue; }
    const c = newer(cur, w, 'updated', CONTENT_F), st = newer(cur, w, 'studied', STATS_F);
    const m = { ...cur, created: Math.min(cur.created, w.created) };
    CONTENT_F.forEach(f => { m[f] = c[f]; });
    STATS_F.forEach(f => { m[f] = st[f]; });
    wm.set(w.id, m);
  }
  const dm = new Map();
  for (const k of [...a.decks, ...b.decks]) {
    const cur = dm.get(k.id);
    if (!cur) { dm.set(k.id, { ...k }); continue; }
    const n = newer(cur, k, 'updated', DECK_F);
    dm.set(k.id, { ...cur, name: n.name, updated: n.updated, created: Math.min(cur.created, k.created) });
  }
  return { decks: [...dm.values()], words: [...wm.values()], delW, delD };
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
// 단어·단어장·학습 기록이 바뀔 때: 저장하고 다른 기기에도 보내기
function commit() {
  save();
  markDirty();
}
let persistAsked = false;
function askPersist() {
  if (persistAsked) return; persistAsked = true;
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) { /* 무시 */ }
}

/* ───────── 데이터 도우미 ───────── */
const deckById = id => db.decks.find(k => k.id === id);
const wordById = id => db.words.find(w => w.id === id);
const scopeWords = () => S().deck === 'all' ? db.words : db.words.filter(w => w.deck === S().deck);
const status = w => (w.right + w.wrong === 0) ? 'new' : (w.streak >= KNOWN_STREAK ? 'known' : 'learning');
const isKnown = w => status(w) === 'known';
const defaultDeckId = () => (S().deck !== 'all' && deckById(S().deck)) ? S().deck
  : (deckById(S().lastDeck) ? S().lastDeck : db.decks[0].id);

const FILTERS = [
  { id: 'all', label: '전체', test: () => true },
  { id: 'todo', label: '외울 단어', test: w => !isKnown(w) },
  { id: 'known', label: '외운 단어', test: isKnown },
  { id: 'wrong', label: '틀린 단어', test: w => w.last === 'wrong' },
];
const filterTest = id => (FILTERS.find(f => f.id === id) || FILTERS[0]).test;

function record(id, ok) {
  const w = wordById(id); if (!w) return;
  if (ok) { w.right++; w.streak++; w.last = 'right'; }
  else { w.wrong++; w.streak = 0; w.last = 'wrong'; }
  w.studied = Date.now();
  commit();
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

/* ───────── 탭 ───────── */
let tab = 'list';
function setTab(t) {
  tab = t;
  $$('.tabs button').forEach(b => { if (b.dataset.tab === t) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  ['list', 'card', 'quiz', 'settings'].forEach(v => { $('#view-' + v).hidden = v !== t; });
  $('#fab').hidden = t !== 'list' || db.words.length === 0;
  if (t === 'list') renderList();
  if (t === 'card' || t === 'quiz') { if (!session || session.mode !== t) renderSetup(t); else renderSession(); }
  if (t === 'settings') renderSettings();
  window.scrollTo(0, 0);
}

/* ───────── 상단 ───────── */
function renderHeader() {
  const sel = $('#deckSelect');
  sel.innerHTML =
    `<option value="all">모든 단어장</option>` +
    db.decks.map(k => `<option value="${esc(k.id)}">${esc(k.name)}</option>`).join('') +
    `<option value="__new">+ 새 단어장 만들기</option>`;
  sel.value = S().deck;
  $('#deckName').textContent = S().deck === 'all' ? '모든 단어장' : (deckById(S().deck)?.name || '모든 단어장');
  const ws = scopeWords();
  const known = ws.filter(isKnown).length;
  $('#tally').innerHTML = ws.length
    ? `단어 <b>${ws.length}</b>개 중 <b>${known}</b>개 외움`
    : (db.decks.length > 1 && S().deck === 'all' ? `단어장 ${db.decks.length}개` : '아직 단어가 없어요');
}

function newDeck() {
  const name = (prompt('새 단어장 이름', `단어장 ${db.decks.length + 1}`) || '').trim();
  if (!name) return null;
  const k = { id: uid(), name: name.slice(0, 40), created: Date.now(), updated: Date.now() };
  db.decks.push(k); commit();
  return k;
}

/* ───────── 단어 목록 ───────── */
const revealed = new Set();
let shuffleOrder = null;

function visibleWords() {
  const q = norm($('#search').value);
  let ws = scopeWords().filter(filterTest(S().filter));
  if (q) ws = ws.filter(w => norm(w.en).includes(q) || norm(w.ko).includes(q) || norm(w.memo).includes(q));
  const sort = S().sort;
  if (sort === 'new') ws = ws.slice().sort((a, b) => b.created - a.created);
  else if (sort === 'abc') ws = ws.slice().sort((a, b) => a.en.localeCompare(b.en, 'en', { sensitivity: 'base' }));
  else if (sort === 'shuffle') {
    if (!shuffleOrder) shuffleOrder = new Map(shuffle(db.words.map(w => w.id)).map((id, i) => [id, i]));
    ws = ws.slice().sort((a, b) => (shuffleOrder.get(a.id) ?? 1e9) - (shuffleOrder.get(b.id) ?? 1e9));
  } else ws = ws.slice().sort((a, b) => a.created - b.created);
  return ws;
}

function rowHTML(w) {
  const covered = S().hide && !revealed.has(w.id);
  const st = status(w);
  const cls = ['row', covered ? 'covered' : '', st === 'known' ? 'known' : '', w.last === 'wrong' ? 'missed' : ''].join(' ');
  return `<li class="${cls}" data-id="${esc(w.id)}">
    <div class="head">
      <button type="button" class="en" lang="en" data-edit aria-label="${esc(w.en)} 고치기"><span class="w">${esc(w.en)}</span></button>
      ${speakBtn(w.en)}
    </div>
    <button type="button" class="ko" data-flip aria-label="${covered ? esc(w.en) + ' 뜻 보기' : esc(w.ko)}">
      <span class="ink">${esc(w.ko)}</span>${w.memo ? `<span class="memo">${esc(w.memo)}</span>` : ''}
    </button>
  </li>`;
}

function renderFilters() {
  const ws = scopeWords();
  $('#filters').innerHTML = FILTERS.map(f => {
    const n = ws.filter(f.test).length;
    if (f.id === 'wrong' && !n && S().filter !== 'wrong') return '';
    return `<button type="button" class="chip" data-filter="${f.id}" aria-pressed="${S().filter === f.id}">${f.label}<span class="n">${n}</span></button>`;
  }).join('');
}

function renderList() {
  renderHeader();
  $('#listHint').hidden = true;
  const list = $('#wordList'), empty = $('#listEmpty');
  const tools = [$('.tools'), $('.filter-row')];
  $('#sort').value = S().sort;
  $('#sortBtn').classList.toggle('on', S().sort !== 'old');
  $('#sortBtn').title = '정렬: ' + $('#sort').selectedOptions[0].text;
  updateSheetToggle();

  if (!db.words.length || !scopeWords().length) {
    list.innerHTML = '';
    tools.forEach(t => t.hidden = true);
    empty.hidden = false;
    const deckName = S().deck !== 'all' ? deckById(S().deck)?.name : '';
    empty.innerHTML = `
      <h2>${deckName ? `'${esc(deckName)}'에 단어가 없어요` : '첫 단어를 적어 볼까요?'}</h2>
      <p>영단어와 뜻을 직접 적으면, 뜻을 빨간 시트로 가리고 외울 수 있어요.</p>
      <div class="stack">
        <button type="button" class="btn primary" data-empty="single">단어 추가</button>
        <button type="button" class="btn" data-empty="bulk">여러 개 한꺼번에 붙여넣기</button>
        ${db.words.length ? '' : '<button type="button" class="btn ghost" data-empty="sample">예시 단어로 둘러보기</button>'}
      </div>`;
    $('#fab').hidden = true;
    return;
  }
  tools.forEach(t => t.hidden = false);
  $('#fab').hidden = tab !== 'list';
  renderFilters();
  const ws = visibleWords();
  if (!ws.length) {
    list.innerHTML = '';
    empty.hidden = false;
    const q = $('#search').value.trim();
    empty.innerHTML = q
      ? `<h2>'${esc(q)}'에 맞는 단어가 없어요</h2><p>철자를 확인하거나 다른 말로 찾아보세요.</p>`
      : `<h2>여기에 해당하는 단어가 없어요</h2><p>위에서 '전체'를 누르면 모든 단어를 볼 수 있어요.</p>`;
    return;
  }
  empty.hidden = true;
  list.innerHTML = ws.map(rowHTML).join('');
  $('#listHint').hidden = false;
}

function updateSheetToggle() {
  const b = $('#sheetToggle');
  b.setAttribute('aria-pressed', String(!!S().hide));
}

function toggleSheet() {
  S().hide = !S().hide; save();
  revealed.clear();
  updateSheetToggle();
  // 다시 그리지 않고 클래스만 바꿔서 시트가 미끄러지듯 움직이게
  $$('#wordList .row').forEach(li => {
    li.classList.toggle('covered', S().hide);
    const w = wordById(li.dataset.id);
    if (w) $('.ko', li).setAttribute('aria-label', S().hide ? `${w.en} 뜻 보기` : w.ko);
  });
}

function flipRow(li) {
  if (!S().hide) return;
  const id = li.dataset.id;
  const w = wordById(id);
  if (revealed.has(id)) revealed.delete(id); else revealed.add(id);
  const cov = !revealed.has(id);
  li.classList.toggle('covered', cov);
  if (w) $('.ko', li).setAttribute('aria-label', cov ? `${w.en} 뜻 보기` : w.ko);
}

/* ───────── 예시 단어 ───────── */
const SAMPLE = [
  ['abandon', '버리다, 포기하다'], ['benefit', '이익, 혜택'], ['consider', '고려하다, 여기다'],
  ['decline', '줄어들다, 거절하다'], ['efficient', '효율적인'], ['frequent', '잦은, 빈번한'],
  ['generous', '너그러운, 후한'], ['hesitate', '망설이다'], ['improve', '나아지다, 개선하다'],
  ['journey', '여행, 여정'], ['knowledge', '지식'], ['maintain', '유지하다, 주장하다'],
];
function addSamples() {
  const deck = defaultDeckId();
  const now = Date.now();
  SAMPLE.forEach(([en, ko], i) => db.words.push(newWord({ en, ko, deck, created: now + i })));
  commit(); renderList();
  toast('예시 단어 12개를 넣었어요. 설정에서 언제든 지울 수 있어요.');
}
function newWord({ en, ko, memo = '', deck, created = Date.now() }) {
  return { id: uid(), deck, en, ko, memo, created, updated: Date.now(), right: 0, wrong: 0, streak: 0, last: null, studied: 0 };
}

/* ───────── 단어 추가/고치기 ───────── */
const ed = {
  dlg: $('#editor'), form: $('#edForm'), title: $('#edTitle'), seg: $('#edSeg'),
  en: $('#fEn'), ko: $('#fKo'), memo: $('#fMemo'), deck: $('#fDeck'), msg: $('#edMsg'),
  save: $('#edSave'), del: $('#edDelete'), bulk: $('#fBulk'), deckBulk: $('#fDeckBulk'),
  preview: $('#bulkPreview'), bulkAdd: $('#bulkAdd'),
  editingId: null, added: 0,
  get editing() { return this.editingId ? wordById(this.editingId) : null; },
};
function deckOptions(sel) { return db.decks.map(k => `<option value="${esc(k.id)}"${k.id === sel ? ' selected' : ''}>${esc(k.name)}</option>`).join(''); }

function openEditor({ id = null, pane = 'single' } = {}) {
  ed.editingId = id && wordById(id) ? id : null;
  ed.added = 0;
  const w = ed.editing;
  ed.title.textContent = w ? '단어 고치기' : '단어 추가';
  ed.seg.hidden = !!w;
  ed.en.value = w ? w.en : '';
  ed.ko.value = w ? w.ko : '';
  ed.memo.value = w ? w.memo : '';
  ed.deck.innerHTML = deckOptions(w ? w.deck : defaultDeckId());
  ed.deckBulk.innerHTML = deckOptions(defaultDeckId());
  ed.save.textContent = w ? '저장' : '추가';
  ed.del.hidden = !w;
  setMsg(w ? statLine(w) : '');
  ed.bulk.value = '';
  updateBulkPreview();
  setPane(w ? 'single' : pane);
  [ed.en, ed.ko].forEach(i => i.classList.remove('bad'));
  if (typeof ed.dlg.showModal === 'function') ed.dlg.showModal(); else ed.dlg.setAttribute('open', '');
  setTimeout(() => (ed.editing ? null : (pane === 'bulk' ? ed.bulk : ed.en).focus()), 60);
}
function statLine(w) {
  const n = w.right + w.wrong;
  if (!n) return '아직 시험 보지 않은 단어예요.';
  return `${n}번 중 ${w.right}번 맞힘${isKnown(w) ? ', 외운 단어' : ''}`;
}
function closeEditor() { if (ed.dlg.open) ed.dlg.close(); else ed.dlg.removeAttribute('open'); }
function setMsg(text, err = false) { ed.msg.textContent = text; ed.msg.classList.toggle('err', err); }
function setPane(p) {
  $$('button', ed.seg).forEach(b => b.setAttribute('aria-selected', String(b.dataset.pane === p)));
  $('#paneSingle').hidden = p !== 'single';
  $('#paneBulk').hidden = p !== 'bulk';
}

function submitSingle() {
  const en = ed.en.value.trim().replace(/\s+/g, ' ');
  const ko = ed.ko.value.trim();
  const memo = ed.memo.value.trim();
  const deck = ed.deck.value;
  ed.en.classList.toggle('bad', !en);
  ed.ko.classList.toggle('bad', !ko);
  if (!en || !ko) {
    setMsg(!en && !ko ? '영단어와 뜻을 적어 주세요.' : (!en ? '영단어를 적어 주세요.' : '뜻을 적어 주세요.'), true);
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
  db.words.push(newWord({ en, ko, memo, deck }));
  S().lastDeck = deck;
  commit(); askPersist();
  ed.added++;
  setMsg(`'${en}' 추가했어요${ed.added > 1 ? ` (이번에 ${ed.added}개)` : ''}. 다음 단어를 적으세요.`);
  ed.en.value = ''; ed.ko.value = ''; ed.memo.value = '';
  ed.en.focus();
  renderList();
}

function deleteEditing() {
  const w = ed.editing; if (!w) return;
  if (!confirm(`'${w.en}'을(를) 지울까요?`)) return;
  db.words = db.words.filter(x => x.id !== w.id);
  db.delW[w.id] = Date.now();
  commit(); closeEditor(); renderList();
  toast(`'${w.en}' 지웠어요`, { label: '되돌리기', fn: () => {
    delete db.delW[w.id];
    w.updated = Date.now();
    if (!wordById(w.id)) { db.words.push(w); db.words.sort(byCreated); }
    commit(); renderList();
  } });
}

/* 여러 줄 붙여넣기 해석 */
const HANGUL = /[\u1100-\u11FF\u3131-\u318E\uAC00-\uD7A3]/;
const SEP_TAIL = /[\s\-–—:=,|·•/]+$/;
const SEP_HEAD = /^[\s\-–—:=,|·•/]+/;
function parseLine(line) {
  let t = line.replace(/^\s*(?:\d+\s*[.)]|[-*•·])\s+/, '').trim(); // 앞 번호·글머리표 떼기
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
    const k = norm(r.en) + '\u0000' + norm(r.ko);
    if (have.has(k)) { dup++; return; }
    have.add(k);
    db.words.push(newWord({ en: r.en, ko: r.ko, deck, created: now + i }));
    added++;
  });
  S().lastDeck = deck;
  commit(); askPersist(); closeEditor(); renderList();
  toast(`${added}개 추가했어요${dup ? ` (이미 있는 ${dup}개는 건너뜀)` : ''}`);
}

/* ───────── 학습: 설정 화면 ───────── */
let session = null;

function rangePool(range) {
  const ws = scopeWords();
  if (range === 'all') return ws;
  if (range === 'wrong') return ws.filter(w => w.last === 'wrong');
  return ws.filter(w => !isKnown(w));
}
function distinctAnswers(dir) {
  return new Set(db.words.map(w => norm(dir === 'en2ko' ? w.ko : w.en))).size;
}

function renderSetup(mode) {
  renderHeader();
  const view = $('#view-' + mode);
  const st = S();
  const ranges = [['todo', '외울 단어'], ['all', '전체'], ['wrong', '틀린 단어']];
  const dirs = [['en2ko', '영단어 보고 뜻 맞히기'], ['ko2en', '뜻 보고 영단어 맞히기']];
  const counts = [[10, '10개'], [20, '20개'], [50, '50개'], [0, '전부']];
  const pool = rangePool(st.range);
  const n = st.count ? Math.min(st.count, pool.length) : pool.length;
  let blocker = '';
  if (!db.words.length) blocker = '먼저 단어장 탭에서 단어를 추가해 주세요.';
  else if (!scopeWords().length) blocker = '이 단어장에는 단어가 없어요. 위에서 다른 단어장을 골라 보세요.';
  else if (!pool.length) blocker = st.range === 'todo' ? '이 범위의 단어를 모두 외웠어요. 범위를 \'전체\'로 바꿔 보세요.' : '이 범위에 해당하는 단어가 없어요.';
  else if (mode === 'quiz' && distinctAnswers(st.dir) < 4) blocker = '퀴즈는 보기 4개가 필요해서, 뜻이 서로 다른 단어가 4개 이상 있어야 해요.';

  const group = (name, legend, items, cur) => `
    <fieldset class="opt-group"><legend>${legend}</legend><div class="chips">
      ${items.map(([v, label]) => {
        const extra = name === 'range' ? `<span class="n">${rangePool(v).length}</span>` : '';
        return `<button type="button" class="chip" data-set="${name}" data-val="${v}" aria-pressed="${String(cur) === String(v)}">${label}${extra}</button>`;
      }).join('')}
    </div></fieldset>`;

  view.innerHTML = `
    <div class="setup">
      <h1>${mode === 'card' ? '암기 카드' : '퀴즈'}</h1>
      <p class="lede">${mode === 'card'
        ? '단어를 보고 뜻을 떠올린 다음, 빨간 시트를 걷어 확인하세요. 모른 단어는 이번 학습 안에서 다시 나와요.'
        : '보기 네 개 중에서 맞는 뜻을 고르세요. 끝나면 틀린 단어만 모아 다시 풀 수 있어요.'}</p>
      ${group('range', '범위', ranges, st.range)}
      ${group('dir', '방향', dirs, st.dir)}
      ${group('count', '개수', counts, st.count)}
      <button type="button" class="btn primary wide" data-act="start" ${blocker ? 'disabled' : ''}>
        ${blocker ? '시작할 수 없어요' : `${n}개 시작하기`}
      </button>
      ${blocker ? `<p class="note">${blocker}</p>` : ''}
    </div>`;
}

function startSession(mode, ids) {
  const st = S();
  if (!ids) {
    let pool = shuffle(rangePool(st.range));
    if (st.count) pool = pool.slice(0, st.count);
    ids = pool.map(w => w.id);
  } else ids = shuffle(ids);
  if (!ids.length) return;
  session = {
    mode, dir: st.dir, ids: ids.slice(), queue: ids.slice(), idx: 0,
    first: new Map(), done: new Set(), revealed: false, answered: false, opts: null,
  };
  renderSession();
}
function endSession() { const m = session && session.mode; session = null; if (m) renderSetup(m); }

const qText = (w, dir) => dir === 'en2ko' ? w.en : w.ko;
const aText = (w, dir) => dir === 'en2ko' ? w.ko : w.en;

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
  while (session.queue.length && !wordById(session.queue[0])) session.queue.shift(); // 지워진 단어 건너뛰기
  return session.queue.length ? wordById(session.queue[0]) : null;
}
function renderCard(view) {
  const w = currentCard();
  if (!w) { finish(); return; }
  const dir = session.dir;
  const total = session.ids.length;
  session.revealed = false;
  view.innerHTML = `<div class="session">
    ${sessTop(session.done.size, total)}
    <div class="card" data-act="reveal">
      <div class="card-q">
        <span class="q-text ${dir === 'en2ko' ? 'q-en' : 'q-ko'}" ${dir === 'en2ko' ? 'lang="en"' : ''}>${esc(qText(w, dir))}</span>
        ${dir === 'en2ko' ? speakBtn(w.en, 'icon-btn') : ''}
      </div>
      <div class="card-a covered" aria-live="polite">
        ${dir === 'en2ko' ? `<span class="ink">${esc(w.ko)}</span>` : `<span class="a-en" lang="en">${esc(w.en)}</span>`}
        ${w.memo ? `<span class="memo">${esc(w.memo)}</span>` : ''}
        <span class="lift-hint" aria-hidden="true">눌러서 시트 걷기</span>
      </div>
    </div>
    <div class="sess-actions" id="cardActions">
      <button type="button" class="btn primary wide" data-act="reveal">${dir === 'en2ko' ? '뜻 보기' : '영단어 보기'}</button>
    </div>
    ${session.first.has(w.id) ? '<p class="sess-hint">아까 몰랐던 단어예요. 한 번 더 보세요.</p>' : ''}
  </div>`;
  if (S().autoSpeak && dir === 'en2ko') speak(w.en);
}
function revealCard() {
  if (!session || session.revealed) return;
  const view = $('#view-card');
  const a = $('.card-a', view); if (!a) return;
  session.revealed = true;
  a.classList.remove('covered');
  const w = currentCard();
  if (session.dir === 'ko2en' && w) {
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
  if (!session.first.has(id)) { session.first.set(id, knew); record(id, knew); }
  if (knew) session.done.add(id);
  else { session.queue.splice(Math.min(3, session.queue.length), 0, id); buzz(30); }
  if (!session.queue.length) finish(); else renderCard($('#view-card'));
}

/* 퀴즈 */
function buildOptions(w, dir) {
  const right = aText(w, dir);
  const seen = new Set([norm(right)]);
  const pick = [];
  const from = list => { for (const x of list) { if (pick.length >= 3) break; const t = aText(x, dir); const k = norm(t); if (seen.has(k)) continue; seen.add(k); pick.push(t); } };
  from(shuffle(scopeWords().filter(x => x.id !== w.id)));
  from(shuffle(db.words.filter(x => x.id !== w.id)));
  return shuffle([right, ...pick]).map(t => ({ t, ok: norm(t) === norm(right) }));
}
function renderQuiz(view) {
  while (session.idx < session.queue.length && !wordById(session.queue[session.idx])) session.idx++;
  if (session.idx >= session.queue.length) { finish(); return; }
  const w = wordById(session.queue[session.idx]);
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
  const w = wordById(id);
  if (!session.first.has(id)) { session.first.set(id, o.ok); record(id, o.ok); }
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
  if (o.ok) {
    session.timer = setTimeout(nextQuestion, 750);
  } else {
    next.hidden = false;
    next.focus({ preventScroll: true });
  }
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
  const r = session.result;
  const missedWords = r.missed.map(wordById).filter(Boolean);
  const perfect = r.total && !r.missed.length;
  view.innerHTML = `<div class="result">
    <p class="score">${r.right}<small> / ${r.total}</small></p>
    <p class="lede">${perfect
      ? (session.mode === 'card' ? '처음 본 순간에 모두 떠올렸어요.' : '모두 맞혔어요.')
      : `${r.total}개 중 ${r.right}개를 ${session.mode === 'card' ? '바로 떠올렸어요' : '맞혔어요'}.`}</p>
    ${missedWords.length ? `<h2>${session.mode === 'card' ? '몰랐던 단어' : '틀린 단어'} ${missedWords.length}개</h2>
      <ul class="review">${missedWords.map(w => `<li><span class="r-en" lang="en">${esc(w.en)}</span><span class="r-ko">${esc(w.ko)}</span></li>`).join('')}</ul>` : ''}
    <div class="stack">
      ${missedWords.length ? `<button type="button" class="btn primary" data-act="retry">${session.mode === 'card' ? '몰랐던' : '틀린'} 단어만 다시</button>` : ''}
      <button type="button" class="btn ${missedWords.length ? '' : 'primary'}" data-act="again">새로 시작하기</button>
      <button type="button" class="btn ghost" data-act="tolist">단어장으로</button>
    </div>
  </div>`;
}

/* ───────── 설정 ───────── */
let installEvt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (tab === 'settings') renderSettings(); });
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

function renderSettings() {
  renderHeader();
  const view = $('#view-settings');
  const count = id => db.words.filter(w => w.deck === id).length;
  const hasSamples = db.words.some(w => SAMPLE.some(([en, ko]) => en === w.en && ko === w.ko));
  view.innerHTML = `<div class="settings">
    <h2>단어장</h2>
    <div class="panel">
      ${db.decks.map(k => `<div class="prow">
        <div class="grow"><div class="name">${esc(k.name)}</div><div class="sub">단어 ${count(k.id)}개</div></div>
        <button type="button" class="link" data-deck-rename="${esc(k.id)}">이름 바꾸기</button>
        <button type="button" class="link danger" data-deck-del="${esc(k.id)}">삭제</button>
      </div>`).join('')}
      <button type="button" class="action" data-act="newdeck">${ICON.plus}새 단어장 만들기</button>
    </div>

    <h2 id="syncHead">PC·휴대폰 동기화</h2>
    <div id="syncPanel"></div>

    <h2>학습</h2>
    <div class="panel">
      ${TTS ? `<label class="prow"><div class="grow"><div class="name">발음 자동으로 듣기</div><div class="sub">카드와 퀴즈에서 영단어가 나오면 읽어 줘요</div></div>
        <span class="switch"><input type="checkbox" id="autoSpeak" ${S().autoSpeak ? 'checked' : ''}><span></span></span></label>`
        : `<div class="prow"><div class="grow"><div class="sub">이 브라우저는 발음 듣기를 지원하지 않아요.</div></div></div>`}
      <div class="prow"><div class="grow"><div class="sub">한 단어를 연속으로 ${KNOWN_STREAK}번 맞히면 '외운 단어'가 되고, 단어장에서 형광펜이 칠해져요. 틀리면 다시 '외울 단어'로 돌아가요. '틀린 단어'는 가장 최근에 틀린 단어예요.</div></div></div>
    </div>

    <h2>백업과 옮기기</h2>
    <div class="panel">
      <button type="button" class="action" data-act="export">${ICON.download}백업 파일 저장</button>
      <button type="button" class="action" data-act="import">${ICON.upload}백업 파일 불러오기</button>
      <button type="button" class="action" data-act="copyall">${ICON.copy}단어 목록 글자로 복사</button>
    </div>
    <p class="small">${sync.token
      ? '동기화를 켜 둬서 단어가 GitHub에도 저장돼요. 그래도 가끔 백업 파일을 저장해 두면 안심이에요.'
      : '동기화를 켜지 않으면 단어는 이 기기의 브라우저 안에만 저장돼요. 브라우저 데이터를 지우면 사라지니, 가끔 백업 파일을 저장해 두세요.'} 복사한 목록은 다른 기기의 '여러 개 붙여넣기'에 그대로 붙여넣을 수 있어요.</p>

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
        <div class="howto"><b>아이폰</b>
          <ol><li>공유 버튼을 누르고 <b>홈 화면에 추가</b>를 고르세요.</li></ol>
        </div>`}
    </div>

    <h2>초기화</h2>
    <div class="panel">
      ${hasSamples ? `<button type="button" class="action" data-act="rmsamples">${ICON.trash}예시 단어 지우기</button>` : ''}
      <button type="button" class="action" data-act="resetstats">${ICON.reset}학습 기록만 지우기</button>
      <button type="button" class="action danger" data-act="wipe">${ICON.trash}모든 단어와 기록 지우기</button>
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
    const before = db.words.length;
    db = normalize({ v: 2, settings: db.settings, ...mergeData(syncPart(db), syncPart(inc)) });
    const added = Math.max(0, db.words.length - before);
    commit(); renderSettings(); renderHeader();
    toast(added ? `단어 ${added}개를 불러왔어요` : '새로 불러올 단어가 없어요. 이미 모두 있어요.');
  };
  fr.readAsText(file);
}
async function copyAll() {
  const ws = scopeWords();
  if (!ws.length) { toast('복사할 단어가 없어요'); return; }
  await copyText(ws.map(w => `${w.en}\t${w.ko}`).join('\n'));
  toast(`단어 ${ws.length}개를 복사했어요`);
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

/* ───────── PC·휴대폰 동기화 (GitHub 비밀 Gist) ───────── */
const SYNC_KEY = 'redsheet-voca-sync';         // 토큰은 이 기기에만, 백업 파일에도 안 들어가요
const GIST_FILE = 'redsheet-voca-sync.json';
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
const serialize = () => JSON.stringify({ app: 'redsheet-voca', v: 2, savedAt: new Date().toISOString(), ...syncPart(db) });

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
      const g = await gh('/gists', { method: 'POST', body: { description: GIST_DESC, public: false, files: { [GIST_FILE]: { content: serialize() } } } });
      sync.gistId = g.id;
    }
  } catch (e) {
    if (e.status === 403 && !e.rate) e.scope = true;
    if (e.status === 404 || e.status === 422) e.scope = true;
    throw e;
  }
  saveSync();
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
      let remote = null;
      try {
        const g = await gh('/gists/' + sync.gistId);
        const f = g.files && g.files[GIST_FILE];
        if (f) {
          let text = f.content;
          if (f.truncated && f.raw_url) text = await (await fetch(f.raw_url, { cache: 'no-store' })).text();
          try { remote = JSON.parse(text); } catch (e) { throw { parse: true }; }
          if (!remote || !Array.isArray(remote.words) || !Array.isArray(remote.decks)) throw { parse: true };
        }
      } catch (e) {
        if (e.status !== 404) throw e;
        sync.gistId = null; saveSync(); // Gist가 지워졌으면 새로 만들기
        await ensureGist();
      }
      dirty = false;
      const before = JSON.stringify(syncPart(db));
      let remoteCanon = null;
      if (remote) {
        const r = syncPart(migrate({ ...remote, settings: { ...db.settings } }));
        remoteCanon = JSON.stringify(r);
        db = normalize({ v: 2, settings: db.settings, ...mergeData(syncPart(db), r) });
        save();
      }
      const after = JSON.stringify(syncPart(db));
      if (after !== remoteCanon) {
        await gh('/gists/' + sync.gistId, { method: 'PATCH', body: { files: { [GIST_FILE]: { content: serialize() } } } });
      }
      sync.lastSync = Date.now(); sync.err = null; sync.fatal = false; saveSync();
      ok = true;
      setSyncState(dirty ? 'pending' : 'idle');
      if (before !== after) afterRemoteChange();
      if (manual) toast(before !== after ? '다른 기기에서 바뀐 내용을 받아왔어요' : '동기화했어요');
    } catch (e) {
      const info = syncError(e);
      sync.err = info.offline ? null : info.msg;
      sync.fatal = !!info.fatal;
      saveSync();
      setSyncState(info.offline ? 'offline' : 'error');
      if (manual) toast(info.msg);
    } finally {
      syncRunning = null;
      if (ok && (syncAgain || dirty)) { syncAgain = false; scheduleSync(800); }
      syncAgain = false;
    }
    return ok;
  })();
  return syncRunning;
}

// 다른 기기에서 받아온 내용을 화면에 반영 (지금 하고 있는 일은 방해하지 않게)
function afterRemoteChange() {
  renderHeader();
  if (tab === 'list') renderList();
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
  if (!confirm('이 기기의 동기화를 끌까요?\n이 기기에 있는 단어는 그대로 남고, GitHub에 저장된 데이터도 지워지지 않아요.')) return;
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
          <p class="lead-in">PC와 휴대폰에 같은 GitHub 토큰을 넣으면, 어느 쪽에서 고쳐도 단어와 학습 기록이 서로 맞춰져요. 데이터는 내 GitHub 계정의 비밀 Gist에 저장돼요.</p>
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
      : '다른 기기에서 같은 토큰으로 연결하면 양쪽 단어가 합쳐져요. 앱을 열 때와 단어를 고친 뒤 몇 초 안에 알아서 맞춰지고, 인터넷이 없을 때 고친 것도 나중에 올라가요.'}</p>`;
}

/* ───────── 이벤트 연결 ───────── */
$('#deckSelect').addEventListener('change', e => {
  const v = e.target.value;
  if (v === '__new') {
    const k = newDeck();
    S().deck = k ? k.id : S().deck;
  } else S().deck = v;
  save(); revealed.clear();
  if (session) session = null;
  setTab(tab);
});

$('#search').addEventListener('input', () => renderList());
$('#sort').addEventListener('change', e => { S().sort = e.target.value; if (S().sort === 'shuffle') shuffleOrder = null; save(); renderList(); });
$('#sheetToggle').addEventListener('click', toggleSheet);
$('#filters').addEventListener('click', e => {
  const b = e.target.closest('[data-filter]'); if (!b) return;
  S().filter = b.dataset.filter; save(); renderList();
});

$('#wordList').addEventListener('click', e => {
  const sp = e.target.closest('[data-speak]'); if (sp) { speak(sp.dataset.speak); return; }
  const li = e.target.closest('.row'); if (!li) return;
  if (e.target.closest('[data-edit]')) { openEditor({ id: li.dataset.id }); return; }
  if (e.target.closest('[data-flip]')) flipRow(li);
});
$('#listEmpty').addEventListener('click', e => {
  const b = e.target.closest('[data-empty]'); if (!b) return;
  if (b.dataset.empty === 'sample') addSamples(); else openEditor({ pane: b.dataset.empty });
});
$('#fab').addEventListener('click', () => openEditor());

$$('.tabs button').forEach(b => b.addEventListener('click', () => setTab(b.dataset.tab)));

// 편집 시트
ed.form.addEventListener('submit', e => { e.preventDefault(); if (!$('#paneSingle').hidden) submitSingle(); });
ed.en.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); ed.ko.focus(); } });
ed.ko.addEventListener('keydown', e => { if (e.key === 'Enter' && e.isComposing) e.preventDefault(); });
ed.del.addEventListener('click', deleteEditing);
ed.bulk.addEventListener('input', updateBulkPreview);
ed.bulkAdd.addEventListener('click', submitBulk);
ed.seg.addEventListener('click', e => { const b = e.target.closest('[data-pane]'); if (b) { setPane(b.dataset.pane); (b.dataset.pane === 'bulk' ? ed.bulk : ed.en).focus(); } });
ed.dlg.addEventListener('click', e => { if (e.target === ed.dlg || e.target.closest('[data-close]')) closeEditor(); });
[ed.en, ed.ko].forEach(i => i.addEventListener('input', () => { i.classList.remove('bad'); if (ed.msg.classList.contains('err')) setMsg(''); }));

// 학습 화면들 (카드 / 퀴즈)
['card', 'quiz'].forEach(mode => {
  $('#view-' + mode).addEventListener('click', e => {
    const sp = e.target.closest('[data-speak]'); if (sp) { e.stopPropagation(); speak(sp.dataset.speak); return; }
    const set = e.target.closest('[data-set]');
    if (set) {
      const k = set.dataset.set; let v = set.dataset.val;
      if (k === 'count') v = +v;
      S()[k] = v; save(); renderSetup(mode); return;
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
      case 'retry': startSession(mode, session.result.missed.filter(id => wordById(id))); break;
      case 'again': endSession(); break;
      case 'tolist': session = null; setTab('list'); break;
    }
  });
});

// 키보드 (태블릿·PC용)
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
    const k = deckById(ren.dataset.deckRename); if (!k) return;
    const name = (prompt('단어장 이름', k.name) || '').trim();
    if (name && name !== k.name) { k.name = name.slice(0, 40); k.updated = Date.now(); commit(); renderSettings(); }
    return;
  }
  const del = e.target.closest('[data-deck-del]');
  if (del) {
    const k = deckById(del.dataset.deckDel); if (!k) return;
    if (db.decks.length === 1) { toast('단어장은 하나 이상 있어야 해요'); return; }
    const n = db.words.filter(w => w.deck === k.id).length;
    if (!confirm(n ? `'${k.name}' 단어장과 단어 ${n}개를 지울까요?\n지운 뒤에는 되돌릴 수 없어요.` : `'${k.name}' 단어장을 지울까요?`)) return;
    const now = Date.now();
    db.words.filter(w => w.deck === k.id).forEach(w => { db.delW[w.id] = now; });
    db.delD[k.id] = now;
    db.decks = db.decks.filter(x => x.id !== k.id);
    db.words = db.words.filter(w => w.deck !== k.id);
    if (S().deck === k.id) S().deck = 'all';
    commit(); renderSettings(); toast(`'${k.name}' 단어장을 지웠어요`);
    return;
  }
  const a = e.target.closest('[data-act]'); if (!a) return;
  switch (a.dataset.act) {
    case 'newdeck': { const k = newDeck(); if (k) { renderSettings(); toast(`'${k.name}' 단어장을 만들었어요`); } break; }
    case 'export': exportBackup(); break;
    case 'syncnow': syncNow({ manual: true }); break;
    case 'checkupdate': checkUpdate(); break;
    case 'disconnect': disconnectSync(); break;
    case 'copytoken': copyText(sync.token || '').then(() => toast('토큰을 복사했어요. 내 기기에만 붙여넣으세요.')); break;
    case 'import': $('#importFile').click(); break;
    case 'copyall': copyAll(); break;
    case 'install': if (installEvt) { installEvt.prompt(); installEvt.userChoice.finally(() => { installEvt = null; renderSettings(); }); } break;
    case 'rmsamples': {
      const isSample = w => SAMPLE.some(([en, ko]) => en === w.en && ko === w.ko);
      const gone = db.words.filter(isSample), now = Date.now();
      gone.forEach(w => { db.delW[w.id] = now; });
      db.words = db.words.filter(w => !isSample(w));
      commit(); renderSettings(); toast(`예시 단어 ${gone.length}개를 지웠어요`); break;
    }
    case 'resetstats':
      if (!confirm('맞힌 횟수, 외운 단어 표시 같은 학습 기록을 모두 지울까요? 단어는 그대로 남아요.')) return;
      { const now = Date.now(); db.words.forEach(w => { w.right = 0; w.wrong = 0; w.streak = 0; w.last = null; w.studied = now; }); }
      commit(); renderSettings(); toast('학습 기록을 지웠어요'); break;
    case 'wipe':
      if (!confirm(`단어 ${db.words.length}개와 모든 학습 기록을 지울까요?${sync.token ? '\n동기화된 다른 기기에서도 지워져요.' : ''}\n지운 뒤에는 되돌릴 수 없어요. 먼저 백업 파일을 저장해 두는 걸 권해요.`)) return;
      {
        const now = Date.now(), fresh = freshDB();
        Object.assign(fresh.delW, db.delW, Object.fromEntries(db.words.map(w => [w.id, now])));
        Object.assign(fresh.delD, db.delD, Object.fromEntries(db.decks.map(k => [k.id, now])));
        fresh.decks[0].updated = now + 1; // 지움 표시보다 새 기본 단어장이 나중
        db = fresh;
      }
      commit(); session = null; revealed.clear(); renderSettings(); toast('모두 지웠어요'); break;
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
// 서버의 버전을 직접 확인하고, 다르면 저장해 둔 앱 파일만 지우고 다시 열기 (단어는 그대로)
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
