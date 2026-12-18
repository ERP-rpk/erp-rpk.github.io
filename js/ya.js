// Возврат из Яндекса после «Разрешить» (миграция 039, владелец 2026-12-15: подключение почты одной кнопкой).
// Яндекс присылает одноразовый код (?code=…&state=…). Сверяем state с тем, что запомнила вкладка перед переходом,
// и отдаём код с проверочным словом базе (mail_oauth_finish) — она сама получает разрешение у Яндекса и хранит его.
// Код из адреса сразу убирается, в историю браузера он не попадает.
import { esc } from './ui.js?v=be5c2be';

const root = document.getElementById('root');
const say = (html, ok) => { root.innerHTML = `<div class="share"><div class="card">${html}<p style="margin-top:14px"><a class="btn${ok ? ' primary' : ''}" href="./#/settings/keys">Вернуться в «Подключения»</a></p></div></div>`; };

async function main() {
  const q = new URLSearchParams(location.search);
  history.replaceState(null, '', location.pathname);
  let saved = null;
  try { saved = JSON.parse(sessionStorage.getItem('erp_ya_oauth') || 'null'); } catch { /* нет */ }
  sessionStorage.removeItem('erp_ya_oauth');
  if (q.get('error')) return say(`<b>Почта не подключена.</b><p class="muted">${q.get('error') === 'access_denied' ? 'В Яндексе нажали «Отмена» или закрыли окно.' : 'Яндекс ответил: ' + esc(q.get('error_description') || q.get('error'))} Можно попробовать ещё раз.</p>`);
  if (!q.get('code')) return say('<b>Здесь нечего подключать.</b><p class="muted">Эта страница открывается сама после «Разрешить» в Яндексе.</p>');
  if (!saved || saved.state !== q.get('state') || Date.now() - saved.at > 30 * 60 * 1000) {
    return say('<b>Не получилось подключить почту.</b><p class="muted">Начните заново кнопкой «Подключить Яндекс Почту» — в той же вкладке, где открыта ERP.</p>');
  }
  const [{ createClient }, cfg] = await Promise.all([import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm'), import('./config.js?v=be5c2be')]);
  const sb = createClient(cfg.SUPABASE_URL, cfg.SUPABASE_KEY);
  const { data: s } = await sb.auth.getSession();
  if (!s?.session) return say('<b>Сначала войдите в ERP</b> под директором, затем снова нажмите «Подключить Яндекс Почту».');
  const { data, error } = await sb.rpc('mail_oauth_finish', { p_code: q.get('code'), p_verifier: saved.verifier });
  if (error) return say(`<b>Почта не подключена.</b><p class="muted">${esc(String(error.message || error).replace(/^E\d+:\s*/, ''))}</p>`);
  say(`<b>✅ Яндекс Почта подключена.</b><p>Письма с документами будут уходить с <b>${esc(data.email)}</b>.</p>`, true);
  setTimeout(() => location.replace('./#/settings/keys'), 2500);
}
main().catch(() => say('<b>Не получилось подключить почту.</b><p class="muted">Проверьте интернет и начните заново кнопкой «Подключить Яндекс Почту».</p>'));
