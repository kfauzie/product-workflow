// Saves one image per screen into design/, most important first. Run: node beat-fin/capture.js
const { chromium } = require('playwright'); const { spawn } = require('child_process'); const path = require('path');
const PORT = 8094, OUT = path.join(__dirname, 'design');
(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, 'server.js')], { env: Object.assign({}, process.env, { PORT: String(PORT), ANTHROPIC_API_KEY: '' }) });
  await new Promise((ok) => srv.stdout.once('data', ok));
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const shot = async (name, wait = 900) => { await p.waitForTimeout(wait); await p.screenshot({ path: path.join(OUT, name) }); };
  await p.goto(`http://localhost:${PORT}/`); await p.waitForSelector('body[data-ready="1"]'); await p.evaluate(() => document.fonts.ready);
  await p.waitForFunction(() => document.querySelector('#apikey').value.endsWith('4f2a'), null, { timeout: 8000 });
  await shot('2-connect.png', 300);
  await p.click('#connectBtn'); await shot('3-connect-allow.png', 500);
  await p.click('#mAllow'); await p.waitForSelector('#s-testset.on'); await shot('4-test-set.png');
  await p.click('#runBtn'); await p.waitForTimeout(1500); await p.screenshot({ path: path.join(OUT, '5-run.png') });
  await p.waitForSelector('#s-results.on', { timeout: 15000 }); await shot('1-results.png', 1200);
  await b.close(); srv.kill();
})();
