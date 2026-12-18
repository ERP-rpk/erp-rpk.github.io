// Шаблоны Word с тегами (документы, этап 2, часть 2; владелец 2026-12-10; описание docs/features/word-templates.md).
// Экран «Документы → Шаблоны»: загрузка .docx, найденные теги, шаблон по умолчанию, замена файла, удаление.
// Здесь же — «Скачать Word» из карточки документа и поля своих тегов в редакторе.
import { app, setTitle } from '../app.js?v=be5c2be';
import { $, $$, esc, toast, errText, modal } from '../ui.js?v=be5c2be';
import { docxScan, fillDocx, fromB64, toB64, TAG_GROUPS, tagKind, tagFix, INPUT_TAGS } from '../docx.js?v=be5c2be';

export const TPL_TYPES = { contract: 'Договор', annex: 'Приложение к договору', invoice: 'Счёт', upd: 'УПД', act: 'Акт', offer: 'КП' };
const GROUPS = [['Договоры и приложения', ['contract', 'annex']], ['Счета', ['invoice']], ['Закрывающие документы', ['upd', 'act']], ['Другие', ['offer']]];
const MAX = 3 * 1024 * 1024;
const can = (p) => app.me.perm(p);
const dt = (s) => (s ? new Date(s).toLocaleDateString('ru-RU') : '');
const kb = (n) => (n > 1024 * 1024 ? (n / 1024 / 1024).toFixed(1).replace('.', ',') + ' МБ' : Math.max(1, Math.round(n / 1024)) + ' КБ');

let CACHE = null;
export async function tplList(force) { if (!CACHE || force) CACHE = await app.api.docTplList(); return CACHE; }
export const tplsOf = (list, type) => list.filter((t) => t.type === type);
export const tplDefault = (list, type) => tplsOf(list, type).find((t) => t.is_default) || tplsOf(list, type)[0] || null;
// поля ввода под свои теги шаблона (и ИГК — он вводится руками)
export const inputTags = (t) => (t?.tags || []).filter((x) => tagKind(x) !== 'std' || INPUT_TAGS.includes(x));

const chip = (x) => `<code class="tg ${tagKind(x)}" title="${tagKind(x) === 'broken' ? 'похоже на {' + esc(tagFix(x)) + '}' : ''}">{${esc(x)}}</code>`;
const TAG_CSS = `<style>.tglist{display:flex;flex-wrap:wrap;gap:5px;margin:8px 0}.tg{padding:2px 7px;border-radius:6px;font-size:12.5px;background:#fff6d6;border:1px solid #f1dc8f}
  .tg.custom{background:#e8f0ff;border-color:#bcd0fb}.tg.broken{background:#ffe9e7;border-color:#f3b5ae;color:#b3261e}.tcards{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:10px}
  .tcard{border:1px solid var(--line);border-radius:12px;padding:12px 14px;background:#fff;display:flex;flex-direction:column;gap:6px}.tcard .tn{font-weight:700}.tcard .acts2{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px}</style>`;

