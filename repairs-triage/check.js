// Headless check: plays every sample scenario from the dropdown, drives typed reports, and edits the admin pages.
// No errors, no sideways scrolling, no internals on screen, wording rules, pacing. Run: node check.js [shotsDir]
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const shots = process.argv[2]; if (shots) fs.mkdirSync(shots, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const srv = http.createServer((q, r) => { let f = q.url.split('?')[0]; if (f === '/') f = '/index.html';
  fs.readFile(path.join(__dirname, f), (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'text/plain' }); r.end(b); }); });
const BANNED = [/seamless/i, /\bsimply\b/i, /leverage/i, /\butili[sz]e/i, /oops/i, /please note/i, /—/, /NaN|undefined|\bnull\b|\[object/, /\btenants?\b/i, /landlord/i, /\btiles?\b/i];
// Internals that must never show in the portal or the work order.
const INTERNAL = /guardrail|disambiguat|confidence|model call|\b(pass|fail)(es)?\b(?! it)|turn \d|scripted|platform default|client question|\b[PE][1-5]\b|prompt|escalat|under the hood|keyword|expected|actual/i;
const STEPS = /\b(Describe|Interpret|Confirm|Raise)\b/; // step names, as labels
let fails = 0; const t = (label, ok, info) => { console.log((ok ? 'PASS ' : 'FAIL ') + label + (ok || info === undefined ? '' : ' :: ' + info)); if (!ok) fails++; };
(async () => {
  await new Promise(ok => srv.listen(0, ok)); const base = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(); const ctx = await b.newContext();
  async function open(file, width, height) {
    const p = await ctx.newPage(); await p.setViewportSize({ width, height }); p.errs = [];
    p.on('pageerror', e => p.errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/fonts\.g|api\/triage|404/.test(m.text()) && p.errs.push(m.text()));
    await p.goto(base + file); await p.waitForSelector('body[data-ready="1"]'); return p;
  }
  const screenText = p => p.evaluate(() => [...document.querySelectorAll('body > :not(.demobar):not(script)')].map(e => e.innerText).join(' ') + ' ' + [...document.querySelectorAll('main textarea, main input')].map(e => e.value).join(' '));
  const words = async (p, where) => { const txt = await screenText(p); const bad = BANNED.filter(r => r.test(txt)); t(`wording: ${where}`, !bad.length, bad.join(', ')); };
  const noInternals = async (p, where) => { const txt = await screenText(p), m = txt.match(INTERNAL) || txt.match(STEPS); t(`no internals on screen: ${where}`, !m, m && m[0]); };
  const noScroll = async (p, where) => t(`no sideways scrolling: ${where}`, await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  const shot = async (p, name) => { if (shots) await p.screenshot({ path: path.join(shots, name + '.png') }); };
  const done = p => p.waitForSelector('body[data-done="1"]', { timeout: 60000 });

  // ---------- Every scenario, picked from the dropdown, plays from start to finish ----------
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    const p = await open('index.html?speed=0', w, h), tag = `${w}px`;
    t(`${tag}: no phone frame, no step indicator, no side panels`, !(await p.$('.phone, .steps, .hood, .bench, #checkAll')));
    const runs = await p.evaluate(() => scenarioRuns().map(r => ({ id: r.sc.id, n: r.sc.n, vi: r.vi, raised: (r.vi > -1 ? r.sc.variants[r.vi].expected : r.sc.expected).raised })));
    for (const r of runs) {
      const name = `${tag} scenario ${r.n}${r.vi > -1 ? ' variant ' + (r.vi + 1) : ''}`;
      await p.selectOption('#scenario', `${r.id}:${r.vi}`); await done(p);
      const res = await p.evaluate(() => ({ pass: S.job.check.pass, rows: S.job.check.rows.filter(x => !x.pass), view: S.view, log: S.log.map(m => m.text || m.html).join(' | ') }));
      t(`${name} plays from start to finish and gives the expected result`, res.pass, JSON.stringify(res.rows));
      t(`${name}: ends on ${r.raised ? 'the work order' : 'the resolved message'}`, r.raised ? res.view === 'wo' && await p.isVisible('.wo') : /Glad that fixed it/.test(await p.textContent('#page')));
      if (w === 1440) {
        const wo = await p.textContent('#page');
        if (r.id === 's1') { t('s1: parts from the photo on the work order', /from resident's photo/.test(wo)); await shot(p, 's1-wo'); }
        if (r.id === 's4') t('s4: hazard flagged for review, emergency', /For review by the repairs team/.test(wo) && /Emergency/.test(wo));
        if (r.id === 's5') t("s5: Awaab's Law", /Awaab's Law/.test(wo));
        if (r.id === 's6') t('s6: priority reason from the resident record', /from the resident record/.test(wo));
        if (r.id === 's9') t('s9: access missing for the repairs team', /Not given: repairs team to arrange/.test(wo));
        if (r.id === 's10') t('s10: flagged to check the repair type', /Check repair type/.test(wo));
        await noInternals(p, `${name} work order`);
        await p.click('.demobar [data-view="' + (r.id === 's6' ? 'agent' : 'resident') + '"]');
        const convo = await p.textContent('#page');
        if (r.id === 's1') { t('s1: photo shown in the conversation', !!(await p.$('.msg.me .photo svg'))); await shot(p, 's1-portal'); }
        if (r.id === 's6') { t('s6: agent portal shows the resident record', /Aged 75 or over/.test(convo) && /Repair history/.test(convo)); await shot(p, 's6-agent'); }
        if (r.id === 's7') t('s7: one question tells them apart', /Is there a flat above you\?/.test(convo));
        if (r.id === 's8') t('s8: passed to the repairs team', /pass it to our repairs team/.test(convo));
        if (r.id === 's12') t('s12: gas leak warning', /could be a gas leak/.test(convo));
        await noInternals(p, `${name} portal`);
      }
      await noScroll(p, name);
    }
    await words(p, `portal ${tag}`);
    t(`no errors: portal ${tag}`, !p.errs.length, p.errs.join(' | '));
    await p.close();
  }

  // ---------- Pacing at normal speed: readable typing, 2 to 3 seconds per step ----------
  { const p = await open('index.html', 1440, 900);
    await p.selectOption('#scenario', 's12:-1');
    await p.waitForFunction(() => document.querySelector('#desc') && document.querySelector('#desc').value.length > 0, null, { timeout: 5000 });
    const t0 = Date.now(); await p.waitForTimeout(1000); const typed = await p.evaluate(() => document.querySelector('#desc').value.length);
    t('typing is readable: about 20 characters a second', typed >= 12 && typed <= 30, typed + ' characters in 1 second');
    await shot(p, 'typing');
    const seen = []; let last = '';
    while (Date.now() - t0 < 30000 && !(await p.evaluate(() => document.body.dataset.done === '1'))) {
      const k = await p.evaluate(() => S.active.t + ':' + S.log.length); if (k !== last) { seen.push([Date.now(), k]); last = k; } await p.waitForTimeout(100); }
    const gaps = seen.slice(1).map((x, i) => x[0] - seen[i][0]);
    t('each step stays on screen for about 2 seconds or more', gaps.length >= 3 && Math.min(...gaps) >= 1900, gaps.join(', '));
    t('gas safety advice shown in the played journey', seen.some(x => x[1].startsWith('safety')));
    t('no errors: pacing', !p.errs.length, p.errs.join(' | ')); await p.close(); }

  // ---------- Typing your own, as a resident and as an agent ----------
  { const p = await open('index.html', 1440, 900);
    t('opens ready to type a report', await p.isVisible('#desc'));
    await p.fill('#desc', 'The extractor fan in my bathroom has stopped working'); await p.click('#go');
    for (let i = 0; i < 6; i++) { await p.waitForSelector('.opt, #confirmBtn'); if (await p.$('#confirmBtn')) break; await p.click('.opt'); await p.waitForTimeout(500); }
    await p.click('#confirmBtn'); await p.waitForSelector('#diyNot'); await shot(p, 'diy'); await p.click('#diyNot'); await p.waitForSelector('.done');
    t('typed report: booked with an electrician', /Your repair is booked/.test(await p.textContent('#page')) && /Electrician/.test(await p.textContent('#page')));
    await noInternals(p, 'typed resident report');
    await p.click('.demobar [data-view="wo"]'); t('work order for the typed report', /Extractor fan not working/.test(await p.textContent('#page')));
    await p.selectOption('#scenario', 'own:agent'); t('agent: resident picker and record', !!(await p.$('#recordSel')) && /Vulnerability/.test(await p.textContent('#page')));
    await p.selectOption('#recordSel', 'bell'); await p.fill('#desc', 'No heating or hot water'); await p.click('#go');
    for (let i = 0; i < 6; i++) { await p.waitForSelector('.opt, #confirmBtn'); if (await p.$('#confirmBtn')) break; await p.click('.opt'); await p.waitForTimeout(500); }
    await p.click('#confirmBtn'); await p.waitForSelector('#seeWO'); await p.click('#seeWO');
    t('agent: vulnerable resident gets an emergency', /Emergency/.test(await p.textContent('#page')));
    await p.selectOption('#scenario', 'own:resident'); await p.fill('#desc', 'I can smell gas near the cooker'); await p.click('#go'); await p.waitForSelector('#safeBtn');
    t('typed gas report shows safety advice first', /0800 111 999/.test(await p.textContent('.safety')));
    await p.selectOption('#scenario', 'own:resident'); await p.fill('#desc', 'Water is coming through my hallway ceiling'); await p.click('#go');
    await p.waitForFunction(() => /flat above you/.test(document.querySelector('.chat').textContent));
    t('typed ceiling leak: asks whether there is a flat above', true);
    await p.selectOption('#scenario', 'own:resident'); await p.fill('#desc', 'my front door lock is broken'); await p.click('#go');
    for (let i = 0; i < 6; i++) { await p.waitForSelector('.opt, #confirmBtn, #freeText'); t('nothing matches: no request to describe it again', !(await p.$('#freeText'))); if (await p.$('#confirmBtn')) break; await p.click('.opt'); await p.waitForTimeout(500); }
    await p.click('#confirmBtn'); await p.waitForFunction(() => /Your repair is booked/.test(document.querySelector('#page').textContent));
    await p.click('.demobar [data-view="wo"]');
    t('nothing matches: booked as Other for the repairs team', /Not in repair list/.test(await p.textContent('#page')) && /Repairs team/.test(await p.textContent('#page')));
    await words(p, 'typed reports'); t('no errors: typed reports', !p.errs.length, p.errs.join(' | ')); await p.close(); }

  // ---------- Client admin: rules edited here change what happens in the portal ----------
  { const p = await open('admin.html', 1440, 900);
    for (const s of ['Repair categories mapped', 'DIY modals', 'Follow-up questions', 'Priority rules and SLAs', 'Review by the repairs team']) t(`admin shows: ${s}`, (await p.textContent('main')).includes(s));
    const main = await p.textContent('main'); t('admin: no demo labels', !/Existing, unchanged|New for Smart Triage|in the demo|the model/i.test(main));
    t('admin: demo bar has the scenario dropdown', await p.isVisible('.demobar #scenario'));
    const idx = await p.evaluate(() => loadClient().rules.findIndex(r => r.id === 'P3'));
    await p.selectOption(`[data-path="rules.${idx}.priority"]`, 'Urgent'); await p.click('#save'); t('admin: saved', /Saved/.test(await p.textContent('#saveState')));
    await shot(p, 'admin'); await noScroll(p, 'admin 1440'); await words(p, 'admin');
    const d = await open('index.html?speed=0', 1440, 900); await d.selectOption('#scenario', 's4:-1'); await done(d);
    t('portal: an edited rule changes the priority', /Urgent/.test(await d.textContent('.wo .head')));
    await p.click('#reset'); await d.close();
    await p.selectOption('#scenario', 's2:-1'); await p.waitForURL(/index\.html\?play=s2/); await p.waitForSelector('body[data-ready="1"]');
    t('admin: choosing a scenario plays it in the portal', await p.evaluate(() => S.playing && S.sc.id === 's2'));
    const m = await open('admin.html', 390, 844); await noScroll(m, 'admin 390'); await m.close();
    t('no errors: admin', !p.errs.length, p.errs.join(' | ')); await p.close(); }

  // ---------- Super admin: the prompt edited here is what the model is sent ----------
  { const p = await open('superadmin.html', 1440, 900);
    const main = await p.textContent('main'); t('super admin sections', ['Model prompt', 'Response format', 'Model connection', 'Platform default questions'].every(s => main.includes(s)));
    t('super admin: no demo labels', !/scripted|Editable|Fixed interface|the demo/i.test(main));
    await p.fill('#promptText', 'Edited prompt for {{client_name}}. Description: {{description}}'); t('super admin: preview updates as you type', /^Edited prompt for Northgate Homes/.test(await p.textContent('#preview')));
    await p.click('#save'); await shot(p, 'superadmin');
    const d = await open('index.html?speed=0', 1440, 900); await d.selectOption('#scenario', 's2:-1'); await done(d);
    t('the edited prompt is what each model call sends', await d.evaluate(() => /^Edited prompt for Northgate Homes\. Description: The extractor fan/.test(S.job.turns[0].prompt)));
    await d.close(); await p.click('#reset'); await noScroll(p, 'super admin 1440'); await words(p, 'super admin');
    const m = await open('superadmin.html', 390, 844); await noScroll(m, 'super admin 390'); await m.close();
    t('no errors: super admin', !p.errs.length, p.errs.join(' | ')); await p.close(); }

  await b.close(); srv.close();
  console.log(fails ? `\n${fails} failing` : '\nAll checks pass'); process.exit(fails ? 1 : 0);
})();
