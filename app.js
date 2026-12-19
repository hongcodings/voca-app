'use strict';
/* 빨간시트 단어장 — 데이터는 이 기기 브라우저(localStorage)에만 저장됩니다. */

const APP_VERSION = '1.1.0';
const KEY = 'redsheet-voca-v1';
const KNOWN_STREAK = 3; // 연속으로 이만큼 맞히면 '외운 단어'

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
  install: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="3" width="11" height="18" rx="2.5"/><path d="M12 7.5v7M9 11.5l3 3 3-3"/></svg>',
};
const CIRCLED = ['①', '②', '③', '④'];

/* ───────── 저장소 ───────── */
function freshDB() {
  return {
    v: 1,
    decks: [{ id: uid(), name: '기본 단어장', created: Date.now() }],
    words: [],
    settings: {
      deck: 'all', lastDeck: null, hide: true, sort: 'old', filter: 'all',
      autoSpeak: false, range: 'todo', dir: 'en2ko', count: 20,
    },
  };
}
function migrate(d) {
  if (!d || !Array.isArray(d.decks) || !Array.isArray(d.words)) return freshDB();
  d.settings = Object.assign(freshDB().settings, d.settings || {});
  if (!d.decks.length) d.decks.push({ id: uid(), name: '기본 단어장', created: Date.now() });
  const ids = new Set(d.decks.map(k => k.id));
  d.words = d.words.filter(w => w && w.en && w.ko).map(w => ({
    id: w.id || uid(), deck: ids.has(w.deck) ? w.deck : d.decks[0].id,
    en: String(w.en), ko: String(w.ko), memo: String(w.memo || ''),
    created: +w.created || Date.now(),
    right: w.right | 0, wrong: w.wrong | 0, streak: w.streak | 0,
    last: w.last === 'right' || w.last === 'wrong' ? w.last : null,
  }));
  if (d.settings.deck !== 'all' && !ids.has(d.settings.deck)) d.settings.deck = 'all';
  return d;
}
function load() {
  try { const raw = localStorage.getItem(KEY); if (raw) return migrate(JSON.parse(raw)); } catch (e) { /* 무시 */ }
  return freshDB();
}
let db = load();
const S = () => db.settings;
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); }
  catch (e) { toast('저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.'); }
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
  save();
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
  const k = { id: uid(), name: name.slice(0, 40), created: Date.now() };
  db.decks.push(k); save();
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
  save(); renderList();
  toast('예시 단어 12개를 넣었어요. 설정에서 언제든 지울 수 있어요.');
}
function newWord({ en, ko, memo = '', deck, created = Date.now() }) {
  return { id: uid(), deck, en, ko, memo, created, right: 0, wrong: 0, streak: 0, last: null };
}

/* ───────── 단어 추가/고치기 ───────── */
const ed = {
  dlg: $('#editor'), form: $('#edForm'), title: $('#edTitle'), seg: $('#edSeg'),
  en: $('#fEn'), ko: $('#fKo'), memo: $('#fMemo'), deck: $('#fDeck'), msg: $('#edMsg'),
  save: $('#edSave'), del: $('#edDelete'), bulk: $('#fBulk'), deckBulk: $('#fDeckBulk'),
  preview: $('#bulkPreview'), bulkAdd: $('#bulkAdd'),
  editing: null, added: 0,
};
function deckOptions(sel) { return db.decks.map(k => `<option value="${esc(k.id)}"${k.id === sel ? ' selected' : ''}>${esc(k.name)}</option>`).join(''); }

function openEditor({ id = null, pane = 'single' } = {}) {
  ed.editing = id ? wordById(id) : null;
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
  if (ed.editing) {
    Object.assign(ed.editing, { en, ko, memo, deck });
    save(); closeEditor(); renderList();
    toast('저장했어요');
    return;
  }
  const dup = db.words.find(w => w.deck === deck && norm(w.en) === norm(en));
  if (dup && !confirm(`'${dup.en}'은(는) 이미 이 단어장에 있어요 (뜻: ${dup.ko}).\n그래도 추가할까요?`)) return;
  db.words.push(newWord({ en, ko, memo, deck }));
  S().lastDeck = deck;
  save(); askPersist();
  ed.added++;
  setMsg(`'${en}' 추가했어요${ed.added > 1 ? ` (이번에 ${ed.added}개)` : ''}. 다음 단어를 적으세요.`);
  ed.en.value = ''; ed.ko.value = ''; ed.memo.value = '';
  ed.en.focus();
  renderList();
}

