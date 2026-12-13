// The model interface: one call per turn. Every model takes the same request and returns the same response (RESPONSE_SCHEMA).
//   scripted(script): deterministic responses for the sample scenarios, so a live demo never surprises.
//   keyword():        a rule-based matcher for typed reports when no live model is connected.
//   live(platform):   sends the prompt built from Super admin's template to the server, which calls the LLM only if it holds an API key.
// No model ever sets priority, SLA or SOR: the response has no field for them, and the engine ignores anything extra.
var MODEL = (function () {
  function list(o) { return Object.keys(o || {}).length ? Object.keys(o).map(function (k) { return k + ': ' + o[k]; }).join('; ') : 'none'; }

  // Fill the editable prompt template with this turn's request.
  function buildPrompt(req) {
    var c = req.client, p = req.platform;
    var cats = c.categories.map(function (x) { return '- ' + x.id + ': ' + x.path.join(' > ') + ' (' + x.service + ', ' + x.category + ')'; }).join('\n');
    var qs = c.categories.filter(function (x) { return !x.safety; }).map(function (x) {
      return '- ' + x.id + ': ' + (requiredFields(x.id, c, p).join(', ') || 'none'); }).join('\n')
      + '\n- disambiguation: ' + p.disambiguation.map(function (d) { return d.field + ' (' + d.pair.join(' or ') + ')'; }).join(', ');
    var r = req.record || {};
    var rec = r.name ? [r.name + ', ' + r.age, 'Household: ' + r.household, 'Vulnerabilities: ' + ((r.vulnerabilities || []).join(', ') || 'none recorded'),
      'Property: ' + r.property.type + ', ' + r.property.floor + ', ' + r.property.heating].join('\n') : 'none';
    var vals = { client_name: c.name, categories: cats, questions: qs, record: rec, description: req.text || '',
      photo: req.photo ? req.photo.name : 'none', answers: list(req.answers), schema: JSON.stringify(RESPONSE_SCHEMA, null, 2),
      confidence_cutoff: Math.round(p.limits.confidence * 100) / 100 + ' (' + Math.round(p.limits.confidence * 100) + '%)', max_asks: String(p.limits.maxAsks) };
    return p.prompt.replace(/\{\{(\w+)\}\}/g, function (m, k) { return k in vals ? vals[k] : m; });
  }

  // Complete a model reading against the client's config: what is still missing, the hazards in the answers, any disambiguation.
  function finish(r, req) {
    var c = req.client, p = req.platform, known = Object.assign({}, r.extracted || {}, req.answers || {});
    var cat = catById(c, r.category.id) || catById(c, 'other');
    var alts = (r.alternatives || []).filter(function (a) { return catById(c, a.id); });
    var dis = null;
    if (alts[0]) p.disambiguation.forEach(function (d) {
      if (!dis && d.pair.indexOf(cat.id) > -1 && d.pair.indexOf(alts[0].id) > -1 && !(d.field in known) && r.category.confidence - alts[0].confidence < 0.15)
        dis = { field: d.field, text: disambiguationText(d, c), why: d.why, options: Object.keys(d.options), between: [cat.id, alts[0].id] };
    });
    var hazards = (r.hazards || []).slice();
    questionsFor(cat.id, c, p).forEach(function (q) { if (q.hazard && q.hazard.equals && known[q.field] === q.hazard.equals) hazards.push({ text: q.hazard.text || q.text.replace(/\?$/, ''), safety: false, field: q.field }); });
    var missing = requiredFields(cat.id, c, p).filter(function (f) { return !(f in known); });
    // Unclear, or no repair category fits: ask the resident to say more before passing it on (the engine stops at the ask limit).
    if ((r.category.confidence < p.limits.confidence || cat.other) && !dis && !cat.safety) missing.unshift('clarify');
    return { category: { id: cat.id, confidence: r.category.confidence }, alternatives: alts, disambiguation: dis, hazards: hazards,
      safety: hazards.some(function (h) { return h.safety; }), extracted: r.extracted || {}, photo: r.photo || null, missing: missing,
      ask: missing[0] === 'clarify' && typeof r.ask === 'string' && r.ask ? r.ask : null };
  }

  function scripted(script) {
    return { kind: 'scripted', label: 'Scripted responses', interpret: function (req) { return Promise.resolve(finish(script(req), req)); } };
  }

  // Rule-based matcher: the engine for typed reports when no live model is connected. Same interface as a model call.
  // Steps: tidy the text (case, quotes, common misspellings), drop anything the resident denies ("no smell", "not the tap"),
  // score each repair category on its signals, then decide: one clear winner, a close pair to tell apart, or unclear.
  // Strong signals (4) name the thing itself: a tap, the toilet, the boiler, mould. Weak signals (1) fit several repairs,
  // such as dripping or a leak, so weak words alone never pick a repair: the resident is asked where the problem is.
  var SIGNALS = {
    tap_dripping: [['\\btaps?\\b|faucet', 4], ['mixer', 3], ['spout', 2], ['\\bsinks?\\b|basin', 2], ['washer', 1], ['kitchen|bathroom', 1], ['drip\\w*', 1], ['\\bleak\\w*', 1]],
    extractor_fan: [['\\bfans?\\b', 4], ['extractor', 4], ['ventilat\\w*|\\bvents?\\b', 2], ['steam\\w*', 1]],
    roof_leak: [['\\broofs?\\b|roofing', 4], ['\\brain\\w*|downpour|storm', 3], ['gutter\\w*', 3], ['\\bloft\\b|attic', 2], ['top.floor', 2], ['\\btiles?\\b', 1], ['ceiling', 1], ['stain\\w*', 1], ['drip\\w*', 1], ['\\bleak\\w*', 1]],
    leak_above: [['upstairs|(flat|neighbou?rs?|floor|bathroom) above|from above|above (me|us|mine)', 4], ['ceiling', 2], ['coming through', 1], ['stain\\w*', 1], ['drip\\w*', 1], ['\\bleak\\w*', 1]],
    damp_mould: [['\\bmou?ld\\w*', 4], ['\\bdamp\\w*', 4], ['condensation', 4], ['mildew', 4], ['(dark|black|grey|green|brown) (spots?|patch\\w*|marks?|specks?|dots?)', 4], ['musty|mouldy smell', 3], ['wet walls?', 2], ['peeling (wallpaper|paint)', 2]],
    no_heating: [['heating', 4], ['hot water', 4], ['boiler', 4], ['radiators?|\\brads?\\b', 3], ['thermostat', 2], ['pilot light', 3], ['\\bno heat\\b', 4], ['freezing|stone cold', 1], ['\\bcold (shower|house|flat|home)', 1]],
    toilet_running: [['toilet', 4], ['\\bloo\\b|\\bwc\\b', 4], ['cistern', 4], ['flush\\w*', 3], ['(keeps?|kept|won\'?t stop|non.?stop|constantly) (running|filling|refilling|flowing)', 2], ['overflow', 1]],
    power_trip: [['sockets?|plug points?', 4], ['fuse ?box|consumer unit|\\bfuses?\\b|\\brcd\\b|trip switch', 4], ['trip\\w*', 3], ['\\bpower\\b', 2], ['electric\\w*', 2], ['lights? (have |has |keep )?(gone|go|went|off|out|not working|stopped)', 2]]
  };
  // Words a resident may deny. A denial removes only these, so "no heating" or "no power" still count as the fault.
  var DENIABLE = /^(smell\w*|gas|mou?ld\w*|damp\w*|taps?|toilet|loo|boiler|fans?|roofs?|rain\w*|ceilings?|sockets?|drip\w*|leak\w*|spots?|condensation|upstairs|sinks?|water)$/;
  var NEGATION = /^(no|not|don'?t|dont|doesn'?t|doesnt|isn'?t|isnt|aren'?t|arent|never|without|nothing|none|can'?t|cant|cannot)$/;
  // Common misspellings are fixed against these words (one letter out, words of five letters or more).
  var VOCAB = ['toilet', 'cistern', 'flush', 'flushing', 'running', 'dripping', 'dripped', 'leaking', 'leaks', 'boiler', 'heating', 'radiator', 'radiators',
    'mould', 'mouldy', 'condensation', 'ceiling', 'extractor', 'socket', 'sockets', 'electric', 'electricity', 'tripped', 'tripping', 'kitchen',
    'bathroom', 'bedroom', 'upstairs', 'smell', 'smells', 'gutter', 'thermostat', 'faucet', 'basin', 'mixer', 'musty', 'damp', 'stain'];
  function near(a, b) { // true when a and b differ by one letter (added, dropped, changed or swapped)
    if (Math.abs(a.length - b.length) > 1) return false;
    var i = 0; while (i < a.length && a[i] === b[i]) i++;
    if (i === a.length && a.length === b.length) return true;
    return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) ||
      (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  }
  function tidy(text) {
    var t = (text || '').toLowerCase().replace(/[’‘`]/g, "'").replace(/\bmold/g, 'mould');
    t = t.replace(/[a-z']+/g, function (w) {
      if (w.length < 5 || VOCAB.indexOf(w) > -1) return w;
      for (var i = 0; i < VOCAB.length; i++) if (VOCAB[i].length >= 5 && near(w, VOCAB[i])) return VOCAB[i];
      return w;
    });
    // Denials: within a clause, a denied word up to three words after "no", "not", "don't" and so on is dropped.
    // "won't stop dripping" and "can't stop the drip" are not denials of the drip.
    return t.split(/([.,;:!?\n]+|\s+but\s+|\s+just\s+|\s+only\s+|\s+and\s+)/).map(function (clause) {
      var w = clause.split(/\s+/), out = [], left = 0;
      w.forEach(function (x) {
        if (NEGATION.test(x)) { left = 3; out.push(x); return; }
        if (/^(stop|stops|stopped|stopping|turn|off)$/.test(x)) left = 0;
        if (left > 0) { left--; if (DENIABLE.test(x)) { out.push('~'); return; } }
        out.push(x);
      });
      return out.join(' ');
    }).join('');
  }
  var ROOMS = [['kitchen', 'Kitchen'], ['bathroom|shower room|en.?suite', 'Bathroom'], ['bedroom', 'Bedroom'], ['living room|lounge|sitting room', 'Living room'], ['hallway|\\bhall\\b|landing', 'Hallway']];
  var CLOSE = 3; // scores within this many points count as about the same
  function score(t, client) {
    return Object.keys(SIGNALS).map(function (id) {
      var s = 0, strong = 0;
      SIGNALS[id].forEach(function (sg) { if (new RegExp(sg[0], 'i').test(t)) { s += sg[1]; if (sg[1] >= 3) strong++; } });
      return { id: id, s: s, strong: strong };
    }).filter(function (x) { return x.s > 0 && catById(client, x.id); }).sort(function (a, b) { return b.s - a.s || b.strong - a.strong; });
  }
  function isGas(t) {
    if (/smell\w*( of| like)? gas|gas (smell|leak)|leak\w* gas|whiff of gas|rotten eggs?|sulphur|sulfur/.test(t)) return true;
    if (/\bgas\b/.test(t) && !/boiler|heating|hot water|meter|bill|cooker|hob|oven|fire/.test(t)) return true;
    return false; // only a report that names gas (or rotten eggs) counts: any other smell gets the clarifying question
  }
  // Confidence from the evidence: one strong signal reads as 0.9, weak words alone stay below the cut-off,
  // and a runner-up close behind lowers it (unless one question tells that pair apart).
  function conf(top, second, paired) {
    var c = Math.min(0.95, 0.5 + top.s / 10);
    if (!top.strong) c = Math.min(c, 0.6);
    if (second && !paired) c -= Math.max(0, 2 - (top.s - second.s)) * 0.1;
    return Math.round(Math.max(0.3, c) * 100) / 100;
  }
  function pairOf(platform, a, b) { return b && platform.disambiguation.some(function (d) { return d.pair.indexOf(a) > -1 && d.pair.indexOf(b) > -1; }); }
  // When the repair is unclear, ask about what is missing, not a general question.
  function clarifyText(t, scored) {
    var ids = scored.map(function (x) { return x.id; });
    if (/drip|leak|water|wet|flood/.test(t) && !scored.some(function (x) { return x.strong; }))
      return 'Where is the water coming from? For example a tap, a pipe, the toilet or the ceiling.';
    if (/smell|odou?r|stink/.test(t)) return 'What does it smell like, and where is it strongest? If it smells of gas, say so straight away.';
    if (/electric|power|lights?\b/.test(t) && ids.indexOf('power_trip') > -1) return 'What has stopped working: the sockets, the lights, or everything?';
    return null; // the platform's own clarifying question
  }
  function fromRecord(rec) { // is there a flat above, from the resident record?
    var p = rec && rec.property; if (!p) return null;
    if (/house|bungalow|top floor/i.test(p.type + ' ' + p.floor)) return 'No';
    var m = /(\d+)\w* of (\d+)/.exec(p.floor || ''); if (m) return +m[1] < +m[2] ? 'Yes' : 'No';
    return null;
  }
  function keyword() {
    return { kind: 'keyword', label: 'Rule-based matcher', interpret: function (req) {
      var t = tidy(req.text), ex = {}, P = req.platform;
      if (isGas(t)) return Promise.resolve(finish({ category: { id: 'gas_smell', confidence: 0.95 }, hazards: [{ text: 'Smell of gas', safety: true }] }, req));
      var scored = score(t, req.client);
      ROOMS.forEach(function (r) { if (!ex.room && new RegExp(r[0]).test(t)) ex.room = r[1]; });
      if (/\b(son|daughter|baby|babies|child|children|kids?|toddler|asthma|copd|pregnan\w*|breathing)\b/.test(t)) ex.health = 'Yes';
      if (/top.floor|no (flat|one|neighbou?r) above|nobody above/.test(t)) ex.flat_above = 'No';
      else if (/upstairs|(flat|neighbou?rs?) above|from above/.test(t)) ex.flat_above = 'Yes';
      else if (fromRecord(req.record)) ex.flat_above = fromRecord(req.record);
      if (/bulg\w*|sag\w*|near (the |a )?light|light fitting/.test(t)) ex.bulging = 'Yes';
      if (/communal|stair\w*|corridor|\blifts?\b|entrance|bin store|car park|\bblock\b|intercom/.test(t)) ex.location = 'Communal area';
      else if (/\b(my|our)\b/.test(t) || ex.room) ex.location = 'Inside my home';
      if (/no (heating (or|and) )?hot water/.test(t)) ex.hot_water = 'No';
      // A disambiguation answer (given, or read from the words or the record) settles its pair.
      P.disambiguation.forEach(function (d) { var a = req.answers && req.answers[d.field] || ex[d.field];
        if (a && d.options[a] && scored[0] && d.pair.indexOf(scored[0].id) > -1 && (!scored[1] || d.pair.indexOf(scored[1].id) > -1 || scored[0].s - scored[1].s >= CLOSE))
          scored = [{ id: d.options[a], s: Math.max(scored[0].s, 4), strong: 1 }]; });
      var top = scored[0], second = scored[1], r;
      if (!top) r = { category: { id: 'other', confidence: 0.9 } }; // nothing matched: Other
      else if (!top.strong && second && second.s === top.s && !pairOf(P, top.id, second.id))
        r = { category: { id: 'other', confidence: 0.5 }, alternatives: scored.slice(0, 2).map(function (x) { return { id: x.id, confidence: 0.4 }; }) }; // weak words that fit several repairs
      else {
        var paired = pairOf(P, top.id, second && second.id);
        r = { category: { id: top.id, confidence: conf(top, second, paired) } };
        // About the same score: offered as a close alternative, so the pair's disambiguation question is asked if one exists.
        if (second) r.alternatives = [{ id: second.id, confidence: top.s - second.s < CLOSE ? Math.round((r.category.confidence - 0.05) * 100) / 100 : Math.max(0.1, Math.round((conf(second) - 0.2) * 100) / 100) }];
      }
      r.extracted = ex; r.hazards = []; r.ask = clarifyText(t, scored);
      return Promise.resolve(finish(r, req));
    } };
  }

  // Live model: the browser never holds an API key. It posts the prompt to the platform's server endpoint, which calls the LLM.
  function live(platform) {
    return { kind: 'live', label: 'Live model (' + platform.model.modelId + ')', interpret: function (req) {
      return fetch(platform.model.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: platform.model.modelId, prompt: buildPrompt(req) }) })
        .then(function (res) { if (!res.ok) throw new Error('Live model returned ' + res.status); return res.json(); })
        .then(function (r) { return finish(r, req); });
    } };
  }

  return { buildPrompt: buildPrompt, finish: finish, scripted: scripted, keyword: keyword, live: live };
})();
