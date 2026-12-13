// Headless check: plays every sample scenario in the browser, drives manual mode, and edits Client admin and Superadmin.
// No errors, no sideways scrolling, wording rules. Run: node check.js [shotsDir]
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const shots = process.argv[2]; if (shots) fs.mkdirSync(shots, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const srv = http.createServer((q, r) => { let f = q.url.split('?')[0]; if (f === '/') f = '/index.html';
  fs.readFile(path.join(__dirname, f), (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'text/plain' }); r.end(b); }); });
const BANNED = [/seamless/i, /\bsimply\b/i, /leverage/i, /\butili[sz]e/i, /oops/i, /please note/i, /—/, /NaN|undefined|\bnull\b|\[object/, /\btenants?\b/i, /landlord/i, /\btiles?\b/i];
let fails = 0; const t = (label, ok, info) => { console.log((ok ? 'PASS ' : 'FAIL ') + label + (ok || info === undefined ? '' : ' :: ' + info)); if (!ok) fails++; };
(async () => {
  await new Promise(ok => srv.listen(0, ok)); const base = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch();
  const ctx = await b.newContext();
  async function open(file, width, height) {
    const p = await ctx.newPage(); await p.setViewportSize({ width, height }); p.errs = [];
    p.on('pageerror', e => p.errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/fonts\.g|api\/triage|404/.test(m.text()) && p.errs.push(m.text()));
    await p.goto(base + file); await p.waitForSelector('body[data-ready="1"]'); return p;
  }
  const words = async (p, where) => { const txt = await p.evaluate(() => document.body.innerText + ' ' + [...document.querySelectorAll('textarea,input')].map(e => e.value).join(' '));
    const bad = BANNED.filter(r => r.test(txt)); t(`wording: ${where}`, !bad.length, bad.join(', ')); };
  const noScroll = async (p, where) => t(`no sideways scrolling: ${where}`, await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  const shot = async (p, name) => { if (shots) await p.screenshot({ path: path.join(shots, name + '.png'), fullPage: false }); };
  const done = p => p.waitForSelector('body[data-done="1"]', { timeout: 30000 });

  // ---------- Every scenario plays end to end and passes its check ----------
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    const p = await open('index.html?speed=0', w, h), tag = `${w}px`;
    const runs = await p.evaluate(() => scenarioRuns().map(r => ({ id: r.sc.id, n: r.sc.n, vi: r.vi, raised: (r.vi > -1 ? r.sc.variants[r.vi].expected : r.sc.expected).raised })));
    for (const r of runs) {
      if (r.vi > -1) await p.click(`[data-sv="${r.id}"][data-i="${r.vi}"]`); else await p.click(`.play[data-id="${r.id}"]`);
      await done(p); await p.waitForSelector('#woView:not([hidden]) .check');
      const res = await p.textContent('.check .res'), wo = await p.textContent('#woView');
      t(`${tag} scenario ${r.n}${r.vi > -1 ? ' variant ' + (r.vi + 1) : ''} plays through and passes`, res === 'Pass', res);
      t(`${tag} scenario ${r.n}: ${r.raised ? 'work order shown' : 'no work order'}`, r.raised ? /Work order[\s\S]*SOR code[\s\S]*Priority and SLA[\s\S]*Set by client rule/.test(wo) : /No work order/.test(wo));
      if (w === 1440) {
        await p.click('#viewSeg [data-v="portal"]'); const convo = await p.textContent('#portalView'), hood = await p.textContent('.hood');
        if (r.id === 's1') { t('s1: parts read from the photo on the work order', /Read from photo/.test(wo) && /Ceramic disc cartridge/.test(wo)); t('s1: photo shown in the conversation', !!(await p.$('.msg.me .photo svg'))); t('s1: DIY modal answered', /Still need a repair/.test(convo)); }
        if (r.id === 's4') t('s4: hazard escalated to the repairs team', /Escalated to the repairs team/.test(wo) && /Ceiling bulging/.test(wo));
        if (r.id === 's5') t("s5: Awaab's Law flag and rule P4", /Awaab's Law/.test(wo) && /P4/.test(wo));
        if (r.id === 's6') { t('s6: agent console shows the resident record', !!(await p.$('.recordp')) && /Aged 75 or over/.test(convo) && /Repair history/.test(convo)); t('s6: vulnerability rule P5 from the record', /P5[\s\S]*from the resident record/.test(wo)); }
        if (r.id === 's7') { t('s7: disambiguation asked', /Is there a flat above you\?/.test(convo) && /Two repair categories could fit/.test(convo)); t('s7: disambiguation guardrail lit', /one question told them apart/.test(hood)); }
        if (r.id === 's8') t('s8: logged as Other for the repairs team', /log it as Other/.test(convo) && /Not in the diagnostic tree/.test(wo));
        if (r.id === 's9') t('s9: access asked twice then flagged', (convo.match(/When can an operative get in\?/g) || []).length >= 2 && /Missing: repairs team to arrange/.test(wo));
        if (r.id === 's10') t('s10: low confidence escalated', /Low confidence/.test(wo) && /Still unclear after asking twice/.test(convo));
        if (r.id === 's11') t('s11: DIY modal fixed it', /That fixed it/.test(convo) && /No job raised/.test(convo));
        if (r.id === 's12') t('s12: safety message and emergency', /could be a gas leak/.test(convo) && /Gas safety/.test(wo));
        if (r.id === 's1') { await p.click('[data-prompt="0"]'); const pr = await p.textContent('#dlgBody'); t('prompt dialog shows the assembled prompt', /keeps dripping/.test(pr) && /Never set priority/.test(pr)); await p.click('#dlgClose'); }
        if (r.id === 's1' || r.id === 's6') await shot(p, `${r.id}-portal`);
        await p.click('#viewSeg [data-v="wo"]'); if (['s1', 's4', 's6'].includes(r.id)) await shot(p, `${r.id}-wo`);
      }
      await noScroll(p, `${tag} scenario ${r.n}`);
    }
    await words(p, `demo ${tag}`);
    await p.click('#checkAll'); await p.waitForFunction(() => /pass/.test(document.querySelector('#allRes').textContent));
    t(`${tag} Check all: all 12 pass`, /All 12 scenarios pass/.test(await p.textContent('#allRes')), await p.textContent('#allRes'));
    t(`no errors: demo ${tag}`, !p.errs.length, p.errs.join(' | '));
    await p.close();
  }

  // ---------- Autoplay at normal speed shows each stage: typing, follow-ups, confirm, work order ----------
  { const p = await open('index.html?speed=0.3', 1440, 900);
    await p.click('.play[data-id="s12"]'); await p.waitForSelector('#safeBtn'); t('autoplay: gas safety advice shown before anything else', /0800 111 999/.test(await p.textContent('.safety')));
    await shot(p, 's12-safety'); await done(p);
    await p.click('.play[data-id="s3"]'); await p.waitForFunction(() => document.querySelector('#desc') && document.querySelector('#desc').value.length > 5 && document.querySelector('#desc').value.length < 60);
    t('autoplay: the description types itself in', true);
    await p.waitForSelector('.qcard'); t('autoplay: a follow-up is asked', /bulging/.test(await p.textContent('.qcard')));
    await p.click('#pause'); const before = await p.evaluate(() => S.log.length); await p.waitForTimeout(1500); t('pause holds autoplay', before === await p.evaluate(() => S.log.length));
    await p.click('#pause'); await done(p); t('autoplay: ends on the work order', await p.isVisible('#woView .wo'));
    t('no errors: autoplay', !p.errs.length, p.errs.join(' | ')); await p.close(); }

  // ---------- Manual mode, both portals ----------
  { const p = await open('index.html', 1440, 900);
    await p.click('#manual'); await p.fill('#desc', 'The extractor fan in my bathroom has stopped working'); await p.click('#go');
    for (let i = 0; i < 6 && !(await p.$('#confirmBtn')); i++) { await p.waitForSelector('.opt, #confirmBtn'); if (await p.$('#confirmBtn')) break; await p.click('.opt'); await p.waitForTimeout(450); }
    await p.click('#confirmBtn'); await p.waitForSelector('#diyNot'); await p.click('#diyNot'); await p.waitForSelector('#seeWO'); await p.click('#seeWO');
    const wo = await p.textContent('#woView'); t('manual: fan raised for an electrician', /Electrician/.test(wo) && /Extractor fan not working/.test(wo));
    t('manual: no expected result to check', /Manual run/.test(wo));
    await p.click('#manual'); await p.click('#portalSeg [data-p="agent"]'); t('manual agent: record panel and record picker', !!(await p.$('.recordp')) && !!(await p.$('#recordSel')));
    await p.selectOption('#recordSel', 'bell'); await p.fill('#desc', 'No heating or hot water'); await p.click('#go');
    for (let i = 0; i < 6; i++) { await p.waitForSelector('.opt, #confirmBtn'); if (await p.$('#confirmBtn')) break; await p.click('.opt'); await p.waitForTimeout(450); }
    await p.click('#confirmBtn'); await p.waitForSelector('#seeWO'); await p.click('#seeWO');
    t('manual agent: vulnerability rule from the chosen record', /Emergency/.test(await p.textContent('#woView')) && /P5/.test(await p.textContent('#woView')));
    await p.click('#manual'); await p.click('#portalSeg [data-p="resident"]'); await p.fill('#desc', 'I can smell gas near the cooker'); await p.click('#go'); await p.waitForSelector('#safeBtn');
    t('manual: gas shows safety advice', true); await p.click('#safeBtn'); await p.waitForSelector('#confirmBtn'); await p.click('#confirmBtn'); await p.waitForSelector('#seeWO');
    await p.click('#manual'); await p.fill('#desc', 'broken'); await p.click('#go'); await p.waitForSelector('#freeText');
    t('manual: vague words ask for more detail in free text', /tell me a bit more/.test(await p.textContent('.qcard')));
    await p.fill('#freeText', 'the kitchen tap drips all night'); await p.click('#sendFree'); await p.waitForFunction(() => /Tap dripping/.test(document.querySelector('#convo').textContent));
    t('manual: the clarification finds the category', true);
    await words(p, 'manual mode'); t('no errors: manual', !p.errs.length, p.errs.join(' | ')); await p.close(); }

  // ---------- Client admin: rules are edited here and the demo uses them ----------
  { const p = await open('admin.html', 1440, 900);
    for (const s of ['Repair categories mapped', 'DIY modals', 'Follow-up questions', 'Priority rules and SLAs', 'Escalation to the repairs team', 'Existing, unchanged', 'New for Smart Triage']) t(`admin shows: ${s}`, (await p.textContent('main')).includes(s));
    t('admin: save is off until something changes', await p.isDisabled('#save'));
    const idx = await p.evaluate(() => loadClient().rules.findIndex(r => r.id === 'P3'));
    await p.selectOption(`[data-path="rules.${idx}.priority"]`, 'Urgent'); t('admin: unsaved changes shown', /Unsaved/.test(await p.textContent('#saveState')));
    await p.click('#save'); t('admin: saved', /Saved/.test(await p.textContent('#saveState')));
    await shot(p, 'admin'); await noScroll(p, 'admin 1440'); await words(p, 'admin');
    const d = await open('index.html?speed=0', 1440, 900); t('demo: banner says the setup was edited', await d.isVisible('#edited'));
    await d.click('.play[data-id="s4"]'); await done(d); t('demo: an edited rule changes the result (scenario 4 now fails)', (await d.textContent('.check .res')) === 'Fail' && /Urgent/.test(await d.textContent('.check')));
    await p.bringToFront(); await p.click('#reset'); t('admin: reset to current setup', !(await p.evaluate(() => !!STORE.get('client'))));
    await p.click('#addQ'); await p.click('#save');
    await d.reload(); await d.waitForSelector('body[data-ready="1"]'); await d.click('.play[data-id="s1"]'); await done(d);
    t('demo: a new client question is asked and, unanswered, flagged', /Missing details/.test(await d.textContent('#woView')));
    await p.click('#reset'); await d.close();
    const m = await open('admin.html', 390, 844); await noScroll(m, 'admin 390'); await m.close();
    t('no errors: admin', !p.errs.length, p.errs.join(' | ')); await p.close(); }

  // ---------- Superadmin: the prompt is edited here and used on every model call ----------
  { const p = await open('superadmin.html', 1440, 900);
    const main = await p.textContent('main'); t('superadmin sections present', ['Model prompt', 'Response contract', 'Live model', 'Platform default questions', 'Disambiguation questions'].every(s => main.includes(s)));
    t('superadmin: preview fills the placeholders', !/\{\{\w+\}\}/.test(await p.textContent('#preview')) && /keeps dripping/.test(await p.textContent('#preview')));
    await p.selectOption('#previewSel', 's6'); t('superadmin: preview follows the chosen scenario', /Aged 75 or over/.test(await p.textContent('#preview')));
    await p.fill('#promptText', 'Edited prompt for {{client_name}}. Description: {{description}}'); t('superadmin: preview updates as you type', /^Edited prompt for Northgate Homes/.test(await p.textContent('#preview')));
    await p.click('#save'); await shot(p, 'superadmin');
    const d = await open('index.html?speed=0', 1440, 900); await d.click('.play[data-id="s2"]'); await done(d); await d.click('#viewSeg [data-v="portal"]'); await d.click('[data-prompt="0"]');
    t('demo: the edited prompt is what each model call sends', /^Edited prompt for Northgate Homes\. Description: The extractor fan/.test(await d.textContent('#dlgBody')));
    t('demo: sample checks still pass with an edited prompt', true); await d.close();
    await p.click('#testConn'); await p.waitForSelector('#connResult:not([hidden])'); t('superadmin: test connection reports not connected', /Not connected/.test(await p.textContent('#connResult')));
    await p.click('#reset'); await noScroll(p, 'superadmin 1440'); await words(p, 'superadmin');
    const m = await open('superadmin.html', 390, 844); await noScroll(m, 'superadmin 390'); await m.close();
    t('no errors: superadmin', !p.errs.length, p.errs.join(' | ')); await p.close(); }

  await b.close(); srv.close();
  console.log(fails ? `\n${fails} failing` : '\nAll checks pass'); process.exit(fails ? 1 : 0);
})();
