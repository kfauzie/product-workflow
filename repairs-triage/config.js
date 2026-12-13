// Smart Triage: the client's configuration and the platform defaults.
// SYNTHETIC: an invented diagnostic tree, SOR codes and rules for the client. Plain data, so Client admin and Super admin can edit and save it.
var CONFIG_VERSION = 6;

var DEFAULT_CLIENT = {
  name: 'Peabody',
  // Priority levels and their target times (SLAs), in hours.
  priorities: {
    Routine:   { rank: 0, hours: 672 },
    Urgent:    { rank: 1, hours: 168 },
    Emergency: { rank: 2, hours: 24 }
  },
  trades: {
    'Plumber':             { icon: 'wrench', color: '#2563EB' },
    'Electrician':         { icon: 'bolt',   color: '#B45309' },
    'Roofer':              { icon: 'roof',   color: '#7C5A3A' },
    'Gas engineer':        { icon: 'flame',  color: '#BE185D' },
    'Damp and mould team': { icon: 'drop',   color: '#0F766E' },
    'Repairs team':        { icon: 'team',   color: '#475569' }
  },
  // Repair categories, each mapped to a leaf of the client's existing diagnostic tree.
  categories: [
    { id: 'tap_dripping', name: 'Tap dripping', path: ['Tap', 'Mixer tap', 'Tap dripping'], service: 'Tap installation', category: 'Plumbing', trade: 'Plumber',
      sor: { code: '631011', text: 'Rewasher or renew cartridge to mixer tap' }, priority: 'Routine',
      diy: { on: true, title: 'Try this before we book an operative', steps: ['Turn the tap off firmly, without forcing the handle.', 'Find the small valve on the pipe under the sink and turn the slot a quarter turn to stop the water to the tap.', 'If you cannot find it, turn off the water at the stopcock. This stops the drip until the plumber visits.'] } },
    { id: 'extractor_fan', name: 'Extractor fan not working', path: ['Bathroom', 'Extractor fan', 'Fan not working'], service: 'Ventilation', category: 'Electrical', trade: 'Electrician',
      sor: { code: '703417', text: 'Repair or renew bathroom extractor fan, up to 150 mm' }, priority: 'Routine',
      diy: { on: true, title: 'Try this before we book an operative', steps: ['Check the fan isolator switch, a small switch near the bathroom door frame, is on.', 'If the fan runs with the light, switch the light on and wait one minute.'] } },
    { id: 'roof_leak', name: 'Roof leak', path: ['Roof', 'Leak', 'Water coming through ceiling'], service: 'Roof repairs', category: 'Roofing', trade: 'Roofer',
      sor: { code: '205113', text: 'Trace and repair roof leak, pitched roof, up to 2 m²' }, priority: 'Urgent',
      diy: { on: false, title: 'While you wait for the roofer', steps: ['Put a bucket or towels under the drip and move anything valuable away.', 'Keep away from any light fittings near the water.'] } },
    { id: 'leak_above', name: 'Leak from flat above', path: ['Walls and ceilings', 'Leak', 'Leak from flat above'], service: 'Leak investigation', category: 'Plumbing', trade: 'Plumber',
      sor: { code: '631302', text: 'Trace leak from flat above and make safe' }, priority: 'Urgent',
      diy: { on: false, title: 'Try this before we book an operative', steps: ['Knock on the door of the flat above: they may be able to turn their water off.', 'If water is coming in fast, turn off the water at your stopcock.'] } },
    { id: 'damp_mould', name: 'Damp and mould', path: ['Walls and ceilings', 'Damp or mould', 'Mould on walls or ceiling'], service: 'Damp and mould', category: 'Damp and mould', trade: 'Damp and mould team',
      sor: { code: '490012', text: 'Damp and mould inspection by surveyor' }, priority: 'Urgent', compliance: "Awaab's Law",
      diy: { on: false, title: 'While you wait for the damp and mould team', steps: ['Wipe small patches with a damp cloth, then dry the area.', 'Open a window for a while after cooking, showering or drying clothes.'] } },
    { id: 'no_heating', name: 'No heating or hot water', path: ['Heating', 'Boiler', 'No heating or hot water'], service: 'Boiler and heating', category: 'Gas', trade: 'Gas engineer',
      sor: { code: '812044', text: 'Gas boiler breakdown: diagnose and repair' }, priority: 'Urgent',
      diy: { on: false, title: 'Try this before we book an engineer', steps: ['Check the boiler display for a fault code, then press the reset button once.', 'Check the pressure gauge on the boiler: it should be between 1 and 1.5.', 'Check the heating is switched on at the thermostat and the timer.'] } },
    { id: 'gas_smell', name: 'Smell of gas', path: ['Heating', 'Gas', 'Smell of gas'], service: 'Gas safety', category: 'Gas', trade: 'Gas engineer',
      sor: { code: '812007', text: 'Attend reported gas escape, make safe and test' }, priority: 'Emergency', safety: true },
    { id: 'toilet_running', name: 'Toilet keeps running', path: ['Toilet', 'Cistern', 'Keeps running after flush'], service: 'Toilet and cistern', category: 'Plumbing', trade: 'Plumber',
      sor: { code: '631118', text: 'Renew fill valve or flush valve to cistern' }, priority: 'Routine',
      diy: { on: false, title: 'Try this before we book an operative', steps: ['Lift the cistern lid and check the float is not stuck against the side.', 'Turn the small valve on the pipe into the cistern a quarter turn to stop the water.'] } },
    { id: 'power_trip', name: 'No power to some sockets or lights', path: ['Electrics', 'Power', 'Some sockets or lights off'], service: 'Electrical faults', category: 'Electrical', trade: 'Electrician',
      sor: { code: '703102', text: 'Trace and repair electrical fault, one circuit' }, priority: 'Urgent',
      diy: { on: true, title: 'Try this before we book an operative', steps: ['Find your fuse box, also called the consumer unit, usually near the front door.', 'Look for a switch pointing down. Unplug everything on that circuit, then push the switch back up.', 'If it stays up, plug things back in one at a time. If it trips again, stop and tell us.'] } },
    { id: 'other', name: 'Other', path: ['Other', 'Not in the diagnostic tree'], service: 'Repairs team triage', category: 'Other', trade: 'Repairs team',
      sor: null, priority: 'Routine', other: true }
  ],
  // Changes this client has made to Plentific's default questions, by field: { on, text, why, options }. Empty: asked as Plentific set them.
  defaultEdits: {},
  // The client's own review rules and limits, when they have changed Plentific's: { limits: { confidence, maxAsks }, rules: [...] }. Null: Plentific's apply.
  review: null,
  // The client's own follow-up questions, asked after the Plentific defaults. Scope: 'general' or a list of repair categories.
  questions: [
    { field: 'location', scope: 'general', text: 'Is the problem inside your home, or in a communal area?', why: 'Communal areas are repaired by the estate team', options: ['Inside my home', 'Communal area'] },
    { field: 'entry', scope: 'general', text: 'How will the operative get in?', why: 'So the visit is not wasted', options: ['Someone will be home', 'Key safe', 'Concierge desk', 'Intercom'] },
    { field: 'pets', scope: 'general', text: 'Are there any pets in the home?', why: 'So the operative knows before arriving', options: ['No pets', 'Dog', 'Cat', 'Other pet'] }
  ],
  // Priority: three general rules. The highest priority that applies wins. Which answers count as a hazard is set on the questions.
  priorityRules: {
    categoryDefault: { on: true },
    hazard: { on: true, priority: 'Emergency' },
    vulnerable: { on: true, levels: 1 }
  }
};

