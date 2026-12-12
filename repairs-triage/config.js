// Mock landlord configuration and the rules behind both prototypes (tenant app and agent assist).
// SYNTHETIC: invented problems, SOR codes and rules. The keyword matcher stands in for a language model.
// sync.js copies this file into both HTML files, so the same rules sit behind every channel.
var REPAIRS = (function () {
  var PRIORITY = {
    Routine:   { rank: 0, hours: 28 * 24, label: 'Routine',   window: 'within 28 days' },
    Urgent:    { rank: 1, hours: 7 * 24,  label: 'Urgent',    window: 'within 7 days' },
    Emergency: { rank: 2, hours: 24,      label: 'Emergency', window: 'within 24 hours' }
  };

  // Who can come: each trade has its own icon and colour, used wherever a trade is shown.
  var TRADES = {
    'Plumber':                 { icon: '\uD83D\uDD27', color: '#2F6DB5' },
    'Electrician':             { icon: '\u26A1',       color: '#B7791F' },
    'Roofer':                  { icon: '\uD83C\uDFE0', color: '#8B5E3C' },
    'Gas engineer':            { icon: '\uD83D\uDD25', color: '#A23B72' },
    'Damp and mould surveyor': { icon: '\uD83D\uDD0D', color: '#2E7D6B' },
    'Plasterer':               { icon: '\uD83E\uDDF1', color: '#5E5FA8' }
  };

  // Each problem is a tile at the end of the landlord's tree. Signals are what the mock AI matches on.
  var PROBLEMS = [
    { id: 'tap_dripping', name: 'Tap dripping', path: ['Tap', 'Mixer tap', 'Tap dripping'],
      service: 'Tap installation', category: 'Plumbing', trade: 'Plumber',
      sor: { code: '631011', text: 'Rewasher or renew cartridge to mixer tap' }, priority: 'Routine',
      signals: [['\\btaps?\\b', 3], ['drip\\w*', 3], ['handle', 1], ['stiff', 1], ['mixer', 1]],
      diy: { title: 'Try this first',
        steps: ['Turn the tap off firmly, without forcing it.',
                'If it still drips, find the small valve on the pipe under the sink. Turn the slot a quarter turn with a flat screwdriver to stop the water to the tap.',
                'This stops the drip until a plumber visits. It does not fix it.'] },
      questions: [
        { id: 'make', text: 'What make is the tap?', why: 'So the plumber brings the right parts', options: ['Bristan', 'Grohe', 'Franke', 'Other', "Don't know"] },
        { id: 'leak_floor', text: 'Is water leaking under the sink or onto the floor?', why: 'This changes how soon we come', options: ['Yes', 'No'],
          floor: { answer: 'Yes', priority: 'Urgent', reason: 'Water leaking under the sink or onto the floor' } }
      ] },
    { id: 'leak_under_sink', name: 'Leak under sink', path: ['Sink', 'Pipes', 'Leak under sink'],
      service: 'Waste and supply pipes', category: 'Plumbing', trade: 'Plumber',
      sor: { code: '631205', text: 'Trace and repair leak to waste or supply pipe under sink' }, priority: 'Urgent',
      signals: [['\\bsink\\b', 3], ['\\bleak\\w*', 2], ['\\bpipes?\\b', 2], ['kitchen', 1], ['drip\\w*', 1], ['cupboard', 1]],
      questions: [] },
    { id: 'extractor_fan', name: 'Extractor fan not working', path: ['Bathroom', 'Extractor fan', 'Fan not working'],
      service: 'Ventilation', category: 'Electrical', trade: 'Electrician',
      sor: { code: '703417', text: 'Repair or renew bathroom extractor fan, up to 150 mm' }, priority: 'Routine',
      signals: [['\\bfan\\b', 3], ['extractor', 3], ['bathroom', 1], ['stopped|not working|broken', 1], ['steam', 1]],
      diy: { title: 'Try this first',
        steps: ['Check the fan switch outside the bathroom (a small switch near the door frame) is on.',
                'If the fan runs with the light, switch the light on and wait one minute.'] },
      questions: [
        { id: 'noise', text: 'Does the fan make any sound when it should be on?', why: 'So the electrician knows whether to bring a new motor', options: ['Yes, a hum or rattle', 'No sound at all'] }
      ] },
    { id: 'roof_leak', name: 'Roof leak', path: ['Roof', 'Leak', 'Water coming through ceiling'],
      service: 'Roof repairs', category: 'Roofing', trade: 'Roofer',
      sor: { code: '205113', text: 'Trace and repair roof leak, pitched roof, up to 2 m²' }, priority: 'Urgent',
      signals: [['heavy rain|\\brain\\w*', 3], ['\\broof\\b', 3], ['ceiling', 1], ['stain\\w*', 1], ['\\bloft\\b', 1]],
      questions: [
        { id: 'bulging', text: 'Is the ceiling bulging or near a light?', why: 'Decides whether it is an emergency', options: ['Yes', 'No'],
          floor: { answer: 'Yes', priority: 'Emergency', reason: 'Ceiling bulging or water near a light' } },
        { id: 'plaster', text: 'Is the ceiling plaster cracked or coming away?', why: 'Decides whether a plasterer is needed after the roofer', options: ['Yes', 'No'],
          adds: { answer: 'Yes', trade: 'Plasterer', sor: { code: '307126', text: 'Hack off and replaster ceiling, up to 4 m\u00B2' }, priority: 'Routine', note: 'Booked after the roofer has fixed the leak' },
          prefill: { pattern: "plaster\\w*\\W+(is |'s |s )?(cracked|coming|falling|damaged)|ceiling\\W+(is |'s )?(cracked|coming down)", answer: 'Yes' } }
      ] },
    { id: 'leak_above', name: 'Leak from flat above', path: ['Walls and ceilings', 'Leak', 'Leak from flat above'],
      service: 'Leak investigation', category: 'Plumbing', trade: 'Plumber',
      sor: { code: '631302', text: 'Trace leak from flat above and make safe' }, priority: 'Urgent',
      signals: [['ceiling', 2], ['stain\\w*', 1], ['upstairs|flat above', 3], ['drip\\w*', 1]],
      questions: [] },
    { id: 'damp_mould', name: 'Damp and mould', path: ['Walls and ceilings', 'Damp or mould', 'Mould on walls or ceiling'],
      service: 'Damp and mould', category: 'Damp and mould', trade: 'Damp and mould surveyor', team: 'Damp and mould team', compliance: "Awaab's Law",
      sor: { code: '490012', text: 'Damp and mould inspection by surveyor' }, priority: 'Urgent',
      signals: [['\\bmou?ld\\w*', 3], ['\\bdamp\\w*', 3], ['\\bblack\\b', 1], ['condensation', 2], ['\\bfan\\b', 2], ['bathroom', 1]],
      questions: [
        { id: 'health', text: 'Is a child, or anyone with a health condition, affected?', why: "Awaab's Law: this changes how soon we must act", options: ['Yes', 'No'],
          floor: { answer: 'Yes', priority: 'Emergency', reason: "Damp or mould affecting a child or someone with a health condition (Awaab's Law)" },
          prefill: { pattern: '\\b(son|daughter|boy|girl|baby|child|kids?|toddler|asthma|cough\\w*|copd|pregnan\\w*)\\b', answer: 'Yes' } }
      ] },
    { id: 'no_heating', name: 'No heating or hot water', path: ['Heating', 'Boiler', 'No heating or hot water'],
      service: 'Boiler and heating', category: 'Gas', trade: 'Gas engineer',
      sor: { code: '812044', text: 'Gas boiler breakdown: diagnose and repair' }, priority: 'Urgent',
      signals: [['heating', 3], ['hot water', 3], ['boiler', 2], ['radiators?', 1], ['\\bcold\\b', 1]],
      questions: [
        { id: 'error', text: 'Is there a code or a red light on the boiler?', why: 'So the engineer brings the right part', options: ['Yes', 'No', "Can't see the boiler"] }
      ] }
    ,
    { id: 'gas_smell', name: 'Smell of gas', path: ['Heating', 'Gas', 'Smell of gas'],
      service: 'Gas safety', category: 'Gas', trade: 'Gas engineer', compliance: 'Gas safety',
      sor: { code: '812007', text: 'Attend reported gas escape, make safe and test' }, priority: 'Emergency',
      signals: [['smell\\w*( of)? gas|gas smell', 8], ['cooker|hob|meter', 1]],
      safety: { title: 'Leave your home and call the gas emergency line now', phone: '0800 111 999',
        steps: ["Don't use light switches, plugs or anything with a flame.", 'Open doors and windows.', 'Turn the gas off at the meter if you can do it safely.', 'Go outside and call 0800 111 999. The line is free and open all day and night.'] },
      questions: [] }
  ];

  // A deciding question separates two close matches. Effects add to each problem's score.
  var DECIDERS = [
    { id: 'flat_above', pair: ['roof_leak', 'leak_above'], text: 'Is there a flat above you?', why: 'Decides the trade: roofer or plumber',
      options: ['Yes', 'No'], effects: { Yes: { leak_above: 5, roof_leak: -5 }, No: { roof_leak: 5, leak_above: -5 } },
      fromRecord: function (rec) { return rec && rec.topFloor ? { answer: 'No', source: 'Property record: ' + rec.floorText } : null; } },
    { id: 'tap_or_pipe', pair: ['tap_dripping', 'leak_under_sink'], text: 'Where is the water coming from?', why: 'Decides the job: a new washer or a pipe repair',
      options: ['The tap itself', 'Under the sink'], effects: { 'The tap itself': { tap_dripping: 5, leak_under_sink: -5 }, 'Under the sink': { leak_under_sink: 5, tap_dripping: -5 } } },
    { id: 'bathroom_mould', pair: ['extractor_fan', 'damp_mould'], text: 'Is there any damp or mould in the bathroom?', why: 'Decides the trade: electrician or damp and mould team',
      options: ['Yes', 'No'], effects: { Yes: { damp_mould: 4 }, No: { damp_mould: -10 } } }
  ];

  // Vulnerability: the AI spots cues, the agent asks, the answers feed a code rule.
  var VULNERABILITY = {
    cues: [['blanket', "Said they're managing with a blanket"], ["i'm alright|i'm fine|don't want to be a bother", 'Plays the problem down'],
           ['on my own|by myself|live alone', 'Mentions living alone'], ['\\bcold\\b|freezing', 'Says it is cold']],
    questions: [{ id: 'age75', text: 'Ask their age', label: 'Aged 75 or over' },
                { id: 'alone', text: "Ask who's at home", label: 'Lives alone' },
                { id: 'health', text: 'Ask about health conditions', label: 'Health condition made worse by cold' }],
    rule: { problems: ['no_heating'], priority: 'Emergency', reason: 'No heating or hot water and a vulnerable resident' }
  };

  // confident: score and lead needed to show one match. minimum: below this, nothing matched.
  // vagueWords: an unmatched description shorter than this asks for more detail once, rather than going to a person.
  var MATCH = { confident: 4, gap: 3, minimum: 2, vagueWords: 7 };
  function isPair(a, b) { return DECIDERS.some(function (d) { return d.pair.indexOf(a) > -1 && d.pair.indexOf(b) > -1; }); }

  function byId(id) { for (var i = 0; i < PROBLEMS.length; i++) if (PROBLEMS[i].id === id) return PROBLEMS[i]; return null; }

  // Mock AI: score every tile on the words used, plus any deciding answers.
  function match(text, deciderAnswers) {
    var t = (text || '').toLowerCase(), adj = {};
    DECIDERS.forEach(function (d) { var a = deciderAnswers && deciderAnswers[d.id]; if (a && d.effects[a]) for (var k in d.effects[a]) adj[k] = (adj[k] || 0) + d.effects[a][k]; });
    var scored = PROBLEMS.map(function (p) {
      var s = 0, hits = [];
      p.signals.forEach(function (sg) { var m = t.match(new RegExp(sg[0], 'i')); if (m) { s += sg[1]; hits.push(m[0]); } });
      return { id: p.id, score: s + (adj[p.id] || 0), words: s, hits: hits };
    }).filter(function (x) { return x.words > 0 && x.score > 0; }).sort(function (a, b) { return b.score - a.score; });
    var top = scored[0], second = scored[1];
    var words = t.split(/\s+/).filter(Boolean).length;
    var safety = scored.filter(function (x) { return byId(x.id).safety && x.score >= MATCH.minimum; })[0];
    // Two or more separate problems: each strong on its own, and not two readings of the same problem.
    var issues = [];
    scored.forEach(function (x) { if (x.score >= MATCH.confident && issues.every(function (y) { return !isPair(x.id, y.id); })) issues.push(x); });
    var state = safety ? 'safety'
      : !top || top.score < MATCH.minimum ? (words < MATCH.vagueWords ? 'vague' : 'none')
      : issues.length > 1 ? 'multiple'
      : (top.score >= MATCH.confident && (!second || top.score - second.score >= MATCH.gap)) ? 'confident' : 'unsure';
    if (state === 'safety') scored = [safety].concat(scored.filter(function (x) { return x !== safety; }));
    var decider = null;
    if (state === 'unsure' && second) DECIDERS.forEach(function (d) {
      if (!decider && d.pair.indexOf(top.id) > -1 && d.pair.indexOf(second.id) > -1 && !(deciderAnswers && deciderAnswers[d.id])) decider = d; });
    return { state: state, ranked: scored.slice(0, 2), decider: decider, issues: state === 'multiple' ? issues.slice(0, 3) : [] };
  }

  function vulnerabilityCues(text) {
    var t = (text || '').toLowerCase();
    return VULNERABILITY.cues.filter(function (c) { return new RegExp(c[0]).test(t); }).map(function (c) { return c[1]; });
  }

  // Code, not AI: priority = the highest of the default and every floor that applies. Nothing lowers it.
  function triage(problemId, answers, vulnerable, reportedAt) {
    var p = byId(problemId), prio = p.priority, reasons = [];
    p.questions.forEach(function (q) {
      if (q.floor && answers && answers[q.id] === q.floor.answer && PRIORITY[q.floor.priority].rank > PRIORITY[prio].rank) { prio = q.floor.priority; reasons.push(q.floor.reason); }
    });
    if (vulnerable && VULNERABILITY.rule.problems.indexOf(problemId) > -1 && PRIORITY[VULNERABILITY.rule.priority].rank > PRIORITY[prio].rank) {
      prio = VULNERABILITY.rule.priority; reasons.push(VULNERABILITY.rule.reason); }
    var hazard = reasons.length > 0 || !!p.safety;
    var due = reportedAt ? addHours(reportedAt, PRIORITY[prio].hours) : null;
    var visits = [{ trade: p.trade, sor: p.sor, priority: prio, due: due }];
    p.questions.forEach(function (q) { if (q.adds && answers && answers[q.id] === q.adds.answer) visits.push({ trade: q.adds.trade, sor: q.adds.sor, priority: q.adds.priority, due: null, note: q.adds.note, reason: q.text.replace(/\?$/, '') + ': ' + q.adds.answer }); });
    return { problem: p, priority: prio, defaultPriority: p.priority, raised: prio !== p.priority, reasons: reasons, due: due, visits: visits,
      highRisk: prio === 'Emergency', compliance: p.compliance || null,
      toPerson: hazard, contactBy: hazard && reportedAt ? addHours(reportedAt, 24) : null };
  }

  function addHours(d, h) { return new Date(d.getTime() + h * 3600 * 1000); }
  function addWorkingDays(d, n) { var r = new Date(d.getTime()); while (n > 0) { r.setDate(r.getDate() + 1); var w = r.getDay(); if (w !== 0 && w !== 6) n--; } return r; }
  var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmtDate(d, withTime) { var s = DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear(); return withTime ? s + ', ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) : s; }

  // Nothing fits: a repairs advisor contacts the tenant within this many working days.
  var NO_MATCH_DAYS = 2;

  return { TRADES: TRADES, isPair: isPair, PRIORITY: PRIORITY, PROBLEMS: PROBLEMS, DECIDERS: DECIDERS, VULNERABILITY: VULNERABILITY, MATCH: MATCH, NO_MATCH_DAYS: NO_MATCH_DAYS,
    byId: byId, match: match, triage: triage, vulnerabilityCues: vulnerabilityCues, addHours: addHours, addWorkingDays: addWorkingDays, fmtDate: fmtDate };
})();
if (typeof module !== 'undefined') module.exports = REPAIRS;
