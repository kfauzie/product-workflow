// Shared by both prototypes: labels, highlighting, the test bench and the admin view.
function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function trade(name) { var t = R.TRADES[name] || { icon: '', color: '#5B6578' }; return '<span class="trade" style="--c:' + t.color + '"><span aria-hidden="true">' + t.icon + '</span>' + esc(name) + '</span>'; }
function prio(p) { return '<span class="prio ' + p + '">' + p + '</span>'; }
function highlight(text, words) {
  var out = esc(text);
  words.slice().sort(function (a, b) { return b.length - a.length; }).forEach(function (w) {
    out = out.replace(new RegExp('(^|[^\\w>])(' + esc(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')(?![^<]*<\/mark>)', 'i'), '$1<mark>$2</mark>'); });
  return out;
}
function hitsOf(list) { var h = []; list.forEach(function (r) { r.hits.forEach(function (w) { if (h.indexOf(w) < 0) h.push(w); }); }); return h; }
function step(n, who, body, cls, label) {
  return '<div class="fstep ' + (cls || '') + '"><span class="n">' + n + '</span><span class="who">' + who + '</span><div class="what">' + (label ? '<span class="decides-label">' + label + '</span>' : '') + body + '</div></div>';
}
function typesHtml() {
  return '<div class="tablewrap"><table class="types" id="types"><thead><tr><th>Repair type</th><th>Path in the tree</th><th>Who comes</th><th>Usually</th><th>What raises the priority</th><th>Adds a trade when</th></tr></thead><tbody>' +
    R.PROBLEMS.map(function (p) {
      var floors = p.questions.filter(function (q) { return q.floor; }).map(function (q) { return esc(q.floor.reason) + ' &rarr; ' + prio(q.floor.priority); });
      if (R.VULNERABILITY.rule.problems.indexOf(p.id) > -1) floors.push('Resident is vulnerable (agent asks) &rarr; ' + prio(R.VULNERABILITY.rule.priority));
      var raisesUrgent = [];
      var adds = p.questions.filter(function (q) { return q.adds; }).map(function (q) { return esc(q.text.replace(/\?$/, '')) + ': ' + trade(q.adds.trade); });
      return '<tr><td><b>' + p.name + '</b>' + (p.compliance ? ' <span class="compliance">' + esc(p.compliance) + '</span>' : '') + '</td><td>' + p.path.join(' &rsaquo; ') + '</td><td>' + trade(p.trade) + '</td><td>' + prio(p.priority) + '</td><td>' +
        (p.priority === 'Emergency' ? 'Always an emergency' : floors.concat(raisesUrgent).join('<br>') || '<span class="muted">Never</span>') + '</td><td>' + (adds.join('<br>') || '<span class="muted">No</span>') + '</td></tr>'; }).join('') +
    '</tbody></table></div>';
}

function outcomeHtml(o) {
  if (o === 'person') return 'Sent to a repairs advisor (no repair type matched)';
  if (o === 'fixed') return 'No job: fixed with the DIY step';
  return o.map(function (j) { return j.trades.map(trade).join(' then ') + ' ' + prio(j.priority); }).join('<span class="muted"> &middot; and &middot; </span>');
}

// Expected against actual, for the test bench. who: "tenant" or "agent".
function resultHtml(exp, act, who) {
  var same = exp !== null && JSON.stringify(exp) === JSON.stringify(act);
  return '<div class="result ' + (exp === null ? 'none' : same ? 'pass' : 'diff') + '" id="result">' +
    (exp === null ? '<div class="line"><b>Result</b>' + outcomeHtml(act) + '</div><span class="note">Your own case has no expected answer to check against.</span>'
      : '<div class="line"><b>Expected</b>' + outcomeHtml(exp) + '</div><div class="line"><b>Actual</b>' + outcomeHtml(act) + '</div><div class="line"><b>' + (same ? '&#10003; Matches' : 'Differs') + '</b>' +
        (same ? '' : '<span class="note">The ' + who + '\'s answers led somewhere else. The flow below shows where.</span>') + '</div>') + '</div>';
}
function outcomeOf(results) { return results.map(function (t) { return { trades: t.visits.map(function (v) { return v.trade; }), priority: t.priority }; }); }
// Job cards, high risk first. extra(t) returns more facts rows for a job.
function jobsHtml(results, extra) {
  return '<div class="jobs">' + results.slice().sort(function (a, b) { return b.highRisk - a.highRisk; }).map(function (t) {
    var p = t.problem;
    return '<div class="job' + (t.highRisk ? ' high' : '') + '"><div class="top">' + (t.highRisk ? '<span class="risk-badge">HIGH RISK</span>' : '') +
      '<span class="name">' + p.name + '</span>' + prio(t.priority) + (t.compliance ? '<span class="compliance">' + esc(t.compliance) + '</span>' : '') + '</div>' +
      (t.highRisk ? '<p class="flag">' + esc(t.reasons.length ? t.reasons.join('; ') : 'Emergency by default for this repair type') + '</p>' : '') +
      '<div class="visits">' + t.visits.map(function (v, i) { return '<div class="visit"><b>Visit ' + (i + 1) + '</b>' + trade(v.trade) + prio(v.priority) +
        '<span class="muted">' + (v.due ? 'by ' + R.fmtDate(v.due, t.highRisk) : esc(v.note)) + '</span></div>'; }).join('') + '</div>' +
      '<dl class="facts"><dt>Path</dt><dd>' + p.path.join(' &rsaquo; ') + '</dd><dt>SOR</dt><dd>' + t.visits.map(function (v) { return v.sor.code + ': ' + esc(v.sor.text); }).join('<br>') + '</dd>' +
      '<dt>Contact</dt><dd>' + (t.toPerson ? 'A person calls the tenant by ' + R.fmtDate(t.contactBy, true) : 'Booked by text, no call needed') + '</dd>' +
      (extra ? extra(t) : '') + '</dl></div>';
  }).join('') + '</div>';
}
function personJobHtml(text, by) {
  return '<div class="jobs"><div class="job"><div class="top"><span class="name">Needs a person</span></div><p>No repair type matched. A repairs advisor contacts the tenant by <b>' + R.fmtDate(by) + '</b>.</p><div class="said">' + esc(text) + '</div></div></div>';
}
// Test bench cards and the trades key.
function benchHtml(cases) {
  return cases.map(function (c) {
    var risk = c.expected && c.expected !== 'person' && c.expected.some(function (j) { return j.priority === 'Emergency'; });
    var exp = c.expected === null ? 'You decide' : c.expected === 'person' ? 'Expected: a person reads it' :
      'Expected: ' + c.expected.map(function (j) { return j.trades.map(trade).join(' + ') + ' ' + prio(j.priority); }).join(' and ');
    return '<button class="case' + (risk ? ' risk' : '') + '" data-id="' + c.id + '"><span class="type">' + (risk ? '<span class="risk-badge">HIGH RISK</span>' : esc(c.type)) + '</span><span class="title">' + c.title + '</span><span class="exp">' + exp + '</span></button>';
  }).join('');
}
function legendHtml() { return Object.keys(R.TRADES).map(trade).join(''); }

// ---------- Automated test bench ----------
// Every case with an expected result runs through the real screens with its sample answers, one after another,
// and the result is checked against the expected one. runOne(id) drives one case and returns its outcome, or 'stuck'.
var BENCH = { run: 0, busy: false };
function benchRowsHtml(cases, inputOf) {
  return cases.filter(function (c) { return c.expected !== null; }).map(function (c) {
    var risk = c.expected !== 'person' && c.expected.some(function (j) { return j.priority === 'Emergency'; });
    return '<tr data-row="' + c.id + '"><td data-l="Case"><div class="cname"><span class="ctype">' + (risk ? '<span class="risk-badge">HIGH RISK</span>' : esc(c.type)) + '</span><b>' + c.title + '</b></div></td>' +
      '<td data-l="Input" class="input">' + inputOf(c) + '</td><td data-l="Expected"><div class="out">' + outcomeHtml(c.expected) + '</div></td>' +
      '<td data-l="Actual" class="act"><span class="muted">Not run yet</span></td><td data-l="Result" class="res"><span class="verdict wait">Waiting</span></td></tr>';
  }).join('');
}
function runBench(cases, runOne, done) {
  var token = ++BENCH.run, list = cases.filter(function (c) { return c.expected !== null; }), i = 0, pass = 0;
  var sum = document.getElementById('benchSummary'), btn = document.getElementById('runAll');
  document.querySelectorAll('#autorows tr').forEach(function (r) { r.querySelector('.act').innerHTML = '<span class="muted">Not run yet</span>'; r.querySelector('.res').innerHTML = '<span class="verdict wait">Waiting</span>'; });
  BENCH.busy = true; btn.disabled = true; sum.className = 'bsum'; delete sum.dataset.done;
  sum.textContent = 'Running test 1 of ' + list.length;
  function next() {
    if (token !== BENCH.run) return;
    if (i === list.length) {
      BENCH.busy = false; btn.disabled = false; done();
      sum.className = 'bsum ' + (pass === list.length ? 'pass' : 'diff'); sum.dataset.done = '1';
      sum.innerHTML = (pass === list.length ? '&#10003; All ' + list.length + ' tests pass' : pass + ' of ' + list.length + ' tests pass. ' + (list.length - pass) + ' differ from the expected result.');
      return;
    }
    var c = list[i++], row = document.querySelector('#autorows tr[data-row="' + c.id + '"]');
    row.querySelector('.res').innerHTML = '<span class="verdict wait">Running</span>';
    // runOne may return the outcome, or a promise of it when it waits for the AI.
    Promise.resolve(runOne(c.id)).then(function (act) {
      if (token !== BENCH.run) return;
      var same = JSON.stringify(c.expected) === JSON.stringify(act);
      if (same) pass++;
      row.querySelector('.act').innerHTML = act === 'stuck' ? '<span class="flag">Stopped before the end</span>' : '<div class="out">' + outcomeHtml(act) + '</div>';
      row.querySelector('.res').innerHTML = same ? '<span class="verdict pass">&#10003; Pass</span>' : '<span class="verdict diff">Differs</span>';
      if (i < list.length) sum.textContent = 'Running test ' + (i + 1) + ' of ' + list.length;
      setTimeout(next, 120);
    });
  }
  setTimeout(next, 120);
}
// Stops a run part way. Returns true if one was running.
function stopBench() { BENCH.run++; var was = BENCH.busy; BENCH.busy = false; var b = document.getElementById('runAll'); if (b) b.disabled = false; return was; }
function clickEl(sel) { var e = document.querySelector(sel); if (e) e.click(); return !!e; }
