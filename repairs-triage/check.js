// Headless check of the whole demo in a real browser (Playwright). Run: node check.js [shotsDir]
// One header in every view, plain role names, no dead links, every client admin tab, every call in the agent's Calls tab,
// all 12 scenarios played in both views at 1440x900, 1280x720 and 390x844 (loading screen, chat in view, banner, booking card),
// Stop, the logo, blocked clicks, pacing, typed reports (asking for more when unclear), and every client and Super admin setting.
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
      t(`${role}: header is just Smart Triage and the roles, no client label`, !/Northgate/.test(txt) && h.brand === 'Smart Triage');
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

  // ---------- 3. Every scenario plays to the end, in both views, at two laptop sizes and a phone ----------
  // A monitor in the page samples the screen while a scenario plays: the whole chat stays in view below the banner,
  // the banner says the demo is running, and the page does not take clicks. At the end the booking is in view.
  const ids = Array.from({ length: 12 }, (_, i) => 's' + (i + 1));
  const watch = p => p.evaluate(() => { window.__bad = []; window.__load = false; clearInterval(window.__iv); window.__iv = setInterval(() => {
    if (!S.playing) return;
    const ban = document.querySelector('#demoBanner');
    if (ban.hidden || !/Demo running, please don't click/.test(ban.innerText) || document.querySelector('#blocker').hidden) window.__bad.push('banner or blocker missing');
    if (S.loading) { if (document.querySelector('#loading')) window.__load = true; return; }
    const c = document.querySelector('.chat'); if (!c) return window.__bad.push('no chat');
    const r = c.getBoundingClientRect(), bb = ban.getBoundingClientRect().bottom;
    if (r.top < bb - 1 || r.bottom > innerHeight + 1) window.__bad.push(S.active.t + ': chat at ' + Math.round(r.top) + '-' + Math.round(r.bottom) + ', banner to ' + Math.round(bb));
  }, 10); });
  const RES_PARTS = ['Your booking', 'Reference WO', "What we're fixing", 'Who is coming', 'When to expect them', "When you're in", 'How they get in', 'Pets', 'While you wait'];
  const AGT_PARTS = ['AI summary', 'Answers given', 'Hazards', 'Repair category', 'Priority and due date', 'attend by', 'Operative trade', 'Access', 'Notes for the operative'];
  for (const [w, h] of [[1440, 900], [1280, 720], [390, 844]]) {
    const size = `${w}x${h}`, p = await open('index.html?speed=0.05', w, h);
    for (const view of ['resident', 'agent']) {
      if (view === 'agent') await p.click('.roles a[data-role="agent"]');
      for (const id of ids) {
        await watch(p); await playIt(p, id);
        const res = await p.evaluate(() => ({ pass: S.job.check.pass, rows: S.job.check.rows.filter(x => !x.pass), end: S.active.t, view: S.view, playing: S.playing, bad: window.__bad.slice(0, 3), load: window.__load,
          banner: !document.querySelector('#demoBanner').hidden || !document.querySelector('#blocker').hidden }));
        const page = await p.textContent('#page');
        const endsOk = res.end === 'raised' ? /(Your repair is booked|Repair booked)/.test(page) : res.end === 'resolved' && /Glad that fixed it/.test(page);
        t(`${size} ${view}: ${id} plays to the end with the expected result`, res.pass && endsOk && res.view === view && !res.playing, JSON.stringify(res.rows));
        t(`${size} ${view}: ${id} loading screen, then the whole chat in view with the banner up, no scrolling needed`, res.load && !res.bad.length, res.bad.join(' | ') || 'no loading screen');
        t(`${size} ${view}: ${id} banner and blocker gone at the end`, !res.banner);
        const wo = await p.evaluate(() => { const b = document.querySelector('#woOut'); if (!b) return null; const r = b.getBoundingClientRect(); return { top: r.top, inView: r.top >= 0 && r.top < innerHeight - 100, text: b.innerText }; });
        if (view === 'resident' && res.end === 'resolved') t(`${size} resident: ${id} no booking card when nothing is booked`, !wo);
        else if (view === 'resident') {
          const miss = RES_PARTS.filter(x => !wo || !wo.text.includes(x));
          t(`${size} resident: ${id} booking card in view with ref, repair, trade, timing, access and advice`, wo && wo.inView && !miss.length, miss.join(', ') || (wo && wo.top));
          t(`${size} resident: ${id} booking card has no internal details`, wo && !/SOR|confidence|review by|Flags|Low confidence|Check repair type|Not in repair list|Vulnerable/i.test(wo.text));
        } else {
          const miss = (res.end === 'raised' ? AGT_PARTS.concat(['Work order WO-']) : ['Call details', 'No work order raised']).filter(x => !wo || !wo.text.includes(x));
          t(`${size} agent: ${id} full work order in view after booking`, wo && wo.inView && !miss.length, miss.join(', ') || (wo && wo.top));
        }
        if (size === '1440x900') {
          if (id === 's1' && view === 'resident') { t('s1: photo shown in the conversation', !!(await p.$('.msg.me .photo svg'))); await shot(p, 's1-resident'); }
          if (id === 's4') await shot(p, 's4-' + view + '-booked');
          if (id === 's6' && view === 'agent') { t('s6: agent sees the resident record', /Aged 75 or over/.test(page) && /Repair history/.test(page)); await shot(p, 's6-agent'); }
          if (id === 's7') t(`${view}: s7 asks one question to tell them apart`, /Is there a flat above you\?/.test(page));
          if (id === 's8') t(`${view}: s8 asks for more detail twice, then passes it to the repairs team`, /I need a little more detail/.test(page) && /still can't tell/.test(page) &&
            await p.evaluate(() => S.job.history.filter(x => x.field === 'clarify').length === 2) && /pass it to our repairs team/.test(page));
          if (id === 's12') t(`${view}: s12 gas leak warning`, /could be a gas leak/.test(page));
        }
        await noInternals(p, `${size} ${view} ${id}`); await noScroll(p, `${size} ${view} ${id}`);
      }
    }
    if (size === '1440x900') {
      await p.click('[data-atab="calls"]');
      const rows = await p.evaluate(() => [...document.querySelectorAll('tr[data-call]')].map(r => ({ id: r.dataset.call, isNew: !!r.querySelector('.justnow'), text: r.innerText })));
      t('Calls: every played scenario is listed on top, then the 12 past calls', rows.length === 24 + 12 && rows.slice(0, 24).every(r => r.isNew) && rows.slice(24).every(r => !r.isNew), rows.length);
      t('Calls: the latest played scenario is first', /Smell of gas/.test(rows[0].text));
      await words(p, 'portal');
    } else { await p.click('[data-atab="calls"]'); await noScroll(p, size + ' calls'); }
    t(`no errors: playing every scenario at ${size}`, !p.errs.length, p.errs.join(' | ')); await p.close();
  }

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
      const parts = ['AI summary', 'Answers given', 'Hazards'].concat(raised ? ['Work order WO-5799', 'Repair category', 'Priority and due date', 'attend by', 'SOR code', 'Operative trade', 'Access', 'Parts and tools'] : ['self-help steps']);
      const missing = parts.filter(x => !d.includes(x));
      t(`call ${i + 1}: summary, answers, hazards and the work order`, !missing.length, missing.join(', '));
      t(`call ${i + 1}: no "Agent asked" label`, !/Agent asked/.test(d)); if (/From the call/.test(d)) fromCall++;
      await noInternals(p, `call ${i + 1}`);
      if (i === 0) await shot(p, 'call-detail');
      await p.click('#backCalls');
    }
    t('answers given on a call are marked From the call', fromCall >= 8, fromCall);
    await p.click('#newCall'); t('Calls: New call starts the new repair flow', await p.isVisible('#desc') && await p.evaluate(() => S.agentTab === 'new'));
    await p.click('[data-atab="calls"]'); await p.click('.appbrand');
    t('logo from the Calls tab: back to the resident view', await p.evaluate(() => S.view === 'resident' && location.search === '') && await p.isVisible('#desc'));
    await words(p, 'calls'); t('no errors: calls', !p.errs.length, p.errs.join(' | ')); await p.close(); }

  // ---------- 5. At normal speed: loading, banner, blocked clicks, Stop, the logo, typing and pacing ----------
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    const size = `${w}x${h}`, p = await open('index.html', w, h);
    await p.selectOption('#scenario', 's1'); await p.click('#playBtn'); await p.waitForTimeout(250);
    t(`${size}: a loading screen shows first, with the banner`, await p.isVisible('#loading') && await p.isVisible('#demoBanner') && /Demo running, please don't click/.test(await p.textContent('#demoBanner')));
    await p.waitForSelector('#loading', { state: 'detached', timeout: 2500 }); const t1 = Date.now();
    await p.waitForFunction(() => document.querySelector('#desc') && document.querySelector('#desc').value.length > 3, null, { timeout: 3000 });
    const typing = await p.evaluate(() => { const d = document.querySelector('#desc'), r = d.getBoundingClientRect(), c = document.querySelector('.chat').getBoundingClientRect(), bb = document.querySelector('#demoBanner').getBoundingClientRect().bottom;
      return { focus: document.activeElement === d, inView: r.top >= bb && r.bottom <= innerHeight, chat: c.top >= bb - 1 && c.bottom <= innerHeight + 1 }; });
    t(`${size}: the box being typed into has focus and is in view, typing starts at once`, typing.focus && typing.inView && typing.chat && Date.now() - t1 < 1500, JSON.stringify(typing));
    t(`${size}: Play is off while it plays, Stop is in the banner`, await p.isDisabled('#playBtn') && await p.isVisible('#demoBanner #stopBtn'));
    const role = await p.$eval('.roles a[data-role="agent"]', a => { const r = a.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    await p.evaluate(() => window.scrollTo(0, 0)); await p.mouse.click(role[0], role[1]); await p.waitForTimeout(300);
    t(`${size}: clicks on the page are blocked while it plays`, await p.evaluate(() => S.view === 'resident' && S.playing));
    await p.keyboard.press('Enter'); t(`${size}: keys are blocked too`, await p.evaluate(() => S.playing && S.active.t === 'describe'));
    await p.click('#stopBtn'); await p.waitForTimeout(1500);
    t(`${size}: Stop ends the scenario, removes the banner and clears the report`, await p.evaluate(() => !S.playing && S.log.length === 0 && document.querySelector('#desc').value === '' &&
      document.querySelector('#demoBanner').hidden && document.querySelector('#blocker').hidden) && !(await p.isDisabled('#playBtn')));
    // The logo, mid-demo in the agent view: stops it and goes back to the resident view.
    await p.click('.roles a[data-role="agent"]'); await p.selectOption('#scenario', 's4'); await p.click('#playBtn'); await p.waitForTimeout(2500);
    await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(100);
    const logo = await p.$eval('.appbrand', a => { const r = a.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    await p.mouse.click(logo[0], logo[1]); await p.waitForTimeout(1500);
    t(`${size}: the logo stops the demo and goes back to the start, in the resident view`, await p.evaluate(() => !S.playing && S.view === 'resident' && !S.job && !S.sc && document.querySelector('#demoBanner').hidden &&
      document.querySelector('#scenario').value === '' && window.scrollY === 0) && await p.isVisible('#desc'));
    if (size === '1440x900') {
      await p.selectOption('#scenario', 's12'); await p.click('#playBtn');
      await p.waitForFunction(() => document.querySelector('#desc') && document.querySelector('#desc').value.length > 0, null, { timeout: 5000 });
      await shot(p, 'banner');
      const t0 = Date.now(); await p.waitForTimeout(1000); const typed = await p.evaluate(() => document.querySelector('#desc').value.length);
      t('typing is quick but readable: about 45 characters a second', typed >= 30 && typed <= 60, typed + ' characters in 1 second');
      const seen = []; let last = '';
      while (Date.now() - t0 < 40000 && !(await p.evaluate(() => document.body.dataset.done === '1'))) {
        const k2 = await p.evaluate(() => S.active.t + ':' + S.log.length); if (k2 !== last) { seen.push([Date.now(), k2]); last = k2; } await p.waitForTimeout(100); }
      const gaps = seen.slice(2).map((x, i) => x[0] - seen[i + 1][0]); // the first entry is mid-step, when sampling started
      t('each step stays on screen for about a second or two', gaps.length >= 3 && Math.min(...gaps) >= 800 && Math.max(...gaps) <= 2500, gaps.join(', '));
      await p.waitForTimeout(800);
      t('played journey ends on the booked repair, in view', /Your repair is booked/.test(await p.textContent('#page')) && await p.evaluate(() => { const r = document.querySelector('#woOut').getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight / 2; }));
      await shot(p, 's12-resident-booked');
    }
    t(`no errors: normal speed ${size}`, !p.errs.length, p.errs.join(' | ')); await p.close();
  }
  { const p = await open('superadmin.html'); await p.click('.appbrand'); await p.waitForURL(/index\.html$/); t('logo on the admin pages goes back to the resident view', await p.evaluate(() => S.view === 'resident')); await p.close(); }

  // ---------- 6. Typing your own, as a resident and as an agent ----------
  // Answers any follow-up: an option, or free text for the clarifying question. Stops at the confirmation.
  const answerAll = async (p, free = []) => { for (let i = 0; i < 12; i++) { await p.waitForSelector('.opt, #confirmBtn');
    if (await p.$('#confirmBtn')) return; if (await p.$('#freeText')) { await p.fill('#freeText', free.shift() || 'not sure'); await p.click('#sendFree'); } else await p.click('.opt:not(.dk)'); await p.waitForTimeout(500); } };
  { const p = await open('index.html');
    t('opens ready to type a report', await p.isVisible('#desc'));
    await p.fill('#desc', 'The extractor fan in my bathroom has stopped working'); await p.click('#go');
    await answerAll(p); await p.click('#confirmBtn'); await p.waitForSelector('#diyNot'); await shot(p, 'diy'); await p.click('#diyNot'); await p.waitForSelector('.done');
    t('typed report: booked with an electrician', /Your repair is booked/.test(await p.textContent('#page')) && /Electrician/.test(await p.textContent('#page')));
    t('typed report: the resident sees their booking card', /Reference WO-/.test(await p.textContent('#woOut')));
    await noInternals(p, 'typed resident report');
    await p.click('.roles a[data-role="agent"]'); t('agent: resident picker and record', !!(await p.$('#recordSel')) && /Vulnerability/.test(await p.textContent('#page')));
    await p.selectOption('#recordSel', 'bell'); await p.fill('#desc', 'No heating or hot water'); await p.click('#go');
    await answerAll(p); await p.click('#confirmBtn'); await p.waitForSelector('#woOut');
    t('agent: the full work order shows once booked', /Work order WO-/.test(await p.textContent('#woOut')) && /Emergency/.test(await p.textContent('#woOut')));
    await p.click('#seeCall');
    t('agent: the typed call opens in Calls, vulnerable resident gets an emergency', /AI summary/.test(await p.textContent('#page')) && /Emergency/.test(await p.textContent('#page')));
    // Nothing matches: ask for more, up to the ask limit, then Other for the repairs team.
    await p.click('#backCalls'); await p.click('#newCall');
    await p.fill('#desc', 'my front door lock is broken'); await p.click('#go');
    await p.waitForSelector('#freeText');
    t('nothing matches: asks for more detail first', /I need a little more detail/.test(await p.textContent('.chat')) && /What can you see, hear or smell/.test(await p.textContent('.chat')) && !/pass it to our repairs team/.test(await p.textContent('.chat')));
    await answerAll(p, ["It won't lock", 'The key turns but the door stays open']);
    const ch = await p.textContent('.chat');
    t('nothing matches: asked twice, the ask limit, then passed to the repairs team', /still can't tell/.test(ch) && /pass it to our repairs team/.test(ch) && await p.evaluate(() => S.job.history.filter(h => h.field === 'clarify').length === 2));
    await p.click('#confirmBtn'); await p.waitForSelector('#seeCall'); await p.click('#seeCall');
    t('nothing matches: booked as Other for the repairs team', /Not in repair list/.test(await p.textContent('#page')) && /Repairs team/.test(await p.textContent('#page')));
    await p.click('#backCalls'); await p.click('#newCall');
    await p.fill('#desc', 'there is a problem'); await p.click('#go'); await p.waitForSelector('#freeText');
    await answerAll(p, ['the kitchen tap keeps dripping']);
    t('unclear, then a clear answer: finds the repair without passing it on', /tap dripping/i.test(await p.textContent('.chat')) && !/pass it to our repairs team/.test(await p.textContent('.chat')));
    await p.click('.roles a[data-role="resident"]'); await p.fill('#desc', 'I can smell gas near the cooker'); await p.click('#go'); await p.waitForSelector('#safeBtn');
    t('typed gas report shows safety advice first', /0800 111 999/.test(await p.textContent('.safety')));
    await p.click('.roles a[data-role="agent"]'); await p.click('.roles a[data-role="resident"]');
    await p.fill('#desc', 'Water is coming through my hallway ceiling'); await p.click('#go');
    await p.waitForFunction(() => /It sounds like/.test(document.querySelector('.chat').textContent));
    const fl = await p.evaluate(() => S.job.record.property.floor), want = /top floor/i.test(fl) ? 'roof leak' : 'leak from flat above';
    t(`typed ceiling leak: the record (${fl}) settles it as ${want}, no flat-above question`, new RegExp(want, 'i').test(await p.textContent('.chat')) && !/flat above you/.test(await p.textContent('.chat')));
    // The summary can be corrected before confirming: the repair and every detail.
    await answerAll(p); await p.click('#editSum'); await p.waitForSelector('#editCat');
    t('summary edit: the repair and each detail are editable', await p.$$eval('.sumcard [data-field]', x => x.length) >= 3);
    await p.selectOption('#editCat', 'damp_mould'); await p.selectOption('#ed_room', 'Bathroom'); await p.click('#editSave'); await p.waitForSelector('#confirmBtn');
    t('summary edit: the summary shows the corrections', /Damp and mould/.test(await p.textContent('.sumcard')) && /Bathroom/.test(await p.textContent('.sumcard')));
    await p.click('#confirmBtn'); await p.waitForSelector('.done');
    t('summary edit: the booking uses the corrected repair and room', await p.evaluate(() => S.job.workOrder.category.id === 'damp_mould' && S.job.workOrder.details.some(d => d.field === 'room' && d.value === 'Bathroom')));
    await words(p, 'typed reports'); t('no errors: typed reports', !p.errs.length, p.errs.join(' | ')); await p.close(); }

  // ---------- 7. Client admin: one tab at a time ----------
  const visible = p => p.$$eval('#form > section', s => s.filter(x => x.offsetParent !== null).map(x => x.querySelector('h2').innerText));
  { const p = await open('admin.html');
    const tabs = await p.$$eval('.ctabs [data-tab]', b => b.map(x => x.innerText.trim()));
    t('client admin tabs: Repair categories, Follow-up questions, Priority & SLA, Review rules, DIY modals (no AI model)', JSON.stringify(tabs) === JSON.stringify(['Repair categories', 'Follow-up questions', 'Priority & SLA', 'Review rules', 'DIY modals']), tabs.join(','));
    t('first tab open by default, one tab shown at a time', JSON.stringify(await visible(p)) === JSON.stringify(['Repair categories mapped to the diagnostic tree']), (await visible(p)).join(','));
    t('Repair categories: no DIY settings left there', !(await p.$('#cats [data-path*="diy"]')));
    const want = { 'Follow-up questions': 'Follow-up questions', 'Priority & SLA': 'Priority & SLA', 'Review rules': 'Review rules', 'DIY modals': 'DIY modals', 'Repair categories': 'Repair categories mapped to the diagnostic tree' };
    for (const name of Object.keys(want)) {
      await p.click(`.ctabs button:has-text("${name}")`); const v = await visible(p);
      t(`client admin: ${name} tab shows only its own settings`, JSON.stringify(v) === JSON.stringify([want[name]]) && await p.$eval(`.ctabs button:has-text("${name}")`, b => b.getAttribute('aria-selected') === 'true'), v.join(','));
      await shot(p, 'admin-' + name.replace(/\W+/g, '-').toLowerCase());
    }
    t('no AI model settings in the client admin', !(await p.$('#promptText, [data-path^="escalation"]')) && !/AI model/.test(await p.textContent('main')));
    // Review rules: Plentific's until the client changes them; then every rule and limit is editable, gas safety stays on.
    await p.click('.ctabs button:has-text("Review rules")');
    t('Review rules: Plentific\'s shown, read-only, until changed', !(await p.$('#review [data-path]')) && /Change these rules/.test(await p.textContent('#review')));
    await p.click('#ownReview');
    const rv = await p.evaluate(() => ({ boxes: document.querySelectorAll('#review [data-path$=".enabled"]').length, inputs: document.querySelectorAll('#review [data-path]').length, text: document.querySelector('#review').innerText }));
    t('Review rules: every rule editable, both limits editable, gas safety always on', rv.boxes === 4 && rv.inputs === 2 + 4 + 15 && /Always on/.test(rv.text), rv);
    await p.fill('[data-path="review.limits.maxAsks"]', '3'); await p.uncheck('#review [data-path="review.rules.0.enabled"]'); await p.click('#save');
    let d = await open('index.html?speed=0');
    t('portal: the client\'s own review rules and ask limit are used', await d.evaluate(() => { const P = forClient(loadPlatform(), loadClient()); return P.limits.maxAsks === 3 && !P.review.rules.find(r => r.id === 'E1').enabled && P.review.rules.find(r => r.id === 'E5').enabled; })); await d.close();
    await p.click('#reset');
    // Plentific defaults: the client can reword one, change its answers or turn it off; safety checks stay on.
    await p.click('.ctabs button:has-text("Follow-up questions")');
    await p.click('tr[data-def="access"] [data-act="editDef"]'); await p.fill('[data-path="defaultEdits.access.text"]', 'When is a good time to visit?');
    await p.click('tr[data-def="leak_floor"] [data-act="editDef"]'); await p.uncheck('[data-path="defaultEdits.leak_floor.on"]');
    await p.click('tr[data-def="bulging"] [data-act="editDef"]');
    t('Plentific defaults: a safety check can be reworded but has no off switch', !(await p.$('[data-path="defaultEdits.bulging.on"]')) && /Safety check: always asked/.test(await p.textContent('tr[data-def="bulging"]')));
    await p.click('#save');
    d = await open('index.html?speed=0'); await playIt(d, 's1');
    t('portal: the client\'s wording is asked and the turned-off default is not', await d.evaluate(() => S.job.history.some(h => h.text === 'When is a good time to visit?') && !S.job.history.some(h => h.field === 'leak_floor'))); await d.close();
    await p.click('#reset');
    // Follow-up questions: Plentific defaults first, then a few of the client's own.
    await p.click('.ctabs button:has-text("Follow-up questions")');
    const q = await p.evaluate(() => { const s = document.querySelector('#qs'), h3 = [...s.querySelectorAll('h3')].map(x => x.innerText), tabs = s.querySelectorAll('table');
      return { h3, defaults: tabs[1].querySelectorAll('tbody tr').length, own: tabs[0].querySelectorAll('tbody tr').length, dtext: tabs[1].innerText, otext: [...tabs[0].querySelectorAll('input[data-path$=".text"]')].map(i => i.value) }; });
    t('Follow-up questions: the client\'s own on top, the Plentific defaults underneath', /^Your questions/.test(q.h3[0]) && /^Plentific defaults/.test(q.h3[1]));
    t('Follow-up questions: most are Plentific defaults, including when an operative can get in', q.defaults > q.own * 2 && /When can an operative get in\?/.test(q.dtext), `${q.defaults} vs ${q.own}`);
    t('Follow-up questions: a few realistic client questions (where, how to get in, pets)', q.own === 3 && /communal/i.test(q.otext.join()) && /get in/i.test(q.otext.join()) && /pets/i.test(q.otext.join()), q.otext.join(' | '));
    // Priority & SLA: the intro, three general rules with a toggle and one setting each, and the target times.
    await p.click('.ctabs button:has-text("Priority & SLA")');
    const pr = await p.evaluate(() => { const s = document.querySelector('#rules'); return { intro: s.querySelector('header p').innerText, rules: s.querySelectorAll('.prules tbody tr').length,
      toggles: s.querySelectorAll('.prules input[type=checkbox]').length, text: s.innerText, hours: s.querySelectorAll('[data-path$=".hours"]').length }; });
    t('Priority & SLA: the one-line intro', pr.intro === 'Priority comes from the repair category, the answers given and the resident record. The highest priority that applies wins.', pr.intro);
    t('Priority & SLA: three general rules, each with an on/off toggle', pr.rules === 3 && pr.toggles === 3 && /Category default/.test(pr.text) && /Hazard found in the answers/.test(pr.text) && /Vulnerable resident/.test(pr.text) && /Set per category in the Repair categories tab/.test(pr.text));
    t('Priority & SLA: no "Applies when" column or scenario questions', !/Applies when|bulging\?|flat above you/i.test(pr.text));
    t('Priority & SLA: a target time for Emergency, Urgent and Routine', pr.hours === 3);
    await p.uncheck('[data-path="priorityRules.hazard.on"]'); await p.fill('[data-path="priorities.Urgent.hours"]', '48'); await p.click('#save'); t('admin: saved', /Saved/.test(await p.textContent('#saveState')));
    d = await open('index.html?speed=0'); await playIt(d, 's4');
    t('portal: hazard rule off, the bulging ceiling is no longer an emergency', await d.evaluate(() => S.job.workOrder.priority === 'Urgent'));
    t('portal: the edited target time sets the due date', await d.evaluate(() => S.job.workOrder.hours === 48)); await d.close();
    await p.click('#reset');
    // DIY modals: one card per category, editable, and used by the portal.
    await p.click('.ctabs button:has-text("DIY modals")');
    const cards = await p.$$eval('#diy .diy-edit > .card', c => c.length), toggles = await p.$$eval('#diy [data-path$=".diy.on"]', c => c.length);
    t('DIY modals: a card for every repair category, a toggle and tips for all but gas and Other', cards === 10 && toggles === 8, cards + '/' + toggles);
    const ri = await p.evaluate(() => loadClient().categories.findIndex(c => c.id === 'roof_leak'));
    await p.check(`[data-path="categories.${ri}.diy.on"]`); await p.fill(`[data-path="categories.${ri}.diy.steps"]`, 'Put a bucket under the drip\nMove electrics away from the water'); await p.click('#save');
    d = await open('index.html?speed=0'); await playIt(d, 's3');
    t('portal: a DIY modal turned on in the client admin is shown, with the edited tips', await d.evaluate(() => S.log.some(m => m.text === 'I still need a repair') && S.job.client.categories.find(c => c.id === 'roof_leak').diy.steps[0] === 'Put a bucket under the drip'));
    await d.close(); await p.click('#reset');
    await noScroll(p, 'admin 1440'); await words(p, 'admin');
    const m = await open('admin.html', 390, 844); for (const name of Object.keys(want)) { await m.click(`.ctabs button:has-text("${name}")`); await noScroll(m, 'admin 390 ' + name); } await m.close();
    t('no errors: admin', !p.errs.length, p.errs.join(' | ')); await p.close(); }

  // ---------- 8. Super admin: tabs, every setting saved and used ----------
  { const p = await open('superadmin.html');
    const tabs = await p.$$eval('.ctabs [data-tab]', b => b.map(x => x.innerText.trim()));
    t('super admin tabs: Review limits, Review rules, Default follow-up questions, AI model', JSON.stringify(tabs) === JSON.stringify(['Review limits', 'Review rules', 'Default follow-up questions', 'AI model']), tabs.join(','));
    const want = { 'Review limits': ['Review limits'], 'Review rules': ['Review rules'], 'Default follow-up questions': ['Default follow-up questions'], 'AI model': ['Model prompt', 'Model connection', 'Response format'] };
    for (const name of Object.keys(want)) {
      await p.click(`.ctabs button:has-text("${name}")`); const v = await visible(p);
      t(`super admin: ${name} tab shows only its own settings`, JSON.stringify(v) === JSON.stringify(want[name]), v.join(','));
      await shot(p, 'super-' + name.replace(/\W+/g, '-').toLowerCase());
    }
    await p.click('.ctabs button:has-text("Review limits")');
    t('review limits: 80% and 2 asks', await p.inputValue('#limConf') === '80' && await p.inputValue('#limAsks') === '2');
    t('super admin: no demo labels', !/scripted|Editable|Fixed interface|the demo/i.test(await p.textContent('main')));
    await p.click('.ctabs button:has-text("AI model")');
    t('the prompt reads the review limits', /0\.8 \(80%\)/.test(await p.textContent('#preview')) && /at most 2 times/.test(await p.textContent('#preview')));
    await p.click('.ctabs button:has-text("Review limits")'); await p.fill('#limAsks', '3'); await p.click('#save');
    let d = await open('index.html?speed=0'); await playIt(d, 's9');
    t('editing the ask limit changes the journey: a missing detail asked 3 times', await d.evaluate(() => S.job.history.filter(h => h.field === 'access').length === 3));
    await playIt(d, 's8');
    t('editing the ask limit changes the journey: an unclear report asked about 3 times before Other', await d.evaluate(() => S.job.history.filter(h => h.field === 'clarify').length === 3 && S.job.outcome.category === 'other')); await d.close();
    await p.click('#reset');
    await p.click('.ctabs button:has-text("Review limits")'); await p.fill('#limConf', '95'); await p.click('#save');
    d = await open('index.html?speed=0'); await playIt(d, 's3');
    t('editing the confidence cut-off changes the review flags', await d.evaluate(() => S.job.outcome.flags.includes('Low confidence'))); await d.close();
    await p.click('#reset');
    await p.click('.ctabs button:has-text("Review rules")');
    t('Review rules: five rules, each with a toggle and its action', (await p.$$('[data-path$=".enabled"]')).length === 5 && (await p.$$('[data-path$=".action"]')).length === 5);
    const hi = await p.evaluate(() => loadPlatform().review.rules.findIndex(r => r.id === 'E1'));
    await p.uncheck(`[data-path="review.rules.${hi}.enabled"]`); await p.click('#save');
    d = await open('index.html?speed=0'); await playIt(d, 's4');
    t('turning off a review rule in Super admin removes the flag', await d.evaluate(() => !S.job.outcome.flags.includes('Hazard') && S.job.workOrder.priority === 'Emergency')); await d.close();
    await p.click('#reset');
    await p.click('.ctabs button:has-text("Default follow-up questions")');
    const qi = await p.evaluate(() => loadPlatform().questions.findIndex(q => q.field === 'access'));
    await p.fill(`[data-path="questions.${qi}.text"]`, 'Which days suit you for a visit?'); await p.click('#save');
    const a = await open('admin.html'); await a.click('.ctabs button:has-text("Follow-up questions")');
    t('an edited default question shows in the client\'s Follow-up questions tab', /Which days suit you for a visit\?/.test(await a.textContent('#qs'))); await a.close();
    d = await open('index.html?speed=0'); await playIt(d, 's1');
    t('the portal asks the edited default question', await d.evaluate(() => S.job.history.some(h => h.text === 'Which days suit you for a visit?'))); await d.close();
    await p.click('#reset');
    await p.click('.ctabs button:has-text("AI model")');
    await p.fill('#promptText', 'Edited prompt for {{client_name}}. Description: {{description}}'); t('super admin: preview updates as you type', /^Edited prompt for Peabody/.test(await p.textContent('#preview')));
    await p.click('#save'); await shot(p, 'superadmin');
    d = await open('index.html?speed=0'); await playIt(d, 's2');
    t('the edited prompt is what each model call sends', await d.evaluate(() => /^Edited prompt for Peabody\. Description: The extractor fan/.test(S.job.turns[0].prompt)));
    await d.close(); await p.click('#reset'); await noScroll(p, 'super admin 1440'); await words(p, 'super admin');
    const m = await open('superadmin.html', 390, 844); for (const name of Object.keys(want)) { await m.click(`.ctabs button:has-text("${name}")`); await noScroll(m, 'super admin 390 ' + name); } await m.close();
    t('no errors: super admin', !p.errs.length, p.errs.join(' | ')); await p.close(); }

  await b.close(); srv.close();
  console.log(fails ? `\n${fails} failing` : '\nAll checks pass'); process.exit(fails ? 1 : 0);
})();
