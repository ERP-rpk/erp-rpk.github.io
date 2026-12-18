// Замечания и идеи сотрудников (владелец 2026-12-12; описание docs/features/feedback.md).
// Кнопка «Замечание» на каждой странице → окно: вид, текст (можно голосом), «Показать место», фото.
// Страница, роль, размер экрана и последние ошибки программы прикладываются сами.
// Экран «Замечания»: свои записи со статусом и ответом; директор — все, отвечает и меняет статус.
import { app, setTitle } from './app.js?v=be5c2be';
import { $, $$, esc, toast, errText, modal, ROLE } from './ui.js?v=be5c2be';

export const FB_KINDS = [['неудобно', '😣', 'Неудобно'], ['ошибка', '🐞', 'Ошибка'], ['идея', '💡', 'Идея'], ['нравится', '👍', 'Нравится']];
const ST = ['новое', 'принято', 'сделано', 'не будем'];
const ST_CHIP = { новое: 'warn', принято: 'blue', сделано: 'ok', 'не будем': '' };
const kindOf = (k) => FB_KINDS.find((x) => x[0] === k) || ['', '💬', k];
const dt = (s) => new Date(s).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

// последние ошибки программы — помогают понять «ошибку» без расспросов
const ERRS = [];
const keepErr = (m) => { ERRS.push(String(m).slice(0, 300)); if (ERRS.length > 5) ERRS.shift(); };
window.addEventListener('error', (e) => keepErr(e.message));
window.addEventListener('unhandledrejection', (e) => keepErr(e.reason?.message || e.reason));

// ---------- кнопка на каждой странице ----------
export function mountFeedback() {
  if ($('#fbBtn')) return;
  const b = document.createElement('button');
  b.id = 'fbBtn'; b.className = 'fbbtn'; b.type = 'button'; b.title = 'Написать замечание или идею по этой странице';
  b.innerHTML = '<span class="fbi">💬</span><span class="fbt">Замечание</span><span class="dot hidden" id="fbDot"></span>';
  b.onclick = () => openForm();
  document.body.append(b);
  refreshDot();
  setInterval(refreshDot, 5 * 60 * 1000);
}
async function refreshDot() {
  try { const n = await app.api.fbUnseen(); const d = $('#fbDot'); if (d) { d.textContent = n; d.classList.toggle('hidden', !n); } } catch { /* без связи — позже */ }
}

// ---------- окно замечания ----------
const draft = { kind: '', text: '', place: null, photo: null };
function openForm() {
  const m = modal(`<h3 style="margin-bottom:4px">Замечание или идея</h3>
    <p class="small muted" style="margin:0 0 10px">Пишите сразу, как только что-то неудобно — исправим, пока не привыкли. Страница прикрепится сама.</p>
    <div class="fbkinds">${FB_KINDS.map(([k, i, t]) => `<button type="button" class="fbk${draft.kind === k ? ' on' : ''}" data-k="${k}"><span>${i}</span>${t}</button>`).join('')}</div>
    <div class="fbtxt"><textarea id="fbText" rows="4" placeholder="Что случилось или что придумали? Например: «кнопка Сохранить далеко, приходится листать»">${esc(draft.text)}</textarea>
      ${SR ? '<button type="button" class="fbmic" id="fbMic" title="Надиктовать голосом">🎤</button>' : ''}</div>
    <div class="fbatt">
      <button type="button" class="btn sm" id="fbPlace">📍 Показать место</button>
      <label class="btn sm" style="cursor:pointer">📷 Фото или снимок<input type="file" id="fbFile" accept="image/*" hidden></label>
    </div>
    <div id="fbAtt" class="small"></div>
    <div class="acts" style="justify-content:space-between;align-items:center"><a href="#/feedback" id="fbMine" class="small">Мои замечания</a>
      <span><button class="btn" data-x>Отмена</button> <button class="btn primary" id="fbSend">Отправить</button></span></div>`);
  const el = m.el, ta = el.querySelector('#fbText');
  const drawAtt = () => {
    el.querySelector('#fbAtt').innerHTML = [
      draft.place && `<div class="fbchip">📍 Место: «${esc(draft.place.text || draft.place.tag)}» <button type="button" data-rm="place" title="Убрать">×</button></div>`,
      draft.photo && `<div class="fbchip"><img src="${draft.photo}" alt=""> Фото приложено <button type="button" data-rm="photo" title="Убрать">×</button></div>`,
    ].filter(Boolean).join('');
    $$('[data-rm]', el).forEach((x) => { x.onclick = () => { draft[x.dataset.rm] = null; drawAtt(); }; });
  };
  drawAtt();
  $$('.fbk', el).forEach((x) => { x.onclick = () => { draft.kind = x.dataset.k; $$('.fbk', el).forEach((y) => y.classList.toggle('on', y === x)); }; });
  ta.oninput = () => { draft.text = ta.value; };
  setTimeout(() => ta.focus(), 50);
  const close = () => { stopMic(); m.close(); };
  el.querySelector('[data-x]').onclick = close;
  el.querySelector('#fbMine').onclick = () => close();
  el.querySelector('#fbFile').onchange = async (e) => { const f = e.target.files[0]; if (f) { draft.photo = await shrink(f).catch(() => null); if (!draft.photo) toast('Не удалось прочитать картинку', 'bad'); drawAtt(); } };
  el.onpaste = async (e) => {
    const it = [...(e.clipboardData?.items || [])].find((x) => x.type.startsWith('image/'));
    if (!it) return; e.preventDefault(); draft.photo = await shrink(it.getAsFile()).catch(() => null); drawAtt(); toast('Снимок экрана вставлен', 'ok');
  };
  el.querySelector('#fbPlace').onclick = () => { stopMic(); m.el.parentElement.style.display = 'none'; pickPlace((p) => { if (p) draft.place = p; m.el.parentElement.style.display = ''; drawAtt(); }); };
  if (SR) el.querySelector('#fbMic').onclick = () => toggleMic(ta, el.querySelector('#fbMic'));
  el.querySelector('#fbSend').onclick = async (ev) => {
    draft.text = ta.value;
    if (!draft.kind) { toast('Выберите сверху: неудобно, ошибка, идея или нравится', 'bad'); return; }
    if (!draft.text.trim()) { toast('Напишите пару слов', 'bad'); ta.focus(); return; }
    ev.target.disabled = true;
    try {
      await app.api.fbAdd({ kind: draft.kind, text: draft.text.trim(), page: location.hash || '#/', page_title: document.title.replace(/ · ERP РПК$/, ''), place: draft.place, photo: draft.photo,
        meta: { role: app.me.role, screen: `${innerWidth}×${innerHeight}`, ua: navigator.userAgent.slice(0, 200), errors: ERRS.slice() } });
      Object.assign(draft, { kind: '', text: '', place: null, photo: null });
      close(); toast('Спасибо! Замечание отправлено. Ответ появится в «Мои замечания»', 'ok');
    } catch (e) { ev.target.disabled = false; toast(errText(e), 'bad'); }
  };
}

