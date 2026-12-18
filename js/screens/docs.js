// Программа документов, этап 1: «Документы», карточка, редактор, «Контрагенты», корзина. Наши расчётные счета — в «Настройки → Общие» (владелец 2026-12-05).
// По прототипу prototype/docs.html (решения владельца 2026-12-04, описание docs/features/documents.md). База — миграции 027–028.
// Печатные формы, PDF/Word, отправка письмом и ссылка для клиента — этап 2; Точка (оплаты, создание счёта и УПД) — этап 3.
import { app, setTitle } from '../app.js?v=be5c2be';
import { $, $$, esc, toast, errText, modal, rub } from '../ui.js?v=be5c2be';
import { previewHTML, fitPages, printDoc, pagesOf, signDefault, isLandscape, cleanScan, pdfBlob } from '../docprint.js?v=be5c2be';
import { drawTemplates, tplList, tplsOf, tplDefault, inputTags, downloadWord, wordBytes, TPL_TYPES } from './doc-templates.js?v=be5c2be';
// шаблон Word документа (владелец 2026-12-18: «в шаблоне загружен счёт-оферта, а создался обычный»): выбранный в документе или по умолчанию
// для его вида; если шаблон есть — он и есть основная форма документа (просмотр, письмо), как у договора. 'std' — стандартный вид ERP без Word.
const STD = 'std';
const tplFor = (x, list) => (x.template === STD && x.type !== 'contract' ? null : tplsOf(list, x.type).find((t) => t.id === x.template) || tplDefault(list, x.type));
import { tagKind, toB64 } from '../docx.js?v=be5c2be';

const T = {
  contract: { n: 'Договор', s: 'ДОГ' }, annex: { n: 'Приложение', s: 'ПР' }, invoice: { n: 'Счёт', s: 'СЧ' },
  upd: { n: 'УПД', s: 'УПД' }, act: { n: 'Акт', s: 'АКТ' }, offer: { n: 'КП', s: 'КП' },
};
const MAIN_TYPES = ['contract', 'invoice', 'upd', 'act', 'offer'];
const SET_TYPES = ['contract', 'invoice', 'upd'];
const IGK_TYPES = ['contract', 'invoice', 'upd', 'act'];   // ИГК (владелец 2026-12-10: «в УПД точно нужен ИГК»)
const FOLDER_ST = ['подготовка и подписание договора', 'ждёт оплаты', 'в работе', 'подписание закрывающих документов', 'завершён'];
const FOLDER_CHIP = { 'подготовка и подписание договора': 'blue', 'ждёт оплаты': 'warn', 'в работе': 'violet', 'подписание закрывающих документов': 'blue', 'завершён': 'ok' };
const FOLDER_HINT = {
  'подготовка и подписание договора': 'готовим договор и счёт, ждём подписи',
  'ждёт оплаты': 'счёт выставлен, ждём деньги',
  'в работе': 'заказ оплачен и в производстве',
  'подписание закрывающих документов': 'работа сдана, ждём подписанный УПД или акт',
  'завершён': 'всё оплачено и подписано — ставится сам',
};
const DOC_ST = ['черновик', 'не подписан', 'на подписании в ЭДО', 'подписан (бумажный вариант)', 'подписан ЭЦП'];
const DOC_CHIP = { 'черновик': '', 'не подписан': 'warn', 'на подписании в ЭДО': 'blue', 'подписан (бумажный вариант)': 'ok', 'подписан ЭЦП': 'ok' };
const PAY_CHIP = { 'ждёт оплаты': 'warn', 'частично оплачен': 'blue', 'оплачен': 'ok' };
const SIGNED = ['подписан (бумажный вариант)', 'подписан ЭЦП'];
const CONS_HINT = 'Грузополучатель — тот, кому фактически передают товар, если это не сам покупатель: например, покупатель — головная фирма, а вывеску везём в её магазин в другом городе. Тогда в УПД в строке (4) будут его название и адрес. Если везём самому покупателю — флажок не нужен, в УПД будет «он же».';

const ICO = {
  pin: '<path d="M9 3h6l-1 6 4 4H6l4-4z"/><path d="M12 13v8"/>',
  note: '<path d="M4 5h16v11H9l-5 4z"/>', copy: '<path d="M8 4h8l4 4v12H8z"/><path d="M4 8v12h4"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>', del: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  open: '<path d="m6 9 6 6 6-6"/>', shut: '<path d="m9 6 6 6-6 6"/>',
};
const svg = (p) => `<svg viewBox="0 0 24 24">${p}</svg>`;
const money = (n) => (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ₽';
const fnum = (n) => (Math.round((Number(n) || 0) * 1000) / 1000).toLocaleString('ru-RU', { maximumFractionDigits: 3 });
const pnum = (s) => parseFloat(String(s ?? '').replace(/[\s ]/g, '').replace(',', '.')) || 0;
const dru = (d) => (d ? String(d).slice(0, 10).split('-').reverse().join('.') : '');
const iso = (d) => new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const today = () => iso(new Date());
const addDays = (s, n) => { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return iso(d); };
const plural = (n, f) => { n = Math.abs(n) % 100; const n1 = n % 10; return n > 10 && n < 20 ? f[2] : n1 > 1 && n1 < 5 ? f[1] : n1 === 1 ? f[0] : f[2]; };
const norm = (n) => String(n || '').trim().toLowerCase().replace(/a/g, 'а').replace(/\s/g, '');
const contractNum = (d) => String(d.num || '').slice(0, String(d.num || '').lastIndexOf('/'));
const title = (d) => (d.type === 'annex' ? `Приложение №${d.annex_no} к договору №${contractNum(d)}` : `${T[d.type].n}${d.num ? ' №' + d.num : ' (без номера)'}`);
const lc = (n) => (n === 'УПД' || n === 'КП' ? n : n.toLowerCase());
const isLockedUpd = (d) => d.type === 'upd' && ['подписан ЭЦП', 'на подписании в ЭДО'].includes(d.status);
const can = (p) => app.me.perm(p);
const isDir = () => app.me.role === 'director';

export const canOpenDocs = () => app.me.perm('docs');
export const DOC_ROUTES = ['docs', 'doc', 'docedit', 'clients', 'client', 'doctrash', 'docaccounts', 'mysign', 'doctpl'];
export const docSubs = () => [['docs', 'Документы'], ['clients', 'Контрагенты'], ['doctpl', 'Шаблоны'], can('docs_del') && ['doctrash', 'Корзина']].filter(Boolean);
export const docSubOf = (name) => ({ doc: 'docs', docedit: 'docs', client: 'clients', mysign: 'docs' }[name] || name);

const S = { list: [], folders: [], clients: [], units: [], accounts: [], tpls: [], filter: { q: '', client: '', type: '', attention: false }, open: {}, pick: [], draft: null };
let EL = null;
const go = (h) => { if (location.hash === h) window.dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = h; };

async function loadList() {
  [S.list, S.folders] = await Promise.all([app.api.docList(), app.api.docFolders()]);
}
const folderOf = (d) => S.folders.find((f) => f.id === d.folder_id);
const annexesOf = (c) => S.list.filter((d) => d.parent_id === c.id).sort((a, b) => a.annex_no - b.annex_no);
const folderDocs = (fid) => S.list.filter((d) => d.folder_id === fid && !d.parent_id).sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || String(a.date).localeCompare(String(b.date)));
const setNumOf = (fid, except) => S.list.filter((d) => d.folder_id === fid && SET_TYPES.includes(d.type) && d.id !== except)
  .sort((a, b) => SET_TYPES.indexOf(a.type) - SET_TYPES.indexOf(b.type) || String(a.date).localeCompare(String(b.date)))[0]?.num || '';
const needsAttention = (d) => (d.type === 'invoice' ? d.pay_state !== 'оплачен' : !SIGNED.includes(d.status));

export async function renderDocs(el, name, arg) {
  EL = el;
  if (name !== 'docedit') S.draft = null;
  if (name === 'docs') return drawList();
  if (name === 'doc') return drawCard(arg);
  if (name === 'docedit') return drawEdit(arg);
  if (name === 'clients') return drawClients();
  if (name === 'client') return drawClient(arg);
  if (name === 'doctrash') return drawTrash();
  if (name === 'doctpl') return drawTemplates(EL);
  if (name === 'mysign') return drawMySign();
  if (name === 'docaccounts') { location.replace('#/settings/accounts'); return; } // старая ссылка: счета переехали в настройки
}

// ---------- общее: окна ----------
function noteEdit(kind, o, done) {
  const m = modal(`<h3>Заметка для своих</h3><p class="small muted">Видна только менеджерам и директору в программе. В документ, письмо и ссылку для клиента не попадает.</p>
    <div class="field"><textarea id="mNote" rows="4" placeholder="например: клиент просил отправить оригиналы с водителем">${esc(o.note || '')}</textarea></div>
    <div class="acts"><button class="btn" data-x>Отмена</button><button class="btn primary" id="mOk">Сохранить</button></div>`);
  m.el.querySelector('[data-x]').onclick = m.close;
  m.el.querySelector('#mOk').onclick = async () => {
    const v = m.el.querySelector('#mNote').value.trim();
    try { await (kind === 'folder' ? app.api.docFolderNote(o.id, v) : app.api.docSetNote(o.id, v)); m.close(); toast(v ? 'Заметка сохранена' : 'Заметка удалена', 'ok'); done(); }
    catch (e) { toast(errText(e), 'bad'); }
  };
}

function folderStatus(fo, done) {
  const m = modal(`<h3>Статус папки П-${fo.num} · ${esc(fo.title)}</h3>
    <div class="alist">${FOLDER_ST.map((st) => `<button data-st="${st}" style="${st === fo.status ? 'background:var(--soft)' : ''}"><span class="chip ${FOLDER_CHIP[st]}">${st}</span><span class="small muted" style="font-weight:600">${FOLDER_HINT[st]}</span></button>`).join('')}</div>
    <p class="small muted">Статус папки меняет менеджер. Сам он меняется в одном случае: когда все документы папки подписаны, а счета оплачены, папка становится «завершён»; если потом в ней появится новый документ, статус вернётся на незакрытый этап.</p>
    <div class="acts"><button class="btn" data-x>Закрыть</button></div>`, { wide: true });
  m.el.querySelector('[data-x]').onclick = m.close;
  $$('[data-st]', m.el).forEach((b) => { b.onclick = async () => {
    try { await app.api.docFolderStatus(fo.id, b.dataset.st); m.close(); toast('Статус папки: ' + b.dataset.st, 'ok'); done(); } catch (e) { toast(errText(e), 'bad'); }
  }; });
}

function newFolder(clientId, done) {
  const m = modal(`<h3>Новая папка (заказ)</h3><div class="field"><label>Название</label><input id="mN" placeholder="например, Вывеска для магазина"></div>
    <p class="small muted">Номер П-… папка получит сама, по порядку.</p>
    <div class="acts"><button class="btn" data-x>Отмена</button><button class="btn primary" id="mOk">Создать</button></div>`);
  m.el.querySelector('[data-x]').onclick = m.close;
  m.el.querySelector('#mN').focus();
  m.el.querySelector('#mOk').onclick = async (ev) => {
    ev.target.disabled = true;
    try { const id = await app.api.docFolderSave(null, clientId, m.el.querySelector('#mN').value); m.close(); toast('Папка создана', 'ok'); S.folders = await app.api.docFolders(); S.open[id] = true; done(id); }
    catch (e) { ev.target.disabled = false; toast(errText(e), 'bad'); }
  };
}

// ---------- поиск контрагента: у нас и в реестре ФНС (DaData, миграция 030; владелец 2026-12-05) ----------
const FNS_ST = { LIQUIDATED: 'ликвидирован', LIQUIDATING: 'ликвидируется', BANKRUPT: 'банкрот', REORGANIZING: 'реорганизуется' };
// реквизиты из реестра → поля карточки контрагента
const fromFns = (x) => ({ name: x.name, inn: x.inn, kpp: x.kpp || '', ogrn: x.ogrn || '', legal_addr: x.legal_addr || '',
  rep_name: x.rep_name || '', rep_post: x.rep_post ? x.rep_post.charAt(0) + x.rep_post.slice(1).toLowerCase() : '', rep_basis: x.ip ? '' : 'Устава', accounts: [], _addrShort: !!x.addr_short });
const ADDR_SHORT = 'DaData отдала адрес только до города — допишите улицу и дом из карточки клиента или выписки ЕГРЮЛ.';
const fnsLine = (x) => `<b style="font-weight:600">${esc(x.name)}</b><span>ИНН ${esc(x.inn)}${x.city ? ' · ' + esc(x.city) : ''}${FNS_ST[x.status] ? ' · <b style="color:var(--bad)">' + FNS_ST[x.status] + '</b>' : ''}</span>`;
let fnsT = null, fnsSeq = 0;
// выпадающий список под полем: свои контрагенты и найденные в ФНС; o: { onLocal, onFns, onManual, current }
function clientSearch(inp, o) {
  const wrap = inp.parentElement;
  const close = () => { const b = wrap.querySelector('.sugg'); if (b) b.remove(); };
  const box = () => { let b = wrap.querySelector('.sugg'); if (!b) { b = document.createElement('div'); b.className = 'sugg'; b.style.left = '0'; b.style.right = '0'; wrap.append(b); } return b; };
  const draw = (q, fns, note) => {
    const d = q.replace(/\s/g, '').toLowerCase();
    const mine = o.onLocal ? S.clients.filter((c) => !q || c.name.toLowerCase().includes(q.toLowerCase()) || (d && (c.inn || '').includes(d))).slice(0, 8) : [];
    const ext = (fns || []).filter((x) => !mine.some((c) => c.inn === x.inn));
    const rows = [];
    mine.forEach((c, k) => rows.push(`<div data-l="${k}"><b style="font-weight:600">${esc(c.name)}</b><span>${c.inn ? 'ИНН ' + esc(c.inn) : ''}</span></div>`));
    if (ext.length) rows.push('<p class="small muted" style="margin:6px 10px 2px">Найдено в реестре ФНС</p>');
    ext.forEach((x, k) => rows.push(`<div data-f="${k}">${fnsLine(x)}</div>`));
    if (note) rows.push(`<p class="small muted" style="margin:6px 10px">${esc(note)}</p>`);
    if (o.onManual) rows.push('<div data-m><b style="font-weight:600">+ Новый контрагент вручную</b></div>');
    const b = box(); b.innerHTML = rows.join('');
    $$('[data-l]', b).forEach((x) => { x.onmousedown = (e) => { e.preventDefault(); close(); o.onLocal(mine[+x.dataset.l]); }; });
    $$('[data-f]', b).forEach((x) => { x.onmousedown = (e) => {
      e.preventDefault(); const f = ext[+x.dataset.f];
      if (f.client_id && o.onLocal && S.clients.some((c) => c.id === f.client_id)) { close(); return o.onLocal(S.clients.find((c) => c.id === f.client_id)); }
      if (f.taken && !f.client_id) return toast('Этот контрагент уже есть в базе, но ведёт его другой сотрудник — спросите директора', 'bad');
      if (FNS_ST[f.status] && !confirm(`${f.name}: ${FNS_ST[f.status]}. Всё равно выбрать?`)) return;
      close(); inp.blur(); o.onFns(f);
    }; });
    const mm = b.querySelector('[data-m]'); if (mm) mm.onmousedown = (e) => { e.preventDefault(); close(); inp.blur(); o.onManual(inp.value.trim()); };
  };
  const run = () => {
    const q = inp.value.trim(), seq = ++fnsSeq;
    clearTimeout(fnsT);
    draw(q, [], q.length >= 3 ? 'Ищем в реестре ФНС…' : (o.onLocal ? '' : 'Введите ИНН или название'));
    if (q.length < 3) return;
    fnsT = setTimeout(async () => {
      let res = [], note = '';
      try { res = await app.api.docFnsFind(q); if (!res.length) note = /^\d+$/.test(q.replace(/\s/g, '')) ? 'В реестре не найдено — проверьте ИНН (10 цифр у организации, 12 у ИП)' : 'В реестре ничего не нашлось'; }
      catch (e) { note = errText(e); }
      if (seq === fnsSeq && document.activeElement === inp) draw(q, res, note);
    }, 350);
  };
  inp.addEventListener('input', run);
  inp.addEventListener('focus', () => { if (o.current) inp.select(); run(); });
  inp.addEventListener('blur', () => setTimeout(() => { close(); if (o.current) inp.value = o.current(); }, 150));
}

