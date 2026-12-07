/* Meteo Marche - logica di calcolo (nessun accesso alla pagina, solo funzioni pure).
 * Prende i dati orari di piu modelli meteo (Open-Meteo) e ne ricava
 * una previsione combinata, un indice di accordo tra i modelli e testi di tendenza. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MeteoCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Peso = quanto ci fidiamo del modello in generale (ICON-2I e ECMWF sono i piu affidabili sull'Italia).
  var MODELS = [
    { id: 'italia_meteo_arpae_icon_2i', label: 'ICON-2I (Italia)', w: 1.5 },
    { id: 'ecmwf_ifs025', label: 'ECMWF', w: 1.3 },
    { id: 'icon_seamless', label: 'ICON (DWD)', w: 1.0 },
    { id: 'meteofrance_seamless', label: 'Météo-France', w: 1.0 },
    { id: 'gfs_seamless', label: 'GFS (NOAA)', w: 0.8 }
  ];
  var W = {};
  MODELS.forEach(function (m) { W[m.id] = m.w; });

  var HOURLY = ['temperature_2m', 'precipitation', 'precipitation_probability',
    'wind_speed_10m', 'wind_gusts_10m', 'cloud_cover', 'weather_code'];
  // In piu per i luoghi di montagna: neve, zero termico, visibilita, temperatura percepita.
  var HOURLY_SNOW = ['snowfall', 'snow_depth', 'freezing_level_height', 'visibility', 'apparent_temperature'];
  function wantsSnow(place) { return place.snow === true || (typeof place.ele === 'number' && place.ele >= 700); }

  var WD_SHORT = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];
  var WD_LONG = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];

  function notNull(x) { return x !== null && x !== undefined && !isNaN(x); }
  function sum(a) { return a.reduce(function (s, x) { return s + x; }, 0); }
  function avg(a) { return a.length ? sum(a) / a.length : null; }
  function max(a) { return a.length ? Math.max.apply(null, a) : null; }
  function min(a) { return a.length ? Math.min.apply(null, a) : null; }
  function round(x) { return Math.round(x); }
  // Numero in testo con il vero segno meno (il trattino sembra staccato).
  function rs(x) { return String(Math.round(x)).replace('-', '−'); }
  function roundTo(x, step) { return Math.round(x / step) * step; }

  function buildUrl(place) {
    var q = [
      'latitude=' + place.lat,
      'longitude=' + place.lon,
      'hourly=' + HOURLY.concat(wantsSnow(place) ? HOURLY_SNOW : []).join(','),
      'models=' + MODELS.map(function (m) { return m.id; }).join(','),
      'forecast_days=7',
      'timezone=Europe%2FRome',
      'wind_speed_unit=kmh',
      'precipitation_unit=mm'
    ];
    if (typeof place.ele === 'number') q.push('elevation=' + place.ele);
    return 'https://api.open-meteo.com/v1/forecast?' + q.join('&');
  }

  // Ordina la risposta dell'API per modello.
  function parse(json) {
    var h = json && json.hourly;
    if (!h || !h.time) throw new Error('Risposta non valida');
    var perModel = {};
    MODELS.forEach(function (m) {
      var o = {}, any = false;
      HOURLY.concat(HOURLY_SNOW).forEach(function (v) {
        var arr = h[v + '_' + m.id];
        if (arr) {
          o[v] = arr;
          if (v === 'temperature_2m' && arr.some(notNull)) any = true;
        }
      });
      if (any) perModel[m.id] = o;
    });
    if (!Object.keys(perModel).length) throw new Error('Nessun modello ha restituito dati');
    return { times: h.time, perModel: perModel, elevation: json.elevation };
  }

  function wmean(items) {
    var s = 0, w = 0;
    items.forEach(function (it) { s += it.v * it.w; w += it.w; });
    return w ? s / w : null;
  }

  // Previsione combinata ora per ora.
  function combine(parsed) {
    var ids = Object.keys(parsed.perModel);
    return parsed.times.map(function (t, i) {
      function gather(v) {
        var out = [];
        ids.forEach(function (id) {
          var a = parsed.perModel[id][v];
          if (a && notNull(a[i])) out.push({ id: id, v: a[i], w: W[id] });
        });
        return out;
      }
      var temp = gather('temperature_2m'), prec = gather('precipitation'),
        prob = gather('precipitation_probability'), wind = gather('wind_speed_10m'),
        gust = gather('wind_gusts_10m'), cloud = gather('cloud_cover'), code = gather('weather_code'),
        snowF = gather('snowfall'), depthG = gather('snow_depth'), frzG = gather('freezing_level_height'),
        visG = gather('visibility'), feelG = gather('apparent_temperature');

      var rec = { t: t, hour: parseInt(t.slice(11, 13), 10), n: temp.length };
      rec.temp = wmean(temp);
      rec.tMin = min(temp.map(function (x) { return x.v; }));
      rec.tMax = max(temp.map(function (x) { return x.v; }));
      rec.precip = wmean(prec);
      rec.wind = wmean(wind);
      rec.gust = wmean(gust);
      rec.gustMin = min(gust.map(function (x) { return x.v; }));
      rec.gustMax = max(gust.map(function (x) { return x.v; }));
      rec.cloud = wmean(cloud);
      // Neve e quota (null se nessun modello fornisce il dato). Visibilita: il valore piu prudente tra i modelli.
      rec.snow = snowF.length ? wmean(snowF) : null;
      rec.depth = depthG.length ? wmean(depthG) : null;
      rec.frz = frzG.length ? wmean(frzG) : null;
      rec.vis = visG.length ? min(visG.map(function (x) { return x.v; })) : null;
      rec.feels = feelG.length ? wmean(feelG) : null;
      rec.feelsMin = feelG.length ? min(feelG.map(function (x) { return x.v; })) : null;

      // Probabilita di pioggia: quota (pesata) di modelli che prevedono pioggia,
      // mediata con la probabilita dichiarata dai modelli che la forniscono.
      var pAgree = null;
      if (prec.length) {
        var yes = 0, tot = 0;
        prec.forEach(function (x) { tot += x.w; if (x.v >= 0.2) yes += x.w; });
        pAgree = tot ? yes / tot : null;
      }
      var pApi = prob.length ? wmean(prob.map(function (x) { return { v: x.v / 100, w: x.w }; })) : null;
      rec.pApi = pApi;
      rec.pProb = pAgree === null ? pApi : (pApi === null ? pAgree : (pAgree + pApi) / 2);

      var storms = code.filter(function (x) { return x.v >= 95; }).length;
      rec.storm = storms >= (code.length >= 3 ? 2 : 1) && (rec.precip || 0) >= 0.1;
      return rec;
    });
  }

  function condition(o) {
    var night = o.hour < 6 || o.hour >= 19;
    var p = o.precip || 0;
    if (o.storm) return { key: 'storm', label: 'Temporale' };
    if (p >= 0.2) {
      var snowing = notNull(o.snow) ? o.snow >= 0.1 : (o.temp !== null && o.temp <= 1);
      if (snowing) return { key: 'snow', label: 'Neve' };
      if (p >= 4) return { key: 'rain', label: 'Pioggia forte' };
      if (p >= 1) return { key: 'rain', label: 'Pioggia' };
      return { key: 'rain', label: 'Pioggia debole' };
    }
    var c = o.cloud === null || o.cloud === undefined ? 50 : o.cloud;
    if (c < 15) return night ? { key: 'clear-night', label: 'Sereno' } : { key: 'clear', label: 'Sereno' };
    if (c < 40) return { key: night ? 'partly-night' : 'partly', label: 'Poco nuvoloso' };
    if (c < 75) return { key: 'mostly', label: 'Nuvoloso' };
    return { key: 'overcast', label: 'Coperto' };
  }

  function confidence(spreadT, spreadG, nModels, dayIdx) {
    if (nModels < 2) return { level: 'bassa', score: 9 };
    var score = 0;
    if (spreadT > 4) score += 2; else if (spreadT > 2) score += 1;
    if (spreadG > 30) score += 2; else if (spreadG > 15) score += 1;
    if (dayIdx >= 5) score += 2; else if (dayIdx >= 3) score += 1;
    return { level: score <= 1 ? 'alta' : (score <= 3 ? 'media' : 'bassa'), score: score };
  }

  // Riepilogo per giorno.
  function daily(parsed, hourly) {
    var days = [], map = {};
    hourly.forEach(function (h, i) {
      var d = h.t.slice(0, 10);
      if (!map[d]) { map[d] = { date: d, idx: [] }; days.push(map[d]); }
      map[d].idx.push(i);
    });
    var ids = Object.keys(parsed.perModel);

    return days.map(function (D, di) {
      var hs = D.idx.map(function (i) { return hourly[i]; });
      var temps = hs.map(function (h) { return h.temp; }).filter(notNull);
      var precip = sum(hs.map(function (h) { return h.precip || 0; }));
      var gusts = hs.map(function (h) { return h.gust; }).filter(notNull);
      var gustsAny = hs.map(function (h) { return h.gustMax; }).filter(notNull);
      var winds = hs.map(function (h) { return h.wind; }).filter(notNull);
      var dayHs = hs.filter(function (h) { return h.hour >= 8 && h.hour <= 20; });
      var cloud = avg(dayHs.map(function (h) { return h.cloud; }).filter(notNull));
      var tMean = avg(temps);
      var snows = hs.map(function (h) { return h.snow; }).filter(notNull);
      var depths = hs.map(function (h) { return h.depth; }).filter(notNull);
      var frzs = hs.map(function (h) { return h.frz; }).filter(notNull);
      var feels = hs.map(function (h) { return h.feelsMin; }).filter(notNull);
      var viss = hs.map(function (h) { return h.vis; }).filter(notNull);
      var snowSum = snows.length ? sum(snows) : null;
      var depthMax = depths.length ? max(depths) : null;
      var frzMin = frzs.length ? min(frzs) : null, frzMean = frzs.length ? avg(frzs) : null;
      var feelsMin = feels.length ? min(feels) : null, visMin = viss.length ? min(viss) : null;

      // Statistiche per singolo modello (servono per misurare l'accordo).
      var tmaxM = [], gmaxM = [], ptotM = [];
      ids.forEach(function (id) {
        var m = parsed.perModel[id];
        var t = D.idx.map(function (i) { return m.temperature_2m ? m.temperature_2m[i] : null; }).filter(notNull);
        if (t.length < 20) return;
        tmaxM.push(max(t));
        var g = D.idx.map(function (i) { return m.wind_gusts_10m ? m.wind_gusts_10m[i] : null; }).filter(notNull);
        if (g.length >= 20) gmaxM.push(max(g));
        var p = D.idx.map(function (i) { return m.precipitation ? m.precipitation[i] : null; }).filter(notNull);
        if (p.length >= 20) ptotM.push({ v: sum(p), w: W[id] });
      });
      var spreadT = tmaxM.length > 1 ? max(tmaxM) - min(tmaxM) : 0;
      var spreadG = gmaxM.length > 1 ? max(gmaxM) - min(gmaxM) : 0;

      var pAgree = null;
      if (ptotM.length) {
        var yes = 0, tot = 0;
        ptotM.forEach(function (x) { tot += x.w; if (x.v >= 1) yes += x.w; });
        pAgree = yes / tot;
      }
      var apiMax = max(hs.map(function (h) { return h.pApi; }).filter(notNull));
      var pDay = pAgree === null ? (apiMax === null ? 0 : apiMax)
        : (apiMax === null ? pAgree : (pAgree + apiMax) / 2);
      pDay = Math.min(1, Math.max(0, roundTo(pDay, 0.05)));

      var storm = hs.some(function (h) { return h.storm; });
      var cond = condition({
        precip: (pDay >= 0.4 && precip >= 1) ? Math.max(precip / 6, 0.3) : 0,
        temp: tMean, cloud: cloud, storm: storm && pDay >= 0.4, hour: 12, snow: snowSum
      });
      if (cond.key === 'rain') {
        cond.label = precip >= 20 ? 'Pioggia forte' : (precip >= 4 ? 'Pioggia' : 'Pioggia debole');
      }

      var nModels = max(hs.map(function (h) { return h.n; })) || 0;
      return {
        date: D.date, dayIdx: di,
        tMin: min(temps), tMax: max(temps),
        precip: precip, pDay: pDay,
        wind: avg(winds), windMax: max(winds),
        gust: max(gusts), gustAny: max(gustsAny),
        cloud: cloud, cond: cond, storm: storm,
        snowSum: snowSum, depthMax: depthMax, frzMin: frzMin, frzMean: frzMean, feelsMin: feelsMin, visMin: visMin,
        spreadT: spreadT, spreadG: spreadG, nModels: nModels,
        conf: confidence(spreadT, spreadG, nModels, di)
      };
    });
  }

  // Chiave "AAAA-MM-GGTHH:00" dell'ora attuale in Italia.
  function nowKey(d) {
    var parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', hourCycle: 'h23'
    }).formatToParts(d || new Date());
    var o = {};
    parts.forEach(function (p) { o[p.type] = p.value; });
    return o.year + '-' + o.month + '-' + o.day + 'T' + o.hour + ':00';
  }

  function nowIndex(times, key) {
    var i = times.indexOf(key);
    if (i >= 0) return i;
    for (i = 0; i < times.length; i++) if (times[i] >= key) return i;
    return times.length - 1;
  }

  // Riepilogo delle prossime N ore.
  function summaryNext(hourly, from, hours) {
    var hs = hourly.slice(from, from + hours);
    var temps = hs.map(function (h) { return h.temp; }).filter(notNull);
    var probs = hs.map(function (h) { return h.pProb; }).filter(notNull);
    var sv = hs.map(function (h) { return h.snow; }).filter(notNull);
    var dv = hs.map(function (h) { return h.depth; }).filter(notNull);
    var fv = hs.map(function (h) { return h.frz; }).filter(notNull);
    var fe = hs.map(function (h) { return h.feelsMin; }).filter(notNull);
    return {
      hours: hs.length,
      snowCm: sv.length ? sum(sv) : null,
      depth: dv.length ? max(dv) : null,
      frzMin: fv.length ? min(fv) : null,
      feelsMin: fe.length ? min(fe) : null,
      tMin: min(temps), tMax: max(temps),
      gust: max(hs.map(function (h) { return h.gust; }).filter(notNull)),
      gustAny: max(hs.map(function (h) { return h.gustMax; }).filter(notNull)),
      wind: avg(hs.map(function (h) { return h.wind; }).filter(notNull)),
      windMax: max(hs.map(function (h) { return h.wind; }).filter(notNull)),
      precip: sum(hs.map(function (h) { return h.precip || 0; })),
      pMax: probs.length ? max(probs) : 0,
      storm: hs.some(function (h) { return h.storm; }),
      snow: hs.some(function (h) { return (h.precip || 0) >= 0.2 && h.temp !== null && h.temp <= 1; })
    };
  }

  function alerts(s) {
    var out = [];
    var g = s.gustAny !== null ? s.gustAny : s.gust;
    if (g !== null && g >= 90) out.push({ level: 'danger', text: 'Raffiche molto forti fino a ' + round(g) + ' km/h' });
    else if (g !== null && g >= 60) out.push({ level: 'warn', text: 'Raffiche forti fino a ' + round(g) + ' km/h' });
    if (s.storm) out.push({ level: 'danger', text: 'Possibili temporali' });
    var hasSnowData = s.snowCm !== null && s.snowCm !== undefined;
    if (hasSnowData && s.snowCm >= 1) out.push({ level: 'info', text: 'Neve prevista: ' + (s.snowCm < 10 ? s.snowCm.toFixed(1).replace('.', ',') : round(s.snowCm)) + ' cm' });
    else if (!hasSnowData && s.snow) out.push({ level: 'info', text: 'Possibile neve' });
    else if (s.pMax >= 0.7 && s.precip >= 1) out.push({ level: 'info', text: 'Pioggia probabile (' + round(s.pMax * 100) + '%)' });
    if (s.tMin !== null && s.tMin <= 0) out.push({ level: 'info', text: 'Gelo (minima ' + rs(s.tMin) + ' °C)' });
    return out;
  }

  function parseDate(s) {
    var p = s.split('-');
    return new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10));
  }
  function dayShort(s) { var d = parseDate(s); return WD_SHORT[d.getDay()] + ' ' + d.getDate(); }
  function dayLong(s) { var d = parseDate(s); return WD_LONG[d.getDay()] + ' ' + d.getDate(); }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function listDays(days) {
    var n = days.map(function (d) { return dayShort(d.date); });
    if (n.length <= 1) return n.join('');
    return n.slice(0, -1).join(', ') + ' e ' + n[n.length - 1];
  }

  function daySentence(d, i) {
    var name = i === 0 ? 'Oggi' : (i === 1 ? 'Domani' : cap(dayLong(d.date)));
    var rain;
    var noun = d.cond.key === 'snow' ? 'Neve' : 'Pioggia';
    if (d.pDay < 0.2) rain = 'Precipitazioni improbabili';
    else if (d.pDay < 0.5) rain = 'Qualche possibile precipitazione (' + round(d.pDay * 100) + '%)';
    else rain = noun + ' probabile (' + round(d.pDay * 100) + '%, circa ' + (d.precip < 10 ? d.precip.toFixed(1).replace('.', ',') : round(d.precip)) + ' mm)';
    return name + ': ' + d.cond.label.toLowerCase() + ', da ' + rs(d.tMin) + ' a ' + rs(d.tMax) + ' °C. ' +
      rain + '. Vento medio ' + round(d.wind) + ' km/h, raffiche fino a ' + round(d.gust) + ' km/h.';
  }

  // Testi: dettaglio dei prossimi 3 giorni e tendenza oltre.
  function trendText(days) {
    var out = { dettaglio: [], tendenza: [] };
    days.slice(0, 3).forEach(function (d, i) { out.dettaglio.push(daySentence(d, i)); });
    var later = days.slice(3);
    if (later.length) {
      var firstAvg = avg(days.slice(0, 3).map(function (d) { return d.tMax; }));
      var laterAvg = avg(later.map(function (d) { return d.tMax; }));
      var diff = laterAvg - firstAvg;
      var tt = diff >= 2 ? 'temperature in aumento' : (diff <= -2 ? 'temperature in calo' : 'temperature senza grandi variazioni');
      var wet = later.filter(function (d) { return d.pDay >= 0.5; });
      var windy = later.filter(function (d) { return d.gustAny >= 60; });
      var s1 = 'Da ' + dayShort(later[0].date) + ' a ' + dayShort(later[later.length - 1].date) + ': ' + tt +
        ' (massime intorno a ' + rs(laterAvg) + ' °C).';
      var s2 = wet.length
        ? 'Possibile maltempo ' + (wet.length === later.length ? 'in tutto il periodo' : 'soprattutto ' + listDays(wet)) + '.'
        : 'La maggior parte dei modelli non indica perturbazioni significative.';
      var s3 = windy.length
        ? 'Vento forte atteso ' + listDays(windy) + ' (raffiche fino a ' + round(max(windy.map(function (d) { return d.gustAny; }))) + ' km/h).'
        : 'Vento generalmente moderato.';
      out.tendenza.push(s1 + ' ' + s2 + ' ' + s3);
      out.tendenza.push('Affidabilità bassa: oltre il terzo giorno i modelli tendono a divergere, riguarda questi giorni più come un’indicazione che come una previsione.');
    }
    return out;
  }

  // Confronto tra modelli sulle prossime N ore.
  function modelTable(parsed, from, hours) {
    return MODELS.map(function (m) {
      var d = parsed.perModel[m.id];
      if (!d || !d.temperature_2m) return { id: m.id, label: m.label, ok: false };
      var idx = [];
      for (var i = from; i < Math.min(from + hours, parsed.times.length); i++) idx.push(i);
      var t = idx.map(function (i) { return d.temperature_2m[i]; }).filter(notNull);
      if (t.length < Math.max(6, hours * 0.5)) return { id: m.id, label: m.label, ok: false };
      var g = d.wind_gusts_10m ? idx.map(function (i) { return d.wind_gusts_10m[i]; }).filter(notNull) : [];
      var p = d.precipitation ? idx.map(function (i) { return d.precipitation[i]; }).filter(notNull) : [];
      return {
        id: m.id, label: m.label, ok: true,
        tMin: min(t), tMax: max(t),
        gust: g.length ? max(g) : null,
        precip: p.length ? sum(p) : null
      };
    });
  }

  // Quadro d'insieme di un gruppo di localita (Marche, Italia) per un giorno.
  function panorama(items, dayIdx) {
    var ok = items.filter(function (it) { return it.days && it.days[dayIdx]; });
    if (!ok.length) return null;
    var tmax = ok.map(function (it) { return it.days[dayIdx].tMax; });
    var wet = ok.filter(function (it) { return it.days[dayIdx].pDay >= 0.5; });
    var worst = ok.reduce(function (a, b) { return b.days[dayIdx].gustAny > a.days[dayIdx].gustAny ? b : a; });
    var label = dayIdx === 0 ? 'Oggi' : (dayIdx === 1 ? 'Domani' : cap(dayLong(ok[0].days[dayIdx].date)));
    var parts = [label + ': massime da ' + rs(min(tmax)) + ' a ' + rs(max(tmax)) + ' °C (media ' + rs(avg(tmax)) + ').'];
    if (!wet.length) parts.push('Nessuna località con pioggia probabile.');
    else if (wet.length === ok.length) parts.push('Pioggia probabile ovunque.');
    else parts.push('Pioggia probabile in ' + wet.length + ' località su ' + ok.length + '.');
    parts.push('Raffica più forte: ' + round(worst.days[dayIdx].gustAny) + ' km/h a ' + worst.place.name + '.');
    return parts.join(' ');
  }

  // Differenza tra ora italiana e UTC in quel giorno (1 o 2 ore).
  function romeOffset(y, m, d) {
    var dt = new Date(Date.UTC(y, m - 1, d, 12));
    var h = parseInt(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', hour: '2-digit', hourCycle: 'h23' }).format(dt), 10);
    return h - 12;
  }

  // Alba e tramonto in ora italiana (ore decimali), formula astronomica semplificata (errore di pochi minuti).
  function sunTimes(lat, lon, dateStr) {
    var p = dateStr.split('-'), y = +p[0], m = +p[1], d = +p[2];
    var n = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 0)) / 86400000);
    var g = 2 * Math.PI / 365 * (n - 1);
    var eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
    var decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) +
      0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
    var la = lat * Math.PI / 180;
    var cosH = Math.cos(90.833 * Math.PI / 180) / (Math.cos(la) * Math.cos(decl)) - Math.tan(la) * Math.tan(decl);
    if (cosH > 1 || cosH < -1) return { rise: null, set: null };
    var ha = Math.acos(cosH) * 180 / Math.PI, off = romeOffset(y, m, d);
    return { rise: (720 - 4 * (lon + ha) - eq) / 60 + off, set: (720 - 4 * (lon - ha) - eq) / 60 + off };
  }

  return {
    MODELS: MODELS, WD_SHORT: WD_SHORT, WD_LONG: WD_LONG, sunTimes: sunTimes, wantsSnow: wantsSnow,
    buildUrl: buildUrl, parse: parse, combine: combine, daily: daily,
    condition: condition, nowKey: nowKey, nowIndex: nowIndex,
    summaryNext: summaryNext, alerts: alerts, trendText: trendText,
    modelTable: modelTable, panorama: panorama,
    dayShort: dayShort, dayLong: dayLong
  };
});
