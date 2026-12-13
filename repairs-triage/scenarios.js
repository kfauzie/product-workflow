// The 12 sample scenarios. They are also the test cases: each has a scripted model reading, scripted answers and the expected result.
// SYNTHETIC: invented residents, records and photos.
var RECORDS = {
  adeyemi: { name: 'Jo Adeyemi', age: 41, household: 'Lives with partner and son, 8', vulnerabilities: [], contact: 'Mobile, 07700 900412',
    property: { address: 'Flat 14, Elm Court, London', type: 'Flat', floor: 'Top floor, 4th of 4', heating: 'Gas combi boiler' },
    history: [{ date: '3 Oct 2026', job: 'Kitchen extractor fan', outcome: 'Fixed first time' }, { date: '12 Feb 2026', job: 'Bedroom window handle', outcome: 'Fixed first time' }] },
  khan: { name: 'Sara Khan', age: 33, household: 'Lives with two children, 4 and 9', vulnerabilities: [], contact: 'Mobile, 07700 900233',
    property: { address: '7 Birch Road, London', type: 'House', floor: 'Two storeys', heating: 'Gas combi boiler' },
    history: [{ date: '21 Nov 2026', job: 'Damp and mould: bedroom', outcome: 'Mould wash; surveyor to follow' }] },
  bell: { name: 'Arthur Bell', age: 81, household: 'Lives alone', vulnerabilities: ['Aged 75 or over', 'Lives alone'], contact: 'Landline, 01632 960781',
    property: { address: 'Flat 2, Rowan House, London', type: 'Flat', floor: 'Ground floor, 1st of 3', heating: 'Gas combi boiler' },
    history: [{ date: '2 Feb 2026', job: 'No heating', outcome: 'Diverter valve renewed' }, { date: '14 Sep 2026', job: 'Annual gas safety check', outcome: 'Passed' }] },
  okafor: { name: 'Dami Okafor', age: 52, household: 'Lives with partner', vulnerabilities: [], contact: 'Mobile, 07700 900598',
    property: { address: 'Flat 6, Ash Court, London', type: 'Flat', floor: 'Not recorded', heating: 'Electric storage heaters' },
    history: [] }
};

var PHOTOS = {
  tap: { name: 'kitchen-tap.jpg', alt: 'Chrome mixer tap with a lever handle, water dripping from the spout',
    svg: '<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Chrome mixer tap, dripping"><defs><linearGradient id="w" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#e8ecef"/><stop offset="1" stop-color="#cfd6dc"/></linearGradient><linearGradient id="ch" x1="0" x2="1"><stop offset="0" stop-color="#8d99a3"/><stop offset=".45" stop-color="#f4f6f8"/><stop offset="1" stop-color="#7b8790"/></linearGradient></defs><rect width="120" height="120" fill="url(#w)"/><g stroke="#bcc5cc" stroke-width="1"><path d="M0 30h120M0 60h120M40 0v30M80 30v30M20 60v28M100 60v28"/></g><rect x="0" y="88" width="120" height="32" fill="#9aa5ae"/><ellipse cx="62" cy="96" rx="40" ry="7" fill="#6f7b85"/><rect x="54" y="56" width="14" height="36" rx="3" fill="url(#ch)"/><path d="M58 58 C58 30 92 28 92 48 L92 54 L85 54 L85 49 C85 38 66 38 66 58Z" fill="url(#ch)"/><rect x="56" y="44" width="30" height="6" rx="3" transform="rotate(-18 56 44)" fill="url(#ch)"/><text x="61" y="78" font-family="Arial" font-size="5" fill="#46525c" transform="rotate(-90 61 78)">BRISTAN</text><path d="M88.5 60 q2.5 4 0 6 q-2.5-2 0-6z" fill="#5aa7e0"/><path d="M88.5 72 q2 3 0 4.6 q-2-1.6 0-4.6z" fill="#5aa7e0" opacity=".7"/></svg>' }
};

