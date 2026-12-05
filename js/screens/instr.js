// Раздел «Инструкции»: статьи для сотрудников. Вид — как раздел «Инструкции» в CRM владельца (скриншот 2026-12-04):
// слева поиск, жёлтая «+» и список (название, дата, начало текста); справа статья или редактор с панелью
// H1 H2 H3 | Ж К Ч З ссылка | список, шаги, цитата, черта | Фото — пишется сразу «как будет выглядеть».
// Читают: право read_instr (по умолчанию менеджер и печатник, агент — нет); пишут: право edit_instr (директор и кому включено).
// В базе текст хранится простой разметкой (миграция 026): # ## ### заголовки, - список, 1. шаг, > важно, ---,
// **жирный**, *курсив*, __подчёркнутый__, ~~зачёркнутый~~, [текст](https://…), ![подпись](img:<id>).
import { app, setTitle } from '../app.js?v=a80d632';
import { $, $$, esc, toast, errText } from '../ui.js?v=a80d632';

const code = (n) => 'ИНС-' + String(n).padStart(2, '0');
const short = (s) => (s ? new Date(s).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }) : '');
const full = (s) => (s ? new Date(s).toLocaleDateString('ru-RU') : '');
const canEdit = () => app.me.perm('edit_instr');

let A = [];                 // статьи
const imgs = new Map();     // id фото → data:URL (кэш на время работы)
const st = { q: '', cur: null, edit: null };

export const canOpenInstr = () => app.me.perm('read_instr') || app.me.perm('edit_instr');

const ICO = {
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  link: '<svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
  photo: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/></svg>',
};

export async function renderInstr(el, arg) {
  setTitle('Инструкции');
  A = await app.api.instrList();
  if (arg) { const a = A.find((x) => String(x.num) === String(arg)); if (a) st.cur = a.id; }
  if (!A.some((a) => a.id === st.cur)) st.cur = A[0]?.id || null;
  st.edit = null;
  el.innerHTML = `<div class="instr">
    <div class="card ilist">
      <div class="ihead"><label class="isearch">${ICO.search}<input id="iQ" placeholder="Поиск по инструкциям" autocomplete="off" aria-label="Поиск по инструкциям" value="${esc(st.q)}"></label>
        ${canEdit() ? `<button class="iplus" id="iAdd" title="Новая инструкция" aria-label="Новая инструкция">${ICO.plus}</button>` : ''}</div>
      <div id="iList"></div>
    </div>
    <div class="card imain" id="iMain"></div></div>`;
  $('#iQ').oninput = (e) => { st.q = e.target.value; drawList(); };
  if ($('#iAdd')) $('#iAdd').onclick = () => { st.edit = { id: null, title: '', grp: 'Общее', body: '' }; draw(); toMain(); };
  draw();
}

// ---------- разметка → HTML ----------
const imgIds = (md) => [...md.matchAll(/!\[[^\]]*\]\(img:([0-9a-f-]{36})\)/g)].map((m) => m[1]);
async function loadImgs(md) {
  const need = [...new Set(imgIds(md))].filter((id) => !imgs.has(id));
  if (!need.length) return;
  for (const r of await app.api.instrImages(need)) imgs.set(r.id, `data:${r.mime};base64,${r.data}`);
}

function inl(s) {
  return esc(s)
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/__(.+?)__/g, '<u>$1</u>')
    .replace(/~~(.+?)~~/g, '<s>$1</s>')
    .replace(/(^|[^*])\*([^*\s][^*]*?)\*(?!\*)/g, '$1<i>$2</i>');
}

