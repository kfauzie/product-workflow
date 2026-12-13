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
        dis = { field: d.field, text: d.text, why: d.why, options: Object.keys(d.options), between: [cat.id, alts[0].id] };
    });
    var hazards = (r.hazards || []).slice();
    questionsFor(cat.id, c, p).forEach(function (q) { if (q.hazard && q.hazard.equals && known[q.field] === q.hazard.equals) hazards.push({ text: q.hazard.text || q.text.replace(/\?$/, ''), safety: false }); });
    var missing = requiredFields(cat.id, c, p).filter(function (f) { return !(f in known); });
    // Unclear, or no repair category fits: ask the resident to say more before passing it on (the engine stops at the ask limit).
    if ((r.category.confidence < p.limits.confidence || cat.other) && !dis && !cat.safety) missing.unshift('clarify');
    return { category: { id: cat.id, confidence: r.category.confidence }, alternatives: alts, disambiguation: dis, hazards: hazards,
      safety: hazards.some(function (h) { return h.safety; }), extracted: r.extracted || {}, photo: r.photo || null, missing: missing };
  }

  function scripted(script) {
    return { kind: 'scripted', label: 'Scripted responses', interpret: function (req) { return Promise.resolve(finish(script(req), req)); } };
  }

  // Rule-based matcher: the engine for typed reports when no live model is connected. Same interface as a model call.
  // Each category scores the keywords and synonyms found in the description; the highest score wins.
  var SIGNALS = {
    tap_dripping: [['\\btaps?\\b', 3], ['drip\\w*', 3], ['\\bleak\\w*', 1], ['mixer', 2], ['spout', 2], ['handle', 1], ['stiff', 1], ['\\bsink\\b|basin', 1]],
    extractor_fan: [['\\bfan\\b', 3], ['extractor', 3], ['ventilat\\w*|\\bvent\\b', 2], ['steam', 1]],
    roof_leak: [['\\brain\\w*', 3], ['\\broof\\w*', 3], ['tiles?', 1], ['gutter\\w*', 2], ['\\bloft\\b|attic', 2], ['ceiling', 1], ['stain\\w*', 1], ['top.floor', 2], ['\\bleak\\w*', 1]],
    leak_above: [['ceiling', 2], ['upstairs|flat above|neighbou?r above', 3], ['stain\\w*', 1], ['coming through', 1], ['\\bleak\\w*', 1]],
    damp_mould: [['\\bmou?ld\\w*', 3], ['\\bdamp\\w*', 3], ['condensation', 3], ['mildew', 3], ['\\bblack\\b', 1], ['(dark|black|grey|green) (spots?|patch\\w*|marks?|specks?)', 3], ['musty', 2], ['wet walls?', 2]],
    no_heating: [['heating', 3], ['hot water', 3], ['boiler', 3], ['radiators?', 2], ['\\bcold\\b', 1], ['freezing', 1], ['shower', 1]],
    toilet_running: [['toilet', 3], ['\\bloo\\b|\\bwc\\b', 3], ['cistern', 3], ['flush\\w*', 2], ['running', 1]],
    power_trip: [['sockets?', 3], ['\\bpower\\b', 2], ['\\bfuses?\\b|fuse ?box|consumer unit', 3], ['trip\\w*', 3], ['electric\\w*', 2], ['lights? (have |has )?(gone|off|out)', 2]]
  };
  var ROOMS = [['kitchen', 'Kitchen'], ['bathroom', 'Bathroom'], ['bedroom', 'Bedroom'], ['living room|lounge', 'Living room'], ['hallway|\\bhall\\b|landing', 'Hallway']];
  var CLOSE = 3; // scores within this many points count as about the same
  function score(t, client) {
    return Object.keys(SIGNALS).map(function (id) {
      var s = 0; SIGNALS[id].forEach(function (sg) { if (new RegExp(sg[0], 'i').test(t)) s += sg[1]; }); return { id: id, s: s };
    }).filter(function (x) { return x.s > 0 && catById(client, x.id); }).sort(function (a, b) { return b.s - a.s; });
  }
  // "I don't smell anything", "no gas smell": a smell or gas that is denied close by does not count. Only a negation
  // within two words is read this way, so "the boiler isn't working and I can smell gas" still goes to the gas emergency.
  var DENIED = /\b(?:don'?t|do not|doesn'?t|does not|can'?t|cannot|not|no|never|isn'?t|is not|nothing)\s+(?:\w+\s+){0,2}?(?:smell\w*|gas)\b(?:\s+(?:smell\w*|anything|leak\w*))?/g;
  function isGas(t, scored) {
    t = t.replace(/[’‘]/g, "'").replace(DENIED, ' ');
    if (/smell\w*( of)? gas|gas (smell|leak)|leak\w* gas|whiff of gas|rotten eggs?/.test(t)) return true;
    if (/\bgas\b/.test(t) && !/boiler|heating|hot water|meter|bill|cooker|hob/.test(t)) return true;
    return false; // only a report that names gas (or rotten eggs) counts: any other smell gets the clarifying question
  }
  function conf(s) { return Math.round(Math.min(0.95, 0.75 + s / 20) * 100) / 100; } // one clear keyword (3 points) reads as 0.9
  function keyword() {
    return { kind: 'keyword', label: 'Rule-based matcher', interpret: function (req) {
      var t = (req.text || '').toLowerCase(), ex = {};
      var scored = score(t, req.client);
      if (isGas(t, scored)) return Promise.resolve(finish({ category: { id: 'gas_smell', confidence: 0.95 }, hazards: [{ text: 'Smell of gas', safety: true }] }, req));
      ROOMS.forEach(function (r) { if (!ex.room && new RegExp(r[0]).test(t)) ex.room = r[1]; });
      if (/\b(son|daughter|baby|child|kids?|toddler|asthma|copd|pregnan\w*)\b/.test(t)) ex.health = 'Yes';
      if (/top.floor/.test(t)) ex.flat_above = 'No'; else if (/upstairs|flat above|neighbou?r above/.test(t)) ex.flat_above = 'Yes';
      if (/bulg\w*|near (the |a )?light/.test(t)) ex.bulging = 'Yes';
      if (/communal|stair\w*|corridor|\blifts?\b|entrance|bin store|car park|\bblock\b|intercom/.test(t)) ex.location = 'Communal area';
      else if (/\b(my|our)\b/.test(t) || ex.room) ex.location = 'Inside my home';
      if (/no (heating (or|and) )?hot water/.test(t)) ex.hot_water = 'No';
      // A disambiguation answer settles its pair.
      req.platform.disambiguation.forEach(function (d) { var a = req.answers && req.answers[d.field] || ex[d.field];
        if (a && d.options[a] && scored[0] && d.pair.indexOf(scored[0].id) > -1) scored = [{ id: d.options[a], s: 8 }]; });
      var top = scored[0], second = scored[1], r;
      if (!top) r = { category: { id: 'other', confidence: 0.9 } }; // nothing matched: Other
      else {
        r = { category: { id: top.id, confidence: conf(top.s) } };
        // About the same score: offered as a close alternative, so the pair's disambiguation question is asked if one exists.
        if (second) r.alternatives = [{ id: second.id, confidence: top.s - second.s < CLOSE ? Math.round((conf(top.s) - 0.05) * 100) / 100 : conf(second.s) - 0.2 }];
      }
      r.extracted = ex; r.hazards = [];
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
