// Shared by Client admin and Super admin: edit a draft in place, with a save bar that shows unsaved changes.
// Inputs carry data-path (for example "categories.2.sor.code") and optional data-type: number, pct, bool, lines, list, scope, scopes.
var ADMIN = (function () {
  function get(o, path) { return path.split('.').reduce(function (a, k) { return a == null ? a : a[k]; }, o); }
  function set(o, path, v) { var ks = path.split('.'), last = ks.pop(), t = ks.reduce(function (a, k) { return a[k]; }, o); t[last] = v; }
  function read(el) {
    var t = el.dataset.type;
    if (t === 'bool') return el.checked;
    if (t === 'number') return el.value === '' ? 0 : +el.value;
    if (t === 'pct') return Math.max(0, Math.min(100, +el.value || 0)) / 100;
    if (t === 'lines') return el.value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
    if (t === 'list') return el.value.split(',').map(function (s) { return s.trim(); }).filter(Boolean);
    if (t === 'scope') return el.value === 'general' ? 'general' : [el.value];
    if (t === 'scopes') { var v = [].slice.call(el.selectedOptions).map(function (o) { return o.value; }); return !v.length || v.indexOf('general') > -1 ? 'general' : v; }
    return el.value;
  }
  function show(el, v) {
    var t = el.dataset.type;
    if (t === 'bool') el.checked = !!v;
    else if (t === 'pct') el.value = Math.round(v * 100);
    else if (t === 'lines') el.value = (v || []).join('\n');
    else if (t === 'list') el.value = (v || []).join(', ');
    else if (t === 'scope') el.value = v === 'general' ? 'general' : (v || [])[0];
    else if (t === 'scopes') [].forEach.call(el.options, function (o) { o.selected = v === 'general' ? o.value === 'general' : (v || []).indexOf(o.value) > -1; });
    else el.value = v == null ? '' : v;
  }
  // Wires a page: render() draws from the draft; inputs write back; the save bar tracks changes against what is stored.
  function page(opts) {
    var stored = opts.load(), draft = clone(stored), root = document.getElementById(opts.root);
    var bar = document.getElementById('savebar'), state = document.getElementById('saveState');
    function dirty() { return JSON.stringify(draft) !== JSON.stringify(stored); }
    function status(msg) {
      var d = dirty(); bar.classList.toggle('dirty', d);
      state.textContent = msg || (d ? 'Unsaved changes' : (opts.isEdited() ? 'Saved' : 'No unsaved changes'));
      document.getElementById('save').disabled = !d; document.getElementById('discard').disabled = !d;
      document.getElementById('reset').disabled = !opts.isEdited() && !d;
    }
    function draw() { root.innerHTML = opts.render(draft); root.querySelectorAll('[data-path]').forEach(function (el) { show(el, get(draft, el.dataset.path)); }); status(); if (opts.after) opts.after(draft); }
    root.addEventListener('input', function (e) { var el = e.target; if (!el.dataset.path) return; set(draft, el.dataset.path, read(el)); status(); if (opts.onInput) opts.onInput(draft, el, 'input'); });
    root.addEventListener('change', function (e) { var el = e.target; if (!el.dataset.path) return; set(draft, el.dataset.path, read(el)); status(); if (opts.onInput) opts.onInput(draft, el, 'change'); if (el.dataset.redraw) draw(); });
    root.addEventListener('click', function (e) { var b = e.target.closest('[data-act]'); if (b && opts.actions[b.dataset.act]) { opts.actions[b.dataset.act](draft, b); draw(); } });
    document.getElementById('save').onclick = function () { opts.save(draft); stored = clone(draft); status('Saved. Applies to new reports.'); };
    document.getElementById('discard').onclick = function () { draft = clone(stored); draw(); };
    document.getElementById('reset').onclick = function () { opts.reset(); stored = opts.load(); draft = clone(stored); draw(); status('Restored the original setup'); };
    window.addEventListener('beforeunload', function (e) { if (dirty()) { e.preventDefault(); e.returnValue = ''; } });
    draw(); document.body.dataset.ready = '1';
    return { draft: function () { return draft; }, draw: draw };
  }
  // Tabs along the top of the content: one settings section at a time, the first open by default.
  function tabs() {
    var nav = document.querySelector('.ctabs'), form = document.getElementById('form');
    nav.addEventListener('click', function (e) { var b = e.target.closest('[data-tab]'); if (!b) return;
      form.dataset.tab = b.dataset.tab;
      nav.querySelectorAll('[data-tab]').forEach(function (x) { x.setAttribute('aria-selected', x === b ? 'true' : 'false'); }); });
  }
  return { page: page, get: get, set: set, tabs: tabs };
})();
