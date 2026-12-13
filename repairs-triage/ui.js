// Small UI helpers shared by the demo, Client admin and Super admin.
var UI = (function () {
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var ICONS = {
    wrench: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>',
    bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
    roof: '<path d="M3 11 12 4l9 7M5 10v10h14V10"/>',
    flame: '<path d="M12 3c3 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-5 3-7 1 2 2 3 3 3 0-3-1-5 0-7z"/>',
    drop: '<path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z"/>',
    team: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3 3-5 6-5s6 2 6 5M16 5a3 3 0 0 1 0 6M18 15c2 .5 3 2.5 3 5"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
    loop: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
    check: '<path d="M5 12l5 5L20 7"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
    play: '<path d="M7 4l13 8-13 8z"/>', pause: '<path d="M7 4h3v16H7zM14 4h3v16h-3z"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17.5v.5"/>',
    home: '<path d="M4 11 12 4l8 7"/><path d="M6 10v10h12V10"/>',
    phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    send: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/>'
  };
  function icon(name, cls) { return '<svg class="' + (cls || 'ic') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || '') + '</svg>'; }
  function trade(client, name) {
    var t = client.trades[name] || { icon: 'team', color: '#475569' };
    return '<span class="trade" style="--c:' + t.color + '"><i>' + icon(t.icon, 'ti').replace('class="ti"', '') + '</i>' + esc(name) + '</span>';
  }
  function pill(p) { return p ? '<span class="pill ' + esc(p) + '">' + esc(p) + '</span>' : '<span class="pill">No job</span>'; }
  var HOT = { 'Hazard': 1, 'Gas safety': 1, "Awaab's Law": 1 };
  function flag(f) { return '<span class="flag' + (HOT[f] ? ' hot' : f === 'Vulnerable resident' ? ' info' : '') + '">' + esc(f) + '</span>'; }
  function pct(x) { return Math.round(x * 100) + '%'; }
  // The one header for every view: Smart Triage on the left, the role switcher on the right. Only the active role differs.
  // The logo goes back to the start: the resident view, with any demo stopped.
  var ROLES = [['resident', 'Resident', 'index.html'], ['agent', 'Call-centre agent', 'index.html?view=agent'], ['admin', 'Client admin', 'admin.html'], ['super', 'Super admin', 'superadmin.html']];
  function header(active) {
    return '<div class="appbar-in"><a class="appbrand" href="index.html" title="Back to the start"><img src="assets/logo.png" alt=""><b>Smart Triage</b></a>' +
      '<nav class="roles" aria-label="Switch role">' + ROLES.map(function (r) {
        return '<a href="' + r[2] + '" data-role="' + r[0] + '"' + (r[0] === active ? ' class="on" aria-current="page"' : '') + '>' + r[1] + '</a>'; }).join('') + '</nav></div>';
  }
  function setRole(active) {
    var el = document.getElementById('appbar'); if (!el) return;
    if (!el.firstChild) el.innerHTML = header(active);
    el.querySelectorAll('.roles a').forEach(function (a) { var on = a.dataset.role === active; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  }
  return { esc: esc, icon: icon, trade: trade, pill: pill, flag: flag, pct: pct, header: header, setRole: setRole };
})();