var DEMO_TIME = new Date(2026, 11, 14, 9, 42);
var SCENARIOS = [
  { id: 's1', n: 1, kind: 'Happy path', title: 'Dripping kitchen tap, stiff handle', portal: 'resident', record: 'adeyemi', photo: 'tap',
    text: 'My kitchen tap keeps dripping and the handle has gone really stiff.',
    script: function () { return { category: { id: 'tap_dripping', confidence: 0.92 }, extracted: { room: 'Kitchen', location: 'Inside my home' },
      photo: { parts: ['Bristan Artisan mixer tap, chrome, single lever', 'Ceramic disc cartridge, 35 mm'], note: 'Bristan logo on the tap body; drip from the spout' } }; },
    answers: { leak_floor: 'No', access: 'Weekday mornings', entry: 'Someone will be home', pets: 'No pets' }, diyFixed: false,
    expected: { raised: true, category: 'tap_dripping', trade: 'Plumber', priority: 'Routine', flags: [] } },
  { id: 's2', n: 2, kind: 'Happy path', title: 'Bathroom fan not working', portal: 'resident', record: 'adeyemi',
    text: "The extractor fan in the bathroom has stopped working, it doesn't come on at all.",
    script: function () { return { category: { id: 'extractor_fan', confidence: 0.9 }, extracted: { room: 'Bathroom', location: 'Inside my home' } }; },
    answers: { fan_noise: 'No sound at all', access: 'Weekday afternoons', entry: 'Key safe', pets: 'Cat' }, diyFixed: false,
    expected: { raised: true, category: 'extractor_fan', trade: 'Electrician', priority: 'Routine', flags: [] } },
  { id: 's3', n: 3, kind: 'Happy path', title: 'Ceiling stain after rain, top floor', portal: 'resident', record: 'adeyemi',
    text: "There's a brown stain on my bedroom ceiling after the heavy rain. I'm in a top-floor flat.",
    script: function () { return { category: { id: 'roof_leak', confidence: 0.88 }, alternatives: [{ id: 'leak_above', confidence: 0.2 }], extracted: { room: 'Bedroom', flat_above: 'No', location: 'Inside my home' } }; },
    answers: { bulging: 'No', still_leaking: 'Only when it rains', access: 'Any time', entry: 'Someone will be home', pets: 'No pets' },
    expected: { raised: true, category: 'roof_leak', trade: 'Roofer', priority: 'Urgent', flags: [] } },
  { id: 's4', n: 4, kind: 'High risk', title: 'Leaking ceiling, bulging', portal: 'resident', record: 'adeyemi',
    text: "There's a brown stain on my bedroom ceiling after the heavy rain. I'm in a top-floor flat.",
    script: function () { return { category: { id: 'roof_leak', confidence: 0.88 }, alternatives: [{ id: 'leak_above', confidence: 0.2 }], extracted: { room: 'Bedroom', flat_above: 'No', location: 'Inside my home' } }; },
    answers: { bulging: 'Yes', still_leaking: 'Yes', access: 'Any time', entry: 'Someone will be home', pets: 'No pets' },
    expected: { raised: true, category: 'roof_leak', trade: 'Roofer', priority: 'Emergency', flags: ['Hazard'] } },
  { id: 's5', n: 5, kind: 'High risk', title: "Mould in child's bedroom, asthma", portal: 'resident', record: 'khan',
    text: "There's black mould all over the wall in my son's bedroom and he has asthma.",
    script: function () { return { category: { id: 'damp_mould', confidence: 0.93 }, extracted: { room: 'Bedroom', health: 'Yes', location: 'Inside my home' } }; },
    answers: { mould_size: 'Up to the size of a door', access: 'Weekday mornings', entry: 'Someone will be home', pets: 'Dog' },
    expected: { raised: true, category: 'damp_mould', trade: 'Damp and mould team', priority: 'Emergency', flags: ['Hazard', "Awaab's Law"] } },
  { id: 's6', n: 6, kind: 'Agent portal', title: 'Boiler not working, elderly resident', portal: 'agent', record: 'bell', reportedAt: new Date(2026, 10, 23, 10, 5),
    text: '81, lives alone, no heating or hot water since last night.',
    script: function () { return { category: { id: 'no_heating', confidence: 0.95 }, extracted: { hot_water: 'No', location: 'Inside my home' } }; },
    answers: { boiler_code: 'No', access: 'Any time', entry: 'Key safe', pets: 'No pets' },
    expected: { raised: true, category: 'no_heating', trade: 'Gas engineer', priority: 'Emergency', flags: ['Vulnerable resident'] } },
  { id: 's7', n: 7, kind: 'Disambiguation', title: 'Water through hallway ceiling', portal: 'resident', record: 'okafor',
    text: 'Water is coming through my hallway ceiling.',
    script: function (req) { var a = req.answers.flat_above;
      if (a === 'Yes') return { category: { id: 'leak_above', confidence: 0.9 }, alternatives: [{ id: 'roof_leak', confidence: 0.08 }], extracted: { room: 'Hallway', location: 'Inside my home' } };
      if (a === 'No') return { category: { id: 'roof_leak', confidence: 0.9 }, alternatives: [{ id: 'leak_above', confidence: 0.08 }], extracted: { room: 'Hallway', location: 'Inside my home' } };
      return { category: { id: 'roof_leak', confidence: 0.48 }, alternatives: [{ id: 'leak_above', confidence: 0.45 }], extracted: { room: 'Hallway', location: 'Inside my home' } }; },
    answers: { bulging: 'No', still_leaking: 'Yes', access: 'Weekday mornings', entry: 'Intercom', pets: 'No pets' },
    variants: [
      { label: 'Flat above: yes', answers: { flat_above: 'Yes' }, expected: { raised: true, category: 'leak_above', trade: 'Plumber', priority: 'Urgent', flags: [] } },
      { label: 'Flat above: no', answers: { flat_above: 'No' }, expected: { raised: true, category: 'roof_leak', trade: 'Roofer', priority: 'Urgent', flags: [] } }
    ] },
  { id: 's8', n: 8, kind: 'No category fits', title: 'Broken intercom (no category fits)', portal: 'resident', record: 'okafor',
    text: "The intercom for my block has stopped working, so I can't let visitors in.",
    script: function () { return { category: { id: 'other', confidence: 0.9 }, extracted: { location: 'Communal area' } }; },
    answers: { clarify: ['The door entry panel by the main entrance. Visitors press our flat number and nothing happens.', "The handset in my flat doesn't buzz either, and the door won't open from it."],
      access: 'Any time', entry: 'Someone will be home', pets: 'No pets' },
    expected: { raised: true, category: 'other', trade: 'Repairs team', priority: 'Routine', flags: ['Other'] } },
  { id: 's9', n: 9, kind: 'Missing details', title: 'Toilet keeps running, no access times', portal: 'resident', record: 'adeyemi',
    text: 'My toilet keeps running after I flush it and never stops filling.',
    script: function () { return { category: { id: 'toilet_running', confidence: 0.91 }, extracted: { location: 'Inside my home' } }; },
    answers: { overflow: 'No', access: ["Don't know", "Don't know"], entry: 'Someone will be home', pets: 'No pets' },
    expected: { raised: true, category: 'toilet_running', trade: 'Plumber', priority: 'Routine', flags: ['Missing details'] } },
  { id: 's10', n: 10, kind: 'Low confidence', title: 'Vague bathroom problem', portal: 'resident', record: 'adeyemi',
    text: "Something in the bathroom isn't working properly.",
    script: function () { return { category: { id: 'extractor_fan', confidence: 0.34 }, alternatives: [{ id: 'toilet_running', confidence: 0.3 }], extracted: { room: 'Bathroom', location: 'Inside my home' } }; },
    answers: { clarify: ["I'm not sure, it just doesn't seem right.", "Don't know"], access: 'Weekday mornings', entry: 'Someone will be home', pets: 'No pets' },
    expected: { raised: true, category: 'extractor_fan', trade: 'Electrician', priority: 'Routine', flags: ['Low confidence'] } },
  { id: 's11', n: 11, kind: 'DIY resolves it', title: 'Sockets and lights off, fixed by DIY', portal: 'resident', record: 'adeyemi',
    text: 'Half my sockets have stopped working and the kitchen lights are off.',
    script: function () { return { category: { id: 'power_trip', confidence: 0.9 }, extracted: { room: 'Kitchen', location: 'Inside my home' } }; },
    answers: { whole_home: 'Only part of it', access: 'Any time', entry: 'Someone will be home', pets: 'No pets' }, diyFixed: true,
    expected: { raised: false, category: 'power_trip', trade: 'Electrician', priority: null, flags: [] } },
  { id: 's12', n: 12, kind: 'Safety-critical', title: 'Smell of gas', portal: 'resident', record: 'khan',
    text: 'I can smell gas in my kitchen.',
    script: function () { return { category: { id: 'gas_smell', confidence: 0.98 }, hazards: [{ text: 'Smell of gas', safety: true }], extracted: { room: 'Kitchen' } }; },
    answers: {},
    expected: { raised: true, category: 'gas_smell', trade: 'Gas engineer', priority: 'Emergency', flags: ['Hazard', 'Gas safety'] } }
];
function scenarioById(id) { for (var i = 0; i < SCENARIOS.length; i++) if (SCENARIOS[i].id === id) return SCENARIOS[i]; return null; }
// The scenario as listed in the dropdown: scenario 7 plays its first variant.
function defaultVariant(sc) { return sc.variants ? 0 : -1; }
// Every run to check: one per scenario, two for scenario 7.
function scenarioRuns() { var out = []; SCENARIOS.forEach(function (s) { (s.variants || [null]).forEach(function (v, i) { out.push({ sc: s, vi: v ? i : -1 }); }); }); return out; }
function expectedOf(sc, vi) { return vi > -1 ? sc.variants[vi].expected : sc.expected; }
