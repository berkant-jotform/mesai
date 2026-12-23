// Browser stress test against a simulated portal. Each scenario injects the bundle exactly as a bookmark click would.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), assert = require('assert');
const CATALOG = JSON.parse(fs.readFileSync(path.join(__dirname, '../../../version.json'), 'utf8')).themeCatalog;
const BUNDLE = fs.readFileSync(path.join(__dirname, '../dist/mesai.min.js'), 'utf8');
// Serve the simulated portal over http (like the real https portal); file:// storage is not reliable across reloads.
const http = require('http');
const server = http.createServer((q, r) => { const f = path.join(__dirname, path.basename(q.url.split('?')[0]) || 'portal.html'); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': 'text/html; charset=utf-8' }); r.end(e ? '' : d); }); }).listen(0, '127.0.0.1');
const URL = () => 'http://127.0.0.1:' + server.address().port + '/portal.html';
const VERSION = JSON.parse(fs.readFileSync(path.join(__dirname, '../../../version.json'), 'utf8')).version;
const SHOTS = path.join(__dirname, '../shots'); fs.mkdirSync(SHOTS, { recursive: true });

const wk = (date, ev, extra = {}) => ({ date, ev, ...extra });
const oct = [];
for (let d = 1; d <= 31; d++) {
  const w = new Date(Date.UTC(2026, 9, d)).getUTCDay();
  if (w === 0 || w === 6 || d === 29) continue;
  oct.push(wk(`2026-10-${String(d).padStart(2, '0')}`, [['08:30:00', 'G'], ['12:30:00', 'Ç'], ['13:15:00', 'G'], ['18:00:00', 'Ç']]));
}
const DB = {
  '1001': {
    '2026-10': oct,
    '2026-11': [wk('2026-11-02', [['08:05:29', 'G'], ['12:02:00', 'Ç'], ['12:58:39', 'G'], ['17:46:10', 'Ç']]), wk('2026-11-03', [['08:23:07', 'G']], { today: true })],
    '2026-12': [wk('2026-12-01', [['09:00:00', 'G']], { today: true })]
  },
  '1002': { '2026-11': [wk('2026-11-02', [['07:50:00', 'G'], ['16:50:00', 'Ç']]), wk('2026-11-03', [['08:00:00', 'G']], { today: true })] }
};
const NOV3 = Date.UTC(2026, 10, 3, 13, 35, 0), DEC1 = Date.UTC(2026, 11, 1, 10, 0);
const HANDOFF = { types: { '2026-11-05': 'izin' }, ooo: { '2026-11-03': { m: 60, s: 840 } } };

let browser, pass = 0, errors = [];
async function page(now = NOV3, opts = {}) {
  const ctx = opts.ctx || await browser.newContext({ viewport: opts.vp || { width: 1440, height: 900 }, colorScheme: opts.scheme || 'light' });
  // The widget asks the install site for the latest version; answer locally (the sandbox has no route there).
  await ctx.route('https://berkant-jotform.github.io/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ version: opts.latest || VERSION }) }));
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await p.addInitScript(([n, seed]) => {
    window.__MESAI_NOW = () => window.__nowOverride || n;
    if (seed && !localStorage.getItem('mesai.v3')) localStorage.setItem('mesai.v3', JSON.stringify(seed));
  }, [now, opts.seed || (opts.fresh ? null : { ui: { theme: 'cizelge', themeCatalog: CATALOG } })]);   // most checks read Çizelge markup; new users get Saydam
  await p.goto(URL());
  await p.evaluate(([db, d]) => { portal.setDB(db); portal.setDelay(d); }, [DB, opts.delay || 250]);
  p.ctx = ctx; return p;
}
const seedFor = (store, ui) => ({ ui: Object.assign({ theme: 'cizelge', lang: 'tr', themeCatalog: CATALOG }, ui || {}), ppl: { '1001': store || {} } });
const click = p => p.evaluate(BUNDLE);
const H = '#mesai-host >> ';
const sh = (p, sel) => p.evaluate(s => { const e = document.getElementById('mesai-host')?.shadowRoot.querySelector(s); return e ? e.textContent : null; }, sel);
const st = p => p.evaluate(() => { const s = window.__mesai && window.__mesai.state().st; return s && { code: s.code, person: s.person, period: s.period, count: s.count, job: s.job }; });
const view = p => p.evaluate(() => { const v = window.__mesai.state().st.v; return v && { W: v.W, done: v.done, rows: v.rows.map(r => ({ key: r.key, end: r.end, plan: r.plan, type: r.type })), fri: v.rows[4].end }; });
async function until(p, fn, ms = 8000, label = '') {
  const t0 = Date.now();
  for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timeout: ' + label + ' ' + JSON.stringify(await st(p))); await p.waitForTimeout(100); }
}
const ready = (p, label) => until(p, async () => (await st(p))?.code === 'ready' && ((await sh(p, '.strip')) != null || (await sh(p, '.sy')) != null), 10000, label);
const clk = ms => { const d = new Date(Math.ceil(ms / 60000) * 60000); return String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0'); };
async function test(name, fn) { if (process.env.ONLY && !name.includes(process.env.ONLY)) return;
  const e0 = errors.length;
  try { await fn(); if (errors.length > e0) throw new Error('page errors: ' + errors.slice(e0).join(' | ')); pass++; console.log('✓', name); }
  catch (e) { console.log('✗', name, '\n   ', e.message.split('\n')[0]); process.exitCode = 1; }
}

(async () => {
  browser = await chromium.launch(process.env.MESAI_CHROME ? { executablePath: process.env.MESAI_CHROME } : {});

  await test('Linked exit planning: selected time, daily goal, balancing and protected records', async () => {
    const seed = seedFor({
      ovr: { '2026-11-02': { s: 540, m: 540 } },
      plan: { '2026-11-05': { s: 510 } }
    }, { theme: 'saydam' });
    const p = await page(NOV3, { seed });
    try {
      await p.evaluate(() => portal.open());
      await click(p);
      await ready(p);
      const pick = i => p.locator(H + '.sy-day[data-v="'+i+'"]').click();
      const glass = p.locator(H + '.sy-plan-links');
      const checkStrip = async () => assert.ok(await glass.evaluate(el => {
        const { previousElementSibling, nextElementSibling } = el;
        const rect = el.getBoundingClientRect();
        return !el.getRootNode().querySelector('.sy-content .plan-link') &&
          rect.bottom <= nextElementSibling.getBoundingClientRect().top &&
          !previousElementSibling?.classList.contains('sy-row') &&
          rect.top >= el.closest('.sy-dt').querySelector('.sy-content').getBoundingClientRect().bottom - 1 &&
          el.scrollWidth <= el.clientWidth + 1;
      }), 'one glass strip between the progress view and planning controls');
      const exit = async val => {
        await p.locator(H + '.sy-bar [data-e=e]').fill(val);
        await p.locator(H + '.sy-bar [data-e=e]').press('Enter');
      };
      await pick(4);
      await exit('17:00');
      assert.equal(await sh(p, '[data-planned-exit]'), '17:00');
      assert.match(await sh(p, '.plan-meta'), /18:00.*8 sa/);
      assert.match(await sh(p, '.plan-meta'), /−1 sa/);
      assert.equal(await sh(p, '.plan-jump b'), '18:30');
      await p.locator(H + '.plan-jump').click();
      assert.equal(await sh(p, '[data-planned-exit]'), '18:30');
      assert.match(await sh(p, '.plan-meta'), /17:30.*10 sa/);
      assert.match(await sh(p, '.plan-meta'), /\+1 sa/);
      assert.equal(await sh(p, '.sy-friday'), null, 'Friday already appears in the jump control');
      assert.match(await glass.locator('.plan-jump').getAttribute('aria-label'), /Cuma.*17:00/);
      await checkStrip();
      assert.equal(await sh(p, '.plan-jump b'), '17:00');
      await p.locator(H + '.plan-jump').click();
      await p.locator(H + '[data-e=balance]').selectOption('2');
      assert.equal(await sh(p, '.plan-jump b'), '19:00');
      await p.locator(H + '.sy [data-v=kum][data-a=syv]').click();
      assert.equal(await sh(p, '.sy-kum [data-planned-exit]'), '17:00');
      await checkStrip();
      await exit('15:30');
      assert.equal(await sh(p, '.sy-kum [data-planned-exit]'), '15:30');
      assert.match(await sh(p, '.sy-notes'), /Takım saatin 10:00–16:00/); assert.equal(await sh(p, '.plan-warning'), null);
      assert.equal(await p.evaluate(() => __mesai.state().st.v.ooo), 0);
      await pick(1);
      await exit('18:20');
      assert.equal(await sh(p, '[data-planned-exit]'), '18:20');
      assert.match(await sh(p, '.plan-meta'), /17:24/);
      assert.equal(clk((await view(p)).rows[1].end), '18:20');
      const recorded = (await view(p)).done;
      for (const day of [2, 3]) {
        await pick(day);
        await exit('17:00');
      }
      assert.match(await sh(p, '.plan-warning'), /Haftalık hedefe.*eksik/);
      assert.equal(await p.locator(H + '.plan-jump').count(), 0);
      assert.equal((await view(p)).done, recorded);
      await p.locator(H + '.sy-bar [data-a=undo]').click();
      assert.equal(await sh(p, '[data-planned-exit]'), clk((await view(p)).rows[3].end));
      assert.equal((await view(p)).done, recorded);
      await pick(1);
      await exit('13:00');
      assert.equal(await sh(p, '[data-planned-exit]'), '13:00');
      assert.equal(await p.locator(H + '.sy-bar [data-e=e]').inputValue(), '13:00');
      assert.match(await sh(p, '.plan-warning'), /Gerçekleşen saatler korunur/);
      assert.equal((await view(p)).done, recorded);
    } finally { await p.ctx.close(); }
  });

  await test('empty dönem + personel filled; handoff numbers on screen', async () => {
    const p = await page(NOV3, { seed: seedFor(HANDOFF) }); await p.evaluate(() => portal.open()); await click(p); await ready(p);
    const s = await st(p); assert.equal(s.person, '1001'); assert.equal(s.period, '2026-11');
    const side = await sh(p, '.side');
    assert.match(side, /Bugünkü çıkış17:24/); assert.match(side, /Cuma18:19/); assert.match(side, /31 sa 08 dk/); assert.match(side, /14 sa 52 dk \/ 46 sa/);
    assert.doesNotMatch(side, /En erken çıkış/);
    assert.match(await sh(p, '.strip'), /45 \+ OOO 1:00 = 46 sa/);
    await p.ctx.close();
  });

  await test('1 Dec: Monday 30 Nov loaded from November, portal returns to December', async () => {
    const db = JSON.parse(JSON.stringify(DB)); db['1001']['2026-11'].push(wk('2026-11-30', [['08:00:00', 'G'], ['18:30:00', 'Ç']]));
    const p = await page(DEC1); await p.evaluate(d => portal.setDB(d), db); await p.evaluate(() => portal.open()); await click(p);
    await until(p, async () => { const s = await st(p); return s.code === 'ready' && s.period === '2026-12' && !s.job && /10:30/.test(await sh(p, '.tl') || ''); }, 15000, 'nov autoload');
    const monthParts = await p.evaluate(() => __mesai.state().st.v.periods.map(({target,done}) => [target / 3600000, done / 3600000]));
    assert.deepStrictEqual(monthParts, [[9, 9], [36, 1]]);
    assert.match(await sh(p, '[data-month-split]'), /Kas 9.*Ara 36/);
    assert.equal(clk((await view(p)).fri), '18:00');
    await p.ctx.close();
  });

  await test('Split month refresh: rereads stale November and keeps the December controls', async () => {
    const now = Date.UTC(2026, 11, 2, 12);
    const db = { '1001': {
      '2026-11': [wk('2026-11-30', [['08:15', 'G'], ['17:22', 'Ç']])],
      '2026-12': [wk('2026-12-01', [['09:00', 'G'], ['17:00', 'Ç']]), wk('2026-12-02', [['09:00', 'G']], { today: true })]
    } };
    const cached = { months: { '2026-11': Date.UTC(2026, 10, 30, 15) },
      events: { '2026-11-30': [{ t: Date.UTC(2026, 10, 30, 8, 15), k: 'G' }] } };
    const p = await page(now, { seed: seedFor(cached, { theme: 'saydam' }) });
    try {
      await p.evaluate(d => {
        portal.setDB(d);
        const card = portal.open({ period: '2026-12', person: '1001' });
        window.periodChanges = [];
        card.querySelector('#Donem_Id').addEventListener('change', event => window.periodChanges.push(event.target.value));
      }, db);
      await click(p);
      await until(p, async () => {
        const s = await st(p);
        return s.code === 'ready' && s.period === '2026-12' && !s.job && /9:07/.test(await sh(p, '.sy-day[data-v="0"]') || '');
      }, 16000, 'refresh November and return to December');
      assert.deepEqual(await p.evaluate(() => window.periodChanges), ['2026-11', '2026-12']);
      assert.match(await sh(p, '[data-month-split]'), /Kas 9 sa · ✓/);
      assert.match(await sh(p, '[data-month-bank]'), /−1:00 günlük hedefin altında · Aralık/);
      assert.match(await sh(p, '.sy-friday'), /Cuma planı: 19:00/);
      const exit = p.locator(H + '.sy-bar [data-e="e"]');
      const original = await exit.inputValue();
      await p.locator(H + '.sy-bar [data-a="nud"][data-v="15"]').click();
      assert.equal(await exit.inputValue(), '18:15');
      await p.locator(H + '.sy-bar [data-a="nud"][data-v="-15"]').click();
      assert.equal(await exit.inputValue(), original);
      await p.locator(H + '.sy-bar [data-a="ooo"][data-v="30"]').click();
      assert.match(await sh(p, '.sy-bar'), /OOO0:30/);
      await p.locator(H + '.sy-bar [data-a="ooo"][data-v="-30"]').click();
      assert.match(await sh(p, '.sy-bar'), /OOO0:00/);
    } finally { await p.ctx.close(); }
  });

  await test('Split month refresh: an unavailable month is pending and can be loaded later', async () => {
    const db = {
      '1001': {
        '2026-11': [wk('2026-11-30', [['09:00', 'G'], ['18:00', 'Ç']])],
        '2026-12': [wk('2026-12-01', [['09:00', 'G']], { today: true })]
      }
    };
    const p = await page(DEC1, { seed: seedFor({}, { theme: 'saydam' }) });
    try {
      await p.evaluate(d => { portal.setDB(d); portal.open({ months: ['2026-12'], period: '2026-12', person: '1001' }); }, db);
      await click(p); await ready(p);
      assert.match(await sh(p, '[data-month-split]'), /Kas 9 sa · ARGE kaydı bekleniyor/);
      assert.match(await sh(p, '.sy-foot'), /ARGE kaydı bekleniyor/);
      await p.locator(H + '.sy-top [data-a="min"]').click();
      assert.match(await sh(p, '.plan-pocket'), /ARGE kaydı bekleniyor/);
      await p.locator(H + '.T-pocket [data-a="cmpx"]').click();
      await p.locator(H + '.sy-day[data-v="0"]').click();
      await p.locator(H + '.sy-bar [data-a="nud"][data-v="15"]').click();
      assert.match(await sh(p, '.field-error'), /önce çıkışı yaz/);
      assert.equal(await p.evaluate(() => __mesai.state().S.ppl['1001'].ovr['2026-11-30']), undefined);
      await p.evaluate(() => {
        window.__mesai.state().st.job.at = Date.now() - 26000;
      });
      const retry = p.locator(H + '[data-a="loadm"][data-m="2026-11"]');
      await until(p, () => retry.isEnabled(), 7000, 'manual reload becomes available');
      await retry.click();
      assert.equal(await p.evaluate(() => document.activeElement.id), 'Donem_Id');
      await p.evaluate(() => document.querySelector('#Donem_Id').add(new Option('KASIM 2026', '2026-11')));
      await retry.click();
      await until(p, async () => {
        const s = await st(p);
        return s.code === 'ready' && s.period === '2026-12' && !s.job && /Kas 9 sa · ✓/.test(await sh(p, '[data-month-split]') || '');
      }, 16000, 'manual fallback reads November and restores December');
    } finally { await p.ctx.close(); }
  });

  await test('Attendance: a partial page preserves a saved day and a confirmed absence needs approval', async () => {
    const p = await page(NOV3, { seed: seedFor({ plan: { '2026-11-06': { e: 1020 } } }, { theme:'saydam' }) });
    const day = '2026-11-02';
    const duration = () => p.evaluate(key => __mesai.state().S.ppl['1001']?.days[key]?.min, day);
    try {
      await p.evaluate(() => { window.testCardOptions = { period:'2026-11', person:'1001' }; portal.open(testCardOptions); });
      await click(p); await ready(p);
      const old = await duration();
      assert.equal(old,581);
      const load = async (rows, paged) => p.evaluate(([rows, paged]) => {
        testCardOptions.paged = paged;
        portal.setDB({'1001':{'2026-11':rows}});
        document.querySelector('#Personel_Id').dispatchEvent(new Event('change'));
      }, [rows,paged]);
      const today = wk('2026-11-03',[['08:00','G']],{today:true});
      await load([today],true);
      await until(p, () => p.evaluate(() => __mesai.state().st.paged),8000,'part of month loaded');
      assert.equal(await duration(),old);
      assert.equal(await p.locator(H+'[data-attendance-review]').count(),0);
      await load([wk(day,[['08:00','G'],['17:00','Ç']]),today],false);
      await until(p,async()=>await duration()===540,8000,'verified correction');
      await load([{date:day,absent:true},today],false);
      const absence = p.locator('#grid_kesin_giris_cikis tbody tr').filter({ hasText: 'Kayıt yok' });
      await absence.evaluate(row => row.deleteCell(1));
      await p.locator(H+'[data-attendance-review]').waitFor();
      assert.match(await sh(p,'[data-attendance-review]'),/9:00/);
      assert.equal(await duration(),540);
      await p.locator(H+'[data-a="acceptAbsent"]').click();
      assert.equal(await duration(),undefined);
      assert.equal(await p.locator(H+'[data-attendance-review]').count(),0);
      await until(p,()=>p.evaluate(key=>Boolean(JSON.parse(localStorage.getItem('mesai.v3')).ppl['1001'].attendanceChoices?.[key]),day));
      await p.reload(); await p.evaluate(() => { portal.open({period:'2026-11',person:'1001'}); });
      await click(p); await ready(p);
      assert.equal(await duration(),undefined);
      assert.equal(await p.evaluate(()=>__mesai.state().S.ppl['1001'].plan['2026-11-06'].e),1020);
    } finally { await p.ctx.close(); }
  });

  await test('Attendance: a cached read after midnight can still be incomplete', async () => {
    const day='2026-11-30', current='2026-12-01';
    const db = {'1001':{
      '2026-11':[wk(day,[['08:00','G']],{official:false})],
      '2026-12':[wk(current,[['08:00','G'],['18:00','Ç']])]
    }};
    const now=Date.UTC(2026,11,2,12);
    const p=await page(now,{seed:seedFor({months:{'2026-11':Date.UTC(2026,11,1,0,30)},
      events:{[day]:[{t:Date.UTC(2026,10,30,8),k:'G'}]},plan:{'2026-12-03':{s:570,e:1110}}},{theme:'saydam'})});
    try {
      await p.evaluate(d=>{
        portal.setDB(d);
        const card=portal.open({period:'2026-12',person:'1001'});
        window.monthChanges=[];
        card.querySelector('#Donem_Id').addEventListener('change',e=>monthChanges.push(e.target.value));
      },db);
      await click(p);
      await until(p,()=>p.evaluate(()=>monthChanges.length===2 && !__mesai.state().st.job),16000,'one round trip');
      const status = await sh(p,'[data-month-split]');
      assert.match(status,/Kas 9 sa · ARGE kaydı bekleniyor/, status);
      assert.match(await sh(p,'.sy-friday'),/Cuma planı: 17:00/);
      assert.match(await sh(p,'[data-month-bank]'),/\+1:00/);
      await p.locator(H+'.sy-ask').click();
      const ask=p.locator(H+'[data-e="ask"]');
      await ask.fill('bu hafta kaç saat kaldı');await ask.press('Enter');
      const answer = await sh(p,'.sy-askpop .ans');
      assert.match(answer,/ARGE kaydı bekleniyor/, answer);
      await ask.fill('cuma kaçta çıkarım'); await ask.press('Enter');
      assert.match(await sh(p,'.sy-askpop .ans'), /17:00/);
      await p.evaluate(data=>portal.setDB(data),{...db,'1001':{...db['1001'],'2026-11':[wk(day,[['08:00','G'],['17:07','Ç']])]}});
      await p.locator(H+'[data-a="loadm"][data-m="2026-11"]').click();
      await until(p,async()=>/Kas 9 sa · ✓/.test(await sh(p,'[data-month-split]')||'')&&!(await st(p)).job,16000,'late exit verified');
      assert.equal(await p.evaluate(()=>__mesai.state().S.ppl['1001'].plan['2026-12-03'].e),1110);
    } finally { await p.ctx.close(); }
  });

  await test('Attendance: a newly seen paged record is pending until verified', async () => {
    const p=await page(NOV3,{seed:seedFor({}, {theme:'saydam'})});
    try {
      await p.evaluate(()=>{window.testCardOptions={period:'2026-11',person:'1001',paged:true};portal.open(testCardOptions);});
      await click(p); await ready(p);
      assert.match(await sh(p,'.sy-foot'),/ARGE kaydı bekleniyor/);
      assert.equal(await p.evaluate(()=>__mesai.state().S.ppl['1001'].records['2026-11-02'].q),0);
      await p.evaluate(()=>{
        testCardOptions.paged=false;
        document.querySelector('#Personel_Id').dispatchEvent(new Event('change'));
      });
      await until(p,()=>p.evaluate(()=>__mesai.state().S.ppl['1001'].records['2026-11-02'].q===2 &&
        !__mesai.state().st.v.pendingPeriod),9000,'unpaged data verifies the record');
      assert.doesNotMatch(await sh(p,'.sy-foot'),/ARGE kaydı bekleniyor/);
    } finally { await p.ctx.close(); }
  });

  await test('Attendance: a card switch cancels the pending refresh and leaves the other person alone', async () => {
    const day = '2026-11-30';
    const db = {
      '1001':{'2026-11':[wk(day,[['08:00','G'],['17:07','Ç']])],'2026-12':[wk('2026-12-01',[['09:00','G']],{today:true})]},
      '1002':{'2026-11':[wk(day,[['08:00','G'],['16:00','Ç']])]}
    };
    const p = await page(DEC1,{delay:1200,seed:seedFor({}, {theme:'saydam'})});
    try {
      await p.evaluate(d=>{
        portal.setDB(d);portal.open({period:'2026-12',person:'1001'});
      },db);
      await click(p);
      await until(p,()=>p.evaluate(()=>document.querySelector('#Donem_Id').value==='2026-11'&&!!__mesai.state().st.job),16000,'refresh in progress');
      await p.evaluate(()=>{
        const card=portal.open({period:'2026-11',person:'1002',persons:[['1002','Other test user']]});
        window.otherChanges=[];
        card.querySelector('#Donem_Id').addEventListener('change',e=>otherChanges.push(e.target.value));
      });
      await until(p,async()=>(await st(p)).person==='1002'&&!(await st(p)).job,16000,'other card stays selected');
      assert.deepEqual(await p.evaluate(()=>otherChanges),[]);
      assert.equal(await p.evaluate(key=>__mesai.state().S.ppl['1002'].days[key].min,day),480);
      assert.equal(await p.evaluate(key=>__mesai.state().S.ppl['1001'].days[key],day),undefined);
    } finally { await p.ctx.close(); }
  });

  await test('Attendance: a manual period change takes priority over automatic refresh', async () => {
    const p = await page(DEC1,{delay:1100,seed:seedFor({})});
    try {
      await p.evaluate(()=>{
        const card = portal.open({period:'2026-12',person:'1001'});
        card.querySelector('#Donem_Id').addEventListener('change', e => {
          if(e.target.value==='2026-11'){
            const block=document.createElement('div');
            block.id='test-read-hold'; block.className='blockUI';
            card.querySelector('#form_pdks').append(block);
          }
        });
      });
      await click(p);
      const period = p.locator('#Donem_Id');
      await until(p,async()=>await period.inputValue()==='2026-11'&&(await st(p)).job?.phase==='load',16000,'November temporary selection');
      await period.selectOption('2026-10');
      await p.evaluate(()=>document.querySelector('#test-read-hold').remove());
      await until(p,async()=>(await st(p)).period==='2026-10'&&!(await st(p)).job,16000,'manual October selection stays');
      assert.equal(await period.inputValue(),'2026-10');
    } finally { await p.ctx.close(); }
  });

  await test('Attendance: repainting stale rows during a person switch never assigns them to the new person', async () => {
    const before = '2026-12-07', after = '2026-12-08';
    const db = {
      '1001': { '2026-12': [wk(before,[['08:00','G'],['18:00','Ç']])] },
      '1002': { '2026-12': [wk(after,[['09:00','G'],['18:00','Ç']])] }
    };
    for (const identified of [true,false]) {
      const p=await page(Date.UTC(2026,11,9,12),{seed:seedFor({})});
      try {
        await p.evaluate(({db,identified})=>{
          portal.setDB(db);
          window.qaCard=portal.open({period:'2026-12',person:'1001',persons:[['1001','QA A'],['1002','QA B']]});
          if(!identified) for(const head of qaCard.querySelectorAll('thead tr')) head.cells[1].textContent='';
        }, {db,identified});
        await click(p);await ready(p);
        await p.evaluate(()=>{
          qaCard.querySelector('#Personel_Id').value='1002';
          for(const body of qaCard.querySelectorAll('tbody')) body.replaceChildren(...Array.from(body.children).map(row=>row.cloneNode(true)));
        });
        await p.waitForTimeout(1800);
        assert.equal(await p.evaluate(key=>JSON.parse(localStorage.getItem('mesai.v3')).ppl['1002']?.days?.[key],before),undefined);
        await p.evaluate(()=>{
          portal.setDelay(1400);
          qaCard.querySelector('#Personel_Id').dispatchEvent(new Event('change'));
        });
        await until(p,()=>p.evaluate(key=>JSON.parse(localStorage.getItem('mesai.v3')).ppl['1002']?.days?.[key]?.min===540,after),10000,'new person receives their own data');
        assert.equal(await p.evaluate(key=>JSON.parse(localStorage.getItem('mesai.v3')).ppl['1002'].days[key],before),undefined);
      } finally { await p.ctx.close(); }
    }
  });

  await test('Split month: Saydam shows the old shortfall and Ters hesap only offers same-month days', async () => {
    const db = JSON.parse(JSON.stringify(DB));
    db['1001']['2026-11'].push(wk('2026-11-30', [['08:00:00', 'G'], ['16:00:00', 'Ç']]));
    const p = await page(DEC1, { seed: seedFor({}, { theme: 'saydam' }) });
    try {
      await p.evaluate(d => { portal.setDB(d); portal.open(); }, db); await click(p);
      await until(p, async () => {
        const s = await st(p);
        return s.code === 'ready' && s.period === '2026-12' && !s.job && /Kas 9 sa · 1 sa/.test(await sh(p, '[data-month-split]') || '');
      }, 15000, 'separate November progress');
      assert.match(await sh(p, '.sy-foot'), /1 sa.*eksik/);
      await p.locator(H + '.sy-bar [data-a="rev"]').click();
      const days = await p.locator(H + '[data-e="rf"] option').evaluateAll(options => options.map(option => option.value));
      assert.deepStrictEqual(days, ['1', '2', '3']);
      assert.equal(clk((await view(p)).fri), '18:00');
    } finally { await p.ctx.close(); }
  });

  await test('Split month: both Saydam views show overtime and the Friday start survives reload', async () => {
    const db = {
      '1001': {
        '2026-11': [wk('2026-11-30', [['09:13:00', 'G'], ['18:20:00', 'Ç']])],
        '2026-12': [
          wk('2026-12-01', [['08:15:30', 'G'], ['18:15:00', 'Ç']], { officialMinutes: 600 }),
          wk('2026-12-02', [['08:50:30', 'G']], { today: true })
        ]
      }
    };
    const p = await page(Date.UTC(2026, 11, 2, 11, 14, 35), { seed: seedFor({}, { theme: 'saydam' }) });
    try {
      await p.evaluate(d => { portal.setDB(d); portal.open(); }, db);
      await click(p);
      await until(p, async () => (await st(p)).period === '2026-12' && !(await st(p)).job && /Kas 9 sa · ✓/.test(await sh(p, '[data-month-split]') || ''), 15000, 'both months loaded');
      assert.match(await sh(p, '[data-month-bank]'), /\+1:00 fazladan çalışma · Aralık/);
      assert.match(await sh(p, '.sy-friday'), /Cuma planı: 17:00/);
      assert.equal(await sh(p, '.sy-hero .sy-big'), '17:51');
      assert.match(await sh(p, '.sy-day[data-v="0"]'), /9:07/);
      assert.match(await sh(p, '.sy-foot'), /21:24.*23 sa 36 dk.*Cum 17:00/);
      await p.locator(H + '.vseg button[data-v="kum"]').click();
      assert.match(await sh(p, '.sy-kum'), /Pzt 9:00/);
      assert.match(await sh(p, '.sy-knote'), /hedefe sayılan 21:24/);
      assert.match(await sh(p, '[data-month-bank]'), /\+1:00 fazladan çalışma · Aralık/);
      assert.match(await sh(p, '.sy-friday'), /Cuma planı: 17:00/);
      await p.locator(H + '.lx').click();
      await p.locator(H + '.T-compact').waitFor();
      assert.match(await sh(p, '[data-month-bank]'), /\+1:00 fazladan çalışma · Aralık/);
      assert.match(await sh(p, '.sy-friday'), /Cuma planı: 17:00/);
      const fridayPlan = p.locator(H + 'button.sy-friday');
      assert.match(await fridayPlan.getAttribute('aria-label'), /Giriş 09:00/);
      await fridayPlan.click();
      assert.equal(await p.locator(H + '.sy-bar [data-e="s"]').inputValue(), '09:00');
      await p.locator(H + '.sy-bar [data-e="s"]').fill('08:30');
      await p.locator(H + '.sy-bar [data-e="s"]').press('Enter');
      await p.locator(H + '.sy-day[data-v="2"]').click();
      assert.match(await sh(p, '.sy-friday'), /Cuma planı: 16:30/);
      assert.match(await fridayPlan.getAttribute('aria-label'), /Giriş 08:30/);
      await p.waitForFunction(() => JSON.parse(localStorage.getItem('mesai.v3')).ppl['1001']?.plan?.['2026-12-04']?.s === 510);
      await p.reload();
      await p.evaluate(d => { portal.setDB(d); portal.open(); }, db);
      await click(p); await ready(p);
      assert.match(await sh(p, '.sy-friday'), /Cuma planı: 16:30/);
      assert.match(await sh(p, '[data-month-bank]'), /\+1:00 fazladan çalışma · Aralık/);
    } finally { await p.ctx.close(); }
  });

  await test('Split month: Şimdi çıksam offers no December make-up day for November', async () => {
    const db = JSON.parse(JSON.stringify(DB));
    db['1001']['2026-11'].push(wk('2026-11-30', [['09:00:00', 'G']], { today: true }));
    const p = await page(Date.UTC(2026, 10, 30, 16), { seed: seedFor({}, { theme: 'saydam' }) });
    try {
      await p.evaluate(d => { portal.setDB(d); portal.open({ period: '2026-11', person: '1001' }); }, db);
      await click(p); await ready(p);
      await p.locator(H + '.sy-ask').click();
      const field = p.locator(H + '.sy-askpop [data-e=ask]');
      await field.fill('Şimdi çıksam?'); await field.press('Enter');
      const ans = await p.locator(H + '.sy-askpop .ans').innerText();
      assert.match(ans, /2 sa.*eksik/);
      assert.doesNotMatch(ans, /Cuma/);
    } finally { await p.ctx.close(); }
  });

  await test('no card open: waits, attaches without a second click', async () => {
    const p = await page(); await click(p);
    await until(p, async () => (await st(p))?.code === 'nocard', 3000, 'nocard');
    assert.match(await sh(p, '.empty'), /PDKS/);
    await p.evaluate(() => portal.open()); await ready(p, 'after open');
    await p.ctx.close();
  });

  await test('two PDKS cards with duplicate ids: follows the front card', async () => {
    const p = await page();
    await p.evaluate(() => { window.w1 = portal.open({ persons: [['1001', 'Berkant Gül']], period: '2026-11', person: '1001' }); });
    await p.waitForTimeout(700);
    await p.evaluate(() => { window.w2 = portal.open({ persons: [['1002', 'Ayşe Yılmaz']], period: '2026-11', person: '1002' }); });
    await click(p);
    await until(p, async () => (await st(p))?.person === '1002' && (await st(p)).code === 'ready', 8000, 'front=1002');
    assert.match(await sh(p, '.side'), /17:00/);
    await p.evaluate(() => portal.focus(w1));
    await until(p, async () => (await st(p))?.person === '1001' && /17:24/.test(await sh(p, '.side')), 8000, 'front=1001');
    await p.evaluate(() => portal.close(w1));
    await until(p, async () => (await st(p))?.person === '1002', 8000, 'w1 closed');
    await p.ctx.close();
  });

  await test('several persons: asks, continues after selection', async () => {
    const p = await page(); await p.evaluate(() => portal.open({ persons: [['1001', 'Berkant Gül'], ['1002', 'Ayşe Yılmaz']] })); await click(p);
    await until(p, async () => (await st(p))?.code === 'person', 6000, 'person');
    await p.evaluate(() => { const s = document.querySelector('#Personel_Id'); s.value = '1002'; s.dispatchEvent(new Event('change')); });
    await until(p, async () => (await st(p))?.person === '1002' && (await st(p)).code === 'ready', 8000, 'picked');
    await p.ctx.close();
  });

  await test('slow portal (2.5 s) never shows a false zero', async () => {
    const p = await page(NOV3, { delay: 2500 }); await p.evaluate(() => portal.open()); await click(p);
    const seen = [], t0 = Date.now();
    while (Date.now() - t0 < 9000) { const v = await p.evaluate(() => { const v = window.__mesai.state().st.v; return v ? v.done : null; }); if (v != null) seen.push(v); if ((await st(p)).code === 'ready' && v) break; await p.waitForTimeout(120); }
    assert.ok(seen.length && seen.every(x => x > 14 * 3600000), 'saw ' + [...new Set(seen)].join(','));
    await p.ctx.close();
  });

  await test('repeated bookmark clicks keep one panel', async () => {
    const p = await page(); await p.evaluate(() => portal.open()); await click(p); await ready(p);
    for (let i = 0; i < 5; i++) await click(p);
    assert.equal(await p.evaluate(() => document.querySelectorAll('#mesai-host').length), 1);
    await p.ctx.close();
  });

  await test('today: Giriş is editable with or without an ARGE entry', async () => {
    const today = p => p.evaluate(() => { const r = window.__mesai.state().st.v.rows[1]; return { first: r.first, inside: r.inside, manual: !!r.manual }; });
    let p = await page(NOV3, { seed: seedFor(HANDOFF) }); await p.evaluate(() => portal.open()); await click(p); await ready(p);
    await p.click(H + '.tr[data-v="1"]');
    assert.equal(await p.isDisabled(H + '.ed [data-e="s"]'), false, 'entry field open even though ARGE has 08:23');
    await p.fill(H + '.ed [data-e="s"]', '08:10'); await p.press(H + '.ed [data-e="s"]', 'Enter');
    await until(p, async () => clk((await today(p)).first) === '08:10', 3000, 'typed 08:10 wins');
    assert.match(await sh(p, '.ed'), /ARGE 08:2[34]/); assert.match(await sh(p, '.ed .edh'), /elle giriş/);
    await p.ctx.close();
    // ARGE has nothing for today yet: 08:30 typed at 13:35 counts from 08:30, not from "now"
    p = await page(NOV3, { seed: seedFor({}) }); const db = JSON.parse(JSON.stringify(DB)); db['1001']['2026-11'] = db['1001']['2026-11'].filter(d => d.date !== '2026-11-03');
    await p.evaluate(d => { portal.setDB(d); portal.open(); }, db); await click(p); await ready(p);
    await p.click(H + '.tr[data-v="1"]');
    await p.fill(H + '.ed [data-e="s"]', '08:30'); await p.press(H + '.ed [data-e="s"]', 'Enter');
    await until(p, async () => { const t = await today(p); return clk(t.first) === '08:30' && t.inside; }, 3000, 'typed entry counts live');
    assert.match(await sh(p, '.ed'), /ARGE’de henüz yok/);
    await p.ctx.close();
  });

  await test('planning boundaries: exit nudges, overnight, arrival shifts, undo and saved plans', async () => {
    const p = await page(NOV3, { seed: seedFor(HANDOFF, { theme: 'saydam' }) });
    try {
      await p.evaluate(() => portal.open());
      await click(p); await ready(p);
      await p.click(H + '.sy-day[data-v="2"]');
      const bar = p.locator(H + '.sy-bar');
      const edit = async (key, value) => {
        const field = bar.locator('[data-e="' + key + '"]');
        await field.fill(value);
        await field.press('Enter');
      };
      const wed = '2026-11-04', start = Date.UTC(2026, 10, 4, 9);
      const read = () => p.evaluate(k => {
        const {v} = __mesai.state().st;
        const r = v.rows[2];
        return { start: r.start, end: r.end, plan: r.plan / 60000, earned: v.done, stored: v.p.plan[k] };
      }, wed);
      const before = await read();
      await edit('e', '09:00');
      await bar.locator('[data-a=nud][data-v="-15"]').click();
      assert.equal((await read()).end, start);
      assert.equal((await read()).plan, 0);
      assert.equal(await sh(p, '[data-planned-exit]'), '09:00');
      await edit('e', '00:05');
      assert.equal((await read()).end, Date.UTC(2026, 10, 5, 0, 5));
      assert.match(await sh(p, '[data-planned-exit]'), /00:05⁺¹/);
      await bar.locator('[data-a=nud][data-v="-15"]').click();
      assert.equal((await read()).end, Date.UTC(2026, 10, 4, 23, 50));
      await edit('s', '08:30');
      const shifted = await read();
      assert.equal(shifted.start, start - 30 * 60000);
      assert.equal(shifted.end, Date.UTC(2026, 10, 4, 23, 20));
      assert.equal(shifted.plan, 890);
      assert.equal(shifted.earned, before.earned);
      await p.locator(H + '.sy-day[data-v="2"]').press('Control+z');
      assert.equal((await read()).end, Date.UTC(2026, 10, 4, 23, 50));
      await p.reload();
      await p.evaluate(db => { portal.setDB(db); portal.open(); }, DB);
      await click(p); await ready(p);
      assert.equal((await read()).end, Date.UTC(2026, 10, 4, 23, 50));
    } finally { await p.ctx.close(); }
  });

  await test('planning boundaries: future arrival cannot become attendance, and no phantom overnight exit', async () => {
    let p = await page(NOV3, { seed: seedFor({}, { theme: 'saydam' }) });
    try {
      const withoutEntry = JSON.parse(JSON.stringify(DB));
      withoutEntry['1001']['2026-11'].pop();
      await p.evaluate(db => { portal.setDB(db); portal.open(); }, withoutEntry);
      await click(p); await ready(p);
      const read = () => p.evaluate(() => {
        const {v} = __mesai.state().st, r = v.rows[1];
        return { start: r.start, end: r.end, actual: r.actual, source: r.src, plan: v.p.plan[r.key], override: v.p.ovr[r.key] };
      });
      const bar = () => p.locator(H + '.sy-bar');
      await p.click(H + '.sy-day[data-v="1"]');
      await bar().locator('[data-e=e]').fill('12:00');
      await bar().locator('[data-e=e]').press('Enter');
      assert.equal((await read()).plan.e, 720);
      assert.equal(await sh(p, '[data-planned-exit]'), '12:00');
      assert.match(await sh(p, '.plan-warning'), /Bugün giriş yok/);
      await p.locator(H + '.sy-tl [data-a=dreset]').click();
      await bar().locator('[data-e=s]').fill('14:00');
      await bar().locator('[data-e=s]').press('Enter');
      assert.equal((await read()).plan.s, 840);
      assert.equal((await read()).override, undefined);
      assert.equal((await read()).actual, 0);
      await p.evaluate(() => { window.__nowOverride = Date.UTC(2026, 10, 4, 8); __mesai.poke(); });
      await until(p, async () => (await read()).start == null, 12000, 'next day');
      assert.equal((await read()).actual, 0);
      assert.equal((await read()).source, 'none');

      await p.ctx.close();
      p = await page(NOV3, { seed: seedFor({}, {theme: 'saydam'}) });
      await p.evaluate(() => portal.open());
      await click(p); await ready(p);
      const earned = (await read()).actual;
      assert.equal(earned, 18713000);
      await p.click(H + '.sy-day[data-v="1"]');
      await bar().locator('[data-e=s]').fill('14:15');
      await bar().locator('[data-e=s]').press('Enter');
      assert.equal((await read()).override, undefined);
      assert.equal((await read()).actual, earned);
    } finally { await p.ctx.close(); }
  });

  await test('Friday: planned exit is primary and the weekly milestone remains visible', async () => {
    const full = d => wk(d, [['08:30:00', 'G'], ['18:40:00', 'Ç']]);
    const db = { '1001': { '2026-10': [], '2026-11': [full('2026-11-02'), full('2026-11-03'), full('2026-11-04'), full('2026-11-05'), wk('2026-11-06', [['08:30:00', 'G']], { today: true })] } };
    for (const th of ['cizelge', 'knight', 'sutunlar', 'clock']) {
      const p = await page(Date.UTC(2026, 10, 6, 11, 0), { seed: seedFor({}, { theme: th }) });
      await p.evaluate(d => { portal.setDB(d); portal.open(); }, db); await click(p); await ready(p);
      const txt = await sh(p, '.w');
      assert.match(txt, /12:50/, th);
      assert.match(txt, /Bugünkü çıkış12:50/, th); assert.match(txt, /9 saate göre −4 sa 40 dk/, th);
      await p.ctx.close();
    }
  });
  await test('habits: suggests the usual arrival, applies only on click, can be hidden', async () => {
    const events = {}, months = { '2026-10': NOV3, '2026-11': NOV3 };
    for (let d = 5; d <= 30; d++) { const t0 = Date.UTC(2026, 9, d), w = (new Date(t0).getUTCDay() + 6) % 7; if (w > 4) continue;
      const k = new Date(t0).toISOString().slice(0, 10); events[k] = [{ t: t0 + 8 * 3600e3 + 25 * 60e3, k: 'G' }, { t: t0 + 18 * 3600e3, k: 'C' }]; }
    const p = await page(NOV3, { seed: seedFor({ events, months }) }); await p.evaluate(() => portal.open()); await click(p); await ready(p);
    await p.click(H + '.tr[data-v="2"]');
    assert.match(await sh(p, '.ed'), /Genelde Çarşamba günleri giriş: 08:25/);
    assert.equal(clk((await view(p)).rows[2].end), '18:00', 'nothing applied by itself');
    await p.click(H + '.ed [data-a="habit"]');
    await until(p, async () => clk((await view(p)).rows[2].end) === '17:25', 3000, 'applied on click');
    assert.ok(!/Genelde Çarşamba/.test(await sh(p, '.ed')), 'suggestion gone once used');
    await p.click(H + '.tr[data-v="3"]'); await p.click(H + '.ed [data-a="habitAll"]');
    await until(p, async () => clk((await view(p)).rows[3].end) === '17:25', 3000, 'rest of week');
    await p.click(H + '.hd [data-a="set"]'); assert.match(await sh(p, '.set'), /genelde giriş 08:25, çıkış 18:00/);
    await p.click(H + '.set [data-a="habitDef"]');
    assert.equal(await p.evaluate(() => window.__mesai.state().S.cfg.start), '08:25');
    await p.ctx.close();
  });
  await test('Sor follow-ups: chips build on the last answer; Turkish time suffixes', async () => {
    const p = await page(NOV3, { seed: seedFor(HANDOFF, { theme: 'cizelge', ask: true }) }); await p.evaluate(() => portal.open()); await click(p); await ready(p);
    await p.fill(H + '.askr [data-e="ask"]', 'cuma kaçta çıkarım'); await p.press(H + '.askr [data-e="ask"]', 'Enter');
    await until(p, async () => /Devam et/.test(await sh(p, '.ans') || ''), 3000, 'follow-up chips');
    const chips = await p.evaluate(() => [...document.getElementById('mesai-host').shadowRoot.querySelectorAll('.fup button')].map(b => b.textContent));
    assert.ok(chips.some(c => /^ya 0?\d:\d\d’(da|de|ta|te) gelirsem$/.test(c)), chips.join(' | '));
    assert.ok(chips.includes('ya 1 saat OOO alırsam'));
    await p.click(H + '.fup button:has-text("ya 1 saat OOO alırsam")');
    await until(p, async () => /önceki soruya göre/.test(await sh(p, '.ans') || ''), 3000, 'follow-up tag');
    // Manual plans keep the requested time and show a quiet team-hours reminder.
    await p.click(H + '[data-a="askClear"]').catch(() => 0);
    await p.click(H + '.tr[data-v="2"]'); await p.fill(H + '.ed [data-e="e"]', '15:00'); await p.press(H + '.ed [data-e="e"]', 'Enter');
    assert.equal(await sh(p, '[data-planned-exit]'), '15:00');
    assert.match(await sh(p, '.ed'), /Takım saatin 10:00–16:00/);
    await p.ctx.close();
  });
  await test('warnings: forgotten exit and past-midnight work show a pill and a guidance note; portal lag hint', async () => {
    const db = { '1001': { '2026-10': [], '2026-11': [wk('2026-11-02', [['18:00:00', 'G']]), wk('2026-11-03', [['02:00:00', 'Ç'], ['09:00:00', 'G'], ['17:00:00', 'Ç']]), wk('2026-11-04', [['08:30:00', 'G']])] } };
    const p = await page(Date.UTC(2026, 10, 5, 11, 0), { seed: seedFor({}) }); await p.evaluate(d => { portal.setDB(d); portal.open(); }, db); await click(p); await ready(p);
    const n = await sh(p, '.notes'); assert.match(n, /Pzt 2 · gece yarısı/); assert.match(n, /Çar 4 · çıkış yok/);
    await p.click(H + '.notes [data-a="sel"][data-v="2"]');
    assert.match(await sh(p, '.ed'), /yöneticine veya ARGE birimine bildir/);
    await p.click(H + '.notes [data-a="sel"][data-v="0"]');
    assert.match(await sh(p, '.ed'), /Gece yarısını geçen çalışma/);
    await p.click(H + '.tr[data-v="3"]');
    assert.match(await sh(p, '.ed'), /10:00 ve 22:00’de günceller/, 'today, no entry yet after usual start');
    await p.ctx.close();
  });
  await test('day editor: Wednesday until 19:00 brings Friday to 17:19; type, OOO, reset', async () => {
    const p = await page(NOV3, { seed: seedFor(HANDOFF) }); await p.evaluate(() => portal.open()); await click(p); await ready(p);
    await p.click(H + '.tr[data-v="2"]');
    assert.match(await sh(p, '.ed .edh'), /Çarşamba/);
    await p.fill(H + '.ed [data-e="e"]', '19:00'); await p.press(H + '.ed [data-e="e"]', 'Enter');
    await until(p, async () => clk((await view(p)).fri) === '17:19', 3000, 'fri 17:19');
    await p.fill(H + '.ed [data-e="m"]', '9,5'); await p.press(H + '.ed [data-e="m"]', 'Enter');
    await until(p, async () => clk((await view(p)).rows[2].end) === '18:30', 3000, 'wed 18:30');
    await p.click(H + '.ed [data-a="nud"][data-v="15"]');
    await until(p, async () => clk((await view(p)).rows[2].end) === '18:45', 3000, 'nudge');
    await p.click(H + '.ed [data-a="type"][data-v="tatil"]');
    await until(p, async () => (await view(p)).rows[2].type === 'tatil', 3000, 'tatil');
    await p.click(H + '.ed [data-a="ooo"][data-v="30"]');
    await until(p, async () => (await view(p)).W === 46.5 * 3600000, 3000, 'ooo');
    await p.click(H + '.ed [data-a="dreset"]');
    await until(p, async () => (await view(p)).rows[2].type === 'ofis' && (await view(p)).W === 46 * 3600000, 3000, 'reset day');
    await p.click(H + '[data-a="undo"]');
    await until(p, async () => (await view(p)).rows[2].type === 'tatil', 3000, 'undo');
    await p.fill(H + '.ed [data-e="e"]', 'abc').catch(() => {});
    await p.ctx.close();
  });

  await test('a half-typed time survives the live refresh', async () => {
    const p = await page(NOV3, { seed: seedFor(HANDOFF) }); await p.evaluate(() => portal.open()); await click(p); await ready(p);
    await p.click(H + '.tr[data-v="2"]');
    await p.click(H + '.ed [data-e="e"]'); await p.keyboard.press('ControlOrMeta+A'); await p.keyboard.type('19');
    await p.evaluate(() => { window.__nowOverride = Date.UTC(2026, 10, 3, 13, 36, 30); });
    await p.waitForTimeout(2500);
    assert.equal(await p.evaluate(() => document.getElementById('mesai-host').shadowRoot.querySelector('.ed [data-e="e"]').value), '19');
    await p.ctx.close();
  });

  await test('Sor: "cuma 16:00’da çıkmak istiyorum" → balanced remaining days; apply + undo', async () => {
    const p = await page(NOV3, { seed: seedFor(HANDOFF, { theme: 'sutunlar' }) }); await p.evaluate(() => portal.open()); await click(p); await ready(p);
    await p.click(H + '.hd [data-a="askOpen"]');
    await p.locator(H + '.askp .sugs [data-a="sug"]').filter({ hasText: /cuma 16:00/i }).click();
    const ans = await sh(p, '.ans');
    assert.match(ans, /günde/);assert.match(ans, /Cum · 16:00 çıkış/);const preview=await p.evaluate(()=>window.__mesai.state().st.ask.res);assert.ok(preview.pv.total>=preview.W);assert.equal(preview.pv.rows[4].end,Date.UTC(2026,10,6,16));
    await p.click(H + '[data-a="askApply"]');
    await until(p, async () => clk((await view(p)).rows[4].end) === '16:00', 3000, 'applied');
    await until(p, async () => /Uygulandı/.test(await sh(p, '.toast')));
    await p.click(H + '.toast [data-a="undo"]');
    await until(p, async () => clk((await view(p)).rows[4].end) === '18:19', 3000, 'undone');
    await p.ctx.close();
  });

  await test('Sor typed: "perşembe ofis, cuma izin" style questions', async () => {
    const p = await page(NOV3, { seed: seedFor(HANDOFF, { theme: 'cizelge', ask: true }) }); await p.evaluate(() => portal.open()); await click(p); await ready(p);
    await p.fill(H + '[data-e="ask"]', 'cuma izin alsam?'); await p.press(H + '[data-e="ask"]', 'Enter');
    assert.match(await sh(p, '.ans'), /Cuma İzin/);
    assert.match(await sh(p, '.ans'), /Çar 18:19/);
    await p.fill(H + '[data-e="ask"]', 'şimdi çıksam?'); await p.press(H + '[data-e="ask"]', 'Enter');
    assert.match(await sh(p, '.ans'), /Şimdi çıkarsan/);assert.match(await sh(p,'.ans'),/Takım saatin 10:00–16:00/);assert.match(await sh(p,'.ans'),/Bugün 5 sa 11 dk sayılır/);
    await p.fill(H + '[data-e="ask"]', 'blabla'); await p.press(H + '[data-e="ask"]', 'Enter');
    assert.match(await sh(p, '.ans'), /anlayamadım/);
    await p.ctx.close();
  });

  await test('Sor leave: a statement survives reopening the next day, a question is only a preview', async () => {
    const p = await page(NOV3, { seed: seedFor({}, { theme: 'saydam', ask: true }) });
    try {
      await p.evaluate(() => portal.open({ period: '2026-11', person: '1001' })); await click(p); await ready(p, 'before saving Friday leave');
      const askInput = p.locator(H + '[data-e=ask]');
      const key = '2026-11-06';
      const saved = () => p.evaluate(date => JSON.parse(localStorage.getItem('mesai.v3')).ppl['1001'].types[date], key);
      await askInput.fill('cuma izin alsam?'); await askInput.press('Enter');
      assert.equal(await saved(), undefined);
      assert.ok(await p.locator(H + '[data-a=askApply]').count());
      await askInput.fill('cuma izin'); await askInput.press('Enter');
      await until(p, async () => /İzin kaydedildi/.test(await sh(p, '.sy-askpop .ans')));
      assert.equal(await saved(), 'izin');
      assert.match(await sh(p, '.sy-askpop .ans'), /Cuma 6 Kas.*İzin kaydedildi/);
      assert.equal((await view(p)).rows[4].type, 'izin');

      await p.reload();
      await p.evaluate(db => {
        window.__nowOverride = Date.UTC(2026, 10, 4, 9);
        portal.setDB(db); portal.open({ period: '2026-11', person: '1001' });
      }, DB);
      await click(p); await ready(p, 'the day after using Sor');
      assert.equal(await saved(), 'izin');
      assert.equal((await view(p)).rows[4].type, 'izin');
      assert.match(await sh(p, '.sy-day[data-v="4"]'), /9 sa sayılır/);
      assert.equal(await sh(p, '.sy-friday'), 'Cuma: İzin');
      assert.match(await sh(p, '.sy .lt'), /Çarşamba 4 Kas/);

      await p.keyboard.press('Escape');
      await p.click(H + '.sy-day[data-v="4"]');
      await p.click(H + '.sy-bar [data-a=type][data-v=ofis]');
      await p.click(H + '.sy-bar [data-a=type][data-v=izin]');
      await until(p, async () => /İzin kaydedildi/.test(await sh(p, '.toast')));
      await p.reload();
      await p.evaluate(db => {
        window.__nowOverride = Date.UTC(2026, 10, 5, 9);
        portal.setDB(db); portal.open({ period: '2026-11', person: '1001' });
      }, DB);
      await click(p); await ready(p, 'the day after using the İzin button');
      assert.equal(await saved(), 'izin');
      assert.equal((await view(p)).rows[4].type, 'izin');
      assert.match(await sh(p, '.sy .lt'), /Perşembe 5 Kas/);
    } finally { await p.ctx.close(); }
  });

  await test('reverse calc: Friday 17:00 → stay Wednesday until 19:19', async () => {
    const p = await page(NOV3, { seed: seedFor(HANDOFF) }); await p.evaluate(() => portal.open()); await click(p); await ready(p);
    await p.click(H + '.strip [data-a="rev"]');
    assert.match(await sh(p, '.rev-result'), /Çarşamba.*19:19/);
    await p.click(H + '[data-a="revApply"]');
    await until(p, async () => clk((await view(p)).rows[4].end) === '17:00' && clk((await view(p)).rows[2].end) === '19:19', 3000, 'rev applied');
    assert.equal(await sh(p, '[data-planned-exit]'), '17:00');
    assert.equal(await sh(p, '.plan-jump b'), '19:19');
    await p.locator(H + '.plan-jump').click();
    assert.equal(await sh(p, '[data-planned-exit]'), '19:19');
    assert.equal(await sh(p, '.plan-jump b'), '17:00');

    await p.ctx.close();
  });

  await test('reverse modes: same preview and apply, invalid drafts, previous-day arrival', async () => {
    const p = await page(NOV3,{seed:seedFor(HANDOFF,{theme:'saydam'})});
    try {
      await p.evaluate(() => portal.open());
      await click(p);
      await ready(p);
      await p.locator(H + '.sy-bar [data-a=rev]').click();
      const panel = p.locator(H + '.rev-work'), output = panel.locator('.rev-result b');
      const input = panel.locator('[data-e=rt]'), apply = panel.locator('[data-a=revApply]');
      await input.fill('99:00');
      assert.ok(await apply.isDisabled());
      assert.equal(await output.count(),0);
      await input.fill('15:00');
      assert.deepEqual(await output.allTextContents(), ['15:00','21:19']);
      assert.match(await panel.locator('.note').textContent(), /Takım saatinden önce çıkış/);
      await panel.locator('[data-a=revMode][data-v=in]').click();
      await panel.locator('[data-e=rd2]').selectOption('4');
      await panel.locator('[data-e=rt2]').fill('04:00');
      assert.equal(await output.textContent(),'19:00');
      assert.match(await panel.locator('.rev-result').textContent(), /önceki gün/);
      assert.equal(await apply.count(),0);
      await panel.locator('[data-a=revMode][data-v=out]').click();
      const before = (await view(p)).done;
      await apply.click();
      assert.equal(await panel.count(),0);
      assert.equal(await sh(p,'[data-planned-exit]'),'15:00');
      assert.equal(await sh(p,'.plan-jump b'),'21:19');
      const after = await view(p);
      assert.equal(after.done,before);
      assert.equal(clk(after.rows[2].end),'21:19');
    } finally { await p.ctx.close(); }
  });

  await test('themes switch; EN + dark persist after reload', async () => {
    const p = await page(NOV3, { seed: seedFor(HANDOFF) }); await p.evaluate(() => portal.open()); await click(p); await ready(p);
    const isTheme = th => until(p, async () => (await p.evaluate(() => document.getElementById('mesai-host').shadowRoot.querySelector('.w').className)).includes('TH-' + th), 3000, th);
    // 3.3: theme, language and light/dark all live in the Görünüm menu (same in every theme)
    const look = async () => { if (!(await p.evaluate(() => !!document.getElementById('mesai-host').shadowRoot.querySelector('.theme-panel')))) await p.click(H + '.hd [data-a="themes"]'); };
    for (const th of ['sutunlar', 'knight', 'clock', 'cizelge']) { await look(); await p.click(H + `.theme-panel [data-a="theme"][data-v="${th}"]`); await isTheme(th); }
    await look();
    assert.equal(await p.evaluate(() => document.getElementById('mesai-host').shadowRoot.querySelectorAll('.theme-panel .theme-choice').length), 6, 'six theme groups; the two Bozkır variants share one group');
    assert.equal(await p.evaluate(() => document.getElementById('mesai-host').shadowRoot.querySelectorAll('.hd .seg, .hd .sws').length), 0, 'language/theme live in Görünüm'); assert.equal(await p.evaluate(() => document.getElementById('mesai-host').shadowRoot.querySelectorAll('.hd [data-a="dark"]').length), 1, 'one light/dark button');
    await p.click(H + '.theme-panel [data-a="lang"][data-v="en"]'); await look(); await p.click(H + '.theme-panel [data-a="look"][data-v="dark"]');
    assert.match(await sh(p, '.side'), /Today’s exit/);
    await p.reload(); await p.evaluate(([db]) => { portal.setDB(db); portal.setDelay(200); portal.open(); }, [DB]); await click(p); await ready(p);
    const side = await sh(p, '.side'); assert.match(side, /Friday18:19/, JSON.stringify(side));
    assert.equal(await p.evaluate(() => window.__mesai.state().S.ui.look), 'dark');
    await p.ctx.close();
  });

  await test('Sor: "bugün 18:20 de çıkarsam kaç saat olur" answers the day length', async () => {
    const p = await page(NOV3, { seed: seedFor(HANDOFF) }); await p.evaluate(() => portal.open()); await click(p); await ready(p);
    await p.click(H + '.hd [data-a="askOpen"]'); await p.fill(H + '[data-e="ask"]', 'bugün 18:20 de çıkarsam kaç saat olur'); await p.press(H + '[data-e="ask"]', 'Enter');
    await until(p, async () => /9:56/.test(await sh(p, '.askp') || ''), 3000, 'answer 9:56 (08:23:07 → 18:20, seconds floored): ' + await sh(p, '.askp'));
    await p.ctx.close();
  });

  await test('Saydam short layout keeps the dock reachable and shares timed OOO across the two views', async () => {
    const p = await page(NOV3, { vp: { width: 390, height: 520 }, seed: seedFor(HANDOFF, { theme:'saydam', cmp:true, syv:'kum' }) });
    try {
      await p.evaluate(() => portal.open());
      await click(p); await ready(p);
      const h = p.locator('#mesai-host'), box = h.locator('.sy-content');
      const target = k => h.locator('.sy-bar [data-e="' + k + '"]');
      const change = async (field, value) => { await field.fill(value); await field.press('Enter'); };
      await h.locator('.sy-day[data-v="1"]').click();
      const earned = (await view(p)).done;
      await change(target('e'), '14:00');
      assert.equal(await sh(p,'[data-planned-exit]'),'14:00');
      assert.equal(await h.locator('.sy-low .sy-notes').count(),0);
      for (const a of ['rev','askOpen']) {
        const b = await h.locator('.sy-low [data-a="' + a + '"]').boundingBox();
        assert.ok(b && b.y + b.height <= 520);
      }
      const viewBox = await box.boundingBox();
      const figure = await h.locator('.sy-kum-visual>svg').boundingBox();
      assert.ok(figure && viewBox && figure.y + figure.height <= viewBox.y + viewBox.height + 4);
      assert.equal(await h.locator('.sy-kum [data-e=os],.sy-kum [data-a=dreset]').count(),0);
      const dayMenu = h.locator('.sy-day-menu'), options = h.locator('.sy-bar [data-a=dayOptions]');
      await options.click();
      assert.equal(await options.getAttribute('aria-expanded'),'true');
      const menuBounds = await dayMenu.boundingBox(), dockBounds = await h.locator('.sy-low').boundingBox();
      assert.ok(menuBounds && dockBounds && dockBounds.y-menuBounds.y-menuBounds.height >= 0 && dockBounds.y-menuBounds.y-menuBounds.height <= 24);
      assert.ok((await dayMenu.locator('[data-a=dreset] svg').boundingBox()).height < 24);
      const oooStart = dayMenu.locator('[data-e=os]');
      await change(oooStart,'92:00');
      assert.equal(await oooStart.getAttribute('aria-invalid'),'true');
      assert.equal(await dayMenu.locator('.field-error').count(),1);
      assert.equal(await p.evaluate(()=>__mesai.state().st.v.rows[1].ooo.s),840);
      await change(oooStart,'15:00');
      assert.equal(await dayMenu.locator('.field-error').count(),0);
      assert.equal(await p.evaluate(()=>__mesai.state().st.v.rows[1].ooo.s),900);
      await dayMenu.locator('[data-panel=dayOptions]').press('Escape');
      assert.equal(await dayMenu.count(),0);
      assert.ok(await options.evaluate(e=>e.getRootNode().activeElement===e));
      await h.locator('.sy [data-a=syv][data-v=day]').click();
      assert.equal(await box.evaluate(e=>e.scrollTop),0);
      assert.equal(await h.locator('.sy-tl [data-e=os]').inputValue(),'15:00');
      assert.equal(await sh(p,'[data-planned-exit]'),'14:00');
      assert.equal((await view(p)).done,earned);
      await h.locator('.sy-low [data-a=rev]').click();
      assert.ok(await h.locator('.revp').isVisible());
      await h.locator('.revp [data-panel=reverse]').click();
      await h.locator('.sy-tb [data-a=set]').click();
      await h.locator('.set [data-a=wday][data-v="5"]').click();
      assert.equal(await h.locator('.set [data-a=wday][data-v="5"]').getAttribute('aria-pressed'),'true');
      await h.locator('.set [data-panel=settings]').click();
      assert.match(await sh(p,'.sy-sb .wsub'),/2 Kas – 7 Kas/);
      assert.equal(await h.locator('.sy-day').count(),6);
      await h.locator('.sy [data-a=syv][data-v=kum]').click();
      await options.click();
      await dayMenu.locator('[data-a=dreset]').click();
      assert.equal(await dayMenu.count(),0);
      assert.equal((await view(p)).W,45 * 3600000);
      assert.equal((await view(p)).done,earned);
    } finally { await p.ctx.close(); }
  });

  await test('Saydam puts today or the selected plan first, with the weekly forecast nearby', async () => {
    const p = await page(NOV3, {seed: seedFor(HANDOFF, {theme:'saydam'})});
    try {
      await p.evaluate(() => portal.open());
      await click(p); await ready(p);
      const h = p.locator('#mesai-host');
      assert.equal(await sh(p,'.sy-hero .hx .sy-k'),'Bugünkü çıkış');
      assert.equal(await sh(p,'.sy-hero .hx .sy-big'),'17:24');
      assert.equal(await sh(p,'.sy-low .sy-friday'),'Cuma: 18:19');
      assert.equal(await sh(p,'.sy-hero .earliest'),null);
      assert.match(await sh(p,'.sy-foot'),/Cum 18:19/);
      const earned = (await view(p)).done;
      await h.locator('.sy [data-a=min]').click();
      assert.equal(await sh(p,'.pocket-values .pkv:not(.f) b'),'17:24');
      assert.equal(await sh(p,'.pocket-values .pkv.f small'),'Cuma');
      assert.equal(await sh(p,'.pocket-values .pkv.f b'),'18:19');
      assert.ok(await h.locator('.pocket-values .pkv:not(.f) b').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
      await h.locator('.pocket-heading [data-a=cmpx]').click();
      await h.locator('.sy-day[data-v="4"]').click();
      const exit = h.locator('.sy-bar [data-e=e]');
      await exit.fill('17:00'); await exit.press('Enter');
      assert.equal(await sh(p,'[data-planned-exit]'),'17:00');
      assert.match(await sh(p,'.planned-hero [data-week-forecast]'),/46.*Cum 17:00/);
      assert.match(await sh(p,'.planned-hero .sy-daily-ref'),/9.*18:00/);
      await h.locator('.sy [data-a=syv][data-v=kum]').click();
      assert.equal(await sh(p,'.sy-kum [data-planned-exit]'),'17:00');
      assert.match(await sh(p,'.sy-kum [data-week-forecast]'),/46.*Cum 17:00/);
      assert.equal((await view(p)).done,earned);
      await p.evaluate(() => { window.__nowOverride = Date.UTC(2026, 10, 4, 8, 5); window.__mesai.poke(); });
      assert.match(await sh(p,'.sy-kday'),/Çarşamba 4 Kas/);
      assert.equal(await sh(p,'.sy-kum .sy-k'),'Bugün giriş yok');
      assert.equal(await sh(p,'.sy-kum .sy-big'),'—');
      assert.equal(await sh(p,'.sy-low .sy-friday'),'Cuma: 17:00');
    } finally { await p.ctx.close(); }
  });

  await test('Other themes share the Today and Friday hierarchy in all window sizes', async () => {
    const full = {
      cizelge: ['.side', '.side .sec'],
      sutunlar: ['.rp', '.rp .card2'],
      clock: ['.dial-copy', '.clock-forecast .forecast-block'],
      knight: ['.side', '.side .sec'],
      bozkir: ['.side', '.side .sec'],
      bozkira: ['.side', '.side .sec']
    };
    for (const [theme, [primary, secondary]] of Object.entries(full)) {
      const p = await page(NOV3, { seed: seedFor(HANDOFF, { theme }) });
      const h = p.locator('#mesai-host');
      try {
        await p.evaluate(() => portal.open({ period: '2026-11', person: '1001' }));
        await click(p); await ready(p);
        assert.match(await sh(p, primary), /Bugünkü çıkış17:24/, theme);
        assert.match(await sh(p, secondary), /Cuma18:19/, theme);
        assert.equal(await h.locator('.earliest').count(), 0, theme);
        const exit = h.locator('.ed [data-e=e]');
        await exit.fill('16:30'); await exit.press('Enter');
        assert.equal(await sh(p,'[data-planned-exit]'),'16:30',theme);
        assert.match(await sh(p, primary), /−53 dk/, theme);
        await h.locator('.hd [data-a=cmp]').click();
        assert.equal(await sh(p,'.cpt [data-planned-exit]'),'16:30',theme);
        assert.match(await sh(p,'.cpt .cst'),/Cuma/,theme);
        const question = h.locator('.cask [data-e=ask]');
        await question.fill('cuma izin'); await question.press('Enter');
        await until(p,async()=>/İzin kaydedildi/.test(await sh(p,'.cpt .cans')),3000,theme);
        assert.equal((await view(p)).rows[4].type,'izin',theme);
        await h.locator('.hd [data-a=min]').click();
        assert.equal(await sh(p,'.pocket-values .pkv:not(.f) b'),'16:30',theme);
        assert.equal(await sh(p,'.pocket-values .pkv.f small'),'Cuma',theme);
        assert.equal(await sh(p,'.pocket-values .pkv.f b'),'İzin',theme);
        assert.match(await sh(p,'.plan-pocket'),/−53 dk/,theme);
      } finally { await p.ctx.close(); }
    }
  });

  await test('Saydam labels a fully pinned shortfall as a weekly target in both views', async () => {
    const plan = {
      '2026-11-03': { e: 1020 }, '2026-11-04': { e: 1020 },
      '2026-11-05': { e: 1020 }, '2026-11-06': { e: 1020 }
    };
    const p = await page(NOV3, { vp: { width: 390, height: 520 }, seed: seedFor({ plan }, { theme: 'saydam', cmp: true }) });
    try {
      await p.evaluate(() => portal.open());
      await click(p); await ready(p);
      const h = p.locator('#mesai-host');
      const earned = (await view(p)).done;
      for (const mode of ['day', 'kum']) {
        await h.locator('.sy [data-a=syv][data-v=' + mode + ']').click();
        assert.equal(await sh(p,'[data-planned-exit]'),'17:00');
        assert.equal(await sh(p,'.planned-hero [data-week-forecast]'),'Haftalık hedef · 45 sa 2 sa 43 dk eksik');
        assert.doesNotMatch(await sh(p,'.sy-sb'),/Hafta biter/);
        if (mode === 'kum') assert.doesNotMatch(await sh(p,'.sy-knote'),/Son damla/);
      }
      assert.equal((await view(p)).done,earned);
      await h.locator('.sy [data-a=min]').click();
      assert.equal(await sh(p,'.pocket-values .pkv.f small'),'Cuma');
      assert.equal(await sh(p,'.pocket-values .pkv.f b'),'17:00');
      assert.match(await sh(p,'.plan-pocket'),/Hafta açığı: 2:43/);
      assert.ok(await h.locator('.pocket-values .pkv.f b').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    } finally { await p.ctx.close(); }
  });

  await test('a new user starts in Saydam', async () => {
    const p = await page(NOV3, { fresh: true }); await p.evaluate(() => portal.open()); await click(p); await ready(p);
    assert.equal(await p.evaluate(() => window.__mesai.state().S.ui.theme), 'saydam');
    await p.ctx.close();
  });

  await test('Saydam: sidebar days, exit on the day line, start/OOO steppers, hourglass, popovers, light only', async () => {
    const p = await page(NOV3, { seed: seedFor(HANDOFF, { theme: 'saydam', look: 'dark' }) }); await p.evaluate(() => portal.open()); await click(p); await ready(p);
    const q = s => p.evaluate(x => !!document.getElementById('mesai-host').shadowRoot.querySelector(x), s);
    assert.ok(await q('.w.TH-saydam.L-saydam .sy .sy-sb'), 'saydam window');
    assert.equal(await p.evaluate(() => document.getElementById('mesai-host').shadowRoot.querySelector('.w').dataset.dark), 'false', 'light only, even with dark chosen');
    assert.match(await sh(p, '.sy .lt'), /Salı 3 Kas/);
    // day line: a click at 19:00 sets Tuesday's exit
    const box = await p.evaluate(() => { const t = document.getElementById('mesai-host').shadowRoot.querySelector('.sy-trk[data-a="syt"]'), r = t.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, lo: +t.dataset.lo, span: +t.dataset.span }; });
    await p.mouse.click(box.x + (19 - box.lo) / box.span * box.w, box.y + box.h / 2);
    await until(p, async () => clk((await view(p)).rows[1].end) === '19:00', 3000, 'track 19:00');
    await p.focus(H + '.sy-trk[data-a="syt"]'); await p.keyboard.press('ArrowRight');
    await until(p, async () => clk((await view(p)).rows[1].end) === '19:05', 3000, 'arrow +5');
    // sidebar → Wednesday; Giriş stepper moves the planned start, Çıkış input sets the exit
    await p.click(H + '.sy-day[data-v="2"]'); assert.match(await sh(p, '.sy .lt'), /Çarşamba/);
    await p.fill(H + '.sy-bar [data-e="e"]', '19:00'); await p.press(H + '.sy-bar [data-e="e"]', 'Enter');
    await until(p, async () => clk((await view(p)).rows[2].end) === '19:00', 3000, 'wed 19:00');
    await p.click(H + '.sy-bar [data-a="nuds"][data-v="15"]');
    await until(p, async () => clk((await view(p)).rows[2].end) === '19:15', 3000, 'start +15 keeps the length');
    await p.click(H + '.sy-bar [data-a="ooo"][data-v="30"]');
    await until(p, async () => (await view(p)).W === 46.5 * 3600000, 3000, 'ooo');
    await p.click(H + '.sy-tl [data-a="dreset"]');
    await until(p, async () => (await view(p)).W === 46 * 3600000 && (await view(p)).rows[2].end !== null && clk((await view(p)).rows[2].end) !== '19:15', 3000, 'reset day');
    await p.click(H + '.sy-bar [data-a="type"][data-v="izin"]');
    await until(p, async () => (await view(p)).rows[2].type === 'izin', 3000, 'izin');
    assert.ok(await p.evaluate(() => document.getElementById('mesai-host').shadowRoot.querySelector('.sy-bar [data-e="s"]').disabled), 'leave day: times locked');
    await p.click(H + '.sy-day[data-v="4"]'); await p.fill(H + '.sy-bar [data-e="e"]', '17:15'); await p.press(H + '.sy-bar [data-e="e"]', 'Enter');
    await until(p, async () => clk((await view(p)).rows[4].end) === '17:15', 3000, 'friday planned');
    await p.click(H + '.sy-foot [data-a="wreset"]');
    await until(p, async () => clk((await view(p)).rows[4].end) !== '17:15', 3000, 'plan reset');
    assert.equal((await view(p)).rows[2].type, 'izin', 'resetting the plan keeps leave');
    assert.equal(await p.locator(H + '.sy-foot [data-a="wreset"]').count(), 0, 'nothing left to reset');
    await p.click(H + '.sy-day[data-v="2"]'); await p.click(H + '.sy-bar [data-a="type"][data-v="ofis"]');
    // hourglass: bands select days
    await p.click(H + '.sy-tb [data-a="syv"][data-v="kum"]'); assert.ok(await q('.sy-kum svg .band'), 'hourglass bands');
    await p.click(H + '.sy-kum .band[data-v="0"]'); assert.equal(await p.evaluate(() => window.__mesai.state().st.sel), 0);
    assert.equal(await p.evaluate(() => window.__mesai.state().S.ui.syv), 'kum', 'view remembered');
    // popovers open from their buttons and Escape closes them
    for (const [btn, sel] of [['hist', '.sy .hist'], ['themes', '.sy .theme-panel'], ['set', '.sy .set'], ['rev', '.sy .revp'], ['askOpen', '.sy-askpop']]) {
      await p.click(H + `.sy [data-a="${btn}"]`); assert.ok(await q(sel), btn + ' opens');
      await p.keyboard.press('Escape'); await until(p, async () => !(await q(sel)), 2000, btn + ' closes');
    }
    await p.click(H + '.sy [data-a="themes"]'); assert.match(await sh(p, '.theme-panel'), /yalnız açık/);
    await p.keyboard.press('Escape');
    await p.click(H + '.sy [data-a="askOpen"]'); await p.fill(H + '.sy-askpop [data-e="ask"]', 'cuma 16:00’da çıkmak istiyorum'); await p.press(H + '.sy-askpop [data-e="ask"]', 'Enter');
    await until(p, () => q('.sy-askpop [data-a="askApply"]'), 3000, 'ask answer');
    // traffic lights: compact and pocket keep the glass skin
    await p.keyboard.press('Escape');
    await p.click(H + '.sy .lights [data-a="cmp"]'); await until(p, () => q('.w.TH-saydam.T-compact .sy .sy-mini'), 3000, 'compact keeps Gün/Kum saati');
    await p.click(H + '[data-a="cmpx"]'); await until(p, () => q('.sy'), 3000, 'back to full');
    await p.click(H + '.sy .lights [data-a="min"]'); await until(p, () => q('.w.TH-saydam.T-pocket .pk'), 3000, 'pocket');
    await p.screenshot({ path: path.join(SHOTS, 'saydam.png') });
    await p.ctx.close();
  });

  await test('history lists saved weeks and opens one', async () => {
    const p = await page(NOV3, { seed: seedFor({ types: { '2026-10-29': 'tatil' } }) });
    await p.evaluate(() => portal.open({ keepPerson: true })); await click(p); await ready(p);
    await p.evaluate(() => { const s = document.querySelector('#Donem_Id'); s.value = '2026-10'; s.dispatchEvent(new Event('change')); });
    await until(p, async () => (await st(p)).period === '2026-10' && (await st(p)).code === 'ready', 8000, 'oct');
    await p.click(H + '.hd [data-a="hist"]');
    const h = await sh(p, '.hist');
    assert.match(h, /26 Eki – 30 Eki/); assert.match(h, /47:00 \/ 45/);
    await p.click(H + '.hrow');
    await until(p, async () => !(await sh(p, '.hist')), 3000, 'opened week');
    await p.ctx.close();
  });

  await test('settings: 09–16 preset and a 40 h week', async () => {
    const p = await page(NOV3, { seed: seedFor(HANDOFF) }); await p.evaluate(() => portal.open()); await click(p); await ready(p);
    await p.click(H + '.hd [data-a="set"]');
    await p.click(H + '.set [data-a="core"][data-s="09:00"]');
    await p.fill(H + '.set [data-c="W"]', '40'); await p.press(H + '.set [data-c="W"]', 'Enter');
    await until(p, async () => /40 \+ OOO 1:00 = 41 sa/.test(await sh(p, '.strip')), 3000, 'W 40');
    assert.match(await sh(p, '.strip'), /09:00–16:00/);
    await p.ctx.close();
  });

  await test('portal styles do not leak; narrow window stays on screen', async () => {
    const p = await page(NOV3, { vp: { width: 820, height: 640 } }); await p.evaluate(() => portal.open()); await click(p); await ready(p);
    const r = await p.evaluate(() => { const b = document.getElementById('mesai-host').shadowRoot.querySelector('.w').getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom, innerWidth]; });
    assert.ok(r[0] >= 0 && r[2] <= r[4], JSON.stringify(r));
    const f = await p.evaluate(() => getComputedStyle(document.getElementById('mesai-host').shadowRoot.querySelector('.big')).fontFamily);
    assert.ok(!/Tahoma/.test(f), f);
    await p.ctx.close();
  });

  await test('day rollover while open; collapse, expand, close', async () => {
    const p = await page(); await p.evaluate(() => portal.open()); await click(p); await ready(p);
    await p.evaluate(() => { window.__nowOverride = Date.UTC(2026, 10, 4, 8, 5); window.__mesai.poke(); });
    await until(p, async () => (await p.evaluate(() => window.__mesai.state().st.v.today.key)) === '2026-11-04', 4000, 'rollover');
    // minimize = Cep (pocket) in every theme; expand restores the previous size
    const w0 = await p.evaluate(() => document.getElementById('mesai-host').shadowRoot.querySelector('.w').getBoundingClientRect().width);
    await p.click(H + '.hd [data-a="min"]');
    await until(p, async () => (await p.evaluate(() => document.getElementById('mesai-host').shadowRoot.querySelector('.w').className)).includes('T-pocket'), 2000, 'pocket');
    assert.match(await sh(p, '.pk'), /Mesai/);
    await p.click(H + '.pk [data-a="cmpx"]');
    await until(p, async () => Math.round(await p.evaluate(() => document.getElementById('mesai-host').shadowRoot.querySelector('.w').getBoundingClientRect().width)) === Math.round(w0), 2000, 'restored');
    await p.click(H + '.hd [data-a="close"]');
    assert.equal(await p.evaluate(() => !!document.getElementById('mesai-host') || !!window.__mesai), false);
    await p.ctx.close();
  });

  const ask = async (p, q) => { await p.fill(H + '[data-e="ask"]', q); await p.press(H + '[data-e="ask"]', 'Enter'); await p.waitForTimeout(150); };
  const cls = p => p.evaluate(() => document.getElementById('mesai-host').shadowRoot.querySelector('.w').className);
  const box = p => p.evaluate(() => { const r = document.getElementById('mesai-host').shadowRoot.querySelector('.w').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right, b: r.bottom }; });

  await test('Sor v2: "her gün 10 saat yapsam cuma 8 de geldiğimde kaçta çıkarım" → 15:19 + apply', async () => {
    const p = await page(NOV3, { seed: seedFor(HANDOFF, { theme: 'cizelge', ask: true }) }); await p.evaluate(() => portal.open()); await click(p); await ready(p);
    await ask(p, 'her gün 10 saat yapsam cuma 8 de geldiğimde kaçta çıkarım');
    const a = await sh(p, '.ans');
    assert.match(a, /Cuma 08:00 gelirsen/); assert.match(a, /15:19/); assert.match(a, /Takım saatin 10:00–16:00/); assert.match(a, /Anladığım/);
    assert.match(a, /Sal · 10 sa 00 dk/); assert.match(a, /Çar · 10 sa 00 dk/); assert.match(a, /Cum · 08:00 giriş/);
    await p.click(H + '[data-a="askApply"]');
    await until(p, async () => { const v = await view(p); return clk(v.rows[2].end) === '19:00'; }, 3000, 'applied 10h Wed');
    await ask(p, 'cuma 14te çıkmak için her gün kaç saat kalmalıyım');
    assert.match(await sh(p,'.ans'),/Takım saatin 10:00–16:00/);assert.match(await sh(p,'.ans'),/Önizleme/);assert.equal(await p.evaluate(()=>window.__mesai.state().st.ask.res.W),46*3600000);assert.ok(await p.locator(H+'[data-a="askApply"]').count());assert.equal(await p.locator(H+'[data-a="oooYes"]').count(),0);
    await ask(p, 'bu hafta kaç saat yaptım'); assert.match(await sh(p, '.ans'), /Bu hafta çalışılan/);
    await ask(p, 'kaç saat fazlam var'); assert.match(await sh(p, '.ans'), /\+0:41/);
    await ask(p, 'perşembe 15te çıkmak istiyorum kaçta gelmeliyim');assert.match(await sh(p,'.ans'),/Takım saatin 10:00–16:00/);
    await ask(p, 'if I work 10 hours every day and come in at 8 on Friday when can I leave');
    assert.match(await sh(p, '.ans'), /15:19/);
    await p.ctx.close();
  });

  await test('portal row ends at the first exit (real 3 Kas case): list counted, warning + choice shown', async () => {
    const DB2 = { '1001': { '2026-11': [wk('2026-11-02', [['08:05:29', 'G'], ['12:02:00', 'Ç'], ['12:58:39', 'G'], ['17:46:10', 'Ç']]),
      wk('2026-11-03', [['08:23:07', 'G'], ['11:56:54', 'Ç'], ['13:22:37', 'G'], ['17:38:02', 'Ç']], { officialLast: '11:56:54' }), wk('2026-11-04', [['07:09:16', 'G']], { today: true })] } };
    const p = await page(Date.UTC(2026, 10, 4, 10, 0)); await p.evaluate(db => { portal.setDB(db); portal.open(); }, DB2); await click(p); await ready(p);
    const v = await view(p); assert.equal(Math.floor(v.rows[1].plan / 60000), 554);
    assert.match(await sh(p, '.notes'), /Sal 3: portal 3:3\d · liste 9:14/);
    await p.click(H + '.notes [data-a="sel"][data-v="1"]');
    assert.match(await sh(p, '.ed'), /portal 3:3\d sayıyor \(08:23–11:56\), giriş-çıkış listesi 9:14 \(08:23–17:38\)/);
    assert.match(await sh(p, '.ed'), /Portal günü 11:56’da kapatmış, 13:22’deki tekrar girişten sonrasını saymamış/);
    assert.match(await sh(p, '.ed'), /ARGE’den Salı 3 Kas için düzeltme iste/);
    const b = await box(p); await p.screenshot({ path: path.join(SHOTS, 'v31-mismatch.png'), clip: { x: b.x - 12, y: b.y - 12, width: b.w + 24, height: Math.min(b.h, 880 - b.y) + 24 } });
    await p.click(H + '.ed [data-a="pick"][data-v="portal"]');
    await until(p, async () => Math.floor((await view(p)).rows[1].plan / 60000) >= 213 && Math.floor((await view(p)).rows[1].plan / 60000) <= 214, 2000, 'portal figure');
    await p.ctx.close();
  });

  await test('saved "Soru odaklı" and "Bilet" settings move to Çizelge (Sor panel kept open for Soru odaklı)', async () => {
    for (const [old, ask] of [['sor', true], ['bilet', false]]) {
      const p = await page(NOV3, { seed: seedFor(HANDOFF, { theme: old }) }); await p.evaluate(() => portal.open()); await click(p); await ready(p);
      const ui = await p.evaluate(() => window.__mesai.state().S.ui);
      assert.equal(ui.theme, 'cizelge', old); assert.equal(!!ui.ask, ask, old + ' ask');
      assert.ok((await cls(p)).includes('L-cizelge'));
      await p.ctx.close();
    }
  });

  await test('compact: one click in, one click out; questions still work', async () => {
    const p = await page(NOV3, { seed: seedFor(HANDOFF) }); await p.evaluate(() => portal.open()); await click(p); await ready(p);
    const b0 = await box(p);
    await p.click(H + '.hd [data-a="cmp"]');
    await until(p, async () => (await cls(p)).includes('T-compact'), 2000, 'compact');
    await p.waitForTimeout(250);
    const b1 = await box(p); assert.equal(Math.round(b1.w), 340); assert.ok(Math.abs(b1.r - b0.r) < 2, 'right edge kept');
    assert.match(await sh(p, '.cpt'), /Bugünkü çıkış/); assert.match(await sh(p, '.cpt'), /17:24/);
    await p.screenshot({ path: path.join(SHOTS, 'v31-compact.png'), clip: { x: b1.x - 14, y: b1.y - 14, width: b1.w + 28, height: b1.h + 28 } });
    await ask(p, 'yarın izinliyim cuma kaçta çıkarım');
    assert.match(await sh(p, '.cpt'), /Cuma çıkış/);
    await p.screenshot({ path: path.join(SHOTS, 'v31-compact-ask.png'), clip: await p.evaluate(() => { const r = document.getElementById('mesai-host').shadowRoot.querySelector('.w').getBoundingClientRect(); return { x: r.x - 14, y: r.y - 14, width: r.width + 28, height: r.height + 28 }; }) });
    await p.click(H + '[data-a="askClear"]');
    await p.click(H + '.hd [data-a="cmpx"]');
    await until(p, async () => (await cls(p)).includes('T-wide'), 2000, 'wide again');
    await p.waitForTimeout(250);
    assert.equal(Math.round((await box(p)).w), Math.round(b0.w));
    // Reload while a user change is still waiting to write.
    await p.evaluate(() => navigator.locks.request('mesai.v3', () => 0));
    await p.evaluate(() => new Promise(acquired => {
      navigator.locks.request('mesai.v3', () => { acquired(); return new Promise(() => {}); });
    }));
    await p.click(H + '.hd [data-a="cmp"]');
    await until(p, async () => (await cls(p)).includes('T-compact'), 2000, 'compact again');
    assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('mesai.v3')).ui.cmp), false);
    await p.reload(); await p.evaluate(([db]) => { portal.setDB(db); portal.setDelay(200); portal.open(); }, [DB]); await click(p);
    await until(p, async () => (await st(p))?.code === 'ready', 10000, 'portal ready in compact mode');
    await until(p, () => p.evaluate(() => JSON.parse(localStorage.getItem('mesai.v3')).ui.cmp), 4000, 'compact saved after reload');
    await until(p, async () => (await cls(p).catch(() => '')).includes('T-compact'), 4000, 'compact after reload ' + await p.evaluate(() => localStorage.getItem('mesai.v3').slice(0, 300)));
    await p.ctx.close();
  });

  await test('resize snaps to Geniş / Kompakt / Cep only; old free sizes migrate', async () => {
    let p = await page(NOV3, { seed: seedFor(HANDOFF) }); await p.evaluate(() => portal.open()); await click(p); await ready(p);
    const b0 = await box(p);
    const hp = await p.evaluate(() => { const r = document.getElementById('mesai-host').shadowRoot.querySelector('.rz-l').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await p.mouse.move(hp.x, hp.y); await p.mouse.down();
    const widths = new Set();
    for (let dx = 0; dx <= b0.w - 200; dx += 40) { await p.mouse.move(hp.x + dx, hp.y); widths.add(Math.round((await box(p)).w)); }
    assert.deepEqual([...widths].sort((a, b) => a - b), [220, 340, Math.round(b0.w)], 'only three widths while dragging: ' + [...widths]);
    assert.match(await sh(p, '.rzl'), /^Cep$/);
    await p.mouse.up();
    await until(p, async () => (await cls(p)).includes('T-pocket'), 2000, 'pocket');
    const b1 = await box(p); assert.equal(Math.round(b1.w), 220); assert.ok(Math.abs(b1.r - b0.r) < 2);
    assert.match(await sh(p, '.pk'), /17:24/);
    { const tx = await sh(p, '.w'); assert.ok(!/Mesai v.*Mesai v/s.test(tx), 'version shown once in the pocket: ' + tx); }
    await p.screenshot({ path: path.join(SHOTS, 'v31-pocket.png'), clip: { x: b1.x - 14, y: b1.y - 14, width: b1.w + 28, height: b1.h + 28 } });
    // keyboard on the corner handle steps between sizes; double-click goes back to Geniş
    await p.click(H + '[data-a="cmpx"]'); await until(p, async () => (await cls(p)).includes('T-wide'), 2000, 'wide');
    await p.focus(H + '.rz-br'); await p.keyboard.press('ArrowLeft');
    await until(p, async () => (await cls(p)).includes('T-compact'), 2000, 'arrow → compact');
    assert.match(await sh(p, '.cwk'), /9:41/, 'compact day boxes show hours');
    await p.dblclick(H + '.rz-br');
    await until(p, async () => (await cls(p)).includes('T-wide') && !(await cls(p)).includes('fixh'), 2000, 'reset');
    await p.ctx.close();
    // a width saved by 3.2 (free resizing) lands on the nearest size, never a squeezed layout
    for (const [w, want] of [[600, 'T-compact'], [900, 'T-wide'], [250, 'T-pocket']]) {
      p = await page(NOV3, { seed: seedFor(HANDOFF, { w, h: 500 }) }); await p.evaluate(() => portal.open()); await click(p); await until(p, async () => (await st(p))?.code === 'ready', 10000, 'ready ' + w);
      assert.ok((await cls(p)).includes(want), w + ' → ' + want + ' got ' + await cls(p));
      await p.ctx.close();
    }
  });

  await test('holidays: 28–29 Ekim count as 9 h; can be switched off', async () => {
    const OCT27 = Date.UTC(2026, 9, 27, 10, 0);
    const p = await page(OCT27); await p.evaluate(() => portal.open()); await click(p); await ready(p);
    await until(p, async () => (await view(p)).rows[3].type === 'tatil', 4000, 'holiday');
    const v = await view(p); assert.equal(v.rows[2].type, 'tatil'); assert.equal(v.rows[3].type, 'tatil');
    assert.match(await sh(p, '.tl'), /Cumhuriyet Bayramı/);
    await p.click(H + '.hd [data-a="set"]'); await p.click(H + '.set [data-a="holT"][data-v="0"]');
    await until(p, async () => (await view(p)).rows[3].type === 'ofis', 2000, 'off');
    await p.click(H + '.set [data-a="holT"][data-v="1"]');
    // a holiday you actually work: mark as office
    await p.click(H + '.tr[data-v="3"]').catch(() => 0);
    await p.ctx.close();
  });

  await test('Google Calendar .ics: leave + OOO picked up locally after confirmation', async () => {
    const p = await page(NOV3, { seed: seedFor({}) }); await p.evaluate(() => portal.open()); await click(p); await ready(p);
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20261105', 'DTEND;VALUE=DATE:20261106', 'SUMMARY:Yıllık izin', 'END:VEVENT',
      'BEGIN:VEVENT', 'DTSTART:20261106T110000Z', 'DTEND:20261106T130000Z', 'SUMMARY:Out of office', 'END:VEVENT',
      'BEGIN:VEVENT', 'DTSTART:20261104T070000Z', 'DTEND:20261104T073000Z', 'SUMMARY:Team sync', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    await p.click(H + '.hd [data-a="set"]');
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click(H + '.set [data-a="ics"]')]);
    await fc.setFiles({ name: 'takvim.ics', mimeType: 'text/calendar', buffer: Buffer.from(ics) });
    await until(p, async () => /Takvimden bulunanlar/.test(await sh(p, '.imp') || ''), 3000, 'preview');
    const t = await sh(p, '.imp'); assert.match(t, /İzin/); assert.match(t, /OOO 14:00–16:00/); assert.ok(!/Team sync/.test(t));
    await p.click(H + '[data-a="impApply"]');
    await until(p, async () => (await view(p)).rows[3].type === 'izin', 2000, 'applied');
    assert.equal((await p.evaluate(() => window.__mesai.state().S.ppl['1001'].ooo['2026-11-06'])).m, 120);
    await p.ctx.close();
  });

  if (!process.env.ONLY) for (const [name, th, scheme] of [['cizelge', 'cizelge', 'light'], ['cizelge-dark', 'cizelge', 'dark'], ['sutunlar', 'sutunlar', 'light'], ['sutunlar-ask', 'sutunlar', 'dark', true], ['knight', 'knight', 'light'], ['knight-dark', 'knight', 'dark'], ['clock', 'clock', 'dark'], ['clock-light', 'clock', 'light']]) {
    const askOn = name === 'sutunlar-ask';
    const p = await page(NOV3, { scheme, seed: seedFor(HANDOFF, { theme: th, ask: askOn }) }); await p.evaluate(() => portal.open()); await click(p); await ready(p);
    await p.waitForTimeout(400);
    const box = await p.evaluate(() => { const r = document.getElementById('mesai-host').shadowRoot.querySelector('.w').getBoundingClientRect(); return { x: r.x - 14, y: r.y - 14, width: r.width + 28, height: r.height + 28 }; });
    await p.screenshot({ path: path.join(SHOTS, 'final-' + name + '.png'), clip: box });
    await p.ctx.close();
  }
  await test('Turkish Sor: spaced clocks and durations retain different meanings',async()=>{
    const p=await page(NOV3,{seed:seedFor(HANDOFF)});await p.evaluate(()=>portal.open());await click(p);await ready(p);await p.click(H+'[data-a="askOpen"]');
    const ask=async q=>{await p.fill(H+'[data-e="ask"]',q);await p.press(H+'[data-e="ask"]','Enter');};
    await ask('yarın 9 30da gelirsem');assert.match(await sh(p,'.ans'),/09:30/);
    await ask('her gün 9 30 saat yaparsam cuma kaçta çıkarım');assert.equal(await p.evaluate(()=>window.__mesai.state().st.ask.sc.frames[0].len),570);assert.match(await sh(p,'.ans'),/9 sa 30 dk/);
    await ask('bugun kacta mesai bitiyo');assert.match(await sh(p,'.ans'),/9 saat/);await p.ctx.close();
  });
  await test('Turkish Sor: explicit morning clock and saved arrival agree with the plan', async () => {
    const p = await page(NOV3, { seed: seedFor({ plan: { '2026-11-06': { s: 480 } } }) });
    try {
      await p.evaluate(() => portal.open());
      await click(p); await ready(p);
      await p.click(H + '[data-a=askOpen]');
      const ask = async q => {
        const field = p.locator(H + '[data-e=ask]');
        await field.fill(q); await field.press('Enter');
      };
      const earned = (await view(p)).done;
      await ask('bugün 10:00 da çıksam kaç saat olur');
      assert.match(await sh(p, '.ans'), /10:00/);
      assert.equal(await p.locator(H + '[data-a=askApply]').count(), 0);
      await ask('cuma 17:00 de çıksam kaç saat olur');
      assert.match(await sh(p, '.ans'), /9:00/);
      await p.click(H + '[data-a=askApply]');
      assert.equal((await view(p)).rows[4].end, Date.UTC(2026, 10, 6, 17));
      assert.equal((await view(p)).rows[4].plan, 9 * 3600000);
      assert.equal((await view(p)).done, earned);
      if (!(await p.locator(H + '[data-e=ask]').isVisible())) await p.click(H + '[data-a=askOpen]');
      await ask('cuma 1 saat OOO alırsam 45 saati doldurur muyum?');
      const proposal = await p.evaluate(() => __mesai.state().st.ask.res.store);
      assert.equal(proposal.plan['2026-11-06'].s, 480);
      assert.equal(proposal.plan['2026-11-06'].e, 1020);
      assert.equal(proposal.ooo['2026-11-06'].m, 60);
      await p.click(H + '[data-a=askApply]');
      assert.equal((await view(p)).W, 46 * 3600000);
      assert.equal((await view(p)).rows[4].end, Date.UTC(2026, 10, 6, 17));
      assert.equal((await view(p)).done, earned);
    } finally { await p.ctx.close(); }
  });
  await test('Turkish Sor: 14:00 what-if stays exact, core is a note, OOO unchanged, apply and undo',async()=>{
    const p=await page(NOV3,{seed:seedFor(HANDOFF)});await p.evaluate(()=>portal.open());await click(p);await ready(p);await p.click(H+'[data-a="askOpen"]');
    await p.fill(H+'[data-e="ask"]','bugün 14te çıksam kaç saat olur');await p.press(H+'[data-e="ask"]','Enter');
    assert.match(await sh(p,'.ans'),/14:00/);assert.match(await sh(p,'.ans'),/aklında olsun/);assert.equal(await p.locator(H+'[data-a="oooYes"]').count(),0);
    assert.equal(await p.evaluate(()=>window.__mesai.state().st.ask.res.W),46*3600000);
    await p.screenshot({path:path.join(SHOTS,'turkish-core-note.png')});
    await p.click(H+'[data-a="askApply"]');assert.equal(clk((await view(p)).rows[1].end),'14:00');assert.equal((await view(p)).W,46*3600000);
    await p.click(H+'[data-a="undo"]');assert.equal(clk((await view(p)).rows[1].end),'17:24');await p.ctx.close();
  });
  await test('Turkish Sor: a bare 9 30 asks a clarification without an Apply button',async()=>{
    const p=await page(NOV3,{seed:seedFor(HANDOFF)});await p.evaluate(()=>portal.open());await click(p);await ready(p);await p.click(H+'[data-a="askOpen"]');await p.fill(H+'[data-e="ask"]','9 30');await p.press(H+'[data-e="ask"]','Enter');
    assert.match(await sh(p,'.ans'),/Giriş saati mi, süre mi/);assert.equal(await p.locator(H+'[data-a="askApply"]').count(),0);await p.ctx.close();
  });
  await test('Turkish Sor: an earlier hypothetical exit does not rewrite attendance',async()=>{
    const p=await page(NOV3,{seed:seedFor(HANDOFF)});await p.evaluate(()=>portal.open());await click(p);await ready(p);await p.click(H+'[data-a="askOpen"]');await p.fill(H+'[data-e="ask"]','bugün 12de çıksaydım kaç saat olur');await p.press(H+'[data-e="ask"]','Enter');
    assert.match(await sh(p,'.ans'),/12:00/);assert.equal(await p.locator(H+'[data-a="askApply"]').count(),0);assert.equal(await p.evaluate(()=>window.__mesai.state().S.ppl['1001'].plan['2026-11-03']),undefined);await p.ctx.close();
  });
  await test('Turkish Sor: explicit 02:30 remains next-day in both preview and applied plan',async()=>{
    const p=await page(NOV3,{seed:seedFor(HANDOFF)});await p.evaluate(()=>portal.open());await click(p);await ready(p);await p.click(H+'[data-a="askOpen"]');await p.fill(H+'[data-e="ask"]','bugün 02:30 da çıksam kaç saat olur');await p.press(H+'[data-e="ask"]','Enter');
    const end=await p.evaluate(()=>window.__mesai.state().st.ask.res.end);assert.equal(end,Date.UTC(2026,10,4,2,30));await p.click(H+'[data-a="askApply"]');assert.equal((await view(p)).rows[1].end,end);await p.ctx.close();
  });
  // Observe real decoded buffers and source starts without replacing the browser's decoder.
  async function soundClick(p,selector){
    const el=p.locator(H+selector).last();
    // macOS headless WebKit can deliver pointer coordinates outside its viewport.
    // Use real keyboard activation there; Chrome/Firefox retain normal pointer checks.
    if(browser.browserType().name()==='webkit'){await el.focus();await el.press('Space');}
    else await el.click();
  }
  async function watchSounds(p){await p.evaluate(()=>{
    window.__soundStarts=[];
    const AC=window.AudioContext||window.webkitAudioContext,original=AC.prototype.createBufferSource;
    AC.prototype.createBufferSource=function(){const src=original.call(this),start=src.start;src.start=function(...args){window.__soundStarts.push(src.buffer.duration);return start.apply(src,args);};return src;};
  });}
  async function enableSounds(p){await soundClick(p,'[data-a="set"]');await soundClick(p,'[data-e="sound"]');await until(p,async()=>await p.evaluate(()=>window.__soundStarts.length===1),5000,'opt-in sample');}
  await test('Milestone audio: opt-in, all three decode, volume and settings survive reopen',async()=>{
    const p=await page(NOV3,{seed:seedFor({})});await watchSounds(p);await p.evaluate(()=>portal.open());await click(p);await ready(p);
    assert.equal(await p.evaluate(()=>!!window.__mesai.state().S.ui.sound),false);assert.deepEqual(await p.evaluate(()=>window.__soundStarts),[]);
    await enableSounds(p);
    assert.equal(await p.locator(H+'[data-e="soundLead"]').inputValue(),'10');
    assert.equal(await p.locator(H+'[data-e="soundVolume"]').inputValue(),'0.35');
    for(const [name,min,max] of [['day',1.5,1.9],['week',2.7,3.1],['near',2.2,2.6]]){
      const n=await p.evaluate(()=>window.__soundStarts.length);await soundClick(p,'[data-a="soundTry"][data-v="'+name+'"]');await until(p,async()=>await p.evaluate(n=>window.__soundStarts.length===n+1,n),5000,name+' decode');
      const dur=await p.evaluate(()=>window.__soundStarts.at(-1));assert.ok(dur>min&&dur<max,name+' actual decoded duration '+dur);
    }
    await p.locator(H+'[data-e="soundVolume"]').fill('0.2');await p.locator(H+'[data-e="soundLead"]').selectOption('5');
    assert.ok(await p.locator(H+'[data-e="sound"]').isVisible(),'settings remain open');
    await p.evaluate(()=>window.__mesai.close());await click(p);await ready(p);
    const ui=await p.evaluate(()=>window.__mesai.state().S.ui);assert.equal(ui.sound,true);assert.equal(ui.soundVolume,.2);assert.equal(ui.soundLead,5);await p.ctx.close();
  });
  await test('Milestone audio: heads-up and daily crossing happen once; no replay after reopen',async()=>{
    const start=Date.UTC(2026,10,3,17,13,6),p=await page(start,{seed:seedFor({})});await watchSounds(p);await p.evaluate(()=>portal.open());await click(p);await ready(p);await enableSounds(p);await p.waitForTimeout(1100);
    await p.evaluate(n=>window.__nowOverride=n,start+2000);await until(p,async()=>await p.evaluate(()=>window.__soundStarts.length===2),5000,'heads-up');
    // Approach, then cross the daily milestone without an artificial long sleep.
    const edge=Date.UTC(2026,10,3,17,23,6);await p.evaluate(n=>window.__nowOverride=n,edge);await p.waitForTimeout(1200);const before=await p.evaluate(()=>window.__soundStarts.length);
    await p.evaluate(n=>window.__nowOverride=n,edge+2000);await until(p,async()=>await p.evaluate(n=>window.__soundStarts.length===n+1,before),5000,'daily goal');
    assert.ok((await p.evaluate(()=>window.__soundStarts.at(-1)))<2,'daily sound');
    await p.waitForTimeout(1200);assert.equal(await p.evaluate(()=>window.__soundStarts.length),before+1);
    await p.evaluate(()=>window.__mesai.close());await click(p);await ready(p);await p.waitForTimeout(1200);assert.equal(await p.evaluate(()=>window.__soundStarts.length),before+1);await p.ctx.close();
  });
  await test('Milestone audio: simultaneous daily and weekly goal, two tabs, one weekly playback',async()=>{
    const start=Date.UTC(2026,10,3,17,23,6),seed=seedFor({});seed.cfg={W:18+41/60};
    const p=await page(start,{seed});await watchSounds(p);await p.evaluate(()=>portal.open());await click(p);await ready(p);await enableSounds(p);
    const q=await page(start,{ctx:p.ctx});await watchSounds(q);await q.evaluate(()=>portal.open());await click(q);await ready(q);await soundClick(q,'[data-a="set"]');await soundClick(q,'[data-a="soundTry"][data-v="near"]');await until(q,async()=>await q.evaluate(()=>window.__soundStarts.length===1));
    await p.waitForTimeout(1100);for(const tab of [p,q])await tab.evaluate(n=>window.__nowOverride=n,start+2000);
    await until(p,async()=>await p.evaluate(()=>window.__soundStarts.length)+await q.evaluate(()=>window.__soundStarts.length)===3,7000,'single cross-tab alert');
    await p.waitForTimeout(1200);const starts=[...await p.evaluate(()=>window.__soundStarts.slice(1)),...await q.evaluate(()=>window.__soundStarts.slice(1))];assert.equal(starts.length,1);assert.ok(starts[0]>2.7,'weekly wins');
    assert.equal(await p.evaluate(()=>Object.keys(JSON.parse(localStorage.getItem('mesai.alerts.v1'))).filter(k=>k.endsWith(':done')).length),2);await p.ctx.close();
  });
  await test('Milestone audio: blocked playback is recoverable and does not break controls',async()=>{
    const p=await page(NOV3,{seed:seedFor({})});await watchSounds(p);await p.evaluate(()=>{portal.open();const AC=window.AudioContext||window.webkitAudioContext;window.__realResume=AC.prototype.resume;AC.prototype.resume=()=>Promise.reject(new Error('blocked'));});await click(p);await ready(p);await soundClick(p,'[data-a="set"]');await soundClick(p,'[data-e="sound"]');
    await until(p,async()=>/Dinle’ye bas/.test(await sh(p,'.set')));await p.evaluate(()=>{(window.AudioContext||window.webkitAudioContext).prototype.resume=window.__realResume;});
    await soundClick(p,'[data-a="soundTry"][data-v="day"]');await until(p,async()=>await p.evaluate(()=>window.__soundStarts.length===1));assert.ok(await p.locator(H+'[data-c="W"]').isVisible());await p.ctx.close();
  });
  await test('Milestone audio: shared controls work in Saydam, Knight and both Bozkır layouts',async()=>{
    const p=await page(NOV3,{seed:seedFor({}, {theme:'saydam'})});await watchSounds(p);await p.evaluate(()=>portal.open());await click(p);await ready(p);await enableSounds(p);
    for(const theme of ['saydam','knight','bozkir','bozkira']){
      await p.evaluate(theme=>{window.__mesai.state().S.ui.theme=theme;window.__mesai.poke();},theme);
      if(!await p.locator(H+'[data-e="sound"]').isVisible())await soundClick(p,'[data-a="set"]');
      assert.equal(await p.locator(H+'[data-e="sound"]').isChecked(),true);assert.equal(await p.locator(H+'[data-a="soundTry"]').count(),3);
      const count=await p.evaluate(()=>window.__soundStarts.length);await soundClick(p,'[data-a="soundTry"][data-v="day"]');await until(p,async()=>await p.evaluate(n=>window.__soundStarts.length===n+1,count));
      await p.screenshot({path:path.join(SHOTS,'milestone-settings-'+theme+'.png')});
    }
    await p.ctx.close();
  });
  await require('./resilience.browser')({test,page,click,ready,until,H,sh,seedFor,DB,NOV3,BUNDLE,fs,path,SHOTS});
  await browser.close();
  server.close();
  console.log(`\n${pass} browser checks passed${errors.length ? ', page errors: ' + errors.length : ''}`);
})();