// банк по БИК: название банка и корр. счёт
export async function bankByBik(bik) {
  const d = String(bik || '').replace(/\D/g, '');
  if (d.length !== 9) return null;
  try { return await app.api.docBankFind(d); } catch { return null; }
}

// карточка контрагента: создание и правка реквизитов с расчётными счетами
function clientForm(c, done) {
  c = c || { accounts: [] };
  const accs = (c.accounts || []).map((a) => ({ ...a }));
  const F = [['name', 'Название', 'например, ООО «Альфа-Строй» или ИП Иванов Иван Иванович', 2], ['inn', 'ИНН', '10 цифр у организации, 12 у ИП'], ['kpp', 'КПП', 'у ИП нет'],
    ['ogrn', 'ОГРН / ОГРНИП', ''], ['legal_addr', 'Юридический адрес', '', 2], ['rep_post', 'Должность подписанта', 'например, Директор'], ['rep_name', 'Подписант (ФИО)', 'Фамилия Имя Отчество'],
    ['rep_basis', 'Действует на основании', 'например, Устава'], ['rep_face', 'В лице (кого) — для договора', 'например, генерального директора Иванова Ивана Ивановича', 2], ['doc_email', 'Почта для документов', ''], ['email', 'Эл. почта', ''], ['phone', 'Телефон', '']];
  const m = modal(`<h3>${c.id ? 'Реквизиты: ' + esc(c.name) : 'Новый контрагент'}</h3>
    <div class="field"><label>${c.id ? 'Обновить из реестра ФНС' : 'Найти в реестре ФНС'}</label><div class="ccombo"><input id="mFns" value="${esc(c.inn || (c.id ? '' : c.name) || '')}" placeholder="ИНН или название — реквизиты подставятся сами" autocomplete="off"></div></div>
    ${c._addrShort ? `<p class="small" style="color:var(--bad);margin:0 0 8px">${ADDR_SHORT}</p>` : ''}
    <div class="grid2">${F.map(([k, l, ph, w]) => `<div class="field" ${w ? 'style="grid-column:1/-1"' : ''}><label>${l}</label><input data-k="${k}" value="${esc(c[k] || '')}" placeholder="${esc(ph)}" ${k === 'inn' ? 'inputmode="numeric"' : ''}></div>`).join('')}</div>
    <h3 style="margin-top:18px">Расчётные счета</h3><div id="mAcc"></div><button class="btn sm" id="mAddAcc" style="margin-top:8px">+ Счёт</button>
    <p class="small muted">Название, ИНН, КПП, ОГРН, адрес и руководитель берутся из реестра ФНС. Расчётного счёта клиента в реестре нет — его вписывают из карточки клиента; банк и корр. счёт подставятся по БИК.</p>
    <div class="acts"><button class="btn" data-x>Отмена</button><button class="btn primary" id="mOk">Сохранить</button></div>`, { wide: true });
  const drawAcc = () => {
    m.el.querySelector('#mAcc').innerHTML = accs.map((a, k) => `<div class="dacc"><label class="small" style="display:flex;gap:6px;align-items:center"><input type="radio" name="mMain" data-main="${k}" ${a.main ? 'checked' : ''}>основной</label>
      ${[['bank', 'Банк', 2], ['bik', 'БИК', 1], ['rs', 'Р/с', 2], ['ks', 'К/с', 2]].map(([f, l, w]) => `<input class="inp" style="flex:${w} 1 120px" data-a="${k}" data-f="${f}" placeholder="${l}" value="${esc(a[f] || '')}">`).join('')}
      <button class="btn sm" data-rm="${k}" title="Убрать счёт">×</button></div>`).join('') || '<p class="muted small">Счетов нет.</p>';
    $$('[data-a]', m.el).forEach((i) => { i.oninput = async () => {
      const a = accs[+i.dataset.a]; a[i.dataset.f] = i.value.trim();
      if (i.dataset.f !== 'bik') return;
      const b = await bankByBik(i.value); if (!b || a.bik !== i.value.trim()) return;
      Object.assign(a, { bank: b.bank, ks: b.ks || a.ks });
      const row = i.closest('.dacc'); row.querySelector('[data-f="bank"]').value = a.bank; row.querySelector('[data-f="ks"]').value = a.ks || '';
    }; });
    $$('[data-main]', m.el).forEach((i) => { i.onchange = () => accs.forEach((a, k) => { a.main = k === +i.dataset.main; }); });
    $$('[data-rm]', m.el).forEach((b) => { b.onclick = () => { accs.splice(+b.dataset.rm, 1); drawAcc(); }; });
  };
  drawAcc();
  clientSearch(m.el.querySelector('#mFns'), { onFns: (x) => {
    const v = fromFns(x);
    $$('[data-k]', m.el).forEach((i) => { const k = i.dataset.k; if (!(k in v)) return; if (k === 'rep_basis' && (i.value || !v[k])) return; i.value = v[k] || ''; });
    toast(v._addrShort ? 'Реквизиты подставлены. ' + ADDR_SHORT : 'Реквизиты подставлены из реестра ФНС — проверьте и сохраните', v._addrShort ? 'bad' : 'ok');
  } });
  if (!c.id && (c.inn || c.name) && !c.legal_addr) setTimeout(() => m.el.querySelector('#mFns').focus(), 50);
  m.el.querySelector('#mAddAcc').onclick = () => { accs.push({ bank: '', bik: '', rs: '', ks: '', main: !accs.length }); drawAcc(); };
  m.el.querySelector('[data-x]').onclick = m.close;
  m.el.querySelector('#mOk').onclick = async (ev) => {
    const p = { id: c.id || null };
    $$('[data-k]', m.el).forEach((i) => { p[i.dataset.k] = i.value.trim() || null; });
    p.inn = (p.inn || '').replace(/\D/g, '');
    p.accounts = accs.filter((a) => a.bank || a.rs).map((a) => ({ ...a, bik: String(a.bik || '').replace(/\D/g, ''), rs: String(a.rs || '').replace(/\D/g, ''), ks: String(a.ks || '').replace(/\D/g, '') || null }));
    if (p.accounts.some((a) => !a.bank || !/^\d{9}$/.test(a.bik || '') || !/^\d{20}$/.test(a.rs || ''))) return toast('У расчётного счёта нужны банк, БИК (9 цифр) и р/с (20 цифр)', 'bad');
    ev.target.disabled = true;
    try { const id = await app.api.docClientSave(p); m.close(); toast(c.id ? 'Реквизиты сохранены' : 'Контрагент добавлен', 'ok'); done(id); }
    catch (e) { ev.target.disabled = false; toast(errText(e), 'bad'); }
  };
}

// ---------- 1. список документов ----------
function chips(d) {
  if (d.type === 'invoice') return `<span class="chip ${PAY_CHIP[d.pay_state] || 'warn'}">${esc(d.pay_state || 'ждёт оплаты')}</span>${d.due && d.pay_state !== 'оплачен' && d.due < today() ? '<span class="chip bad">просрочен</span>' : ''}`;
  return `<span class="chip ${DOC_CHIP[d.status]}">${esc(d.status)}</span>`;
}
function docRow(d, sub) {
  const on = S.pick.includes(d.id);
  const sum = d.type === 'invoice' ? `${rub(d.paid || 0)} / ${rub(d.total)}` : rub(d.total);
  return `<div class="drow${sub ? ' sub' : ''}${d.pinned && !sub ? ' pinned' : ''}${on ? ' picked' : ''}" data-open="${d.id}">
    <label class="pick" title="Отметить"><input type="checkbox" data-pick="${d.id}" ${on ? 'checked' : ''}><span class="dic ${d.type}">${T[d.type].s}</span></label>
    <div class="nm">${d.type === 'annex' ? `Приложение №${d.annex_no}${d.title ? ' · ' + esc(d.title) : ''}` : `${T[d.type].n} №${esc(d.num)}`}<small>от ${dru(d.date)}</small>${d.note ? `<div class="dnote" data-note="${d.id}" title="Заметка для своих — клиент её не видит">💬 ${esc(d.note)}</div>` : ''}</div>
    <div class="st">${chips(d)}</div><div class="sm">${sum}</div>
    ${sub ? '<span></span>' : `<button class="pinbtn${d.pinned ? ' on' : ''}" data-pin="${d.id}" title="${d.pinned ? 'Открепить' : 'Закрепить вверху папки'}">${svg(ICO.pin)}</button>`}</div>`;
}