var DEFAULT_PLATFORM = {
  // Plentific's default follow-up questions, asked for every client before the client's own.
  // Scope: 'general' or a list of repair categories. hazard.equals marks the answer that counts as a hazard.
  questions: [
    { field: 'clarify', scope: 'general', free: true, optional: true, text: 'Can you tell me a bit more? What can you see, hear or smell?', why: 'Asked when the repair is unclear or nothing in the repair list fits' },
    { field: 'room', scope: ['tap_dripping', 'roof_leak', 'leak_above', 'damp_mould'], text: 'Which room is it in?', why: 'So the operative goes to the right place', options: ['Kitchen', 'Bathroom', 'Bedroom', 'Living room', 'Hallway'] },
    { field: 'leak_floor', scope: ['tap_dripping'], text: 'Is water leaking onto the floor or into a cupboard?', why: 'Can change how soon someone comes', options: ['Yes', 'No'] },
    { field: 'bulging', scope: ['roof_leak', 'leak_above'], text: 'Is the ceiling bulging, or is water near a light?', why: 'A safety check for any leak through a ceiling', options: ['Yes', 'No'],
      hazard: { equals: 'Yes', text: 'Ceiling bulging or water near a light' } },
    { field: 'still_leaking', scope: ['roof_leak', 'leak_above'], text: 'Is water still coming in now?', why: 'Tells the operative how fast to act', options: ['Yes', 'Only when it rains', 'No, it has stopped'] },
    { field: 'health', scope: ['damp_mould'], text: 'Is a child, or anyone with a health condition, affected?', why: "Awaab's Law: changes how soon the client must act", options: ['Yes', 'No'],
      hazard: { equals: 'Yes', text: 'Damp or mould affecting a child or someone with a health condition' } },
    { field: 'mould_size', scope: ['damp_mould'], text: 'How big is the area of mould?', why: 'So the right team and materials are sent', options: ['Smaller than a plate', 'Up to the size of a door', 'Bigger than a door'] },
    { field: 'hot_water', scope: ['no_heating'], text: 'Do you have any hot water?', why: 'Tells the engineer which part may have failed', options: ['Yes', 'No'] },
    { field: 'boiler_code', scope: ['no_heating'], text: 'Is there a fault code or a red light on the boiler?', why: 'So the engineer brings the right part', options: ['Yes', 'No', "Can't see the boiler"] },
    { field: 'fan_noise', scope: ['extractor_fan'], text: 'Does the fan make any sound when it should be on?', why: 'Tells the electrician whether to bring a new motor', options: ['Yes, a hum or rattle', 'No sound at all'] },
    { field: 'overflow', scope: ['toilet_running'], text: 'Is water running out of an overflow pipe outside?', why: 'Tells the plumber which valve to bring', options: ['Yes', 'No'] },
    { field: 'whole_home', scope: ['power_trip'], text: 'Is the power off in the whole home, or only part of it?', why: 'Whole-home outages go to the network operator', options: ['Whole home', 'Only part of it'] },
    { field: 'access', scope: 'general', text: 'When can an operative get in?', why: 'So the job is booked when someone is home', options: ['Weekday mornings', 'Weekday afternoons', 'Any time'] }
  ],
  // One question that tells two close repair categories apart.
  disambiguation: [
    { field: 'flat_above', pair: ['roof_leak', 'leak_above'], text: 'Is there a flat above you?', why: 'Tells a roof leak from a leak from the flat above', options: { Yes: 'leak_above', No: 'roof_leak' } }
  ],
  // Review limits, Plentific's default for every client (a client may set its own): below this confidence the category counts as unclear,
  // and a missing detail is asked at most this many times before the job is raised with the gap flagged.
  limits: { confidence: 0.8, maxAsks: 2 },
  // Review rules, Plentific's default for every client (a client may set its own in Client admin): jobs are always booked, and when a rule applies the work order is flagged for the client's repairs team.
  review: {
    rules: [
      { id: 'E1', flag: 'Hazard', text: 'A possible hazard is reported', action: 'Repairs team reviews the job', enabled: true },
      { id: 'E2', flag: 'Low confidence', text: 'The repair category is unclear, below the confidence cut-off', action: 'Raised on the best match; repairs team checks the category', enabled: true },
      { id: 'E3', flag: 'Missing details', text: 'A required detail is still missing after asking the maximum number of times', action: 'Raised with the gaps flagged; repairs team follows up', enabled: true },
      { id: 'E4', flag: 'Other', text: 'No repair category fits', action: 'Logged as Other; repairs team sets the category', enabled: true },
      { id: 'E5', flag: 'Gas safety', text: 'Safety-critical: smell of gas', action: 'Safety advice shown at once; repairs team alerted', enabled: true }
    ]
  },
  // Used only when the server holds an API key (see server.js). Without one, typed reports go to the rule-based matcher.
  model: { endpoint: 'api/triage', modelId: 'claude-opus-5-5' },
  prompt: [
    'You are Smart Triage, the repair triage assistant for {{client_name}}. A resident, or a call-centre agent acting for them, describes a repair. You read the description, any photo and the resident record, and map the repair to the client\'s own diagnostic tree.',
    '',
    'Rules',
    '- Choose exactly one repair category id from the list below, or "other" if none fits. Never invent a category.',
    '- Give a confidence from 0 to 1. Below {{confidence_cutoff}} the category counts as unclear and the resident is asked for more detail. If a second category is close, return it in alternatives so one question can tell them apart.',
    '- Each missing detail is asked at most {{max_asks}} times; after that the job is raised with the gap flagged for the repairs team.',
    '- Report hazard signals: smell of gas, water near electrics, a bulging ceiling, damp or mould affecting a child or someone with a health condition. Mark gas as safety-critical.',
    '- Read any detail already given, in the words or the photo, so it is not asked again. From a photo, list the parts you can identify.',
    '- List the required details that are still missing, using the field names below.',
    '- Never set priority, SLA or SOR code. The client\'s rules set those after you.',
    '',
    'Repair categories (the client\'s diagnostic tree)',
    '{{categories}}',
    '',
    'Required details, by repair category (platform defaults and the client\'s own questions)',
    '{{questions}}',
    '',
    'Resident record',
    '{{record}}',
    '',
    'Description: {{description}}',
    'Photo: {{photo}}',
    'Answers so far: {{answers}}',
    '',
    'Reply with JSON only, in this shape:',
    '{{schema}}'
  ].join('\n')
};

