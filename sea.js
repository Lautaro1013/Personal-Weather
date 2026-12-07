/* Meteo Marche - mare: dati marini e valutazione delle attivita (funzioni pure).
 * Le soglie sono indicative e prudenti. Non conoscono visibilita sott'acqua, correnti locali, medusa,
 * qualita dell'acqua ne divieti di balneazione: servono sempre il buon senso e le indicazioni locali. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./meteo-core.js'), require('./hike.js'));
  else root.Sea = factory(root.MeteoCore, root.Hike);
})(typeof self !== 'undefined' ? self : this, function (C, H) {
  'use strict';

  var MARINE = ['wave_height', 'wave_direction', 'wave_period', 'swell_wave_height', 'swell_wave_period', 'swell_wave_direction',
    'sea_surface_temperature', 'ocean_current_velocity'];

  function nn(x) { return x !== null && x !== undefined && !isNaN(x); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function clean(a) { return a.filter(nn); }
  function mx(a) { a = clean(a); return a.length ? Math.max.apply(null, a) : null; }
  function mn(a) { a = clean(a); return a.length ? Math.min.apply(null, a) : null; }
  function avg(a) { a = clean(a); return a.length ? a.reduce(function (s, x) { return s + x; }, 0) / a.length : null; }
  function r0(x) { return String(Math.round(x)).replace('-', '−'); }
  function m1(x) { return (Math.round(x * 10) / 10).toFixed(1).replace('.', ','); }

  function marineUrl(p) {
    return 'https://marine-api.open-meteo.com/v1/marine?latitude=' + p.lat + '&longitude=' + p.lon +
      '&hourly=' + MARINE.join(',') + '&forecast_days=7&timezone=Europe%2FRome';
  }
  function windUrl(p) {
    return 'https://api.open-meteo.com/v1/forecast?latitude=' + p.lat + '&longitude=' + p.lon +
      '&hourly=wind_direction_10m,uv_index&forecast_days=7&timezone=Europe%2FRome';
  }

  // Unisce le due risposte in una mappa per ora ('YYYY-MM-DDTHH:00'). Ognuna puo mancare.
  function parse(marine, wind) {
    var map = {}, waves = false;
    function row(t) { return map[t] || (map[t] = {}); }
    if (marine && marine.hourly && marine.hourly.time) {
      var h = marine.hourly;
      h.time.forEach(function (t, i) {
        var o = row(t);
        o.wave = nn(h.wave_height && h.wave_height[i]) ? h.wave_height[i] : null;
        o.wdir = nn(h.wave_direction && h.wave_direction[i]) ? h.wave_direction[i] : null;
        o.wper = nn(h.wave_period && h.wave_period[i]) ? h.wave_period[i] : null;
        o.swell = nn(h.swell_wave_height && h.swell_wave_height[i]) ? h.swell_wave_height[i] : null;
        o.sst = nn(h.sea_surface_temperature && h.sea_surface_temperature[i]) ? h.sea_surface_temperature[i] : null;
        o.cur = nn(h.ocean_current_velocity && h.ocean_current_velocity[i]) ? h.ocean_current_velocity[i] : null;
        if (o.wave !== null) waves = true;
      });
    }
    if (wind && wind.hourly && wind.hourly.time) {
      var w = wind.hourly;
      w.time.forEach(function (t, i) {
        var o = row(t);
        o.dir = nn(w.wind_direction_10m && w.wind_direction_10m[i]) ? w.wind_direction_10m[i] : null;
        o.uv = nn(w.uv_index && w.uv_index[i]) ? w.uv_index[i] : null;
      });
    }
    return { map: map, hasWaves: waves };
  }

  // Media di direzioni (gradi) tenendo conto che 359 e 1 sono vicini.
  function circMean(degs) {
    degs = clean(degs);
    if (!degs.length) return null;
    var sx = 0, sy = 0;
    degs.forEach(function (d) { sx += Math.cos(d * Math.PI / 180); sy += Math.sin(d * Math.PI / 180); });
    if (Math.abs(sx) < 1e-9 && Math.abs(sy) < 1e-9) return null;
    return (Math.atan2(sy, sx) * 180 / Math.PI + 360) % 360;
  }
  var NAMES = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
  function dirName(deg) { return nn(deg) ? NAMES[Math.round(deg / 45) % 8] : ''; }
  function angDiff(a, b) { var d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; }

  function wetsuit(sst) {
    if (!nn(sst)) return null;
    if (sst < 12) return 'Muta stagna o muta da 7 mm';
    if (sst < 16) return 'Muta da 5 mm';
    if (sst < 20) return 'Muta da 3 mm';
    return null;
  }

  // Raccoglie le grandezze della fascia scelta.
  function windowStats(d, sea, place, dayIdx, nowI, bandKey) {
    var day = d.days[dayIdx];
    if (!day) return null;
    var band = H.BANDS[bandKey] || H.BANDS.day;
    var sun = C.sunTimes(place.lat, place.lon, day.date);
    var rise = nn(sun.rise) ? sun.rise : 6, set = nn(sun.set) ? sun.set : 19;
    var from = Math.max(Math.floor(rise), band.from), to = Math.min(Math.ceil(set), band.to);
    var hs = [];
    d.hourly.forEach(function (h, k) {
      if (h.t.slice(0, 10) !== day.date || h.hour < from || h.hour >= to) return;
      if (dayIdx === 0 && nn(nowI) && k < nowI) return;
      var s = (sea && sea.map && sea.map[h.t]) || {};
      hs.push({ h: h, s: s });
    });
    var light = H.hm(rise) + '–' + H.hm(set);
    if (!hs.length) return { empty: true, light: light, hours: [] };
    var wind = avg(hs.map(function (x) { return x.h.wind; }));
    var dir = circMean(hs.map(function (x) { return x.s.dir; }));
    var out = {
      empty: false, light: light, hours: hs, from: hs[0].h.hour, to: hs[hs.length - 1].h.hour + 1,
      wind: wind, gust: mx(hs.map(function (x) { return x.h.gust; })), dir: dir,
      wave: mx(hs.map(function (x) { return x.s.wave; })), waveMean: avg(hs.map(function (x) { return x.s.wave; })),
      per: avg(hs.map(function (x) { return x.s.wper; })), wdir: circMean(hs.map(function (x) { return x.s.wdir; })),
      swell: mx(hs.map(function (x) { return x.s.swell; })),
      sst: avg(hs.map(function (x) { return x.s.sst; })), cur: mx(hs.map(function (x) { return x.s.cur; })),
      airMin: mn(hs.map(function (x) { return x.h.temp; })), airMax: mx(hs.map(function (x) { return x.h.temp; })),
      precip: clean(hs.map(function (x) { return x.h.precip || 0; })).reduce(function (s, v) { return s + v; }, 0),
      pMax: mx(hs.map(function (x) { return x.h.pProb; })) || 0,
      uv: mx(hs.map(function (x) { return x.s.uv; })),
      storm: hs.some(function (x) { return x.h.storm; }),
      cond: day.cond
    };
    out.hasWaves = nn(out.wave);
    out.offshore = false; out.onshore = false;
    if (nn(dir) && nn(place.facing) && nn(wind)) {
      if (angDiff(dir, (place.facing + 180) % 360) <= 50) out.offshore = true;
      else if (angDiff(dir, place.facing) <= 50) out.onshore = true;
    }
    return out;
  }

  function hourScore(x) {
    var h = x.h, s = x.s;
    return (h.gust || 0) / 25 + (nn(s.wave) ? s.wave / 0.4 : 0) + (h.storm ? 4 : 0) + ((h.precip || 0) >= 0.3 ? 1 : 0);
  }
  function calmestWindow(st) {
    var hs = st.hours, L = Math.min(3, hs.length), best = null, i, k;
    if (hs.length < 2) return null;
    for (i = 0; i + L <= hs.length; i++) {
      var sc = 0;
      for (k = i; k < i + L; k++) sc += hourScore(hs[k]);
      if (!best || sc < best.score) best = { i: i, score: sc };
    }
    var blk = hs.slice(best.i, best.i + L);
    return {
      from: blk[0].h.hour, to: blk[L - 1].h.hour + 1,
      gust: mx(blk.map(function (x) { return x.h.gust; })), wave: mx(blk.map(function (x) { return x.s.wave; })),
      good: best.score / L < 1.6
    };
  }

  // Valutazione generica: regole = elenco di {sev, text} gia calcolato; extra puo forzare il livello grigio.
  function verdict(rules, opts) {
    opts = opts || {};
    var sev = rules.reduce(function (m, x) { return Math.max(m, x.sev); }, 0);
    var level = sev >= 2 ? 'red' : sev === 1 ? 'yellow' : (opts.grey ? 'grey' : 'green');
    if (level === 'green' && opts.cap) level = 'yellow';
    var title = level === 'red' ? 'Sconsigliato' : level === 'yellow' ? 'Con cautela' : level === 'grey' ? (opts.greyTitle || 'Poco adatto') : (opts.okTitle || 'Adatto');
    return { level: level, title: title, reasons: rules.slice().sort(function (a, b) { return b.sev - a.sev; }) };
  }

  var ACTIVITIES = [
    { key: 'nuoto', label: 'Nuoto' },
    { key: 'canoa', label: 'Canoa e SUP' },
    { key: 'snorkeling', label: 'Snorkeling' },
    { key: 'sub', label: 'Immersioni' },
    { key: 'vela', label: 'Barca a vela' },
    { key: 'windsurf', label: 'Windsurf e kite' }
  ];

  function assess(d, sea, place, dayIdx, nowI, bandKey) {
    var st = windowStats(d, sea, place, dayIdx, nowI, bandKey);
    if (!st) return null;
    if (st.empty) {
      return { empty: true, light: st.light, activities: [], stats: st, window: null };
    }
    var waveKnown = st.hasWaves;
    var cold = wetsuit(st.sst);
    var acts = [];

    function base(rules, waveRed, waveYel, gustRed, gustYel) {
      if (waveKnown) {
        if (st.wave >= waveRed) rules.push({ sev: 2, text: 'Onda alta: fino a ' + m1(st.wave) + ' m' });
        else if (st.wave >= waveYel) rules.push({ sev: 1, text: 'Mare mosso: onda fino a ' + m1(st.wave) + ' m' });
      }
      if (st.gust >= gustRed) rules.push({ sev: 2, text: 'Raffiche forti: fino a ' + r0(st.gust) + ' km/h' });
      else if (st.gust >= gustYel) rules.push({ sev: 1, text: 'Vento rafficato: fino a ' + r0(st.gust) + ' km/h' });
      if (st.storm) rules.push({ sev: 2, text: 'Temporali previsti: fuori dall’acqua' });
    }
    function offshoreRule(rules, yel, red, what) {
      if (st.offshore && st.wind >= red) rules.push({ sev: 2, text: 'Vento da terra (' + r0(st.wind) + ' km/h): ' + what });
      else if (st.offshore && st.wind >= yel) rules.push({ sev: 1, text: 'Vento da terra: ' + what });
    }
    function coldRule(rules, yel, red, txt) {
      if (!nn(st.sst)) return;
      if (st.sst < red) rules.push({ sev: 2, text: 'Acqua gelida: ' + r0(st.sst) + ' °C' });
      else if (st.sst < yel) rules.push({ sev: 1, text: 'Acqua fredda (' + r0(st.sst) + ' °C): ' + txt });
    }
    function curRule(rules, lim) {
      if (nn(st.cur) && st.cur >= lim) rules.push({ sev: 1, text: 'Corrente stimata ' + m1(st.cur) + ' km/h: attenzione' });
    }
    function add(key, v, tips, note) {
      var a = ACTIVITIES.filter(function (x) { return x.key === key; })[0];
      acts.push({ key: key, label: a.label, level: v.level, title: v.title, reasons: v.reasons, tips: tips.filter(Boolean), note: note || '' });
    }
    var unknownRule = waveKnown ? [] : [{ sev: 0, text: 'Altezza dell’onda non disponibile per questo punto: giudizio basato sul vento' }];

    // nuoto
    var r = unknownRule.slice();
    base(r, 1.0, 0.5, 45, 28);
    offshoreRule(r, 15, 25, 'ti spinge al largo, resta vicino a riva');
    coldRule(r, 17, 12, 'valuta la muta');
    add('nuoto', verdict(r, { cap: !waveKnown }),
      ['Nuota in zone con bagnino e vicino a riva', cold && st.sst < 17 ? cold : ''].concat(st.uv >= 6 ? ['Protezione solare alta (UV ' + r0(st.uv) + ')'] : []));

    // canoa e SUP
    r = unknownRule.slice();
    base(r, 0.6, 0.3, 30, 20);
    offshoreRule(r, 12, 25, 'rischio di essere spinti al largo');
    coldRule(r, 14, 8, 'una caduta in acqua pesa');
    curRule(r, 2.5);
    add('canoa', verdict(r, { cap: !waveKnown }),
      ['Giubbotto di salvataggio sempre', 'Resta vicino a riva e avvisa qualcuno del percorso', cold && st.sst < 16 ? cold : '']);

    // snorkeling
    r = unknownRule.slice();
    base(r, 0.5, 0.25, 30, 20);
    offshoreRule(r, 12, 20, 'rischio di essere trascinati al largo');
    coldRule(r, 14, 10, 'serve la muta');
    curRule(r, 2);
    add('snorkeling', verdict(r, { cap: !waveKnown }),
      ['Boa di segnalazione e mai da soli', cold && st.sst < 20 ? cold : ''],
      'La visibilit\u00e0 sott\u2019acqua non \u00e8 prevista: guarda l\u2019acqua dalla riva prima di entrare.');

    // immersioni
    r = unknownRule.slice();
    base(r, 0.8, 0.5, 35, 25);
    coldRule(r, 14, 8, 'muta stagna consigliata');
    curRule(r, 2);
    add('sub', verdict(r, { cap: !waveKnown, okTitle: 'Meteo favorevole' }),
      ['Immergiti in coppia, con boa e con il diving o una guida', st.sst < 20 && cold ? cold : ''],
      'Giudizio solo sul meteo e sul mare in superficie. Visibilità, correnti e profondità non sono previste: decide chi guida l’immersione.');

    // barca a vela
    r = unknownRule.slice();
    if (st.gust >= 55) r.push({ sev: 2, text: 'Raffiche fino a ' + r0(st.gust) + ' km/h: troppo forte per uscire' });
    else if (st.gust >= 40) r.push({ sev: 1, text: 'Raffiche fino a ' + r0(st.gust) + ' km/h: riduci la tela' });
    else if (st.wind >= 30) r.push({ sev: 1, text: 'Vento sostenuto (' + r0(st.wind) + ' km/h): attenzione' });
    if (waveKnown) {
      if (st.wave >= 2) r.push({ sev: 2, text: 'Onda alta: fino a ' + m1(st.wave) + ' m' });
      else if (st.wave >= 1.2) r.push({ sev: 1, text: 'Mare mosso: onda fino a ' + m1(st.wave) + ' m' });
    }
    if (st.storm) r.push({ sev: 2, text: 'Temporali previsti: resta in porto' });
    var low = st.wind < 8 && st.gust < 18;
    if (low) r.push({ sev: 0, text: 'Poco vento (' + r0(st.wind) + ' km/h): si va a motore' });
    add('vela', verdict(r, { grey: low, greyTitle: 'Poco vento', cap: false }),
      ['Giubbotti per tutti e radio o telefono carico', 'Controlla il bollettino marittimo prima di uscire']);

    // windsurf e kite
    r = unknownRule.slice();
    var lowW = st.wind < 12;
    if (lowW) r.push({ sev: 0, text: 'Vento debole (' + r0(st.wind) + ' km/h): non si plana' });
    else if (st.wind < 17) r.push({ sev: 1, text: 'Vento leggero (' + r0(st.wind) + ' km/h): servono vele grandi o foil' });
    if (st.wind > 38) r.push({ sev: 1, text: 'Vento forte (' + r0(st.wind) + ' km/h): vele piccole, per esperti' });
    if (st.gust >= 60) r.push({ sev: 2, text: 'Raffiche fino a ' + r0(st.gust) + ' km/h: troppo pericoloso' });
    else if (st.wind >= 12 && st.gust / Math.max(st.wind, 1) >= 1.8) r.push({ sev: 1, text: 'Vento molto rafficato (fino a ' + r0(st.gust) + ' km/h)' });
    if (st.offshore && st.wind >= 15) r.push({ sev: 2, text: 'Vento da terra: pericoloso, ti porta al largo' });
    if (waveKnown) {
      if (st.wave >= 3) r.push({ sev: 2, text: 'Onda alta: fino a ' + m1(st.wave) + ' m' });
      else if (st.wave >= 2) r.push({ sev: 1, text: 'Onda sostenuta: fino a ' + m1(st.wave) + ' m' });
    }
    if (st.storm) r.push({ sev: 2, text: 'Temporali previsti: fuori dall’acqua' });
    coldRule(r, 14, 8, 'muta adeguata');
    add('windsurf', verdict(r, { grey: lowW, greyTitle: 'Poco vento' }),
      ['Casco e giubbotto d’aiuto, mai da solo', cold && st.sst < 18 ? cold : '']);

    return {
      empty: false, light: st.light, stats: st, activities: acts, window: calmestWindow(st),
      windName: dirName(st.dir), waveName: dirName(st.wdir)
    };
  }

  return {
    marineUrl: marineUrl, windUrl: windUrl, parse: parse, circMean: circMean, dirName: dirName,
    windowStats: windowStats, assess: assess, ACTIVITIES: ACTIVITIES, wetsuit: wetsuit
  };
});
