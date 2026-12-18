// Шаблоны Word с тегами (документы, этап 2, часть 2; владелец 2026-12-10; описание docs/features/word-templates.md).
// Файл .docx — это ZIP с XML внутри. Здесь свой маленький ZIP (сжатие — встроенное в браузер, CompressionStream),
// без сторонних библиотек. Что делаем с шаблоном:
//   1) склеиваем теги, которые Word разбил форматированием на куски ({Сумма|Документа});
//   2) строки таблицы с тегами {Позиция.…} повторяем по позициям документа;
//   3) абзац с {ФактурнаяЧасть} заменяем таблицей позиций с итогом;
//   4) подставляем значения тегов (как в Эльбе) и значения своих тегов из документа;
//   5) картинки-заглушки «Печать» и «Подпись…» (по замещающему тексту в Word) меняем на настоящие или убираем.
import { money, sumWords, lineOf, dlong, dru, who, mySig, isIP, bossPost } from './docprint.js?v=be5c2be';

// ---------- ZIP ----------
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
async function pipe(bytes, stream) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer()); }
const inflate = (b) => pipe(b, new DecompressionStream('deflate-raw'));
const deflate = (b) => pipe(b, new CompressionStream('deflate-raw'));
const u8 = new TextEncoder(), s8 = new TextDecoder();

export async function unzip(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf), v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let e = b.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('Это не файл Word (.docx): файл повреждён или другого формата');
  const n = v.getUint16(e + 10, true); let p = v.getUint32(e + 16, true); const files = new Map();
  for (let i = 0; i < n; i++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error('Файл Word повреждён');
    const method = v.getUint16(p + 10, true), csize = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true);
    const name = s8.decode(b.subarray(p + 46, p + 46 + nl));
    const start = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true), raw = b.subarray(start, start + csize);
    if (!name.endsWith('/')) files.set(name, method === 8 ? await inflate(raw) : method === 0 ? raw.slice() : null);
    if (files.get(name) === null) throw new Error('Файл Word сжат неизвестным способом — пересохраните его в Word');
    p += 46 + nl + xl + cl;
  }
  return files;
}

export async function zip(files) {
  const parts = [], cd = []; let off = 0;
  for (const [name, data] of files) {
    const nb = u8.encode(name), store = /\.(png|jpe?g|gif|emf|wmf)$/i.test(name), body = store ? data : await deflate(data), crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, store ? 0 : 8, true);
    h.setUint16(10, 0, true); h.setUint16(12, 0x21, true); h.setUint32(14, crc, true); h.setUint32(18, body.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nb.length, true);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, store ? 0 : 8, true);
    c.setUint16(14, 0x21, true); c.setUint32(16, crc, true); c.setUint32(20, body.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nb.length, true); c.setUint32(42, off, true);
    parts.push(new Uint8Array(h.buffer), nb, body); cd.push(new Uint8Array(c.buffer), nb);
    off += 30 + nb.length + body.length;
  }
  const cdLen = cd.reduce((a, x) => a + x.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.size, true); e.setUint16(10, files.size, true); e.setUint32(12, cdLen, true); e.setUint32(16, off, true);
  const all = [...parts, ...cd, new Uint8Array(e.buffer)], out = new Uint8Array(all.reduce((a, x) => a + x.length, 0)); let k = 0;
  for (const x of all) { out.set(x, k); k += x.length; }
  return out;
}

// ---------- base64 ----------
export function toB64(b) { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); }
export function fromB64(s) { const r = atob(String(s).replace(/^data:[^,]*,/, '')), b = new Uint8Array(r.length); for (let i = 0; i < r.length; i++) b[i] = r.charCodeAt(i); return b; }

