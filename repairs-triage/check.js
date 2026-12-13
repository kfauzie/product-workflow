// Headless check of the whole demo in a real browser (Playwright). Run: node check.js [shotsDir]
// One header in every view, plain role names, no dead links, every client admin tab, every call in the agent's Calls tab,
// all 12 scenarios played from start to finish in the resident and agent views, Stop, pacing, typed reports and the review limits.
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const shots = process.argv[2]; if (shots) fs.mkdirSync(shots, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
const srv = http.createServer((q, r) => { let f = q.url.split('?')[0]; if (f === '/') f = '/index.html';
  fs.readFile(path.join(__dirname, f), (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'text/plain' }); r.end(b); }); });
const BANNED = [/seamless/i, /\bsimply\b/i, /leverage/i, /\butili[sz]e/i, /oops/i, /please note/i, /—/, /NaN|undefined|\bnull\b|\[object/, /\btenants?\b/i, /landlord/i, /\btiles?\b/i, /Northgate/];
// Internals that must never show in the portals or the call details.
const INTERNAL = /guardrail|disambiguat|confidence|model call|\b(pass|fail)(es)?\b(?! it)|turn \d|scripted|platform default|client question|\b[PE][1-5]\b|prompt|escalat|under the hood|keyword|expected|actual/i;
const STEPS = /\b(Describe|Interpret|Confirm|Raise)\b/;
const ROLES = ['Resident', 'Call-centre agent', 'Client admin', 'Super admin'];
let fails = 0; const t = (label, ok, info) => { console.log((ok ? 'PASS ' : 'FAIL ') + label + (ok || info === undefined ? '' : ' :: ' + info)); if (!ok) fails++; };
(async () => {
  await new Promise(ok => srv.listen(0, ok)); const base = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(); const ctx = await b.newContext();
  async function open(file, width = 1440, height = 900) {
    const p = await ctx.newPage(); await p.setViewportSize({ width, height }); p.errs = [];
    p.on('pageerror', e => p.errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/fonts\.g|api\/(status|triage)|404/.test(m.text()) && p.errs.push(m.text()));
    await p.goto(base + file); await p.waitForSelector('body[data-ready="1"]'); return p;
  }
  const text = p => p.evaluate(() => document.body.innerText + ' ' + [...document.querySelectorAll('main textarea, main input')].map(e => e.value).join(' '));
  const words = async (p, where) => { const txt = await text(p); const bad = BANNED.filter(r => r.test(txt)); t(`wording: ${where}`, !bad.length, bad.join(', ')); };
  const noInternals = async (p, where) => { const txt = await p.evaluate(() => document.querySelector('#page').innerText), m = txt.match(INTERNAL) || txt.match(STEPS); t(`no internals on screen: ${where}`, !m, m && m[0]); };
  const noScroll = async (p, where) => t(`no sideways scrolling: ${where}`, await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  const shot = async (p, name) => { if (shots) await p.screenshot({ path: path.join(shots, name + '.png') }); };
  const done = p => p.waitForSelector('body[data-done="1"]', { timeout: 60000 });
  const playIt = async (p, id) => { await p.evaluate(() => delete document.body.dataset.done); await p.selectOption('#scenario', id); await p.click('#playBtn'); await done(p); };

  // ---------- 1. One header, identical in all four views ----------
  { const views = [['index.html', 'Resident'], ['index.html?view=agent', 'Call-centre agent'], ['admin.html', 'Client admin'], ['superadmin.html', 'Super admin']];
    const seen = [];
    for (const [file, role] of views) {
      const p = await open(file);
      const h = await p.evaluate(() => { const a = document.querySelector('.appbar'), r = a.getBoundingClientRect(), cs = getComputedStyle(a);
        const colours = [...a.querySelectorAll('*')].concat(a).map(e => getComputedStyle(e)).map(s => [s.backgroundColor, s.color, s.borderBottomColor]);
        return { html: a.innerHTML.replace(/ class="on" aria-current="page"/g, '').replace(/ class=""/g, ''), top: r.top, height: Math.round(r.height), width: Math.round(r.width), bg: cs.backgroundColor,
          brand: a.querySelector('.appbrand').innerText.trim(), roles: [...a.querySelectorAll('.roles a')].map(x => x.innerText.trim()), on: [...a.querySelectorAll('.roles a.on')].map(x => x.innerText.trim()),
          brandX: Math.round(a.querySelector('.appbrand').getBoundingClientRect().left), rolesX: Math.round(a.querySelector('.roles').getBoundingClientRect().right), colours, title: document.title,
          accent: getComputedStyle(a.querySelector('.roles a.on')).borderBottomColor }; });
      seen.push(h);
      t(`${role}: header says Smart Triage on the left, the role switcher on the right`, /^Smart Triage/.test(h.brand) && h.brandX < h.rolesX && h.top === 0);
      t(`${role}: roles are Resident, Call-centre agent, Client admin and Super admin, once each`, JSON.stringify(h.roles) === JSON.stringify(ROLES), h.roles.join(' | '));
      t(`${role}: its own role is the one marked`, h.on.length === 1 && h.on[0] === role, h.on.join(','));
      t(`${role}: white header with green accents, no navy`, h.bg === 'rgb(255, 255, 255)' && h.accent === 'rgb(46, 204, 154)' &&
        !h.colours.flat().some(c => { const m = c.match(/\d+/g); if (!m || c === 'rgba(0, 0, 0, 0)') return false; const [r, g, bl] = m.map(Number); return bl > r + 12 && bl > g + 6 && r + g + bl < 450; }), h.accent);
      t(`${role}: browser tab says Smart Triage`, h.title === 'Smart Triage');
      const txt = await text(p);
      t(`${role}: no duplicate role names`, !/Superadmin|Plentific super admin|\(Plentific\)|Call-centre Agent/.test(txt));
      t(`${role}: client is Peabody, never Northgate`, /Peabody/.test(txt) && !/Northgate/.test(txt));
      t(`${role}: no dead tabs`, !/\b(My repairs|Rent|Contact us|Dashboard|Operatives)\b/.test(txt));
      const links = await p.evaluate(() => [...document.querySelectorAll('a')].map(a => a.getAttribute('href')));
      const okLinks = await Promise.all(links.map(async l => !l ? false : l.startsWith('#') ? p.evaluate(id => !!document.getElementById(id), l.slice(1)) : (await (await fetch(base + l.split('?')[0])).status) === 200));
      t(`${role}: every link goes somewhere`, okLinks.every(Boolean), links.filter((l, i) => !okLinks[i]).join(', '));
      t(`${role}: sample scenarios ${/admin/i.test(role) ? 'not shown' : 'shown'}`, /admin/i.test(role) ? !(await p.$('#scenario')) : await p.isVisible('#scenario'));
      await shot(p, 'header-' + role.replace(/\W+/g, '-').toLowerCase());
      t(`no errors: ${role}`, !p.errs.length, p.errs.join(' | ')); await p.close();
    }
    t('the header is identical in all four views (markup, size and position)', seen.every(h => h.html === seen[0].html && h.height === seen[0].height && h.width === seen[0].width && h.brandX === seen[0].brandX && h.rolesX === seen[0].rolesX),
      seen.map(h => h.height + 'x' + h.width + '@' + h.brandX + '-' + h.rolesX).join(' / '));
    const p = await open('admin.html'); await p.click('.roles a[data-role="agent"]'); await p.waitForSelector('body[data-ready="1"]');
    t('role switcher: Client admin to Call-centre agent', await p.evaluate(() => S.view === 'agent'));
    await p.click('.roles a[data-role="resident"]'); t('role switcher: agent to resident, on the same page', await p.evaluate(() => S.view === 'resident'));
    await p.click('.roles a[data-role="super"]'); await p.waitForURL(/superadmin\.html/); t('role switcher: to Super admin', true); await p.close();
  }

  // ---------- 2. The sample scenario dropdown ----------
  { const p = await open('index.html');
    const s = await p.evaluate(() => ({ label: document.querySelector('label[for="scenario"]').innerText, opts: [...document.querySelectorAll('#scenario option')].map(o => o.text),
      wide: document.querySelector('.scenbar').getBoundingClientRect().width / document.querySelector('#page').getBoundingClientRect().width,
      font: getComputedStyle(document.querySelector('#scenario')).fontFamily === getComputedStyle(document.body).fontFamily, play: !!document.querySelector('#playBtn') }));
    t('dropdown labelled "Play a sample scenario", with a Play button', s.label === 'Play a sample scenario' && s.play);
    t('dropdown lists all 12 scenarios by short, plain names', s.opts.length === 13 && s.opts.slice(1).every(o => o.length <= 40 && !/^\d/.test(o)), s.opts.join(' | '));
    t('dropdown names include the examples', ['Leaking ceiling, bulging', 'Boiler not working, elderly resident', 'Broken intercom (no category fits)'].every(x => s.opts.includes(x)));
    t('dropdown is full width, in the page font', s.wide > 0.85 && s.font, s.wide);
    await p.selectOption('#scenario', 's1'); await p.waitForTimeout(300);
    t('picking a scenario does not play it until Play is pressed', await p.evaluate(() => !S.playing && !S.job));
    await p.close(); }

  // ---------- 3. Every scenario plays to the end, in the resident view and the agent view ----------
  const ids = Array.from({ length: 12 }, (_, i) => 's' + (i + 1));
  const played = [];
  { const p = await open('index.html?speed=0');
    for (const view of ['resident', 'agent']) {
      if (view === 'agent') { await p.click('.roles a[data-role="agent"]'); }
      for (const id of ids) {
        await playIt(p, id);
        const res = await p.evaluate(() => ({ pass: S.job.check.pass, rows: S.job.check.rows.filter(x => !x.pass), end: S.active.t, view: S.view, playing: S.playing }));
        const page = await p.textContent('#page');
        const endsOk = res.end === 'raised' ? /(Your repair is booked|Repair booked)/.test(page) : res.end === 'resolved' && /Glad that fixed it/.test(page);
        t(`${view}: ${id} plays to the end with the expected result`, res.pass && endsOk && res.view === view && !res.playing, JSON.stringify(res));
        played.push(id);
        if (id === 's1' && view === 'resident') { t('s1: photo shown in the conversation', !!(await p.$('.msg.me .photo svg'))); await shot(p, 's1-resident'); }
        if (id === 's6' && view === 'agent') { t('s6: agent sees the resident record', /Aged 75 or over/.test(page) && /Repair history/.test(page)); await shot(p, 's6-agent'); }
        if (id === 's7') t(`${view}: s7 asks one question to tell them apart`, /Is there a flat above you\?/.test(page));
        if (id === 's8') t(`${view}: s8 passed to the repairs team`, /pass it to our repairs team/.test(page));
        if (id === 's12') t(`${view}: s12 gas leak warning`, /could be a gas leak/.test(page));
        await noInternals(p, `${view} ${id}`);
      }
    }
    await p.click('[data-atab="calls"]');
    const rows = await p.evaluate(() => [...document.querySelectorAll('tr[data-call]')].map(r => ({ id: r.dataset.call, isNew: !!r.querySelector('.justnow'), text: r.innerText })));
    t('Calls: every played scenario is listed on top, then the 12 past calls', rows.length === 24 + 12 && rows.slice(0, 24).every(r => r.isNew) && rows.slice(24).every(r => !r.isNew), rows.length);
    t('Calls: the latest played scenario is first', /Smell of gas/.test(rows[0].text));
    await words(p, 'portal'); t('no errors: playing every scenario', !p.errs.length, p.errs.join(' | ')); await p.close();
  }
  { const p = await open('index.html?speed=0', 390, 844);
    for (const id of ids) { await playIt(p, id); t(`390px: ${id} plays to the end`, await p.evaluate(() => S.job.check.pass)); await noScroll(p, `390px ${id}`); }
    await p.click('.roles a[data-role="agent"]'); await noScroll(p, '390px agent'); await p.click('[data-atab="calls"]'); await noScroll(p, '390px calls');
    t('no errors: 390px', !p.errs.length, p.errs.join(' | ')); await p.close(); }

  // ---------- 4. Calls tab: open every call ----------
  { const p = await open('index.html?view=agent'); await p.waitForSelector('body[data-calls="1"]');
    await p.click('[data-atab="calls"]');
    const n = await p.$$eval('tr[data-call]', r => r.length);
    t('Calls: 12 sample scenarios as past calls', n === 12, n);
    const head = await p.$$eval('.calls th', th => th.map(x => x.innerText));
    t('Calls: resident, address, repair category, priority, status and time', JSON.stringify(head) === JSON.stringify(['Resident', 'Address', 'Repair category', 'Priority', 'Status', 'Time']), head.join(','));
    await shot(p, 'calls');
    let fromCall = 0;
    for (let i = 0; i < n; i++) {
      await p.click(`tr[data-call]:nth-child(${i + 1})`);
      const d = await p.textContent('#page'), raised = !/No work order raised/.test(d);
      const parts = ['AI summary', 'Follow-up questions', 'Hazards'].concat(raised ? ['Work order WO-5799', 'Repair category', 'Priority and due date', 'attend by', 'SOR code', 'Operative trade', 'Access', 'Parts and tools'] : ['self-help steps']);
      const missing = parts.filter(x => !d.includes(x));
      t(`call ${i + 1}: summary, answers, hazards and the work order`, !missing.length, missing.join(', '));
      t(`call ${i + 1}: no "Agent asked" label`, !/Agent asked/.test(d)); if (/From the call/.test(d)) fromCall++;
      await noInternals(p, `call ${i + 1}`);
      if (i === 0) await shot(p, 'call-detail');
      await p.click('#backCalls');
    }
    t('answers given on a call are marked From the call', fromCall >= 8, fromCall);
    await p.click('#newCall'); t('Calls: New call starts the new repair flow', await p.isVisible('#desc') && await p.evaluate(() => S.agentTab === 'new'));
    await words(p, 'calls'); t('no errors: calls', !p.errs.length, p.errs.join(' | ')); await p.close(); }

  // ---------- 5. Stop, and pacing at normal speed ----------
  { const p = await open('index.html');
    await p.selectOption('#scenario', 's1'); await p.click('#playBtn'); await p.waitForTimeout(1200);
    t('Stop and a loading spinner show while a scenario plays', await p.isVisible('#stopBtn') && !(await p.isVisible('#playBtn')) && await p.isVisible('#playing .spin') && /Playing: Dripping kitchen tap/.test(await p.textContent('#playing')));
    await p.click('#stopBtn'); const k = await p.evaluate(() => S.log.length); await p.waitForTimeout(3000);
    t('Stop ends the scenario and clears the report', await p.evaluate(k => !S.playing && S.log.length === k && S.log.length === 0 && document.querySelector('#desc').value === '', k) && await p.isVisible('#playBtn'));
    await p.selectOption('#scenario', 's12'); await p.click('#playBtn');
    await p.waitForFunction(() => document.querySelector('#desc') && document.querySelector('#desc').value.length > 0, null, { timeout: 5000 });
    const t0 = Date.now(); await p.waitForTimeout(1000); const typed = await p.evaluate(() => document.querySelector('#desc').value.length);
    t('typing is quick but readable: about 45 characters a second', typed >= 30 && typed <= 60, typed + ' characters in 1 second');
    const seen = []; let last = '';
    while (Date.now() - t0 < 40000 && !(await p.evaluate(() => document.body.dataset.done === '1'))) {
      const k2 = await p.evaluate(() => S.active.t + ':' + S.log.length); if (k2 !== last) { seen.push([Date.now(), k2]); last = k2; } await p.waitForTimeout(100); }
    const gaps = seen.slice(1).map((x, i) => x[0] - seen[i][0]);
    t('each step stays on screen for about a second or two', gaps.length >= 3 && Math.min(...gaps) >= 800 && Math.max(...gaps) <= 2500, gaps.join(', '));
    t('played journey ends on the booked repair', /Your repair is booked/.test(await p.textContent('#page')));
    t('no errors: stop and pacing', !p.errs.length, p.errs.join(' | ')); await p.close(); }

  // ---------- 6. Typing your own, as a resident and as an agent ----------
  { const p = await open('index.html');
    t('opens ready to type a report', await p.isVisible('#desc'));
    await p.fill('#desc', 'The extractor fan in my bathroom has stopped working'); await p.click('#go');
    for (let i = 0; i < 6; i++) { await p.waitForSelector('.opt, #confirmBtn'); if (await p.$('#confirmBtn')) break; await p.click('.opt'); await p.waitForTimeout(500); }
    await p.click('#confirmBtn'); await p.waitForSelector('#diyNot'); await shot(p, 'diy'); await p.click('#diyNot'); await p.waitForSelector('.done');
    t('typed report: booked with an electrician', /Your repair is booked/.test(await p.textContent('#page')) && /Electrician/.test(await p.textContent('#page')));
    await noInternals(p, 'typed resident report');
    await p.click('.roles a[data-role="agent"]'); t('agent: resident picker and record', !!(await p.$('#recordSel')) && /Vulnerability/.test(await p.textContent('#page')));
    await p.selectOption('#recordSel', 'bell'); await p.fill('#desc', 'No heating or hot water'); await p.click('#go');
    for (let i = 0; i < 6; i++) { await p.waitForSelector('.opt, #confirmBtn'); if (await p.$('#confirmBtn')) break; await p.click('.opt'); await p.waitForTimeout(500); }
    await p.click('#confirmBtn'); await p.waitForSelector('#seeCall'); await p.click('#seeCall');
    t('agent: the typed call opens in Calls, vulnerable resident gets an emergency', /AI summary/.test(await p.textContent('#page')) && /Emergency/.test(await p.textContent('#page')));
    await p.click('#backCalls'); await p.click('#newCall');
    await p.fill('#desc', 'my front door lock is broken'); await p.click('#go');
    for (let i = 0; i < 6; i++) { await p.waitForSelector('.opt, #confirmBtn, #freeText'); t('nothing matches: no request to describe it again', !(await p.$('#freeText'))); if (await p.$('#confirmBtn')) break; await p.click('.opt'); await p.waitForTimeout(500); }
    await p.click('#confirmBtn'); await p.waitForSelector('#seeCall'); await p.click('#seeCall');
    t('nothing matches: booked as Other for the repairs team', /Not in repair list/.test(await p.textContent('#page')) && /Repairs team/.test(await p.textContent('#page')));
    await p.click('.roles a[data-role="resident"]'); await p.fill('#desc', 'I can smell gas near the cooker'); await p.click('#go'); await p.waitForSelector('#safeBtn');
    t('typed gas report shows safety advice first', /0800 111 999/.test(await p.textContent('.safety')));
    await p.click('.roles a[data-role="agent"]'); await p.click('.roles a[data-role="resident"]');
    await p.fill('#desc', 'Water is coming through my hallway ceiling'); await p.click('#go');
    await p.waitForFunction(() => /flat above you/.test(document.querySelector('.chat').textContent));
    t('typed ceiling leak: asks whether there is a flat above', true);
    await words(p, 'typed reports'); t('no errors: typed reports', !p.errs.length, p.errs.join(' | ')); await p.close(); }

  // ---------- 7. Client admin: one tab at a time ----------
  { const p = await open('admin.html');
    const tabs = await p.$$eval('.ctabs [data-tab]', b => b.map(x => x.innerText.trim()));
    t('client admin tabs: Repair categories, AI model, Follow-up questions, Priority rules, Review rules', JSON.stringify(tabs) === JSON.stringify(['Repair categories', 'AI model', 'Follow-up questions', 'Priority rules', 'Review rules']), tabs.join(','));
    const visible = () => p.$$eval('#form > section', s => s.filter(x => x.offsetParent !== null).map(x => x.querySelector('h2').innerText));
    t('first tab open by default, one tab shown at a time', JSON.stringify(await visible()) === JSON.stringify(['Repair categories mapped to the diagnostic tree', 'DIY modals']), (await visible()).join(','));
    const want = { 'AI model': ['AI model'], 'Follow-up questions': ['Follow-up questions'], 'Priority rules': ['Priority rules and SLAs'], 'Review rules': ['Review rules'], 'Repair categories': ['Repair categories mapped to the diagnostic tree', 'DIY modals'] };
    for (const name of ['AI model', 'Follow-up questions', 'Priority rules', 'Review rules', 'Repair categories']) {
      await p.click(`.ctabs button:has-text("${name}")`); const v = await visible();
      t(`client admin: ${name} tab shows only its own settings`, JSON.stringify(v) === JSON.stringify(want[name]) && await p.$eval(`.ctabs button:has-text("${name}")`, b => b.getAttribute('aria-selected') === 'true'), v.join(','));
      await shot(p, 'admin-' + name.replace(/\W+/g, '-').toLowerCase());
    }
    await p.click('.ctabs button:has-text("Review rules")');
    t('Review rules: only which rules are on, no limits to edit', !(await p.$('[data-path="escalation.confidence"], [data-path="escalation.maxAsks"], [data-path^="limits"]')) && (await p.$$('[data-path^="escalation.rules"]')).length === 5);
    await p.click('.ctabs button:has-text("AI model")');
    t('AI model: the review limits are shown, set by Plentific, not editable', /80%/.test(await p.textContent('#ai')) && /Super admin/.test(await p.textContent('#ai')) && !(await p.$('#ai input')));
    await p.click('.ctabs button:has-text("Priority rules")');
    const idx = await p.evaluate(() => loadClient().rules.findIndex(r => r.id === 'P3'));
    await p.selectOption(`[data-path="rules.${idx}.priority"]`, 'Urgent'); await p.click('#save'); t('admin: saved', /Saved/.test(await p.textContent('#saveState')));
    const d = await open('index.html?speed=0'); await playIt(d, 's4');
    t('portal: an edited rule changes the priority', await d.evaluate(() => S.job.workOrder.priority === 'Urgent'));
    await p.click('#reset'); await d.close(); await noScroll(p, 'admin 1440'); await words(p, 'admin');
    const m = await open('admin.html', 390, 844); await noScroll(m, 'admin 390'); await m.close();
    t('no errors: admin', !p.errs.length, p.errs.join(' | ')); await p.close(); }

  // ---------- 8. Super admin: review limits and the prompt ----------
  { const p = await open('superadmin.html');
    const main = await p.textContent('main'); t('super admin sections', ['Model prompt', 'Review limits', 'Response format', 'Model connection', 'Platform default questions'].every(s => main.includes(s)));
    t('review limits: 80% and 2 asks', await p.inputValue('#limConf') === '80' && await p.inputValue('#limAsks') === '2');
    t('super admin: no demo labels', !/scripted|Editable|Fixed interface|the demo/i.test(main));
    t('the prompt reads the review limits', /0\.8 \(80%\)/.test(await p.textContent('#preview')) && /at most 2 times/.test(await p.textContent('#preview')));
    await p.fill('#limAsks', '3'); await p.click('#save');
    let d = await open('index.html?speed=0'); await playIt(d, 's9');
    t('editing the ask limit in Super admin changes the journey', await d.evaluate(() => S.job.history.filter(h => h.field === 'access').length === 3)); await d.close();
    await p.click('#reset');
    await p.fill('#limConf', '95'); await p.click('#save');
    d = await open('index.html?speed=0'); await playIt(d, 's3');
    t('editing the confidence cut-off in Super admin changes the review flags', await d.evaluate(() => S.job.outcome.flags.includes('Low confidence'))); await d.close();
    await p.click('#reset');
    await p.fill('#promptText', 'Edited prompt for {{client_name}}. Description: {{description}}'); t('super admin: preview updates as you type', /^Edited prompt for Peabody/.test(await p.textContent('#preview')));
    await p.click('#save'); await shot(p, 'superadmin');
    d = await open('index.html?speed=0'); await playIt(d, 's2');
    t('the edited prompt is what each model call sends', await d.evaluate(() => /^Edited prompt for Peabody\. Description: The extractor fan/.test(S.job.turns[0].prompt)));
    await d.close(); await p.click('#reset'); await noScroll(p, 'super admin 1440'); await words(p, 'super admin');
    const m = await open('superadmin.html', 390, 844); await noScroll(m, 'super admin 390'); await m.close();
    t('no errors: super admin', !p.errs.length, p.errs.join(' | ')); await p.close(); }

  await b.close(); srv.close();
  console.log(fails ? `\n${fails} failing` : '\nAll checks pass'); process.exit(fails ? 1 : 0);
})();
