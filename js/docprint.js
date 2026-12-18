// Печатные формы документов (этап 2, часть 1; описание docs/features/documents-print.md).
// По прототипу prototype/docs.html: счёт — по образцу Точки (решение 2026-12-04), приложение-спецификация, УПД (альбомный лист), акт, КП.
// Договор печатается из шаблона Word владельца — часть 2.
// Подпись и печать — PNG без фона, смешиваются с листом (mix-blend-mode: multiply), чтобы выглядеть как скан.
import { esc } from './ui.js?v=be5c2be';
import { qrSvg, payString } from './qr.js?v=be5c2be';

// ---------- деньги и сумма прописью ----------
export const money = (n) => (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fnum = (n) => (Math.round((Number(n) || 0) * 1000) / 1000).toLocaleString('ru-RU', { maximumFractionDigits: 3 });
// расчётный и корр. счёт — группами по 4 цифры, чтобы удобно читать (владелец 2026-12-05); в QR — без пробелов
export const acc4 = (s) => String(s || '').replace(/\s/g, '').replace(/(\d{4})(?=\d)/g, '$1 ');
export const dru = (d) => (d ? String(d).slice(0, 10).split('-').reverse().join('.') : '');
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
export const dlong = (d) => { if (!d) return ''; const [y, m, dd] = String(d).slice(0, 10).split('-'); return `${+dd} ${MONTHS[+m - 1]} ${y} г.`; };
const plural = (n, f) => { n = Math.abs(n) % 100; const n1 = n % 10; return n > 10 && n < 20 ? f[2] : n1 > 1 && n1 < 5 ? f[1] : n1 === 1 ? f[0] : f[2]; };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

function words(n, fem) {
  const u = [['', 'один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять'], ['', 'одна', 'две', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять']];
  const teen = ['десять', 'одиннадцать', 'двенадцать', 'тринадцать', 'четырнадцать', 'пятнадцать', 'шестнадцать', 'семнадцать', 'восемнадцать', 'девятнадцать'];
  const tens = ['', '', 'двадцать', 'тридцать', 'сорок', 'пятьдесят', 'шестьдесят', 'семьдесят', 'восемьдесят', 'девяносто'];
  const hund = ['', 'сто', 'двести', 'триста', 'четыреста', 'пятьсот', 'шестьсот', 'семьсот', 'восемьсот', 'девятьсот'];
  const tri = (x, f) => { const h = Math.floor(x / 100), t = Math.floor((x % 100) / 10), o = x % 10; return [hund[h], t === 1 ? teen[o] : tens[t], t === 1 ? '' : u[f ? 1 : 0][o]].filter(Boolean).join(' '); };
  if (n === 0) return 'ноль';
  const parts = [], b = Math.floor(n / 1e9), m = Math.floor((n % 1e9) / 1e6), th = Math.floor((n % 1e6) / 1000), r = n % 1000;
  if (b) parts.push(tri(b, false), plural(b, ['миллиард', 'миллиарда', 'миллиардов']));
  if (m) parts.push(tri(m, false), plural(m, ['миллион', 'миллиона', 'миллионов']));
  if (th) parts.push(tri(th, true), plural(th, ['тысяча', 'тысячи', 'тысяч']));
  if (r) parts.push(tri(r, fem));
  return parts.join(' ');
}
export function sumWords(n) {
  const kop = Math.round((Number(n) || 0) * 100), r = Math.floor(kop / 100), k = kop % 100;
  return cap(words(r, false) + ' ' + plural(r, ['рубль', 'рубля', 'рублей']) + ' ' + String(k).padStart(2, '0') + ' ' + plural(k, ['копейка', 'копейки', 'копеек']));
}

// ---------- суммы позиций (как в карточке документа) ----------
export function lineOf(d, i) {
  const s = Math.round(Number(i.qty) * Number(i.price) * 100) / 100;
  const dd = !d.discount ? 0 : i.disc_type === '%' ? Math.round(s * Math.min(Number(i.disc) || 0, 100)) / 100 : Math.min(Number(i.disc) || 0, s);
  return { s, dd, sum: Math.round((s - dd) * 100) / 100 };
}
const totalOf = (d) => d.items.reduce((a, i) => a + lineOf(d, i).sum, 0);
const discOf = (d) => d.items.reduce((a, i) => a + lineOf(d, i).dd, 0);

// ---------- деление на листы ----------
// строки весят по числу строк текста в названии; на последнем листе оставляем место под итог и подписи
function paginate(items, { first, next, tail, cpl }) {
  const w = (i) => Math.max(1, Math.ceil(String(i.name || '').length / cpl));
  const pages = []; let i = 0, cap0 = first;
  if (!items.length) return [[]];
  while (i < items.length) {
    let used = 0, j = i;
    while (j < items.length && used + w(items[j]) <= cap0) used += w(items[j++]);
    if (j === i) j = i + 1; // очень длинное название — хотя бы одна строка на листе
    let restW = 0; for (let k = i; k < items.length; k++) restW += w(items[k]);
    if (restW <= cap0 - tail) { pages.push(items.slice(i)); break; }
    if (j === items.length) j = Math.max(i + 1, j - 1); // итог не помещается — последнюю строку переносим на новый лист
    pages.push(items.slice(i, j)); i = j; cap0 = next;
  }
  return pages;
}

// ---------- подпись и печать ----------
// sigLine: линия подписи; поверх — подпись, рядом — печать (если включено и картинки загружены)
// Подпись — личная, того сотрудника, кто печатает (c.sign: { name, data, post, basis } из my_sign); печать — общая компании.
function sigLine(c, { stamp = true, width = 150 } = {}) {
  const sg = mySig(c), st = c.withSign && c.signer !== 'ip' ? c.assets?.stamp : null;
  return `<span class="psig" style="width:${width}px">${sg ? `<img class="psig-s" src="${sg.data}" alt="">` : ''}${stamp && st ? `<img class="psig-p" src="${st}" alt="">` : ''}</span>`;
}
export const mySig = (c) => (c.withSign && c.signer !== 'ip' && c.sign?.data ? c.sign : null);

const co = (c) => c.company || {};
export const isIP = (c) => /^ИП\s/i.test(co(c).name || '') || String(co(c).inn || '').length === 12;
// Кто подписывает (владелец 2026-12-05, вариант А): в расшифровке ФИО того, кто печатает, с его должностью и доверенностью,
// с картинкой подписи или без неё (тогда расписывается ручкой). c.signer = 'ip' — «расшифровка — ИП»: ФИО предпринимателя
// (руководителя) из реквизитов, без картинок подписи и печати: он подпишет и поставит печать сам.
export const bossPost = (c) => (isIP(c) ? 'Индивидуальный предприниматель' : 'Руководитель');
export function who(c) {
  const s = c.sign || {}, boss = co(c).sign || '';
  if (c.signer === 'ip' || !s.name) return { name: boss, post: bossPost(c), basis: '', boss: true };
  const isBoss = boss && s.name.trim().toLowerCase() === boss.trim().toLowerCase();
  return { name: s.name, post: s.post || (isBoss ? bossPost(c) : ''), basis: isBoss ? '' : s.basis || '', boss: isBoss };
}
const signer = (c) => { const w = who(c); return w.name + (w.basis ? ', ' + w.basis : ''); };
const signerPost = (c) => who(c).post || bossPost(c);
const coLine = (c) => [co(c).name, co(c).inn && `ИНН ${co(c).inn}${co(c).kpp ? ' / КПП ' + co(c).kpp : ''}`, co(c).post_addr || co(c).addr].filter(Boolean).join(', ');
const cliLine = (c) => { const k = c.client || {}; return [k.name, k.inn && `ИНН${k.kpp ? '/КПП' : ''} ${k.inn}${k.kpp ? '/' + k.kpp : ''}`, k.legal_addr].filter(Boolean).join(', '); };

// ---------- счёт: по образцу Точки ----------
function invoice(d, c) {
  const a = c.account || {}, k = c.client || {}, t = totalOf(d), dsc = !!d.discount && discOf(d) > 0, cols = dsc ? 8 : 7;
  const pay = payString({ name: co(c).name, rs: a.rs, bank: a.bank, bik: a.bik, ks: a.ks, inn: co(c).inn, sum: t, purpose: `Оплата по счёту №${d.num} от ${dru(d.date)}. Без НДС` });
  let qr = ''; try { if (a.rs && a.bik) qr = qrSvg(pay, 150); } catch { qr = ''; }
  const head = `<tr class="th"><td style="width:24px">№</td><td>Название товара или услуги</td><td class="c bl">Кол-во</td><td class="c bl">Ед. изм.</td><td class="bl">Цена</td>${dsc ? '<td class="c bl">Скидка</td>' : ''}<td class="c bl">НДС</td><td class="r bl">Сумма</td></tr><tr><td colspan="${cols}" style="border-bottom:2px solid #000;padding:0"></td></tr>`;
  const row = (i, n) => { const l = lineOf(d, i); return `<tr class="tr"><td class="c">${n}</td><td><b>${esc(i.name)}</b></td><td class="c">${fnum(i.qty)}</td><td class="c">${esc(i.unit)}</td><td class="nw">${money(i.price)}</td>${dsc ? `<td class="c nw">${l.dd ? (i.disc_type === '%' ? fnum(i.disc) + '%' : money(l.dd)) : '—'}</td>` : ''}<td class="c nw">Без НДС</td><td class="r nw"><b>${money(l.sum)}</b></td></tr>`; };
  const chunks = paginate(d.items, { first: 16, next: 34, tail: 9, cpl: 48 });
  let n = 0;
  return chunks.map((ch, pi) => {
    const first = pi === 0, last = pi === chunks.length - 1;
    let h = '';
    if (first) h += `
      <div class="row2"><div>${c.assets?.logo ? `<img src="${c.assets.logo}" alt="" style="max-height:46px;max-width:200px;display:block;margin-bottom:10px">` : ''}<div style="font-size:15px;font-weight:800">${esc(co(c).name || '')}</div><div class="mut">Получатель</div></div>
        <div style="text-align:right"><div style="font-size:15px;font-weight:800">${money(t)} ₽</div><div class="mut">Без НДС</div></div></div>
      <div style="display:flex;gap:14px;margin-top:22px;align-items:stretch">
        <table class="bank"><tr><td style="width:55%;border-right:1px solid #000"><b>${esc(a.bank || '')}</b><div class="mut s">Банк получателя</div></td><td class="mut" style="text-align:right;width:74px;white-space:nowrap">БИК<br>Кор. счёт</td><td style="border-left:1px solid #000">${esc(a.bik || '')}<br><span style="white-space:nowrap">${esc(acc4(a.ks))}</span></td></tr>
          <tr style="border-top:2px solid #000"><td style="border-right:1px solid #000">ИНН ${esc(co(c).inn || '')}${co(c).kpp ? ' &nbsp; КПП ' + esc(co(c).kpp) : ''}<div style="border-top:1px solid #000;margin:6px -8px 0;padding:6px 8px 0"><b>${esc(co(c).name || '')}</b><div class="mut s">Получатель</div></div></td><td class="mut" style="text-align:right;vertical-align:top">Счёт</td><td style="border-left:1px solid #000;vertical-align:top;white-space:nowrap">${esc(acc4(a.rs))}</td></tr></table>
        ${qr ? `<div style="flex:none" title="QR-код для оплаты">${qr}</div>` : ''}
      </div>
      <h1 class="ph1">Счёт №${esc(d.num)} от ${dru(d.date)}</h1>
      <table class="kv2"><tr><td>Получатель:</td><td>${esc(coLine(c))}${a.rs ? `, р/с ${esc(acc4(a.rs))}, в банке ${esc(a.bank || '')}, БИК ${esc(a.bik || '')}, к/с ${esc(acc4(a.ks))}` : ''}</td></tr>
        <tr><td>Плательщик:</td><td>${esc(cliLine(c))}${k.accounts?.[0] ? `, р/с ${esc(acc4(k.accounts[0].rs))}, в банке ${esc(k.accounts[0].bank)}, БИК ${esc(k.accounts[0].bik)}${k.accounts[0].ks ? ', к/с ' + esc(acc4(k.accounts[0].ks)) : ''}` : ''}</td></tr>
        ${d.basis ? `<tr><td>Основание:</td><td>${esc(d.basis)}</td></tr>` : ''}</table>`;
    else h += `<div class="row2 mut" style="margin-bottom:14px"><span>Счёт №${esc(d.num)} от ${dru(d.date)}</span><span>продолжение</span></div>`;
    h += `<table class="items">${head}${ch.map((i) => row(i, ++n)).join('')}</table>`;
    if (last) h += `
      <div class="row2" style="margin-top:22px;gap:20px"><div>Всего ${d.items.length} ${plural(d.items.length, ['наименование', 'наименования', 'наименований'])} на сумму ${money(t)} ₽.<br>${esc(sumWords(t))}</div>
        <div style="min-width:250px">${dsc ? `<div class="row2" style="margin-bottom:8px"><span>Скидка:</span><span>${money(discOf(d))} ₽</span></div>` : ''}<div class="row2" style="align-items:baseline"><span>Итог к оплате:</span><b style="font-size:20px">${money(t)} ₽</b></div><div style="margin-top:10px">Без НДС</div></div></div>
      ${d.due ? `<div style="margin-top:24px">Срок оплаты: &nbsp; не позднее ${dlong(d.due)}</div>` : ''}
      ${d.comment ? `<div style="margin-top:12px;white-space:pre-line">${esc(d.comment)}</div>` : ''}
      <div class="row2" style="margin-top:64px;gap:30px;align-items:flex-start">
        <div style="flex:1">Получатель: ${sigLine(c)}<div style="margin-top:18px">${esc(signerPost(c))}<br>${esc(signer(c))}</div></div>
        <div style="flex:1;max-width:280px">Плательщик: <span class="psig" style="width:140px"></span><div style="margin-top:18px">${esc(k.rep_post || '')}<br>${esc(k.rep_name || '')}</div></div>
      </div>`;
    return h + foot(`Счёт №${d.num} от ${dru(d.date)}`, pi, chunks.length);
  });
}
const foot = (txt, pi, n) => `<div class="pfoot"><span>${esc(txt)}</span><span>Лист ${pi + 1} из ${n}</span></div>`;

// ---------- таблица позиций для приложения, акта и КП ----------
function itemsTable(d, ch, startN, { border = false, unitCol = true } = {}) {
  const dsc = !!d.discount && discOf(d) > 0;
  const td = border ? ' class="bx"' : '';
  const tr = border ? '' : ' class="tr"';
  return `<table class="items${border ? ' boxed' : ''}"><tr class="th${border ? ' b' : ''}"><td${td}>№</td><td${td}>Наименование</td>${unitCol ? `<td${td} class="c${border ? ' bx' : ''}">Ед.</td>` : ''}<td${td} class="c${border ? ' bx' : ''}">Кол-во</td><td${td} class="r${border ? ' bx' : ''}">Цена</td>${dsc ? `<td${td} class="r${border ? ' bx' : ''}">Скидка</td>` : ''}<td${td} class="r${border ? ' bx' : ''}">Сумма</td></tr>
    ${ch.map((i, k) => { const l = lineOf(d, i); return `<tr${tr}><td${td}>${startN + k}</td><td${td}>${esc(i.name)}</td>${unitCol ? `<td class="c${border ? ' bx' : ''}">${esc(i.unit)}</td>` : ''}<td class="c${border ? ' bx' : ''}">${fnum(i.qty)}${unitCol ? '' : ' ' + esc(i.unit)}</td><td class="r nw${border ? ' bx' : ''}">${money(i.price)}</td>${dsc ? `<td class="r nw${border ? ' bx' : ''}">${l.dd ? money(l.dd) : '—'}</td>` : ''}<td class="r nw${border ? ' bx' : ''}">${money(l.sum)}</td></tr>`; }).join('')}</table>`;
}
function simplePages(d, c, { headFirst, headNext, tailHtml, footTxt, tail = 10, first = 22, border = false, unitCol = true }) {
  const chunks = paginate(d.items, { first, next: 36, tail, cpl: 60 });
  let n = 1;
  return chunks.map((ch, pi) => {
    const h = (pi === 0 ? headFirst : headNext) + itemsTable(d, ch, n, { border, unitCol }) + (pi === chunks.length - 1 ? tailHtml : '');
    n += ch.length;
    return h + foot(footTxt, pi, chunks.length);
  });
}

// ---------- приложение (спецификация) ----------
function annex(d, c) {
  const t = totalOf(d), k = c.client || {}, p = c.parent || {};
  const top = `<div class="serif"><div class="annex-top">Приложение № ${esc(String(d.annex_no || ''))} к договору № ${esc(p.num || '')}${p.date ? ' от ' + dru(p.date) : ''}</div>`;
  return simplePages(d, c, {
    border: true,
    headFirst: `${top}<div style="text-align:right;margin-bottom:10px">${dru(d.date)}</div><div style="text-align:center;font-weight:700;margin-bottom:12px">${esc(d.title || 'Спецификация')}</div>
      <p style="text-indent:30px;margin:0 0 10px">Исполнитель обязуется изготовить и передать Заказчику следующую продукцию (оказать услуги):</p>`,
    headNext: top,
    tailHtml: `<p style="margin:10px 0 0;text-align:right"><b>Итого, без НДС: ${money(t)} ₽</b></p><p style="margin:6px 0">Итого: ${esc(sumWords(t))}, НДС не облагается.</p>
      <div class="grid2" style="margin-top:44px"><div>Заказчик:<br>${esc(k.name || '')}<br><br><span class="psig" style="width:130px"></span> / ${esc(k.rep_name || '')}</div>
        <div>Исполнитель:<br>${esc(co(c).name || '')}<br><br>${sigLine(c, { width: 130 })} / ${esc(signer(c))}</div></div></div>`,
    footTxt: `Приложение № ${d.annex_no} к договору № ${p.num || ''}`,
  }).map((h) => (h.startsWith('<div class="serif">') ? h : h));
}

// ---------- акт ----------
function act(d, c) {
  const t = totalOf(d), k = c.client || {}, dsc = !!d.discount && discOf(d) > 0;
  return simplePages(d, c, {
    headFirst: `<h1 class="ph1" style="margin-top:0">Акт № ${esc(d.num)} от ${dru(d.date)}</h1>
      <table class="kv2"><tr><td>Исполнитель:</td><td>${esc(coLine(c))}</td></tr><tr><td>Заказчик:</td><td>${esc(cliLine(c))}</td></tr>${d.basis ? `<tr><td>Основание:</td><td>${esc(d.basis)}</td></tr>` : ''}</table>`,
    headNext: `<div class="row2 mut" style="margin-bottom:14px"><span>Акт № ${esc(d.num)} от ${dru(d.date)}</span><span>продолжение</span></div>`,
    tailHtml: `${dsc ? `<p style="text-align:right;margin:10px 0 0">Скидка: ${money(discOf(d))} ₽</p>` : ''}<p style="text-align:right;margin:8px 0 0"><b>Итого: ${money(t)} ₽</b><br>Без НДС</p>
      <p>Всего оказано услуг ${d.items.length} на сумму ${money(t)} ₽. ${esc(sumWords(t))}.</p>
      ${d.comment ? `<p style="white-space:pre-line">${esc(d.comment)}</p>` : ''}
      <p>Вышеперечисленные услуги выполнены полностью и в срок. Заказчик претензий по объёму, качеству и срокам оказания услуг не имеет.</p>
      <div class="grid2" style="margin-top:50px"><div><b>Исполнитель</b><br>${esc(co(c).name || '')}<br><br>${sigLine(c, { width: 130 })} / ${esc(signer(c))}</div>
        <div><b>Заказчик</b><br>${esc(k.name || '')}<br><br><span class="psig" style="width:130px"></span> / ${esc(k.rep_name || '')}</div></div>`,
    footTxt: `Акт № ${d.num} от ${dru(d.date)}`,
  });
}

// ---------- коммерческое предложение ----------
function offer(d, c) {
  const t = totalOf(d), k = c.client || {}, dsc = !!d.discount && discOf(d) > 0, logo = c.assets?.logo;
  return simplePages(d, c, {
    unitCol: false, first: 20,
    headFirst: `<div class="row2" style="align-items:flex-start"><div><h1 class="ph1" style="margin:0 0 4px">Коммерческое предложение № ${esc(d.num)}</h1><div>от ${dru(d.date)}</div></div>${logo ? `<img src="${logo}" alt="" style="max-height:60px;max-width:220px">` : ''}</div>
      <p style="margin-top:16px">Для: ${esc(k.name || '')}<br>От: ${esc(co(c).name || '')}${co(c).phone ? ', ' + esc(co(c).phone) : ''}${co(c).email ? ', ' + esc(co(c).email) : ''}</p>`,
    headNext: `<div class="row2 mut" style="margin-bottom:14px"><span>КП № ${esc(d.num)} от ${dru(d.date)}</span><span>продолжение</span></div>`,
    tailHtml: `${dsc ? `<p style="text-align:right;margin:10px 0 0">Скидка: ${money(discOf(d))} ₽</p>` : ''}<p style="text-align:right;margin:8px 0 0">Итого: <b style="font-size:16px">${money(t)} ₽</b>, без НДС</p>
      ${d.comment ? `<p style="white-space:pre-line">${esc(d.comment)}</p>` : ''}
      <div style="margin-top:44px">${esc(co(c).name || '')} &nbsp; ${sigLine(c, { width: 130 })} / ${esc(signer(c))}</div>`,
    footTxt: `КП № ${d.num} от ${dru(d.date)}`,
  });
}

// ---------- УПД: в точности как в Точке (владелец 2026-12-05, образцы «УПД №84» и «УПД №85» из Точки) ----------
// Альбомный лист; статус 1 в рамке; 20 колонок с прослеживаемостью; подписи: руководитель, ИП, главный бухгалтер,
// «сдал» (12), ответственный за оформление (15). Все наши строки подписывает тот, кто оформляет документ (who). Размеры сняты с образца Точки (ширина таблицы 1228 → 1063 px).
// ширины столбцов в пикселях (лист 1063 px): узкие — у всегда пустых столбцов прослеживаемости 10–14, широкое — наименование
// (владелец 2026-12-05: сделать УПД компактнее, чтобы на один лист входило больше строк)
const UPD_COLS = [66, 18, 255, 26, 24, 36, 40, 54, 64, 54, 40, 46, 64, 30, 32, 50, 24, 36, 52, 52];
const UPD_LINE = UPD_COLS[0]; // жирная линия слева — по границе первого столбца
const slotSig = (c) => mySig(c)?.data || null; // все наши строки подписывает один человек — тот, кто оформляет (владелец 2026-12-05)
const sgName = (c) => who(c).name;
function upd(d, c) {
  const t = totalOf(d), k = c.client || {}, okei = c.okei || {}, ip = isIP(c);
  const rub = (n) => money(n) + ' ₽';
  const f = (label, value, code) => `<div class="u-f"><span class="u-l">${label}</span><span class="u-v">${value}</span><i class="u-c">${code}</i></div>`;
  const sig = (slot) => { const s = c.withSign && slot ? slotSig(c, slot) : null; return s ? `<img class="u-img" src="${s}" alt="">` : ''; };
  const cap = (txt) => `<span class="u-cap">${txt}</span>`;
  const cons = d.consignee && String(d.cons_name || '').trim() ? esc(d.cons_name) + (d.cons_addr ? ', ' + esc(d.cons_addr) : '') : '—';
  const colg = `<colgroup>${UPD_COLS.map((w) => `<col style="width:${w}px">`).join('')}</colgroup>`;
  const thead = `<tr class="h1"><th rowspan="2">Код товара / работ / услуг</th><th rowspan="2">№ п/п</th><th rowspan="2">Наименование товара (описание выполненных работ, оказанных услуг), имущест&shy;венного права</th><th rowspan="2">Код вида товара</th><th colspan="2" class="g">Единица измерения</th><th rowspan="2">Количество (объём)</th><th rowspan="2">Цена (тариф) за единицу измерения</th><th rowspan="2">Стоимость товаров (работ, услуг), имущест&shy;венных прав без налога — всего</th><th rowspan="2">В том числе сумма акциза</th><th rowspan="2">Налоговая ставка</th><th rowspan="2">Сумма налога, предъяв&shy;ляемая покупателю</th><th rowspan="2">Стоимость товаров (работ, услуг), имущест&shy;венных прав с налогом — всего</th><th colspan="2" class="g">Страна происхождения товара</th><th rowspan="2">Регистра&shy;ционный номер декларации на товары или регистра&shy;ционный номер партии товара, подлежащего просле&shy;живае&shy;мости</th><th colspan="2" class="g">Количест&shy;венная единица измерения товара, исполь&shy;зуемая в целях осущест&shy;вления просле&shy;живае&shy;мости</th><th rowspan="2">Количество товара, подлежащего просле&shy;живае&shy;мости, в количест&shy;венной единице измерения товара, исполь&shy;зуемой в целях осущест&shy;вления просле&shy;живае&shy;мости</th><th rowspan="2">Стоимость товара, подлежащего просле&shy;живае&shy;мости, без налога на добавленную стоимость, в рублях</th></tr>
    <tr class="h2"><th>код</th><th>условное обозна&shy;чение (нацио&shy;нальное)</th><th>цифровой код</th><th>краткое наиме&shy;нование</th><th>код</th><th>условное обозна&shy;чение</th></tr>
    <tr class="h3">${['А', '1', '1а', '1б', '2', '2а', '3', '4', '5', '6', '7', '8', '9', '10', '10а', '11', '12', '12а', '13', '14'].map((x) => `<td>${x}</td>`).join('')}</tr>`;
  const row = (i, n) => { const l = lineOf(d, i), code = okei[i.unit] || ''; return `<tr class="ur"><td class="c">—</td><td class="c">${n}</td><td>${esc(i.name)}</td><td class="c">—</td><td class="c">${esc(code || '—')}</td><td class="c">${esc(i.unit)}</td><td class="c">${fnum(i.qty)}</td><td class="rt">${rub(i.qty ? l.sum / i.qty : 0)}</td><td class="rt">${rub(l.sum)}</td><td class="c">Без акциза</td><td class="c">Без НДС</td><td class="c">Без НДС</td><td class="rt">${rub(l.sum)}</td>${'<td class="c">-</td>'.repeat(7)}</tr>`; };

  const head = `<div class="u-top"><div class="u-st"><span class="u-badge"><span>1</span></span><b>Универсальный передаточный документ</b></div>
    <div class="u-main"><div class="u-hd"><div><div class="u-title">Счёт-фактура №${esc(d.num)} от ${dru(d.date)}</div><div>Исправление № — от —</div></div>
      <div class="u-law">Приложение №1 к постановлению Правительства Российской Федерации от 26 декабря 2011г. №1137<br>(в ред. постановления Правительства РФ от 23.01.2026 № 26)</div></div>
      <div class="u-2c"><div>${f('<b>Продавец</b>', `<b>${esc(co(c).name || '')}</b>`, '(2)')}${f('Адрес', esc(co(c).addr || ''), '(2а)')}${f('ИНН / КПП продавца', esc((co(c).inn || '') + (co(c).kpp ? ' / ' + co(c).kpp : '')), '(2б)')}${f('Грузоотправитель и его адрес', 'тот же', '(3)')}${f('Грузополучатель и его адрес', cons, '(4)')}</div>
        <div>${f('<b>Покупатель</b>', `<b>${esc(k.name || '')}</b>`, '(6)')}${f('Адрес', esc(k.legal_addr || ''), '(6а)')}${f('ИНН / КПП покупателя', esc((k.inn || '') + (k.kpp ? ' / ' + k.kpp : '')), '(6б)')}${f('Валюта', 'российский рубль, 643', '(7)')}${f('Идентификатор государственного контракта, договора (если есть)', esc(d.custom?.ИГК || '—'), '(8)')}</div></div>
      <div class="u-1c">${f('К платёжно-расчётному документу', '', '(5)')}${f('Документ об отгрузке', `Документ об отгрузке товаров (выполнении работ), передаче имущественных прав (документ об оказании услуг) № ${esc(d.num)} от ${dru(d.date)}`, '(5а)')}${f('К счёту-фактуре (счетам-фактурам), выставленному (выставленным) при получении оплаты, частичной оплаты', '', '(5б)')}</div></div></div>`;
  // итог и подписи руководителя / ИП / бухгалтера — в «скобке» (жирная линия слева и снизу), как в Точке.
  // Жирная линия слева идёт без разрыва: шапка → граница первого столбца таблицы → итог → подписи (владелец 2026-12-05)
  const total = `<table class="u-tot">${colg}<tr><td class="u-a"></td><td></td><td colspan="6"><b>Всего к оплате</b> <i class="u-c">(9)</i></td><td class="rt"><b>${rub(t)}</b></td><td colspan="2"></td><td class="c"><b>Без НДС</b></td><td class="rt"><b>${rub(t)}</b></td><td colspan="7"></td></tr></table>`;
  const sline = (label, sg, name) => `<div class="u-sg"><span>${label}</span><span class="u-ln">${sg}${cap('подпись')}</span><span class="u-ln">${name}${cap('ФИО')}</span></div>`;
  const fio = esc(sgName(c)) + (who(c).basis ? `<span class="u-bs">${esc(who(c).basis)}</span>` : '');
  const stamp = c.withSign && c.signer !== 'ip' && c.assets?.stamp ? `<img class="u-stamp" src="${c.assets.stamp}" alt="">` : '';
  const brk = `${total}<div class="u-br"><div class="u-2c u-sgs">
      <div>${sline('Руководитель организации или иное уполномоченное лицо', ip ? '' : sig('head'), ip ? '' : fio)}${sline('Индивидуальный предприниматель или иное уполномоченное лицо', ip ? sig('ip') : '', ip ? fio : '')}${stamp}</div>
      <div>${sline('Главный бухгалтер или иное уполномоченное лицо', '', '')}<div class="u-sg u-reg"><span>Реквизиты свидетельства о государственной регистрации индивидуального предпринимателя</span><span>${ip ? esc(co(c).ogrn || '') : ''}</span></div></div></div></div>`;
  const wide = (label, value, code, capt) => `<div class="u-w"><span>${label}</span><span class="u-ln">${value}${cap(capt)}</span><i class="u-c">${code}</i></div>`;
  const basis = `<div class="u-low">${wide('Основание передачи (сдачи) / получения (приёмки)', esc(d.basis || ''), '(10)', 'договор, доверенность и др.')}${wide('Данные о транспортировке и грузе', '', '(11)', '(транспортная накладная, поручение экспедитору, экспедиторская/складская расписка и др. / масса нетто/брутто груза, если не приведены ссылки на транспортные документы, содержащие эти сведения)')}</div>`;
  const person = (name, slot, code) => `<div class="u-p"><span class="u-ln">${esc(name && !who(c).boss ? who(c).post : '')}${cap('должность')}</span><span class="u-ln">${esc(name || '')}${cap('ФИО')}</span><span class="u-ln">${sig(slot)}${cap('подпись')}</span><i class="u-c">${code}</i></div>`;
  const side = (gave, n, name, slot) => `<div><div class="u-sh"><b>Товар (груз) ${gave ? 'передал' : 'получил'} / услуги, результаты работ, права</b> <span class="u-box">${gave ? 'сдал' : 'принял'}</span></div>
      ${person(name, slot, `(${n})`)}
      <div class="u-d"><span>Дата отгрузки, передачи (сдачи)</span><span class="u-ln"><span>«</span><span>»</span><span>20</span><span>г.</span></span><i class="u-c">(${n + 1})</i></div>
      <div class="u-d"><span>Иные сведения</span><span class="u-ln">${cap('ссылки на неотъемлемые приложения, сопутствующие документы, иные документы и т. п.')}</span><i class="u-c">(${n + 2})</i></div>
      <div class="u-rh">Ответственный за правильность оформления факта хозяйственной жизни</div>
      ${person(name, gave ? 'resp' : null, `(${n + 3})`)}
      <div>Наименование экономического субъекта — составителя документа (в т. ч. комиссионера / агента)</div>
      <div class="u-d u-e"><span class="u-ln">${gave ? esc((co(c).name || '') + (co(c).inn ? ', ИНН ' + co(c).inn : '')) : ''}${cap('(может не заполняться при проставлении печати в М.П., может быть указан ИНН / КПП)')}</span><i class="u-c">(${n + 4})</i></div></div>`;
  // «Товар передал / принял» и «Ответственный за оформление» — один блок: не разрывается (владелец 2026-12-05)
  const keep = `<div class="u-2c u-keep">${side(true, 12, sgName(c), 'gave')}${side(false, 17, '', null)}</div>`;

  // деление на листы по высотам блоков (сняты с отрисовки шрифтом Manrope; рабочая высота листа 734 px):
  // шапка 153, заголовок таблицы 122, строка 6 + 10 на строку текста (в наименование входит ~55 знаков), итог с подписями 80,
  // основание 38, блок «передал / принял / ответственный» 125. Короткие позиции: до 12 на одном листе вместе с подписями
  const LIM = 728, TH = 124, lines = (s) => Math.max(1, Math.ceil(String(s || '').length / 50));
  const blocks = [{ h: 156, html: head, bx: true }, { h: TH, thead: true }]
    .concat(d.items.map((i, n) => ({ h: 7 + 10 * lines(i.name), item: i, n: n + 1 })))
    .concat([{ h: 82, html: brk, bx: true }, { h: 40, html: basis }, { h: 128, html: keep }]);
  const pages = []; let cur = [], used = 0, tbl = null;
  const flushTbl = () => { if (tbl) { cur.push({ bx: true, html: `<table class="u-t">${colg}${thead}${tbl.join('')}</table>` }); tbl = null; } };
  // шапка, таблица, итог и подписи идут подряд в одной рамке .u-bx — жирная линия слева рисуется одним элементом на всю её высоту
  const newPage = () => { flushTbl(); const k = cur.findIndex((x) => !x.bx), n = k < 0 ? cur.length : k, h = (a) => a.map((x) => x.html).join('');
    pages.push((n ? `<div class="u-bx" style="--ul:${UPD_LINE}px">${h(cur.slice(0, n))}</div>` : '') + h(cur.slice(n))); cur = []; used = 0; };
  for (const b of blocks) {
    if (b.thead) { tbl = []; used += b.h; continue; }
    if (b.item) {
      if (used + b.h > LIM) { newPage(); tbl = []; used += TH; }
      tbl.push(row(b.item, b.n)); used += b.h; continue;
    }
    flushTbl();
    if (used + b.h > LIM && (cur.length || used)) newPage();
    cur.push({ html: b.html, bx: !!b.bx }); used += b.h;
  }
  newPage();
  return pages.map((p, i) => `<div class="u" lang="ru">${p}</div><div class="u-foot">УПД №${esc(d.num)} от ${dru(d.date)}. Лист ${i + 1} из ${pages.length}</div>`);
}

// ---------- общее ----------
// c: { company, account, client, parent, assets: {logo, stamp}, sign: {name, data, post, basis}, withSign, okei: {единица: код} }. null — формы пока нет (договор — из шаблона Word, часть 2).
export function pagesOf(d, c) {
  const f = { invoice, annex, act, offer, upd }[d.type];
  return f ? f(d, c) : null;
}
export const isLandscape = (d) => d.type === 'upd';
// подпись и печать — дополнительная возможность: по умолчанию выключены у всех документов (владелец 2026-12-05)
export const signDefault = () => false;

export function previewHTML(d, c) {
  const pages = pagesOf(d, c); if (!pages) return '';
  const land = isLandscape(d);
  return pages.map((p) => `<div class="pagewrap" data-w="${land ? 1123 : 794}"><div class="page${land ? ' land' : ''}">${p}</div></div>`).join('');
}
// масштаб листов под ширину колонки
export function fitPages(root = document) {
  root.querySelectorAll('.pagewrap').forEach((w) => {
    const pg = w.firstElementChild, sc = w.clientWidth / +w.dataset.w;
    pg.style.transform = `scale(${sc})`; w.style.height = pg.offsetHeight * sc + 'px';
  });
}
// печать (или «Сохранить как PDF» в окне печати): листы без масштаба, остальная страница скрыта
export function printDoc(d, c, fileName) {
  const pages = pagesOf(d, c); if (!pages) return false;
  const land = isLandscape(d);
  const root = document.createElement('div');
  root.id = 'printRoot';
  root.innerHTML = pages.map((p) => `<div class="page${land ? ' land' : ''}">${p}</div>`).join('');
  document.body.append(root); document.body.classList.add('printing');
  const was = document.title; document.title = fileName || was;
  const done = () => { root.remove(); document.body.classList.remove('printing'); document.title = was; window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  // картинки и шрифт Manrope должны успеть загрузиться
  Promise.all([document.fonts?.ready, ...Array.from(root.querySelectorAll('img')).map((i) => (i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; })))]).then(() => {
    window.print();
    setTimeout(() => { if (document.getElementById('printRoot')) done(); }, 1500); // на телефоне afterprint бывает не всегда
  });
  return true;
}

// ---------- PDF-файл: листы рисуются в картинку (как скан) и собираются в PDF ----------
// Без сторонних библиотек: лист → SVG с HTML внутри → холст 2× → JPEG → PDF (по листу на страницу). Текст в таком PDF не выделяется — как у скана.
function pageCss() {
  return Array.from(document.styleSheets).flatMap((sh) => { try { return Array.from(sh.cssRules); } catch { return []; } })
    .map((x) => x.cssText).filter((t) => /\.page|\.psig/.test(t) && !/@media/.test(t)).join('\n')
    + '\n.page, .page * { box-sizing: border-box; }'; // общее правило сайта (* { box-sizing }) в лист-картинку само не попадает — без него лист шире A4 и правый край обрезан
}
async function pageJpeg(html, land, css, scale = 2) {
  const W = land ? 1123 : 794, H = land ? 794 : 1123;
  const el = document.createElement('div');
  el.innerHTML = `<style>${css}</style><div class="page${land ? ' land' : ''}" style="position:relative;transform:none;box-shadow:none">${html}</div>`;
  const xml = new XMLSerializer().serializeToString(el);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><foreignObject width="100%" height="100%">${xml}</foreignObject></svg>`;
  const img = new Image();
  await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('Не удалось нарисовать лист для PDF')); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); });
  const cv = document.createElement('canvas'); cv.width = W * scale; cv.height = H * scale;
  const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, 0, 0, cv.width, cv.height);
  const blob = await new Promise((res) => cv.toBlob(res, 'image/jpeg', 0.9));
  return { bytes: new Uint8Array(await blob.arrayBuffer()), w: cv.width, h: cv.height, land };
}
// простой PDF: каждая страница A4 — одна картинка JPEG. pages: [{ bytes, w, h, land }]
export function jpegsToPdf(pages) {
  const enc = new TextEncoder(), parts = [], offs = []; let len = 0;
  const add = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
  const obj = (n, body) => { offs[n] = len; add(`${n} 0 obj\n`); body(); add('\nendobj\n'); };
  add('%PDF-1.4\n');
  const n = pages.length, kids = pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
  obj(1, () => add('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => add(`<< /Type /Pages /Kids [${kids}] /Count ${n} >>`));
  pages.forEach((p, i) => {
    const pw = p.land ? 841.89 : 595.28, ph = p.land ? 595.28 : 841.89, b = 3 + i * 3;
    const cs = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;
    obj(b, () => add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 ${b + 2} 0 R >> >> /Contents ${b + 1} 0 R >>`));
    obj(b + 1, () => add(`<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`));
    obj(b + 2, () => { add(`<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.bytes.length} >>\nstream\n`); add(p.bytes); add('\nendstream'); });
  });
  const total = 3 + n * 3, xref = len;
  add(`xref\n0 ${total}\n0000000000 65535 f \n` + Array.from({ length: total - 1 }, (_, i) => String(offs[i + 1]).padStart(10, '0') + ' 00000 n \n').join(''));
  add(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}