async function drawList() {
  setTitle('Документы');
  await loadList();
  const f = S.filter, q = f.q.trim().toLowerCase();
  const clientName = Object.fromEntries(S.folders.map((x) => [x.client_id, x.client_name]));
  const match = (d) => (!f.type || d.type === f.type || (f.type === 'contract' && d.type === 'annex')) && (!f.attention || needsAttention(d))
    && (!q || [d.num, d.title, folderOf(d)?.title, 'п-' + folderOf(d)?.num, clientName[d.client_id]].join(' ').toLowerCase().includes(q));
  const byClient = new Map();
  S.folders.forEach((fo) => { if (!f.client || fo.client_id === f.client) { if (!byClient.has(fo.client_id)) byClient.set(fo.client_id, { name: fo.client_name, inn: fo.inn, folders: [] }); byClient.get(fo.client_id).folders.push(fo); } });
  let h = `<div class="newbar">${MAIN_TYPES.map((t) => `<button class="btn ${t === 'invoice' ? 'primary' : ''}" data-new="${t}">+ ${T[t].n}</button>`).join('')}</div>
    <div class="filters"><input class="inp" id="dQ" placeholder="Поиск по номеру, названию, клиенту" value="${esc(f.q)}" autocomplete="off">
      <select class="inp" id="dC"><option value="">Все контрагенты</option>${[...new Map(S.folders.map((x) => [x.client_id, x.client_name])).entries()].sort((a, b) => a[1].localeCompare(b[1])).map(([id, n]) => `<option value="${id}" ${f.client === id ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
      <select class="inp" id="dT"><option value="">Все типы</option>${MAIN_TYPES.map((t) => `<option value="${t}" ${f.type === t ? 'selected' : ''}>${T[t].n}</option>`).join('')}</select>
      <span class="toggle ${f.attention ? 'on' : ''}" id="dA"><span class="sw"></span>Требуют внимания</span></div>`;
  let any = false;
  for (const [cid, c] of [...byClient.entries()].sort((a, b) => a[1].name.localeCompare(b[1].name))) {
    const blocks = c.folders.map((fo) => {
      const ds = folderDocs(fo.id).filter((d) => match(d) || annexesOf(d).some(match));
      const filtered = !!(q || f.type || f.attention);
      if (!ds.length && filtered) return '';
      const open = filtered || (S.open[fo.id] ?? fo.status !== 'завершён');
      const fsum = folderDocs(fo.id).filter((d) => d.type === 'invoice').reduce((s, d) => s + Number(d.total), 0);
      const rows = ds.map((d) => docRow(d) + (d.type === 'contract' ? annexesOf(d).map((a) => docRow(a, true)).join('') : '')).join('');
      return `<div class="dfolder"><div class="fh" data-fold="${fo.id}">${svg(open ? ICO.open : ICO.shut)}
          <span class="ft">П-${fo.num} · ${esc(fo.title)}${fo.note ? `<br><span class="dnote" data-fnote="${fo.id}">💬 ${esc(fo.note)}</span>` : ''}</span>
          <button class="iconbtn sm" data-pickall="${fo.id}" title="Отметить все документы папки">☑</button>
          <button class="iconbtn sm" data-fnote="${fo.id}" title="${fo.note ? 'Изменить заметку' : 'Заметка для своих'}">💬</button>
          <button class="chip ${FOLDER_CHIP[fo.status]} stbtn" data-fst="${fo.id}" title="Сменить статус папки">${esc(fo.status)} ▾</button>
          <span class="fsum">${rub(fsum)}</span></div>
        ${open ? rows || '<div class="drow muted" style="cursor:default;grid-template-columns:1fr">Документов пока нет</div>' : ''}</div>`;
    }).join('');
    if (!blocks.trim()) continue;
    any = true;
    h += `<div class="dclient"><div class="ch"><b><a href="#/client/${cid}">${esc(c.name)}</a></b><span class="muted small">ИНН ${esc(c.inn || '—')}</span><span style="flex:1"></span><button class="btn sm" data-newfold="${cid}">+ Папка</button></div>${blocks}</div>`;
  }
  if (!any) h += `<div class="card muted" style="text-align:center">${S.folders.length ? 'Ничего не найдено' : 'Документов пока нет. Нажмите «+ Счёт» или «+ Договор» — контрагента и папку можно создать прямо в документе.'}</div>`;
  S.pick = S.pick.filter((id) => S.list.some((d) => d.id === id));
  if (S.pick.length) {
    const ds = S.pick.map((id) => S.list.find((d) => d.id === id)), sum = ds.filter((d) => d.type === 'invoice').reduce((s, d) => s + Number(d.total), 0);
    h += `<div class="pickbar"><b>Отмечено: ${ds.length}</b>${sum ? `<span class="small muted">счета на ${rub(sum)}</span>` : ''}<span style="flex:1"></span>
      <button class="btn sm" id="pkSt">Статус</button>${can('docs_del') ? '<button class="btn sm" style="color:var(--bad)" id="pkDel">Удалить</button>' : ''}<button class="btn sm" id="pkX" title="Снять отметку">×</button></div>`;
  }
  EL.innerHTML = `<div class="${S.pick.length ? 'picking' : ''}">${h}</div>`;
  const redraw = () => { const y = window.scrollY; drawList().then(() => window.scrollTo(0, y)); };
  let t = null;
  $('#dQ').oninput = (e) => { S.filter.q = e.target.value; clearTimeout(t); t = setTimeout(async () => { await drawList(); const i = $('#dQ'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); };
  $('#dC').onchange = (e) => { S.filter.client = e.target.value; redraw(); };
  $('#dT').onchange = (e) => { S.filter.type = e.target.value; redraw(); };
  $('#dA').onclick = () => { S.filter.attention = !S.filter.attention; redraw(); };
  $$('[data-new]').forEach((b) => { b.onclick = () => newDoc(b.dataset.new, { client_id: S.filter.client || '' }); });
  $$('[data-newfold]').forEach((b) => { b.onclick = () => newFolder(b.dataset.newfold, redraw); });
  $$('[data-fold]').forEach((b) => { b.onclick = (e) => { if (e.target.closest('button,.dnote')) return; const fo = S.folders.find((x) => x.id === b.dataset.fold); S.open[fo.id] = !(S.open[fo.id] ?? fo.status !== 'завершён'); redraw(); }; });
  $$('[data-fst]').forEach((b) => { b.onclick = () => folderStatus(S.folders.find((x) => x.id === b.dataset.fst), redraw); });
  $$('[data-fnote]').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); noteEdit('folder', S.folders.find((x) => x.id === b.dataset.fnote), redraw); }; });
  $$('[data-pickall]').forEach((b) => { b.onclick = () => {
    const ids = folderDocs(b.dataset.pickall).flatMap((x) => [x, ...(x.type === 'contract' ? annexesOf(x) : [])]).map((x) => x.id);
    const all = ids.length && ids.every((i) => S.pick.includes(i));
    S.pick = S.pick.filter((i) => !ids.includes(i)).concat(all ? [] : ids); redraw();
  }; });
  $$('[data-open]').forEach((r) => { r.onclick = (e) => { if (e.target.closest('label.pick,button,.dnote')) return; go('#/doc/' + r.dataset.open); }; });
  $$('[data-pick]').forEach((i) => { i.onchange = () => { S.pick = S.pick.filter((x) => x !== i.dataset.pick); if (i.checked) S.pick.push(i.dataset.pick); redraw(); }; });
  $$('[data-pin]').forEach((b) => { b.onclick = async () => { const d = S.list.find((x) => x.id === b.dataset.pin); try { await app.api.docPin(d.id, !d.pinned); toast(d.pinned ? 'Откреплён' : 'Закреплён вверху папки', 'ok'); redraw(); } catch (e) { toast(errText(e), 'bad'); } }; });
  $$('[data-note]').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); noteEdit('doc', S.list.find((x) => x.id === b.dataset.note), redraw); }; });
  if ($('#pkX')) $('#pkX').onclick = () => { S.pick = []; redraw(); };
  if ($('#pkSt')) $('#pkSt').onclick = () => pickStatus(redraw);
  if ($('#pkDel')) $('#pkDel').onclick = () => pickDel(redraw);
}

function pickStatus(done) {
  const ds = S.pick.map((id) => S.list.find((d) => d.id === id)), skip = ds.filter(isLockedUpd);
  const m = modal(`<h3>Статус подписи для ${ds.length} ${plural(ds.length, ['документа', 'документов', 'документов'])}</h3>
    ${skip.length ? `<div class="alert">Не изменятся: ${skip.map(title).join(', ')} — УПД на подписании или подписан по ЭДО.</div>` : ''}
    <div class="alist">${['не подписан', 'подписан (бумажный вариант)'].map((st) => `<button data-st="${st}"><span class="chip ${DOC_CHIP[st]}">${st}</span></button>`).join('')}</div>
    <p class="small muted">«Подписан ЭЦП» и «на подписании в ЭДО» у УПД ставятся по одному, через проверку в Точке.</p>
    <div class="acts"><button class="btn" data-x>Отмена</button></div>`);
  m.el.querySelector('[data-x]').onclick = m.close;
  $$('[data-st]', m.el).forEach((b) => { b.onclick = async () => {
    let n = 0;
    for (const d of ds) { if (isLockedUpd(d)) continue; try { await app.api.docSetStatus(d.id, b.dataset.st); n++; } catch (e) { toast(title(d) + ': ' + errText(e), 'bad'); } }
    m.close(); S.pick = []; toast(`Статус «${b.dataset.st}»: ${n} ${plural(n, ['документ', 'документа', 'документов'])}`, 'ok'); done();
  }; });
}

function pickDel(done) {
  const ds = S.pick.map((id) => S.list.find((d) => d.id === id)).filter((d) => d.type !== 'annex' || !S.pick.includes(d.parent_id));
  const skip = ds.filter(isLockedUpd), goDs = ds.filter((d) => !isLockedUpd(d));
  const an = goDs.filter((d) => d.type === 'contract').flatMap(annexesOf).filter((a) => !S.pick.includes(a.id));
  const m = modal(`<h3>Удалить ${goDs.length} ${plural(goDs.length, ['документ', 'документа', 'документов'])}?</h3>
    <p>${goDs.map(title).join(', ') || '—'}</p>
    ${an.length ? `<div class="alert">Вместе с договорами в корзину уйдут их приложения: ${an.map(title).join(', ')}.</div>` : ''}
    ${skip.length ? `<div class="alert">Не удалятся: ${skip.map(title).join(', ')} — УПД на подписании или подписан по ЭДО.</div>` : ''}
    <p class="small muted">Документы уйдут в корзину, их можно восстановить 30 дней. Номера не освобождаются.</p>
    <div class="acts"><button class="btn" data-x>Отмена</button>${goDs.length ? '<button class="btn bad" id="mOk">Удалить</button>' : ''}</div>`);
  m.el.querySelector('[data-x]').onclick = m.close;
  if (m.el.querySelector('#mOk')) m.el.querySelector('#mOk').onclick = async () => {
    let n = 0;
    for (const d of goDs) { try { n += await app.api.docTrash(d.id); } catch (e) { toast(title(d) + ': ' + errText(e), 'bad'); } }
    m.close(); S.pick = []; toast(`В корзине: ${n} ${plural(n, ['документ', 'документа', 'документов'])}`, 'ok'); done();
  };
}

// ---------- 2. карточка документа ----------
function itemsTable(d) {
  const disc = d.discount;
  const line = (i) => { const s = i.qty * i.price; const dd = !disc ? 0 : i.disc_type === '%' ? Math.round(s * Math.min(i.disc, 100)) / 100 : Math.min(i.disc, s); return { s, dd, sum: s - dd }; };
  const rows = d.items.map((i, k) => { const l = line(i); return `<tr><td class="n">${k + 1}</td><td class="nm">${esc(i.name)}${i.kind === 'услуга' ? ' <span class="muted small">услуга</span>' : ''}</td><td class="r">${fnum(i.qty)} ${esc(i.unit)}</td><td class="r"><span class="mx">× </span>${money(i.price)}</td>${disc ? `<td class="r">${l.dd ? '<span class="mx">скидка </span>' + money(l.dd) : ''}</td>` : ''}<td class="r s"><b>${money(l.sum)}</b></td></tr>`; }).join('');
  return `<table class="t items" style="margin-top:12px"><thead><tr><th>№</th><th>Наименование</th><th class="r">Кол-во</th><th class="r">Цена</th>${disc ? '<th class="r">Скидка</th>' : ''}<th class="r">Сумма</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="row" style="justify-content:flex-end;align-items:baseline;margin-top:10px;gap:14px"><span class="muted">Всего, без НДС</span><b style="font-size:22px">${money(d.total)}</b></div>`;
}

async function drawCard(id) {
  const [d] = await Promise.all([app.api.docGet(id), loadList()]);
  if (!d) { setTitle('Документ не найден'); EL.innerHTML = '<div class="card muted">Документ не найден — возможно, его удалили. <a href="#/docs">К списку</a></div>'; return; }
  const fo = folderOf(d) || {}, locked = d.type === 'upd' && d.status === 'подписан ЭЦП', onsign = d.type === 'upd' && d.status === 'на подписании в ЭДО';
  setTitle(`${title(d)} от ${dru(d.date)}`);
  const client = await app.api.docClientGet(fo.client_id);
  const sibs = S.list.filter((x) => x.folder_id === d.folder_id).sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || String(a.date).localeCompare(String(b.date)));
  const annexes = d.type === 'contract' ? annexesOf(d) : [];
  const listRow = S.list.find((x) => x.id === d.id) || d;
  const left = `<div class="card dpaper">
      <div class="muted small" style="font-weight:700">${esc(client?.name || '')}${client?.inn ? ' · ИНН ' + esc(client.inn) : ''}</div>
      <h2>${title(d)} от ${dru(d.date)}</h2>
      <dl class="kv" style="margin-top:10px">
        ${d.type === 'annex' && d.title ? `<dt>Название</dt><dd>${esc(d.title)}</dd>` : ''}
        ${d.basis ? `<dt>Основание</dt><dd>${esc(d.basis)}</dd>` : ''}
        ${d.type === 'invoice' ? `<dt>Срок оплаты</dt><dd>${d.due ? 'до ' + dru(d.due) : 'не указан'}</dd>` : ''}
        ${d.type === 'contract' ? `<dt>Предмет</dt><dd>${esc(d.subject || '—')}</dd><dt>Срок оказания услуг</dt><dd>${d.till ? 'до ' + dru(d.till) : '—'}</dd>` : ''}
        ${d.type === 'upd' ? `<dt>Грузополучатель</dt><dd>${d.consignee ? esc([d.cons_name, d.cons_addr].filter(Boolean).join(', ')) : '—'}</dd>` : ''}
      </dl>
      ${d.type === 'contract' ? `<h3 style="margin:16px 0 4px">Приложения</h3>${annexes.map((a) => `<div class="sib" data-go="${a.id}"><b>Приложение №${a.annex_no}${a.title ? ' · ' + esc(a.title) : ''}</b><span>${chips(a)} ${rub(a.total)}</span></div>`).join('') || '<p class="muted">Пока нет. Позиции и суммы договора ведутся в приложениях.</p>'}
        <div class="row" style="justify-content:flex-end;align-items:baseline;margin-top:10px;gap:14px"><span class="muted">Сумма приложений</span><b style="font-size:22px">${money(d.total)}</b></div>` : itemsTable(d)}
      ${d.comment ? `<div class="alert" style="margin-top:14px;background:var(--soft);color:var(--ink)"><span class="muted small">Комментарий для клиента (печатается в документе)</span><br>${esc(d.comment)}</div>` : ''}
      </div>
    <div class="card" id="pfCard"><div class="row" style="justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><h3 style="margin:0">Печатная форма</h3>
      <div class="row" style="gap:10px;align-items:center;flex-wrap:wrap"><label class="row small" id="pfWhoL" style="gap:6px;flex-wrap:nowrap;display:none">Расшифровка: <select id="pfWho" style="width:auto"></select></label><label class="row" style="gap:6px;cursor:pointer;flex-wrap:nowrap;font-weight:600"><input type="checkbox" id="pfSign" style="width:18px;height:18px"> С подписью и печатью</label>${d.type === 'contract' ? '' : '<button class="btn sm" id="pfPrint">Печать</button><button class="btn primary sm" id="pfPdf">Скачать PDF</button><button class="btn sm" id="pfLink" title="Клиент откроет документ в браузере без входа">🔗 Ссылка для клиента</button>'}<button class="btn sm${d.type === 'contract' ? ' primary' : ''}" id="pfWord" style="display:none">Скачать Word</button><button class="btn sm" id="pfMail">✉️ Отправить письмом</button></div></div>
      <div id="pfNote" class="small muted" style="margin-top:6px"></div><div class="preview" id="pfPrev" style="margin-top:10px"><div class="muted small">Готовлю листы…</div></div></div>`;
  let status;
  if (locked) status = `<input value="${d.status}" disabled><span class="small muted">УПД подписан по ЭДО — статус и данные больше не меняются. Исправления — корректировочным документом.</span>${isDir() ? '<button class="btn sm" id="cUnmark" style="margin-top:6px">Снять отметку — поставлена по ошибке</button>' : ''}`;
  else if (onsign) status = `<input value="${d.status}" disabled><span class="small muted">Отправлен клиенту на подпись в Точке. Пока он на подписании, менять его здесь нельзя — иначе клиент подпишет старую версию.</span>`;
  else status = `<select id="cSt">${DOC_ST.filter((s) => (s !== 'черновик' || d.status === 'черновик') && (s !== 'на подписании в ЭДО' || d.type === 'upd')).map((s) => `<option ${s === d.status ? 'selected' : ''}>${s}</option>`).join('')}</select>`;
  const right = `${d.note ? `<div class="card notecard click" id="cNote2"><b>💬 Заметка для своих</b><div class="txt">${esc(d.note)}</div><span class="small muted">клиент её не видит · нажмите, чтобы изменить</span></div>` : ''}
    <div class="card"><div class="muted small" style="font-weight:700">${esc(client?.name || '')} · П-${fo.num} ${esc(fo.title || '')} <button class="chip ${FOLDER_CHIP[fo.status]} stbtn" id="cFst">${esc(fo.status || '')} ▾</button></div>
      <div class="row" style="justify-content:space-between;align-items:center;margin-top:8px"><div class="bigsum">${rub(d.total)}</div><div style="display:flex;gap:6px;flex-wrap:wrap">${chips(listRow)}</div></div>
      ${d.type === 'invoice' ? `<div class="small" style="margin-top:8px">Оплачено ${rub(d.paid || 0)} из ${rub(d.total)}${d.due ? ` · срок до ${dru(d.due)}` : ''}<br><span class="muted">Оплаты будут приходить из Точки Банка — на этапе связи с Точкой.</span></div>` : ''}
      <div class="field" style="margin-top:12px"><label>Статус подписи</label>${status}</div></div>
    <div class="card"><div class="alist">
      <button id="cNote">${svg(ICO.note)}${d.note ? 'Изменить заметку для своих' : 'Заметка для своих'}</button>
      <button id="cBased">${svg(ICO.copy)}Создать документ на основе этого</button>
      ${d.type === 'contract' ? `<button id="cAnnex">${svg(ICO.plus)}Добавить приложение к договору</button>` : ''}
      ${d.type !== 'annex' ? `<button id="cPin">${svg(ICO.pin)}${d.pinned ? 'Открепить' : 'Закрепить вверху папки'}</button>` : ''}
      ${locked ? '' : onsign ? `<button id="cRecall">${svg(ICO.edit)}Отозвать с подписания и исправить</button>` : `<button id="cEdit">${svg(ICO.edit)}${d.type === 'upd' ? 'Редактировать данные УПД' : 'Редактировать'}</button>`}
      ${locked || onsign || !can('docs_del') ? '' : `<hr><button class="bad" id="cDel">${svg(ICO.del)}Удалить</button>`}</div></div>
    <div class="card"><h3 style="margin:0 0 6px">Документы папки</h3>${sibs.map((x) => `<div class="sib ${x.id === d.id ? 'cur' : ''}" data-go="${x.id}"><b>${x.pinned ? '📌 ' : ''}${title(x)}</b><span>${chips(x)}</span></div>`).join('')}</div>
    <div class="card"><h3 style="margin:0 0 6px">История</h3><div class="dhist">${(d.history || []).slice().reverse().map((h) => `<div><span>${new Date(h.at).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })} · ${esc(h.who || '—')}</span><br>${esc(h.what)}</div>`).join('')}</div></div>`;
  EL.innerHTML = `<div style="margin-bottom:12px"><a href="#/docs" class="btn sm">← Документы</a></div><div class="dlayout"><div>${left}</div><div class="rightcol">${right}</div></div>`;
  const re = () => drawCard(id);
  $$('[data-go]').forEach((x) => { if (x.dataset.go !== d.id) x.onclick = () => go('#/doc/' + x.dataset.go); });
  $('#cFst').onclick = () => folderStatus(fo, re);
  $('#cNote').onclick = () => noteEdit('doc', d, re);
  if ($('#cNote2')) $('#cNote2').onclick = () => noteEdit('doc', d, re);
  $('#cBased').onclick = () => basedOn(d);
  if ($('#cAnnex')) $('#cAnnex').onclick = () => addAnnex(d);
  if ($('#cPin')) $('#cPin').onclick = async () => { try { await app.api.docPin(d.id, !d.pinned); toast(d.pinned ? 'Откреплён' : 'Закреплён вверху папки', 'ok'); re(); } catch (e) { toast(errText(e), 'bad'); } };
  if ($('#cEdit')) $('#cEdit').onclick = () => editExisting(d);
  if ($('#cRecall')) $('#cRecall').onclick = () => edoRecall(d, () => editExisting({ ...d, status: 'не подписан' }));
  if ($('#cUnmark')) $('#cUnmark').onclick = () => edoUnmark(d, re);
  if ($('#cDel')) $('#cDel').onclick = () => delDoc(d, annexes);
  if ($('#cSt')) $('#cSt').onchange = async (e) => {
    const st = e.target.value;
    if (d.type === 'upd' && st === 'подписан ЭЦП') { e.target.value = d.status; return edoConfirm(d, re); }
    if (d.type === 'upd' && st === 'на подписании в ЭДО') { e.target.value = d.status; return edoSent(d, re); }
    try { await app.api.docSetStatus(d.id, st); toast('Статус: ' + st, 'ok'); re(); } catch (er) { e.target.value = d.status; toast(errText(er), 'bad'); }
  };
  printForm(d, client, fo).catch((e) => { const b = $('#pfPrev'); if (b) b.innerHTML = `<div class="alert bad">${esc(errText(e))}</div>`; });
}

// ---------- печатная форма (этап 2, часть 1): предпросмотр, «Печать / PDF», подпись и печать ----------
// Подпись — личная, того, кто печатает (миграция 033, владелец 2026-12-05); печать и логотип — общие.
async function printForm(d, client, fo) {
  const prev = $('#pfPrev'); if (!prev) return;
  const isC = d.type === 'contract';
  const [assets, sign, accounts, units] = await Promise.all([app.api.docAssets(), app.api.mySign(), S.accounts.length ? S.accounts : app.api.docAccounts(), S.units.length ? S.units : app.api.docUnits()]);
  S.accounts = accounts; S.units = units;
  const account = accounts.find((a) => a.id === d.account_id) || accounts.find((a) => a.is_default) || accounts[0] || {};
  const par = d.parent_id ? S.list.find((x) => x.id === d.parent_id) : null;
  const ctx = { company: app.refs.settings.company || {}, account, client: client || {}, assets, sign,
    parent: par ? { num: par.num, date: par.date } : { num: contractNum(d) }, okei: Object.fromEntries(units.filter((u) => u.okei).map((u) => [u.name, u.okei])) };
  ctx.folder = { code: fo?.num ? 'П-' + fo.num : '', title: fo?.title || '' };
  // шаблон Word (владелец 2026-12-10): выбранный в документе или по умолчанию для этого вида
  const tpl = tplFor(d, await tplList().catch(() => [])), isW = isC || !!tpl;
  const empty = inputTags(tpl).filter((k) => !String(d.custom?.[k] || '').trim());
  const wordInfo = () => (tpl ? `<div class="alert">${isC ? 'Договор делается' : `${esc(T[d.type]?.n || 'Документ')} делается`} из шаблона Word «${esc(tpl.name)}».${isC ? '' : ' Нужен стандартный вид ERP — выберите его в «Редактировать» → «Шаблон Word».'} «Скачать Word» — готовый файл откроется в Word; PDF из него — «Файл → Сохранить как → PDF».</div>`
    : `<div class="alert">Шаблона «${esc(TPL_TYPES[d.type])}» ещё нет. Загрузите свой файл Word с тегами: <a href="#/doctpl">Документы → Шаблоны</a>. Шаблоны из Эльбы подходят без переделки.</div>`);
  // галочка каждый раз выключена: подпись и печать — дополнительная возможность (владелец 2026-12-05)
  const box = $('#pfSign');
  box.checked = signDefault(d.type);
  // расшифровка подписи (владелец 2026-12-05): по умолчанию — тот, кто печатает; можно напечатать на подпись предпринимателю
  const boss = String(ctx.company.sign || '').trim(), meName = String(sign?.name || '').trim();
  const whoSel = $('#pfWho'); ctx.signer = 'me';
  if (boss && meName && boss.toLowerCase() !== meName.toLowerCase()) {
    whoSel.innerHTML = `<option value="me">я — ${esc(meName)}</option><option value="ip">${esc(boss)} (подпишет сам)</option>`;
    $('#pfWhoL').style.display = '';
    whoSel.onchange = () => { ctx.signer = whoSel.value; const ip = ctx.signer === 'ip'; if (ip) box.checked = false; box.disabled = ip; draw(); };
  }
  const who = () => (ctx.signer === 'ip' ? {} : { basis: sign?.basis });
  const draw = () => {
    ctx.withSign = box.checked;
    if (isW) prev.innerHTML = wordInfo(); else {
    const pages = pagesOf(d, ctx);
    prev.innerHTML = `<div class="pinfo"><span>${pages.length} ${plural(pages.length, ['лист', 'листа', 'листов'])} А4${isLandscape(d) ? ' · альбомный' : ''}</span><span>${esc(d.type === 'invoice' && !account.rs ? 'нет расчётного счёта — QR-кода не будет' : '')}</span></div>` + previewHTML(d, ctx);
    fitPages(prev); }
    const notes = isW ? [] : ['«Скачать PDF» открывает окно печати: выберите принтер «Сохранить как PDF» и нажмите «Сохранить» — в следующий раз браузер предложит его сам.'];
    if (empty.length) notes.push(`В шаблоне есть ваши теги, которые не заполнены: ${empty.map((k) => '«' + esc(k) + '»').join(', ')} — заполните в «Изменить», иначе в Word будет пусто.`);
    if (!ctx.company.name) notes.push('Реквизиты компании не заполнены — «Настройки → Общие → Реквизиты».');
    if (ctx.signer === 'ip') notes.push(`В расшифровке — ${esc(boss)}: подпишет и поставит печать сам. При отправке в Точку для подписи по ЭДО тоже всегда ставится ${esc(boss)}.`);
    else if (!who().basis && meName && meName.toLowerCase() !== boss.toLowerCase()) notes.push('В документе ваше ФИО, но не указана доверенность — добавьте её номер и дату в <a href="#/mysign">«Моя подпись»</a>.');
    if (box.checked && !sign?.data) notes.push('У вас ещё нет своей подписи — <a href="#/mysign">загрузить подпись</a>. Пока в документе будет только печать.');
    if (box.checked && !assets.stamp) notes.push('Печать компании не загружена — её добавляет директор в «Настройки → Общие → Реквизиты».');
    $('#pfNote').innerHTML = notes.join('<br>');
  };
  box.onchange = draw;
  draw();
  let lastW = 0; const ro = new ResizeObserver(() => { if (prev.clientWidth !== lastW) { lastW = prev.clientWidth; fitPages(prev); } }); ro.observe(prev);
  const name = () => `${title(d)} от ${dru(d.date)} — ${(client?.name || '').replace(/[«»"]/g, '')}`;
  const signed = () => box.checked && !!(sign?.data || assets.stamp);
  if ($('#pfPrint')) $('#pfPrint').onclick = () => {
    ctx.withSign = box.checked;
    if (printDoc(d, ctx, name())) app.api.docPrintLog(d.id, signed(), 'print').catch(() => {});
  };
  // «Скачать PDF» (владелец 2026-12-05: «Окно печати сразу»): окно печати браузера с готовыми настройками — лист, поля,
  // альбомный УПД, имя файла; принтер «Сохранить как PDF» браузер запоминает. PDF получается с текстом, а не картинкой.
  const wb = $('#pfWord');
  if (isW && !isC) { ['#pfPrint', '#pfPdf', '#pfLink'].forEach((q) => $(q)?.remove()); wb?.classList.add('primary'); }
  if (tpl && wb) {
    wb.style.display = ''; wb.title = 'Шаблон: ' + tpl.name;
    wb.onclick = async () => {
      ctx.withSign = box.checked; wb.disabled = true;
      try {
        // у договора таблица позиций {ФактурнаяЧасть} — из всех его приложений
        if (d.parent_id && !ctx.parent.till) { const pc = await app.api.docGet(d.parent_id); if (pc) Object.assign(ctx.parent, { num: pc.num, date: pc.date, till: pc.till }); }
        const dd = isC ? { ...d, items: (await Promise.all(annexesOf(d).map((a) => app.api.docGet(a.id)))).flatMap((a) => a?.items || []) } : d;
        const r = await downloadWord(dd, ctx, tpl.id, name());
        app.api.docPrintLog(d.id, r.images.stamp || r.images.sign, `word: по шаблону «${tpl.name}»`).catch(() => {});
        const own = r.missing.filter((k) => tagKind(k) !== 'std' || k === 'ИГК'), std = r.missing.filter((k) => !own.includes(k));
        const msg = [own.length && `не заполнены ваши теги: ${own.join(', ')} — «Изменить» в документе`, std.length && `нет данных: ${std.join(', ')} — реквизиты компании или контрагента`].filter(Boolean);
        toast(msg.length ? `Word скачан, но ${msg.join('; ')}. В файле эти места пустые.` : 'Word скачан. PDF из него — «Файл → Сохранить как → PDF»', msg.length ? 'bad' : 'ok');
      } catch (e) { toast(errText(e), 'bad'); } finally { wb.disabled = false; }
    };
  }
  if ($('#pfPdf')) $('#pfPdf').onclick = () => {
    ctx.withSign = box.checked;
    if (printDoc(d, ctx, name())) app.api.docPrintLog(d.id, signed(), 'pdf').catch(() => {});
  };
  if ($('#pfLink')) $('#pfLink').onclick = () => linkDialog(d, () => drawCard(d.id));
  if ($('#pfMail')) $('#pfMail').onclick = () => mailDialog(d, client, box.checked);
}

// ---------- отправка письмом с Яндекс Почты (этап 2, часть 4; миграция 038, владелец 2026-12-13 — вариант А; прототип «Отправить клиенту») ----------
// Документы папки галочками, связка (договор, счёт, УПД с одним номером и приложения) отмечена сразу. PDF собирает браузер,
// договор — файлом Word из шаблона. Письмо уходит с почты компании через помощника на сервере; запись — в истории каждого документа.
export const MAIL_TPL = 'Здравствуйте, {ИмяКонтр}!\nНаправляем документы: {СписокДокументов}.\n\nС уважением, {Менеджер}\n{Компания}, {Телефон}';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const fileSafe = (s) => String(s).replace(/[\\/:*?"<>|«»]+/g, ' ').replace(/\s+/g, ' ').trim();
async function ctxFor(d, client, withSign) {
  const [assets, sign, accounts, units] = await Promise.all([app.api.docAssets(), app.api.mySign(), S.accounts.length ? S.accounts : app.api.docAccounts(), S.units.length ? S.units : app.api.docUnits()]);
  S.accounts = accounts; S.units = units;
  let parent = { num: contractNum(d) };
  if (d.parent_id) { const pc = S.list.find((x) => x.id === d.parent_id) || await app.api.docGet(d.parent_id); if (pc) parent = { num: pc.num, date: pc.date, till: pc.till }; }
  return { company: app.refs.settings.company || {}, client: client || {}, assets, sign, withSign, signer: 'me', parent,
    account: accounts.find((a) => a.id === d.account_id) || accounts.find((a) => a.is_default) || accounts[0] || {},
    okei: Object.fromEntries(units.filter((u) => u.okei).map((u) => [u.name, u.okei])) };
}
async function mailDialog(d, client, signOn) {
  const co = app.refs.settings.company || {}, mail = app.refs.settings.mail || {};
  const tpls = await tplList().catch(() => []), conTpl = tplDefault(tpls, 'contract');
  const setNum = norm(d.type === 'annex' ? contractNum(d) : d.num);
  const keyOf = (x) => norm(x.type === 'annex' ? contractNum(x) : x.num);
  const all = folderDocs(d.folder_id).flatMap((x) => [x, ...(x.type === 'contract' ? annexesOf(x) : [])]);
  // в списке папки нет поля «шаблон» — берём его из самих документов, иначе «стандартный вид» не отличить от шаблона по умолчанию (проверка 2026-12-18)
  await Promise.all(all.map(async (x) => { if (!('template' in x)) x.template = (await app.api.docGet(x.id).catch(() => null))?.template ?? null; }));
  const can = (x) => x.type !== 'contract' || !!conTpl;
  const sel = Object.fromEntries(all.map((x) => [x.id, can(x) && (x.id === d.id || (!!setNum && keyOf(x) === setNum))]));
  const rep = String(client?.rep_name || '').trim().split(/\s+/);
  const nameTo = rep.length >= 3 ? rep.slice(1).join(' ') : rep.length === 2 ? rep[1] : 'коллеги';
  const m = modal(`<h3>Отправить письмом</h3>
    <div class="field"><label>Кому</label><input id="mTo" type="email" multiple value="${esc(client?.doc_email || client?.email || '')}" placeholder="почта клиента; несколько — через запятую"></div>
    <div class="field" style="margin-top:10px"><label>Документы в письме</label><div class="mlist">${all.map((x) => `<label class="mrow${x.parent_id ? ' sub' : ''}${can(x) ? '' : ' off'}"><input type="checkbox" data-id="${x.id}" ${sel[x.id] ? 'checked' : ''} ${can(x) ? '' : 'disabled'}><span style="flex:1"><b>${esc(title(x))}</b> от ${dru(x.date)}${x.type === 'contract' ? ` <span class="small muted">${conTpl ? '· файлом Word' : '· нет шаблона Word — загрузите в «Шаблонах»'}</span>` : tplFor(x, tpls) ? ' <span class="small muted">· файлом Word</span>' : ''}</span><span class="small muted">${x.total != null ? rub(x.total) : ''}</span></label>`).join('')}</div>
      <div class="row" style="gap:8px;margin-top:6px;flex-wrap:wrap">${setNum ? `<button class="btn sm" data-pick="set">Только связка №${esc(d.type === 'annex' ? contractNum(d) : d.num)}</button>` : ''}<button class="btn sm" data-pick="all">Все</button><button class="btn sm" data-pick="none">Снять все</button></div></div>
    <div class="field" style="margin-top:10px"><label>Тема</label><input id="mSubj"></div>
    <div class="field" style="margin-top:10px"><label>Текст письма</label><textarea id="mBody" rows="7"></textarea></div>
    <div class="row" style="gap:14px;margin-top:8px;flex-wrap:wrap"><label class="row" style="gap:6px;flex-wrap:nowrap;cursor:pointer"><input type="checkbox" id="mSign" ${signOn ? 'checked' : ''} style="width:18px;height:18px"> С подписью и печатью</label>
      <label class="row" style="gap:6px;flex-wrap:nowrap;cursor:pointer"><input type="checkbox" id="mLink" style="width:18px;height:18px"> Добавить ссылку на просмотр</label></div>
    <p class="small muted" id="mSum"></p><div class="small" id="mProg"></div>
    <div class="acts"><button class="btn" data-x>Отмена</button><button class="btn primary" id="mSend">Отправить</button></div>`, { wide: true });
  const $m = (q) => m.el.querySelector(q);
  $m('[data-x]').onclick = m.close;
  const picked = () => all.filter((x) => sel[x.id]);
  let edited = false;
  const fill = () => {
    const ch = picked();
    const list = ch.map((x) => `${x.type === 'annex' ? `приложение № ${x.annex_no} к договору № ${contractNum(x)}` : `${lc(T[x.type].n)} № ${x.num}`} от ${dru(x.date)}${x.type === 'invoice' && x.total != null ? ' на сумму ' + rub(x.total) : ''}`).join(', ');
    const nums = new Set(ch.map(keyOf));
    $m('#mSubj').value = !ch.length ? '' : nums.size === 1
      ? `${ch.map((x) => (x.type === 'annex' ? 'Приложение №' + x.annex_no : T[x.type].n)).join(', ')} № ${ch[0].type === 'annex' ? contractNum(ch[0]) : ch[0].num}${co.name ? ' — ' + co.name : ''}`
      : `${ch.map((x) => (x.type === 'annex' ? `Приложение №${x.annex_no} к договору №${contractNum(x)}` : `${T[x.type].n} №${x.num}`)).join(', ')}${co.name ? ' — ' + co.name : ''}`;
    if (!edited) $m('#mBody').value = (mail.tpl || MAIL_TPL).split('{ИмяКонтр}').join(nameTo).split('{СписокДокументов}').join(list || '—')
      .split('{Менеджер}').join(app.me?.full_name || '').split('{Компания}').join(co.name || '').split('{Телефон}').join(co.phone || '').replace(/, \n/g, '\n').replace(/[ ,]+$/gm, '');
    const from = mail.login || co.email;
    const isWd = (x) => !!tplFor(x, tpls);
    $m('#mSum').innerHTML = `Вложений: ${ch.length} (${[ch.some((x) => !isWd(x)) && 'PDF', ch.some(isWd) && 'Word по шаблону'].filter(Boolean).join(' и ') || '—'}). `
      + (from ? `Письмо уйдёт с ${esc(from)} (Яндекс Почта), ответ клиента придёт на почту, с которой вы входите в ERP. Запись появится в истории каждого документа.` : 'Адрес почты компании не указан — «Настройки → Общие → Подключения».');
  };
  $m('#mBody').oninput = () => { edited = true; };
  m.el.querySelectorAll('[data-id]').forEach((c) => { c.onchange = () => { sel[c.dataset.id] = c.checked; fill(); }; });
  m.el.querySelectorAll('[data-pick]').forEach((b) => { b.onclick = () => {
    all.forEach((x) => { sel[x.id] = can(x) && (b.dataset.pick === 'all' || (b.dataset.pick === 'set' && keyOf(x) === setNum)); });
    m.el.querySelectorAll('[data-id]').forEach((c) => { c.checked = sel[c.dataset.id]; }); fill();
  }; });
  fill();
  $m('#mSend').onclick = async () => {
    const ch = picked(), to = $m('#mTo').value.trim(), signed = $m('#mSign').checked;
    if (!ch.length) return toast('Отметьте хотя бы один документ', 'bad');
    const bad = to.split(/\s*[,;]\s*/).filter(Boolean).find((a) => !EMAIL_RE.test(a));
    if (!to || bad) return toast(bad ? `Проверьте адрес «${bad}»` : 'Укажите почту клиента в поле «Кому»', 'bad');
    const btn = $m('#mSend'), prog = $m('#mProg'); btn.disabled = true;
    try {
      const files = [];
      for (const [k, x] of ch.entries()) {
        prog.textContent = `Готовлю файлы: ${k + 1} из ${ch.length}…`;
        const full = await app.api.docGet(x.id); if (!full) throw new Error('E76: документ не найден — возможно, его удалили');
        const ctx = await ctxFor(full, client, signed), name = fileSafe(`${title(full)} от ${dru(full.date)}`);
        const wt = tplFor(full, tpls);
        if (wt) {   // документ по шаблону Word (договор — всегда) уходит файлом Word, как он выглядит в шаблоне
          const dd = full.type === 'contract' ? { ...full, items: (await Promise.all(annexesOf(full).map((a) => app.api.docGet(a.id)))).flatMap((a) => a?.items || []) } : full;
          const r = await wordBytes(dd, ctx, wt.id);
          files.push({ name: name + '.docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', b64: toB64(r.bytes) });
        } else {
          const blob = await pdfBlob(full, ctx); if (!blob) continue;
          files.push({ name: name + '.pdf', type: 'application/pdf', b64: toB64(new Uint8Array(await blob.arrayBuffer())) });
        }
      }
      let body = $m('#mBody').value;
      const viewable = ch.filter((x) => !tplFor(x, tpls)).map((x) => x.id);   // ссылка показывает стандартный вид — документы по шаблону Word туда не кладём
      if ($m('#mLink').checked && viewable.length) body += `\n\nДокументы можно посмотреть и скачать по ссылке: ${shareUrl(await app.api.docLinkMake(viewable))}`;
      prog.textContent = 'Отправляю письмо…';
      const r = await app.api.docMail({ doc_ids: ch.map((x) => x.id), to, subject: $m('#mSubj').value.trim(), body, signed, files });
      m.close(); toast(`Письмо отправлено на ${r?.to || to}`, 'ok'); drawCard(d.id);
    } catch (e) { prog.textContent = ''; btn.disabled = false; toast(errText(e), 'bad'); }
  };
}

// ---------- ссылка для клиента (этап 2, часть 3; миграция 037, прототип «Доступ по ссылке») ----------
// Клиент открывает документ без входа (страница s.html) и сохраняет PDF. Ссылку можно выключить, видно, когда клиент открывал.
const shareUrl = (id) => new URL('s.html' + (new URLSearchParams(location.search).has('mock') ? '?mock' : '') + '#' + id, location.href.replace(/[?#].*$/, '').replace(/[^/]*$/, '')).href;
async function copyText(t, inp) {
  try { await navigator.clipboard.writeText(t); } catch { if (inp) { inp.select(); document.execCommand('copy'); } }
  toast('Ссылка скопирована — вставьте её в WhatsApp, Telegram или письмо', 'ok');
}
function linkDialog(d, done) {
  const m = modal('<h3>Ссылка для клиента</h3><div class="muted small">Загрузка…</div>');
  const close = m.close; m.close = () => { close(); done(); };
  const when = (x) => new Date(x).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const draw = async () => {
    let ls;
    try { ls = await app.api.docLinksOf(d.id); } catch (e) { m.el.innerHTML = `<h3>Ссылка для клиента</h3><div class="alert bad">${esc(errText(e))}</div><div class="acts"><button class="btn" data-x>Закрыть</button></div>`; m.el.querySelector('[data-x]').onclick = m.close; return; }
    m.el.innerHTML = `<h3>Ссылка для клиента</h3>
      <p class="small muted" style="margin-top:0">Клиент откроет ${esc(lc(T[d.type].n))} в браузере без входа и сможет сохранить PDF. Заметки для своих, история, подпись и печать по ссылке не видны. Ссылку можно выключить в любой момент.</p>
      ${ls.length ? ls.map((l) => `<div class="linkbox"><input class="inp" readonly value="${esc(shareUrl(l.id))}"><button class="btn primary sm" data-copy="${l.id}">Скопировать</button>${navigator.share ? `<button class="btn sm" data-send="${l.id}">Отправить…</button>` : ''}</div>
        <p class="small">Включена ${when(l.created_at)}${l.author ? ' · ' + esc(l.author) : ''}. ${+l.view_count ? `<b>Клиент открывал ${l.view_count} ${plural(+l.view_count, ['раз', 'раза', 'раз'])}: ${l.views.map(when).join(', ')}</b>` : '<span class="muted">Клиент ещё не открывал.</span>'}</p>
        <div class="row" style="gap:8px;flex-wrap:wrap"><a class="btn sm" href="${esc(shareUrl(l.id))}" target="_blank" rel="noopener">Посмотреть, как видит клиент</a><button class="btn sm" data-off="${l.id}">Выключить ссылку</button></div>`).join('<hr>')
        : '<p>Доступ по ссылке выключен.</p><button class="btn primary" id="lkOn">Включить и скопировать ссылку</button>'}
      <div class="acts"><button class="btn" data-x>Готово</button></div>`;
    m.el.querySelector('[data-x]').onclick = m.close;
    m.el.querySelectorAll('[data-copy]').forEach((b) => { b.onclick = () => copyText(shareUrl(b.dataset.copy), b.previousElementSibling); });
    m.el.querySelectorAll('[data-send]').forEach((b) => { b.onclick = () => navigator.share({ title: title(d), url: shareUrl(b.dataset.send) }).catch(() => {}); });
    m.el.querySelectorAll('[data-off]').forEach((b) => { b.onclick = async () => {
      try { await app.api.docLinkOff(b.dataset.off); toast('Ссылка выключена: по ней больше ничего не откроется', 'ok'); draw(); } catch (e) { toast(errText(e), 'bad'); }
    }; });
    const on = m.el.querySelector('#lkOn');
    if (on) on.onclick = async () => {
      on.disabled = true;
      try { const id = await app.api.docLinkMake([d.id]); await draw(); copyText(shareUrl(id), m.el.querySelector('.linkbox input')); }
      catch (e) { on.disabled = false; toast(errText(e), 'bad'); }
    };
  };
  draw();
}

// ---------- «Моя подпись»: у каждого сотрудника своя, видна только ему (владелец 2026-12-05) ----------
async function drawMySign() {
  setTitle('Моя подпись');
  const me = await app.api.mySign();
  EL.innerHTML = `<div style="margin-bottom:12px"><a href="#/docs" class="btn sm">← Документы</a></div>
    <div class="card" style="max-width:720px"><h2 style="margin-top:0">Моя подпись для документов</h2>
      <p class="small muted" style="margin-top:0">Подпись хранится только за вашим аккаунтом: её не видят и не могут поставить другие сотрудники, даже директор. Она ставится в документы, которые печатаете или отправляете вы, когда включено «С подписью и печатью». В истории документа остаётся запись, кто его распечатал.</p>
      <div class="grid2" style="align-items:start">
        <div><div class="field"><label>Ваше имя в документах</label><input value="${esc(me.name || '')}" disabled><span class="small muted">Берётся из карточки сотрудника — исправляет директор в «Настройки → Сотрудники».</span></div>
          <div class="field"><label>Должность</label><input id="msPost" value="${esc(me.post || '')}" placeholder="например, Менеджер; у руководителя — пусто"></div>
          <div class="field"><label>Основание подписи</label><input id="msBasis" value="${esc(me.basis || '')}" placeholder="по доверенности № 3 от 01.12.2026"><span class="small muted">Если подписываете не вы как руководитель, а по доверенности — укажите её. Руководителю — пусто.</span></div></div>
        <div><div class="field"><label>Картинка подписи</label>
          <div id="msImg" style="border:1px dashed var(--line);border-radius:12px;min-height:120px;display:flex;align-items:center;justify-content:center;background:#fff">${me.data ? `<img src="${me.data}" style="max-width:100%;max-height:140px">` : '<span class="muted small">подписи пока нет</span>'}</div>
          <div class="row" style="gap:8px;margin-top:8px;flex-wrap:wrap"><label class="btn sm" style="cursor:pointer">${me.data ? 'Заменить' : 'Загрузить'} скан или фото<input type="file" id="msFile" accept="image/*" hidden></label>${me.data ? '<button class="btn sm bad" id="msDel">Удалить</button>' : ''}</div>
          <p class="small muted">Распишитесь синей ручкой на чистом белом листе, отсканируйте или сфотографируйте без тени. Фон бумаги программа уберёт сама — подпись в документе будет выглядеть как на скане.</p></div></div></div>
      <div class="row" style="justify-content:flex-end"><button class="btn primary" id="msSave">Сохранить</button></div></div>`;
  let data = null;
  $('#msFile').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { data = await cleanScan(f, { maxSide: 700 }); $('#msImg').innerHTML = `<img src="${data}" style="max-width:100%;max-height:140px">`; toast('Фон убран — проверьте и нажмите «Сохранить»'); }
    catch (er) { toast(errText(er), 'bad'); }
  };
  if ($('#msDel')) $('#msDel').onclick = () => { data = ''; $('#msImg').innerHTML = '<span class="muted small">подпись будет удалена после «Сохранить»</span>'; };
  $('#msSave').onclick = async () => {
    try { await app.api.mySignSet(data, $('#msPost').value, $('#msBasis').value); toast('Подпись сохранена', 'ok'); drawMySign(); } catch (er) { toast(errText(er), 'bad'); }
  };
}

// подпись УПД по ЭДО (решение владельца 2026-12-04): Точка не сообщает о подписи — отметка вручную, только через проверку
function edoSent(d, done) {
  const m = modal(`<h3>УПД № ${esc(d.num)} отправлен на подпись?</h3><p>Отметьте, когда в Точке нажали «Отправить на подпись».</p>
    <p class="small muted">Пока документ на подписании, менять его в программе нельзя: иначе клиент подпишет старую версию, а у нас будет новая. Если нужно исправить — кнопка «Отозвать с подписания и исправить».</p>
    <div class="acts"><button class="btn" data-x>Отмена</button><button class="btn primary" id="mOk">Да, отправил</button></div>`);
  m.el.querySelector('[data-x]').onclick = m.close;
  m.el.querySelector('#mOk').onclick = async () => { try { await app.api.docSetStatus(d.id, 'на подписании в ЭДО'); m.close(); toast('УПД на подписании в ЭДО', 'ok'); done(); } catch (e) { toast(errText(e), 'bad'); } };
}
function edoConfirm(d, done) {
  const m = modal(`<h3>Отметить УПД № ${esc(d.num)} подписанным по ЭДО?</h3>
    <div class="alert">Точка пока не передаёт программе, что документ подписан по ЭДО, поэтому проверьте сами: Точка → «Документооборот» → УПД № ${esc(d.num)} — статус «Подписан» с обеих сторон.</div>
    <label class="row" style="gap:8px;align-items:flex-start;margin-top:10px;cursor:pointer;flex-wrap:nowrap"><input type="checkbox" id="mChk" style="width:18px;height:18px"><span>Проверил в Точке: подписан обеими сторонами</span></label>
    <p class="small muted">После отметки УПД нельзя будет изменить или удалить — только корректировочным документом. Ошибочную отметку может снять директор.</p>
    <div class="acts"><button class="btn" data-x>Отмена</button><button class="btn primary" id="mOk" disabled>Отметить подписанным</button></div>`);
  m.el.querySelector('[data-x]').onclick = m.close;
  m.el.querySelector('#mChk').onchange = (e) => { m.el.querySelector('#mOk').disabled = !e.target.checked; };
  m.el.querySelector('#mOk').onclick = async () => { try { await app.api.docSetStatus(d.id, 'подписан ЭЦП', true); m.close(); toast('УПД подписан ЭЦП', 'ok'); done(); } catch (e) { toast(errText(e), 'bad'); } };
}
function edoUnmark(d, done) {
  const m = modal(`<h3>Снять отметку «подписан ЭЦП»?</h3><p class="small muted">Только если отметку поставили по ошибке и в Точке УПД № ${esc(d.num)} на самом деле не подписан. Документ снова можно будет править.</p>
    <div class="field"><label>Причина (попадёт в историю)</label><input id="mWhy" placeholder="например: отметили не тот УПД"></div>
    <div class="acts"><button class="btn" data-x>Отмена</button><button class="btn primary" id="mOk">Снять отметку</button></div>`);
  m.el.querySelector('[data-x]').onclick = m.close;
  m.el.querySelector('#mOk').onclick = async () => {
    const w = m.el.querySelector('#mWhy').value.trim(); if (!w) return toast('Напишите причину', 'bad');
    try { await app.api.docEdoUnmark(d.id, w); m.close(); toast('Отметка снята', 'ok'); done(); } catch (e) { toast(errText(e), 'bad'); }
  };
}
function edoRecall(d, done) {
  const m = modal(`<h3>Исправить УПД № ${esc(d.num)}, который на подписании</h3>
    <ol style="padding-left:20px;margin:0 0 10px"><li>В Точке отзовите документ с подписания.</li><li>Нажмите «Отозвал — исправить». УПД откроется для правки.</li><li>После сохранения отправьте новую версию на подпись снова.</li></ol>
    <p class="small muted">Когда подключим Точку, программа сначала будет удалять старую версию в Точке; если клиент успел подписать, Точка не даст её удалить, и правка не начнётся.</p>
    <div class="acts"><button class="btn" data-x>Отмена</button><button class="btn primary" id="mOk">Отозвал — исправить</button></div>`);
  m.el.querySelector('[data-x]').onclick = m.close;
  m.el.querySelector('#mOk').onclick = async () => { try { await app.api.docEdoRecall(d.id); m.close(); toast('УПД снят с подписания — можно исправлять', 'ok'); done(); } catch (e) { toast(errText(e), 'bad'); } };
}
function delDoc(d, annexes) {
  const m = modal(`<h3>Удалить ${title(d)}?</h3>${annexes.length ? `<div class="alert">Вместе с договором в корзину уйдут его приложения: ${annexes.map((a) => '№' + a.annex_no).join(', ')}.</div>` : ''}
    <p class="muted">Документ уйдёт в корзину, его можно будет восстановить 30 дней. Номер не освобождается: следующий автоматический номер останется прежним, чтобы не было двух документов с одним номером.</p>
    <div class="acts"><button class="btn" data-x>Отмена</button><button class="btn bad" id="mOk">Удалить</button></div>`);
  m.el.querySelector('[data-x]').onclick = m.close;
  m.el.querySelector('#mOk').onclick = async () => {
    try { const n = await app.api.docTrash(d.id); m.close(); toast(n > 1 ? `В корзине: договор и ${n - 1} прил.` : 'Документ в корзине', 'ok'); go('#/docs'); } catch (e) { toast(errText(e), 'bad'); }
  };
}
function basedOn(d) {
  const opts = d.type === 'contract' ? ['invoice', 'annex'] : d.type === 'annex' ? ['invoice', 'upd', 'act'] : d.type === 'invoice' ? ['upd', 'act', 'contract'] : ['invoice', 'act'];
  const m = modal(`<h3>Создать на основе: ${title(d)}</h3><p class="muted small">Скопируются контрагент, папка${d.type === 'contract' ? '' : ' и позиции'}. Основанием станет этот документ.</p>
    <div class="alist">${opts.map((t) => `<button data-t="${t}"><span class="dic ${t}">${T[t].s}</span>${t === 'annex' ? 'Приложение к договору' : T[t].n}</button>`).join('')}</div>
    <div class="acts"><button class="btn" data-x>Отмена</button></div>`);
  m.el.querySelector('[data-x]').onclick = m.close;
  $$('[data-t]', m.el).forEach((b) => { b.onclick = () => { m.close(); b.dataset.t === 'annex' ? addAnnex(d) : createFrom(d, b.dataset.t); }; });
}

// ---------- 3. редактор ----------
const blank = (type) => ({ id: null, type, num: '', auto: false, date: today(), due: '', folder_id: '', client_id: '', parent_id: null, account_id: '', basis: '', title: '', subject: '', till: '',
  consignee: false, cons_name: '', cons_addr: '', discount: false, comment: '', note: '', template: '', custom: {}, items: [], status: 'черновик' });
// свои теги шаблона и ИГК: пустые не храним
const cleanCustom = (d) => Object.fromEntries(Object.entries(d.custom || {}).map(([k, v]) => [k, String(v ?? '').trim()]).filter(([, v]) => v));
const cleanItems = (items) => (items || []).map((i) => ({ name: i.name, kind: i.kind || 'товар', qty: Number(i.qty), unit: i.unit || 'шт', price: Number(i.price), disc: Number(i.disc) || 0, disc_type: i.disc_type || '₽' }));

function newDoc(type, pre = {}) {
  S.draft = { ...blank(type), ...pre, _back: '#/docs' };
  if (S.draft.client_id && !S.draft.folder_id) { const fs = S.folders.filter((f) => f.client_id === S.draft.client_id); if (fs.length === 1) S.draft.folder_id = fs[0].id; }
  go('#/docedit/new');
}
async function createFrom(src, type) {
  let items = src.items || [];
  if (src.type === 'contract') items = (await Promise.all(annexesOf(src).map((a) => app.api.docGet(a.id)))).flatMap((a) => a?.items || []);
  const discount = src.type === 'contract' ? false : !!src.discount;
  const basis = `${src.type === 'annex' ? `Приложение № ${src.annex_no} к договору № ${contractNum(src)}` : `${T[src.type].n} № ${src.num}`} от ${dru(src.date)}`;
  const fo = folderOf(src);
  const d = { ...blank(type), folder_id: src.folder_id, client_id: fo?.client_id || '', account_id: src.account_id || '', discount, basis, _back: '#/doc/' + src.id,
    custom: src.custom?.ИГК ? { ИГК: src.custom.ИГК } : {},
    items: type === 'contract' ? [] : cleanItems(items).map((i) => ({ ...i, disc: discount ? i.disc : 0 })) };
  const setNum = src.type === 'annex' ? contractNum(src) : src.num;
  if (SET_TYPES.includes(type) && setNum && !(await app.api.docNumTaken(type, +d.date.slice(0, 4), setNum, null))) d.num = setNum;
  if (type === 'contract') { d.subject = 'изготовление рекламной продукции'; d.till = `${d.date.slice(0, 4)}-12-31`; }
  S.draft = d; go('#/docedit/new');
}
function addAnnex(c) {
  const fo = folderOf(c);
  S.draft = { ...blank('annex'), parent_id: c.id, _parentNum: c.num, folder_id: c.folder_id, client_id: fo?.client_id || '', account_id: c.account_id || '', title: 'Спецификация', _back: '#/doc/' + c.id,
    custom: c.custom?.ИГК ? { ИГК: c.custom.ИГК } : {} };
  go('#/docedit/new');
}
async function editExisting(d) {
  const fo = folderOf(d) || {};
  const parent = d.parent_id ? S.list.find((x) => x.id === d.parent_id) : null;
  S.draft = { ...blank(d.type), ...d, due: d.due || '', basis: d.basis || '', title: d.title || '', subject: d.subject || '', till: d.till || '', cons_name: d.cons_name || '', cons_addr: d.cons_addr || '',
    comment: d.comment || '', note: d.note || '', template: d.template || '', custom: { ...(d.custom || {}) }, account_id: d.account_id || '', client_id: fo.client_id, items: cleanItems(d.items), auto: false, _saved: d.num, _parentNum: parent?.num || contractNum(d), _back: '#/doc/' + d.id };
  go('#/docedit/' + d.id);
}

const lineSum = (d, i) => { const s = (Number(i.qty) || 0) * (Number(i.price) || 0); return s - (!d.discount || !i.disc ? 0 : i.disc_type === '%' ? Math.round(s * Math.min(i.disc, 100)) / 100 : Math.min(i.disc, s)); };
const draftTotal = (d) => d.items.reduce((s, i) => s + lineSum(d, i), 0);
const discTotal = (d) => d.items.reduce((s, i) => s + (i.qty * i.price - lineSum(d, i)), 0);

async function drawEdit(arg) {
  const d = S.draft;
  if (!d || (arg !== 'new' && d.id !== arg)) {
    if (arg && arg !== 'new') { await loadList(); const x = await app.api.docGet(arg); if (x) return editExisting(x); }
    go('#/docs'); return;
  }
  if (isLockedUpd(d) && d.id) { toast('УПД на подписании или подписан по ЭДО — править его нельзя', 'bad'); go('#/doc/' + d.id); return; }
  [S.clients, S.units, S.accounts, S.tpls] = await Promise.all([app.api.docClients(), app.api.docUnits(), app.api.docAccounts(), tplList(true).catch(() => []), loadList()]);
  if (!d.custom) d.custom = {};
  const tpls = tplsOf(S.tpls, d.type), tpl = tplFor(d, S.tpls), ctags = inputTags(tpl).filter((x) => x !== 'ИГК');
  if (!d.account_id) d.account_id = S.accounts.find((a) => a.is_default)?.id || '';
  setTitle(`${d.id ? 'Редактирование: ' : 'Новый документ: '}${d.type === 'annex' ? 'приложение к договору №' + (d._parentNum || '') : T[d.type].n + (d.num ? ' №' + d.num : '')}`);
  const fo = S.folders.find((f) => f.id === d.folder_id), cid = fo ? fo.client_id : d.client_id;
  const folders = S.folders.filter((f) => f.client_id === cid);
  const setN = SET_TYPES.includes(d.type) && d.folder_id ? setNumOf(d.folder_id, d.id) : '';
  const hasItems = d.type !== 'contract';
  const annexNo = d.type === 'annex' ? (d.annex_no || Math.max(0, ...annexesOf({ id: d.parent_id }).map((x) => x.annex_no)) + 1) : '';   // окончательно номер даёт база
  EL.innerHTML = `<div style="margin-bottom:12px"><a href="${d._back || '#/docs'}" class="btn sm" id="eBack">← Назад</a></div>
    <div style="max-width:980px">
    <div class="card"><div class="grid3">
      <div class="field"><label>Тип</label><input value="${d.type === 'annex' ? 'Приложение к договору' : T[d.type].n}" disabled></div>
      <div class="field"><label>Номер</label>${d.type === 'annex' ? `<input value="${esc(d.num || (d._parentNum || '') + '/' + annexNo)}" disabled>`
        : `<input id="eNum" value="${esc(d.num)}" placeholder="не присвоен" autocomplete="off"><div class="numbtns"><button class="btn sm" id="eAuto">Взять следующий номер</button>${setN && norm(setN) !== norm(d.num) ? `<button class="btn sm" id="eSet">Номер связки ${esc(setN)}</button>` : ''}</div>`}
        <span class="small" id="eNumInfo"></span></div>
      <div class="field"><label>Дата</label><input type="date" id="eDate" value="${d.date}"></div></div>
    <div class="grid2" style="margin-top:12px">
      <div class="field"><label>Контрагент</label>${d.type === 'annex' ? `<input value="${esc(S.clients.find((c) => c.id === cid)?.name || '')}" disabled>`
        : `<div class="ccombo"><input id="eCli" value="${esc(S.clients.find((c) => c.id === cid)?.name || '')}" placeholder="название или ИНН — ищем у нас и в реестре ФНС" autocomplete="off"></div>`}
        ${cid ? `<a href="#/client/${cid}" class="small muted">показать реквизиты</a>` : ''}</div>
      <div class="field"><label>Папка (заказ)</label>${d.type === 'annex' ? `<input value="${esc(fo ? 'П-' + fo.num + ' · ' + fo.title : '')}" disabled>`
        : `<select id="eFol" class="${d.folder_id ? '' : 'empty'}" ${cid ? '' : 'disabled'}><option value="">${cid ? '— выберите папку —' : 'сначала выберите контрагента'}</option>${folders.map((f) => `<option value="${f.id}" ${f.id === d.folder_id ? 'selected' : ''}>П-${f.num} · ${esc(f.title)}</option>`).join('')}${cid ? '<option value="+">+ Новая папка</option>' : ''}</select>`}</div>
      <div class="field"><label>Наш расчётный счёт</label>${S.accounts.length ? `<select id="eAcc">${S.accounts.map((a) => `<option value="${a.id}" ${a.id === d.account_id ? 'selected' : ''}>${esc(a.name)} · …${esc(String(a.rs).slice(-4))}</option>`).join('')}</select>`
        : `<input value="не заведён" disabled><span class="small muted">${isDir() ? 'Добавьте его: Настройки → Общие → Расчётные счета.' : 'Директор добавит его в «Настройки → Общие → Расчётные счета».'}</span>`}</div>
      ${d.type === 'annex' ? `<div class="field"><label>Название приложения</label><input id="eTitle" value="${esc(d.title)}"></div>`
        : `<div class="field"><label>Основание</label><input id="eBasis" value="${esc(d.basis)}" placeholder="например, Договор № а90 от 20.11.2026"></div>`}
      ${d.type === 'invoice' ? `<div class="field"><label>Срок оплаты <span class="muted">— необязательно</span></label><div class="row" style="gap:6px;flex-wrap:nowrap;align-items:center"><input type="date" id="eDue" style="flex:1;min-width:0" value="${d.due}">${d.due ? '<button class="btn sm" id="eDueX" title="Очистить срок оплаты">×</button>' : ''}</div>
        <div class="row" style="gap:6px;margin-top:6px">${[3, 5, 10].map((n) => `<button class="btn sm" data-due="${n}">+${n} дн.</button>`).join('')}</div></div>` : ''}
      ${d.type === 'contract' ? `<div class="field"><label>Предмет договора</label><input id="eSubj" value="${esc(d.subject)}"></div><div class="field"><label>Срок оказания услуг до</label><input type="date" id="eTill" value="${d.till}"></div>` : ''}
      ${IGK_TYPES.includes(d.type) ? `<div class="field"><label>ИГК <span class="muted">— идентификатор госконтракта, если есть</span></label><input id="eIgk" value="${esc(d.custom.ИГК || '')}" placeholder="для госзаказчиков; попадёт в УПД, строка (8)" autocomplete="off"></div>` : ''}
      ${['invoice', 'act', 'offer'].includes(d.type) ? `<div class="field" style="grid-column:1/-1"><label>Комментарий для клиента <span class="muted">(будет в документе)</span></label><textarea id="eCom" rows="2" placeholder="например: макет согласован 03.12, срок изготовления 5 рабочих дней">${esc(d.comment)}</textarea></div>` : ''}
    </div>
    ${hasItems ? `<div class="row" style="margin-top:12px;gap:8px;align-items:center">
      ${d.type === 'upd' ? `<span class="toggle ${d.consignee ? 'on' : ''}" id="eCons"><span class="sw"></span>Грузополучатель отдельно</span><button class="qbtn" id="eConsQ" title="Что это?">?</button>` : ''}
      <span class="toggle ${d.discount ? 'on' : ''}" id="eDisc"><span class="sw"></span>Документ со скидкой</span></div>
      ${d.type === 'upd' && d.consignee ? `<div class="grid2" style="margin-top:10px"><div class="field"><label>Грузополучатель</label><input id="eConsN" value="${esc(d.cons_name)}" placeholder="например, ООО «Альфа-Строй», магазин в Бийске"></div><div class="field"><label>Адрес грузополучателя</label><input id="eConsA" value="${esc(d.cons_addr)}"></div></div>` : ''}` : ''}
    </div>
    ${tpls.length ? `<div class="card"><h3 style="margin:0 0 8px">Шаблон Word</h3><div class="grid2"><div class="field"><label>Шаблон</label><select id="eTpl">${d.type === 'contract' ? '' : `<option value="${STD}" ${tpl ? '' : 'selected'}>Стандартный вид ERP (без Word)</option>`}${tpls.map((t) => `<option value="${t.id}" ${t.id === tpl?.id ? 'selected' : ''}>${esc(t.name)}${t.is_default ? ' (по умолчанию)' : ''}</option>`).join('')}</select></div>
      ${ctags.map((k) => `<div class="field"><label>${esc(k)} <span class="muted">— ваш тег</span></label><input data-ct="${esc(k)}" value="${esc(d.custom[k] || '')}" autocomplete="off"></div>`).join('')}</div>
      ${ctags.length ? '' : '<p class="small muted" style="margin:6px 0 0">Своих тегов в шаблоне нет — всё заполнится само.</p>'}</div>` : ''}
    ${d.type === 'contract' ? `<div class="card"><h3 style="margin:0 0 8px">Приложения к договору</h3>${!d.id ? '<p class="muted">Приложения добавляются после сохранения договора.</p>'
        : annexesOf(d).map((a) => `<div class="sib" data-go="${a.id}"><b>Приложение №${a.annex_no}${a.title ? ' · ' + esc(a.title) : ''}</b><span>${rub(a.total)}</span></div>`).join('') || '<p class="muted">Пока нет. Позиции и суммы договора ведутся в приложениях.</p>'}
        <button class="btn sm" style="margin-top:8px" id="eSaveAnnex">Сохранить договор и добавить приложение</button></div>`
      : `<div class="card"><h3 style="margin:0 0 8px">Позиции</h3><div class="itlist" id="eItems"></div>
        <div class="row" style="justify-content:flex-end;align-items:baseline;margin-top:12px;gap:14px">${d.discount ? '<span class="muted">Скидка <b id="eDtot"></b></span>' : ''}<span class="muted">Всего к оплате, без НДС</span><b id="eTot" style="font-size:24px"></b></div></div>`}
    <div class="card notecard"><h3 style="margin:0 0 4px">💬 Заметка для своих · <span class="small muted">клиент не видит</span></h3><p class="small muted" style="margin:0 0 8px">Видят только менеджеры и директор. В документ, письмо и ссылку для клиента не попадает.</p><textarea id="eNote" rows="2" placeholder="например: клиент просил оригиналы с водителем">${esc(d.note)}</textarea></div>
    <div class="row" style="gap:8px;margin-bottom:30px"><button class="btn primary" id="eSave">Сохранить</button><button class="btn" id="eCancel">Отмена</button></div></div>`;
  bindEdit(d);
}

function bindEdit(d) {
  const val = (id, f, ev = 'oninput') => { const e = $(id); if (e) e[ev] = () => { d[f] = e.value; }; };
  val('#eBasis', 'basis'); val('#eTitle', 'title'); val('#eSubj', 'subject'); val('#eTill', 'till'); val('#eCom', 'comment'); val('#eNote', 'note'); val('#eConsN', 'cons_name'); val('#eConsA', 'cons_addr');
  if ($('#eAcc')) $('#eAcc').onchange = (e) => { d.account_id = e.target.value; };
  if ($('#eIgk')) $('#eIgk').oninput = (e) => { d.custom.ИГК = e.target.value; };
  if ($('#eTpl')) $('#eTpl').onchange = (e) => { d.template = e.target.value; drawEdit(d.id || 'new'); };
  $$('[data-ct]').forEach((i) => { i.oninput = () => { d.custom[i.dataset.ct] = i.value; }; });
  $('#eDate').oninput = (e) => { d.date = e.target.value; numInfo(d); };
  if ($('#eDue')) $('#eDue').oninput = (e) => { d.due = e.target.value; };
  if ($('#eDueX')) $('#eDueX').onclick = () => { d.due = ''; drawEdit(d.id || 'new'); };
  $$('[data-due]').forEach((b) => { b.onclick = () => { d.due = addDays(d.date || today(), +b.dataset.due); drawEdit(d.id || 'new'); }; });
  if ($('#eCons')) $('#eCons').onclick = () => { d.consignee = !d.consignee; drawEdit(d.id || 'new'); };
  if ($('#eConsQ')) $('#eConsQ').onclick = () => { const m = modal(`<h3>Грузополучатель</h3><p>${esc(CONS_HINT)}</p><div class="acts"><button class="btn" data-x>Понятно</button></div>`); m.el.querySelector('[data-x]').onclick = m.close; };
  if ($('#eDisc')) $('#eDisc').onclick = () => { d.discount = !d.discount; drawEdit(d.id || 'new'); };
  if ($('#eNum')) {
    $('#eNum').oninput = (e) => { d.num = e.target.value.replace(/[<>&"']/g, '').trim(); d.auto = false; numInfo(d); };
    $('#eAuto').onclick = async () => { d.num = await app.api.docNextNum(d.type, +(d.date || today()).slice(0, 4)); d.auto = true; $('#eNum').value = d.num; numInfo(d); };
    if ($('#eSet')) $('#eSet').onclick = async () => {
      const n = setNumOf(d.folder_id, d.id);
      if (await app.api.docNumTaken(d.type, +(d.date || today()).slice(0, 4), n, d.id)) return toast(`${T[d.type].n} №${n} уже есть — номер связки занят`, 'bad');
      d.num = n; d.auto = false; drawEdit(d.id || 'new');
    };
  }
  if ($('#eCli')) {
    const pick = (id) => {
      d.client_id = id; d.folder_id = '';
      const fs = S.folders.filter((f) => f.client_id === id); if (fs.length === 1) d.folder_id = fs[0].id;
      drawEdit(d.id || 'new');
    };
    const created = async (id) => { S.clients = await app.api.docClients(); pick(id); };
    clientSearch($('#eCli'), {
      current: () => S.clients.find((c) => c.id === d.client_id)?.name || '',
      onLocal: (c) => pick(c.id),
      onFns: (x) => clientForm(fromFns(x), created),
      onManual: (q) => clientForm(/^\d{10}(\d{2})?$/.test(q.replace(/\s/g, '')) ? { inn: q.replace(/\s/g, ''), accounts: [] } : { name: q, accounts: [] }, created),
    });
  }
  if ($('#eFol')) $('#eFol').onchange = (e) => {
    const v = e.target.value;
    if (v === '+') { e.target.value = d.folder_id || ''; return newFolder(d.client_id || S.folders.find((f) => f.id === d.folder_id)?.client_id, (id) => { d.folder_id = id; drawEdit(d.id || 'new'); }); }
    d.folder_id = v; drawEdit(d.id || 'new');
  };
  $$('[data-go]').forEach((x) => { x.onclick = () => go('#/docedit/' + x.dataset.go); });
  $('#eCancel').onclick = () => { const b = d._back || '#/docs'; S.draft = null; go(b); };
  $('#eBack').onclick = () => { S.draft = null; };
  $('#eSave').onclick = (ev) => save(d, ev.target);
  if ($('#eSaveAnnex')) $('#eSaveAnnex').onclick = async (ev) => { const id = await save(d, ev.target, true); if (id) { await loadList(); addAnnex(S.list.find((x) => x.id === id)); } };
  if ($('#eItems')) drawItems(d);
  numInfo(d);
}

let numT = null;
function numInfo(d) {
  const el = $('#eNumInfo'); if (!el) return;
  if (d.type === 'annex') { el.innerHTML = '<span class="muted">номер внутри договора</span>'; return; }
  if (!d.num) { el.innerHTML = '<span class="muted">номер присвоится автоматически при сохранении</span>'; return; }
  if (d.auto) { el.innerHTML = '<span style="color:var(--ok);font-weight:700">автоматический номер, закрепится при сохранении</span>'; return; }
  const same = S.list.filter((x) => x.folder_id === d.folder_id && x.id !== d.id && x.type !== 'annex' && norm(x.num) === norm(d.num));
  const base = d._saved && norm(d._saved) === norm(d.num) ? '<span class="muted">номер сохранён' + (same.length ? ' · общий с: ' + same.map((x) => lc(T[x.type].n)).join(', ') : '') + '</span>'
    : same.length ? '<span style="color:var(--ok);font-weight:700">номер связки: ' + same.map((x) => lc(T[x.type].n)).join(', ') + '</span>' : '<span class="muted">номер введён вручную</span>';
  el.innerHTML = base;
  clearTimeout(numT);
  numT = setTimeout(async () => {
    const taken = await app.api.docNumTaken(d.type, +(d.date || today()).slice(0, 4), d.num, d.id).catch(() => false);
    if (taken && $('#eNumInfo')) $('#eNumInfo').innerHTML = `<span style="color:var(--bad);font-weight:700">${T[d.type].n} с таким номером уже есть</span>`;
  }, 300);
}

function unitOptions(sel) {
  return S.units.map((u) => `<option ${u.name === sel ? 'selected' : ''}>${esc(u.name)}</option>`).join('') + (S.units.some((u) => u.name === sel) ? '' : `<option selected>${esc(sel)}</option>`) + '<option value="+">+ другая…</option>';
}
function drawItems(d) {
  const box = $('#eItems');
  box.innerHTML = d.items.map((i, k) => `<div class="itm" data-k="${k}"><div class="itm-top"><span class="itn">${k + 1}</span><input data-f="name" value="${esc(i.name)}" placeholder="Наименование" autocomplete="off"><button class="x" data-del="${k}" title="Удалить строку">×</button></div>
    <div class="itm-f"><label>Кол-во<input data-f="qty" inputmode="decimal" value="${fnum(i.qty)}"></label>
      <label>Ед.<select data-f="unit">${unitOptions(i.unit)}</select></label>
      <label>Цена, ₽<input data-f="price" inputmode="decimal" value="${fnum(i.price)}"></label>
      ${d.discount ? `<label class="wide">Скидка<div class="disc"><input data-f="disc" inputmode="decimal" value="${i.disc ? fnum(i.disc) : ''}" placeholder="0"><select data-f="disc_type"><option ${i.disc_type !== '%' ? 'selected' : ''}>₽</option><option ${i.disc_type === '%' ? 'selected' : ''}>%</option></select></div></label>` : ''}
      <label>Тип<select data-f="kind"><option ${i.kind === 'товар' ? 'selected' : ''}>товар</option><option ${i.kind === 'услуга' ? 'selected' : ''}>услуга</option></select></label>
      <div class="itsum">Сумма<b data-sum="${k}">${money(lineSum(d, i))}</b></div></div></div>`).join('')
    + '<div class="itm newrow"><div class="itm-top"><input id="eNew" placeholder="+ новая позиция — начните вводить наименование" autocomplete="off"></div></div>';
  const totals = () => { if ($('#eTot')) $('#eTot').textContent = money(draftTotal(d)); if ($('#eDtot')) $('#eDtot').textContent = money(discTotal(d)); };
  totals();
  $$('.itm[data-k]', box).forEach((row) => {
    const k = +row.dataset.k, i = d.items[k];
    $$('[data-f]', row).forEach((inp) => {
      const f = inp.dataset.f;
      if (f === 'unit') { inp.onchange = () => { if (inp.value === '+') { inp.value = i.unit; addUnit((n) => { i.unit = n; drawItems(d); }); } else i.unit = inp.value; }; return; }
      if (f === 'kind' || f === 'disc_type') { inp.onchange = () => { i[f] = inp.value; fix(i); refresh(); }; return; }
      inp.oninput = () => {
        if (f === 'name') { i.name = inp.value; hints(row, i, d); return; }
        i[f] = Math.max(pnum(inp.value), 0); fix(i); refresh();
      };
      if (f === 'name') { inp.onfocus = () => hints(row, i, d); inp.onblur = () => setTimeout(() => row.querySelector('.sugg')?.remove(), 150); }
    });
    function fix(x) { if (x.disc_type === '%' && x.disc > 100) x.disc = 100; if (x.disc_type !== '%' && x.disc > x.qty * x.price) x.disc = x.qty * x.price; }
    function refresh() { row.querySelector(`[data-sum="${k}"]`).textContent = money(lineSum(d, i)); totals(); }
  });
  $$('[data-del]', box).forEach((b) => { b.onclick = () => { d.items.splice(+b.dataset.del, 1); drawItems(d); }; });
  $('#eNew').oninput = (e) => {
    d.items.push({ name: e.target.value, kind: 'товар', qty: 1, unit: 'шт', price: 0, disc: 0, disc_type: '₽' });
    drawItems(d);
    const el = $(`#eItems .itm[data-k="${d.items.length - 1}"] [data-f="name"]`); el.focus(); el.setSelectionRange(el.value.length, el.value.length); el.dispatchEvent(new Event('input'));
  };
}

// подсказки наименований — из прошлых документов (раздела «Позиции» нет, решение 2026-12-04)
let hintT = null;
function hints(row, i, d) {
  clearTimeout(hintT);
  hintT = setTimeout(async () => {
    const q = i.name.trim();
    row.querySelector('.sugg')?.remove();
    if (q.length < 2) return;
    const list = (await app.api.docItemHints(q).catch(() => [])).filter((h) => h.name.toLowerCase() !== q.toLowerCase()).slice(0, 8);
    if (!list.length || document.activeElement !== row.querySelector('[data-f="name"]')) return;
    const box = document.createElement('div'); box.className = 'sugg';
    box.innerHTML = list.map((h, j) => `<div data-j="${j}"><b style="font-weight:600">${esc(h.name)}</b><span>${money(h.price)} / ${esc(h.unit)}</span></div>`).join('');
    row.querySelector('.itm-top').append(box);
    $$('[data-j]', box).forEach((x) => { x.onmousedown = (e) => {
      e.preventDefault(); const h = list[+x.dataset.j];
      Object.assign(i, { name: h.name, unit: h.unit, price: Number(h.price), kind: h.kind });
      drawItems(d);
    }; });
  }, 200);
}

function addUnit(done) {
  const m = modal(`<h3>Новая единица измерения</h3>
    <div class="grid2"><div class="field"><label>Обозначение в документе</label><input id="uN" placeholder="например, тираж"></div><div class="field"><label>Код по ОКЕИ (если есть)</label><input id="uC" inputmode="numeric" placeholder="например, 736 — рулон"></div></div>
    <p class="small muted">В счёте, договоре и акте можно писать любую единицу. В УПД графа 2 — код по ОКЕИ; если кода нет, в УПД будет прочерк, это допускается.</p>
    <div class="acts"><button class="btn" data-x>Отмена</button><button class="btn primary" id="mOk">Добавить</button></div>`);
  m.el.querySelector('[data-x]').onclick = m.close;
  m.el.querySelector('#mOk').onclick = async () => {
    const n = m.el.querySelector('#uN').value.replace(/['"<>\\]/g, '').trim();
    if (!n) return toast('Введите обозначение', 'bad');
    try { await app.api.docUnitAdd(n, m.el.querySelector('#uC').value); S.units = await app.api.docUnits(); m.close(); toast(`Единица «${n}» добавлена в справочник`, 'ok'); done(n); }
    catch (e) { toast(errText(e), 'bad'); }
  };
}

async function save(d, btn, stay = false) {
  if (!d.date) return toast('Укажите дату документа', 'bad');
  if (d.type === 'invoice' && d.due && d.due < d.date) return toast('Срок оплаты раньше даты счёта — поправьте срок или очистите его', 'bad');
  if (d.type !== 'annex' && !d.client_id && !d.folder_id) return toast('Выберите контрагента', 'bad');
  if (d.type !== 'annex' && !d.folder_id) return toast('Выберите папку (заказ) или создайте новую', 'bad');
  const items = d.items.filter((i) => String(i.name).trim());
  if (d.type !== 'contract' && !items.length) return toast('Добавьте хотя бы одну позицию', 'bad');
  if (items.some((i) => !(Number(i.qty) > 0))) return toast('Количество в каждой строке должно быть больше нуля', 'bad');
  if (d.type !== 'contract' && !(draftTotal({ ...d, items }) > 0)) return toast('Сумма документа должна быть больше нуля', 'bad');
  btn.disabled = true;
  try {
    const p = { id: d.id, type: d.type, folder_id: d.folder_id, parent_id: d.parent_id, num: d.num, auto: d.auto, date: d.date, due: d.due, account_id: d.account_id, basis: d.basis, title: d.title,
      subject: d.subject, till: d.till, consignee: d.consignee, cons_name: d.cons_name, cons_addr: d.cons_addr, discount: d.discount, comment: d.comment, note: d.note, template: d.template || null, custom: cleanCustom(d), items };
    const r = await app.api.docSave(p);
    S.draft = null;
    toast(r.msg || `Сохранено: ${d.type === 'annex' ? 'приложение ' + r.num : T[d.type].n + ' №' + r.num}`, r.msg ? '' : 'ok');
    if (!stay) go('#/doc/' + r.id);
    return r.id;
  } catch (e) { btn.disabled = false; toast(errText(e), 'bad'); return null; }
}

// ---------- 4. контрагенты ----------
async function drawClients() {
  setTitle('Контрагенты');
  S.clients = await app.api.docClients();
  EL.innerHTML = `<div class="newbar"><button class="btn primary" id="clNew">+ Контрагент</button></div>
    <div class="card" style="padding:6px 8px"><table class="t"><thead><tr><th>Название</th><th class="r">Документов</th><th class="r">Долг по счетам</th></tr></thead><tbody>
    ${S.clients.map((c) => `<tr class="pick" data-cl="${c.id}"><td><b>${esc(c.name)}</b><div class="small muted">ИНН ${esc(c.inn || '—')}${c.kpp ? ' · КПП ' + esc(c.kpp) : ''}</div></td><td class="r">${c.docs}</td><td class="r">${Number(c.debt) ? `<b style="color:var(--warn)">${rub(c.debt)}</b>` : '—'}</td></tr>`).join('')
      || '<tr><td colspan="3" class="muted">Контрагентов пока нет</td></tr>'}</tbody></table></div>
    <p class="small muted">Здесь клиенты с ИНН или с документами. Клиенты из заказов без ИНН появятся тут, когда им заполнят реквизиты.</p>`;
  $('#clNew').onclick = () => clientForm(null, (id) => go('#/client/' + id));
  $$('[data-cl]').forEach((r) => { r.onclick = () => go('#/client/' + r.dataset.cl); });
}

async function drawClient(id) {
  const [c] = await Promise.all([app.api.docClientGet(id), loadList()]);
  if (!c) { setTitle('Контрагент не найден'); EL.innerHTML = '<div class="card muted">Контрагент не найден. <a href="#/clients">К списку</a></div>'; return; }
  setTitle(c.name);
  const fs = S.folders.filter((f) => f.client_id === id), inv = S.list.filter((d) => d.client_id === id && d.type === 'invoice');
  const billed = inv.reduce((s, d) => s + Number(d.total), 0), got = inv.reduce((s, d) => s + Number(d.paid || 0), 0);
  const kv = [['ИНН / КПП', [c.inn, c.kpp].filter(Boolean).join(' / ')], ['ОГРН', c.ogrn], ['Адрес', c.legal_addr], ['Телефон', c.phone], ['Эл. почта', c.email], ['Почта для документов', c.doc_email],
    ['Подписант', [c.rep_post, c.rep_name].filter(Boolean).join(' ')], ['В лице', c.rep_face], ['На основании', c.rep_basis]];
  EL.innerHTML = `<div style="margin-bottom:12px"><a href="#/clients" class="btn sm">← Контрагенты</a></div>
    <div class="grid2"><div class="card"><div class="row" style="justify-content:space-between;align-items:center"><h2 style="margin:0">Реквизиты</h2><button class="btn sm" id="clEdit">Изменить</button></div>
      <dl class="kv" style="margin-top:12px">${kv.map(([k, v]) => `<dt>${k}</dt><dd>${v ? esc(v) : '<span class="muted">—</span>'}</dd>`).join('')}</dl></div>
    <div class="card"><h2>Расчётные счета</h2>${(c.accounts || []).map((a) => `<div class="dacc"><div style="flex:1"><b>${esc(a.bank)}</b><div class="small muted">р/с ${esc(a.rs)} · БИК ${esc(a.bik)}${a.ks ? ' · к/с ' + esc(a.ks) : ''}</div></div>${a.main ? '<span class="chip ok nodot">основной</span>' : ''}</div>`).join('') || '<p class="muted">Счетов нет. Добавьте их кнопкой «Изменить» в реквизитах.</p>'}</div></div>
    <div class="card"><h2>Взаиморасчёты</h2><div class="grid3"><div><div class="muted small">Выставлено счетов</div><b style="font-size:20px">${rub(billed)}</b></div><div><div class="muted small">Оплачено по счетам</div><b style="font-size:20px">${rub(got)}</b></div>
      <div><div class="muted small">${billed - got > 0 ? 'Долг клиента' : 'Долга нет'}</div><b style="font-size:20px;color:${billed - got > 0 ? 'var(--warn)' : 'var(--ok)'}">${rub(Math.max(billed - got, 0))}</b></div></div>
      <p class="small muted">Оплаты будут приходить из Точки Банка, акт сверки — на этапе связи с Точкой.</p></div>
    <div class="card"><h2>Папки и документы</h2>${fs.map((f) => `<div class="sib" data-f="${f.id}"><b>П-${f.num} · ${esc(f.title)}</b><span class="chip ${FOLDER_CHIP[f.status]}">${esc(f.status)}</span></div>`).join('') || '<p class="muted">Пока нет</p>'}
      <div class="row" style="gap:8px;margin-top:10px"><button class="btn sm" id="clFold">+ Папка</button><button class="btn sm primary" id="clInv">+ Счёт</button><button class="btn sm" id="clCon">+ Договор</button></div></div>`;
  $('#clEdit').onclick = () => clientForm(c, () => drawClient(id));
  $('#clFold').onclick = () => newFolder(id, () => drawClient(id));
  $('#clInv').onclick = () => newDoc('invoice', { client_id: id });
  $('#clCon').onclick = () => newDoc('contract', { client_id: id });
  $$('[data-f]').forEach((x) => { x.onclick = () => { S.filter = { q: '', client: id, type: '', attention: false }; S.open[x.dataset.f] = true; go('#/docs'); }; });
}

// ---------- корзина ----------
async function drawTrash() {
  setTitle('Корзина документов');
  if (!can('docs_del')) { EL.innerHTML = '<div class="card muted">Корзина видна тем, кто может удалять документы.</div>'; return; }
  const rows = await app.api.docTrashList();
  EL.innerHTML = `<div class="card" style="padding:6px 8px"><table class="t"><thead><tr><th>Документ</th><th>Клиент · папка</th><th>Удалён</th><th class="r">Сумма</th><th></th></tr></thead><tbody>
    ${rows.map((d) => `<tr><td><span class="dic ${d.type}" style="display:inline-grid;margin-right:8px">${T[d.type].s}</span><b>${title(d)}</b> <span class="muted small">от ${dru(d.date)}</span></td><td class="small">${esc(d.client_name)} · ${esc(d.folder_code)}</td>
      <td class="small">${new Date(d.deleted_at).toLocaleDateString('ru-RU')}</td><td class="r">${rub(d.total)}</td><td class="r"><button class="btn sm" data-rs="${d.id}">Восстановить</button></td></tr>`).join('')
      || '<tr><td colspan="5" class="muted">Корзина пуста</td></tr>'}</tbody></table></div>
    <p class="small muted">Удалённые документы хранятся здесь 30 дней. Договор восстанавливается вместе с приложениями. Номер удалённого документа больше не выдаётся.</p>`;
  $$('[data-rs]').forEach((b) => { b.onclick = async () => { try { await app.api.docRestore(b.dataset.rs); toast('Документ восстановлен', 'ok'); drawTrash(); } catch (e) { toast(errText(e), 'bad'); } }; });
}

// наши расчётные счета: показываются в «Настройки → Общие → Расчётные счета» (владелец 2026-12-05)
export async function drawAccounts(box) {
  const drawAgain = () => drawAccounts(box);
  if (!isDir()) { box.innerHTML = '<div class="card muted">Наши расчётные счета ведёт директор.</div>'; return; }
  S.accounts = await app.api.docAccounts();
  box.innerHTML = `<div class="card"><h2>Наши расчётные счета</h2><p class="muted small" style="margin-top:0">Этот счёт подставляется в счёт, договор и УПД. В документе его можно сменить. Счёт по умолчанию — отмечен.</p>
    ${S.accounts.map((a) => `<div class="dacc"><input type="radio" name="accDef" data-def="${a.id}" ${a.is_default ? 'checked' : ''} style="width:18px;height:18px"><div style="flex:1;min-width:200px"><b>${esc(a.name)}</b><div class="small muted">${esc(a.bank)} · р/с ${esc(a.rs)} · БИК ${esc(a.bik)}${a.ks ? ' · к/с ' + esc(a.ks) : ''}</div></div>
      ${a.is_default ? '<span class="chip ok nodot">по умолчанию</span>' : ''}<button class="btn sm" data-ed="${a.id}">Изменить</button><button class="btn sm" data-off="${a.id}">Убрать</button></div>`).join('') || '<p class="muted">Счетов пока нет.</p>'}
    <button class="btn sm primary" id="accNew" style="margin-top:10px">+ Расчётный счёт</button></div>`;
  const form = (a = {}) => {
    const m = modal(`<h3>${a.id ? 'Расчётный счёт' : 'Новый расчётный счёт'}</h3><div class="grid2">
      ${[['name', 'Как показывать', 'например, Точка — основной'], ['bank', 'Банк', 'ООО «Банк Точка»'], ['bik', 'БИК', '9 цифр'], ['rs', 'Расчётный счёт', '20 цифр'], ['ks', 'Корр. счёт', '20 цифр']]
        .map(([k, l, ph]) => `<div class="field"><label>${l}</label><input data-k="${k}" value="${esc(a[k] || '')}" placeholder="${ph}"></div>`).join('')}</div>
      <div class="acts"><button class="btn" data-x>Отмена</button><button class="btn primary" id="mOk">Сохранить</button></div>`);
    m.el.querySelector('[data-x]').onclick = m.close;
    const bikIn = m.el.querySelector('[data-k="bik"]');
    bikIn.oninput = async () => {
      const b = await bankByBik(bikIn.value); if (!b) return;
      m.el.querySelector('[data-k="bank"]').value = b.bank; if (b.ks) m.el.querySelector('[data-k="ks"]').value = b.ks;
      const nm = m.el.querySelector('[data-k="name"]'); if (!nm.value) nm.value = b.bank.replace(/^(ООО|ПАО|АО)\s*/, '').replace(/["«»]/g, '');
    };
    m.el.querySelector('#mOk').onclick = async () => {
      const p = { id: a.id || null, is_default: !!a.is_default }; $$('[data-k]', m.el).forEach((i) => { p[i.dataset.k] = i.value.trim(); });
      p.bik = p.bik.replace(/\D/g, ''); p.rs = p.rs.replace(/\D/g, ''); p.ks = p.ks.replace(/\D/g, '');
      try { await app.api.docAccountSave(p); m.close(); toast('Счёт сохранён', 'ok'); drawAgain(); } catch (e) { toast(errText(e), 'bad'); }
    };
  };
  box.querySelector('#accNew').onclick = () => form();
  $$('[data-ed]', box).forEach((b) => { b.onclick = () => form(S.accounts.find((a) => a.id === b.dataset.ed)); });
  $$('[data-def]', box).forEach((b) => { b.onchange = async () => { const a = S.accounts.find((x) => x.id === b.dataset.def); try { await app.api.docAccountSave({ ...a, is_default: true }); toast('Счёт по умолчанию: ' + a.name, 'ok'); drawAgain(); } catch (e) { toast(errText(e), 'bad'); } }; });
  $$('[data-off]', box).forEach((b) => { b.onclick = async () => {
    const a = S.accounts.find((x) => x.id === b.dataset.off);
    if (!confirm(`Убрать счёт «${a.name}» из списка? В уже созданных документах он останется.`)) return;
    try { await app.api.docAccountOff(a.id); toast('Счёт убран', 'ok'); drawAgain(); } catch (e) { toast(errText(e), 'bad'); }
  }; });
}