// The interface every model answers to: scripted responses, the keyword stand-in and a live LLM.
// Every platform question carries a hazard setting, so Super admin can edit it; an empty value means no answer is a hazard.
DEFAULT_PLATFORM.questions.forEach(function (q) { if (!q.hazard) q.hazard = { equals: '', text: '' }; });

var RESPONSE_SCHEMA = {
  category: { id: 'repair category id, or "other"', confidence: '0 to 1' },
  alternatives: [{ id: 'repair category id', confidence: '0 to 1' }],
  hazards: [{ text: 'what was seen or said', safety: 'true if safety-critical' }],
  extracted: { field: 'value read from the words, the photo or the record' },
  photo: { parts: ['part identified in the photo'] },
  missing: ['required field still missing'],
  ask: 'optional: when the repair is unclear, one short question about what is missing'
};

var STORE = {
  get: function (k) { try { var v = JSON.parse(localStorage.getItem('smartTriage.' + k)); return v && v.v === CONFIG_VERSION ? v.data : null; } catch (e) { return null; } },
  set: function (k, data) { try { localStorage.setItem('smartTriage.' + k, JSON.stringify({ v: CONFIG_VERSION, data: data })); } catch (e) {} },
  clear: function (k) { try { localStorage.removeItem('smartTriage.' + k); } catch (e) {} }
};
function clone(o) { return JSON.parse(JSON.stringify(o)); }
// The platform settings as they apply to one client: a client that has set its own review rules and limits uses those.
// The gas safety rule can be reworded but stays on for every client.
function forClient(platform, client) {
  var p = clone(platform), R = client && client.review;
  if (!R) return p;
  if (R.limits) p.limits = { confidence: +R.limits.confidence || p.limits.confidence, maxAsks: Math.max(1, +R.limits.maxAsks || p.limits.maxAsks) };
  if (R.rules) p.review.rules = p.review.rules.map(function (r) { var o = R.rules.filter(function (x) { return x.id === r.id; })[0];
    if (!o) return r; var m = Object.assign({}, r, { flag: o.flag || r.flag, text: o.text || r.text, action: o.action || r.action, enabled: !!o.enabled });
    if (lockedRule(r)) m.enabled = true; return m; });
  return p;
}
function lockedRule(r) { return r.id === 'E5'; }
function loadClient() { var c = STORE.get('client') || clone(DEFAULT_CLIENT); if (!c.defaultEdits) c.defaultEdits = {}; return c; }
function loadPlatform() { return STORE.get('platform') || clone(DEFAULT_PLATFORM); }