// шрифт Manrope (открытая лицензия OFL) для PDF: лист рисуется картинкой, внешние шрифты туда не подгружаются,
// поэтому берём файлы шрифта с Google Fonts (как и сам сайт) и вкладываем в лист. Не получилось — лист рисуется запасным шрифтом.
const FONT_URL = 'https://fonts.googleapis.com/css2?family=Manrope:wght@400;600;700;800&display=swap';
let fontCssP = null;
function fontCss() {
  fontCssP ||= (async () => {
    const css = await (await fetch(FONT_URL)).text();
    const faces = css.split('@font-face').slice(1).map((b) => '@font-face' + b.slice(0, b.indexOf('}') + 1))
      .filter((f) => /U\+0400|U\+0000-00FF/.test(f));
    const toData = async (u) => { const b = await (await fetch(u)).blob(); return await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b); }); };
    const out = [];
    for (const f of faces) { const m = f.match(/url\(([^)]+)\)/); if (m) out.push(f.replace(m[1], await toData(m[1]))); }
    return out.join(String.fromCharCode(10));
  })().catch(() => { fontCssP = null; return ''; });
  return fontCssP;
}
export async function pdfBlob(d, c) {
  const pages = pagesOf(d, c); if (!pages) return null;
  const css = (await fontCss()) + ' ' + pageCss(), land = isLandscape(d), out = [];
  for (const p of pages) out.push(await pageJpeg(p, land, css));
  return jpegsToPdf(out);
}
export async function downloadPdf(d, c, fileName) {
  const blob = await pdfBlob(d, c); if (!blob) return false;
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = String(fileName || 'документ').replace(/[\/:*?"<>|]+/g, ' ').trim() + '.pdf';
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return true;
}

// ---------- скан подписи и печати: убираем фон бумаги ----------
// Белый и серый фон становится прозрачным, чернила сохраняют цвет; поля обрезаются. Картинка с готовой прозрачностью — только обрезка и уменьшение.
export async function cleanScan(file, { maxSide = 900 } = {}) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Не удалось открыть картинку — нужен JPG или PNG')); i.src = url; });
    const sc = Math.min(1, maxSide / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * sc)), h = Math.max(1, Math.round(img.height * sc));
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d'); g.drawImage(img, 0, 0, w, h);
    const im = g.getImageData(0, 0, w, h), p = im.data;
    let hasAlpha = false; for (let i = 3; i < p.length; i += 4) if (p[i] < 250) { hasAlpha = true; break; }
    if (!hasAlpha) {
      // уровень бумаги: светлый край распределения яркости (фото на телефон — бумага серая)
      const hist = new Array(256).fill(0);
      for (let i = 0; i < p.length; i += 4) hist[Math.round(0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2])]++;
      let acc = 0, paper = 255; const lim = (w * h) * 0.4;
      for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc >= lim) { paper = Math.max(v, 120); break; } }
      for (let i = 0; i < p.length; i += 4) {
        const c = [0, 1, 2].map((k) => Math.min(255, (p[i + k] * 255) / paper));
        let a = Math.max(...c.map((x) => (255 - x) / 255));
        if (a < 0.14) a = 0; else a = Math.min(1, (a - 0.14) / 0.6);
        for (let k = 0; k < 3; k++) p[i + k] = a ? Math.max(0, Math.min(255, Math.round(255 - (255 - c[k]) / Math.max(a, 0.35)))) : 255;
        p[i + 3] = Math.round(a * 255);
      }
      g.putImageData(im, 0, 0);
    }
    // обрезка пустых полей
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (p[(y * w + x) * 4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) throw new Error('На картинке ничего не нашлось — нужен скан или фото на белом листе');
    const pad = 4; x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
    const out = document.createElement('canvas'); out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
    out.getContext('2d').drawImage(cv, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
    return out.toDataURL('image/png');
  } finally { URL.revokeObjectURL(url); }
}