// фото: длинная сторона до 1600 точек, JPEG, до ~1,5 МБ
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    for (const q of [0.82, 0.7, 0.55, 0.4]) { const d = c.toDataURL('image/jpeg', q); if (d.length < 2000000) return d; }
    return null;
  } finally { URL.revokeObjectURL(url); }
}

// «Показать место»: нажать на кнопку или поле — запоминаем, что это и где
function pickPlace(done) {
  const bar = document.createElement('div');
  bar.className = 'fbpick'; bar.innerHTML = '📍 Нажмите на место, о котором замечание <button type="button" class="btn sm">Отмена</button>';
  document.body.append(bar);
  let hl = null;
  const mark = (t) => { if (hl) hl.classList.remove('fbhl'); hl = t; if (hl) hl.classList.add('fbhl'); };
  const over = (e) => { if (!bar.contains(e.target)) mark(e.target); };
  const finish = (p) => { document.removeEventListener('click', click, true); document.removeEventListener('mouseover', over, true); mark(null); bar.remove(); done(p); };
  const click = (e) => {
    if (bar.contains(e.target)) { e.preventDefault(); e.stopPropagation(); finish(null); return; }
    e.preventDefault(); e.stopPropagation();
    const t = e.target, r = t.getBoundingClientRect();
    const label = (t.closest('button,a,label,.field')?.innerText || t.innerText || t.value || t.placeholder || t.title || t.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ');
    const path = []; for (let n = t; n && n !== document.body && path.length < 5; n = n.parentElement) path.unshift(n.tagName.toLowerCase() + (n.id ? '#' + n.id : '') + (typeof n.className === 'string' && n.className.trim() ? '.' + n.className.trim().split(/\s+/).slice(0, 2).join('.') : ''));
    finish({ text: label.slice(0, 100), tag: t.tagName.toLowerCase(), path: path.join(' > '), x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), vw: innerWidth, vh: innerHeight, scroll: Math.round(scrollY) });
  };
  document.addEventListener('click', click, true);
  document.addEventListener('mouseover', over, true);
}

// голос (Chrome, Edge, Android): распознавание по-русски, текст дописывается в поле
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
function stopMic() { if (rec) { try { rec.stop(); } catch { /* уже остановлен */ } rec = null; } }
function toggleMic(ta, btn) {
  if (rec) { stopMic(); btn.classList.remove('on'); return; }
  rec = new SR(); rec.lang = 'ru-RU'; rec.interimResults = true; rec.continuous = true;
  const base = ta.value ? ta.value.replace(/\s*$/, ' ') : '';
  rec.onresult = (e) => { ta.value = base + [...e.results].map((r) => r[0].transcript).join(' '); draft.text = ta.value; };
  rec.onend = () => { btn.classList.remove('on'); rec = null; };
  rec.onerror = (e) => { if (e.error === 'not-allowed') toast('Разрешите браузеру доступ к микрофону', 'bad'); };
  rec.start(); btn.classList.add('on'); toast('Говорите — текст появится в поле. Нажмите 🎤 ещё раз, чтобы закончить');
}

