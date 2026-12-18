// Страница документа для клиента — без входа (этап 2, часть 3; миграция 037; прототип prototype/docs.html «Доступ по ссылке»).
// Адрес: s.html#<ссылка>. Ссылка — в части адреса после «#»: она не уходит на сервер сайта и не попадает в его журналы.
// Клиент видит документы с позициями и сохраняет PDF через окно печати (как «Скачать PDF» в программе). Подписи и печати здесь нет.
import { previewHTML, fitPages, printDoc, money, dru, lineOf } from './docprint.js?v=be5c2be';
import { esc } from './ui.js?v=be5c2be';

const T = { invoice: 'Счёт', annex: 'Приложение', upd: 'УПД', act: 'Акт', offer: 'Коммерческое предложение' };
const root = document.getElementById('root');
const contractNum = (d) => String(d.num || '').slice(0, String(d.num || '').lastIndexOf('/'));
const titleOf = (d) => (d.type === 'annex' ? `Приложение №${d.annex_no} к договору №${d.parent?.num || contractNum(d)}` : `${T[d.type]} №${d.num}`);
const sum = (d) => (d.items || []).reduce((a, i) => a + lineOf(d, i).sum, 0);
const say = (html) => { document.title = 'Документы'; root.innerHTML = `<div class="share"><div class="card">${html}</div></div>`; };

async function load(id) {
  if (new URLSearchParams(location.search).has('mock')) {
    // только на компьютере разработки: mock-api.js на сайт не публикуется
    const { createMockApi } = await import('./mock-api.js?v=be5c2be');
    return createMockApi('manager').docShare(id || 'demo', true);
  }
  const [{ createClient }, cfg] = await Promise.all([import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm'), import('./config.js?v=be5c2be')]);
  // сессия сотрудника, если он вошёл в программу на этом устройстве, подхватывается: его просмотр не считается открытием клиентом
  const sb = createClient(cfg.SUPABASE_URL, cfg.SUPABASE_KEY);
  const { data, error } = await sb.rpc('doc_share', { p_id: id });
  if (error) throw error;
  return data;
}

async function main() {
  const id = decodeURIComponent(location.hash.slice(1)).trim();
  let s;
  try { s = await load(id); }
  catch (e) { return say('<b>Не получилось загрузить документы.</b><p class="muted">Проверьте интернет и обновите страницу.</p>'); }
  if (!s) return say('<b>Ссылка выключена или документов по ней больше нет.</b><p class="muted">Попросите менеджера прислать новую ссылку.</p>');
  const co = s.company || {}, client = s.client || {};
  const ctxOf = (d) => ({ company: co, client, assets: { logo: s.logo }, sign: null, withSign: false, signer: 'me', okei: s.okei || {},
    account: s.accounts.find((a) => a.id === d.account_id) || s.accounts.find((a) => a.is_default) || s.accounts[0] || {},
    parent: d.parent || { num: contractNum(d) } });
  const fileName = (d) => `${titleOf(d)} от ${dru(d.date)} — ${String(co.name || '').replace(/[«»"]/g, '')}`;
  document.title = s.docs.length === 1 ? `${titleOf(s.docs[0])} от ${dru(s.docs[0].date)}` : 'Документы';
  root.innerHTML = `<div class="share">
    <div class="card">
      <div class="shead"><div class="sco"><b>${esc(co.name || '')}</b><div class="small muted">${[co.phone, co.email].filter(Boolean).map(esc).join(' · ')}</div></div>${s.logo ? `<img src="${s.logo}" alt="">` : ''}</div>
      <p class="muted" style="margin:14px 0 4px">Документы для ${esc(client.name || '')}:</p>
      ${s.docs.map((d, k) => `<div class="sdoc"><b>${esc(titleOf(d))} от ${dru(d.date)}</b><span>${money(sum(d))} ₽<button class="btn primary sm" data-pdf="${k}">Скачать PDF</button></span></div>`).join('')}
      <p class="small muted" style="margin:8px 0 0">«Скачать PDF» откроет окно печати: выберите «Сохранить как PDF» и нажмите «Сохранить». С телефона — «Печать» → «Сохранить как PDF».</p>
    </div>
    <div class="spages">${s.docs.map((d) => previewHTML(d, ctxOf(d))).join('')}</div>
  </div>`;
  root.querySelectorAll('[data-pdf]').forEach((b) => { b.onclick = () => { const d = s.docs[+b.dataset.pdf]; printDoc(d, ctxOf(d), fileName(d)); }; });
  const fit = () => fitPages(root);
  fit(); window.addEventListener('resize', fit);
  document.fonts?.ready.then(fit);
}

main();
window.addEventListener('hashchange', main);
