// Copies the shared rules (config.js), shared code (ui.js) and shared styles (ui.css) into the repairs portal,
// so it stays one self-contained file. Run: node sync.js
const fs = require('fs'), path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const parts = { CONFIG: read('config.js'), UI: read('ui.js'), UICSS: read('ui.css') };
for (const f of ['tenant.html']) {
  const p = path.join(__dirname, f); let s = fs.readFileSync(p, 'utf8');
  for (const [k, v] of Object.entries(parts)) {
    const re = new RegExp(`/\\* ${k} START \\*/[\\s\\S]*?/\\* ${k} END \\*/`);
    if (re.test(s)) s = s.replace(re, () => `/* ${k} START */\n${v}/* ${k} END */`);
  }
  fs.writeFileSync(p, s); console.log('synced', f);
}