// Helpers shared by the model, the engine and the pages.
function catById(client, id) { for (var i = 0; i < client.categories.length; i++) if (client.categories[i].id === id) return client.categories[i]; return null; }
function inScope(q, catId) { return q.scope === 'general' || (q.scope || []).indexOf(catId) > -1; }
// Plentific's default questions as this client asks them. A client may reword a default, change its answers or turn it off
// (client.defaultEdits, keyed by field). Safety checks (a question with a hazard answer) and the clarifying question can be
// reworded but not turned off, and a safety check keeps Plentific's answers so its hazard answer still matches.
function lockedDefault(q) { return q.field === 'clarify' || !!(q.hazard && q.hazard.equals); }
function platformQuestions(client, platform) {
  var E = client.defaultEdits || {};
  return platform.questions.map(function (q) {
    var o = Object.assign({ source: 'Platform default' }, q), e = E[q.field];
    if (e) {
      if (e.text) o.text = e.text;
      if (typeof e.why === 'string') o.why = e.why;
      if (!q.free && !lockedDefault(q) && e.options && e.options.length) o.options = e.options.slice();
      if (e.on === false && !lockedDefault(q)) o.off = true;
      o.edited = true;
    }
    return o;
  }).filter(function (q) { return !q.off; });
}
// The question that tells two close repairs apart, worded as this client asks it.
function disambiguationText(d, client) { var e = (client.defaultEdits || {})[d.field]; return e && e.text ? e.text : d.text; }
// All follow-up questions for a repair category: platform defaults first, then the client's own.
function questionsFor(catId, client, platform) {
  return platformQuestions(client, platform)
    .concat(client.questions.map(function (q) { return Object.assign({ source: 'Client' }, q); }))
    .filter(function (q) { return inScope(q, catId); });
}
function requiredFields(catId, client, platform) {
  var c = catById(client, catId); if (!c || c.safety) return [];
  var seen = {}, qs = questionsFor(catId, client, platform);
  // Questions about the repair first, general ones (such as access) last.
  qs = qs.filter(function (q) { return q.scope !== 'general'; }).concat(qs.filter(function (q) { return q.scope === 'general'; }));
  return qs.filter(function (q) { if (q.optional || seen[q.field]) return false; seen[q.field] = 1; return true; }).map(function (q) { return q.field; });
}
function questionByField(field, catId, client, platform) {
  var all = platformQuestions(client, platform).concat(client.questions.map(function (q) { return Object.assign({ source: 'Client' }, q); }));
  return all.filter(function (q) { return q.field === field && (!catId || inScope(q, catId)); })[0] || all.filter(function (q) { return q.field === field; })[0] || null;
}
function isGeneralField(field, client, platform) { var q = questionByField(field, null, client, platform); return !!q && q.scope === 'general'; }

function addHours(d, h) { return new Date(d.getTime() + h * 3600 * 1000); }
var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function pad2(n) { return (n < 10 ? '0' : '') + n; }
function fmtDate(d, withTime) { var s = DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear(); return withTime ? s + ', ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) : s; }
function fmtHours(h) { if (!(h > 0)) return 'Not set'; return h % 24 === 0 ? (h / 24 === 1 ? '24 hours' : h / 24 + ' days') : h + ' hours'; }
