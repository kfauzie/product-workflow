// Benchmark your AI agent: headless check (~30s). Starts the server with no API key and checks
// (1) the walkthrough plays itself to Results, (2) clicking before an auto-click moves on at once with no double steps,
// (3) adding your own question, and the Results layout, (4) the logo starting again. Run: node beat-fin/check.js
const { chromium } = require('playwright'); const { spawn } = require('child_process'); const path = require('path');
const PORT = 8093;
(async () => {
  const env = Object.assign({}, process.env, { PORT: String(PORT), ANTHROPIC_API_KEY: '' });
  const srv = spawn(process.execPath, [path.join(__dirname, 'server.js')], { env, stdio: 'pipe' });
  await new Promise((ok, no) => { srv.stdout.once('data', ok); srv.once('exit', () => no(new Error('The server did not start (is port ' + PORT + ' in use?)'))); });
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && !/status of 50[23]|status of 404/.test(m.text()) && errs.push(m.text()));
  const t = (label, ok) => { console.log((ok ? 'PASS ' : 'FAIL ') + label); if (!ok) errs.push(label); };
  const txt = (s) => p.textContent(s);
  const on = (id) => p.$eval('#' + id, (e) => e.classList.contains('on'));

  // 1. The walkthrough plays itself at real speed
  await p.goto(`http://localhost:${PORT}/`); await p.waitForSelector('body[data-ready="1"]');
  t('tab and header: Benchmark your agent, with the Fin logo', (await p.title()) === 'Benchmark your agent' && (await txt('.brand')).trim() === 'Benchmark your agent' && await p.$eval('.brand img', (i) => i.naturalWidth > 0));
  t('no stepper, no spreadsheet upload, no "test questions", no "50 test conversations", no "Generate test conversations" option',
    await p.evaluate(() => { const h = document.documentElement.outerHTML; return !document.querySelector('.stepper') && !/spreadsheet|upload|test questions|50 test conversations|Generate test conversations|They run on both|anonymised/i.test(h); }));
  t('Connect: title, subtitle, heading, two fields, help line', (await txt('.hero h1')) === 'Benchmark your AI agent' && (await txt('.hero .sub')) === 'Think your agent can beat Fin?' && (await txt('.connect h2')) === 'Connect your agent' && (await p.$$eval('.field span', (s) => s.map((x) => x.textContent).join('|'))) === 'Endpoint URL|API key');
  await p.waitForFunction(() => document.querySelector('#apikey').value === 'sk-live-••••••••4f2a', null, { timeout: 8000 });
  t('fields typed themselves in', (await p.inputValue('#endpoint')) === 'https://api.yourcompany.com/agent');
  await p.waitForSelector('#scrim.on', { timeout: 3000 }); const shown = Date.now();
  t('then Connect was clicked automatically: the Allow pop-up', (await txt('#mTitle')) === 'Allow Fin to send test conversations to your agent?');
  await p.waitForFunction(() => document.querySelector('#connectBtn').textContent === 'Connecting…', null, { timeout: 4000 });
  t('Allow clicked automatically after about 1.9 seconds (15% faster)', Math.abs(Date.now() - shown - Math.round(2180 * 0.85)) < 600);
  await p.waitForSelector('#s-generate.on', { timeout: 4000 });
  t('generating screen with its heading, test cases appearing one by one', (await txt('#s-generate h1')) === 'Generating test cases from your past help desk conversations…' && (await p.$$('#genlist li')).length < 10);
  await p.waitForSelector('#s-testset.on', { timeout: 12000 });
  t('then the test cases to confirm, the connected bar, and Add your own question', (await p.$$('#tlist li')).length === BFN() && (await txt('#connbar')).includes('Your agent is connected · api.yourcompany.com/agent') && await p.isVisible('#showAdder'));
  await p.waitForSelector('#s-run.on', { timeout: 4000 });
  t('Run test clicked automatically; run line under the heading', (await txt('#s-run .sub')) === 'This takes a few seconds. Your agent and Fin get the same test conversations, and a judge then checks every answer against your knowledge base, support articles and playbooks in your help desk.');
  t('that line appears only on the run screen', (await p.evaluate(() => document.body.innerHTML.split('judge then checks').length - 1)) === 1);
  await p.waitForSelector('#s-results.on', { timeout: 15000 });
  await p.waitForTimeout(3000);
  t('the walkthrough stops on Results', await on('s-results'));

  // Results layout
  t('headline is just the two pass rates: Your agent 66% (orange), Fin 90% (blue)', (await txt('.rate.you .who')) === 'Your agent' && (await txt('#youPct')) === '66%' && (await txt('.rate.fin .who')) === 'Fin' && (await txt('#finPct')) === '90%'
    && await p.evaluate(() => getComputedStyle(document.querySelector('#youPct')).color === 'rgb(242, 107, 29)' && getComputedStyle(document.querySelector('#finPct')).color === 'rgb(37, 99, 235)'));
  t('no Run again, no "passed 33 of 50" sentence, no "more tests" line', !(await p.$('#runAgain')) && !(await txt('#s-results')).includes('passed 33') && !(await txt('#s-results')).includes('more tests'));
  t('three labelled areas: Test cases (grey), Your agent (orange header and border), Fin (logo in blue header, blue border)', (await txt('#casesArea .area-label')) === 'Test cases' && (await txt('#youArea .ch')) === 'Your agent' && (await p.getAttribute('#finArea .ch img', 'src')) === 'assets/fin-logo-white.svg'
    && await p.evaluate(() => { const g = (s, k) => getComputedStyle(document.querySelector(s))[k]; return g('#casesArea', 'backgroundColor') === 'rgb(238, 236, 230)' && g('#youArea .ch', 'backgroundColor') === 'rgb(242, 107, 29)' && g('#youArea', 'borderTopColor') === 'rgb(242, 107, 29)' && g('#finArea .ch', 'backgroundColor') === 'rgb(37, 99, 235)' && g('#finArea', 'borderTopColor') === 'rgb(37, 99, 235)'; }));
  t('reply bubbles: orange for your agent, blue for Fin; customer bubbles look the same in both', await p.evaluate(() => { const g = (s) => getComputedStyle(document.querySelector(s)); return g('#youArea .msg.agent').borderTopColor === 'rgb(251, 207, 174)' && g('#finArea .msg.agent').borderTopColor === 'rgb(195, 212, 253)' && g('#youArea .msg.customer').backgroundColor === g('#finArea .msg.customer').backgroundColor && g('#youArea .msg.customer').fontSize === g('#finArea .msg.customer').fontSize; }));
  t('both threads start with the same customer message', (await txt('#youArea .msg.customer')) === (await txt('#finArea .msg.customer')));
  t('Pass/Fail and the reason sit at the bottom of each thread', await p.evaluate(() => ['#youArea', '#finArea'].every((s) => { const a = document.querySelector(s + ' .swap'); return a.lastElementChild.classList.contains('verdict') && /^(Pass|Fail)$/.test(a.lastElementChild.querySelector('.pill').textContent); })));
  t('Test 1: your agent Fail, Fin Pass, whole conversations', (await txt('#youArea .pill')) === 'Fail' && (await txt('#finArea .pill')) === 'Pass' && (await p.$$('#youArea .msg')).length === 4 && (await txt('#youArea')).includes("Really? It's only been 20 days."));
  await p.click('.case[data-i="4"]'); t('clicking a row opens it: Fin fails the non-profit test', (await txt('#testhead h2')) === 'Non-profit discount' && (await txt('#finArea .pill')) === 'Fail');
  t('no Demo mode line; the sample-data line stays', !(await txt('#note')).includes('Demo mode') && (await txt('#note')).includes('Sample data'));
  t('no sideways scrolling at laptop width', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

  // 2. Clicking before an auto-click moves on at once, with nothing happening twice
  await p.goto(`http://localhost:${PORT}/`); await p.waitForSelector('body[data-ready="1"]');
  await p.waitForTimeout(900); await p.click('#connectBtn');
  t('clicking Connect while typing fills the fields and opens the pop-up at once', await p.isVisible('#scrim.on') && (await p.inputValue('#apikey')) === 'sk-live-••••••••4f2a');
  await p.click('#mAllow'); t('clicking Allow moves on at once', (await txt('#connectBtn')) === 'Connecting…');
  await p.waitForTimeout(2600); t('the pending auto-click did not fire a second time', !(await p.isVisible('#scrim.on')));
  await p.waitForSelector('#s-testset.on', { timeout: 12000 });
  await p.click('#runBtn'); t('clicking Run test moves on at once', await on('s-run'));
  await p.waitForSelector('#s-results.on', { timeout: 15000 }); t('and still ends on Results', true);

  // 3. Add your own question pauses the auto-click and joins the run
  await p.goto(`http://localhost:${PORT}/`); await p.waitForSelector('body[data-ready="1"]');
  await p.waitForSelector('#s-testset.on', { timeout: 20000 }); await p.click('#showAdder');
  await p.click('#addQ'); t('an empty question is not added', (await txt('#hint')) !== '');
  await p.fill('#newQ', 'Can I pay in instalments?'); await p.press('#newQ', 'Enter');
  t('the question joins the list, marked Added by you', (await p.$$('#tlist li')).length === BFN() + 1 && (await txt('#tlist li:last-child')).includes('Added by you'));
  await p.waitForTimeout(2600); t('once you add a question, Run test waits for you', await on('s-testset'));
  await p.click('#runBtn'); await p.waitForSelector('#s-results.on', { timeout: 10000 });
  t('it is in the results: 51 test cases, rates recalculated (65% and 88%)', (await p.$$('.case')).length === 51 && (await txt('#youPct')) === '65%' && (await txt('#finPct')) === '88%');
  await p.click('.case[data-i="50"]'); t('its help desk line says there is an article on it', (await txt('#testhead .policy')).includes('Your help desk has an article that answers this question') && (await txt('#testhead .policy')).startsWith('What your help desk resources say:'));
  await p.click('#disconnect'); t('Disconnect goes back to Connect', await on('s-connect') && !(await p.isVisible('#connbar')));


  // 4. The logo leads back to the beginning, from any screen, and the walkthrough starts again
  await p.waitForSelector('#s-testset.on', { timeout: 20000 }); await p.click('#runBtn'); await p.waitForTimeout(800);
  t('the logo is a link with a pointer', (await p.$eval('#home', (e) => e.tagName)) === 'A' && (await p.$eval('#home', (e) => getComputedStyle(e).cursor)) === 'pointer');
  await p.click('#home'); t('clicking the logo mid-run goes back to Connect, not connected', await on('s-connect') && !(await p.isVisible('#connbar')) && p.url().endsWith(`:${PORT}/`));
  await p.waitForTimeout(3000); t('the stopped run does not jump to Results', await on('s-connect'));
  await p.waitForSelector('#scrim.on', { timeout: 8000 }); t('the walkthrough plays again from the start', (await p.inputValue('#endpoint')) === 'https://api.yourcompany.com/agent');
  await p.click('#home'); t('the logo also closes the pop-up', !(await p.isVisible('#scrim.on')) && await on('s-connect'));

  await b.close(); srv.kill();
  console.log(errs.length ? `\n${errs.length} problem(s):\n` + errs.join('\n') : '\nNo errors'); process.exit(errs.length ? 1 : 0);
})();
function BFN() { return require('./data.js').CASES.length; }
