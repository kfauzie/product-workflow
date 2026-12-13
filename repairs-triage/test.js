// Rule, model-interface and scenario tests. Run: node test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { console }; vm.createContext(ctx);
for (const f of ['config.js', 'model.js', 'scenarios.js', 'engine.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, f), 'utf8'), ctx, { filename: f });
const { DEFAULT_CLIENT, DEFAULT_PLATFORM, SCENARIOS, ENGINE, MODEL, RECORDS, clone, scenarioRuns, scenarioById, fmtDate, catById, questionByField, requiredFields, forClient } = vm.runInContext('({DEFAULT_CLIENT, DEFAULT_PLATFORM, SCENARIOS, ENGINE, MODEL, RECORDS, clone, scenarioRuns, scenarioById, fmtDate, catById, questionByField, requiredFields, forClient})', ctx);
let fails = 0; const t = (label, ok, info) => { console.log((ok ? 'PASS ' : 'FAIL ') + label + (ok || info === undefined ? '' : ' :: ' + JSON.stringify(info))); if (!ok) fails++; };
const C = () => clone(DEFAULT_CLIENT), P = () => clone(DEFAULT_PLATFORM);
const run = (id, vi = -1, c = C(), p = P()) => ENGINE.runScenario(scenarioById(id), vi, c, p);

(async () => {
  // Every sample scenario passes: 12 scenarios, 13 runs (scenario 7 both ways).
  const runs = scenarioRuns(); t('12 scenarios, 13 runs', SCENARIOS.length === 12 && runs.length === 13);
  const jobs = [];
  for (const r of runs) { const j = await ENGINE.runScenario(r.sc, r.vi, C(), P()); jobs.push(j); t(`scenario ${r.sc.n}${r.vi > -1 ? ' (' + r.sc.variants[r.vi].label + ')' : ''}: ${r.sc.title}`, j.check.pass, j.check.rows.filter(x => !x.pass)); }

  // The AI never sets priority: no model response carries priority, SLA or SOR.
  t('no model response has a priority, SLA or SOR field', jobs.every(j => j.turns.every(tn => !/priority|sla|sor/i.test(Object.keys(tn.response).join(',')))));
  // Even a model that returns a priority is ignored.
  { const sc = scenarioById('s3'), job = ENGINE.startScenario(sc, -1, C(), P());
    const rogue = { kind: 'scripted', label: 'rogue', interpret: req => Promise.resolve(Object.assign(MODEL.finish(sc.script(req), req), { priority: 'Emergency', sor: '999999' })) };
    await ENGINE.drive(job, rogue, ENGINE.scriptedHooks(sc, -1));
    t('a priority in the model response is ignored', job.outcome.priority === 'Urgent' && job.workOrder.sor.code === '205113', job.outcome); }

  // One model call per turn; follow-ups loop until nothing required is missing.
  const j1 = jobs[0]; t('scenario 1: one call per turn, 5 turns', j1.turns.length === 5 && j1.turns[4].response.missing.length === 0, j1.turns.length);
  t('scenario 1: parts read from the photo', j1.workOrder.parts.length === 2);
  t('scenario 1: where the problem is read from the words, so not asked', !j1.history.some(h => h.field === 'location'));
  t('scenario 1: questions about the repair first, then Plentific general, then the client\'s own', j1.history.map(h => h.field).join() === 'leak_floor,access,entry,pets', j1.history.map(h => h.field).join());
  t('scenario 5: health read from the words, so not asked', !jobs[4].history.some(h => h.field === 'health'));
  t('scenario 6: Urgent by default, raised one level by the vulnerable resident rule', jobs[5].workOrder.rule.id === 'vulnerable' && jobs[5].workOrder.priority === 'Emergency');
  t('scenario 6: hot water read from the words, so not asked', !jobs[5].history.some(h => h.field === 'hot_water'));
  t('scenario 4: priority set by the hazard rule, ceiling bulging', jobs[3].workOrder.rule.id === 'hazard' && jobs[3].workOrder.review);
  t('scenario 5: priority set by the hazard rule, child affected', jobs[4].workOrder.rule.id === 'hazard');
  t('scenario 3: category default', jobs[2].workOrder.rule.id === 'default' && jobs[2].workOrder.priority === 'Urgent');
  t('scenario 7: one disambiguation question asked first', jobs[6].history[0].field === 'flat_above' && jobs[6].history.filter(h => h.field === 'flat_above').length === 1);
  t('scenario 9: access asked twice, then flagged; job still raised', jobs[9].history.filter(h => h.field === 'access').length === 2 && jobs[9].workOrder.access === null && jobs[9].outcome.raised);
  t('scenario 10: clarification asked twice, then raised on the best match', jobs[10].history.filter(h => h.field === 'clarify').length === 2 && jobs[10].outcome.raised);
  t('scenario 11: DIY modal fixed it, no work order', jobs[11].outcome.raised === false && !jobs[11].workOrder);
  t('scenario 12: gas goes straight to safety and an emergency job, no follow-ups', jobs[12].history.length === 0 && jobs[12].turns.length === 1);

  // Business rules sit outside the model: change the config, the result changes, the model does not.
  { const c = C(); c.priorityRules.hazard.on = false; const j = await run('s4', -1, c);
    t('turning off the hazard rule makes scenario 4 Urgent', j.outcome.priority === 'Urgent' && !j.check.pass); }
  { const c = C(); c.priorityRules.hazard.priority = 'Urgent'; const j = await run('s5', -1, c);
    t('the hazard rule raises to the level set', j.outcome.priority === 'Urgent'); }
  { const c = C(); c.priorityRules.vulnerable.on = false; const j = await run('s6', -1, c);
    t('turning off the vulnerable resident rule leaves scenario 6 at its default, Urgent', j.outcome.priority === 'Urgent' && !j.outcome.flags.includes('Vulnerable resident')); }
  { const c = C(); c.categories.find(x => x.id === 'toilet_running').priority = 'Routine'; c.priorityRules.vulnerable.levels = 2;
    const sc = scenarioById('s9'), job = ENGINE.startScenario(sc, -1, c, P()); job.record = RECORDS.bell;
    await ENGINE.drive(job, MODEL.scripted(sc.script), ENGINE.scriptedHooks(sc, -1));
    t('the vulnerable resident rule raises by the number of levels set', job.outcome.priority === 'Emergency'); }
  { const c = C(); c.priorityRules.categoryDefault.on = false; const j = await run('s3', -1, c);
    t('turning off the category default starts every job at Routine', j.outcome.priority === 'Routine'); }
  { const c = C(); c.priorities.Urgent.hours = 48; const j = await run('s3', -1, c);
    t('the target time sets the due date', fmtDate(j.workOrder.due) === 'Wed 16 Dec 2026'); }
  { const c = C(); c.categories.find(x => x.id === 'tap_dripping').priority = 'Urgent'; const j = await run('s1', -1, c);
    t('changing a default priority changes the job, not the model', j.outcome.priority === 'Urgent' && j.turns[0].response.category.id === 'tap_dripping'); }
  { const c = C(); c.questions.push({ field: 'client_q1', scope: ['extractor_fan'], text: 'Is the fan in a window?', options: ['Yes', 'No'] }); const j = await run('s2', -1, c);
    t('a new client question is asked, and unanswered it is flagged', j.history.filter(h => h.field === 'client_q1').length === 2 && j.outcome.flags.includes('Missing details')); }
  { const p = P(); p.limits.maxAsks = 3; const j = await run('s9', -1, C(), p);
    t('max asks comes from the platform config', j.history.filter(h => h.field === 'access').length === 3); }
  t('review limits and review rules are platform settings', DEFAULT_PLATFORM.limits.confidence === 0.8 && DEFAULT_PLATFORM.limits.maxAsks === 2 && DEFAULT_PLATFORM.review.rules.length === 5 && !('escalation' in DEFAULT_CLIENT));
  { const p = P(); p.limits.confidence = 0.95; const j = await run('s3', -1, C(), p);
    t('the confidence cut-off comes from the platform config', j.outcome.flags.includes('Low confidence')); }
  { const p = P(); p.review.rules.find(r => r.id === 'E1').enabled = false; const j = await run('s4', -1, C(), p);
    t('turning off E1 drops the hazard flag but keeps the priority', !j.outcome.flags.includes('Hazard') && j.outcome.priority === 'Emergency'); }

  // Prompt: built from the editable template, every placeholder filled.
  { const req = { text: 'My tap drips', photo: null, record: RECORDS.bell, answers: { access: 'Any time' }, client: C(), platform: P() };
    const s = MODEL.buildPrompt(req);
    t('prompt fills every placeholder', !/\{\{\w+\}\}/.test(s) && s.includes('My tap drips') && s.includes('Aged 75 or over') && s.includes('tap_dripping: Tap > Mixer tap > Tap dripping'));
    t('prompt tells the model never to set priority', /Never set priority/.test(s));
    t('prompt reads both review limits from the platform config', s.includes('Below 0.8 (80%)') && s.includes('at most 2 times'));
    const p = P(); p.prompt = 'Custom prompt for {{client_name}}: {{description}}'; t('an edited prompt is used as written', MODEL.buildPrompt(Object.assign({}, req, { platform: p })) === 'Custom prompt for Peabody: My tap drips'); }

  // Keyword stand-in for manual mode answers to the same interface.
  const kw = MODEL.keyword(), ask = text => kw.interpret({ text, photo: null, record: RECORDS.adeyemi, answers: {}, client: C(), platform: P() });
  t('keyword: tap', (await ask('my kitchen tap is dripping')).category.id === 'tap_dripping');
  t('keyword: gas is safety-critical', (await ask('I can smell gas')).safety === true);
  { const r = await kw.interpret({ text: 'water coming through my hallway ceiling', photo: null, record: RECORDS.okafor, answers: {}, client: C(), platform: P() });
    t('keyword: hallway ceiling asks the disambiguation question when the record does not say', !!r.disambiguation, r); }
  t('matcher: a top-floor record settles roof leak or flat above without asking', (await ask('water coming through my hallway ceiling')).category.id === 'roof_leak' && !(await ask('water coming through my hallway ceiling')).disambiguation);
  t('matcher: nothing matches is Other, and asks for more first', (await ask('it is broken')).category.id === 'other' && (await ask('it is broken')).missing[0] === 'clarify');
  // Unclear or Other: the clarifying question is asked up to the ask limit, then it is raised as Other for the repairs team.
  for (const lim of [1, 2, 3]) {
    const p = P(); p.limits.maxAsks = lim;
    const job = ENGINE.start({ text: 'it is broken', record: RECORDS.adeyemi, client: C(), platform: p });
    const hk = { answer: (j, act) => act.q.field === 'clarify' ? 'not sure really' : act.q.options ? act.q.options[0] : 'x', safety() {}, confirm: () => null, diy: () => false };
    await ENGINE.drive(job, kw, hk);
    const n = job.history.filter(h => h.field === 'clarify').length;
    t(`Other: clarifying question asked ${lim} time(s) with the limit at ${lim}, then raised as Other`, n === lim && job.outcome.category === 'other' && job.outcome.flags.includes('Other'), { n, o: job.outcome });
  }
  { const job = ENGINE.start({ text: 'it is broken', record: RECORDS.adeyemi, client: C(), platform: P() });
    const hk = { answer: (j, act) => act.q.field === 'clarify' ? 'the kitchen tap is dripping all the time' : act.q.options ? act.q.options[0] : 'x', safety() {}, confirm: () => null, diy: () => false };
    await ENGINE.drive(job, kw, hk);
    t('Other: a clear answer to the clarifying question finds the repair', job.outcome.category === 'tap_dripping' && job.history.filter(h => h.field === 'clarify').length === 1, job.outcome); }
  t('matcher: drip goes to the tap', (await ask('constant drip in the kitchen')).category.id === 'tap_dripping');
  t('matcher: a leak under the sink goes to the tap', (await ask('there is a leak under the sink')).category.id === 'tap_dripping');
  t('matcher: a smell that is not gas is not the gas emergency, it asks for more', (await ask('there is a strange smell in the hallway')).category.id !== 'gas_smell' && (await ask('there is a strange smell in the hallway')).missing[0] === 'clarify');
  t('matcher: "smell of gas" and "rotten eggs" are the gas emergency', (await ask('I can smell gas in the kitchen')).safety === true && (await ask('it smells like rotten eggs')).safety === true);
  t('matcher: a denied smell is not gas ("I don\'t smell anything")', (await ask("something is wrong. i dont smell anything but i see dark spots")).category.id === 'damp_mould');
  t('matcher: "no gas smell" is not gas', !(await ask('no gas smell, but the boiler shows a red light')).safety);
  t('matcher: gas after an unrelated negation is still gas', (await ask("the boiler isn't working and I can smell gas")).safety === true);
  t('matcher: gas alone is the gas emergency', (await ask('I think there is gas in the kitchen')).safety === true);
  t('matcher: a gas boiler that is off is heating, not gas', (await ask('my gas boiler stopped and there is no hot water')).category.id === 'no_heating');
  t('matcher: synonyms (loo, condensation, fuse box)', (await ask('the loo keeps running')).category.id === 'toilet_running' && (await ask('condensation on every window')).category.id === 'damp_mould' && (await ask('the fuse box keeps going off')).category.id === 'power_trip');
  t('matcher: a clear match is not sent for review as unclear', (await ask('my bathroom extractor fan has stopped')).missing[0] !== 'clarify');
  t('keyword: long and outside the tree is Other', (await ask('there are wasps nesting above my front door and they keep coming in')).category.id === 'other');
  t('keyword: mould with a child reads health as a hazard', (await ask('black mould in my daughter\'s bedroom')).hazards.length === 1);
  t('matcher: reads where the problem is', (await ask('my kitchen tap drips')).extracted.location === 'Inside my home' && (await ask('the light on our stairwell is broken')).extracted.location === 'Communal area');

  // Acceptance: 12 typed reports, each sorted to the right repair category by the rule-based matcher, end to end.
  // more: what the resident says each time they are asked for more detail. rec: whose record is open.
  const ACCEPT = [
    { say: 'TEST', more: ['NO SMELL, JUST WATER DRIPPING', 'from the kitchen tap'], want: 'tap_dripping', asks: 2 },
    { say: 'water dripping from the bedroom ceiling', want: 'roof_leak' },                     // top-floor record: no flat above
    { say: 'water is coming through the ceiling from the flat upstairs', want: 'leak_above', rec: 'okafor' },
    { say: 'the tolet keeps runing after i flush it', want: 'toilet_running' },              // spelling mistakes
    { say: 'no heating and the radiators are stone cold', want: 'no_heating' },
    { say: "i dont smell gas but the boiler is showing a red light", want: 'no_heating' },   // denied gas
    { say: 'I can smell gas near the cooker', want: 'gas_smell' },
    { say: "half the sockets in the kitchen don't work, i think something tripped", want: 'power_trip' },
    { say: 'bathroom fan stopped working and the room gets really steamy', want: 'extractor_fan' },
    { say: 'black spots on the bedroom wall and it smells musty', want: 'damp_mould' },
    { say: "it's not the tap, water drips from the ceiling when it rains", want: 'roof_leak', rec: 'khan' }, // denied tap; a house
    { say: 'my front door lock is broken', more: ['the key will not turn in the lock'], want: 'other' }
  ];
  for (const [i, a] of ACCEPT.entries()) {
    const job = ENGINE.start({ text: a.say, record: RECORDS[a.rec || 'adeyemi'], client: C(), platform: P() });
    const more = (a.more || []).slice(), asked = [];
    const hk = { answer: (j, act) => { if (act.q.field === 'clarify') { asked.push(act.q.text); return more.shift() || "Don't know"; } return act.q.options ? act.q.options[0] : 'x'; },
      safety() {}, confirm: () => null, diy: () => false };
    await ENGINE.drive(job, kw, hk);
    t(`acceptance ${i + 1}: "${a.say}"${a.more ? ' + ' + a.more.map(x => '"' + x + '"').join(' + ') : ''} -> ${a.want}`,
      job.outcome.category === a.want && (a.asks === undefined || asked.length === a.asks), { got: job.outcome.category, asked });
  }
  { const r = await ask('NO SMELL, JUST WATER DRIPPING');
    t('matcher: water dripping with no source asks where the water is coming from', r.category.id === 'other' && /Where is the water coming from/.test(r.ask), r); }

  // Clients can reword Plentific's defaults, change their answers or turn one off; safety checks stay on.
  { const c = C(); c.defaultEdits = { access: { on: true, text: 'When is a good time to visit?', why: '', options: ['Mornings', 'Evenings'] }, pets: {} };
    c.defaultEdits.leak_floor = { on: false, text: '' }; c.defaultEdits.bulging = { on: false, text: 'Is the ceiling sagging?', options: ['Maybe'] };
    const qa = questionByField('access', 'tap_dripping', c, P());
    t('client edit: a reworded default is asked in the client\'s words with the client\'s answers', qa.text === 'When is a good time to visit?' && qa.options.join() === 'Mornings,Evenings' && qa.source === 'Platform default');
    t('client edit: a default turned off is not asked', !requiredFields('tap_dripping', c, P()).includes('leak_floor') && requiredFields('tap_dripping', C(), P()).includes('leak_floor'));
    const qb = questionByField('bulging', 'roof_leak', c, P());
    t('client edit: a safety check can be reworded but not turned off, and keeps Plentific\'s answers', !!qb && qb.text === 'Is the ceiling sagging?' && qb.options.join() === 'Yes,No' && requiredFields('roof_leak', c, P()).includes('bulging'));
    const j = await run('s1', -1, c); t('client edit: the scenario still runs with the client\'s wording', j.history.some(h => h.text === 'When is a good time to visit?') && !j.history.some(h => h.field === 'leak_floor'));
    const c2 = C(); c2.defaultEdits = { flat_above: { on: true, text: 'Does anyone live above you?' } };
    const r = await kw.interpret({ text: 'water coming through my hallway ceiling', photo: null, record: RECORDS.okafor, answers: {}, client: c2, platform: P() });
    t('client edit: the disambiguation question can be reworded', r.disambiguation && r.disambiguation.text === 'Does anyone live above you?'); }

  // Clients can set their own review rules and limits; gas safety stays on.
  { const c = C(); c.review = { limits: { confidence: 0.9, maxAsks: 3 }, rules: clone(DEFAULT_PLATFORM.review.rules) };
    c.review.rules.find(r => r.id === 'E1').enabled = false; c.review.rules.find(r => r.id === 'E5').enabled = false; c.review.rules.find(r => r.id === 'E2').flag = 'Check category';
    const p = forClient(P(), c);
    t('client rules: own limits and rules apply', p.limits.maxAsks === 3 && p.limits.confidence === 0.9 && !p.review.rules.find(r => r.id === 'E1').enabled && p.review.rules.find(r => r.id === 'E2').flag === 'Check category');
    t('client rules: gas safety stays on', p.review.rules.find(r => r.id === 'E5').enabled);
    const c1 = C(); c1.review = { limits: clone(DEFAULT_PLATFORM.limits), rules: clone(DEFAULT_PLATFORM.review.rules) }; c1.review.rules.find(r => r.id === 'E1').enabled = false;
    const j = await run('s4', -1, c1, forClient(P(), c1)); t('client rules: hazard flag off for this client, priority unchanged', !j.outcome.flags.includes('Hazard') && j.outcome.priority === 'Emergency', j.outcome);
    const j2 = await run('s9', -1, c, p); t('client rules: the client\'s ask limit is used', j2.history.filter(h => h.field === 'access').length === 3);
    t('client rules: no client rules means Plentific\'s', JSON.stringify(forClient(P(), C())) === JSON.stringify(P())); }

  // The summary can be corrected before confirming: the category and any detail, and hazards are checked again.
  { const sc = scenarioById('s3'), job = ENGINE.startScenario(sc, -1, C(), P()); let edited = false;
    const hk = Object.assign(ENGINE.scriptedHooks(sc, -1), { confirm: j => { ENGINE.edit(j, { room: 'Kitchen', bulging: 'Yes' }, null); edited = true; return null; } });
    await ENGINE.drive(job, MODEL.scripted(sc.script), hk);
    const room = job.workOrder.details.filter(d => d.field === 'room');
    t('summary edit: a corrected detail replaces the old one on the work order', edited && room.length === 1 && room[0].value === 'Kitchen' && room[0].from === 'Corrected at confirmation', room);
    t('summary edit: a hazard answer given in the edit raises the priority', job.outcome.priority === 'Emergency' && job.outcome.flags.includes('Hazard'), job.outcome); }
  { const sc = scenarioById('s9'), job = ENGINE.startScenario(sc, -1, C(), P());
    const hk = Object.assign(ENGINE.scriptedHooks(sc, -1), { confirm: j => { ENGINE.edit(j, { access: 'Any time' }, 'tap_dripping'); return 'tap_dripping'; } });
    await ENGINE.drive(job, MODEL.scripted(sc.script), hk);
    t('summary edit: filling a gap clears it, and a changed category is used', job.workOrder.access === 'Any time' && !job.outcome.flags.includes('Missing details') && job.outcome.category === 'tap_dripping', job.outcome); }

  // Dates come from the client's SLA hours.
  t('routine due date', fmtDate(jobs[0].workOrder.due, true) === 'Mon 11 Jan 2027, 09:42', fmtDate(jobs[0].workOrder.due, true));
  t('urgent due date', fmtDate(jobs[2].workOrder.due) === 'Mon 21 Dec 2026');
  t('emergency due date, scenario 6', fmtDate(jobs[5].workOrder.due, true) === 'Tue 24 Nov 2026, 10:05', fmtDate(jobs[5].workOrder.due, true));

  // Config hygiene.
  const c = C();
  t('SOR codes are six digits', c.categories.every(x => !x.sor || /^\d{6}$/.test(x.sor.code)));
  t('every repair category has a known trade', c.categories.every(x => c.trades[x.trade]));
  const cols = Object.values(c.trades).map(x => x.color.toUpperCase()); t('trade colours unique, none is emergency red', new Set(cols).size === cols.length && !cols.includes('#D92D20'));
  t('every question points at real categories', c.questions.concat(P().questions).every(q => q.scope === 'general' || q.scope.every(id => catById(c, id))));
  t('Plentific defaults outnumber the client\'s own questions', P().questions.length > 3 * c.questions.length && c.questions.length <= 4);
  t('no product brands in any question', !/Bristan|Grohe|Franke|Worcester|Vaillant/i.test(JSON.stringify(c.questions.concat(P().questions))));
  t('a DIY modal for every repair category but gas and Other', c.categories.every(x => !!x.diy === !(x.safety || x.other)));
  t('config is plain data (survives a save and load)', JSON.stringify(JSON.parse(JSON.stringify(c))) === JSON.stringify(c));

  console.log(fails ? `\n${fails} failing` : '\nAll tests pass'); process.exit(fails ? 1 : 0);
})();