// ---------- список шаблонов ----------
export async function drawTemplates(EL) {
  setTitle('Шаблоны Word');
  const list = await tplList(true), edit = can('doc_tpl'), del = can('doc_tpl_del');
  EL.innerHTML = TAG_CSS + `<div class="row" style="gap:8px;margin-bottom:12px;flex-wrap:wrap">
      <button class="btn primary" id="tUp" ${edit ? '' : 'disabled title="Нет права «Шаблоны Word: загружать и менять»"'}>+ Загрузить шаблон</button>
      <button class="btn" id="tHelp">Справка по тегам</button></div>
    <div class="card"><p class="small muted" style="margin:0">Шаблон — ваш файл Word (.docx) с тегами в фигурных скобках, как в Эльбе: <code>{НомерДокумента}</code>, <code>{НазваниеКонтр}</code>…
      Программа подставляет в теги данные документа и выдаёт готовый файл Word (кнопка «Скачать Word» в карточке документа). Картинки с замещающим текстом «Печать» и «ПодписьРуководителя»
      заменяются на вашу печать и подпись, если включена галочка «С подписью и печатью».</p></div>
    ${GROUPS.map(([g, ts]) => {
      const items = list.filter((t) => ts.includes(t.type));
      return `<h3 style="margin:18px 0 8px">${g}</h3>${items.length ? `<div class="tcards">${items.map((t) => {
        const own = (t.tags || []).filter((x) => tagKind(x) === 'custom').length, bad = (t.tags || []).filter((x) => tagKind(x) === 'broken').length;
        return `<div class="tcard"><div class="tn">${esc(t.name)}</div><div class="small muted">${esc(TPL_TYPES[t.type])} · ${esc(t.file_name)} · ${kb(t.size)}</div>
          <div class="row" style="gap:6px;flex-wrap:wrap">${t.is_default ? '<span class="chip ok nodot">по умолчанию</span>' : ''}<span class="chip nodot">тегов: ${(t.tags || []).length}</span>${own ? `<span class="chip blue nodot">своих: ${own}</span>` : ''}${bad ? `<span class="chip bad nodot">с опечаткой: ${bad}</span>` : ''}<span class="chip nodot">документов: ${t.used}</span></div>
          <div class="small muted">изменён ${dt(t.updated_at)}${t.updated_name ? ' · ' + esc(t.updated_name) : ''}</div>
          <div class="acts2"><button class="btn sm" data-tags="${t.id}">Теги</button><button class="btn sm" data-dl="${t.id}">Скачать файл</button>
            ${edit ? `<button class="btn sm" data-rep="${t.id}">Заменить файл</button><button class="btn sm" data-ren="${t.id}">Переименовать</button>${t.is_default ? '' : `<button class="btn sm" data-def="${t.id}">Сделать основным</button>`}` : ''}
            ${del ? `<button class="btn sm" style="color:var(--bad)" data-del="${t.id}">Удалить</button>` : ''}</div></div>`;
      }).join('')}</div>` : '<p class="muted small">Шаблонов нет.</p>'}`;
    }).join('')}`;
  const re = () => drawTemplates(EL), byId = (id) => list.find((t) => t.id === id);
  $('#tUp').onclick = () => upload(null, re);
  $('#tHelp').onclick = tagHelp;
  $$('[data-tags]', EL).forEach((b) => { b.onclick = () => showTags(byId(b.dataset.tags)); });
  $$('[data-dl]', EL).forEach((b) => { b.onclick = () => wrap(b, async () => { const t = await app.api.docTplGet(b.dataset.dl); saveFile(fromB64(t.data), t.file_name); }); });
  $$('[data-rep]', EL).forEach((b) => { b.onclick = () => upload(byId(b.dataset.rep), re); });
  $$('[data-ren]', EL).forEach((b) => { b.onclick = () => rename(byId(b.dataset.ren), re); });
  $$('[data-def]', EL).forEach((b) => { b.onclick = () => wrap(b, async () => { const t = byId(b.dataset.def); await app.api.docTplSave({ id: t.id, name: t.name, type: t.type, is_default: true }); toast('Шаблон по умолчанию: ' + t.name, 'ok'); re(); }); });
  $$('[data-del]', EL).forEach((b) => { b.onclick = () => remove(byId(b.dataset.del), re); });
}
async function wrap(btn, fn) { btn.disabled = true; try { await fn(); } catch (e) { toast(errText(e), 'bad'); } finally { btn.disabled = false; } }

function showTags(t) {
  const m = modal(TAG_CSS + `<h3>Теги шаблона «${esc(t.name)}»</h3>${tagsHtml(t.tags || [])}<div class="acts"><button class="btn" data-x>Закрыть</button></div>`, { wide: true });
  m.el.querySelector('[data-x]').onclick = m.close;
}
function tagsHtml(tags, images) {
  const own = tags.filter((x) => tagKind(x) === 'custom'), bad = tags.filter((x) => tagKind(x) === 'broken');
  return `<div class="tglist">${tags.map(chip).join('') || '<span class="muted small">Тегов не найдено.</span>'}</div>
    <p class="small muted" style="margin:4px 0">Жёлтые — стандартные, программа заполнит их сама.${own.length ? ` Синие — ваши: под них в документе появятся поля ввода (${own.map((x) => '«' + esc(x) + '»').join(', ')}).` : ''}</p>
    ${bad.length ? `<div class="alert bad">Похоже на опечатку: ${bad.map((x) => `<b>{${esc(x)}}</b> — правильно <b>{${esc(tagFix(x))}}</b>`).join('; ')}. Исправьте в Word и загрузите заново — или оставьте как есть, тогда это будет ваш тег с полем ввода.</div>` : ''}
    ${images ? `<p class="small" style="margin:6px 0 0">Картинки: печать — ${images.stamp ? '<b>есть</b>' : 'нет'}, подпись — ${images.sign ? '<b>есть</b>' : 'нет'}.${!images.stamp && !images.sign ? ' Чтобы программа ставила печать и подпись, вставьте в Word картинку-заглушку и в её «Замещающем тексте» напишите «Печать» или «ПодписьРуководителя».' : ''}</p>` : ''}`;
}

