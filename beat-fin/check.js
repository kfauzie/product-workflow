// Benchmark your AI agent: headless check (~10s). Starts the server with no API key, clicks through the flow, finds no errors.
// Run: node beat-fin/check.js
const { chromium } = require('playwright'); const { spawn } = require('child_process'); const path = require('path');
const PORT = 8093;
(async () => {
  const env = Object.assign({}, process.env, { PORT: String(PORT), ANTHROPIC_API_KEY: '' });
  const srv = spawn(process.execPath, [path.join(__dirname, 'server.js')], { env, stdio: 'pipe' });
  await new Promise((ok) => srv.stdout.once('data', ok));
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && !/status of 50[23]|status of 404/.test(m.text()) && errs.push(m.text()));
  const t = (label, ok) => { console.log((ok ? 'PASS ' : 'FAIL ') + label); if (!ok) errs.push(label); };
  const txt = (s) => p.textContent(s);
  await p.goto(`http://localhost:${PORT}/?fast=1`); await p.waitForSelector('body[data-ready="1"]');
  t('title and name: Benchmark your AI agent', (await p.title()) === 'Benchmark your AI agent' && (await txt('.brand')).includes('Benchmark your AI agent'));
  t('Inter loads as a web font', await p.evaluate(async () => { await document.fonts.ready; return [...document.fonts].some((f) => f.family.replace(/"/g, '') === 'Inter' && f.status === 'loaded'); }));
  t('Connect: headline and line underneath', (await txt('.hero h1')) === 'Think your agent can beat Fin?' && (await txt('.hero .sub')) === 'Run your agent and Fin on the same questions, scored by the same judge.');
  t('before connecting: no "connected" box, no Next, no question box', !(await p.isVisible('#connectedBox')) && !(await p.isVisible('#toTestSet')) && !(await p.isVisible('#adder')));
  await p.click('#uploadBtn'); t('spreadsheet option shows a note', (await txt('#toast')).includes('Spreadsheet upload'));
  await p.click('#connectBtn'); t('sign-in pop-up asks to allow Fin', (await txt('#mTitle')) === 'Allow Fin to send test questions to your agent?');
  await p.click('#mCancel'); t('Cancel closes it and keeps the connect button', !(await p.isVisible('#scrim')) && await p.isVisible('#connectBtn'));
  await p.click('#connectBtn'); await p.click('#mAllow'); await p.waitForSelector('#connectedBox:not([hidden])');
  t('after Allow: "Your agent is connected" and Next', (await txt('#connected')).includes('Your agent is connected') && await p.isVisible('#toTestSet'));
  await p.click('#toTestSet');
  t('Test set: Fin\'s test set selected by default, 50 questions, 5 shown', (await txt('.option')).includes("Fin's test set") && (await txt('.option')).includes('Default') && (await txt('#qCount')) === '50 questions' && (await p.$$('#qlist li')).length === 5);
  await p.click('#showAdder'); await p.click('#addQ'); t('an empty question is not added', (await p.$$('#qlist li')).length === 5 && (await txt('#hint')) !== '');
  await p.fill('#newQ', 'Can I pay by bank transfer?'); await p.press('#newQ', 'Enter');
  t('an added question joins the list and the count', (await p.$$('#qlist li')).length === 6 && (await txt('#qCount')) === '51 questions' && (await txt('#qlist li:last-child')).includes('Added by you'));
  await p.click('#qlist li:last-child .rm'); t('it can be removed', (await p.$$('#qlist li')).length === 5 && (await txt('#qCount')) === '50 questions');
  await p.click('#runBtn'); t('Run screen shows each question', (await p.$$('#runlist li')).length === 5 && (await txt('#runTitle')) === 'Running 50 questions');
  await p.waitForSelector('#s-results.on', { timeout: 8000 });
  t('Results open on their own with the headline', (await txt('#headline')) === 'Your agent passed 33 of 50. Fin passed 45.');
  t('pass rates 66% and 90%', (await txt('#youPct')) === '66%' && (await txt('#finPct')) === '90%');
  t('no key: the note says the scores were prepared in advance', (await txt('#note')).includes('Demo mode'));
  t('5 rows, each with Pass/Fail words for both agents', (await p.$$('.case')).length === 5 && await p.$$eval('.case', (rs) => rs.every((r) => r.querySelectorAll('.pill').length === 2 && [...r.querySelectorAll('.pill')].every((x) => /^(Pass|Fail)$/.test(x.textContent)))));
  t('first case open: question, your answer large with verdict and reason, Fin smaller beside it', (await txt('#detail')).includes('annual plan 20 days ago') && (await txt('#detail .pill')) === 'Fail' && (await txt('#finPanel .pill')) === 'Pass'
    && await p.evaluate(() => parseFloat(getComputedStyle(document.querySelector('#detail .answer')).fontSize) > parseFloat(getComputedStyle(document.querySelector('#finPanel .answer')).fontSize)));
  await p.click('.case[data-i="4"]'); t('clicking a row opens it: Fin fails the non-profit case', (await txt('#detail')).includes('registered charity') && (await txt('#finPanel .pill')) === 'Fail' && (await p.getAttribute('.case[data-i="4"]', 'class')).includes('open'));
  t('Pass is green and Fail red', await p.evaluate(() => getComputedStyle(document.querySelector('.pill.Pass')).color === 'rgb(21, 128, 61)' && getComputedStyle(document.querySelector('.pill.Fail')).color === 'rgb(185, 28, 28)'));
  t('no sideways scrolling at laptop width', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  t('no technical words on screen', await p.evaluate(() => !/\b(API|endpoint|LLM|JSON|token)\b/i.test(document.body.innerText)));
  await p.click('#runAgain'); await p.waitForSelector('#s-results.on', { timeout: 8000 }); t('Run again runs and returns to Results', (await txt('#headline')).includes('33 of 50'));
  await b.close(); srv.kill();
  console.log(errs.length ? `\n${errs.length} problem(s):\n` + errs.join('\n') : '\nNo errors'); process.exit(errs.length ? 1 : 0);
})();
