// The model interface: one call per turn. Every model takes the same request and returns the same response (RESPONSE_SCHEMA).
//   scripted(script): deterministic responses for the sample scenarios, so a live demo never surprises.
//   keyword():        a keyword stand-in for manual mode, until a live model is connected.
//   live(platform):   sends the prompt built from Superadmin's template to a server endpoint that calls the LLM.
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
      photo: req.photo ? req.photo.name : 'none', answers: list(req.answers), schema: JSON.stringify(RESPONSE_SCHEMA, null, 2) };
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
    questionsFor(cat.id, c, p).forEach(function (q) { if (q.hazard && known[q.field] === q.hazard.equals) hazards.push({ text: q.hazard.text, safety: false }); });
    var missing = requiredFields(cat.id, c, p).filter(function (f) { return !(f in known); });
    if (r.category.confidence < c.escalation.confidence && !dis && !cat.safety) missing.unshift('clarify');
    return { category: { id: cat.id, confidence: r.category.confidence }, alternatives: alts, disambiguation: dis, hazards: hazards,
      safety: hazards.some(function (h) { return h.safety; }), extracted: r.extracted || {}, photo: r.photo || null, missing: missing };
  }

  function scripted(script) {
    return { kind: 'scripted', label: 'Scripted responses', interpret: function (req) { return Promise.resolve(finish(script(req), req)); } };
  }

  // Keyword stand-in for manual mode.
  var SIGNALS = {
    tap_dripping: [['\\btaps?\\b', 3], ['drip\\w*', 3], ['handle', 1], ['stiff', 1], ['mixer', 1]],
    extractor_fan: [['\\bfan\\b', 3], ['extractor', 3], ['bathroom', 1], ['steam', 1]],
    roof_leak: [['\\brain\\w*', 3], ['\\broof\\b', 3], ['ceiling', 1], ['stain\\w*', 1], ['\\bloft\\b', 1], ['top.floor', 2]],
    leak_above: [['ceiling', 2], ['upstairs|flat above', 3], ['stain\\w*', 1], ['coming through', 1]],
    damp_mould: [['\\bmou?ld\\w*', 3], ['\\bdamp\\w*', 3], ['\\bblack\\b', 1], ['condensation', 2]],
    no_heating: [['heating', 3], ['hot water', 3], ['boiler', 2], ['radiators?', 1], ['\\bcold\\b', 1]],
    toilet_running: [['toilet', 3], ['cistern', 3], ['flush\\w*', 2], ['running', 1]],
    power_trip: [['sockets?', 3], ['\\bpower\\b', 2], ['\\bfuse', 3], ['trip\\w*', 3], ['lights? (have |has )?(gone|off)', 2]]
  };
  var ROOMS = [['kitchen', 'Kitchen'], ['bathroom', 'Bathroom'], ['bedroom', 'Bedroom'], ['living room|lounge', 'Living room'], ['hallway|\\bhall\\b|landing', 'Hallway']];
  function keyword() {
    return { kind: 'keyword', label: 'Keyword stand-in', interpret: function (req) {
      var t = (req.text || '').toLowerCase(), ex = {}, hz = [];
      if (/smell\w*( of)? gas|gas smell/.test(t)) return Promise.resolve(finish({ category: { id: 'gas_smell', confidence: 0.97 }, hazards: [{ text: 'Smell of gas', safety: true }] }, req));
      ROOMS.forEach(function (r) { if (!ex.room && new RegExp(r[0]).test(t)) ex.room = r[1]; });
      if (/\b(son|daughter|baby|child|kids?|toddler|asthma|copd|pregnan\w*)\b/.test(t)) ex.health = 'Yes';
      if (/top.floor/.test(t)) ex.flat_above = 'No'; else if (/upstairs|flat above/.test(t)) ex.flat_above = 'Yes';
      if (/bulg\w*|near (the |a )?light/.test(t)) { ex.bulging = 'Yes'; }
      ['Bristan', 'Grohe', 'Franke'].forEach(function (m) { if (t.indexOf(m.toLowerCase()) > -1) ex.make = m; });
      var scored = Object.keys(SIGNALS).map(function (id) {
        var s = 0; SIGNALS[id].forEach(function (sg) { if (new RegExp(sg[0], 'i').test(t)) s += sg[1]; }); return { id: id, s: s };
      }).filter(function (x) { return x.s > 0 && catById(req.client, x.id); }).sort(function (a, b) { return b.s - a.s; });
      // A disambiguation answer settles the pair.
      req.platform.disambiguation.forEach(function (d) { var a = req.answers && req.answers[d.field] || ex[d.field];
        if (a && d.options[a] && scored[0] && d.pair.indexOf(scored[0].id) > -1) { scored = [{ id: d.options[a], s: 8 }]; } });
      var words = t.split(/\s+/).filter(Boolean).length, top = scored[0], second = scored[1], r;
      if (!top || top.s < 2) r = { category: { id: 'other', confidence: words >= 7 ? 0.8 : 0.3 } };
      else {
        var conf = Math.min(0.95, top.s / 8);
        r = { category: { id: top.id, confidence: Math.round(conf * 100) / 100 } };
        if (second) r.alternatives = [{ id: second.id, confidence: Math.round(Math.min(0.95, second.s / 8) * 100) / 100 }];
        if (second && top.s - second.s < 3) r.alternatives[0].confidence = Math.round((conf - 0.05) * 100) / 100;
      }
      r.extracted = ex; r.hazards = hz;
      if (req.photo) r.photo = { parts: [], note: 'Photo attached. Reading parts from a photo needs the live model.' };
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
