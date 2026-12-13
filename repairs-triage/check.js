// Headless check: clicks every scenario in both prototypes; no errors, no sideways scrolling, wording rules. Run: node check.js [shotsDir]
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const shots = process.argv[2]; if (shots) fs.mkdirSync(shots, { recursive: true });
const srv = http.createServer((q, r) => fs.readFile(path.join(__dirname, q.url.split('?')[0]), (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(b); }));
const BANNED = [/seamless/i, /\bsimply\b/i, /leverage/i, /\butili[sz]e/i, /oops/i, /please note/i, /—/, /NaN|undefined|null\b/];
let fails = 0; const t = (label, ok) => { console.log((ok ? 'PASS ' : 'FAIL ') + label); if (!ok) fails++; };
(async () => {
  await new Promise(ok => srv.listen(0, ok)); const base = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch();
  async function open(file, width, height) {
    const p = await b.newPage({ viewport: { width, height } }); p.errs = [];
    p.on('pageerror', e => p.errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/fonts\.g/.test(m.text()) && p.errs.push(m.text()));
    await p.goto(base + file); await p.waitForSelector('body[data-ready="1"]'); return p;
  }
  const words = async (p, where) => { const txt = await p.evaluate(() => document.body.innerText + ' ' + [...document.querySelectorAll('textarea,input')].map(e => e.value).join(' '));
    const bad = BANNED.filter(r => r.test(txt)); if (bad.length) t(`wording in ${where}: ${bad.join(', ')}`, false); };
  const noScroll = async (p, where) => t(`no sideways scrolling: ${where}`, await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  const shot = async (p, name) => shots && await p.waitForTimeout(300) || shots && p.screenshot({ path: path.join(shots, name + '.png'), fullPage: true });

  // ---------- Tenant app: test bench and admin view ----------
  const CASE_IDS = ['happy', 'vague', 'unsure', 'multitrade', 'two', 'mould', 'gas', 'none'];
  for (const [w, h] of [[1280, 900], [390, 844]]) {
    const p = await open('tenant.html', w, h), tag = `tenant ${w}px`, txt = s => p.textContent(s);
    const scr = () => p.evaluate(() => S.screen), clickIf = async sel => { if (await p.$(sel)) { await p.click(sel); return true; } return false; };
    // Manual testing: open the test bench, then pick a case from the manual list.
    const pick = async id => { await p.click('#tabBench'); await p.click(`.case[data-id="${id}"]`); };
    // Drive a case with sample answers only, to the end.
    async function runSamples(id) {
      await pick(id);
      for (let i = 0; i < 15; i++) {
        const sc = await scr();
        if (['done', 'sentperson', 'fixed'].includes(sc)) return sc;
        if (sc === 'report') { await p.click('#sampleDesc'); await p.click('#next'); }
        else if (sc === 'more') { await p.click('#sampleMore'); await p.click('#next'); }
        else if (sc === 'decide') await p.click('#sampleDecide');
        else if (sc === 'match') await p.click('.tile.best');
        else if (sc === 'multiple') await p.click('#next');
        else if (sc === 'diy') await p.click('#still');
        else if (sc === 'questions') { await clickIf('#sampleQ'); await p.click('#next'); }
        else if (sc === 'access') { await p.click('#sampleAccess'); await p.click('#next'); }
        else if (sc === 'summary') await p.click('#submit');
        else if (sc === 'safety') await p.click('#safe');
        else if (sc === 'person') await p.click('#sendperson');
      }
      return 'stuck';
    }
    t(tag + ': 8 test cases in the bench, 2 marked high risk, no repeated HIGH RISK label; legend shows 6 trades', (await p.$$('.case')).length === 8 && (await p.$$('.case.risk')).length === 2 && (await p.$$eval('.case.risk .type', e => e.every(x => x.textContent === 'HIGH RISK'))) && (await p.$$('#legend .trade')).length === 6);
    t(tag + ': description starts empty; Continue disabled until there is text', (await p.inputValue('#desc')) === '' && await p.$eval('#next', b => b.disabled));
    t(tag + ': admin view locked until the report is finished', await p.$eval('#stepout', b => b.disabled) && await p.$eval('#tabAdmin', b => b.disabled));
    t(tag + ': opens on the tenant app; test bench, synthetic label and video option hidden', (await p.isVisible('#tenantView')) && !(await p.isVisible('#benchView')) && !(await p.isVisible('.case')) && !(await p.isVisible('.synthetic')) && !(await p.$('#addvideo')));
    await words(p, tag + ' start'); await noScroll(p, tag + ' start'); await shot(p, `t${w}-0-app`);
    // Automated test bench: opening it runs every case; the app keeps where you were
    await p.click('#sampleDesc'); await p.click('#next');
    await p.click('#tabBench'); await p.waitForSelector('#benchSummary[data-done="1"]');
    t(tag + ': test bench runs all 8 cases automatically, all pass', (await txt('#benchSummary')).includes('All 8 tests pass') && (await p.$$('#autorows .verdict.pass')).length === 8);
    t(tag + ': manual testing: your own description first, then 8 test cases', (await p.isVisible('.manual .own #ownText')) && (await p.$$('.manual .case')).length === 8 && await p.$eval('.manual', m => m.firstElementChild.nextElementSibling.classList.contains('own')));
    await words(p, tag + ' bench'); await noScroll(p, tag + ' bench'); await shot(p, `t${w}-0-bench`);
    await p.click('#tabTenant'); t(tag + ': back in the tenant app where you left it', (await scr()) === 'match' && (await p.isVisible('#tenantView')));
    await p.click('#tabBench'); await p.click('#tabTenant'); t(tag + ': leaving the bench part way through puts the app back too', (await scr()) === 'match');
    for (const id of CASE_IDS) {
      const end = await runSamples(id);
      t(`${tag} ${id}: sample answers reach the end (${end})`, end !== 'stuck');
      await shot(p, `t${w}-${id}-tenant`); await words(p, `${tag} ${id} tenant`); await noScroll(p, `${tag} ${id} tenant`);
      await p.click('#stepout');
      t(`${tag} ${id}: admin view shows Expected = Actual`, (await p.getAttribute('#result', 'class')).includes('pass') && (await txt('#result')).includes('Matches'));
      t(`${tag} ${id}: the flow marks where it decides who comes`, (await p.$$eval('.fstep.decides .decides-label', e => e.map(x => x.textContent))).some(x => x === 'Decides who comes'));
      t(`${tag} ${id}: repair types table lists all 8`, (await p.$$('#types tbody tr')).length === 8);
      await shot(p, `t${w}-${id}-admin`); await words(p, `${tag} ${id} admin`); await noScroll(p, `${tag} ${id} admin`);
      await p.click('#tabTenant');
    }
    // Case-specific checks, each from a fresh run
    await pick('happy'); await p.click('#sampleDesc'); await p.click('#next');
    t(tag + (w > 700 ? ': desktop shows the 3 closest as square tiles' : ': phone shows the best match only'), (await p.$$eval('.screen .tile', ts => ts.filter(x => x.offsetParent).length)) === (w > 700 ? 3 : 1) && (w <= 700 || (await p.$$eval('.screen .tile', ts => ts.every(x => Math.abs(x.offsetWidth - x.offsetHeight) <= 2)))) && (await txt('.tile.best .name')) === 'Tap dripping' && !(await txt('.screen')).includes('Matched on'));
    await runSamples('happy'); t(tag + ': happy path: Plumber, Routine, Mon 11 Jan 2027', (await txt('.status')).includes('Plumber') && (await txt('.status .prio')) === 'Routine' && (await txt('.due')) === 'Mon 11 Jan 2027');
    await runSamples('vague'); await p.click('#stepout'); t(tag + ': not enough information: the flow shows the AI asked for more', (await txt('#flow')).includes('Asked for more detail') && (await txt('#flow')).includes('water is dripping from the pipe under the sink')); await p.click('#tabTenant');
    await runSamples('multitrade'); t(tag + ': more than one trade: Roofer then Plasterer', (await txt('.status')).includes('Roofer') && (await txt('.status')).includes('Plasterer'));
    await p.click('#stepout'); t(tag + ': admin shows Visit 2 Plasterer and "Adds a second trade"', (await txt('.visits')).includes('Visit 2') && (await txt('.visits')).includes('Plasterer') && (await txt('#flow')).includes('Adds a second trade')); await p.click('#tabTenant');
    await runSamples('two'); t(tag + ': two issues: 2 repairs reported, Plumber and Electrician', (await txt('.screen h2')) === '2 repairs reported' && (await p.$$('.status')).length === 2);
    await p.click('#stepout'); t(tag + ': two issues: each job summary keeps only its own part', await p.$$eval('.job', js => js.length === 2 && js[0].textContent.includes('My kitchen tap keeps dripping.') && !js[0].textContent.includes('fan has stopped') && js[1].textContent.includes('The bathroom fan has stopped working.') && !js[1].textContent.includes('tap keeps'))); await p.click('#tabTenant');
    await runSamples('mould'); await p.click('#stepout'); t(tag + ": high risk mould: HIGH RISK card, Awaab's Law, red flow step", (await p.$$('.job.high')).length === 1 && (await txt('.job.high')).includes('HIGH RISK') && (await txt('.job.high')).includes("Awaab's Law") && (await p.$$('.fstep.soon.hot')).length === 1); await p.click('#tabTenant');
    await pick('gas'); await p.click('#sampleDesc'); await p.click('#next'); t(tag + ': gas: safety screen first, with 0800 111 999', (await scr()) === 'safety' && (await txt('.safety')).includes('0800 111 999')); await shot(p, `t${w}-gas-safety`);
    await runSamples('none'); await p.click('#stepout'); t(tag + ': nothing fits: admin shows "Needs a person"', (await txt('.jobs')).includes('Needs a person')); await p.click('#tabTenant');
    // Off the expected path: the bench flags it
    await pick('happy'); await p.click('#sampleDesc'); await p.click('#next'); await p.click('.tile.best'); await p.click('#still');
    await p.click('[data-q="leak_floor"][data-a="Yes"]'); await p.click('#next'); await p.click('#sampleAccess'); await p.click('#next'); await p.click('#submit');
    t(tag + ': answering "water on the floor" raises it to Urgent', (await txt('.status .prio')) === 'Urgent' && (await txt('.status')).includes('Raised from Routine'));
    await p.click('#stepout'); t(tag + ': admin flags it: Differs from expected', (await p.getAttribute('#result', 'class')).includes('diff') && (await txt('#result')).includes('Differs')); await p.click('#tabTenant');
    await pick('happy'); await p.click('#sampleDesc'); await p.click('#next'); await p.click('.tile.best'); await p.click('#fixed');
    await p.click('#stepout'); t(tag + ': DIY fixed it: no job, Differs', (await txt('.jobs')).includes('No job raised') && (await txt('#result')).includes('Differs')); await p.click('#tabTenant');
    // Two issues: leave one out
    await pick('two'); await p.click('#sampleDesc'); await p.click('#next'); await p.click('[data-pick="extractor_fan"]');
    t(tag + ': leaving one issue out: "Report 1 repair"', (await txt('#next')) === 'Report 1 repair');
    // Your own description
    await p.click('#tabBench'); t(tag + ': own description: button off until there is text', await p.$eval('#ownGo', b => b.disabled));
    await p.fill('#ownText', 'water coming through my ceiling every time it rains'); await p.click('#ownGo');
    t(tag + ': own text is matched live: asks about a flat above', (await txt('.screen h2')) === 'Is there a flat above you?');
    await p.click('#dchips .chip:text-is("No")'); t(tag + ': then Roof leak, with Roofer shown', (await txt('.tile.best .name')) === 'Roof leak' && (await txt('.tile.best')).includes('Roofer'));
    await p.click('.tile.best'); await p.click('[data-q="bulging"][data-a="No"]'); await p.click('[data-q="plaster"][data-a="No"]'); await p.click('#next'); await p.click('[data-day="Mon"]'); await p.click('#next'); await p.click('#submit');
    await p.click('#stepout'); t(tag + ': own description: result shown with no expected answer', (await txt('#result')).includes('no expected answer') && (await txt('#result')).includes('Roofer'));
    t(tag + ': back button returns a step', await (async () => { await p.click('#tabTenant'); await pick('happy'); await p.click('#sampleDesc'); await p.click('#next'); await p.click('#back'); return (await scr()) === 'report'; })());
    t(tag + ': no errors', p.errs.length === 0); if (p.errs.length) console.log(p.errs); await p.close();
  }

  // ---------- Log in as a call centre agent: same portal, same flow ----------
  for (const [w, h] of [[1280, 900], [390, 844]]) {
    const p = await open('tenant.html', w, h), tag = `agent login ${w}px`, txt = s => p.textContent(s);
    t(tag + ': logged in as a tenant, no tenant list', !(await p.isVisible('#forTenant')) && (await txt('#appTitle')) === 'Report a repair');
    await p.selectOption('#loginAs', 'agent');
    t(tag + ': a call centre agent picks one of 10 tenants', (await p.isVisible('#forTenant')) && (await p.$$('#forTenant option')).length === 10);
    await p.selectOption('#forTenant', 't5');
    t(tag + ': title and record show the tenant', (await txt('#appTitle')) === 'Log a repair for Arthur Penn' && (await txt('#record')).includes('Aged 81'));
    t(tag + ': agent wording on the same first screen', (await txt('.screen h2')) === "What's the problem?" && (await txt('.screen')).includes('Type what the tenant says'));
    await words(p, tag); await noScroll(p, tag); await shot(p, `g${w}-agent`);
    await p.click('#tabBench'); await p.waitForSelector('#benchSummary[data-done="1"]');
    t(tag + ': automated tests pass as an agent too', (await txt('#benchSummary')).includes('All 8 tests pass'));
    await p.click('.case[data-id="mould"]'); await p.evaluate(() => runOne('mould')); await p.click('#stepout');
    t(tag + ': admin view: logged by a call centre agent for Arthur Penn', (await txt('.admin')).includes('by a call centre agent in the portal') && (await txt('.admin')).includes('Arthur Penn') && (await txt('#flow')).includes('Call centre agent'));
    // The vulnerability on the tenant record raises no heating from Urgent to Emergency; with none recorded it stays Urgent.
    for (const [tid, want] of [['t5', 'Emergency'], ['t2', 'Urgent']]) {
      await p.selectOption('#forTenant', tid);
      await p.evaluate(() => { load('own'); S.text = "The heating's gone off and there's no hot water"; return route(); });
      await p.click('.tile.best'); if (await p.$('#still')) await p.click('#still');
      await p.click('[data-q="error"][data-a="No"]'); await p.click('#next'); await p.click('[data-day="Mon"]'); await p.click('#next'); await p.click('#submit');
      t(`${tag}: no heating for ${tid === 't5' ? 'Arthur Penn (aged 81, lives alone)' : 'Sam Reid (none recorded)'}: ${want}`, (await txt('.status .prio')) === want &&
        ((await txt('.screen')).includes('Raised from Urgent') === (want === 'Emergency')));
    }
    await p.selectOption('#forTenant', 't5');
    await p.click('#tabTenant'); await p.selectOption('#loginAs', 'tenant');
    t(tag + ': back to tenant: list hidden, tenant wording', !(await p.isVisible('#forTenant')) && (await txt('.screen h2')) === "What's wrong?");
    t(tag + ': no errors', p.errs.length === 0); if (p.errs.length) console.log(p.errs); await p.close();
  }
  { const p = await open('tenant.html?as=agent', 1280, 900); t('tenant.html?as=agent opens logged in as a call centre agent', (await p.inputValue('#loginAs')) === 'agent' && (await p.isVisible('#forTenant'))); await p.close(); }

  // ---------- Real AI path, with the SDK stubbed: no network, no real key ----------
  {
    const FAKE_SDK = `export default class Anthropic { constructor(o) { this.beta = { messages: { create: async (req) => {
      window.__reqs = (window.__reqs || []).concat([{ req: req, opts: o }]);
      if (window.__fail) throw new Error('401 invalid x-api-key');
      return { stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(window.__reply) }] }; } } }; } }`;
    const p = await open('tenant.html', 1280, 900), tag = 'AI', txt = s => p.textContent(s), scr = () => p.evaluate(() => S.screen);
    await p.route('https://esm.sh/**', r => r.fulfill({ contentType: 'application/javascript', body: FAKE_SDK }));
    const last = () => p.evaluate(() => { const x = window.__reqs[window.__reqs.length - 1]; return { model: x.req.model, fmt: x.req.output_config.format.type, effort: x.req.output_config.effort, fallbacks: x.req.fallbacks, sys: x.req.system, browser: x.opts.dangerouslyAllowBrowser, key: x.opts.apiKey, kinds: x.req.messages[0].content.map(c => c.type), media: (x.req.messages[0].content[0].source || {}).media_type, text: x.req.messages[0].content.slice(-1)[0].text }; });
    await p.click('#tabBench'); await p.waitForSelector('#benchSummary[data-done="1"]');
    t(tag + ': off by default: keyword matching', (await txt('#aiState')).startsWith('Off') && (await txt('#synthetic')).includes('keyword matching'));
    // A failing call falls back to keyword matching, and says so
    await p.evaluate(() => { window.__fail = true; }); await p.fill('#aiKey', 'sk-test'); await p.click('#aiSave'); await p.waitForSelector('#benchSummary[data-done="1"]');
    t(tag + ': key saved in this browser only; state on', (await txt('#aiState')).startsWith('On') && (await p.evaluate(() => localStorage.getItem('repairsTriageKey'))) === 'sk-test' && (await p.inputValue('#aiKey')) === '');
    t(tag + ': when the call fails, every case still runs on keyword matching and passes', (await txt('#benchSummary')).includes('All 8 tests pass'));
    await p.click('.case[data-id="happy"]'); await p.click('#sampleDesc'); await p.click('#next'); await p.waitForFunction(() => !AI.busy);
    t(tag + ': the failure is shown on the next screen', (await scr()) === 'match' && (await txt('#aiWarn')).includes('AI unavailable'));
    // Claude's reading drives the flow; the rules still set the priority
    await p.evaluate(() => { window.__fail = false; window.__reply = { state: 'confident', matches: [{ id: 'roof_leak', why: 'Rain coming through a top floor ceiling points to the roof.', evidence: ['water coming through', 'ceiling'] }, { id: 'leak_above', why: 'Could be a flat above.', evidence: ['ceiling'] }], decider: '',
      answers: [{ problem: 'roof_leak', question: 'bulging', answer: 'Yes', source: 'description' }, { problem: 'roof_leak', question: 'plaster', answer: 'Maybe', source: 'description' }],
      hazards: ['Ceiling sagging near a light'], reason: 'Water through a top floor ceiling when it rains points to the roof.' }; });
    await p.click('#tabBench'); await p.fill('#ownText', 'water coming through my ceiling when it rains, it is sagging by the light'); await p.click('#ownGo');
    await p.waitForFunction(() => S.screen === 'match');
    const r1 = await last();
    t(tag + ': one call, Claude Opus 5.5, JSON schema, low effort, fallbacks on, browser key from the bench', r1.model === 'claude-opus-5-5' && r1.fmt === 'json_schema' && r1.effort === 'low' && r1.fallbacks === 'default' && r1.browser === true && r1.key === 'sk-test');
    t(tag + ': the prompt lists the landlord\'s repair types and says the AI never sets priority', r1.sys.includes('roof_leak: Roof leak') && r1.sys.includes('never set the priority') && r1.text.includes('Tenant record:'));
    t(tag + ': Claude\'s match is shown with its reason, then the 2 nearest tiles (flat above first)', (await txt('.tile.best .name')) === 'Roof leak' && (await txt('.tile.best')).includes('Rain coming through a top floor ceiling') && (await p.$$eval('.screen .tile', ts => ts.map(x => x.dataset.id).join(','))) === 'roof_leak,leak_above,damp_mould' && !(await txt('.screen')).includes('Matched on'));
    await p.click('.tile.best');
    t(tag + ': its answer is pre-filled for the tenant to check; an answer outside the options is dropped', (await txt('.screen')).includes('From what you wrote. Check it is right.') && (await p.$$('.chip.on[data-q="bulging"][data-a="Yes"]')).length === 1 && (await p.$$('.chip.on[data-q="plaster"]')).length === 0);
    await p.click('[data-q="plaster"][data-a="No"]'); await p.click('#next'); await p.click('[data-day="Mon"]'); await p.click('#next'); await p.click('#submit');
    t(tag + ': the landlord\'s rule sets Emergency from the checked answer', (await txt('.status .prio')) === 'Emergency');
    await p.click('#stepout');
    t(tag + ': admin shows Claude\'s reason and the hazard flagged for review', (await txt('#flow')).includes('AI (Claude)') && (await txt('#flow')).includes('Flagged for the repairs team to review: Ceiling sagging near a light') && (await txt('.job')).includes('AI flagged'));
    // A photo is read as an image; only image types are accepted
    await p.click('#tabTenant'); await p.click('#tabBench'); await p.click('.case[data-id="happy"]');
    t(tag + ': the photo picker takes images only', (await p.getAttribute('#photoFile', 'accept')) === 'image/jpeg,image/png,image/webp,image/gif');
    await p.setInputFiles('#photoFile', { name: 'tap.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64') });
    await p.waitForSelector('.photo img');
    await p.evaluate(() => { window.__reply = { state: 'confident', matches: [{ id: 'tap_dripping', why: 'A dripping mixer tap: one plumber visit.', evidence: ['tap', 'photo: Bristan mixer tap'] }], decider: '', answers: [{ problem: 'tap_dripping', question: 'make', answer: 'Bristan', source: 'photo' }], hazards: [], reason: 'A dripping mixer tap.' }; });
    await p.fill('#desc', 'my kitchen tap drips'); await p.click('#next'); await p.waitForFunction(() => S.screen === 'match');
    const r2 = await last();
    t(tag + ': the photo goes to Claude as an image, before the text', r2.kinds.join(',') === 'image,text' && r2.media === 'image/jpeg' && r2.text.includes('A photo is attached'));
    await p.click('.tile.best'); if ((await scr()) === 'diy') await p.click('#still');
    t(tag + ': the make is read from the photo, for the tenant to check', (await txt('.screen')).includes('Read from your photo. Check it is right.') && (await p.$$('.chip.on[data-q="make"][data-a="Bristan"]')).length === 1);
    // Model output is checked against the landlord's set-up, and deciding answers apply in code
    t(tag + ': an unknown repair type is dropped: goes to a person', await p.evaluate(() => fromAi({ state: 'confident', matches: [{ id: 'made_up', evidence: [] }], decider: '', answers: [], hazards: [], reason: '' }).state === 'none'));
    t(tag + ': a safety repair type anywhere in the matches stops the flow', await p.evaluate(() => (x => x.state === 'safety' && x.ranked[0].id === 'gas_smell')(fromAi({ state: 'confident', matches: [{ id: 'no_heating', evidence: [] }, { id: 'gas_smell', evidence: [] }], decider: '', answers: [], hazards: [], reason: '' }))));
    t(tag + ': unsure fan or mould asks the landlord\'s question; "No" leaves the fan', await p.evaluate(() => { const r = fromAi({ state: 'unsure', matches: [{ id: 'extractor_fan', evidence: [] }, { id: 'damp_mould', evidence: [] }], decider: 'bathroom_mould', answers: [], hazards: [], reason: '' });
      const d = withDeciders(r, { bathroom_mould: 'No' }); return r.decider.id === 'bathroom_mould' && d.state === 'confident' && d.ranked[0].id === 'extractor_fan' && d.ranked.length === 1; }));
    await p.click('#tabBench'); await p.click('#aiForget');
    t(tag + ': forget key: back to keyword matching, key removed', (await txt('#aiState')).startsWith('Off') && (await p.evaluate(() => localStorage.getItem('repairsTriageKey'))) === null);
    t(tag + ': no errors', p.errs.length === 0); if (p.errs.length) console.log(p.errs); await p.close();
  }
  await b.close(); srv.close(); console.log(fails ? `${fails} FAILED` : 'All checks pass'); process.exit(fails ? 1 : 0);
})();