// ---------- теги ----------
// Стандартные теги — названия как в Эльбе (решение 2026-12-04), плюс наши: ИГК, заказ, приложение.
export const TAG_GROUPS = [
  ['Наша компания', ['НазваниеОрганизации', 'ФИОИП', 'ФИОРуководителя', 'ФИОДляПодписи', 'ДолжностьПодписанта', 'ОснованиеПодписанта', 'ИНН', 'КПП', 'ОГРН', 'ДатаОГРН',
    'ЮридическийАдрес', 'АдресДляДокументов', 'Телефон', 'ПочтаДляДокументов', 'Сайт', 'РасчетныйСчет', 'КоррСчет', 'БИК', 'НаименованиеБанка', 'НаименованиеБанкаИГородБанка']],
  ['Контрагент', ['НазваниеКонтр', 'ИННКонтр', 'КППКонтр', 'ОГРНКонтр', 'АдресКонтр', 'ТелефонКонтр', 'ЕмэйлКонтр', 'РасчетныйСчетКонтр', 'НаименованиеБанкаКонтр', 'БИККонтр',
    'БИКБанкаКонтр', 'КоррСчетКонтр', 'ФИОКонтр', 'ФИОКонтрДляПодписи', 'ДолжностьКонтр', 'ОснованиеКонтр', 'КонтрВЛице']],
  ['Документ', ['НомерДокумента', 'ДатаДокумента', 'ДатаДокументаЦифрами', 'СуммаДокумента', 'СуммаДокументаЦифрами', 'СуммаДокументаПрописью', 'НДС', 'СуммаСкидки',
    'ФактурнаяЧасть', 'ПредметДоговора', 'СрокДоговора', 'СрокОплаты', 'ДокументОснование', 'Комментарий', 'ИГК', 'НомерЗаказа', 'НазваниеЗаказа']],
  ['Договор и приложение', ['НомерДоговора', 'ДатаДоговора', 'Дата окончания договора', 'НомерПриложения', 'НазваниеПриложения']],
  ['Строка таблицы позиций', ['Позиция.Номер', 'Позиция.Наименование', 'Позиция.Количество', 'Позиция.Единица', 'Позиция.Цена', 'Позиция.Скидка', 'Позиция.Сумма']],
];
export const STD_TAGS = new Set(TAG_GROUPS.flatMap(([, t]) => t));
// «свои» теги, у которых в документе своё поле: ИГК — стандартный, но вводится руками
export const INPUT_TAGS = ['ИГК'];
const squash = (s) => String(s).toLowerCase().replace(/ё/g, 'е').replace(/[\s_.-]/g, '');
const SQ = new Map([...STD_TAGS].map((t) => [squash(t), t]));
// тег как стандартный, но с опечаткой (лишний пробел, другой регистр) — подсказываем правильное написание
export const tagFix = (t) => (STD_TAGS.has(t) ? null : SQ.get(squash(t)) || null);
export const tagKind = (t) => (STD_TAGS.has(t) ? 'std' : tagFix(t) ? 'broken' : 'custom');

const xesc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const xun = (s) => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const T_RE = /(<w:t(?:\s[^>]*)?>)([^<]*)(<\/w:t>)/g;
const TAG_RE = /\{([^{}]{1,80})\}/g;
const pres = (o) => (/xml:space/.test(o) ? o : '<w:t xml:space="preserve">');

// 1) склейка: тег, разбитый на несколько <w:t> внутри одного абзаца, целиком переносим в первый кусок
function glueSeg(seg) {
  const nodes = []; let m; T_RE.lastIndex = 0;
  while ((m = T_RE.exec(seg))) nodes.push({ at: m.index, len: m[0].length, open: m[1], text: m[2] });
  if (nodes.length < 2 || !nodes.some((n) => n.text.includes('{'))) return seg;
  const offs = []; let full = ''; nodes.forEach((n) => { offs.push(full.length); full += n.text; });
  const nodeAt = (pos) => { let i = 0; while (i + 1 < nodes.length && offs[i + 1] <= pos) i++; return i; };
  const ms = [...full.matchAll(TAG_RE)].reverse(); let changed = false;
  for (const x of ms) {
    const s = x.index, e = s + x[0].length, i = nodeAt(s), j = nodeAt(e - 1);
    if (i === j) continue;
    changed = true;
    nodes[i].text = nodes[i].text.slice(0, s - offs[i]) + x[0]; nodes[i].mod = true;
    for (let k = i + 1; k < j; k++) { nodes[k].text = ''; nodes[k].mod = true; }
    nodes[j].text = nodes[j].text.slice(e - offs[j]); nodes[j].mod = true;
  }
  if (!changed) return seg;
  let out = '', p = 0;
  for (const n of nodes) { out += seg.slice(p, n.at) + (n.mod ? pres(n.open) : n.open) + n.text + '</w:t>'; p = n.at + n.len; }
  return out + seg.slice(p);
}
const glue = (xml) => xml.replace(/[\s\S]*?(?:<\/w:p>|$)/g, glueSeg);

