/* Meteo Marche - valutazione meteo di un'escursione (funzioni pure, nessun accesso alla pagina).
 * Non conosce il percorso ne la stabilita del manto nevoso: e un primo filtro, non un via libera.
 * Con neve (o neve possibile per stagione e quota) non da mai il verde: rimanda al bollettino valanghe. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./meteo-core.js'));
  else root.Hike = factory(root.MeteoCore);
})(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';

  function nn(x) { return x !== null && x !== undefined && !isNaN(x); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function clean(a) { return a.filter(nn); }
  function mx(a) { a = clean(a); return a.length ? Math.max.apply(null, a) : null; }
  function mn(a) { a = clean(a); return a.length ? Math.min.apply(null, a) : null; }
  function sm(a) { return clean(a).reduce(function (s, x) { return s + x; }, 0); }
  function r0(x) { return String(Math.round(x)).replace('-', '−'); }
  function dec(x) { return x < 10 ? x.toFixed(1).replace('.', ',') : String(Math.round(x)); }
  function hm(x) {
    var h = Math.floor(x), m = Math.round((x - h) * 60);
    if (m === 60) { h += 1; m = 0; }
    return pad(h) + ':' + pad(m);
  }

  // Punteggio di disagio di una singola ora (serve a trovare la fascia migliore).
  function hscore(h) {
    return (h.gust || 0) / 45 + ((h.precip || 0) >= 0.3 ? 1 : 0) + (h.precip || 0) / 3 +
      (h.storm ? 4 : 0) + (nn(h.vis) && h.vis < 1000 ? 1 : 0) + (nn(h.snow) && h.snow >= 0.3 ? 1 : 0);
  }

  var BASE_GEAR = [
    'Scarponi da trekking con suola scolpita',
    'Acqua (almeno 1,5 litri) e cibo energetico',
    'Mappa o traccia GPS scaricata sul telefono, telefono carico (112 per le emergenze)',
    'Lampada frontale con batterie cariche',
    'Kit di primo soccorso e coperta termica'
  ];

  /* d: dati della localita (hourly e days di MeteoCore); place: {lat, lon, ele}; dayIdx: 0 = oggi;
     nowI: indice dell'ora attuale in d.hourly (serve solo per oggi). */
  var BANDS = {
    day: { label: 'Giorno', from: 0, to: 24 },
    mattina: { label: 'Mattina', from: 0, to: 12 },
    pomeriggio: { label: 'Pomeriggio', from: 12, to: 18 },
    sera: { label: 'Sera', from: 18, to: 24 }
  };

  function assess(d, place, dayIdx, nowI, bandKey) {
    var band = BANDS[bandKey] || BANDS.day;
    var day = d.days[dayIdx];
    if (!day) return null;
    var ele = nn(place.ele) ? place.ele : (d.parsed && nn(d.parsed.elevation) ? d.parsed.elevation : null);
    var sun = C.sunTimes(place.lat, place.lon, day.date);
    var rise = nn(sun.rise) ? sun.rise : 7, set = nn(sun.set) ? sun.set : 17;
    var from = Math.floor(rise), to = Math.ceil(set);
    var light = hm(rise) + '–' + hm(set);
    var month = parseInt(day.date.slice(5, 7), 10) - 1;

    var hs = [];
    d.hourly.forEach(function (h, k) {
      if (h.t.slice(0, 10) !== day.date || h.hour < Math.max(from, band.from) || h.hour >= Math.min(to, band.to)) return;
      if (dayIdx === 0 && nn(nowI) && k < nowI) return;
      hs.push(h);
    });
    if (hs.length < 2) {
      return {
        late: true, level: 'grey', mode: 'estate', light: light,
        title: bandKey && bandKey !== 'day' ? 'Nessuna ora di luce utile in questa fascia' : 'Poche ore di luce rimaste',
        reasons: [{ sev: 0, text: bandKey && bandKey !== 'day' ? 'In questa fascia non c\u2019\u00e8 luce (o \u00e8 gi\u00e0 passata): scegli un altro momento.' : 'Per oggi resta poco tempo con la luce: guarda la valutazione di domani.' }],
        gearBase: [], gear: [], window: null, windowText: ''
      };
    }

    var gust = mx(hs.map(function (h) { return h.gust; }));
    var peak = mx(hs.map(function (h) { return h.gustMax; }));
    var prec = sm(hs.map(function (h) { return h.precip || 0; }));
    var pMax = mx(hs.map(function (h) { return h.pProb; })) || 0;
    var storm = hs.some(function (h) { return h.storm; });
    var snowVals = clean(hs.map(function (h) { return h.snow; }));
    var snowSum = snowVals.length ? sm(snowVals) : null;
    var depth = mx(hs.map(function (h) { return h.depth; }));
    var frzMin = mn(hs.map(function (h) { return h.frz; }));
    var tMin = mn(hs.map(function (h) { return h.temp; }));
    var tMax = mx(hs.map(function (h) { return h.temp; }));
    var feelsMin = mn(hs.map(function (h) { return nn(h.feelsMin) ? h.feelsMin : h.temp; }));
    var visMin = mn(hs.map(function (h) { return h.vis; }));

    var snowOnGround = nn(depth) && depth >= 0.05;
    var snowFalling = nn(snowSum) && snowSum >= 1;
    var snowEvidence = snowOnGround || snowFalling;
    var icy = (nn(tMin) && tMin <= 0) || (nn(frzMin) && nn(ele) && frzMin < ele - 100);
    var coldSeason = nn(ele) && (((month >= 10 || month <= 3) && ele >= 1200) || (month === 4 && ele >= 1800));
    var winter = snowEvidence || icy || coldSeason;

    var f = [];
    function flag(sev, text) { f.push({ sev: sev, text: text }); }

    // vento
    if (nn(gust) && gust >= 70) flag(2, 'Raffiche molto forti fino a ' + r0(gust) + ' km/h: creste e cime impraticabili');
    else if (nn(gust) && gust >= 45) flag(1, 'Raffiche fino a ' + r0(gust) + ' km/h: evita le creste esposte');
    else if (nn(peak) && peak >= 70) flag(1, 'Un modello prevede raffiche fino a ' + r0(peak) + ' km/h: previsione incerta');
    // temporali e pioggia
    if (storm) flag(2, 'Temporali previsti: in quota il rischio di fulmini è alto');
    if (prec >= 15) flag(2, 'Pioggia abbondante (circa ' + dec(prec) + ' mm)');
    else if (prec >= 5) flag(1, 'Pioggia (circa ' + dec(prec) + ' mm): sentieri bagnati e scivolosi');
    else if (pMax >= 0.6 && prec >= 1) flag(0, 'Possibili piovaschi (probabilità ' + Math.round(pMax * 100) + '%)');
    // neve
    if (nn(snowSum) && snowSum >= 15) flag(2, 'Nevicata abbondante (circa ' + dec(snowSum) + ' cm)');
    else if (nn(snowSum) && snowSum >= 3) flag(1, 'Neve in arrivo (circa ' + dec(snowSum) + ' cm)');
    else if (snowFalling) flag(0, 'Nevicate deboli (circa ' + dec(snowSum) + ' cm)');
    if (snowOnGround) flag(1, 'Neve al suolo stimata dai modelli: circa ' + Math.round(depth * 100) + ' cm (stima molto incerta)');
    if (!snowEvidence && coldSeason) {
      flag(1, 'Stagione e quota: neve o ghiaccio possibili anche se i modelli non li mostrano. Verifica le condizioni reali (bollettino, rifugi, webcam)');
    }
    if (icy) flag(1, 'Ghiaccio probabile sui tratti in ombra e in quota');
    // freddo e caldo
    if (nn(feelsMin) && feelsMin <= -15) flag(2, 'Freddo estremo: temperatura percepita fino a ' + r0(feelsMin) + ' °C');
    else if (nn(feelsMin) && feelsMin <= -8) flag(1, 'Molto freddo: temperatura percepita fino a ' + r0(feelsMin) + ' °C');
    else if (nn(feelsMin) && feelsMin <= 0) flag(0, 'Sotto zero: temperatura percepita fino a ' + r0(feelsMin) + ' °C');
    if (nn(tMax) && tMax >= 30) flag(1, 'Caldo: fino a ' + r0(tMax) + ' °C, porta molta acqua');
    // visibilita
    if (nn(visMin) && visMin < 200) flag(2, 'Nebbia fitta (visibilità sotto i ' + Math.max(50, Math.round(visMin / 50) * 50) + ' m): rischio di perdere il sentiero');
    else if (nn(visMin) && visMin < 1000) flag(1, 'Visibilità ridotta (sotto i ' + Math.round(visMin / 100) * 100 + ' m)');
    // informazioni
    if (rise !== null && set - rise < 9.5) flag(0, 'Poche ore di luce (' + light + '): parti all’alba');
    if (dayIdx >= 3) flag(0, 'Previsione a più di 3 giorni: indicativa');
    if (day.nModels < 2) flag(0, 'Previsione basata su un solo modello');

    var sev = f.reduce(function (m, x) { return Math.max(m, x.sev); }, 0);
    var level = sev >= 2 ? 'red' : ((sev === 1 || snowEvidence || coldSeason) ? 'yellow' : 'green');
    var avalanche = snowEvidence || coldSeason;
    var title = level === 'red' ? 'Sconsigliata dal meteo'
      : level === 'yellow' ? (avalanche ? 'Con cautela: leggi prima il bollettino valanghe' : 'Fattibile con cautela')
        : 'Condizioni favorevoli';
    f.sort(function (a, b) { return b.sev - a.sev; });

    // attrezzatura
    var gear = [];
    function g(t) { if (gear.indexOf(t) === -1) gear.push(t); }
    if (prec >= 3 || pMax >= 0.5) g('Giacca e pantaloni impermeabili, copri zaino');
    if (nn(gust) && gust >= 40) g('Guscio antivento, occhiali, berretto o fascia che non vola via');
    if (nn(feelsMin) && feelsMin <= 8) g('Strati caldi: intimo tecnico, pile e guscio');
    if (nn(feelsMin) && feelsMin <= -3) g('Guanti caldi (meglio un paio di ricambio), scaldacollo e berretto');
    if (nn(feelsMin) && feelsMin <= -10) g('Strato imbottito di riserva e thermos con una bevanda calda');
    if (nn(tMax) && tMax >= 25) g('Cappello, crema solare e acqua in più (2-3 litri)');
    if (icy || snowEvidence || coldSeason) {
      g('Ramponcini o ramponi per ghiaccio e neve dura');
      g('Bastoncini (con rondelle da neve se c’è neve)');
    }
    if (nn(depth) && depth >= 0.15) g('Ciaspole se la neve è soffice; ghette per tenere la neve fuori dalle scarpe');
    if (nn(depth) && depth >= 0.4) g('Piccozza e ramponi per i tratti ripidi: solo con esperienza');
    if (snowEvidence) {
      g('Sui pendii innevati oltre i 30°: ARTVA, pala e sonda, e saperli usare. Senza formazione scegli itinerari lontani dai pendii ripidi');
      g('Leggi prima il bollettino valanghe ufficiale');
    }
    if (nn(visMin) && visMin < 1000) g('Bussola e traccia GPS; evita i sentieri poco segnati');
    if (storm) g('Parti presto e rientra prima del pomeriggio: evita creste e cime');

    // fascia migliore
    var L = Math.min(4, hs.length), best = null, i, k;
    for (i = 0; i + L <= hs.length; i++) {
      var sc = 0;
      for (k = i; k < i + L; k++) sc += hscore(hs[k]);
      if (!best || sc < best.score) best = { i: i, score: sc };
    }
    var blk = hs.slice(best.i, best.i + L);
    var win = {
      from: blk[0].hour, to: blk[L - 1].hour + 1,
      gust: mx(blk.map(function (h) { return h.gust; })),
      precip: sm(blk.map(function (h) { return h.precip || 0; })),
      good: best.score / L < 1
    };
    var detail = 'raffiche fino a ' + r0(win.gust) + ' km/h, ' + (win.precip < 0.2 ? 'senza pioggia' : 'pioggia circa ' + dec(win.precip) + ' mm');
    var range = pad(win.from) + ':00 e le ' + pad(win.to) + ':00';
    var windowText = win.good
      ? 'Meglio tra le ' + range + ' (' + detail + ')'
      : 'Nessuna fascia davvero tranquilla. La migliore è tra le ' + range + ' (' + detail + ')';

    return {
      late: false, level: level, title: title, mode: winter ? 'inverno' : 'estate', light: light, sun: { rise: rise, set: set },
      reasons: f, gearBase: BASE_GEAR.slice(), gear: gear, window: win, windowText: windowText,
      metrics: {
        ele: ele, gust: gust, peak: peak, precip: prec, pMax: pMax, snowSum: snowSum, depth: depth, frzMin: frzMin,
        feelsMin: feelsMin, tMin: tMin, tMax: tMax, visMin: visMin, storm: storm
      }
    };
  }

  return { assess: assess, hm: hm, BANDS: BANDS };
});