function upload(t, done) {
  const m = modal(TAG_CSS + `<h3>${t ? 'Заменить файл шаблона «' + esc(t.name) + '»' : 'Загрузить шаблон Word'}</h3>
    ${t ? '' : `<div class="grid2"><div class="field"><label>Вид документа</label><select id="uT">${Object.entries(TPL_TYPES).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></div>
      <div class="field"><label>Название</label><input id="uN" placeholder="например, Договор подряда"></div></div>`}
    <div class="field" style="margin-top:10px"><label>Файл .docx (до 3 МБ)</label><input type="file" id="uF" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"></div>
    <div id="uRes"></div>
    ${t ? '' : '<label class="row small" style="gap:6px;margin-top:8px"><input type="checkbox" id="uDef" checked style="width:16px;height:16px"> Сделать шаблоном по умолчанию для этого вида документа</label>'}
    <div class="acts"><button class="btn" data-x>Отмена</button><button class="btn primary" id="uOk" disabled>Сохранить</button></div>`, { wide: true });
  m.el.querySelector('[data-x]').onclick = m.close;
  let file = null;
  m.el.querySelector('#uF').onchange = async (e) => {
    const f = e.target.files[0]; file = null; m.el.querySelector('#uOk').disabled = true;
    const res = m.el.querySelector('#uRes'); if (!f) { res.innerHTML = ''; return; }
    if (!/\.docx$/i.test(f.name)) { res.innerHTML = '<div class="alert bad">Нужен файл Word в формате .docx. Старый .doc откройте в Word и сохраните как .docx.</div>'; return; }
    if (f.size > MAX) { res.innerHTML = '<div class="alert bad">Файл больше 3 МБ — уменьшите картинки в Word («Сжать рисунки») и загрузите снова.</div>'; return; }
    res.innerHTML = '<p class="muted small">Читаю файл…</p>';
    try {
      const bytes = new Uint8Array(await f.arrayBuffer()), s = await docxScan(bytes);
      file = { name: f.name, bytes, tags: s.tags };
      res.innerHTML = `<div class="alert ok" style="margin-top:10px">Файл «${esc(f.name)}» прочитан. Найдено тегов: ${s.tags.length}.</div>${tagsHtml(s.tags, s.images)}`;
      const n = m.el.querySelector('#uN'); if (n && !n.value) n.value = f.name.replace(/\.docx$/i, '').replace(/_/g, ' ').trim();
      m.el.querySelector('#uOk').disabled = false;
    } catch (er) { res.innerHTML = `<div class="alert bad">${esc(er.message || 'Не удалось прочитать файл')}</div>`; }
  };
  m.el.querySelector('#uOk').onclick = (ev) => wrap(ev.target, async () => {
    if (!file) return;
    const p = t ? { id: t.id, name: t.name, type: t.type } : { name: m.el.querySelector('#uN').value.trim(), type: m.el.querySelector('#uT').value, is_default: m.el.querySelector('#uDef').checked };
    if (!p.name) { toast('Напишите название шаблона', 'bad'); return; }
    await app.api.docTplSave({ ...p, file_name: file.name, data: toB64(file.bytes), tags: file.tags });
    m.close(); toast(t ? 'Файл заменён, список тегов обновлён' : 'Шаблон сохранён', 'ok'); CACHE = null; done();
  });
}
function rename(t, done) {
  const m = modal(`<h3>Переименовать шаблон</h3><div class="field"><input id="rN" value="${esc(t.name)}"></div><div class="acts"><button class="btn" data-x>Отмена</button><button class="btn primary" id="rOk">Сохранить</button></div>`);
  m.el.querySelector('[data-x]').onclick = m.close;
  m.el.querySelector('#rOk').onclick = (ev) => wrap(ev.target, async () => { await app.api.docTplSave({ id: t.id, name: m.el.querySelector('#rN').value, type: t.type }); m.close(); CACHE = null; done(); });
}
function remove(t, done) {
  const m = modal(`<h3>Удалить шаблон «${esc(t.name)}»?</h3><p>Шаблон пропадёт из списка. Документы, уже созданные по нему, останутся${t.used ? ` (${t.used})` : ''}, но скачать их в Word по этому шаблону будет нельзя — выберите другой шаблон.</p>
    <div class="acts"><button class="btn" data-x>Отмена</button><button class="btn" style="color:var(--bad)" id="dOk">Удалить</button></div>`);
  m.el.querySelector('[data-x]').onclick = m.close;
  m.el.querySelector('#dOk').onclick = (ev) => wrap(ev.target, async () => { await app.api.docTplDelete(t.id); m.close(); toast('Шаблон удалён', 'ok'); CACHE = null; done(); });
}

const HINT = {
  ФИОИП: 'ФИО предпринимателя без «ИП»', ФИОДляПодписи: 'Фамилия И. О. того, кто подписывает (или ваше — при «расшифровка — ИП»)', ОГРН: 'только номер', ДатаОГРН: 'дата из поля ОГРН в реквизитах',
  КонтрВЛице: 'из карточки контрагента: «в лице кого», например «директора Иванова Ивана Ивановича»', ОснованиеКонтр: 'например, Устава', ДатаДокумента: '10 декабря 2026 г.',
  ДатаДокументаЦифрами: '10.12.2026', СуммаДокумента: '81 400,00 ₽ (у договора — сумма приложений)', 'Дата окончания договора': 'из поля договора «Срок оказания услуг до»', СуммаДокументаПрописью: 'Восемьдесят одна тысяча четыреста рублей 00 копеек',
  ФактурнаяЧасть: 'таблица позиций с итогом — тег один в отдельном абзаце', ИГК: 'идентификатор госконтракта, вводится в документе', НомерЗаказа: 'номер папки, например П-12',
  НомерДокумента: 'у приложения — номер приложения', НДС: '«Без НДС»',
};
export function tagHelp() {
  const m = modal(TAG_CSS + `<h3>Справка по тегам</h3><p class="small muted">Названия — как в Эльбе: ваши шаблоны из Эльбы подойдут без переделки. Свой тег — любое слово в фигурных скобках, например <code>{Срок изготовления}</code>:
    в документе под него появится поле ввода. Строку таблицы Word, в которой стоят теги <code>{Позиция.…}</code>, программа повторит для каждой позиции.</p>
    ${TAG_GROUPS.map(([g, ts]) => `<p style="margin:10px 0 2px"><b>${g}</b></p><div class="tglist">${ts.map((x) => `<code class="tg" title="${esc(HINT[x] || '')}">{${esc(x)}}</code>${HINT[x] ? `<span class="small muted" style="align-self:center">${esc(HINT[x])}</span>` : ''}`).join('')}</div>`).join('')}
    <div class="acts"><button class="btn" data-x>Понятно</button></div>`, { wide: true });
  m.el.querySelector('[data-x]').onclick = m.close;
}

function saveFile(bytes, name) {
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// файл Word для вложения в письмо (миграция 038)
export async function wordBytes(d, ctx, tplId) { const t = await app.api.docTplGet(tplId); return fillDocx(fromB64(t.data), d, ctx); }

// «Скачать Word»: заполняет шаблон данными документа; возвращает список незаполненных тегов
export async function downloadWord(d, ctx, tplId, fileName) {
  const t = await app.api.docTplGet(tplId);
  const r = await fillDocx(fromB64(t.data), d, ctx);
  saveFile(r.bytes, fileName.replace(/[\\/:*?"<>|]/g, '') + '.docx');
  return { ...r, tpl: t };
}