// теги в тексте части документа (после склейки)
function tagsIn(xml) { const out = []; let m; T_RE.lastIndex = 0; while ((m = T_RE.exec(xml))) for (const t of m[2].matchAll(TAG_RE)) out.push(xun(t[1])); return out; }

// части документа, где бывают теги: сам текст, колонтитулы, сноски
const PARTS = (files) => [...files.keys()].filter((n) => /^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/.test(n));

// картинки: роль по замещающему тексту (descr), названию или заголовку картинки
const roleOf = (dr) => {
  const a = (dr.match(/<wp:docPr\b[^>]*>/) || [''])[0], s = squash([...a.matchAll(/(?:descr|name|title)="([^"]*)"/g)].map((x) => xun(x[1])).join(' '));
  return /печат/.test(s) ? 'stamp' : /подпис/.test(s) ? 'sign' : null;
};

// Разбор файла при загрузке: какие теги и картинки есть
export async function docxScan(bytes) {
  const files = await unzip(bytes);
  if (!files.has('word/document.xml')) throw new Error('В файле нет текста документа Word — это точно .docx?');
  const tags = [], images = { stamp: 0, sign: 0 };
  for (const n of PARTS(files)) {
    const xml = glue(s8.decode(files.get(n)));
    tags.push(...tagsIn(xml));
    for (const dr of xml.match(/<w:drawing>[\s\S]*?<\/w:drawing>/g) || []) { const r = roleOf(dr); if (r) images[r]++; }
  }
  const uniq = [...new Set(tags)];
  return { tags: uniq, images, custom: uniq.filter((t) => tagKind(t) === 'custom'), broken: uniq.filter((t) => tagKind(t) === 'broken') };
}

// ---------- значения тегов ----------
const short = (fio) => { const [f, ...r] = String(fio || '').trim().split(/\s+/); return f ? [f, r.map((x) => x[0].toUpperCase() + '.').join(' ')].filter(Boolean).join(' ') : ''; };
const fnum = (n) => (Math.round((Number(n) || 0) * 1000) / 1000).toLocaleString('ru-RU', { maximumFractionDigits: 3 });
const lc = (s) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : '');
const docTotal = (d) => (d.type === 'contract' ? Number(d.total) || 0 : (d.items || []).reduce((a, i) => a + lineOf(d, i).sum, 0));

