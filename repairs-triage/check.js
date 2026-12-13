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
    t(tag + ': 9 cases in the bench, 2 marked high risk, no repeated HIGH RISK label; legend shows 6 trades', (await p.$$('.case')).length === 9 && (await p.$$('.case.risk')).length === 2 && (await p.$$eval('.case.risk .type', e => e.every(x => x.textContent === 'HIGH RISK'))) && (await p.$$('#legend .trade')).length === 6);
    t(tag + ': description starts empty; Continue disabled until there is text', (await p.inputValue('#desc')) === '' && await p.$eval('#next', b => b.disabled));
    t(tag + ': admin view locked until the report is finished', await p.$eval('#stepout', b => b.disabled) && await p.$eval('#tabAdmin', b => b.disabled));
    t(tag + ': opens on the tenant app, test bench hidden', (await p.isVisible('#tenantView')) && !(await p.isVisible('#benchView')) && !(await p.isVisible('.case')));
    await words(p, tag + ' start'); await noScroll(p, tag + ' start'); await shot(p, `t${w}-0-app`);
    // Automated test bench: opening it runs every case; the app keeps where you were
    await p.click('#sampleDesc'); await p.click('#next');
    await p.click('#tabBench'); await p.waitForSelector('#benchSummary[data-done="1"]');
    t(tag + ': test bench runs all 8 cases automatically, all pass', (await txt('#benchSummary')).includes('All 8 tests pass') && (await p.$$('#autorows .verdict.pass')).length === 8);
    t(tag + ': test bench offers manual testing: 9 cases to pick, including your own', (await p.isVisible('.manual')) && (await p.$$('.manual .case')).length === 9 && (await p.isVisible('.case[data-id="own"]')));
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
    await pick('own'); t(tag + ': own case has no sample button', !(await p.$('#sampleDesc')));
    await p.fill('#desc', 'water coming through my ceiling every time it rains'); await p.click('#next');
    t(tag + ': own text is matched live: asks about a flat above', (await txt('.screen h2')) === 'Is there a flat above you?');
    await p.click('#dchips .chip:text-is("No")'); t(tag + ': then Roof leak, with Roofer shown', (await txt('.tile.best .name')) === 'Roof leak' && (await txt('.tile.best')).includes('Roofer'));
    await p.click('.tile.best'); await p.click('[data-q="bulging"][data-a="No"]'); await p.click('[data-q="plaster"][data-a="No"]'); await p.click('#next'); await p.click('[data-day="Mon"]'); await p.click('#next'); await p.click('#submit');
    await p.click('#stepout'); t(tag + ': own description: result shown with no expected answer', (await txt('#result')).includes('no expected answer') && (await txt('#result')).includes('Roofer'));
    t(tag + ': back button returns a step', await (async () => { await p.click('#tabTenant'); await pick('happy'); await p.click('#sampleDesc'); await p.click('#next'); await p.click('#back'); return (await scr()) === 'report'; })());
    t(tag + ': no errors', p.errs.length === 0); if (p.errs.length) console.log(p.errs); await p.close();
  }

  // ---------- Agent assist: test bench and admin view ----------
  const AGENT_CASES = ['happy', 'vague', 'unsure', 'multitrade', 'two', 'bulging', 'mould', 'heating', 'gas', 'none'];
  for (const [w, h] of [[1440, 900], [820, 1100], [390, 844]]) {
    const p = await open('agent.html', w, h), tag = `agent ${w}px`, txt = s => p.textContent(s);
    const finish = async () => { if (await p.isVisible('#toPerson')) await p.click('#toPerson'); else await p.click('#confirm'); };
    const pick = async id => { await p.click('#tabBench'); await p.click(`.case[data-id="${id}"]`); };
    async function runSample(id) { await pick(id); await p.click('#showall'); await p.click('#sample'); await finish(); }
    t(tag + ': 11 calls in the bench, 4 marked high risk; legend shows 6 trades', (await p.$$('.case')).length === 11 && (await p.$$('.case.risk')).length === 4 && (await p.$$('#legend .trade')).length === 6);
    t(tag + ': starts listening, nothing to confirm, admin view locked', (await txt('#tiles')).includes('Listening') && await p.$eval('#confirm', b => b.disabled) && await p.$eval('#tabAdmin', b => b.disabled));
    t(tag + ': opens on the agent screen, test bench hidden', (await p.isVisible('#agentView')) && !(await p.isVisible('#benchView')) && !(await p.isVisible('.case')));
    await words(p, tag + ' start'); await noScroll(p, tag + ' start'); await shot(p, `a${w}-0-app`);
    await p.click('#nextline'); const linesBefore = (await p.$$('.tline')).length;
    await p.click('#tabBench'); await p.waitForSelector('#benchSummary[data-done="1"]');
    t(tag + ': test bench runs all 10 calls automatically, all pass', (await txt('#benchSummary')).includes('All 10 tests pass') && (await p.$$('#autorows .verdict.pass')).length === 10);
    t(tag + ': test bench offers manual testing: 11 calls to pick, including your own', (await p.isVisible('.manual')) && (await p.$$('.manual .case')).length === 11);
    await words(p, tag + ' bench'); await noScroll(p, tag + ' bench'); await shot(p, `a${w}-0-bench`);
    await p.click('#tabAgent'); t(tag + ': back on the agent screen where you left it', (await p.$$('.tline')).length === linesBefore && (await p.isVisible('#agentView')));
    for (const id of AGENT_CASES) {
      await runSample(id);
      await shot(p, `a${w}-${id}-agent`); await words(p, `${tag} ${id} agent`); await noScroll(p, `${tag} ${id} agent`);
      await p.click('#stepout');
      t(`${tag} ${id}: admin view shows Expected = Actual`, (await p.getAttribute('#result', 'class')).includes('pass') && (await txt('#result')).includes('Matches'));
      t(`${tag} ${id}: the flow marks where it decides who comes`, (await p.$$eval('.fstep.decides .decides-label', e => e.map(x => x.textContent))).includes('Decides who comes'));
      await shot(p, `a${w}-${id}-admin`); await words(p, `${tag} ${id} admin`); await noScroll(p, `${tag} ${id} admin`);
      await p.click('#tabAgent');
    }
    // Ceiling: record, bulging, override
    await pick('happy'); await p.click('#nextline');
    t(tag + ': after the problem line, Roof leak first and Leak from flat above second', (await p.$$eval('#tiles .tile .name', e => e.map(x => x.textContent))).join('|') === 'Roof leak|Leak from flat above');
    t(tag + ': "heavy rain" highlighted in the transcript', (await p.$$eval('.tline mark', e => e.map(x => x.textContent))).includes('heavy rain'));
    t(tag + ': flat-above question answered from the property record; flat above ruled out', (await txt('#questions')).includes('Property record: top floor, 4th of 4') && (await p.$$('#tiles .tile.out')).length === 1 && (await txt('.tile.sel .name')) === 'Roof leak');
    t(tag + ': Urgent, due Mon 21 Dec 2026, 09:42', (await txt('#priority .prio')) === 'Urgent' && (await txt('#priority .due')).startsWith('Mon 21 Dec 2026, 09:42'));
    await p.click('#showall'); t(tag + ': no vulnerability or safety panel on this call', !(await p.isVisible('#vulnPanel')) && !(await p.isVisible('#safetyPanel')));
    t(tag + ': access notes from the call; timer 01:43', (await p.inputValue('#access')).includes('Thursdays') && (await txt('#timer')) === 'Call 01:43');
    await p.click('[data-q="bulging"][data-a="Yes"]'); t(tag + ': "bulging" moves it to Emergency, HIGH RISK', (await txt('#priority .prio')) === 'Emergency' && (await txt('#priority')).includes('HIGH RISK') && (await txt('#priority .due')).startsWith('Tue 15 Dec 2026, 09:42'));
    await p.click('[data-q="bulging"][data-a="No"]'); t(tag + ': back to Urgent', (await txt('#priority .prio')) === 'Urgent');
    await p.click('[data-q="flat_above"][data-a="Yes"]'); t(tag + ': agent overrides the record: Leak from flat above, Plumber', (await txt('.tile.sel .name')) === 'Leak from flat above' && (await txt('#priority')).includes('Plumber'));
    await p.click('[data-q="plaster"]').catch(() => {}); await p.click('#confirm'); await p.click('#stepout');
    t(tag + ': admin flags the override as Differs, and the agent answered the deciding question', (await txt('#result')).includes('Differs') && (await txt('#flow')).includes('Asked the deciding question')); await p.click('#tabAgent');
    // Vague: prompt appears mid-call, then clears
    await pick('vague'); await p.click('#nextline');
    t(tag + ': vague: the screen prompts the agent what to ask', (await txt('#questions')).includes('Not enough to match yet') && (await txt('#questions')).includes('What can you see or hear?'));
    await p.click('#nextline'); await p.click('#nextline'); t(tag + ': after more detail: Leak under sink', (await txt('.tile.sel .name')) === 'Leak under sink');
    // Two issues: leave one out
    await pick('two'); await p.click('#showall'); t(tag + ': two issues: Job 1 and Job 2, "Confirm 2 jobs"', (await p.$$('#tiles .tile.sel')).length === 2 && (await txt('#confirm')) === 'Confirm 2 jobs');
    await p.click('#tiles .tile[data-id="extractor_fan"]'); t(tag + ': leaving the fan out: "Confirm job"', (await txt('#confirm')) === 'Confirm job');
    await p.click('#tiles .tile[data-id="extractor_fan"]'); await p.click('#sample'); await p.click('#confirm');
    t(tag + ': two work orders, each summary only its own part', await p.$$eval('.woGrid', g => g.length === 2 && g[0].textContent.includes('My kitchen tap keeps dripping"') && !g[0].textContent.includes('fan') && g[1].textContent.includes('the bathroom fan has stopped working"')));
    // Heating: vulnerability
    await pick('heating'); await p.click('#showall');
    t(tag + ': heating: vulnerability cues shown, Urgent until the agent ticks', (await p.isVisible('#vulnPanel')) && (await txt('#vuln')).includes("Said they're managing with a blanket") && (await txt('#priority .prio')) === 'Urgent');
    await p.check('[data-v="age75"]'); t(tag + ': ticking age makes it Emergency, due Tue 24 Nov 2026, 10:05', (await txt('#priority .prio')) === 'Emergency' && (await txt('#priority .due')).startsWith('Tue 24 Nov 2026, 10:05'));
    await p.uncheck('[data-v="age75"]'); t(tag + ': unticking puts it back to Urgent', (await txt('#priority .prio')) === 'Urgent');
    // Mould: health suggested from the call
    await pick('mould'); await p.click('#showall'); t(tag + ': mould: health answer suggested from the call, Emergency, Awaab\'s Law', (await txt('#questions')).includes('Suggested from the call') && (await txt('#priority .prio')) === 'Emergency');
    // Gas: safety script
    await pick('gas'); await p.click('#nextline'); t(tag + ': gas: safety script with 0800 111 999 shown straight away', (await p.isVisible('#safetyPanel')) && (await txt('#safety')).includes('0800 111 999') && (await txt('#priority .prio')) === 'Emergency');
    // Own
    await pick('own'); t(tag + ': own call: no sample button, a box to type what the tenant says', !(await p.$('#sample')) && (await p.isVisible('#sayInput')));
    await p.fill('#sayInput', "the boiler's broken and there's no heating"); await p.press('#sayInput', 'Enter');
    t(tag + ': typed words are matched: No heating or hot water', (await txt('.tile.sel .name')) === 'No heating or hot water');
    await p.click('#confirm'); await p.click('#stepout'); t(tag + ': own call: result with no expected answer', (await txt('#result')).includes('no expected answer')); await p.click('#tabAgent');
    // Play
    await pick('happy'); await p.click('#play'); await p.waitForTimeout(3000); t(tag + ': playing the call adds lines', (await p.$$('.tline')).length >= 5);
    t(tag + ': no errors', p.errs.length === 0); if (p.errs.length) console.log(p.errs); await p.close();
  }
  await b.close(); srv.close(); console.log(fails ? `${fails} FAILED` : 'All checks pass'); process.exit(fails ? 1 : 0);
})();
