// Saves one image per screen into design/, most important first. Run: node beat-fin/capture.js
const { chromium } = require('playwright'); const { spawn } = require('child_process'); const path = require('path');
const PORT = 8094, OUT = path.join(__dirname, 'design');
(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, 'server.js')], { env: Object.assign({}, process.env, { PORT: String(PORT), ANTHROPIC_API_KEY: '' }) });
  await new Promise((ok) => srv.stdout.once('data', ok));
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const shot = async (name) => { await p.waitForTimeout(1000); await p.screenshot({ path: path.join(OUT, name) }); };
  await p.goto(`http://localhost:${PORT}/?fast=1`); await p.waitForSelector('body[data-ready="1"]'); await p.evaluate(() => document.fonts.ready);
  await shot('2-connect.png');
  await p.click('#connectBtn'); await shot('3-connect-allow.png');
  await p.click('#mAllow'); await p.waitForSelector('#connectedBox:not([hidden])'); await p.click('#toTestSet');
  await p.click('#showAdder'); await p.fill('#newQ', 'Can I pay by bank transfer?'); await p.press('#newQ', 'Enter'); await shot('4-test-set.png');
  await p.click('#qlist li:last-child .rm');
  await p.goto(`http://localhost:${PORT}/`); await p.waitForSelector('body[data-ready="1"]');
  await p.click('#connectBtn'); await p.click('#mAllow'); await p.waitForSelector('#connectedBox:not([hidden])'); await p.click('#toTestSet'); await p.click('#runBtn');
  await p.waitForTimeout(1900); await p.screenshot({ path: path.join(OUT, '5-run.png') });
  await p.waitForSelector('#s-results.on', { timeout: 15000 }); await shot('1-results.png');
  await b.close(); srv.kill();
})();
