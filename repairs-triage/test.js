// Unit tests: rules, matching and the concept's test cases. Run: node test.js
const fs = require('fs'), path = require('path'), R = require('./config.js');
let fails = 0; const t = (label, ok) => { console.log((ok ? 'PASS ' : 'FAIL ') + label); if (!ok) fails++; };
const cfg = fs.readFileSync(path.join(__dirname, 'config.js'), 'utf8');
for (const f of ['tenant.html']) t(f + ' carries the same config as config.js', fs.readFileSync(path.join(__dirname, f), 'utf8').includes('/* CONFIG START */\n' + cfg + '/* CONFIG END */'));

// The landing page links both prototypes
const idx = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
t('landing page links the portal as a tenant and as a call centre agent', idx.includes('href="tenant.html"') && idx.includes('href="tenant.html?as=agent"'));
t('agent.html sends call centre agents to the same portal', fs.readFileSync(path.join(__dirname, 'agent.html'), 'utf8').includes('url=tenant.html?as=agent'));
for (const f of ['tenant.html']) for (const part of ['ui.js', 'ui.css']) t(`${f} carries the same ${part}`, fs.readFileSync(path.join(__dirname, f), 'utf8').includes(fs.readFileSync(path.join(__dirname, part), 'utf8')));

// The concept page's test cases (section 7), word for word.
const cases = [
  ['Roof leak', {}, false, 'Roofer', 'Urgent'],
  ['Roof leak', { bulging: 'Yes' }, false, 'Roofer', 'Emergency'],
  ['Damp and mould', { health: 'Yes' }, false, 'Damp and mould surveyor', 'Emergency'],
  ['No heating or hot water', {}, true, 'Gas engineer', 'Emergency'],
  ['Tap dripping', {}, false, 'Plumber', 'Routine'],
  ['Extractor fan not working', {}, false, 'Electrician', 'Routine'],
];
for (const [name, ans, vuln, trade, prio] of cases) {
  const p = R.PROBLEMS.find(x => x.name === name), r = R.triage(p.id, ans, vuln);
  t(`${name} ${JSON.stringify(ans)}${vuln ? ' vulnerable' : ''} -> ${trade}, ${prio}`, r.problem.trade === trade && r.priority === prio);
}
// Override paths: answers can only raise, never lower.
for (const p of R.PROBLEMS) {
  const base = R.triage(p.id, {}, false).priority;
  for (const q of p.questions) for (const o of q.options) {
    const r = R.triage(p.id, { [q.id]: o }, false);
    if (R.PRIORITY[r.priority].rank < R.PRIORITY[base].rank) t(`${p.id}.${q.id}=${o} lowers priority`, false);
  }
  if (R.PRIORITY[R.triage(p.id, {}, true).priority].rank < R.PRIORITY[base].rank) t(p.id + ' vulnerable lowers priority', false);
}
t('no answer or vulnerability lowers any priority (checked every option)', true);
t('vulnerability only raises problems named in the rule', R.triage('tap_dripping', {}, true).priority === 'Routine');
t('Tap: water under the sink raises Routine to Urgent', R.triage('tap_dripping', { leak_floor: 'Yes' }).priority === 'Urgent');
t('a hazard routes the job to a person; a routine job does not', R.triage('damp_mould', { health: 'Yes' }).toPerson && !R.triage('tap_dripping', {}).toPerson);

// Matching
const m = (s, d) => R.match(s, d);
t('tap text: confident Tap dripping', (x => x.state === 'confident' && x.ranked[0].id === 'tap_dripping')(m("kitchen tap keeps dripping and the handle's stiff")));
t('fan text: unsure, deciding question is bathroom mould', (x => x.state === 'unsure' && x.decider.id === 'bathroom_mould')(m('bathroom fan stopped working')));
t('fan text + no mould: confident Extractor fan', (x => x.state === 'confident' && x.ranked[0].id === 'extractor_fan')(m('bathroom fan stopped working', { bathroom_mould: 'No' })));
t('fan text + mould: Damp and mould first', m('bathroom fan stopped working', { bathroom_mould: 'Yes' }).ranked[0].id === 'damp_mould');
t('mould text: confident Damp and mould', (x => x.state === 'confident' && x.ranked[0].id === 'damp_mould')(m("black mould in my son's bedroom, he has asthma")));
t('mould text pre-fills the health answer', new RegExp(R.byId('damp_mould').questions[0].prefill.pattern, 'i').test("black mould in my son's bedroom, he has asthma"));
t('netting text: nothing fits', m('the bird netting on my balcony has come loose').state === 'none');
const ceil = "There's a brown stain spreading on the back bedroom ceiling, it started after all that heavy rain.";
t('ceiling text: Roof leak first, Leak from flat above second, unsure', (x => x.state === 'unsure' && x.ranked[0].id === 'roof_leak' && x.ranked[1].id === 'leak_above' && x.decider.id === 'flat_above')(m(ceil)));
t('ceiling + top floor from the record: confident Roof leak', m(ceil, { flat_above: R.DECIDERS[0].fromRecord({ topFloor: true, floorText: 'top' }).answer }).ranked[0].id === 'roof_leak');
t('ceiling + flat above: Leak from flat above first', m(ceil, { flat_above: 'Yes' }).ranked[0].id === 'leak_above');
t('heating text: confident No heating, with blanket cue', m("The heating's gone off and there's no hot water.").ranked[0].id === 'no_heating' && R.vulnerabilityCues("I'm alright, I've got a blanket.").length === 2);

