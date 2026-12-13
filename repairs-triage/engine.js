// The Smart Triage journey: Describe, Interpret (one model call per turn, looping on follow-ups), Confirm, Raise.
// Raise runs the client's own rules in code. The model's response is an input; priority, SLA and SOR never come from it.
// One driver runs every journey: autoplay, manual mode, "Check all" and the Node tests all go through drive().
var ENGINE = (function () {
  var UNKNOWN = /^(don'?t know|not sure|skip)/i;

  function start(o) {
    return { ref: o.ref || 'WO-580200', text: o.text, extra: [], photo: o.photo || null, record: o.record || null, portal: o.portal || 'resident',
      reportedAt: o.reportedAt || new Date(), client: o.client, platform: o.platform,
      answers: {}, asks: {}, gaps: [], turns: [], history: [], reading: null, safetyAck: false, diyDone: false, categoryId: null, overridden: false, outcome: null };
  }

  function request(job) {
    return { turn: job.turns.length + 1, text: [job.text].concat(job.extra).join(' '), photo: job.photo ? { name: job.photo.name } : null,
      record: job.record, answers: clone(job.answers), client: job.client, platform: job.platform };
  }

  function interpret(job, model) {
    var req = request(job), prompt = MODEL.buildPrompt(req);
    return model.interpret(req).then(function (res) {
      job.turns.push({ n: req.turn, model: model.label, prompt: prompt, response: res });
      job.reading = res; return next(job);
    });
  }

  function cat(job) { return catById(job.client, job.categoryId || job.reading.category.id); }
  function lowConfidence(job) { return job.reading.category.confidence < job.platform.limits.confidence || job.gaps.indexOf('clarify') > -1 || job.gaps.some(isDisambiguation(job)); }
  function isDisambiguation(job) { return function (f) { return job.platform.disambiguation.some(function (d) { return d.field === f; }); }; }

  // What happens next, decided by code from the model's response and the platform's review limits.
  function next(job) {
    var r = job.reading, max = job.platform.limits.maxAsks;
    if (r.safety) return job.safetyAck ? { type: 'confirm' } : { type: 'safety' };
    function due(f) { if ((job.asks[f] || 0) >= max) { if (job.gaps.indexOf(f) < 0) job.gaps.push(f); return false; } return job.gaps.indexOf(f) < 0; }
    if (r.disambiguation && due(r.disambiguation.field))
      return { type: 'ask', kind: 'disambiguation', q: Object.assign({ source: 'Platform default', scope: 'disambiguation' }, r.disambiguation), attempt: (job.asks[r.disambiguation.field] || 0) + 1 };
    var missing = r.missing.filter(due);
    if (job.gaps.indexOf('clarify') > -1) missing = missing.filter(function (f) { return isGeneralField(f, job.client, job.platform); });
    if (missing.length) {
      var q = questionByField(missing[0], r.category.id, job.client, job.platform);
      // A clarifying question aimed at what is unclear ("Where is the water coming from?"), when the model gives one.
      if (missing[0] === 'clarify' && r.ask) q = Object.assign({}, q, { text: r.ask });
      return { type: 'ask', kind: missing[0] === 'clarify' ? 'clarify' : 'detail', q: q, attempt: (job.asks[q.field] || 0) + 1 };
    }
    return { type: 'confirm' };
  }

  function answer(job, q, value) {
    job.asks[q.field] = (job.asks[q.field] || 0) + 1;
    var unknown = UNKNOWN.test(value || '') || !value;
    job.history.push({ field: q.field, text: q.text, value: value || "Don't know", unknown: unknown, attempt: job.asks[q.field] });
    if (unknown) return;
    if (q.field === 'clarify') job.extra.push(value); else job.answers[q.field] = value;
  }

  // The resident or agent corrects the summary before confirming: the repair category and any detail.
  // Edited answers replace what was read or answered before, fill any gap, and the hazard answers are checked again.
  function edit(job, answers, catId) {
    Object.keys(answers || {}).forEach(function (f) {
      var v = answers[f]; if (v == null || v === '') return;
      var q = questionByField(f, null, job.client, job.platform);
      job.answers[f] = v; job.gaps = job.gaps.filter(function (g) { return g !== f; });
      job.history.push({ field: f, text: q ? q.text : f, value: v, unknown: false, attempt: 0, edited: true });
    });
    var r = job.reading, id = catId || job.categoryId || r.category.id, known = Object.assign({}, r.extracted, job.answers);
    r.hazards = (r.hazards || []).filter(function (h) { return !h.field; });
    questionsFor(id, job.client, job.platform).forEach(function (q) {
      if (q.hazard && q.hazard.equals && known[q.field] === q.hazard.equals) r.hazards.push({ text: q.hazard.text || q.text.replace(/\?$/, ''), safety: false, field: q.field });
    });
    job.edited = true;
  }

  function confirm(job, overrideId) {
    job.categoryId = overrideId || job.reading.category.id; job.overridden = !!overrideId && overrideId !== job.reading.category.id;
    var c = cat(job);
    if (c.diy && c.diy.on && !job.diyDone) return { type: 'diy', diy: c.diy };
    return raise(job);
  }

  function diy(job, fixed) {
    job.diyDone = true;
    if (!fixed) return raise(job);
    var c = cat(job);
    job.outcome = { raised: false, category: c.id, trade: c.trade, priority: null, flags: [], review: false };
    return { type: 'resolved' };
  }

  // The client's three priority rules, in code. The highest priority that applies wins.
  //   Category default: the repair category's own priority (off: every job starts as the lowest level).
  //   Hazard: an answer marked as a hazard on its question, or a hazard the model reports (such as gas), raises to the set level.
  //   Vulnerable resident: a vulnerability on the resident record raises the priority by the set number of levels.
  function priorityFor(job) {
    var c = cat(job), P = job.client.priorities, R = job.client.priorityRules;
    var levels = Object.keys(P).sort(function (a, b) { return P[a].rank - P[b].rank; });
    var rank = function (x) { return P[x].rank; };
    var prio = R.categoryDefault.on ? c.priority : levels[0];
    var rule = { id: 'default', kind: 'default', text: R.categoryDefault.on ? 'Default priority for ' + c.name : 'Lowest priority' }, fired = [];
    var hz = job.reading.hazards || [];
    if (R.hazard.on && hz.length && rank(R.hazard.priority) > rank(prio)) {
      prio = R.hazard.priority; rule = { id: 'hazard', text: 'Hazard: ' + hz.map(function (h) { return h.text; }).join('; ') }; fired.push(rule);
    }
    if (R.vulnerable.on && job.record && job.record.vulnerabilities.length) {
      var to = levels[Math.min(levels.length - 1, levels.indexOf(prio) + (+R.vulnerable.levels || 1))];
      if (rank(to) > rank(prio)) { prio = to; rule = { id: 'vulnerable', text: 'Vulnerable resident', record: true, flag: 'Vulnerable resident' }; fired.push(rule); }
    }
    return { priority: prio, rule: rule, fired: fired };
  }

  function raise(job) {
    var c = cat(job), r = job.reading, esc = {}, flags = [], reasons = [];
    job.platform.review.rules.forEach(function (e) { esc[e.id] = e; });
    function flag(id, why) { if (esc[id] && esc[id].enabled) { flags.push(esc[id].flag); reasons.push({ flag: esc[id].flag, why: why, action: esc[id].action }); } }
    var pr = priorityFor(job);
    var gaps = job.gaps.filter(function (f) { return f !== 'clarify' && !isDisambiguation(job)(f); });
    if (r.hazards.length) flag('E1', r.hazards.map(function (h) { return h.text; }).join('; '));
    if (lowConfidence(job) && !job.overridden && !c.other) flag('E2', 'Confidence ' + Math.round(r.category.confidence * 100) + '%, below ' + Math.round(job.platform.limits.confidence * 100) + '%');
    if (gaps.length) flag('E3', gaps.map(function (f) { var q = questionByField(f, c.id, job.client, job.platform); return q ? q.text : f; }).join('; '));
    if (c.other) flag('E4', 'Not in the diagnostic tree');
    if (c.safety) flag('E5', 'Smell of gas reported');
    var review = flags.length > 0;
    if (c.compliance) flags.push(c.compliance);
    pr.fired.forEach(function (x) { if (x.flag && flags.indexOf(x.flag) < 0) flags.push(x.flag); });
    var hours = job.client.priorities[pr.priority].hours;
    var known = Object.assign({}, r.extracted, job.answers);
    job.workOrder = { ref: job.ref, raisedAt: job.reportedAt, category: c, trade: c.trade, problem: [job.text].concat(job.extra).join(' '),
      sor: c.sor, priority: pr.priority, rule: pr.rule, fired: pr.fired, hours: hours, due: addHours(job.reportedAt, hours),
      parts: r.photo && r.photo.parts ? r.photo.parts : [], photoNote: r.photo ? r.photo.note : null,
      access: known.access || null, details: detailLines(job), flags: flags, review: review, reasons: reasons, gaps: gaps,
      confidence: r.category.confidence, overridden: job.overridden, record: job.record, portal: job.portal };
    job.outcome = { raised: true, category: c.id, trade: c.trade, priority: pr.priority, flags: flags.slice(), review: review };
    return { type: 'raised' };
  }

  // What the operative learns: every detail, and where it came from.
  function detailLines(job) {
    var out = [], at = {}, ex = job.reading.extracted || {};
    function put(d) { if (d.field in at) out[at[d.field]] = d; else { at[d.field] = out.length; out.push(d); } } // a later answer replaces an earlier one
    Object.keys(ex).forEach(function (f) { var q = questionByField(f, null, job.client, job.platform); if (q) put({ field: f, label: q.text, value: ex[f], from: 'Read from description' }); });
    job.history.forEach(function (h) { if (!h.unknown && h.field !== 'clarify') put({ field: h.field, label: h.text, value: h.value,
      from: h.edited ? 'Corrected at confirmation' : job.portal === 'agent' ? 'From the call' : 'Resident answered' }); });
    return out;
  }

  // Expected against actual, for the sample scenarios.
  function check(job, exp) {
    var o = job.outcome || {}, C = job.client;
    var name = function (id) { var c = catById(C, id); return c ? c.name : id; };
    var sort = function (a) { return (a || []).slice().sort().join(', ') || 'none'; };
    var rows = [
      { label: 'Job raised', exp: exp.raised ? 'Yes' : 'No', act: o.raised ? 'Yes' : 'No' },
      { label: 'Repair category', exp: name(exp.category), act: name(o.category) },
      { label: 'Trade', exp: exp.trade, act: o.trade },
      { label: 'Priority', exp: exp.priority || 'No job', act: o.priority || 'No job' },
      { label: 'Flags', exp: sort(exp.flags), act: sort(o.flags) }
    ];
    rows.forEach(function (r) { r.pass = r.exp === r.act; });
    return { rows: rows, pass: rows.every(function (r) { return r.pass; }) };
  }

  // Runs a journey to the end. Hooks supply the answers and any pauses; a hook may throw to cancel.
  function drive(job, model, h) {
    function step(act) {
      if (h.onAct) h.onAct(job, act);
      if (act.type === 'safety') return Promise.resolve(h.safety(job)).then(function () { job.safetyAck = true; return step(next(job)); });
      if (act.type === 'ask') return Promise.resolve(h.answer(job, act)).then(function (v) { answer(job, act.q, v); return turn(); });
      if (act.type === 'confirm') return Promise.resolve(h.confirm(job)).then(function (o) { return step(confirm(job, o)); });
      if (act.type === 'diy') return Promise.resolve(h.diy(job, act)).then(function (f) { return step(diy(job, f)); });
      return Promise.resolve(act);
    }
    function turn() { return Promise.resolve(h.thinking && h.thinking(job)).then(function () { return interpret(job, model); }).then(function (act) {
      return Promise.resolve(h.turn && h.turn(job, act)).then(function () { return step(act); }); }); }
    return turn();
  }

  // Scripted answers for a sample scenario.
  function scriptedHooks(sc, vi) {
    var ans = Object.assign({}, sc.answers, vi > -1 ? sc.variants[vi].answers : {});
    return {
      answer: function (job, act) { var v = ans[act.q.field]; if (Array.isArray(v)) v = v[Math.min(act.attempt, v.length) - 1]; return v === undefined ? "Don't know" : v; },
      safety: function () {}, confirm: function () { return null; }, diy: function () { return !!sc.diyFixed; }
    };
  }

  // o (optional): portal, reportedAt and ref, to play a scenario in either portal or list it as a past call.
  function startScenario(sc, vi, client, platform, o) {
    o = o || {};
    return start({ ref: o.ref || 'WO-5801' + pad2(sc.n) + (vi > 0 ? 'B' : ''), text: sc.text, photo: sc.photo ? PHOTOS[sc.photo] : null, record: RECORDS[sc.record],
      portal: o.portal || sc.portal, reportedAt: o.reportedAt || sc.reportedAt || DEMO_TIME, client: client, platform: platform });
  }

  function runScenario(sc, vi, client, platform, o) {
    var job = startScenario(sc, vi, client, platform, o);
    return drive(job, MODEL.scripted(sc.script), scriptedHooks(sc, vi)).then(function () { job.check = check(job, expectedOf(sc, vi)); return job; });
  }

  return { start: start, startScenario: startScenario, interpret: interpret, next: next, answer: answer, edit: edit, confirm: confirm, diy: diy, raise: raise,
    check: check, drive: drive, scriptedHooks: scriptedHooks, runScenario: runScenario, priorityFor: priorityFor, lowConfidence: lowConfidence };
})();