// edit=true — для редактора: фото без подписи и не редактируются как текст
function render(md, edit = false) {
  const out = []; let list = null;
  const close = () => { if (list) { out.push(`</${list}>`); list = null; } };
  for (const raw of String(md || '').split('\n')) {
    const l = raw.trim();
    let m;
    if (!l) { close(); continue; }
    if ((m = l.match(/^!\[(.*?)\]\(img:([0-9a-f-]{36})\)$/))) {
      close();
      const src = imgs.get(m[2]);
      if (edit) out.push(`<figure contenteditable="false" data-img="${m[2]}" data-alt="${esc(m[1])}">${src ? `<img src="${src}" alt="${esc(m[1])}">` : `<span class="muted small">[фото]</span>`}</figure>`);
      else out.push(src ? `<figure><img src="${src}" alt="${esc(m[1])}" loading="lazy">${m[1] ? `<figcaption>${esc(m[1])}</figcaption>` : ''}</figure>` : `<p class="muted small">[фото: ${esc(m[1] || 'загружается')}]</p>`);
      continue;
    }
    if ((m = l.match(/^(#{1,3}) (.*)$/))) { close(); const h = m[1].length; out.push(`<h${h}>${inl(m[2])}</h${h}>`); continue; }
    if (/^-{3,}$/.test(l)) { close(); out.push('<hr>'); continue; }
    if (l.startsWith('> ')) { close(); out.push(`<blockquote>${inl(l.slice(2))}</blockquote>`); continue; }
    if ((m = l.match(/^(-|\d+\.)\s+(.*)$/))) {
      const t = m[1] === '-' ? 'ul' : 'ol';
      if (list !== t) { close(); out.push(`<${t}>`); list = t; }
      out.push(`<li>${inl(m[2])}</li>`); continue;
    }
    close(); out.push(`<p>${inl(l)}</p>`);
  }
  close();
  return out.join('');
}

// ---------- HTML редактора → разметка ----------
const BLOCK = /^(P|DIV|H1|H2|H3|H4|H5|H6|UL|OL|LI|BLOCKQUOTE|HR|FIGURE|PRE|TABLE)$/;
function inline(node) {
  let s = '';
  for (const c of node.childNodes) {
    if (c.nodeType === 3) { s += c.nodeValue.replace(/\s*\n\s*/g, ' '); continue; }
    if (c.nodeType !== 1) continue;
    const t = c.tagName;
    if (t === 'BR') { s += '\n'; continue; }
    if (t === 'FIGURE' || (t === 'IMG' && c.closest('figure'))) { s += '\n' + figMd(t === 'FIGURE' ? c : c.closest('figure')) + '\n'; continue; }
    if (t === 'IMG') continue;
    const x = inline(c);
    if (!x.trim()) { s += x; continue; }
    const wrap = (m) => { const a = x.match(/^\s*/)[0], b = x.match(/\s*$/)[0]; return a + m + x.trim() + m + b; };
    if (t === 'B' || t === 'STRONG') s += wrap('**');
    else if (t === 'I' || t === 'EM') s += wrap('*');
    else if (t === 'U') s += wrap('__');
    else if (t === 'S' || t === 'STRIKE' || t === 'DEL') s += wrap('~~');
    else if (t === 'A' && /^https?:\/\//.test(c.getAttribute('href') || '')) s += `[${x.trim()}](${c.getAttribute('href')})`;
    else s += x;
  }
  return s;
}
const figMd = (f) => (f.dataset.img ? `![${(f.dataset.alt || '').replace(/[\[\]]/g, '')}](img:${f.dataset.img})` : '');
const lines = (s, pre = '') => s.split('\n').map((x) => x.trim()).filter(Boolean).map((x) => (x.startsWith('![') ? x : pre + x));

function toMd(root) {
  const blocks = []; let para = null;
  const flush = () => { if (para) { const t = inline(para); if (t.trim()) blocks.push(lines(t).join('\n')); para = null; } };
  const walk = (parent) => {
    for (const c of [...parent.childNodes]) {
      if (c.nodeType === 1 && BLOCK.test(c.tagName)) {
        flush();
        const t = c.tagName;
        if (t === 'H1' || t === 'H2' || t === 'H3') { const x = inline(c).replace(/\n/g, ' ').trim(); if (x) blocks.push('#'.repeat(+t[1]) + ' ' + x); }
        else if (/^H[4-6]$/.test(t)) { const x = inline(c).replace(/\n/g, ' ').trim(); if (x) blocks.push('### ' + x); }
        else if (t === 'HR') blocks.push('---');
        else if (t === 'FIGURE') { const x = figMd(c); if (x) blocks.push(x); }
        else if (t === 'BLOCKQUOTE') { const x = lines(inline(c), '> '); if (x.length) blocks.push(x.join('\n')); }
        else if (t === 'UL' || t === 'OL') {
          const items = [...c.children].filter((li) => li.tagName === 'LI').map((li, i) => {
            const x = inline(li).replace(/\n+/g, ' ').trim();
            return x ? (t === 'UL' ? '- ' : `${i + 1}. `) + x : '';
          }).filter(Boolean);
          if (items.length) blocks.push(items.join('\n'));
        } else if ([...c.children].some((k) => BLOCK.test(k.tagName) && k.tagName !== 'FIGURE')) walk(c);
        else { const x = lines(inline(c)); if (x.length) blocks.push(x.join('\n')); }
      } else {
        if (!para) para = document.createElement('div');
        para.appendChild(c.cloneNode(true));
      }
    }
    flush();
  };
  walk(root);
  return blocks.join('\n\n');
}

// начало текста для списка — без разметки
const plain = (md) => String(md || '').replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  .replace(/^(#{1,3}|>|-|\d+\.)\s+/gm, '').replace(/^-{3,}$/gm, '').replace(/[*_~]{1,2}/g, '').replace(/\s+/g, ' ').trim();

// ---------- список ----------
function drawList() {
  const q = st.q.trim().toLowerCase();
  const hits = A.filter((a) => !q || (a.code + ' ' + a.title + ' ' + plain(a.body)).toLowerCase().includes(q));
  $('#iList').innerHTML = hits.map((a) => `<button class="iitem ${a.id === st.cur && !st.edit ? 'on' : ''}" data-id="${a.id}">
      <span class="it">${esc(a.title)}</span><span class="id">${short(a.updated_at)}</span>
      <span class="is">${esc(plain(a.body)) || '&nbsp;'}</span><span class="ic">${a.code}</span></button>`).join('')
    || `<div class="muted small" style="padding:24px 4px;text-align:center">${A.length ? 'Ничего не нашлось' : 'Инструкций пока нет'}</div>`;
  $$('#iList .iitem').forEach((b) => { b.onclick = () => { st.cur = b.dataset.id; st.edit = null; draw(); toMain(); }; });
}
// на телефоне статья под списком — после выбора прокручиваем к ней
const toMain = () => { if (window.innerWidth <= 860) $('#iMain')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };

// ---------- статья ----------
async function drawView() {
  const a = A.find((x) => x.id === st.cur);
  const box = $('#iMain');
  if (!a) {
    box.innerHTML = `<div class="muted" style="padding:60px 10px;text-align:center">${A.length ? 'Выберите инструкцию в списке' : canEdit() ? 'Напишите первую инструкцию — жёлтая кнопка «+» слева' : 'Инструкций пока нет'}</div>`;
    return;
  }
  const html = () => `<div class="ibar"><span class="ilabel">${a.code} · правил${a.updated_by_name ? ' ' + esc(a.updated_by_name) : 'и'}, ${full(a.updated_at)}</span>
      ${canEdit() ? '<button class="btn" id="iEd">Править</button>' : ''}</div>
    <div class="iart"><h1>${esc(a.title)}</h1>${render(a.body)}</div>`;
  box.innerHTML = html();
  const bind = () => { if ($('#iEd')) $('#iEd').onclick = () => { st.edit = { ...a }; draw(); }; };
  bind();
  if (imgIds(a.body).some((id) => !imgs.has(id))) {
    try { await loadImgs(a.body); } catch (e) { toast('Фото не загрузились: ' + errText(e), 'bad'); }
    if (st.cur === a.id && !st.edit) { box.innerHTML = html(); bind(); }
  }
}

// ---------- редактор ----------
// фото сжимаем на устройстве: длинная сторона до 1600 px, JPEG — чтобы снимок с телефона весил ~200–400 КБ
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const im = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('Не удалось открыть фото')); i.src = url; });
    const k = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.82);
  } finally { URL.revokeObjectURL(url); }
}

const TOOLS = [
  ['H1', 'h1', 'Большой заголовок'], ['H2', 'h2', 'Заголовок'], ['H3', 'h3', 'Подзаголовок'], '|',
  ['<b>Ж</b>', 'bold', 'Жирный'], ['<i>К</i>', 'italic', 'Курсив'], ['<u>Ч</u>', 'underline', 'Подчёркнутый'], ['<s>З</s>', 'strikeThrough', 'Зачёркнутый'], [ICO.link, 'link', 'Ссылка'], '|',
  ['•&thinsp;—', 'insertUnorderedList', 'Список'], ['1.', 'insertOrderedList', 'Шаги по порядку'], ['«»', 'quote', 'Важно (выделенный блок)'], ['—', 'insertHorizontalRule', 'Черта'], '|',
];

async function drawEdit() {
  const e = st.edit;
  const box = $('#iMain');
  await loadImgs(e.body).catch(() => {});
  box.innerHTML = `<div class="ibar"><span class="ilabel">${e.id ? 'Правка ' + e.code : 'Новая инструкция'}</span>
      ${e.id ? '<button class="btn bad" id="iDel">Убрать из списка</button>' : ''}
      <button class="btn" id="iCancel">Отмена</button><button class="btn primary" id="iSave">Сохранить</button></div>
    <div class="itools">${TOOLS.map((t) => (t === '|' ? '<span class="isep"></span>' : `<button type="button" data-cmd="${t[1]}" title="${t[2]}" aria-label="${t[2]}">${t[0]}</button>`)).join('')}
      <button type="button" id="iPh" class="iph">${ICO.photo}<span>Фото</span></button><input type="file" id="iFile" accept="image/*" multiple hidden></div>
    <input class="ititle" id="iT" placeholder="Название" value="${esc(e.title)}" autocomplete="off" aria-label="Название">
    <div class="ied iart" id="iX" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Текст инструкции"
      data-ph="Текст инструкции. Фото — кнопкой сверху или перетащите файл сюда.">${render(e.body, true)}</div>`;

  const ed = $('#iX');
  try { document.execCommand('defaultParagraphSeparator', false, 'p'); document.execCommand('styleWithCSS', false, false); } catch {}
  const empty = () => ed.classList.toggle('empty', !ed.textContent.trim() && !ed.querySelector('figure,hr,li'));
  empty(); ed.oninput = empty;
  let range = null;   // где стоял курсор — туда и вставляем фото
  const keep = () => { const s = getSelection(); if (s.rangeCount && ed.contains(s.anchorNode)) range = s.getRangeAt(0).cloneRange(); };
  document.onselectionchange = () => { if (!document.body.contains(ed)) { document.onselectionchange = null; return; } keep(); };
  const restore = () => {
    ed.focus();
    const s = getSelection();
    if (range && ed.contains(range.startContainer)) { s.removeAllRanges(); s.addRange(range); }
    else { const r = document.createRange(); r.selectNodeContents(ed); r.collapse(false); s.removeAllRanges(); s.addRange(r); }
  };
  const block = (tag) => {
    const s = getSelection(); let n = s.anchorNode; if (n?.nodeType === 3) n = n.parentNode;
    const cur = n?.closest?.('h1,h2,h3,blockquote');
    document.execCommand('formatBlock', false, cur && cur.tagName.toLowerCase() === tag ? 'p' : tag);
  };
  $$('[data-cmd]').forEach((b) => {
    b.onmousedown = (ev) => ev.preventDefault();   // не уводить курсор из текста
    b.onclick = () => {
      restore();
      const c = b.dataset.cmd;
      if (/^h[123]$/.test(c)) block(c);
      else if (c === 'quote') block('blockquote');
      else if (c === 'link') {
        const url = prompt('Адрес ссылки (https://…)', 'https://');
        if (!url || !/^https?:\/\/\S+$/.test(url.trim())) { if (url && url !== 'https://') toast('Ссылка должна начинаться с https://', 'bad'); return; }
        if (getSelection().isCollapsed) document.execCommand('insertHTML', false, `<a href="${esc(url.trim())}">${esc(url.trim())}</a>&nbsp;`);
        else document.execCommand('createLink', false, url.trim());
      } else document.execCommand(c, false, null);
      empty(); keep();
    };
  });

  // фото: кнопка, перетаскивание, вставка из буфера
  const addPhotos = async (files) => {
    files = [...files].filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;
    const btn = $('#iPh'); btn.disabled = true; btn.querySelector('span').textContent = 'Загрузка…';
    try {
      for (const f of files) {
        const dataUrl = await shrink(f);
        const id = await app.api.instrImageAdd('image/jpeg', dataUrl.split(',')[1]);
        imgs.set(id, dataUrl);
        const alt = esc(f.name.replace(/\.[^.]+$/, '').replace(/[\[\]]/g, ''));
        restore();
        document.execCommand('insertHTML', false, `<figure contenteditable="false" data-img="${id}" data-alt="${alt}"><img src="${dataUrl}" alt="${alt}"></figure><p><br></p>`);
        keep();
      }
      empty(); toast(files.length > 1 ? 'Фото вставлены' : 'Фото вставлено', 'ok');
    } catch (err) { toast(errText(err), 'bad'); }
    finally { if (document.body.contains(btn)) { btn.disabled = false; btn.querySelector('span').textContent = 'Фото'; } }
  };
  $('#iPh').onmousedown = (ev) => ev.preventDefault();
  $('#iPh').onclick = () => $('#iFile').click();
  $('#iFile').onchange = () => { const f = $('#iFile').files; addPhotos(f).then(() => { $('#iFile').value = ''; }); };
  ed.ondragover = (ev) => { if ([...ev.dataTransfer.types].includes('Files')) { ev.preventDefault(); ed.classList.add('drop'); } };
  ed.ondragleave = () => ed.classList.remove('drop');
  ed.ondrop = (ev) => {
    ed.classList.remove('drop');
    if (!ev.dataTransfer.files.length) return;
    ev.preventDefault();
    const r = document.caretRangeFromPoint?.(ev.clientX, ev.clientY);
    if (r && ed.contains(r.startContainer)) range = r;
    addPhotos(ev.dataTransfer.files);
  };
  // вставка: картинки — как фото, остальное — простым текстом (без чужих шрифтов и цветов)
  ed.onpaste = (ev) => {
    const files = [...ev.clipboardData.files];
    ev.preventDefault();
    if (files.length) { keep(); addPhotos(files); return; }
    document.execCommand('insertText', false, ev.clipboardData.getData('text/plain'));
  };
  $('#iT').onkeydown = (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); ed.focus(); } };
  if (!e.id) $('#iT').focus();

  $('#iCancel').onclick = () => { st.edit = null; draw(); };
  $('#iSave').onclick = async (ev) => {
    e.title = $('#iT').value; e.body = toMd(ed);
    if (!e.title.trim()) { $('#iT').focus(); return toast('Напишите название', 'bad'); }
    ev.target.disabled = true;
    try {
      const r = await app.api.instrSave(e.id, e.grp || 'Общее', e.title, e.body);
      A = await app.api.instrList();
      st.cur = r.id; st.edit = null; draw();
      toast('Сохранено: ' + code(r.num), 'ok');
    } catch (err) { ev.target.disabled = false; toast(errText(err), 'bad'); }
  };
  if ($('#iDel')) $('#iDel').onclick = async () => {
    if (!confirm(`Убрать ${e.code} «${e.title}» из списка? Номер больше не будет выдан.`)) return;
    try { await app.api.instrArchive(e.id); A = await app.api.instrList(); st.cur = A[0]?.id || null; st.edit = null; draw(); toast('Инструкция убрана'); }
    catch (err) { toast(errText(err), 'bad'); }
  };
}

function draw() {
  drawList();
  if (st.edit && canEdit()) drawEdit(); else { st.edit = null; drawView(); }
}