// c: { company, account, client (с accounts), sign, signer, withSign, assets, parent: {num, date}, folder: {code, title} }
export function tagValues(d, c) {
  const co = c.company || {}, a = c.account || {}, k = c.client || {}, ka = (k.accounts || []).find((x) => x.main) || (k.accounts || [])[0] || {};
  const w = who(c), t = docTotal(d), disc = (d.items || []).reduce((s, i) => s + lineOf(d, i).dd, 0);
  const [ogrn, ogrnDate] = String(co.ogrn || '').split(/\s+от\s+/);
  const par = c.parent || {}, isContract = d.type === 'contract';
  return {
    НазваниеОрганизации: co.name, ФИОИП: isIP(c) ? String(co.name || '').replace(/^ИП\s+/i, '') : co.sign, ФИОРуководителя: co.sign,
    ФИОДляПодписи: short(w.name), ДолжностьПодписанта: w.post || bossPost(c), ОснованиеПодписанта: w.basis,
    ИНН: co.inn, КПП: co.kpp, ОГРН: ogrn, ДатаОГРН: ogrnDate, ЮридическийАдрес: co.addr, АдресДляДокументов: co.post_addr || co.addr,
    Телефон: co.phone, ПочтаДляДокументов: co.email, Сайт: co.site,
    РасчетныйСчет: a.rs, КоррСчет: a.ks, БИК: a.bik, НаименованиеБанка: a.bank, НаименованиеБанкаИГородБанка: a.bank,
    НазваниеКонтр: k.name, ИННКонтр: k.inn, КППКонтр: k.kpp, ОГРНКонтр: k.ogrn, АдресКонтр: k.legal_addr, ТелефонКонтр: k.phone, ЕмэйлКонтр: k.doc_email || k.email,
    РасчетныйСчетКонтр: ka.rs, НаименованиеБанкаКонтр: ka.bank, БИККонтр: ka.bik, БИКБанкаКонтр: ka.bik, КоррСчетКонтр: ka.ks,
    ФИОКонтр: k.rep_name, ФИОКонтрДляПодписи: short(k.rep_name), ДолжностьКонтр: k.rep_post, ОснованиеКонтр: k.rep_basis,
    КонтрВЛице: k.rep_face || [lc(k.rep_post), k.rep_name].filter(Boolean).join(' '),
    НомерДокумента: d.type === 'annex' ? d.annex_no : d.num, ДатаДокумента: dlong(d.date), ДатаДокументаЦифрами: dru(d.date),
    СуммаДокумента: money(t) + ' ₽', СуммаДокументаЦифрами: money(t), СуммаДокументаПрописью: sumWords(t), НДС: 'Без НДС', СуммаСкидки: money(disc),
    ПредметДоговора: d.subject, СрокДоговора: dlong(d.till), СрокОплаты: dlong(d.due), ДокументОснование: d.basis, Комментарий: d.comment,
    ИГК: (d.custom || {}).ИГК, НомерЗаказа: c.folder?.code, НазваниеЗаказа: c.folder?.title,
    НомерДоговора: isContract ? d.num : par.num, ДатаДоговора: isContract ? dlong(d.date) : dlong(par.date),
    // владелец 2026-12-10: «Дата окончания договора» — из поля договора «Срок оказания услуг до» (у приложения — из его договора)
    'Дата окончания договора': dlong(isContract ? d.till : par.till),
    НомерПриложения: d.annex_no, НазваниеПриложения: d.title,
    ...Object.fromEntries(Object.entries(d.custom || {}).filter(([n]) => !STD_TAGS.has(n))),
  };
}
const itemVals = (d, i, n) => { const l = lineOf(d, i); return { 'Позиция.Номер': n, 'Позиция.Наименование': i.name, 'Позиция.Количество': fnum(i.qty), 'Позиция.Единица': i.unit,
  'Позиция.Цена': money(i.price), 'Позиция.Скидка': l.dd ? money(l.dd) : '', 'Позиция.Сумма': money(l.sum) }; };

// подстановка значений в тексте; values — объект; missing — куда сложить теги без значения
function fill(xml, values, missing) {
  return xml.replace(T_RE, (m, o, t, cl) => {
    if (!t.includes('{')) return m;
    let multi = false;
    const nt = t.replace(TAG_RE, (mm, raw) => {
      const name = xun(raw);
      if (!(name in values)) return mm;   // не наш тег (например, {Позиция.…} вне строки таблицы) — оставим на потом
      const v = values[name];
      if (v === undefined || v === null || v === '') { missing.add(name); return ''; }
      const s = xesc(v);
      if (s.includes('\n')) { multi = true; return s.split(/\r?\n/).join('</w:t><w:br/><w:t xml:space="preserve">'); }
      return s;
    });
    return nt === t ? m : (multi ? '<w:t xml:space="preserve">' : pres(o)) + nt + cl;
  });
}