// ---------- экран «Замечания» ----------
export async function renderFeedback(el, arg) {
  const all = app.me.role === 'director';
  setTitle(all ? 'Замечания и идеи' : 'Мои замечания');
  const S = renderFeedback.S || (renderFeedback.S = { st: 'открытые' });
  const list = await app.api.fbList(all);
  if (!all && list.some((x) => !x.seen_reply)) { app.api.fbSeen().then(refreshDot).catch(() => {}); }
  const shown = list.filter((x) => S.st === 'все' || (S.st === 'открытые' ? ['новое', 'принято'].includes(x.status) : x.status === S.st));
  el.innerHTML = `<div class="row" style="gap:8px;flex-wrap:wrap;margin-bottom:12px">
      <button class="btn primary" id="fbNew">💬 Написать замечание</button>
      <div class="seg">${['открытые', 'сделано', 'не будем', 'все'].map((s) => `<button class="${S.st === s ? 'on' : ''}" data-st="${s}">${s[0].toUpperCase() + s.slice(1)} <span class="muted">${s === 'все' ? list.length : s === 'открытые' ? list.filter((x) => ['новое', 'принято'].includes(x.status)).length : list.filter((x) => x.status === s).length}</span></button>`).join('')}</div></div>
    ${all ? '<p class="small muted" style="margin:0 0 10px">Замечания сотрудников приходят и сюда, и Ассистенту: каждый час они выгружаются в проект, Ассистент исправляет и отвечает. Вы тоже можете ответить и сменить статус.</p>' : ''}
    ${shown.length ? shown.map((x) => card(x, all, +arg === x.id)).join('') : `<div class="card muted">${list.length ? 'Здесь пусто.' : 'Замечаний пока нет. Нажмите «💬 Замечание» внизу справа на любой странице, когда что-то неудобно или есть идея.'}</div>`}`;
  el.querySelector('#fbNew').onclick = () => openForm();
  $$('[data-st]', el).forEach((b) => { b.onclick = () => { S.st = b.dataset.st; renderFeedback(el, arg); }; });
  $$('[data-photo]', el).forEach((b) => { b.onclick = async () => { const d = await app.api.fbPhoto(+b.dataset.photo); const m = modal(`<img src="${d}" alt="" style="max-width:100%;border-radius:8px"><div class="acts"><button class="btn" data-x>Закрыть</button></div>`, { wide: true }); m.el.querySelector('[data-x]').onclick = m.close; }; });
  $$('[data-save]', el).forEach((b) => { b.onclick = async () => {
    const id = +b.dataset.save, box = b.closest('.fbcard');
    b.disabled = true;
    try { await app.api.fbAnswer(id, box.querySelector('[data-s]').value, box.querySelector('[data-r]').value); toast('Сохранено — сотрудник увидит ответ', 'ok'); renderFeedback(el, arg); }
    catch (e) { b.disabled = false; toast(errText(e), 'bad'); }
  }; });
  if (arg) el.querySelector(`.fbcard[data-id="${+arg}"]`)?.scrollIntoView({ block: 'center' });
}
function card(x, all, hot) {
  const [, i, t] = kindOf(x.kind);
  return `<div class="card fbcard${hot ? ' hot' : ''}" data-id="${x.id}">
    <div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap"><div><b>${i} ${esc(t)}</b> <span class="chip ${ST_CHIP[x.status]} nodot">${esc(x.status)}</span>${!all && !x.seen_reply ? ' <span class="chip blue nodot">новый ответ</span>' : ''}</div>
      <span class="small muted">№${x.id} · ${dt(x.created_at)}${all ? ` · ${esc(x.author)} (${esc(ROLE[x.role] || x.role)})` : ''}</span></div>
    <p style="margin:8px 0;white-space:pre-wrap">${esc(x.text)}</p>
    <div class="small muted">Страница: <a href="${esc(x.page || '#/')}">${esc(x.page_title || x.page || '—')}</a>${x.place ? ` · 📍 «${esc(x.place.text || x.place.tag)}»` : ''}${x.has_photo ? ` · <a href="#" data-photo="${x.id}" onclick="return false">📷 фото</a>` : ''}</div>
    ${x.reply && !all ? `<div class="fbreply"><b>Ответ${x.reply_by ? ' · ' + esc(x.reply_by) : ''}:</b> ${esc(x.reply)}</div>` : ''}
    ${all ? `<div class="fbans"><select data-s>${ST.map((s) => `<option ${s === x.status ? 'selected' : ''}>${s}</option>`).join('')}</select>
      <input data-r value="${esc(x.reply || '')}" placeholder="Ответ сотруднику${x.reply_by ? ' (сейчас — ' + esc(x.reply_by) + ')' : ''}"><button class="btn sm" data-save="${x.id}">Сохранить</button></div>` : ''}
  </div>`;
}