function deleteEditing() {
  const w = ed.editing; if (!w) return;
  if (!confirm(`'${w.en}'을(를) 지울까요?`)) return;
  const idx = db.words.indexOf(w);
  db.words.splice(idx, 1);
  save(); closeEditor(); renderList();
  toast(`'${w.en}' 지웠어요`, { label: '되돌리기', fn: () => { db.words.splice(Math.min(idx, db.words.length), 0, w); save(); renderList(); } });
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
  save(); askPersist(); closeEditor(); renderList();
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
    <p class="small">단어는 이 휴대폰의 Firefox 안에만 저장돼요. 브라우저 데이터를 지우면 사라지니, 가끔 백업 파일을 저장해 두세요. 복사한 목록은 다른 기기의 '여러 개 붙여넣기'에 그대로 붙여넣을 수 있어요.</p>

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
  </div>`;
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
    const inc = migrate(JSON.parse(JSON.stringify(d)));
    const deckIds = new Set(db.decks.map(k => k.id));
    inc.decks.forEach(k => { if (!deckIds.has(k.id)) { db.decks.push(k); deckIds.add(k.id); } });
    const wordIds = new Set(db.words.map(w => w.id));
    let added = 0;
    inc.words.forEach(w => { if (!wordIds.has(w.id)) { db.words.push(w); wordIds.add(w.id); added++; } });
    save(); renderSettings(); renderHeader();
    toast(added ? `단어 ${added}개를 불러왔어요` : '새로 불러올 단어가 없어요. 이미 모두 있어요.');
  };
  fr.readAsText(file);
}
async function copyAll() {
  const ws = scopeWords();
  if (!ws.length) { toast('복사할 단어가 없어요'); return; }
  const text = ws.map(w => `${w.en}\t${w.ko}`).join('\n');
  try { await navigator.clipboard.writeText(text); }
  catch (e) {
    const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e2) { /* 무시 */ }
    ta.remove();
  }
  toast(`단어 ${ws.length}개를 복사했어요`);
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
    if (name) { k.name = name.slice(0, 40); save(); renderSettings(); }
    return;
  }
  const del = e.target.closest('[data-deck-del]');
  if (del) {
    const k = deckById(del.dataset.deckDel); if (!k) return;
    if (db.decks.length === 1) { toast('단어장은 하나 이상 있어야 해요'); return; }
    const n = db.words.filter(w => w.deck === k.id).length;
    if (!confirm(n ? `'${k.name}' 단어장과 단어 ${n}개를 지울까요?\n지운 뒤에는 되돌릴 수 없어요.` : `'${k.name}' 단어장을 지울까요?`)) return;
    db.decks = db.decks.filter(x => x.id !== k.id);
    db.words = db.words.filter(w => w.deck !== k.id);
    if (S().deck === k.id) S().deck = 'all';
    save(); renderSettings(); toast(`'${k.name}' 단어장을 지웠어요`);
    return;
  }
  const a = e.target.closest('[data-act]'); if (!a) return;
  switch (a.dataset.act) {
    case 'newdeck': { const k = newDeck(); if (k) { renderSettings(); toast(`'${k.name}' 단어장을 만들었어요`); } break; }
    case 'export': exportBackup(); break;
    case 'import': $('#importFile').click(); break;
    case 'copyall': copyAll(); break;
    case 'install': if (installEvt) { installEvt.prompt(); installEvt.userChoice.finally(() => { installEvt = null; renderSettings(); }); } break;
    case 'rmsamples': {
      const before = db.words.length;
      db.words = db.words.filter(w => !SAMPLE.some(([en, ko]) => en === w.en && ko === w.ko));
      save(); renderSettings(); toast(`예시 단어 ${before - db.words.length}개를 지웠어요`); break;
    }
    case 'resetstats':
      if (!confirm('맞힌 횟수, 외운 단어 표시 같은 학습 기록을 모두 지울까요? 단어는 그대로 남아요.')) return;
      db.words.forEach(w => { w.right = 0; w.wrong = 0; w.streak = 0; w.last = null; });
      save(); renderSettings(); toast('학습 기록을 지웠어요'); break;
    case 'wipe':
      if (!confirm(`단어 ${db.words.length}개와 모든 학습 기록을 지울까요?\n지운 뒤에는 되돌릴 수 없어요. 먼저 백업 파일을 저장해 두는 걸 권해요.`)) return;
      db = freshDB(); save(); session = null; revealed.clear(); renderSettings(); toast('모두 지웠어요'); break;
  }
});
$('#view-settings').addEventListener('change', e => {
  if (e.target.id === 'autoSpeak') { S().autoSpeak = e.target.checked; save(); if (e.target.checked) speak('Hello'); }
});
$('#importFile').addEventListener('change', e => { const f = e.target.files && e.target.files[0]; if (f) importBackup(f); e.target.value = ''; });

// 다른 탭에서 바뀐 내용 반영
window.addEventListener('storage', e => { if (e.key === KEY) { db = load(); setTab(tab); } });

/* ───────── 시작 ───────── */
setTab('list');

if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => { /* 미리보기 등에서는 무시 */ }); });
}