// New states: not enough information, two issues, safety, more than one trade
t('short unmatched text asks for more detail', m("something's wrong in the kitchen").state === 'vague');
t('long unmatched text goes to a person', m('the bird netting on my balcony has come loose').state === 'none');
t('vague + more detail: confident Leak under sink, Plumber, Urgent', (x => x.state === 'confident' && x.ranked[0].id === 'leak_under_sink')(m("something's wrong in the kitchen. water is dripping from the pipe under the sink")) && R.triage('leak_under_sink', {}).priority === 'Urgent');
t('two issues split into Tap dripping + Extractor fan', (x => x.state === 'multiple' && x.issues.map(i => i.id).join('+') === 'tap_dripping+extractor_fan')(m('my kitchen tap keeps dripping and the bathroom fan has stopped working')));
t('two readings of one problem are not split (roof vs flat above asks instead)', (x => x.state === 'unsure' && x.decider.id === 'flat_above')(m('rain is coming through the ceiling from upstairs')));
t('unsure case: water through the ceiling asks "Is there a flat above you?", No gives Roof leak', (x => x.state === 'unsure' && x.decider.id === 'flat_above')(m("there's water coming through my hallway ceiling")) && m("there's water coming through my hallway ceiling", { flat_above: 'No' }).ranked[0].id === 'roof_leak');
t('fan + mould "Yes" is not split into two jobs (same decider pair)', m('bathroom fan stopped working', { bathroom_mould: 'Yes' }).state !== 'multiple');
t('gas smell stops the flow, Emergency, high risk, a person calls', (x => x.state === 'safety' && x.ranked[0].id === 'gas_smell')(m('I can smell gas in the kitchen near the cooker')) && (r => r.priority === 'Emergency' && r.highRisk && r.toPerson)(R.triage('gas_smell', {})));
t('roof leak + cracked plaster: Roofer then Plasterer', R.triage('roof_leak', { plaster: 'Yes' }).visits.map(v => v.trade).join(' then ') === 'Roofer then Plasterer' && R.triage('roof_leak', { plaster: 'No' }).visits.length === 1);
t('plaster answer pre-filled from "the plaster\'s cracked and coming away"', new RegExp(R.byId('roof_leak').questions.find(q => q.id === 'plaster').prefill.pattern, 'i').test("and the plaster's cracked and coming away"));
t('high risk means Emergency, and only Emergency', R.PROBLEMS.every(p => { const r = R.triage(p.id, {}); return r.highRisk === (r.priority === 'Emergency'); }));
t('every trade used has an icon and a colour, all colours different', (() => { const used = new Set(); R.PROBLEMS.forEach(p => { used.add(p.trade); p.questions.forEach(q => q.adds && used.add(q.adds.trade)); }); const cs = Object.values(R.TRADES).map(x => x.color); return [...used].every(u => R.TRADES[u] && R.TRADES[u].icon) && new Set(cs).size === cs.length && !cs.includes('#C62828'); })());
t('earlier cases unchanged: tap, mould, ceiling, heating', m("kitchen tap keeps dripping and the handle's stiff").state === 'confident' && m("black mould in my son's bedroom, he has asthma").state === 'confident' && m(ceil).state === 'unsure');

// Dates
const at = new Date(2026, 11, 14, 9, 42);
t('Emergency due Tue 15 Dec 2026, 09:42', R.fmtDate(R.triage('roof_leak', { bulging: 'Yes' }, false, at).due, true) === 'Tue 15 Dec 2026, 09:42');
t('Urgent due Mon 21 Dec 2026', R.fmtDate(R.triage('roof_leak', {}, false, at).due) === 'Mon 21 Dec 2026');
t('Routine due Mon 11 Jan 2027', R.fmtDate(R.triage('tap_dripping', {}, false, at).due) === 'Mon 11 Jan 2027');
t('Nothing fits: 2 working days from Mon 14 Dec is Wed 16 Dec', R.fmtDate(R.addWorkingDays(at, 2)) === 'Wed 16 Dec 2026');
t('working days skip weekends (Fri + 2 = Tue)', R.fmtDate(R.addWorkingDays(new Date(2026, 11, 18), 2)) === 'Tue 22 Dec 2026');

// SOR codes: six digits, unique, none round
const codes = R.PROBLEMS.map(p => p.sor.code);
t('SOR codes are six digits, unique and not round', codes.every(c => /^\d{6}$/.test(c) && !/00$/.test(c)) && new Set(codes).size === codes.length);
console.log(fails ? `${fails} FAILED` : 'All tests pass'); process.exit(fails ? 1 : 0);
