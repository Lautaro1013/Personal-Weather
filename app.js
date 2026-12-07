/* Meteo Marche - interfaccia.
 * Scarica i dati da Open-Meteo (5 modelli), li combina con meteo-core.js e disegna le schermate. */
(function () {
  'use strict';

  var C = window.MeteoCore, P = window.PLACES;
  var view = document.getElementById('view');
  var updatedEl = document.getElementById('updated');
  var refreshBtn = document.getElementById('refresh');
  var TTL = 20 * 60 * 1000;
  var mem = {}, seaMem = {};
  var token = 0;
  var lastRender = Date.now();
  var MESI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];

  /* ---------- utilita ---------- */
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function nul(x) { return x === null || x === undefined || isNaN(x); }
  function r(x) { return nul(x) ? '–' : String(Math.round(x)).replace('-', '−'); }
  function deg(x) { return nul(x) ? '–' : String(Math.round(x)).replace('-', '−') + '°'; }
  function pct(x) { return nul(x) ? '–' : Math.round(x * 100) + '%'; }
  function mm(x) { if (nul(x)) return '–'; return x < 10 ? x.toFixed(1).replace('.', ',') : String(Math.round(x)); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function timeStr(ts) {
    return new Date(ts).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Rome' });
  }
  function lsGet(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }

  /* ---------- icone ---------- */
  function svg(inner, size, cls) {
    return '<svg class="ic ' + (cls || '') + '" viewBox="0 0 24 24" width="' + size + '" height="' + size +
      '" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + '</svg>';
  }
  var CLOUD = '<path d="M7 19a4.5 4.5 0 0 1-.4-8.98A6 6 0 0 1 18 9.6 4.7 4.7 0 0 1 17.5 19H7z"/>';
  var CLOUD_UP = '<g transform="translate(0 -3)">' + CLOUD + '</g>';
  var SUN = '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6"/>';
  var MOON = '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>';
  var WX = {
    'clear': { p: SUN, c: '#E0A21B' },
    'clear-night': { p: MOON, c: '#7C8FB8' },
    'partly': { p: '<circle cx="8" cy="8" r="3"/><path d="M8 2.2v1.2M2.2 8h1.2M3.9 3.9l.9.9M12.1 3.9l-.9.9"/><g transform="translate(4 4) scale(.8)">' + CLOUD + '</g>', c: '#E0A21B' },
    'partly-night': { p: '<path d="M10.5 3.5A4.2 4.2 0 1 0 14 9.2 4.2 4.2 0 0 1 10.5 3.5z"/><g transform="translate(4 4) scale(.8)">' + CLOUD + '</g>', c: '#7C8FB8' },
    'mostly': { p: CLOUD, c: '#7F94A3' },
    'overcast': { p: '<path opacity=".5" d="M7 19a4.5 4.5 0 0 1-.4-8.98A6 6 0 0 1 18 9.6 4.7 4.7 0 0 1 17.5 19H7z" transform="translate(-2.5 -3.5) scale(.75)"/>' + CLOUD, c: '#6F8494' },
    'rain': { p: CLOUD_UP + '<path d="M8 18.5l-1 2.5M12 18.5l-1 2.5M16 18.5l-1 2.5"/>', c: '#2D6CB5' },
    'snow': { p: CLOUD_UP + '<path d="M8 19h.01M12 20.5h.01M16 19h.01M10 21.5h.01M14 21.5h.01" stroke-width="2.6"/>', c: '#5C8DB0' },
    'storm': { p: CLOUD_UP + '<path d="M12.8 15.5l-2.6 3.6h3.2l-1.6 3"/>', c: '#B5481C' }
  };
  function icon(key, size) {
    var w = WX[key] || WX.mostly;
    return '<span style="color:' + w.c + ';display:inline-flex">' + svg(w.p, size) + '</span>';
  }
  var UI = {
    back: '<path d="M15 5l-7 7 7 7"/>',
    mountain: '<path d="M3 19l6-10 3.5 5.5L15 11l6 8H3z"/>',
    pin: '<path d="M12 21s6-5.6 6-10a6 6 0 0 0-12 0c0 4.4 6 10 6 10z"/><circle cx="12" cy="11" r="2.2"/>',
    grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
    wave: '<path d="M2.5 9c2.2 0 2.2-2 4.5-2s2.3 2 4.5 2 2.2-2 4.5-2 2.3 2 4.5 2"/><path d="M2.5 14c2.2 0 2.2-2 4.5-2s2.3 2 4.5 2 2.2-2 4.5-2 2.3 2 4.5 2"/><path d="M2.5 19c2.2 0 2.2-2 4.5-2s2.3 2 4.5 2 2.2-2 4.5-2 2.3 2 4.5 2"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
    radar: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><path d="M12 12l5-5"/>'
  };
  function uiIcon(n) { return svg(UI[n], 24); }

  /* ---------- localita ---------- */
  var custom = lsGet('meteo.custom') || [];
  custom.forEach(function (p) { p.custom = true; p.snow = true; });
  // Localita predefinite che l'utente ha tolto dall'elenco (si possono ripristinare).
  var hidden = lsGet('meteo.hidden');
  if (!Array.isArray(hidden)) hidden = [];
  function isHidden(id) { return hidden.indexOf(id) !== -1; }
  function allList(g) {
    return (P[g] || []).concat(custom.filter(function (c) { return (c.g || 'poi') === g; }));
  }
  var BACK = { poi: '#poi', mare: '#mare', mondo: '#mondo', marche: '#mondo', italia: '#mondo' };
  var TABOF = { poi: 'poi', mare: 'mare', mondo: 'mondo', marche: 'mondo', italia: 'mondo' };
  function groupList(g) { return allList(g).filter(function (p) { return !isHidden(p.id); }); }
  // Toglie una localita: quelle aggiunte dall'utente vengono cancellate, quelle predefinite nascoste.
  function removePlace(p) {
    if (p.custom) {
      custom = custom.filter(function (x) { return x.id !== p.id; });
      lsSet('meteo.custom', custom);
      try { localStorage.removeItem('meteo.c.' + p.id); } catch (e) { /* ignora */ }
      delete mem[p.id];
    } else if (!isHidden(p.id)) {
      hidden.push(p.id);
      lsSet('meteo.hidden', hidden);
    }
  }
  function restorePlace(id) {
    hidden = hidden.filter(function (x) { return x !== id; });
    lsSet('meteo.hidden', hidden);
  }
  function findPlace(id) {
    var gs = ['poi', 'mare', 'mondo', 'marche', 'italia'];
    for (var a = 0; a < gs.length; a++) {
      var list = allList(gs[a]);
      for (var b = 0; b < list.length; b++) {
        if (list[b].id === id) { list[b].group = gs[a]; return list[b]; }
      }
    }
    return null;
  }

  /* ---------- dati ---------- */
  function processData(json, ts, stale) {
    var parsed = C.parse(json);
    var hourly = C.combine(parsed);
    return { parsed: parsed, hourly: hourly, days: C.daily(parsed, hourly), fetchedAt: ts, stale: stale };
  }

  function loadPlace(p, force) {
    var m = mem[p.id];
    if (!force && m && !m.stale && Date.now() - m.fetchedAt < TTL) return Promise.resolve(m);
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, 15000);
    return fetch(C.buildUrl(p), ctl ? { signal: ctl.signal } : undefined)
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (json) {
        clearTimeout(timer);
        var ts = Date.now();
        var d = processData(json, ts, false);
        lsSet('meteo.c.' + p.id, { ts: ts, json: json });
        mem[p.id] = d;
        return d;
      })
      .catch(function (err) {
        clearTimeout(timer);
        var c = lsGet('meteo.c.' + p.id);
        if (c && c.json) {
          try {
            var d = processData(c.json, c.ts, true);
            mem[p.id] = d;
            return d;
          } catch (e) { /* copia salvata non utilizzabile */ }
        }
        throw err;
      });
  }

  function setUpdated(ds) {
    if (!ds.length) { updatedEl.textContent = 'Dati non disponibili'; return; }
    var oldest = Math.min.apply(null, ds.map(function (d) { return d.fetchedAt; }));
    var stale = ds.some(function (d) { return d.stale; });
    updatedEl.textContent = stale
      ? 'Dati salvati alle ' + timeStr(oldest) + ' (senza connessione)'
      : 'Aggiornato alle ' + timeStr(oldest);
  }

  /* ---------- pezzi comuni ---------- */
  function footHtml() {
    return '<footer class="foot">Dati: <a href="https://open-meteo.com/" rel="noopener">Open-Meteo.com</a> (licenza CC BY 4.0) con i modelli ' +
      'ICON-2I (ItaliaMeteo-ARPAE), ECMWF, DWD ICON, Météo-France e NOAA GFS. La previsione combinata è calcolata da questo sito. ' +
      'Ricerca luoghi: © <a href="https://www.openstreetmap.org/copyright" rel="noopener">contributori di OpenStreetMap</a>. ' +
      'Strumento informativo: in montagna consulta sempre i bollettini ufficiali.</footer>';
  }
  function chipsHtml(list) {
    return list.map(function (a) { return '<span class="chip ' + a.level + '">' + esc(a.text) + '</span>'; }).join('');
  }
  function showError(msg) {
    view.innerHTML = '<div class="error">' + esc(msg) + '</div><button class="btn primary" id="retry" type="button">Riprova</button>';
    var b = document.getElementById('retry');
    if (b) b.addEventListener('click', function () { mem = {}; seaMem = {}; route(true); });
    updatedEl.textContent = 'Dati non disponibili';
  }
  var ERR_NET = 'Non riesco a scaricare i dati meteo. Controlla la connessione e riprova.';

  /* ---------- elenchi (Montagna, Marche, Italia) ---------- */
  var TITLES = {
    poi: 'Montagna e luoghi preferiti',
    mare: 'Mare',
    mondo: 'Mondo',
    marche: 'Marche',
    italia: 'Italia'
  };

  function cardHtml(p) {
    var meta = [];
    if (typeof p.ele === 'number') meta.push(p.ele + ' m');
    if (p.note) meta.push(esc(p.note));
    return '<a class="card place" href="#p-' + p.id + '" data-id="' + p.id + '">' +
      '<div class="place-head"><div><h3>' + esc(p.name) + '</h3><p class="meta">' + meta.join(' · ') + '</p></div>' +
      '<div class="now" data-slot="now"><div class="skel" style="width:76px;height:32px"></div></div></div>' +
      '<div class="stats" data-slot="stats"><div class="skel w60"></div><div class="skel w40"></div></div>' +
      '<div class="chips" data-slot="alerts"></div></a>';
  }

  function stat(label, value) {
    return '<div><span class="lab">' + label + '</span>' + value + '</div>';
  }

  var VSYM = { green: '\u2713', yellow: '!', red: '\u2715', grey: '\u2013' };
  var VSHORT = { green: 'Escursione: condizioni favorevoli', yellow: 'Escursione: con cautela', red: 'Escursione: sconsigliata', grey: 'Escursione: poche ore di luce' };
  function safeAssess(d, p, dayIdx, nowI) {
    try { return window.Hike ? window.Hike.assess(d, p, dayIdx, nowI) : null; } catch (e) { return null; }
  }
  function verdictChip(a) {
    if (!a) return '';
    return '<span class="chip v-' + a.level + '">' + VSYM[a.level] + ' ' + VSHORT[a.level] + '</span>';
  }

  function fillCard(p, d, group) {
    var el = view.querySelector('.place[data-id="' + p.id + '"]');
    if (!el) return;
    var i = C.nowIndex(d.parsed.times, C.nowKey());
    var h = d.hourly[i], s = C.summaryNext(d.hourly, i, 24), cond = C.condition(h);
    el.setAttribute('data-cond', cond.key);
    el.querySelector('[data-slot="now"]').innerHTML = icon(cond.key, 34) + '<span class="t">' + deg(h.temp) + '</span>';
    el.querySelector('[data-slot="stats"]').innerHTML =
      stat('Vento ora', '<b>' + r(h.wind) + '</b> km/h') +
      stat('Raffiche max 24 h', '<b>' + r(s.gust) + '</b> km/h') +
      stat('Pioggia 24 h', '<b>' + pct(s.pMax) + '</b> · ' + mm(s.precip) + ' mm') +
      stat('Temp. 24 h', '<b>' + deg(s.tMin) + '</b> / <b>' + deg(s.tMax) + '</b>');
    el.querySelector('[data-slot="alerts"]').innerHTML =
      (group === 'poi' ? verdictChip(safeAssess(d, p, 0, i)) : '') + chipsHtml(C.alerts(s));
  }

  function failCard(p) {
    var el = view.querySelector('.place[data-id="' + p.id + '"]');
    if (!el) return;
    el.querySelector('[data-slot="now"]').innerHTML = '';
    el.querySelector('[data-slot="stats"]').innerHTML = '<span class="meta">Dati non disponibili</span>';
  }

  function hiddenHint(groups) {
    var n = 0;
    (Array.isArray(groups) ? groups : [groups]).forEach(function (g) {
      n += allList(g).filter(function (p) { return isHidden(p.id); }).length;
    });
    if (!n) return '';
    return '<p class="note">' + n + (n === 1 ? ' località rimossa' : ' località rimosse') +
      ' dall’elenco. Tocca “Modifica” per ripristinarle.</p>';
  }

  /* ---------- mare: dati marini ---------- */
  function loadSea(p, force) {
    var m = seaMem[p.id];
    if (!force && m && Date.now() - m.ts < TTL) return Promise.resolve(m.v);
    function get(url) {
      var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var timer = setTimeout(function () { if (ctl) ctl.abort(); }, 15000);
      return fetch(url, ctl ? { signal: ctl.signal } : undefined)
        .then(function (r) { clearTimeout(timer); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .catch(function () { clearTimeout(timer); return null; });
    }
    return Promise.all([get(window.Sea.marineUrl(p)), get(window.Sea.windUrl(p))]).then(function (rs) {
      var v = window.Sea.parse(rs[0], rs[1]);
      v.ok = !!rs[0];
      seaMem[p.id] = { ts: Date.now(), v: v };
      return v;
    });
  }
  function safeSea(d, sea, p, dayIdx, nowI, band) {
    try { return window.Sea ? window.Sea.assess(d, sea, p, dayIdx, nowI, band) : null; } catch (e) { return null; }
  }

  function fillSeaCard(p, d, sea) {
    var el = view.querySelector('.place[data-id="' + p.id + '"]');
    if (!el) return;
    var i = C.nowIndex(d.parsed.times, C.nowKey());
    var h = d.hourly[i], s24 = C.summaryNext(d.hourly, i, 24), cond = C.condition(h);
    var row = (sea && sea.map && sea.map[h.t]) || {};
    var a = safeSea(d, sea, p, 0, i, 'day');
    var waveMax = null;
    for (var k = i; k < Math.min(i + 24, d.hourly.length); k++) {
      var w = sea && sea.map && sea.map[d.hourly[k].t] ? sea.map[d.hourly[k].t].wave : null;
      if (!nul(w) && (waveMax === null || w > waveMax)) waveMax = w;
    }
    var wdir = !nul(row.dir) ? ' da ' + window.Sea.dirName(row.dir) : '';
    el.setAttribute('data-cond', cond.key);
    el.querySelector('[data-slot="now"]').innerHTML = icon(cond.key, 34) + '<span class="t">' + deg(h.temp) + '</span>';
    el.querySelector('[data-slot="stats"]').innerHTML =
      stat('Onda ora', '<b>' + (nul(row.wave) ? '–' : mm(row.wave)) + '</b> m') +
      stat('Onda max 24 h', '<b>' + (nul(waveMax) ? '–' : mm(waveMax)) + '</b> m') +
      stat('Vento ora', '<b>' + r(h.wind) + '</b> km/h' + wdir) +
      stat('Acqua', '<b>' + (nul(row.sst) ? '–' : r(row.sst)) + '</b> °C');
    var chips = '';
    if (a && !a.empty) {
      var nuoto = a.activities.filter(function (x) { return x.key === 'nuoto'; })[0];
      var ok = a.activities.filter(function (x) { return x.level === 'green'; }).length;
      chips = '<span class="chip v-' + nuoto.level + '">' + VSYM[nuoto.level] + ' Nuoto: ' + esc(nuoto.title.toLowerCase()) + '</span>' +
        '<span class="chip ' + (ok ? 'ok' : 'info') + '">' + ok + ' attività su ' + a.activities.length + ' adatte</span>';
    } else if (a && a.empty) {
      chips = '<span class="chip info">Poche ore di luce oggi</span>';
    }
    if (sea && !sea.hasWaves) chips += '<span class="chip warn">Onde non disponibili</span>';
    el.querySelector('[data-slot="alerts"]').innerHTML = chips;
  }

  // Carica i dati di ogni scheda dell'elenco e le riempie; chiama done quando tutte hanno finito.
  function runCards(group, list, my, done) {
    var results = [], datas = [], pending = list.length;
    if (!pending) { done(results, datas); return; }
    list.forEach(function (p) {
      loadPlace(p).then(function (d) {
        if (my !== token) return null;
        if (group === 'mare') {
          return loadSea(p).then(function (sea) {
            if (my === token) fillSeaCard(p, d, sea);
            return d;
          });
        }
        fillCard(p, d, group);
        return d;
      }).then(function (d) {
        if (my !== token || !d) return;
        results.push({ place: p, days: d.days });
        datas.push(d);
      }).catch(function () {
        if (my === token) failCard(p);
      }).then(function () {
        if (my !== token) return;
        pending--;
        if (!pending) done(results, datas);
      });
    });
  }

  /* ---------- quadro d'insieme: tendenza e prossime 24 ore ---------- */
  function avgOf(a) { a = a.filter(nn); return a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : null; }
  function maxOf(a) { a = a.filter(nn); return a.length ? Math.max.apply(null, a) : null; }
  // media di piu localita, ora per ora (tutte hanno gli stessi orari)
  function aggHourly(datas) {
    if (!datas.length) return null;
    return datas[0].hourly.map(function (h, k) {
      var rows = datas.map(function (d) { return d.hourly[k]; }).filter(Boolean);
      return Object.assign({}, h, {
        temp: avgOf(rows.map(function (x) { return x.temp; })),
        pProb: avgOf(rows.map(function (x) { return x.pProb; })),
        gust: maxOf(rows.map(function (x) { return x.gust; })),
        precip: avgOf(rows.map(function (x) { return x.precip; })),
        storm: rows.some(function (x) { return x.storm; }),
        snow: avgOf(rows.map(function (x) { return x.snow; }))
      });
    });
  }
  // confronta le prossime 24 ore con le successive 24
  function trendOf(hs, i) {
    var a = hs.slice(i, i + 24), b = hs.slice(i + 24, i + 48);
    var rA = avgOf(a.map(function (h) { return h.pProb; })) || 0, rB = avgOf(b.map(function (h) { return h.pProb; })) || 0;
    var gA = maxOf(a.map(function (h) { return h.gust; })) || 0, gB = maxOf(b.map(function (h) { return h.gust; })) || 0;
    var stormA = a.some(function (h) { return h.storm; }), stormB = b.some(function (h) { return h.storm; });
    if (stormA) return { tone: 'bad', text: 'Temporali nelle prossime 24 ore' };
    if (rB - rA >= 20 || gB - gA >= 15 || (stormB && !stormA)) return { tone: 'bad', text: 'Peggiora: più pioggia o vento dopo le prossime 24 ore' };
    if (rA - rB >= 20 || gA - gB >= 15) return { tone: 'good', text: 'Migliora: più tempo buono dopo le prossime 24 ore' };
    return { tone: 'neutral', text: 'Stabile nelle prossime 48 ore' };
  }
  function trendCardHtml(hs, i, o) {
    if (!hs || !hs.length || i < 0) return '<p class="error">' + ERR_NET + '</p>';
    var now = hs[i], cond = C.condition(now), tr = trendOf(hs, i);
    var next24 = hs.slice(i, i + 24);
    var rainMax = maxOf(next24.map(function (h) { return h.pProb; })) || 0;
    var tMin = Math.min.apply(null, next24.map(function (h) { return h.temp; }).filter(nn));
    var tMax = Math.max.apply(null, next24.map(function (h) { return h.temp; }).filter(nn));
    var gMax = maxOf(next24.map(function (h) { return h.gust; })) || 0;
    var slots = '';
    for (var k = 0; k < 8; k++) {
      var h = hs[i + k * 3];
      if (!h) break;
      var c = C.condition(h);
      slots += '<div class="slot"><span class="sl-h">' + pad2(h.hour) + '</span>' + icon(c.key, 26) +
        '<span class="sl-t">' + deg(h.temp) + '</span><span class="sl-p">' + (nn(h.pProb) ? Math.round(h.pProb) + '%' : '') + '</span></div>';
    }
    return '<section class="card trend tr-' + tr.tone + '">' +
      '<div class="tr-top">' + icon(cond.key, 52) + '<div class="tr-main"><span class="tr-k">' + esc(o.title) + ' · adesso</span>' +
      '<span class="tr-h">' + esc(cond.label) + ', ' + deg(now.temp) + '</span>' + (o.sub ? '<span class="tr-s">' + esc(o.sub) + '</span>' : '') + '</div></div>' +
      '<div class="tr-pill">' + esc(tr.text) + '</div>' +
      '<div class="slots" aria-label="Prossime 24 ore, ogni 3 ore">' + slots + '</div>' +
      '<div class="tiles tr-tiles">' +
      tile('Temperatura', (nn(tMin) ? r(tMin) : '–') + ' / ' + deg(tMax), 'prossime 24 ore', '') +
      tile('Pioggia', pct(rainMax), 'probabilità massima', '') +
      tile('Raffiche', r(gMax) + ' <small>km/h</small>', 'massime 24 ore', '') + '</div>' + (o.extra || '') + '</section>';
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function nn(x) { return !nul(x); }

  // posizione dell'utente: usata solo per chiedere le previsioni del suo punto, non viene salvata
  function zoneBox() {
    var box = document.getElementById('zone');
    if (!box) return;
    box.innerHTML = '<section class="card geo"><div class="geo-t"><span class="em" aria-hidden="true">📍</span><div><b>La tua zona</b><span class="meta">Il tempo dove sei adesso</span></div></div>' +
      '<button class="btn primary" id="geo-go" type="button">Usa la mia posizione</button>' +
      '<p class="note">Le coordinate servono solo a chiedere le previsioni del tuo punto. Non vengono salvate sul sito.</p><div id="geo-out"></div></section>';
    document.getElementById('geo-go').addEventListener('click', function () {
      var out = document.getElementById('geo-out'), btn = document.getElementById('geo-go');
      if (!navigator.geolocation) { out.innerHTML = '<p class="error">Il telefono non permette di leggere la posizione.</p>'; return; }
      btn.disabled = true; btn.textContent = 'Cerco la posizione…';
      navigator.geolocation.getCurrentPosition(function (pos) {
        var p = { id: 'here', name: 'La tua zona', lat: +pos.coords.latitude.toFixed(3), lon: +pos.coords.longitude.toFixed(3), ele: null, snow: true };
        loadPlace(p, true).then(function (d) {
          var i = C.nowIndex(d.parsed.times, C.nowKey());
          out.innerHTML = trendCardHtml(d.hourly, i, { title: 'La tua zona', sub: 'Scelta sulla tua posizione' });
          btn.disabled = false; btn.textContent = 'Aggiorna la mia posizione';
        }).catch(function () { out.innerHTML = '<p class="error">' + ERR_NET + '</p>'; btn.disabled = false; btn.textContent = 'Riprova'; });
      }, function () {
        out.innerHTML = '<p class="error">Non ho avuto la posizione. Controlla di aver dato il permesso al sito, oppure cerca un luogo qui sotto.</p>';
        btn.disabled = false; btn.textContent = 'Riprova';
      }, { enableHighAccuracy: false, timeout: 12000, maximumAge: 600000 });
    });
  }

  function panoHtml(results) {
    var t0 = C.panorama(results, 0), t1 = C.panorama(results, 1);
    return (t0 ? '<p>' + esc(t0) + '</p>' : '') + (t1 ? '<p>' + esc(t1) + '</p>' : '');
  }

  function renderOverview(group) {
    if (group === 'mondo') { renderMondo(); return; }
    var my = ++token;
    var list = groupList(group);
    var html = '<div class="title-row"><h2 class="page">' + TITLES[group] + '</h2>' +
      '<button class="btn small edit-btn" id="edit" type="button">Modifica</button></div>';
    if (group === 'poi' && list.length) html += '<div id="pano"><section class="card trend"><div class="skel w60"></div><div class="skel w40" style="margin-top:10px"></div></section></div>';
    html += searchHtml(group);
    if (list.length) html += '<div class="grid">' + list.map(cardHtml).join('') + '</div>';
    else html += '<section class="card"><p class="lead">Nessuna località nell’elenco. Tocca “Modifica” per ripristinare quelle rimosse, oppure aggiungine una con la ricerca.</p></section>';
    html += hiddenHint(group) + footHtml();
    view.innerHTML = html;
    bindSearch(group);
    document.getElementById('edit').addEventListener('click', function () { renderEdit(group); window.scrollTo(0, 0); });
    if (!list.length) { updatedEl.textContent = 'Nessuna località nell’elenco'; return; }
    runCards(group, list, my, function (results, datas) {
      var pano = document.getElementById('pano');
      if (pano) {
        var agg = aggHourly(datas);
        var iNow = datas.length ? C.nowIndex(datas[0].parsed.times, C.nowKey()) : -1;
        pano.innerHTML = results.length
          ? trendCardHtml(agg, iNow, { title: 'Montagna', sub: 'Media dei ' + results.length + ' luoghi', extra: '<details class="more"><summary>Dettagli per luogo</summary>' + panoHtml(results) + '</details>' })
          : '<p class="error">' + ERR_NET + '</p>';
      }
      setUpdated(datas);
    });
  }

  function openSection(g, my) {
    var box = document.getElementById('mb-' + g), list = groupList(g);
    if (!box) return;
    if (!list.length) { box.innerHTML = '<p class="note">Nessuna località: ripristinale da “Modifica”.</p>'; return; }
    box.innerHTML = '<div class="panorama" id="pano-' + g + '"><div class="skel w60"></div></div>' + gridHtml(g, list);
    runCards(g, list, my, function (results, datas) {
      var pano = document.getElementById('pano-' + g);
      if (pano) pano.innerHTML = results.length ? panoHtml(results) : '<p class="error">' + ERR_NET + '</p>';
      fillZones(g, results);
      setUpdated(datas);
    });
  }

  function renderMondo() {
    var my = ++token;
    var mine = groupList('mondo');
    var html = '<div class="title-row"><h2 class="page">Mondo</h2><button class="btn small edit-btn" id="edit" type="button">Modifica</button></div>' +
      '<div id="zone"></div>' + searchHtml('mondo') +
      '<h3 class="zone-h">I tuoi luoghi</h3>' +
      (mine.length ? '<div class="grid">' + mine.map(cardHtml).join('') + '</div>'
        : '<p class="note">Qui compaiono i luoghi che aggiungi con la ricerca, in qualsiasi parte del mondo.</p>') +
      '<h3 class="zone-h">Panoramiche</h3>' +
      acc('marche', 'Marche', groupList('marche').length + ' località', '<div id="mb-marche"></div>', false) +
      acc('italia', 'Italia', groupList('italia').length + ' località', '<div id="mb-italia"></div>', false) +
      hiddenHint(['mondo', 'marche', 'italia']) + footHtml();
    view.innerHTML = html;
    bindSearch('mondo');
    zoneBox();
    document.getElementById('edit').addEventListener('click', function () { renderEdit('mondo'); window.scrollTo(0, 0); });
    if (mine.length) runCards('mondo', mine, my, function (results, datas) { setUpdated(datas); });
    else updatedEl.textContent = 'Cerca un luogo nel mondo';
    ['marche', 'italia'].forEach(function (g) {
      var el = document.getElementById('acc-' + g), loaded = false;
      if (!el) return;
      el.addEventListener('toggle', function () {
        if (!el.open || loaded) return;
        loaded = true;
        openSection(g, my);
      });
    });
  }

  /* ---------- zone (Marche e Italia) ---------- */
  function gridHtml(group, list) {
    var Z = window.ZONES && window.ZONES[group];
    if (!Z) return '<div class="grid">' + list.map(cardHtml).join('') + '</div>';
    var out = '', used = {};
    Z.forEach(function (z) {
      var sub = list.filter(function (p) { return p.zone === z[0]; });
      if (!sub.length) return;
      sub.forEach(function (p) { used[p.id] = true; });
      out += '<h3 class="zone-h">' + esc(z[1]) + '</h3><div class="zone-sum" data-zone="' + z[0] + '"><div class="skel w60"></div></div>' +
        '<div class="grid">' + sub.map(cardHtml).join('') + '</div>';
    });
    var rest = list.filter(function (p) { return !used[p.id]; });
    if (rest.length) out += '<div class="grid">' + rest.map(cardHtml).join('') + '</div>';
    return out;
  }

  function zoneLine(label, rs, di, withSnow) {
    var xs = rs.filter(function (x) { return x.days[di]; });
    if (!xs.length) return '';
    var tMin = Infinity, tMax = -Infinity, g = null, gp = '', wet = 0, snowMax = 0, snowP = '', frz = null;
    xs.forEach(function (x) {
      var d = x.days[di];
      if (!nul(d.tMin) && d.tMin < tMin) tMin = d.tMin;
      if (!nul(d.tMax) && d.tMax > tMax) tMax = d.tMax;
      if (!nul(d.gust) && (g === null || d.gust > g)) { g = d.gust; gp = x.place.name; }
      if (d.pDay >= 0.5) wet++;
      if (!nul(d.snowSum) && d.snowSum > snowMax) { snowMax = d.snowSum; snowP = x.place.name; }
      if (!nul(d.frzMin) && (frz === null || d.frzMin < frz)) frz = d.frzMin;
    });
    var parts = [];
    if (isFinite(tMin) && isFinite(tMax)) parts.push('da ' + r(tMin) + ' a ' + r(tMax) + ' °C');
    if (g !== null) parts.push('raffiche fino a ' + r(g) + ' km/h (' + esc(gp) + ')');
    parts.push(wet === 0 ? 'senza pioggia probabile' : 'pioggia probabile in ' + wet + ' località su ' + xs.length);
    if (withSnow) {
      if (snowMax >= 1) parts.push('neve fino a ' + mm(snowMax) + ' cm (' + esc(snowP) + ')');
      if (frz !== null) parts.push('zero termico da ' + (Math.round(frz / 50) * 50) + ' m');
    }
    return '<p><b>' + label + ':</b> ' + parts.join(' · ') + '.</p>';
  }

  function fillZones(group, results) {
    var Z = window.ZONES && window.ZONES[group];
    if (!Z) return;
    Z.forEach(function (z) {
      var el = view.querySelector('.zone-sum[data-zone="' + z[0] + '"]');
      if (!el) return;
      var rs = results.filter(function (x) { return x.place.zone === z[0]; });
      if (!rs.length) { el.innerHTML = ''; return; }
      var snow = z[0] === 'appennino';
      el.innerHTML = zoneLine('Oggi', rs, 0, snow) + (group === 'marche' ? zoneLine('Domani', rs, 1, snow) : '');
    });
  }

  /* ---------- ricerca di nuove localita ---------- */
  // Cerca su OpenStreetMap (Nominatim): trova anche cime, rifugi, sorgenti, chiese isolate. Solo su invio del form,
  // al massimo una richiesta al secondo, con cache. Se non risponde, ripiega sul geocoder di Open-Meteo (solo abitati).
  var KIND = {
    peak: 'Cima', volcano: 'Vulcano', saddle: 'Sella o valico', ridge: 'Cresta', valley: 'Valle', cave_entrance: 'Grotta',
    alpine_hut: 'Rifugio', wilderness_hut: 'Bivacco', hut: 'Rifugio', shelter: 'Riparo', spring: 'Sorgente', viewpoint: 'Belvedere',
    chapel: 'Chiesetta', place_of_worship: 'Luogo di culto', church: 'Chiesa', monastery: 'Monastero', hermitage: 'Eremo',
    lake: 'Lago', water: 'Lago', waterfall: 'Cascata', glacier: 'Ghiacciaio', ski: 'Impianti sci', hamlet: 'Frazione', village: 'Paese',
    town: 'Città', city: 'Città', locality: 'Località', isolated_dwelling: 'Casa isolata', farm: 'Casolare', park: 'Parco',
    nature_reserve: 'Riserva', national_park: 'Parco nazionale', mountain_pass: 'Valico', plateau: 'Altopiano', hill: 'Collina',
    beach: 'Spiaggia', bay: 'Baia', cape: 'Promontorio', harbour: 'Porto', marina: 'Porto turistico', island: 'Isola', coastline: 'Costa',
    reef: 'Scogliera', wood: 'Bosco', forest: 'Bosco', archaeological_site: 'Sito archeologico', ruins: 'Rovine', attraction: 'Attrazione'
  };
  var searchCache = {}, lastReq = 0;

  function parseEle(v) {
    if (v === undefined || v === null) return null;
    var m = String(v).replace(',', '.').match(/-?\d+(\.\d+)?/);
    return m ? Math.round(parseFloat(m[0])) : null;
  }
  function normOsm(x) {
    var a = x.address || {};
    var town = a.municipality || a.village || a.town || a.city || a.hamlet || a.county;
    var name = x.name || (x.display_name || '').split(',')[0];
    var ele = x.extratags ? parseEle(x.extratags.ele) : null;
    return {
      name: name, lat: parseFloat(x.lat), lon: parseFloat(x.lon), ele: ele,
      kind: KIND[x.type] || KIND[x.category] || '',
      where: [town && town !== name ? town : '', a.state].filter(Boolean).join(', ')
    };
  }
  function normGeo(x) {
    return {
      name: x.name, lat: x.latitude, lon: x.longitude, ele: typeof x.elevation === 'number' ? Math.round(x.elevation) : null,
      kind: 'Località', where: [x.admin2 || x.admin1, x.country].filter(Boolean).join(', ')
    };
  }
  function parseCoords(q, world) {
    var m = q.match(/^\s*(-?\d{1,2}\.\d+|-?\d{1,2})\s*[;,\s]\s*(-?\d{1,3}\.\d+|-?\d{1,3})\s*$/);
    if (!m) return null;
    var la = parseFloat(m[1]), lo = parseFloat(m[2]);
    var okRange = world ? (la >= -90 && la <= 90 && lo >= -180 && lo <= 180) : (la >= 35 && la <= 48 && lo >= 6 && lo <= 19);
    if (!okRange) return null;
    return { name: 'Punto ' + la.toFixed(4) + ', ' + lo.toFixed(4), lat: la, lon: lo, ele: null, kind: 'Coordinate', where: '' };
  }
  function viaOsm(q) {
    var url = 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=8&addressdetails=1&extratags=1&accept-language=it' +
      '&countrycodes=it&viewbox=11.6,44.4,14.6,42.0&q=' + encodeURIComponent(q);
    return fetch(url).then(function (x) { if (!x.ok) throw new Error('osm'); return x.json(); })
      .then(function (j) { return { items: j.map(normOsm).filter(function (x) { return x.name && isFinite(x.lat) && isFinite(x.lon); }), osm: true }; });
  }
  function viaGeo(q, count) {
    return fetch('https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(q) + '&count=' + (count || 6) + '&language=it&format=json')
      .then(function (x) { return x.json(); })
      .then(function (j) { return { items: (j.results || []).map(normGeo), osm: false }; });
  }
  function runSearch(q, group) {
    var key = group + ':' + q.toLowerCase();
    if (searchCache[key]) return Promise.resolve(searchCache[key]);
    var c = parseCoords(q, group === 'mondo');
    if (c) return Promise.resolve({ items: [c], osm: true });
    if (group === 'mondo') {
      return viaGeo(q, 8).then(function (res) { res.osm = true; searchCache[key] = res; return res; });
    }
    var wait = Math.max(0, lastReq + 1200 - Date.now());
    return new Promise(function (ok) { setTimeout(ok, wait); }).then(function () {
      lastReq = Date.now();
      return viaOsm(q).catch(function () { return viaGeo(q); });
    }).then(function (res) { searchCache[key] = res; return res; });
  }

  var SEARCH_TXT = {
    poi: ['Cerca un luogo', 'Cima, rifugio, sorgente, chiesetta…', 'Nome del luogo'],
    mare: ['Cerca una spiaggia o un porto', 'Spiaggia, baia, porto…', 'Nome della spiaggia o del porto'],
    mondo: ['Cerca un luogo nel mondo', 'Città o località, ovunque…', 'Nome della località']
  };
  function searchHtml(group) {
    var t = SEARCH_TXT[group] || SEARCH_TXT.poi;
    return '<section class="card"><h2>' + t[0] + '</h2>' +
      '<form class="search" id="sform"><input id="sq" type="search" placeholder="' + t[1] + '" autocomplete="off" aria-label="' + t[2] + '">' +
      '<button class="btn primary" type="submit">Cerca</button></form>' +
      '<p class="note">Premi “Cerca” (non cerca mentre scrivi). Se un luogo non si trova, scrivi le coordinate, ad esempio <b>42.884, 13.298</b>.' +
      (group === 'mare' ? ' Per il mare scegli un punto in acqua o sulla riva: se i dati delle onde mancano, sposta il punto un po’ al largo.' : '') + '</p>' +
      '<ul class="results" id="sres"></ul></section>';
  }

  function bindSearch(group) {
    var form = document.getElementById('sform'), input = document.getElementById('sq'), res = document.getElementById('sres');
    if (!form) return;
    var busy = false;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var q = input.value.trim();
      if (q.length < 2 || busy) return;
      busy = true;
      res.innerHTML = '<li><span class="lead">Ricerca in corso…</span></li>';
      runSearch(q, group).then(function (out) {
        var rs = out.items;
        if (!rs.length) {
          res.innerHTML = '<li><span class="lead">Nessun risultato. Prova con il solo nome (senza “monte” o “di”), aggiungi il comune, ' +
            'oppure scrivi le coordinate.</span></li>';
          return;
        }
        res.innerHTML = (out.osm ? '' : '<li><span class="note">La ricerca di cime e rifugi non è disponibile ora: risultati solo per centri abitati.</span></li>') +
          rs.map(function (x, idx) {
            var sub = [x.kind, x.where].filter(Boolean).join(' · ');
            var ele = typeof x.ele === 'number' ? ' · ' + x.ele + ' m' : '';
            return '<li><div><b>' + esc(x.name) + '</b><br><span class="meta">' + esc(sub) + ele + '</span></div>' +
              '<button class="btn small" type="button" data-add="' + idx + '">Aggiungi</button></li>';
          }).join('');
        res.onclick = function (ev) {
          var b = ev.target.closest('[data-add]');
          if (b) addCustom(rs[+b.getAttribute('data-add')], group);
        };
      }).catch(function () {
        res.innerHTML = '<li><span class="lead">Ricerca non riuscita. Controlla la connessione.</span></li>';
      }).then(function () { busy = false; });
    });
  }

  function addCustom(x, group) {
    var id = 'c' + String(Math.round(x.lat * 1000)).replace('-', 'm') + '_' + String(Math.round(x.lon * 1000)).replace('-', 'm');
    if (!findPlace(id)) {
      var p = { id: id, g: group || 'poi', name: x.name, lat: x.lat, lon: x.lon, note: [x.kind, x.where].filter(Boolean).join(' · '), custom: true, snow: group !== 'mare' };
      if (typeof x.ele === 'number') p.ele = x.ele;
      custom.push(p);
      lsSet('meteo.custom', custom);
    }
    location.hash = '#p-' + id;
  }

  /* ---------- modifica elenco: rimuovi e ripristina ---------- */
  function editRow(p, action, label, danger) {
    var meta = [];
    if (typeof p.ele === 'number') meta.push(p.ele + ' m');
    if (p.note) meta.push(esc(p.note));
    return '<li><div><b>' + esc(p.name) + '</b><br><span class="meta">' + meta.join(' · ') + '</span></div>' +
      '<button class="btn small' + (danger ? ' danger' : '') + '" type="button" data-' + action + '="' + esc(p.id) + '">' + label + '</button></li>';
  }

  function renderEdit(group) {
    ++token;
    var gs = group === 'mondo' ? ['mondo', 'marche', 'italia'] : [group];
    var html = '<div class="title-row"><h2 class="page">' + TITLES[group] + '</h2>' +
      '<button class="btn small primary edit-btn" id="edit-done" type="button">Fatto</button></div>';
    gs.forEach(function (g) {
      var list = groupList(g);
      var gone = allList(g).filter(function (p) { return isHidden(p.id); });
      var head = gs.length > 1 ? (g === 'mondo' ? 'I tuoi luoghi' : TITLES[g]) : 'Nell’elenco';
      if (gs.length > 1 && !list.length && !gone.length) return;
      html += '<section class="card"><h2>' + head + '</h2>' +
        (list.length
          ? '<ul class="results edit-list">' + list.map(function (p) { return editRow(p, 'rm', 'Rimuovi', true); }).join('') + '</ul>'
          : '<p class="lead">Nessuna località nell’elenco.</p>') +
        (list.some(function (p) { return p.custom; })
          ? '<p class="note">Le località aggiunte da te vengono cancellate: per riaverle basta cercarle di nuovo.</p>' : '');
      if (gone.length) {
        html += '<h3 class="sub-h">Rimosse</h3><ul class="results edit-list">' +
          gone.map(function (p) { return editRow(p, 'back', 'Ripristina', false); }).join('') + '</ul>';
      }
      html += '</section>';
    });
    view.innerHTML = html;
    updatedEl.textContent = 'Modifica elenco';

    document.getElementById('edit-done').addEventListener('click', function () { renderOverview(group); });
    view.querySelectorAll('[data-rm]').forEach(function (b) {
      b.addEventListener('click', function () {
        var p = findPlace(b.getAttribute('data-rm'));
        if (p) removePlace(p);
        renderEdit(group);
      });
    });
    view.querySelectorAll('[data-back]').forEach(function (b) {
      b.addEventListener('click', function () {
        restorePlace(b.getAttribute('data-back'));
        renderEdit(group);
      });
    });
  }

  /* ---------- grafici ---------- */
  function niceStep(range) {
    var raw = range / 4, steps = [0.5, 1, 2, 5, 10, 20, 25, 50, 100];
    for (var k = 0; k < steps.length; k++) if (steps[k] >= raw) return steps[k];
    return 100;
  }
  function ticksRange(y0, y1, step) {
    var out = [];
    for (var v = Math.ceil(y0 / step) * step; v <= y1 + 1e-9; v += step) out.push(Math.round(v * 100) / 100);
    return out;
  }

  function chartSvg(o) {
    var W = 640, H = 236, L = 56, Rr = o.right ? 62 : 16, T = 14, B = 38;
    var iw = W - L - Rr, ih = H - T - B, n = o.n;
    function X(k) { return L + iw * k / Math.max(1, n - 1); }
    function Y(v, y0, y1) { return T + ih * (1 - (v - y0) / (y1 - y0)); }
    function f(x) { return x.toFixed(1); }
    function pts(vals, y0, y1) {
      var out = [];
      vals.forEach(function (v, k) { if (!nul(v)) out.push(f(X(k)) + ',' + f(Y(v, y0, y1))); });
      return out;
    }
    var s = '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.label) + '">';
    o.ticks.forEach(function (t) {
      var y = Y(t, o.y0, o.y1);
      s += '<line class="grid-l" x1="' + L + '" x2="' + (W - Rr) + '" y1="' + f(y) + '" y2="' + f(y) + '"/>' +
        '<text class="ax" x="' + (L - 8) + '" y="' + f(y + 4) + '" text-anchor="end">' + o.fmt(t) + '</text>';
    });
    if (o.right) {
      o.right.ticks.forEach(function (t) {
        s += '<text class="ax-r" x="' + (W - Rr + 8) + '" y="' + f(Y(t, o.right.y0, o.right.y1) + 4) + '">' + t + '%</text>';
      });
    }
    o.hours.forEach(function (hr, k) {
      if (hr.hour === 0) {
        s += '<line class="day-l" x1="' + f(X(k)) + '" x2="' + f(X(k)) + '" y1="' + T + '" y2="' + (T + ih) + '"/>' +
          '<text class="ax" x="' + f(X(k) + 3) + '" y="' + (H - 11) + '">' + esc(C.dayShort(hr.t.slice(0, 10))) + '</text>';
      } else if (hr.hour === 12) {
        s += '<text class="ax" x="' + f(X(k)) + '" y="' + (H - 11) + '" text-anchor="middle">12</text>';
      }
    });
    (o.refs || []).forEach(function (rf) {
      var y = Y(rf.v, o.y0, o.y1);
      s += '<line class="' + rf.cls + '" x1="' + L + '" x2="' + (W - Rr) + '" y1="' + f(y) + '" y2="' + f(y) + '"/>';
    });
    if (o.band) {
      var up = [], lo = [];
      o.band.hi.forEach(function (v, k) {
        if (nul(v) || nul(o.band.lo[k])) return;
        up.push(f(X(k)) + ',' + f(Y(v, o.y0, o.y1)));
        lo.push(f(X(k)) + ',' + f(Y(o.band.lo[k], o.y0, o.y1)));
      });
      s += '<polygon class="' + o.band.cls + '" points="' + up.join(' ') + ' ' + lo.reverse().join(' ') + '"/>';
    }
    if (o.bars) {
      var bw = Math.max(2, iw / n * 0.75);
      o.bars.forEach(function (v, k) {
        if (nul(v) || v < 0.05) return;
        var y = Y(Math.min(v, o.y1), o.y0, o.y1);
        s += '<rect class="bar-rain" x="' + f(X(k) - bw / 2) + '" y="' + f(y) + '" width="' + f(bw) + '" height="' + f(Math.max(1.5, T + ih - y)) + '" rx="1"/>';
      });
    }
    o.lines.forEach(function (ln) {
      var a = ln.y0 === undefined ? o.y0 : ln.y0, b = ln.y1 === undefined ? o.y1 : ln.y1;
      s += '<polyline class="' + ln.cls + '" points="' + pts(ln.vals, a, b).join(' ') + '"/>';
    });
    return s + '</svg>';
  }

  function legendItem(color, text, box) {
    return '<span><i class="' + (box ? 'box' : '') + '" style="background:' + color + '"></i>' + text + '</span>';
  }

  function chartsHtml(d, i) {
    var n = Math.min(72, d.hourly.length - i), hs = d.hourly.slice(i, i + n);
    function col(k) { return hs.map(function (h) { return h[k]; }); }
    function vals(k) { return col(k).filter(function (x) { return !nul(x); }); }

    // Vento
    var gTop = Math.max(40, Math.max.apply(null, vals('gustMax')));
    var gStep = niceStep(gTop), gY1 = Math.ceil(gTop / gStep) * gStep;
    var wind = chartSvg({
      label: 'Vento e raffiche nelle prossime 72 ore', n: n, hours: hs, y0: 0, y1: gY1,
      ticks: ticksRange(0, gY1, gStep), fmt: function (v) { return v; },
      band: { hi: col('gustMax'), lo: col('gustMin'), cls: 'band-wind' },
      refs: gY1 >= 60 ? [{ v: 60, cls: 'ref' }] : [],
      lines: [{ cls: 'l-gust', vals: col('gust') }, { cls: 'l-wind', vals: col('wind') }]
    });
    // Temperatura
    var tLo = Math.floor(Math.min.apply(null, vals('tMin'))) - 1, tHi = Math.ceil(Math.max.apply(null, vals('tMax'))) + 1;
    if (tHi - tLo < 6) { var mid = (tHi + tLo) / 2; tLo = Math.floor(mid - 3); tHi = Math.ceil(mid + 3); }
    var tStep = niceStep(tHi - tLo);
    var temp = chartSvg({
      label: 'Temperatura nelle prossime 72 ore', n: n, hours: hs, y0: tLo, y1: tHi,
      ticks: ticksRange(tLo, tHi, tStep), fmt: function (v) { return String(v).replace('-', '−') + '°'; },
      band: { hi: col('tMax'), lo: col('tMin'), cls: 'band-temp' },
      refs: (tLo < 0 && tHi > 0) ? [{ v: 0, cls: 'ref-zero' }] : [],
      lines: [{ cls: 'l-temp', vals: col('temp') }]
    });
    // Pioggia
    var pMax = Math.max(2, Math.max.apply(null, vals('precip').concat([0])) * 1.25);
    var pStep = niceStep(pMax), pY1 = Math.ceil(pMax / pStep) * pStep;
    var rain = chartSvg({
      label: 'Pioggia e probabilità nelle prossime 72 ore', n: n, hours: hs, y0: 0, y1: pY1,
      ticks: ticksRange(0, pY1, pStep), fmt: function (v) { return String(v).replace('.', ','); },
      right: { y0: 0, y1: 100, ticks: [0, 50, 100] },
      bars: col('precip'),
      lines: [{ cls: 'l-prob', y0: 0, y1: 100, vals: hs.map(function (h) { return nul(h.pProb) ? null : h.pProb * 100; }) }]
    });

    return '<section class="card"><h2>Prossime 72 ore</h2>' +
      '<div class="chart-block"><h3>Vento e raffiche (km/h)</h3>' + wind +
      '<div class="legend">' + legendItem('var(--wind)', 'Raffiche (media modelli)') + legendItem('var(--accent)', 'Vento medio') +
      legendItem('var(--wind)', 'Fascia min–max dei modelli', true) + (gY1 >= 60 ? legendItem('var(--danger-ink)', '60 km/h: raffiche forti') : '') + '</div></div>' +
      '<div class="chart-block"><h3>Temperatura (°C)</h3>' + temp +
      '<div class="legend">' + legendItem('var(--temp)', 'Media modelli') + legendItem('var(--temp)', 'Fascia min–max dei modelli', true) + '</div></div>' +
      '<div class="chart-block"><h3>Pioggia (mm all’ora) e probabilità</h3>' + rain +
      '<div class="legend">' + legendItem('var(--rain)', 'Pioggia, scala a sinistra') + legendItem('var(--accent)', 'Probabilità, scala a destra') + '</div></div></section>';
  }

  /* ---------- dettaglio localita ---------- */
  function stripHtml(d, i) {
    var out = '<div class="strip" role="list">';
    for (var k = 0; k < 30 && i + k < d.hourly.length; k++) {
      var h = d.hourly[i + k], c = C.condition(h);
      var day = h.hour === 0 && k > 0;
      var lab = k === 0 ? 'Ora' : (day ? C.dayShort(h.t.slice(0, 10)).split(' ')[0] : pad(h.hour));
      out += '<div class="hour" role="listitem"><span class="h' + (day ? ' day' : '') + '">' + lab + '</span>' + icon(c.key, 26) +
        '<b>' + deg(h.temp) + '</b><span class="g">' + r(h.gust) + '</span><span class="r">' + (h.precip >= 0.2 ? mm(h.precip) : '') + '</span></div>';
    }
    return out + '</div><div class="legend"><span>Ora · temperatura · <b style="color:var(--wind)">raffiche km/h</b> · <b style="color:var(--rain)">pioggia mm</b></span></div>';
  }

  function dayLabel(date, idx) {
    var p = date.split('-'), dt = new Date(+p[0], +p[1] - 1, +p[2]);
    var wd = cap(C.WD_SHORT[dt.getDay()]);
    return '<span class="d">' + (idx === 0 ? 'Oggi' : wd) + '<small>' + dt.getDate() + ' ' + MESI[dt.getMonth()] + '</small></span>';
  }

  function daysHtml(d) {
    var out = '<section class="card"><h2>Prossimi 7 giorni</h2><div class="days">' +
      '<div class="days-head"><span></span><span></span><span>Temp.</span><span>Pioggia</span><span>Raffiche</span></div>';
    d.days.forEach(function (day, idx) {
      var later = idx >= 5;
      out += '<div class="day' + (later ? ' later' : '') + '">' + dayLabel(day.date, idx) + icon(day.cond.key, 26) +
        '<span class="tt"><b>' + deg(day.tMax) + '</b> <span>' + deg(day.tMin) + '</span></span>' +
        '<span class="rr">' + pct(day.pDay) + '<small>' + mm(day.precip) + ' mm</small></span>' +
        '<span class="ww">' + r(day.gust) + '<small>media ' + r(day.wind) + ' km/h</small></span>' +
        '<div class="conf-row"><span class="conf ' + day.conf.level + '">Affidabilità ' + day.conf.level + '</span>' +
        '<span class="meta"> · ' + esc(day.cond.label) + (later ? ' · tendenza' : '') + '</span></div></div>';
    });
    return out + '</div><p class="note">Pioggia: probabilità stimata dall’accordo tra i modelli. Raffiche: massimo del giorno (media dei modelli).</p></section>';
  }

  function textHtml(d) {
    var t = C.trendText(d.days);
    var out = '<section class="card text"><h2>Cosa aspettarsi</h2><h3>Prossimi 3 giorni</h3>';
    t.dettaglio.forEach(function (x) { out += '<p>' + esc(x) + '</p>'; });
    if (t.tendenza.length) {
      out += '<h3>Tendenza oltre il terzo giorno</h3><p>' + esc(t.tendenza[0]) + '</p><p class="weak">' + esc(t.tendenza[1]) + '</p>';
    }
    return out + '</section>';
  }

  function modelsHtml(d, i, s24) {
    var rows = C.modelTable(d.parsed, i, 24);
    var out = '<section class="card"><h2>Confronto tra modelli</h2><div class="table-wrap"><table><thead><tr>' +
      '<th>Prossime 24 ore</th><th>Temp.</th><th>Raffiche</th><th>Pioggia</th></tr></thead><tbody>';
    rows.forEach(function (m) {
      if (!m.ok) { out += '<tr><td>' + esc(m.label) + '</td><td class="na" colspan="3">dati non disponibili</td></tr>'; return; }
      out += '<tr><td>' + esc(m.label) + '</td><td>' + deg(m.tMin) + ' / ' + deg(m.tMax) + '</td><td>' + r(m.gust) + ' km/h</td><td>' + mm(m.precip) + ' mm</td></tr>';
    });
    out += '<tr class="mix"><td>Previsione combinata</td><td>' + deg(s24.tMin) + ' / ' + deg(s24.tMax) + '</td><td>' + r(s24.gust) + ' km/h</td><td>' + mm(s24.precip) + ' mm</td></tr>';
    return out + '</tbody></table></div><p class="note">La combinata dà più peso ai modelli più affidabili sull’Italia (ICON-2I ed ECMWF). ' +
      'I modelli a breve termine coprono solo i primi 3-4 giorni: oltre, restano quelli globali.</p></section>';
  }

  /* ---------- sezioni espandibili e piccole grafiche ---------- */
  var ACC_EMO = { fatt: '🥾', neve: '❄️', ore: '🕒', grafici: '📈', giorni: '📅', src: '📚', mare: '🌊', att: '🏄', onde: '〰️', marche: '🏔️', italia: '🇮🇹' };
  function acc(id, title, sub, body, open) {
    return '<details class="acc" id="acc-' + id + '"' + (open ? ' open' : '') + '><summary><span class="acc-t">' +
      (ACC_EMO[id] ? '<span class="em" aria-hidden="true">' + ACC_EMO[id] + '</span> ' : '') + title + '</span>' +
      (sub ? '<span class="acc-s">' + sub + '</span>' : '') + '</summary><div class="acc-b">' + body + '</div></details>';
  }
  // toglie il riquadro e il titolo da una sezione gia fatta, per metterla dentro una sezione espandibile
  function inner(h) { return h.replace(/^<section[^>]*>(?:<h2>[^<]*<\/h2>)?/, '').replace(/<\/section>\s*$/, ''); }
  function openAcc(id) {
    var el = document.getElementById('acc-' + id);
    if (!el) return;
    el.open = true;
    el.scrollIntoView({ block: 'start' });
  }
  // barra con soglie: y = inizio giallo, rd = inizio rosso (se omessi, barra neutra)
  function meter(v, max, y, rd, cls) {
    var w = nul(v) ? 0 : Math.max(2, Math.min(100, v / max * 100));
    var c = cls || (nul(v) || y === undefined ? '' : (v >= rd ? 'red' : v >= y ? 'yel' : 'ok'));
    var marks = y === undefined ? '' : '<u style="left:' + (y / max * 100) + '%"></u><u style="left:' + (rd / max * 100) + '%"></u>';
    return '<div class="meter ' + c + '" aria-hidden="true"><i style="width:' + w + '%"></i>' + marks + '</div>';
  }
  function rangeBar(lo, hi) {
    var a = Math.max(0, Math.min(97, (lo + 10) / 50 * 100)), b = Math.max(a + 3, Math.min(100, (hi + 10) / 50 * 100));
    return '<div class="rbar" aria-hidden="true"><i style="left:' + a + '%;width:' + (b - a) + '%"></i></div>';
  }
  // freccia: deg e' la direzione DA cui arriva (vento, onda); la freccia indica dove va
  function compass(degFrom) {
    var arrow = nul(degFrom) ? '' : '<g transform="rotate(' + ((degFrom + 180) % 360) + ' 24 24)"><path d="M24 37V11M24 11l-6 7M24 11l6 7"/></g>';
    return '<svg class="compass" viewBox="0 0 48 48" width="52" height="52" aria-hidden="true"><circle cx="24" cy="24" r="21"/>' +
      '<text x="24" y="8.5" text-anchor="middle">N</text>' + arrow + '</svg>';
  }
  var TILE = {
    'Temperatura': ['🌡️', 'temp'], 'Pioggia': ['🌧️', 'rain'], 'Vento medio': ['💨', 'wind'], 'Raffiche': ['🌬️', 'wind'],
    'Neve nuova, 24 ore': ['❄️', 'snow'], 'Neve al suolo ora': ['⛄', 'snow'], 'Zero termico': ['🧊', 'snow'], 'Percepita minima': ['🥶', 'temp']
  };
  function tile(lab, val, sub, extra) {
    var t = TILE[lab] || ['', ''];
    return '<div class="tile ' + (t[1] ? 'tt-' + t[1] : '') + '"><div class="lab">' + (t[0] ? '<span class="em" aria-hidden="true">' + t[0] + '</span> ' : '') + lab + '</div><div class="val">' + val + '</div>' + (sub ? '<div class="sub2">' + sub + '</div>' : '') + (extra || '') + '</div>';
  }

  var BANDL = { day: 'Giorno', mattina: 'Mattina', pomeriggio: 'Pomeriggio', sera: 'Sera' };
  var BANDK = ['day', 'mattina', 'pomeriggio', 'sera'];

  function hoursOf(d, dayIdx, bandKey, nowI) {
    var day = d.days[dayIdx], B = (window.Hike && window.Hike.BANDS[bandKey]) || { from: 0, to: 24 };
    return d.hourly.filter(function (h, k) {
      return h.t.slice(0, 10) === day.date && h.hour >= B.from && h.hour < B.to && !(dayIdx === 0 && k < nowI);
    });
  }

  function periodHtml(d) {
    return '<section class="card period"><h2>Giorno e fascia</h2><div class="seg day-chips" id="pday">' +
      d.days.map(function (day, idx) {
        return '<button class="btn small" type="button" data-day="' + idx + '" aria-pressed="' + (idx === 0) + '">' + dayChipLabel(day.date, idx) + '</button>';
      }).join('') + '</div><div class="seg band-chips" id="pband">' +
      BANDK.map(function (k) { return '<button class="btn small" type="button" data-band="' + k + '" aria-pressed="' + (k === 'day') + '">' + BANDL[k] + '</button>'; }).join('') +
      '</div><div id="pbody"></div></section>';
  }

  function periodSummaryHtml(d, sel, nowI) {
    var hs = hoursOf(d, sel.day, sel.band, nowI);
    var label = dayChipLabel(d.days[sel.day].date, sel.day) + (sel.band === 'day' ? '' : ' · ' + BANDL[sel.band].toLowerCase());
    if (!hs.length) return '<p class="note">' + esc(label) + ': nessuna ora da mostrare (la fascia è già passata).</p>';
    function col(k) { return hs.map(function (h) { return h[k]; }).filter(function (x) { return !nul(x); }); }
    var tmin = Math.min.apply(null, col('tMin')), tmax = Math.max.apply(null, col('tMax'));
    var gust = Math.max.apply(null, col('gust')), wind = col('wind').reduce(function (a, b) { return a + b; }, 0) / Math.max(1, col('wind').length);
    var precip = col('precip').reduce(function (a, b) { return a + b; }, 0), pMax = Math.max.apply(null, col('pProb').concat([0]));
    var rainiest = hs.reduce(function (m, h) { return (h.precip || 0) > (m.precip || 0) ? h : m; }, hs[0]);
    var ch = (rainiest.precip || 0) >= 0.3 ? rainiest : hs[Math.floor(hs.length / 2)];
    var cond = C.condition(ch);
    return '<div class="pw">' + icon(cond.key, 34) + '<div><b>' + esc(cond.label) + '</b><span class="meta">' + esc(label) + ' · ore ' + pad(hs[0].hour) + '–' + pad(hs[hs.length - 1].hour + 1) + '</span></div></div>' +
      '<div class="tiles">' +
      tile('Temperatura', deg(tmin) + ' / ' + deg(tmax), '', rangeBar(tmin, tmax)) +
      tile('Pioggia', pct(pMax), mm(precip) + ' mm previsti', meter(pMax * 100, 100, undefined, undefined, 'rain')) +
      tile('Vento medio', r(wind) + ' <small>km/h</small>', '', meter(wind, 100, 25, 45)) +
      tile('Raffiche', r(gust) + ' <small>km/h</small>', gust >= 70 ? 'molto forti' : gust >= 45 ? 'forti' : 'nella norma', meter(gust, 100, 45, 70)) + '</div>';
  }

  function listHtml(items) {
    return '<ul class="gear">' + items.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>';
  }

  /* ---------- montagna: fattibilita e neve ---------- */
  function hikeBodyHtml(d, p, dayIdx, nowI, band) {
    var a = window.Hike ? safeAssessBand(d, p, dayIdx, nowI, band) : null;
    if (!a) return '<p class="note">Valutazione non disponibile.</p>';
    var out = '<div class="verdict v-' + a.level + '"><span class="vsym" aria-hidden="true">' + VSYM[a.level] + '</span><div><b>' + esc(a.title) + '</b>' +
      '<span class="meta">Luce ' + a.light + (a.mode === 'inverno' ? ' · valutazione invernale' : '') + '</span></div></div>';
    var top = a.reasons.slice(0, 3), more = a.reasons.slice(3);
    if (top.length) out += '<ul class="reasons">' + top.map(function (x) { return '<li class="sev' + x.sev + '">' + esc(x.text) + '</li>'; }).join('') + '</ul>';
    else out += '<p class="note">I modelli non segnalano problemi per questa fascia.</p>';
    if (more.length) {
      out += '<details class="more"><summary>Altri ' + more.length + (more.length === 1 ? ' motivo' : ' motivi') + '</summary><ul class="reasons">' +
        more.map(function (x) { return '<li class="sev' + x.sev + '">' + esc(x.text) + '</li>'; }).join('') + '</ul></details>';
    }
    if (a.window) out += '<p class="best"><b>Fascia migliore.</b> ' + esc(a.windowText) + '.</p>';
    if (a.mode === 'inverno') {
      out += '<p class="alert-line">Con neve o ghiaccio guarda il <button class="linkbtn" type="button" data-open="src">bollettino valanghe ufficiale</button> prima di uscire.</p>';
    }
    if (a.gearBase.length) {
      out += '<details class="more"><summary>Attrezzatura consigliata</summary><h3 class="sub-h">Sempre nello zaino</h3>' + listHtml(a.gearBase) +
        '<h3 class="sub-h">In più per queste condizioni</h3>' + (a.gear.length ? listHtml(a.gear) : '<p class="note">Nessun extra dal solo meteo.</p>') + '</details>';
    }
    return out + '<p class="note">Valutazione automatica solo sul meteo previsto: non conosce percorso, preparazione né stato di sentieri e neve. È un filtro, non un via libera.</p>';
  }
  function safeAssessBand(d, p, dayIdx, nowI, band) {
    try { return window.Hike.assess(d, p, dayIdx, nowI, band); } catch (e) { return null; }
  }

  function cm(m) { return nul(m) ? 'n.d.' : (m * 100 < 1 ? '0' : String(Math.round(m * 100))); }
  function cmSnow(x) { return nul(x) ? 'n.d.' : (x < 0.5 ? '0' : mm(x)); }

  function snowBodyHtml(d, i) {
    var s24 = C.summaryNext(d.hourly, i, 24), s72 = C.summaryNext(d.hourly, i, 72), h = d.hourly[i];
    var out = '<div class="tiles">' +
      tile('Neve nuova, 24 ore', cmSnow(s24.snowCm) + ' <small>cm</small>', '72 ore: ' + cmSnow(s72.snowCm) + ' cm') +
      tile('Neve al suolo ora', cm(h.depth) + ' <small>cm</small>', 'stima molto incerta', meter(nul(h.depth) ? null : h.depth * 100, 100, 5, 40, 'snow')) +
      tile('Zero termico', (nul(s24.frzMin) ? 'n.d.' : Math.round(s24.frzMin / 10) * 10) + ' <small>m</small>', 'quota minima, 24 h') +
      tile('Percepita minima', deg(s24.feelsMin), 'con il vento, 24 h') + '</div>' +
      '<div class="table-wrap snow-t"><table><thead><tr><th>Giorno</th><th>Neve cm</th><th>Suolo cm</th><th>Zero term. m</th><th>Raff. km/h</th></tr></thead><tbody>';
    d.days.forEach(function (day, idx) {
      out += '<tr><td>' + esc(dayChipLabel(day.date, idx)) + '</td><td>' + cmSnow(day.snowSum) + '</td><td>' + cm(day.depthMax) + '</td><td>' +
        (nul(day.frzMean) ? 'n.d.' : Math.round(day.frzMean / 10) * 10) + '</td><td>' + r(day.gust) + '</td></tr>';
    });
    return out + '</tbody></table></div><p class="note">Stime dei modelli (griglia di alcuni km): non vedono vento, esposizione e accumuli. ' +
      'Sono un indizio, non il bollettino: <button class="linkbtn" type="button" data-open="src">vedi le fonti ufficiali</button>.</p>';
  }

  /* ---------- mare ---------- */
  function seaPanelHtml(a, sea) {
    if (!sea || !sea.ok) return '<p class="note">Dati del mare non disponibili ora. Controlla la connessione e riprova.</p>';
    if (!a || a.empty) return '<p class="note">Nessuna ora di luce in questa fascia: scegli un altro momento.</p>';
    var st = a.stats, miss = !st.hasWaves;
    var out = '<div class="seagrid">' +
      '<div class="gauge g-wave"><div class="lab"><span class="em" aria-hidden="true">🌊</span> Onda</div><div class="val">' + (miss ? 'n.d.' : mm(st.wave) + ' <small>m</small>') + '</div>' +
      (miss ? '' : meter(st.wave, 2.5, 0.5, 1.2) + '<div class="sub2">' + (nul(st.wdir) ? '' : 'da ' + window.Sea.dirName(st.wdir) + ' · ') + (nul(st.per) ? '' : 'periodo ' + r(st.per) + ' s') + '</div>') + '</div>' +
      '<div class="gauge g-wind"><div class="lab"><span class="em" aria-hidden="true">💨</span> Vento</div><div class="gv">' + compass(st.dir) + '<div><div class="val">' + r(st.wind) + ' <small>km/h</small></div>' +
      '<div class="sub2">' + (nul(st.dir) ? '' : 'da ' + window.Sea.dirName(st.dir) + ' · ') + 'raffiche ' + r(st.gust) + '</div></div></div>' + meter(st.gust, 100, 28, 45) + '</div>' +
      '<div class="gauge g-temp"><div class="lab"><span class="em" aria-hidden="true">🌡️</span> Acqua</div><div class="val">' + (nul(st.sst) ? 'n.d.' : r(st.sst) + ' <small>°C</small>') + '</div>' +
      (nul(st.sst) ? '' : meter(st.sst, 30, undefined, undefined, 'warm') + '<div class="sub2">' + esc(window.Sea.wetsuit(st.sst) || 'senza muta') + '</div>') + '</div></div>';
    if (miss) out += '<p class="note">Onde non disponibili per questo punto: il modello potrebbe considerarlo terra. Prova un punto più al largo, con le coordinate.</p>';
    if (st.offshore) out += '<p class="alert-line">Vento da terra: sembra calmo vicino a riva ma spinge al largo.</p>';
    return out;
  }

  var ACT_EMO = { nuoto: '🏊', canoa: '🛶', snorkeling: '🐠', sub: '🤿', vela: '⛵', windsurf: '🏄' };
  function seaActsHtml(a) {
    if (!a) return '<p class="note">Valutazione non disponibile.</p>';
    if (a.empty) return '<p class="note">Nessuna ora di luce in questa fascia (o già passata): scegli un altro momento.</p>';
    var out = '<div class="acts">' + a.activities.map(function (x) {
      var body = (x.reasons.length ? '<ul class="reasons">' + x.reasons.map(function (r2) { return '<li class="sev' + r2.sev + '">' + esc(r2.text) + '</li>'; }).join('') + '</ul>'
        : '<p class="note">Nessun problema dal meteo e dal mare.</p>') +
        (x.tips.length ? '<h3 class="sub-h">Consigli</h3>' + listHtml(x.tips) : '') + (x.note ? '<p class="note">' + esc(x.note) + '</p>' : '');
      return '<details class="act v-' + x.level + '"><summary><span class="vsym" aria-hidden="true">' + VSYM[x.level] + '</span><span class="em" aria-hidden="true">' + (ACT_EMO[x.key] || '') + '</span><b>' + esc(x.label) + '</b>' +
        '<span class="act-t">' + esc(x.title) + '</span></summary><div class="act-b">' + body + '</div></details>';
    }).join('') + '</div>';
    if (a.window) out += '<p class="best"><b>Momento più calmo.</b> Tra le ' + pad(a.window.from) + ':00 e le ' + pad(a.window.to) + ':00' +
      (a.window.good ? '' : ' (nessuna fascia davvero tranquilla)') + ': raffiche fino a ' + r(a.window.gust) + ' km/h' +
      (nul(a.window.wave) ? '' : ', onda fino a ' + mm(a.window.wave) + ' m') + '.</p>';
    return out + '<p class="note">Soglie indicative e prudenti. Non considerano visibilità sott’acqua, correnti locali, meduse, qualità dell’acqua e divieti di balneazione: ' +
      'dove c’è un bagnino segui le sue bandiere.</p>';
  }

  function waveBarsHtml(a) {
    if (!a || a.empty || !a.stats.hasWaves) return '<p class="note">Altezza dell’onda non disponibile per questa fascia.</p>';
    var hs = a.stats.hours, top = Math.max(1, Math.max.apply(null, hs.map(function (x) { return nul(x.s.wave) ? 0 : x.s.wave; })));
    return '<div class="wbars" role="img" aria-label="Altezza dell’onda ora per ora">' + hs.map(function (x) {
      var w = nul(x.s.wave) ? 0 : x.s.wave, cls = w >= 1.2 ? 'red' : w >= 0.5 ? 'yel' : 'ok';
      return '<div class="wb"><span class="v">' + (x.h.hour % 3 === 0 ? mm(w) : '') + '</span><i class="' + cls + '" style="height:' + Math.max(3, w / top * 100) + '%"></i>' +
        '<span class="h">' + (x.h.hour % 3 === 0 ? pad(x.h.hour) : '') + '</span></div>';
    }).join('') + '</div><p class="note">Altezza dell’onda in metri, ora per ora. Verde: calmo · giallo: mosso (da 0,5 m) · rosso: molto mosso (da 1,2 m).</p>';
  }

  function sourcesHtml(kind, hasSearch) {
    return '<p class="note" style="margin-top:0">Dati meteo: <a href="https://open-meteo.com/" rel="noopener">Open-Meteo.com</a> (licenza CC BY 4.0) con i modelli ' +
      'ICON-2I (ItaliaMeteo-ARPAE), ECMWF, DWD ICON, Météo-France e NOAA GFS. La previsione combinata è calcolata da questo sito.' +
      (kind === 'mare' ? ' Onde e temperatura del mare: Open-Meteo Marine.' : '') +
      (hasSearch ? ' Ricerca luoghi: © contributori di OpenStreetMap.' : '') + '</p>';
  }

  function officialHtml() {
    return '<div class="official"><h3>Neve e valanghe: fonti ufficiali</h3>' +
      '<p>Il bollettino valanghe lo emettono le autorità: questo sito <b>non lo calcola né lo riporta</b>. Con neve al suolo guardalo prima di uscire.</p>' +
      '<ul class="links"><li><a class="btn small" href="https://meteomont.carabinieri.it/" rel="noopener" target="_blank">Meteomont (Carabinieri)</a></li>' +
      '<li><a class="btn small" href="https://aineva.it/" rel="noopener" target="_blank">AINEVA, bollettini e scala di pericolo</a></li></ul>' +
      '<p class="note">Il pericolo valanghe va da 1 (debole) a 5 (molto forte). Controlla che il bollettino copra la tua zona: per Marche e Sibillini ' +
      'chiedi conferma a Protezione civile regionale, CAI, rifugi o guide alpine.</p></div>';
  }
  function seaLinksHtml() {
    return '<div class="official"><h3>Mare: fonti ufficiali</h3><p>Prima di uscire controlla bollettino e avvisi marittimi locali.</p>' +
      '<ul class="links"><li><a class="btn small" href="https://www.meteoam.it/" rel="noopener" target="_blank">Aeronautica Militare</a></li>' +
      '<li><a class="btn small" href="https://www.guardiacostiera.gov.it/" rel="noopener" target="_blank">Guardia Costiera</a></li></ul>' +
      '<p class="note">I dati delle onde sono di modello (griglia di alcuni km): vicino a riva, nei porti e nelle baie possono differire dalla realtà. ' +
      'Non prevedono visibilità sott’acqua, correnti locali, meduse né qualità dell’acqua.</p></div>';
  }

  function dayChipLabel(date, idx) {
    if (idx === 0) return 'Oggi';
    if (idx === 1) return 'Domani';
    return cap(C.dayShort(date));
  }

  // Tabella ora per ora di un giorno (le ore passate sono attenuate, l'ora attuale evidenziata).
  function hourlyTableHtml(d, dayIdx, nowI, bandKey) {
    var day = d.days[dayIdx], rows = '', B = (window.Hike && window.Hike.BANDS[bandKey]) || { from: 0, to: 24 };
    d.hourly.forEach(function (h, k) {
      if (h.t.slice(0, 10) !== day.date || h.hour < B.from || h.hour >= B.to) return;
      var c = C.condition(h);
      var cls = k < nowI ? 'past' : (k === nowI ? 'cur' : '');
      rows += '<tr class="' + cls + '"><td>' + pad(h.hour) + ':00</td><td>' + icon(c.key, 22) + '</td>' +
        '<td class="t">' + deg(h.temp) + '</td>' +
        '<td class="rr">' + pct(h.pProb) + (h.precip >= 0.2 ? '<small>' + mm(h.precip) + ' mm</small>' : '') + '</td>' +
        '<td>' + r(h.wind) + '</td><td class="ww">' + r(h.gust) + '</td></tr>';
    });
    var sum = '<p class="note" style="margin:0 0 6px">' + esc(day.cond.label) + ' · max ' + deg(day.tMax) + ', min ' + deg(day.tMin) +
      ' · raffiche fino a ' + r(day.gust) + ' km/h · pioggia ' + pct(day.pDay) + '</p>';
    var late = dayIdx >= 3
      ? '<p class="note">Oltre il terzo giorno il dettaglio orario è solo indicativo: restano i modelli globali, che divergono di più.</p>' : '';
    if (!rows) return sum + '<p class="note">Nessuna ora in questa fascia.</p>';
    return sum + '<div class="table-wrap"><table class="hourly-table"><thead><tr><th>Ora</th><th><span class="sr">Meteo</span></th>' +
      '<th>Temp.</th><th>Pioggia</th><th>Vento</th><th>Raffiche</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<p class="note">Vento e raffiche in km/h. Pioggia: probabilità e millimetri previsti nell’ora.</p>' + late;
  }

  function fillDetail(p, d, sea) {
    var i = C.nowIndex(d.parsed.times, C.nowKey());
    var h = d.hourly[i], cond = C.condition(h);
    var s24 = C.summaryNext(d.hourly, i, 24), s6 = C.summaryNext(d.hourly, i, 6);
    var kind = p.group === 'mare' ? 'mare' : ((p.group === 'poi' || p.ele >= 800) ? 'monte' : 'gen');
    var sel = { day: 0, band: 'day' };
    var meta = [];
    if (typeof p.ele === 'number') meta.push(p.ele + ' m');
    else if (kind === 'monte' && d.parsed && typeof d.parsed.elevation === 'number') meta.push('quota circa ' + Math.round(d.parsed.elevation) + ' m (dato del modello)');
    if (p.note) meta.push(esc(p.note));
    var row = (sea && sea.map && sea.map[h.t]) || {};

    var html = '<div class="title-row"><a class="btn back" href="' + (BACK[p.group] || '#poi') + '">' + svg(UI.back, 22) + 'Indietro</a>' +
      '<h2 class="page">' + esc(p.name) + '</h2></div>';
    if (meta.length) html += '<p class="meta" style="margin-top:-6px">' + meta.join(' · ') + '</p>';
    if (p.approx) html += '<p class="approx">Posizione indicativa: i valori si riferiscono a un punto vicino. Per precisione cerca il luogo esatto con la ricerca.</p>';

    html += '<section class="card hero-card hc-' + cond.key + '"><div class="hero"><div><div class="big">' + deg(h.temp) + '</div><div class="cond">' + esc(cond.label) + '</div>' +
      '<div class="meta">' + (kind === 'mare'
        ? 'Acqua ' + (nul(row.sst) ? '–' : r(row.sst) + ' °C') + ' · onda ' + (nul(row.wave) ? '–' : mm(row.wave) + ' m')
        : 'Min ' + deg(s24.tMin) + ' · max ' + deg(s24.tMax) + ' nelle prossime 24 h') + '</div></div>' + icon(cond.key, 64) + '</div>' +
      '<div class="nowline"><span>Vento <b>' + r(h.wind) + '</b> km/h</span><span>Raffiche <b>' + r(h.gust) + '</b></span><span>Pioggia 6 h <b>' + pct(s6.pMax) + '</b></span></div>';
    var al = C.alerts(s24).slice(0, 3);
    if (al.length) html += '<div class="chips" style="margin-top:10px">' + chipsHtml(al) + '</div>';
    html += '</section>';

    html += periodHtml(d);

    var hourBody = stripHtml(d, i) + '<div id="htable"></div>';
    var common = acc('grafici', 'Grafici 72 ore', 'vento, temperatura, pioggia', inner(chartsHtml(d, i)), false) +
      acc('giorni', 'Giorni e tendenza', 'prossimi 7 giorni', inner(daysHtml(d)) + inner(textHtml(d)), false);
    var fonti = '';
    if (kind === 'monte') fonti += officialHtml();
    if (kind === 'mare') fonti += seaLinksHtml();
    fonti += '<h3 class="sub-h">Confronto tra modelli</h3>' + inner(modelsHtml(d, i, s24)) + sourcesHtml(kind, !!p.custom) +
      '<h3 class="sub-h">' + (p.custom ? 'Località aggiunta da te' : 'Elenco') + '</h3>' +
      '<button class="btn small" id="rm" type="button">Rimuovi dall’elenco</button>' +
      (p.custom ? '' : '<p class="note">Potrai ripristinarla da “Modifica” nell’elenco.</p>');

    if (kind === 'monte') {
      html += acc('fatt', 'Fattibilità escursione', 'giudizio e attrezzatura', '<div id="vbody"></div>', true) +
        acc('neve', 'Neve', 'stima del modello', snowBodyHtml(d, i), false);
    } else if (kind === 'mare') {
      html += acc('mare', 'Mare e vento', 'onda, vento, acqua', '<div id="seapanel"></div>', true) +
        acc('att', 'Attività in mare', 'nuoto, canoa, vela…', '<div id="vbody"></div>', true) +
        acc('onde', 'Onde ora per ora', '', '<div id="wbars"></div>', false);
    }
    html += acc('ore', 'Ora per ora', 'tabella e prossime ore', hourBody, kind === 'gen') + common + acc('src', 'Fonti e note', 'fonti dei dati, modelli', fonti, false);
    view.innerHTML = html;

    function $(id) { return document.getElementById(id); }
    function paint() {
      $('pbody').innerHTML = periodSummaryHtml(d, sel, i);
      $('htable').innerHTML = hourlyTableHtml(d, sel.day, i, sel.band);
      if (kind === 'monte') $('vbody').innerHTML = hikeBodyHtml(d, p, sel.day, i, sel.band);
      if (kind === 'mare') {
        var a = safeSea(d, sea, p, sel.day, i, sel.band);
        $('seapanel').innerHTML = seaPanelHtml(a, sea);
        $('vbody').innerHTML = seaActsHtml(a);
        $('wbars').innerHTML = waveBarsHtml(a);
      }
      view.querySelectorAll('[data-day]').forEach(function (b) { b.setAttribute('aria-pressed', String(+b.getAttribute('data-day') === sel.day)); });
      view.querySelectorAll('[data-band]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-band') === sel.band)); });
    }
    paint();
    $('pday').addEventListener('click', function (e) {
      var b = e.target.closest('[data-day]');
      if (b) { sel.day = +b.getAttribute('data-day'); paint(); }
    });
    $('pband').addEventListener('click', function (e) {
      var b = e.target.closest('[data-band]');
      if (b) { sel.band = b.getAttribute('data-band'); paint(); }
    });
    view.onclick = function (e) {
      var b = e.target.closest('[data-open]');
      if (b) openAcc(b.getAttribute('data-open'));
    };

    var rm = $('rm');
    if (rm) {
      var armed = false;
      rm.addEventListener('click', function () {
        if (!armed) { armed = true; rm.textContent = 'Tocca ancora per confermare'; rm.classList.add('primary'); return; }
        removePlace(p);
        location.hash = BACK[p.group] || '#poi';
      });
    }
  }

  function renderDetail(id) {
    var p = findPlace(id);
    if (!p) { location.replace('#poi'); return; }
    var my = ++token;
    setTab(TABOF[p.group] || 'poi');
    view.innerHTML = '<div class="title-row"><a class="btn back" href="' + (BACK[p.group] || '#poi') + '">' + svg(UI.back, 22) + 'Indietro</a><h2 class="page">' + esc(p.name) + '</h2></div>' +
      '<section class="card"><div class="skel w60"></div><div class="skel w40" style="margin-top:10px"></div></section>';
    var seaP = p.group === 'mare' ? loadSea(p) : Promise.resolve(null);
    Promise.all([loadPlace(p), seaP]).then(function (rs) {
      if (my !== token) return;
      fillDetail(p, rs[0], rs[1]);
      setUpdated([rs[0]]);
    }).catch(function () {
      if (my === token) showError(ERR_NET);
    });
  }

  /* ---------- radar e mappe ---------- */
  var AREAS = {
    marche: { label: 'Marche', lat: 43.1, lon: 13.3, z: 8 },
    sibillini: { label: 'Sibillini', lat: 42.88, lon: 13.27, z: 10 },
    italia: { label: 'Italia', lat: 42.2, lon: 12.6, z: 5 }
  };
  var OVS = [['radar', 'Radar adesso'], ['rain', 'Pioggia prevista'], ['wind', 'Vento'], ['gust', 'Raffiche'], ['temp', 'Temperatura']];
  var radarState = lsGet('meteo.radar') || { ov: 'radar', area: 'marche' };
  if (!AREAS[radarState.area]) radarState.area = 'marche';

  function windyUrl() {
    var a = AREAS[radarState.area];
    return 'https://embed.windy.com/embed2.html?lat=' + a.lat + '&lon=' + a.lon + '&zoom=' + a.z + '&level=surface&overlay=' + radarState.ov +
      '&menu=&message=true&marker=&calendar=now&pressure=&type=map&location=coordinates&detail=&metricWind=km%2Fh&metricTemp=%C2%B0C&radarRange=-1';
  }

  function renderRadar() {
    ++token;
    updatedEl.textContent = 'Mappe in tempo reale (Windy)';
    var a = AREAS[radarState.area];
    var html = '<div class="title-row"><a class="btn back" href="#poi">' + svg(UI.back, 22) + 'Indietro</a><h2 class="page">Radar e mappe</h2></div><section class="card"><div class="seg" id="ov">' +
      OVS.map(function (o) { return '<button class="btn small" type="button" data-ov="' + o[0] + '" aria-pressed="' + (radarState.ov === o[0]) + '">' + o[1] + '</button>'; }).join('') +
      '</div><div class="seg" id="area" style="margin:8px 0 12px">' +
      Object.keys(AREAS).map(function (k) { return '<button class="btn small" type="button" data-area="' + k + '" aria-pressed="' + (radarState.area === k) + '">' + AREAS[k].label + '</button>'; }).join('') +
      '</div><iframe class="map-frame" id="map" title="Mappa meteo Windy" loading="lazy" allowfullscreen src="' + windyUrl() + '"></iframe>' +
      '<p class="note"><b>Radar adesso</b> mostra le precipitazioni in corso. <b>Pioggia prevista</b> mostra l’evoluzione delle prossime ore: usa la barra del tempo in basso nella mappa.</p></section>' +
      '<section class="card"><h2>Altre fonti</h2><div class="links">' +
      '<a class="btn" href="https://www.meteoam.it/" target="_blank" rel="noopener">Aeronautica Militare</a>' +
      '<a class="btn" href="https://www.3bmeteo.com/meteo/marche" target="_blank" rel="noopener">3B Meteo Marche</a>' +
      '<a class="btn" href="https://www.windy.com/?radar,' + a.lat + ',' + a.lon + ',' + a.z + '" target="_blank" rel="noopener">Windy completo</a></div></section>' + footHtml();
    view.innerHTML = html;
    var map = document.getElementById('map');
    function sync() {
      lsSet('meteo.radar', radarState);
      document.querySelectorAll('[data-ov]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-ov') === radarState.ov)); });
      document.querySelectorAll('[data-area]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-area') === radarState.area)); });
      map.src = windyUrl();
    }
    document.getElementById('ov').addEventListener('click', function (e) {
      var b = e.target.closest('[data-ov]'); if (!b) return;
      radarState.ov = b.getAttribute('data-ov'); sync();
    });
    document.getElementById('area').addEventListener('click', function (e) {
      var b = e.target.closest('[data-area]'); if (!b) return;
      radarState.area = b.getAttribute('data-area'); sync();
    });
  }

  /* ---------- navigazione ---------- */
  var TABS = { mondo: ['Mondo', 'globe'], poi: ['Montagna', 'mountain'], mare: ['Mare', 'wave'] };
  function buildTabs() {
    document.querySelectorAll('#tabs a').forEach(function (a) {
      var t = a.getAttribute('data-tab');
      a.innerHTML = uiIcon(TABS[t][1]) + '<span>' + TABS[t][0] + '</span>';
    });
  }
  function setTab(t) {
    document.querySelectorAll('#tabs a').forEach(function (a) {
      if (a.getAttribute('data-tab') === t) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
  }

  function route(keepScroll) {
    var h = location.hash.replace(/^#/, '');
    if (keepScroll !== true) window.scrollTo(0, 0);
    lastRender = Date.now();
    if (h.indexOf('p-') === 0) { renderDetail(h.slice(2)); return; }
    if (h === 'marche' || h === 'italia') { location.replace('#mondo'); return; }
    if (h === 'radar') { setTab(null); renderRadar(); return; }
    if (!TABS[h]) h = 'mondo';
    setTab(h);
    renderOverview(h);
  }

  window.addEventListener('hashchange', function () { route(); });
  refreshBtn.addEventListener('click', function () {
    mem = {}; seaMem = {};
    refreshBtn.classList.add('spin');
    setTimeout(function () { refreshBtn.classList.remove('spin'); }, 1200);
    route(true);
  });
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && Date.now() - lastRender > 30 * 60 * 1000 && location.hash !== '#radar') { mem = {}; seaMem = {}; route(true); }
  });

  // tema: chiaro di default (come la preview), scuro solo se lo scegli tu
  var themeBtn = document.getElementById('theme');
  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('meteo.theme', t); } catch (e) { /* senza memoria: vale per questa visita */ }
  }
  themeBtn.addEventListener('click', function () {
    applyTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
  });

  buildTabs();
  route();

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').catch(function () { /* il sito funziona anche senza */ });
  }
})();