// 2) строки таблицы с {Позиция.…} — по строке на позицию
function rows(xml, d) {
  return xml.replace(/<w:tr[ >][\s\S]*?<\/w:tr>/g, (tr) => {
    if (!/\{Позиция\./.test(tr)) return tr;
    return (d.items || []).map((i, n) => fill(tr, itemVals(d, i, n + 1), new Set())).join('');
  });
}

// 3) {ФактурнаяЧасть} — таблица позиций с итогом, шрифтом того абзаца, где стоял тег
function itemsTable(d, rPr, width) {
  const dsc = !!d.discount && (d.items || []).some((i) => lineOf(d, i).dd > 0);
  const cols = dsc ? [5, 38, 9, 7, 13, 13, 15] : [6, 46, 10, 9, 14, 15];
  const tw = cols.map((p) => Math.round((width * p) / 100));
  const rp = (b) => (rPr || b ? `<w:rPr>${b ? '<w:b/>' : ''}${(rPr || '').replace(/<\/?w:rPr>|<w:b\/>|<w:b [^>]*\/>/g, '')}</w:rPr>` : '');
  const cell = (txt, k, { b = false, al = 'left', span = 1 } = {}) => {
    const wd = tw.slice(k, k + span).reduce((a, x) => a + x, 0);
    return `<w:tc><w:tcPr><w:tcW w:w="${wd}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ''}</w:tcPr><w:p><w:pPr><w:spacing w:before="20" w:after="20" w:line="240" w:lineRule="auto"/><w:jc w:val="${al}"/>${rp(b)}</w:pPr><w:r>${rp(b)}<w:t xml:space="preserve">${xesc(txt)}</w:t></w:r></w:p></w:tc>`;
  };
  const head = ['№', 'Наименование', 'Кол-во', 'Ед.', 'Цена, руб.', ...(dsc ? ['Скидка, руб.'] : []), 'Сумма, руб.'];
  const tr = (cells, hdr) => `<w:tr>${hdr ? '<w:trPr><w:tblHeader/></w:trPr>' : ''}${cells}</w:tr>`;
  let h = tr(head.map((x, k) => cell(x, k, { b: true, al: 'center' })).join(''), true);
  (d.items || []).forEach((i, n) => {
    const l = lineOf(d, i), v = [String(n + 1), i.name, fnum(i.qty), i.unit, money(i.price), ...(dsc ? [l.dd ? money(l.dd) : ''] : []), money(l.sum)];
    h += tr(v.map((x, k) => cell(x, k, { al: k === 1 ? 'left' : k === 3 || k === 0 || k === 2 ? 'center' : 'right' })).join(''));
  });
  const t = docTotal(d), last = cols.length - 1, tot = (label, val, b) => tr(cell(label, 0, { b, al: 'right', span: last }) + cell(val, last, { b, al: 'right' }));
  if (dsc) h += tot('Скидка:', money((d.items || []).reduce((s, i) => s + lineOf(d, i).dd, 0)));
  h += tot('Итого:', money(t), true) + tot('НДС:', 'Без НДС');
  const bd = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((s) => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="000000"/>`).join('');
  return `<w:tbl><w:tblPr><w:tblW w:w="${width}" w:type="dxa"/><w:tblBorders>${bd}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="57" w:type="dxa"/><w:right w:w="57" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${tw.map((x) => `<w:gridCol w:w="${x}"/>`).join('')}</w:tblGrid>${h}</w:tbl><w:p/>`;
}
function itemsBlock(xml, d) {
  const sz = xml.match(/<w:pgSz\b[^>]*w:w="(\d+)"/), ml = xml.match(/<w:pgMar\b[^>]*w:left="(\d+)"/), mr = xml.match(/<w:pgMar\b[^>]*w:right="(\d+)"/);
  const width = sz ? +sz[1] - (ml ? +ml[1] : 1134) - (mr ? +mr[1] : 850) : 9638;
  let i;
  while ((i = xml.indexOf('{ФактурнаяЧасть}')) >= 0) {
    const ps = [...xml.slice(0, i).matchAll(/<w:p[ >]/g)].pop(), s = ps ? ps.index : i, e = xml.indexOf('</w:p>', i);
    if (e < 0) break;
    const p = xml.slice(s, e + 6), rPr = (p.slice(0, p.indexOf('{ФактурнаяЧасть}')).match(/<w:rPr>(?:(?!<\/w:rPr>)[\s\S])*<\/w:rPr>/g) || []).pop();
    xml = xml.slice(0, s) + itemsTable(d, rPr, width) + xml.slice(e + 6);
  }
  return xml;
}

// ---------- картинки печати и подписи ----------
function imgSize(b) {
  if (b[0] === 0x89 && b[1] === 0x50) { const v = new DataView(b.buffer, b.byteOffset); return { w: v.getUint32(16), h: v.getUint32(20), ext: 'png' }; }
  if (b[0] === 0xff && b[1] === 0xd8) {
    let p = 2; const v = new DataView(b.buffer, b.byteOffset);
    while (p < b.length - 9) { if (b[p] !== 0xff) { p++; continue; } const mk = b[p + 1], len = v.getUint16(p + 2);
      if (mk >= 0xc0 && mk <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(mk)) return { w: v.getUint16(p + 7), h: v.getUint16(p + 5), ext: 'jpeg' };
      p += 2 + len; }
    return { w: 1, h: 1, ext: 'jpeg' };
  }
  return null;
}
function images(xml, rels, files, pics, add) {
  return xml.replace(/<w:drawing>[\s\S]*?<\/w:drawing>/g, (dr) => {
    const role = roleOf(dr); if (!role) return dr;
    const img = pics[role]; if (!img) return '';   // без подписи — заглушку убираем
    const id = add(img);
    const ext = dr.match(/<wp:extent cx="(\d+)" cy="(\d+)"/); if (!ext) return dr;
    const fw = +ext[1], fh = +ext[2], r = img.w / img.h;
    const [cx, cy] = r > fw / fh ? [fw, Math.round(fw / r)] : [Math.round(fh * r), fh];
    return dr.replace(/<wp:extent cx="\d+" cy="\d+"/, `<wp:extent cx="${cx}" cy="${cy}"`).replace(/(<a:ext )cx="\d+" cy="\d+"/, `$1cx="${cx}" cy="${cy}"`)
      .replace(/r:embed="[^"]*"/, `r:embed="${id}"`);
  });
}

// ---------- заполнение шаблона ----------
// Возвращает { bytes, missing: [теги без значения], images: {stamp, sign} — что поставили }
export async function fillDocx(tplBytes, d, c) {
  const files = await unzip(tplBytes), vals = tagValues(d, c), missing = new Set();
  const pics = {}, put = { stamp: false, sign: false };
  const sg = mySig(c), st = c.withSign && c.signer !== 'ip' ? c.assets?.stamp : null;
  for (const [role, data] of [['sign', sg?.data], ['stamp', st]]) {
    if (!data) continue;
    const b = fromB64(data), z = imgSize(b); if (z) pics[role] = { ...z, bytes: b, role };
  }
  let ct = s8.decode(files.get('[Content_Types].xml'));
  for (const n of PARTS(files)) {
    const relN = n.replace(/^word\//, 'word/_rels/') + '.rels';
    let rels = files.has(relN) ? s8.decode(files.get(relN)) : '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>';
    const added = {};
    const add = (img) => {
      if (added[img.role]) return added[img.role];
      const id = 'rIdErp' + img.role, file = `media/erp_${img.role}.${img.ext}`;
      files.set('word/' + file, img.bytes);
      rels = rels.replace('</Relationships>', `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${file}"/></Relationships>`);
      if (!new RegExp(`Extension="${img.ext}"`, 'i').test(ct)) ct = ct.replace('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">', `$&<Default Extension="${img.ext}" ContentType="image/${img.ext}"/>`);
      put[img.role] = true;
      return (added[img.role] = id);
    };
    let xml = glue(s8.decode(files.get(n)));
    xml = rows(xml, d);
    xml = itemsBlock(xml, d);
    xml = fill(xml, vals, missing);
    // оставшиеся теги без значения (свои теги, не заполненные в документе) — убираем, запоминаем
    xml = xml.replace(T_RE, (m, o, t, cl) => (/\{[^{}]{1,80}\}/.test(t) ? pres(o) + t.replace(TAG_RE, (mm, raw) => { missing.add(xun(raw)); return ''; }) + cl : m));
    xml = images(xml, rels, files, pics, add);
    files.set(n, u8.encode(xml));
    if (Object.keys(added).length) files.set(relN, u8.encode(rels));
  }
  files.set('[Content_Types].xml', u8.encode(ct));
  return { bytes: await zip(files), missing: [...missing], images: put };
}
