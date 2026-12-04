// Token Launch Radar — the page. No network: every row comes from
// ../data.js, written by main.ts from the sealed snapshot beside it.
// A row click opens the detail view; the address hash carries the state,
// so #detail/<slug> opens one protocol and #status=watchlist filters.
(function () {
  'use strict';
  var D = window.__RADAR__;
  var rows = D.rows;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(n) {
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(0) + 'K';
    return '$' + Math.round(n);
  }
  function pct(v) {
    if (v === null || v === undefined) return '—';
    var s = (v > 0 ? '+' : '') + v.toFixed(1) + '%';
    return '<span class="' + (v > 0 ? 'pos' : v < 0 ? 'neg' : '') + '">' + s + '</span>';
  }
  function $(id) { return document.getElementById(id); }

  // ---- header -------------------------------------------------------------
  $('asOf').textContent = D.asOf;
  $('footCount').textContent = D.rows.length + ' pre-token protocols out of ' + D.totalSize + ' in the snapshot';
  $('stats').innerHTML =
    '<div class="stat"><b>' + rows.length + '</b><span>pre-token protocols ranked</span></div>' +
    '<div class="stat"><b>' + D.watchlistSize + '</b><span>on the watchlist</span></div>' +
    '<div class="stat"><b>' + money(rows[0].implied) + '</b><span>top implied value</span></div>' +
    '<div class="stat"><b>' + money(rows.reduce(function (a, r) { return a + r.implied; }, 0)) + '</b><span>combined implied value</span></div>';
  $('method').innerHTML =
    '<b>How the value is computed.</b> Implied value = TVL &times; category multiple &times; growth &times; maturity &times; launch likelihood. ' +
    'The multiple is the <b>median FDV/TVL of the tokenized protocols in the same category</b> in this snapshot' +
    ' (global median ' + D.globalMultiple.toFixed(3) + ' where a category has too few comparables). ' +
    'Growth is the 7-day TVL change at 40% weight, maturity is up to +16% for four years tracked with no token, ' +
    'and likelihood is 1.0 on the watchlist, 0.6 for other pre-token names, 0.01 for exchanges and wrapped or bridged products. ' +
    'Click any row to see its arithmetic.';

  // ---- controls ------------------------------------------------------------
  var cats = [];
  rows.forEach(function (r) { if (r.category && cats.indexOf(r.category) === -1) cats.push(r.category); });
  cats.sort();
  cats.forEach(function (c) {
    var o = document.createElement('option');
    o.value = c; o.textContent = c;
    $('cat').appendChild(o);
  });

  function readHash() {
    var h = location.hash.replace(/^#/, '');
    var out = {};
    h.split('&').forEach(function (part) {
      var kv = part.split('=');
      if (kv[0]) out[decodeURIComponent(kv[0])] = decodeURIComponent(kv[1] || '');
    });
    return out;
  }
  function writeHash(patch) {
    var h = readHash();
    Object.keys(patch).forEach(function (k) {
      if (patch[k]) h[k] = patch[k]; else delete h[k];
    });
    var s = Object.keys(h).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(h[k]); }).join('&');
    history.replaceState(null, '', s ? '#' + s : location.pathname + location.search);
  }

  var state = { q: '', cat: '', status: '', sort: 'implied', detail: null };
  var hash = readHash();
  if (hash.detail) state.detail = hash.detail;
  if (hash.status) { state.status = hash.status; $('status').value = hash.status; }
  if (hash.cat) { state.cat = hash.cat; $('cat').value = hash.cat; }
  if (hash.q) { state.q = hash.q; $('q').value = hash.q; }

  function filtered() {
    var q = state.q.trim().toLowerCase();
    var list = rows.filter(function (r) {
      if (state.status && r.status !== state.status) return false;
      if (state.cat && r.category !== state.cat) return false;
      if (q && (r.name.toLowerCase().indexOf(q) === -1 && r.slug.toLowerCase().indexOf(q) === -1)) return false;
      return true;
    });
    if (state.sort === 'tvl') list.sort(function (a, b) { return b.tvl - a.tvl; });
    else if (state.sort === 'change') list.sort(function (a, b) { return (b.change7d || 0) - (a.change7d || 0); });
    else if (state.sort === 'rank') list.sort(function (a, b) { return a.rank - b.rank; });
    else list.sort(function (a, b) { return b.implied - a.implied; });
    return list;
  }

  function statusBadge(r) {
    if (r.status === 'watchlist') return '<span class="badge watch">WATCHLIST</span>';
    if (r.status === 'pre-token') return '<span class="badge pre">PRE-TOKEN</span>';
    return '<span class="badge unlikely">UNLIKELY TO LAUNCH</span>';
  }

  function render() {
    var list = filtered();
    $('count').textContent = list.length + ' of ' + rows.length + ' protocols';
    $('empty').hidden = list.length > 0;
    var html = '';
    list.forEach(function (r) {
      var oddsPct = Math.round(r.likelihood * 100);
      html += '<tr data-slug="' + esc(r.slug) + '"' + (state.detail === r.slug ? ' class="sel"' : '') + '>' +
        '<td class="num">' + r.rank + '</td>' +
        '<td class="name"><b>' + esc(r.name) + '</b><span>' + esc(r.slug) + '</span></td>' +
        '<td>' + esc(r.category || '—') + '</td>' +
        '<td>' + esc(r.chains.slice(0, 3).join(', ')) + (r.chains.length > 3 ? ' +' + (r.chains.length - 3) : '') + '</td>' +
        '<td class="num">' + money(r.tvl) + '</td>' +
        '<td class="num">' + pct(r.change7d) + '</td>' +
        '<td class="num"><b>' + money(r.implied) + '</b></td>' +
        '<td class="num"><span class="odds"><i style="width:' + oddsPct + '%"></i></span>' + oddsPct + '%</td>' +
        '</tr>';
    });
    $('rows').innerHTML = html;
    renderDetail();
  }

  function renderDetail() {
    var box = $('detail');
    var r = null;
    if (state.detail) {
      for (var i = 0; i < rows.length; i++) if (rows[i].slug === state.detail) { r = rows[i]; break; }
    }
    if (!r) { box.hidden = true; box.innerHTML = ''; return; }
    var base = r.tvl * r.multiple;
    var steps = r.steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('');
    box.hidden = false;
    box.innerHTML =
      '<button class="close" id="closeDetail">Close &times;</button>' +
      '<h2>' + esc(r.name) + ' <span class="slug">' + esc(r.slug) + ' &middot; rank #' + r.rank + '</span></h2>' +
      '<div class="badges">' + statusBadge(r) + '<span class="badge">' + esc(r.category || 'No category') + '</span>' +
      '<span class="badge">' + esc(r.chains.join(', ')) + '</span></div>' +
      '<p>' + esc(r.statusReason) + '</p>' +
      '<div class="grid">' +
      '<div class="cell"><span>Implied value</span><b>' + money(r.implied) + '</b></div>' +
      '<div class="cell"><span>TVL</span><b>' + money(r.tvl) + '</b></div>' +
      '<div class="cell"><span>7-day change</span><b>' + (r.change7d === null ? 'not reported' : (r.change7d > 0 ? '+' : '') + r.change7d.toFixed(2) + '%') + '</b></div>' +
      '<div class="cell"><span>Tracked since</span><b>' + esc(r.listedAt || 'not reported') + '</b></div>' +
      '<div class="cell"><span>Category multiple</span><b>' + r.multiple.toFixed(3) + '&times;</b></div>' +
      '<div class="cell"><span>Launch likelihood</span><b>' + Math.round(r.likelihood * 100) + '%</b></div>' +
      '</div>' +
      '<p class="math"><b>Arithmetic:</b> ' + money(r.tvl) + ' TVL &times; ' + r.multiple.toFixed(3) + ' multiple = ' + money(base) +
      ' &times; ' + r.growth.toFixed(3) + ' growth &times; ' + r.maturity.toFixed(3) + ' maturity &times; ' + r.likelihood +
      ' likelihood = <b>' + money(r.implied) + '</b>. ' + esc(r.multipleSource) + '.</p>' +
      '<h3>Farm plan — what to do about ' + esc(r.name) + '</h3><ol>' + steps + '</ol>';
    $('closeDetail').addEventListener('click', function () {
      state.detail = null;
      writeHash({ detail: '' });
      render();
    });
  }

  $('rows').addEventListener('click', function (ev) {
    var tr = ev.target.closest('tr[data-slug]');
    if (!tr) return;
    state.detail = tr.getAttribute('data-slug');
    writeHash({ detail: state.detail });
    render();
    $('detail').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
  $('q').addEventListener('input', function (ev) { state.q = ev.target.value; writeHash({ q: state.q }); render(); });
  $('cat').addEventListener('change', function (ev) { state.cat = ev.target.value; writeHash({ cat: state.cat }); render(); });
  $('status').addEventListener('change', function (ev) { state.status = ev.target.value; writeHash({ status: state.status }); render(); });
  $('sort').addEventListener('change', function (ev) { state.sort = ev.target.value; render(); });
  window.addEventListener('hashchange', function () {
    var h = readHash();
    state.detail = h.detail || null;
    state.status = h.status || '';
    state.cat = h.cat || '';
    state.q = h.q || '';
    $('status').value = state.status;
    $('cat').value = state.cat;
    $('q').value = state.q;
    render();
  });

  render();
})();
