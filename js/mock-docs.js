// Тестовый режим (?mock=…): программа документов в памяти. Повторяет правила миграций 027–028 упрощённо — для проверки экранов.
const uid = () => crypto.randomUUID();
const err = (m) => { throw new Error(m); };
const norm = (n) => String(n || '').trim().toLowerCase().replace(/a/g, 'а').replace(/\s/g, '');
const digits = (n) => parseInt(String(n || '').replace(/[^0-9]/g, ''), 10) || 0;
const SIGNED = ['подписан (бумажный вариант)', 'подписан ЭЦП'];

export function createMockDocs(ME, perm, role) {
  const can = () => perm('docs');
  const KEYS = { dadata_api_key: true, tochka_jwt: false, yandex_mail: true }; // в тестовом режиме DaData «подключена»
  const ASSETS = {}; // логотип и печать компании (миграция 033)
  const TPLS = []; // шаблоны Word (миграция 035)
  const SIGNS = {}; // личные подписи: id сотрудника → { data, post, basis }
  const LINKS = []; // ссылки для клиента (миграция 037)
  const MAIL = {}; // почта одной кнопкой (миграция 039)
  const COMPANY = { name: 'ООО «РПК» (тестовые реквизиты)', inn: '2225000000', kpp: '222501001', addr: '656000, г. Барнаул, ул. Примерная, д. 1', phone: '+7 3852 00-00-00', email: 'info@rpk.example' };
  const C1 = uid(), C2 = uid(), C3 = uid();
  const clients = [
    { id: C1, name: 'ООО «Альфа-Строй»', inn: '2224187650', kpp: '222401001', ogrn: '1172225012345', legal_addr: '656015, г. Барнаул, пр-т Ленина, д. 100, оф. 5',
      phone: '+7 3852 00-00-01', email: 'zakaz@alfa-stroy.example', rep_name: 'Кузнецов Андрей Павлович', rep_post: 'Генеральный директор', rep_basis: 'Устава',
      accounts: [{ bank: 'АО «Альфа-Банк»', bik: '045004774', rs: '40702810000000001111', ks: '30101810600000000774', main: true }] },
    { id: C2, name: 'ИП Смирнова Ольга Викторовна', inn: '227700998877', ogrn: '321220000067890', legal_addr: '658030, Алтайский край, рп. Тальменка, ул. Лесная, д. 7',
      rep_name: 'Смирнова Ольга Викторовна', rep_post: 'Индивидуальный предприниматель', accounts: [] },
    { id: C3, name: 'ООО «Сибирский хлеб»', inn: '2208001122', kpp: '220801001', accounts: [] },
  ];
  const accounts = [{ id: uid(), name: 'Точка — основной', bank: 'ООО «Банк Точка»', bik: '044525104', rs: '40802810000000000001', ks: '30101810745374525104', is_default: true, active: true }];
  const units = [['шт', '796'], ['м²', '055'], ['пог. м', '006'], ['м', '006'], ['компл', '839'], ['усл. ед.', '876'], ['ч', '356'], ['лист', '625'], ['упак', '778']].map(([name, okei]) => ({ name, okei, tochka: name }));
  const F1 = uid(), F2 = uid(), F3 = uid();
  const folders = [
    { id: F1, num: 12, client_id: C1, title: 'Вывески для ТЦ «Солнечный»', status: 'в работе', note: 'Контакт на объекте: Сергей, +7 900 555-44-33', sig: null },
    { id: F2, num: 13, client_id: C2, title: 'Визитки и листовки', status: 'ждёт оплаты', note: null, sig: null },
    { id: F3, num: 14, client_id: C3, title: 'Наклейки на упаковку', status: 'подготовка и подписание договора', note: null, sig: null },
  ];
  const it = (name, qty, unit, price, kind = 'товар', disc = 0, disc_type = '₽') => ({ name, qty, unit, price, kind, disc, disc_type });
  const docs = [];
  const hist = [];
  const mk = (o) => { const d = { id: uid(), parent_id: null, annex_no: null, due: null, status: 'не подписан', title: null, basis: null, subject: null, till: null,
    consignee: false, cons_name: null, cons_addr: null, discount: false, comment: null, note: null, pinned: false, deleted_at: null, account_id: accounts[0].id, items: [], ...o };
    d.year = +d.date.slice(0, 4); d.num_norm = norm(d.num); docs.push(d); hist.push({ doc: d.id, at: d.date + 'T10:00:00Z', who: 'Ирина (менеджер)', what: 'создан' }); return d; };
  const con = mk({ type: 'contract', folder_id: F1, num: 'а90', date: '2026-11-20', status: 'подписан (бумажный вариант)', pinned: true, subject: 'изготовление и монтаж рекламных конструкций', till: '2026-12-25' });
  mk({ type: 'annex', folder_id: F1, parent_id: con.id, annex_no: 1, num: 'а90/1', date: '2026-11-20', status: 'подписан (бумажный вариант)', title: 'Спецификация',
    items: [it('Световой короб 3000×600 мм, композит, LED', 1, 'шт', 48500), it('Объёмные буквы «АПТЕКА», высота 400 мм', 6, 'шт', 3900), it('Монтаж на фасаде, высота до 6 м', 1, 'усл. ед.', 9500, 'услуга')] });
  mk({ type: 'invoice', folder_id: F1, num: 'а90', date: '2026-11-20', due: '2026-11-27', basis: 'Договор № а90 от 20.11.2026', comment: 'Монтаж выполняется после 100% оплаты.', note: 'Бухгалтер клиента просит оригиналы почтой',
    items: [it('Световой короб 3000×600 мм, композит, LED', 1, 'шт', 48500), it('Объёмные буквы «АПТЕКА», высота 400 мм', 6, 'шт', 3900), it('Монтаж на фасаде, высота до 6 м', 1, 'усл. ед.', 9500, 'услуга')] });
  mk({ type: 'upd', folder_id: F1, num: 'а90', date: '2026-12-03', status: 'на подписании в ЭДО', basis: 'Счёт № а90 от 20.11.2026',
    items: [it('Световой короб 3000×600 мм, композит, LED', 1, 'шт', 48500), it('Объёмные буквы «АПТЕКА», высота 400 мм', 6, 'шт', 3900), it('Монтаж на фасаде, высота до 6 м', 1, 'усл. ед.', 9500, 'услуга')] });
  mk({ type: 'invoice', folder_id: F2, num: 'а92', date: '2026-11-25', due: '2026-11-30', discount: true,
    items: [it('Визитки 90×50 мм, 4+4, мелованная 300 г/м²', 500, 'шт', 4.2), it('Листовки А5, 4+0, 130 г/м²', 1000, 'шт', 6.1, 'товар', 10, '%'), it('Дизайн макета', 1, 'усл. ед.', 1500, 'услуга', 500)] });
  const counters = { contract: 97, invoice: 97, upd: 93, act: 91, offer: 12 };

  const folderOk = (fid) => { const f = folders.find((x) => x.id === fid); return f && clientOk(f.client_id) ? f : null; };
  const clientOk = (cid) => !!clients.find((c) => c.id === cid);   // агент в тестовом режиме документов не видит вовсе (нет права docs)
  const live = () => docs.filter((d) => !d.deleted_at);
  const lineSum = (d, i) => { const s = i.qty * i.price; return Math.round((s - (!d.discount ? 0 : i.disc_type === '%' ? Math.round(s * Math.min(i.disc, 100)) / 100 : Math.min(i.disc, s))) * 100) / 100; };
  const itemsSum = (d) => d.items.reduce((s, i) => s + lineSum(d, i), 0);
  const total = (d) => (d.type === 'contract' ? live().filter((a) => a.parent_id === d.id).reduce((s, a) => s + itemsSum(a), 0) : itemsSum(d));
  const payState = () => 'ждёт оплаты';   // оплаты — этап «Точка»
  const addHist = (id, what) => hist.push({ doc: id, at: new Date().toISOString(), who: ME.full_name, what });
  const pending = (fid) => {
    const ds = live().filter((d) => d.folder_id === fid);
    if (!ds.length || ds.some((d) => ['contract', 'annex'].includes(d.type) && !SIGNED.includes(d.status))) return 'подготовка и подписание договора';
    if (ds.some((d) => d.type === 'invoice' && payState(d) !== 'оплачен')) return 'ждёт оплаты';
    if (ds.some((d) => ['upd', 'act'].includes(d.type) && !SIGNED.includes(d.status))) return 'подписание закрывающих документов';
    return '';
  };
  const folderAuto = (fid) => {
    const f = folders.find((x) => x.id === fid);
    const sig = live().filter((d) => d.folder_id === fid).map((d) => d.id + ':' + d.status).sort().join('|');
    if (f.sig === sig) return; f.sig = sig;
    const p = pending(fid);
    if (!p && f.status !== 'завершён') f.status = 'завершён'; else if (p && f.status === 'завершён') f.status = p;
  };
  folders.forEach((f) => { f.sig = live().filter((d) => d.folder_id === f.id).map((d) => d.id + ':' + d.status).sort().join('|'); });
  const nextNum = (type, year) => 'а' + (Math.max(year === 2026 ? counters[type] || 0 : 0, ...docs.filter((d) => d.type === type && d.year === year).map((d) => digits(d.num))) + 1);
  const taken = (type, year, num, except) => docs.some((d) => d.type === type && d.year === year && d.num_norm === norm(num) && d.id !== except);
  const need = () => { if (!can()) err('E70: нет права вести документы'); };
  const TN = { contract: 'Договор', invoice: 'Счёт', upd: 'УПД', act: 'Акт', offer: 'КП' };

  return {
    async docList() {
      if (!can()) return [];
      return live().map((d) => ({ id: d.id, type: d.type, folder_id: d.folder_id, parent_id: d.parent_id, annex_no: d.annex_no, num: d.num, date: d.date, due: d.due, status: d.status,
        title: d.title, pinned: d.pinned, note: d.note, total: total(d), paid: d.type === 'invoice' ? 0 : null, pay_state: d.type === 'invoice' ? payState(d) : null,
        client_id: folders.find((f) => f.id === d.folder_id).client_id }));
    },
    async docFolders() {
      if (!can()) return [];
      return folders.map((f) => { const c = clients.find((x) => x.id === f.client_id); return { ...f, code: 'П-' + f.num, client_name: c.name, inn: c.inn, order_id: null }; })
        .sort((a, b) => a.client_name.localeCompare(b.client_name) || b.num - a.num);
    },
    async docGet(id) {
      const d = docs.find((x) => x.id === id && !x.deleted_at);
      if (!can() || !d) return null;
      return { ...d, items: d.items.map((i, k) => ({ ...i, position: k + 1 })), total: total(d), paid: 0, pay_state: d.type === 'invoice' ? payState(d) : null,
        history: hist.filter((h) => h.doc === id).map(({ at, who, what }) => ({ at, who, what })) };
    },
    async docSave(p) {
      need();
      let d = p.id ? docs.find((x) => x.id === p.id && !x.deleted_at) : null;
      if (p.id && !d) err('E76: документ не найден');
      if (d && d.type === 'upd' && d.status === 'подписан ЭЦП') err('E77: УПД подписан по ЭДО — изменить его нельзя, исправления — корректировочным документом');
      if (d && d.type === 'upd' && d.status === 'на подписании в ЭДО') err('E78: УПД на подписании в Точке — сначала отзовите его с подписания');
      const type = d ? d.type : p.type, parent = d ? d.parent_id : p.parent_id || null;
      let folder = p.folder_id;
      if (type === 'annex') { const c = docs.find((x) => x.id === parent && x.type === 'contract' && !x.deleted_at); if (!c) err('E80: приложение без договора'); folder = c.folder_id; }
      if (!folder || !folderOk(folder)) err('E81: выберите папку (заказ)');
      if (!p.date) err('E82: укажите дату документа');
      const due = type === 'invoice' ? p.due || null : null;
      if (due && due < p.date) err('E83: срок оплаты раньше даты счёта');
      const items = (p.items || []).filter((i) => String(i.name || '').trim());
      if (type !== 'contract' && !items.length) err('E84: добавьте хотя бы одну позицию');
      if (items.some((i) => !(Number(i.qty) > 0))) err('E85: количество в каждой строке должно быть больше нуля');
      const year = +p.date.slice(0, 4);
      let num = String(p.num || '').trim(), msg = '', annexNo = d?.annex_no ?? null;
      if (type === 'annex') {
        const c = docs.find((x) => x.id === parent);
        if (!d) annexNo = Math.max(0, ...docs.filter((x) => x.parent_id === parent).map((x) => x.annex_no)) + 1;
        num = c.num + '/' + annexNo;
      } else if (!num || p.auto) {
        const n = nextNum(type, year); if (num && norm(num) !== norm(n)) msg = `Номер ${num} за это время заняли — присвоен следующий свободный ${n}`; num = n;
      } else if (taken(type, year, num, d?.id)) err(`E86: ${TN[type]} № ${num} уже есть — выберите другой номер или возьмите следующий`);
      const fields = { folder_id: folder, num, num_norm: norm(num), year, date: p.date, due, basis: p.basis || null, title: p.title || null, subject: p.subject || null, till: p.till || null,
        consignee: !!p.consignee, cons_name: p.cons_name || null, cons_addr: p.cons_addr || null, discount: !!p.discount, comment: ['invoice', 'act', 'offer'].includes(type) ? p.comment || null : null,
        note: p.note || null, template: p.template || null, custom: p.custom || {}, account_id: p.account_id || accounts.find((a) => a.is_default)?.id || null,
        items: items.map((i) => ({ name: String(i.name).trim(), kind: i.kind || 'товар', qty: Number(i.qty), unit: i.unit || 'шт', price: Math.max(Number(i.price) || 0, 0), disc: Math.max(Number(i.disc) || 0, 0), disc_type: i.disc_type || '₽' })) };
      const probe = { ...(d || { type }), ...fields };
      if (type !== 'contract' && !(itemsSum(probe) > 0)) err('E87: сумма документа должна быть больше нуля');
      if (!d) {
        d = { id: uid(), type, parent_id: parent, annex_no: annexNo, status: 'не подписан', pinned: false, deleted_at: null, ...fields }; docs.push(d);
        addHist(d.id, p.basis ? 'создан на основе: ' + p.basis : 'создан');
      } else {
        const old = d.num; Object.assign(d, fields); if (d.status === 'черновик') d.status = 'не подписан'; addHist(d.id, 'изменён: поля и позиции');
        if (type === 'contract' && old !== num) docs.filter((a) => a.parent_id === d.id).forEach((a) => { a.num = num + '/' + a.annex_no; a.num_norm = norm(a.num); });
      }
      if (type !== 'annex' && year === 2026) counters[type] = Math.max(counters[type] || 0, digits(num));
      folderAuto(folder);
      return { id: d.id, num, msg };
    },
    async docSetStatus(id, st, checked = false) {
      need();
      const d = docs.find((x) => x.id === id && !x.deleted_at); if (!d) err('E76: документ не найден');
      if (d.type === 'upd' && ['подписан ЭЦП', 'на подписании в ЭДО'].includes(d.status)) err('E88: статус этого УПД меняется только через Точку: «Отозвать с подписания» или снятие отметки директором');
      if (st === 'на подписании в ЭДО' && d.type !== 'upd') err('E89: «на подписании в ЭДО» — только у УПД');
      if (st === 'подписан ЭЦП' && d.type === 'upd' && !checked) err('E90: отметьте «Проверил в Точке: подписан обеими сторонами»');
      d.status = st; addHist(id, `статус «${st}»` + (st === 'подписан ЭЦП' && d.type === 'upd' ? ' — проверено в Точке' : '')); folderAuto(d.folder_id);
    },
    async docEdoUnmark(id, reason) {
      if (role !== 'director') err('E92: снять отметку «подписан ЭЦП» может только директор');
      if (!String(reason || '').trim()) err('E93: напишите причину');
      const d = docs.find((x) => x.id === id && x.status === 'подписан ЭЦП'); if (!d) err('E76: документ не найден');
      d.status = 'не подписан'; addHist(id, 'директор снял отметку «подписан ЭЦП»: ' + reason.trim()); folderAuto(d.folder_id);
    },
    async docEdoRecall(id) {
      need(); const d = docs.find((x) => x.id === id && x.status === 'на подписании в ЭДО'); if (!d) err('E76: документ не найден');
      d.status = 'не подписан'; addHist(id, 'отозван с подписания по ЭДО; старая версия удалена в Точке'); folderAuto(d.folder_id);
    },
    async docSetNote(id, note) { need(); docs.find((x) => x.id === id).note = String(note || '').trim() || null; },
    async docPin(id, on) { need(); const d = docs.find((x) => x.id === id); d.pinned = on; addHist(id, on ? 'закреплён вверху папки' : 'откреплён'); },
    async docTrash(id) {
      if (!perm('docs_del')) err('E94: удалять документы может только директор (настраивается в правах)');
      const d = docs.find((x) => x.id === id && !x.deleted_at); if (!d) err('E76: документ не найден');
      if (d.type === 'upd' && ['подписан ЭЦП', 'на подписании в ЭДО'].includes(d.status)) err('E95: УПД подписан по ЭДО или на подписании — удалить его нельзя');
      const t = new Date().toISOString(); let n = 0;
      docs.filter((x) => (x.id === id || x.parent_id === id) && !x.deleted_at).forEach((x) => { x.deleted_at = t; x.pinned = false; n++; });
      addHist(id, 'перемещён в корзину'); folderAuto(d.folder_id); return n;
    },
    async docRestore(id) {
      if (!perm('docs_del')) err('E94: удалять документы может только директор (настраивается в правах)');
      const d = docs.find((x) => x.id === id && x.deleted_at); if (!d) err('E76: документ не найден');
      docs.filter((x) => x.id === id || (x.parent_id === id && x.deleted_at === d.deleted_at)).forEach((x) => { x.deleted_at = null; });
      addHist(id, 'восстановлен из корзины'); folderAuto(d.folder_id);
    },
    async docTrashList() {
      if (!perm('docs_del')) return [];
      return docs.filter((d) => d.deleted_at && !(d.parent_id && docs.find((p) => p.id === d.parent_id)?.deleted_at)).map((d) => {
        const f = folders.find((x) => x.id === d.folder_id);
        return { id: d.id, type: d.type, num: d.num, annex_no: d.annex_no, title: d.title, date: d.date, deleted_at: d.deleted_at, total: total(d), client_name: clients.find((c) => c.id === f.client_id).name, folder_code: 'П-' + f.num };
      });
    },
    async docNextNum(type, year) { return nextNum(type, year); },
    async docNumTaken(type, year, num, except) { return can() && taken(type, year, num, except); },
    async docItemHints(q) {
      if (!can()) return [];
      const s = String(q || '').toLowerCase(), seen = new Map();
      live().slice().sort((a, b) => b.date.localeCompare(a.date)).forEach((d) => d.items.forEach((i) => {
        const k = i.name.toLowerCase(); if (!k.includes(s)) return;
        if (seen.has(k)) seen.get(k).used++; else seen.set(k, { name: i.name, unit: i.unit, price: i.price, kind: i.kind, used: 1 });
      }));
      return [...seen.values()].slice(0, 50);
    },
    async docUnits() { return can() ? units.map((u) => ({ ...u })) : []; },
    async docUnitAdd(name, okei) { need(); name = String(name || '').trim(); if (!name) err('E98: введите обозначение единицы'); if (!units.some((u) => u.name === name)) units.push({ name, okei: String(okei || '').replace(/\D/g, '') || null, tochka: 'шт.' }); },
    async docAccounts() { return can() ? accounts.filter((a) => a.active).map((a) => ({ ...a })) : []; },
    async docAccountSave(p) {
      if (role !== 'director') err('E96: наши расчётные счета меняет директор');
      if (!String(p.bank || '').trim() || !/^\d{9}$/.test(p.bik || '') || !/^\d{20}$/.test(p.rs || '')) err('E97: нужны банк, БИК (9 цифр) и расчётный счёт (20 цифр)');
      let a = p.id ? accounts.find((x) => x.id === p.id) : null;
      if (!a) { a = { id: uid(), active: true, is_default: false }; accounts.push(a); }
      Object.assign(a, { name: String(p.name || '').trim() || p.bank.trim(), bank: p.bank.trim(), bik: p.bik, rs: p.rs, ks: p.ks || null });
      if (p.is_default || !accounts.some((x) => x.is_default && x.active)) accounts.forEach((x) => { x.is_default = x.id === a.id; });
      return a.id;
    },
    async docAccountOff(id) {
      if (role !== 'director') err('E96: наши расчётные счета меняет директор');
      const a = accounts.find((x) => x.id === id); a.active = false; a.is_default = false;
      if (!accounts.some((x) => x.is_default && x.active)) { const n = accounts.find((x) => x.active); if (n) n.is_default = true; }
    },
    async docClients() {
      if (!can()) return [];
      return clients.map((c) => {
        const ds = live().filter((d) => folders.find((f) => f.id === d.folder_id).client_id === c.id);
        return { id: c.id, name: c.name, inn: c.inn, kpp: c.kpp || null, docs: ds.length, debt: ds.filter((d) => d.type === 'invoice').reduce((s, d) => s + total(d), 0) };
      }).sort((a, b) => a.name.localeCompare(b.name));
    },
    async docClientGet(id) { const c = clients.find((x) => x.id === id); return can() && c ? JSON.parse(JSON.stringify(c)) : null; },
    // DaData в тестовом режиме: образцы ответов реестра ФНС
    async docFnsFind(q) {
      need();
      const d = String(q || '').replace(/\s/g, '');
      if (String(q || '').trim().length < 3 || (/^\d+$/.test(d) && !/^(\d{10}|\d{12})$/.test(d))) return [];
      const reg = [
        { name: 'ООО "АЛЬФА-СТРОЙ"', full_name: 'ОБЩЕСТВО С ОГРАНИЧЕННОЙ ОТВЕТСТВЕННОСТЬЮ "АЛЬФА-СТРОЙ"', inn: '2224187650', kpp: '222401001', ogrn: '1022201000001', legal_addr: '656000, Алтайский край, г Барнаул, ул Ленина, д 1', city: 'Барнаул', ip: false, rep_name: 'Андреев Андрей Андреевич', rep_post: 'ДИРЕКТОР', status: 'ACTIVE' },
        { name: 'ООО "ВЕКТОР"', full_name: 'ОБЩЕСТВО С ОГРАНИЧЕННОЙ ОТВЕТСТВЕННОСТЬЮ "ВЕКТОР"', inn: '2209011223', kpp: '220901001', ogrn: '1052200000002', legal_addr: '658080, Алтайский край, г Новоалтайск, ул Деповская, д 7', city: 'Новоалтайск', ip: false, rep_name: 'Сидоров Пётр Ильич', rep_post: 'ГЕНЕРАЛЬНЫЙ ДИРЕКТОР', status: 'ACTIVE' },
        { name: 'ИП Кузнецова Анна Павловна', full_name: 'Индивидуальный предприниматель Кузнецова Анна Павловна', inn: '227700112299', kpp: null, ogrn: '321222500000003', legal_addr: '658030, Алтайский край, рп Тальменка', city: 'Тальменка', ip: true, rep_name: 'Кузнецова Анна Павловна', rep_post: null, status: 'ACTIVE' },
        { name: 'ООО "СТАРТ"', full_name: 'ОБЩЕСТВО С ОГРАНИЧЕННОЙ ОТВЕТСТВЕННОСТЬЮ "СТАРТ"', inn: '2224000999', kpp: '222401001', ogrn: '1022201000099', legal_addr: '656000, г Барнаул', city: 'Барнаул', ip: false, rep_name: 'Петров П П', rep_post: 'ДИРЕКТОР', status: 'LIQUIDATED' },
      ];
      const s = String(q).trim().toLowerCase();
      return reg.filter((x) => (/^\d+$/.test(d) ? x.inn === d : x.name.toLowerCase().includes(s) || x.full_name.toLowerCase().includes(s)))
        .map((x) => { const c = clients.find((k) => k.inn === x.inn); return { ...x, client_id: c && clientOk(c.id) ? c.id : null, taken: !!c }; });
    },
    async docBankFind(bik) {
      const d = String(bik || '').replace(/\D/g, '');
      if (!/^\d{9}$/.test(d)) return null;
      const banks = { '044525104': { bank: 'ООО "Банк Точка"', ks: '30101810745374525104', city: 'Москва' }, '040173604': { bank: 'АЛТАЙСКОЕ ОТДЕЛЕНИЕ N8644 ПАО СБЕРБАНК', ks: '30101810200000000604', city: 'Барнаул' } };
      return banks[d] ? { ...banks[d], bik: d } : null;
    },
    async keysStatus() { return { ...(KEYS) }; },
    async docAssets() { need(); return { ...ASSETS }; },
    async docTplList() {
      need();
      return TPLS.filter((t) => !t.deleted).map(({ data, ...t }) => ({ ...t, size: Math.round(data.length * 3 / 4), used: docs.filter((d) => d.template === t.id && !d.deleted_at).length }));
    },
    async docTplGet(id) { need(); const t = TPLS.find((x) => x.id === id && !x.deleted); if (!t) err('E103: шаблон не найден — возможно, его удалили'); return { ...t }; },
    async docTplSave(p) {
      if (!perm('doc_tpl')) err('E104: загружать и менять шаблоны может только сотрудник с этим правом (настраивается в правах роли)');
      if (!String(p.name || '').trim()) err('E105: у шаблона нет названия');
      let t = p.id ? TPLS.find((x) => x.id === p.id && !x.deleted) : null;
      if (p.id && !t) err('E103: шаблон не найден — возможно, его удалили');
      if (!t) { if (!p.data) err('E105: нет файла шаблона'); t = { id: uid(), is_default: false }; TPLS.push(t); }
      Object.assign(t, { name: p.name.trim(), type: p.type, updated_at: new Date().toISOString(), updated_name: ME.full_name },
        p.data ? { data: p.data, file_name: p.file_name || 'шаблон.docx', tags: p.tags || [] } : {});
      if (p.is_default) TPLS.forEach((x) => { x.is_default = x === t || (x.type === t.type ? false : x.is_default); });
      else if ('is_default' in p) t.is_default = false;
      return t.id;
    },
    async docTplDelete(id) {
      if (!perm('doc_tpl_del')) err('E104: удалять шаблоны может только сотрудник с этим правом (настраивается в правах роли)');
      const t = TPLS.find((x) => x.id === id && !x.deleted); if (!t) err('E103: шаблон не найден — возможно, его уже удалили');
      t.deleted = true; t.is_default = false;
    },
    async docAssetSet(key, data) { if (role !== 'director') err('E102: логотип и печать меняет директор'); if (data) ASSETS[key] = data; else delete ASSETS[key]; },
    async mySign() { need(); const s = SIGNS[ME.id] || {}; return { name: ME.full_name, data: s.data || null, post: s.post || null, basis: s.basis || null }; },
    async mySignSet(data, post, basis) { need(); const s = SIGNS[ME.id] || (SIGNS[ME.id] = {}); if (data !== null) s.data = data || null; s.post = post || null; s.basis = basis || null; s.name = ME.full_name; },
    async docSigns() { if (role !== 'director') err('E102: список подписей видит директор'); return Object.entries(SIGNS).map(([user_id, s]) => ({ user_id, name: s.name, has_sign: !!s.data, post: s.post, basis: s.basis })); },
    async docSignClear(u) { if (role !== 'director') err('E102: чужую подпись удаляет только директор'); if (SIGNS[u]) SIGNS[u].data = null; },
    async mailStatus() { return { client_id: MAIL.client_id || null, redirect_uri: 'https://erp-rpk.github.io/ya.html', via: MAIL.via || (KEYS.yandex_mail ? 'password' : null), email: MAIL.email || 'docs@rpk.example', expires_at: MAIL.exp || null }; },
    async mailOauthFinish() { if (role !== 'director') err('E101: почту подключает директор'); Object.assign(MAIL, { via: 'oauth', email: 'docs@rpk.example', exp: new Date(Date.now() + 365 * 864e5).toISOString() }); return { email: MAIL.email }; },
    async mailDisconnect() { if (role !== 'director') err('E101: почту отключает директор'); MAIL.via = null; KEYS.yandex_mail = false; },
    async docMail(p) {
      need();
      if (!p.doc_ids?.length) err('E122: отметьте хотя бы один документ');
      const to = String(p.to || '').toLowerCase().split(/\s*[,;]\s*/).filter(Boolean);
      if (!to.length) err('E123: укажите почту клиента в поле «Кому»');
      to.forEach((a) => { if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(a)) err(`E123: проверьте адрес «${a}»`); });
      if (!String(p.subject || '').trim()) err('E124: напишите тему письма');
      if (!KEYS.yandex_mail && MAIL.via !== 'oauth') err('E126: почта ещё не подключена — директору нужно ввести пароль приложения Яндекса в «Настройки → Общие → Подключения»');
      await new Promise((r) => setTimeout(r, 300));
      p.doc_ids.forEach((i) => addHist(i, `отправлен письмом на ${to.join(', ')}${p.doc_ids.length > 1 ? ` (в одном письме ${p.doc_ids.length} док.)` : ''}${p.files?.length ? ': ' + p.files.map((f) => f.name).join(', ') : ''}${p.signed ? ', с подписью и печатью' : ''}`));
      return { ok: true, to: to.join(', '), from: 'docs@rpk.example', sizes: p.files?.map((f) => f.b64.length) };
    },
    async docLinkMake(ids) {
      need();
      const s = [...new Set(ids)].sort();
      if (s.some((i) => docs.find((d) => d.id === i)?.type === 'contract')) err('E120: договор по ссылке не отправляется — скачайте его из шаблона Word');
      let l = LINKS.find((x) => x.active && x.doc_ids.join() === s.join());
      if (!l) {
        l = { id: [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join(''), doc_ids: s, active: true, created_at: new Date().toISOString(), author: ME.full_name, views: [] };
        LINKS.push(l); s.forEach((i) => addHist(i, 'включён доступ по ссылке для клиента'));
      }
      return l.id;
    },
    async docLinksOf(id) { need(); return LINKS.filter((l) => l.active && l.doc_ids.includes(id)).map((l) => ({ ...l, view_count: l.views.length, views: l.views.slice(0, 10) })); },
    async docLinkOff(lid) { need(); const l = LINKS.find((x) => x.id === lid && x.active); if (!l) err('E121: ссылка уже выключена'); l.active = false; l.doc_ids.forEach((i) => addHist(i, 'доступ по ссылке выключен')); },
    // страница клиента; 'demo' — для проверки на компьютере разработки: ссылка на первый счёт, открытие как клиентом
    async docShare(lid, asClient = false) {
      if (lid === 'demo') { lid = await this.docLinkMake([docs.find((d) => d.type === 'invoice').id]); asClient = true; }
      const l = LINKS.find((x) => x.id === lid && x.active); if (!l) return null;
      const ds = l.doc_ids.map((i) => docs.find((d) => d.id === i && !d.deleted_at)).filter(Boolean); if (!ds.length) return null;
      if (asClient) { if (!l.views.length) l.doc_ids.forEach((i) => hist.push({ doc: i, at: new Date().toISOString(), who: null, what: 'клиент открыл документ по ссылке' })); l.views.unshift(new Date().toISOString()); }
      const c = clients.find((x) => x.id === folders.find((f) => f.id === ds[0].folder_id).client_id);
      const par = (d) => { const p = docs.find((x) => x.id === d.parent_id); return p ? { num: p.num, date: p.date, till: p.till } : null; };
      return { company: COMPANY, logo: ASSETS.logo || null, accounts, okei: Object.fromEntries(units.map((u) => [u.name, u.okei])), client: { ...c, phone: undefined },
        docs: ds.map((d) => ({ ...d, note: undefined, items: d.items.map((i, k) => ({ ...i, position: k + 1 })), parent: par(d) })) };
    },
    async docPrintLog(id, signed, kind = 'print') { need(); addHist(id, (kind === 'pdf' ? 'скачан PDF' : String(kind).startsWith('word') ? 'скачан Word' + String(kind).slice(5) : 'распечатан') + (signed ? ' с подписью и печатью' : ' без подписи')); },
    async keySet(name, value) { if (role !== 'director') err('E101: ключи подключений вводит директор'); KEYS[name] = !!String(value || '').trim(); },
    async docClientSave(p) {
      need();
      if (!String(p.name || '').trim()) err('E71: у контрагента нет названия');
      if (!/^(\d{10}|\d{12})$/.test(p.inn || '')) err('E72: ИНН — 10 или 12 цифр');
      if (clients.some((c) => c.inn === p.inn && c.id !== p.id)) err(`E73: контрагент с ИНН ${p.inn} уже есть`);
      let c = p.id ? clients.find((x) => x.id === p.id) : null;
      if (p.id && !c) err('E74: контрагент не найден');
      if (!c) { c = { id: uid(), accounts: [] }; clients.push(c); }
      const keep = c.accounts;
      Object.assign(c, { ...p, id: c.id, name: p.name.trim(), accounts: p.accounts ? p.accounts : keep });
      return c.id;
    },
    async docFolderSave(id, client, title) {
      need(); if (!clientOk(client)) err('E74: контрагент не найден');
      if (!id) { const f = { id: uid(), num: Math.max(0, ...folders.map((x) => x.num)) + 1, client_id: client, title: String(title || '').trim() || 'Новый заказ', status: 'подготовка и подписание договора', note: null, sig: null }; folders.push(f); return f.id; }
      const f = folders.find((x) => x.id === id); if (!f) err('E75: папка не найдена'); f.title = String(title || '').trim() || f.title; return f.id;
    },
    async docFolderStatus(id, st) { need(); const f = folders.find((x) => x.id === id); if (!f) err('E75: папка не найдена'); f.status = st; },
    async docFolderNote(id, note) { need(); folders.find((x) => x.id === id).note = String(note || '').trim() || null; },
  };
}
