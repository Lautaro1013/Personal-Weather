/* Elenco delle localita. Per aggiungerne una basta copiare una riga e cambiare nome e coordinate.
 * ele  = quota in metri (serve per correggere la temperatura in montagna; se manca la ricava il servizio meteo).
 * snow = true: scarica anche neve, zero termico e visibilita.
 * zone = gruppo in cui compare nell'elenco (vedi ZONES).
 * approx = true: posizione indicativa, da controllare. */
window.PLACES = {
  poi: [
    { id: 'sibilla', name: 'Monte Sibilla', lat: 42.884, lon: 13.298, ele: 2173, note: 'Monti Sibillini', snow: true },
    { id: 'vettore', name: 'Monte Vettore', lat: 42.8186, lon: 13.2706, ele: 2476, note: 'Monti Sibillini', snow: true },
    { id: 'campolungo', name: 'Campolungo di Amandola', lat: 42.9500, lon: 13.3000, ele: 1100, note: 'Amandola', snow: true, approx: true },
    { id: 'frontignano', name: 'Frontignano di Ussita', lat: 42.9170, lon: 13.1700, ele: 1350, note: 'Ussita', snow: true, approx: true },
    { id: 'castelluccio', name: 'Castelluccio di Norcia', lat: 42.8236, lon: 13.2061, ele: 1452, note: 'Piano Grande', snow: true }
  ],
  mare: [
    /* punti in mare davanti alla spiaggia (serve per i dati delle onde); facing = direzione in cui guarda il mare, in gradi */
    { id: 'mare-pesaro', name: 'Pesaro', note: 'Marche', lat: 43.915, lon: 12.945, facing: 45 },
    { id: 'mare-fano', name: 'Fano', note: 'Marche', lat: 43.845, lon: 13.045, facing: 50 },
    { id: 'mare-senigallia', name: 'Senigallia', note: 'Marche', lat: 43.718, lon: 13.245, facing: 55 },
    { id: 'mare-ancona', name: 'Ancona', note: 'Marche', lat: 43.630, lon: 13.540, facing: 45 },
    { id: 'mare-portonovo', name: 'Portonovo (Conero)', note: 'Marche', lat: 43.560, lon: 13.635, facing: 60 },
    { id: 'mare-numana', name: 'Numana e Sirolo', note: 'Marche', lat: 43.505, lon: 13.650, facing: 80 },
    { id: 'mare-civitanova', name: 'Civitanova Marche', note: 'Marche', lat: 43.310, lon: 13.745, facing: 85 },
    { id: 'mare-psg', name: 'Porto San Giorgio', note: 'Marche', lat: 43.185, lon: 13.820, facing: 85 },
    { id: 'mare-sbt', name: 'San Benedetto del Tronto', note: 'Marche', lat: 42.945, lon: 13.900, facing: 90 },
    { id: 'mare-rimini', name: 'Rimini', note: 'Emilia-Romagna', lat: 44.060, lon: 12.610, facing: 40, approx: true },
    { id: 'mare-vieste', name: 'Vieste', note: 'Puglia', lat: 41.890, lon: 16.200, facing: 70, approx: true },
    { id: 'mare-otranto', name: 'Otranto', note: 'Puglia', lat: 40.150, lon: 18.515, facing: 90, approx: true },
    { id: 'mare-alghero', name: 'Alghero', note: 'Sardegna', lat: 40.560, lon: 8.290, facing: 270, approx: true },
    { id: 'mare-cagliari', name: 'Cagliari (Poetto)', note: 'Sardegna', lat: 39.195, lon: 9.170, facing: 180, approx: true },
    { id: 'mare-giardini', name: 'Giardini Naxos', note: 'Sicilia', lat: 37.830, lon: 15.300, facing: 90, approx: true },
    { id: 'mare-monterosso', name: 'Monterosso (Cinque Terre)', note: 'Liguria', lat: 44.140, lon: 9.640, facing: 200, approx: true },
    { id: 'mare-sorrento', name: 'Sorrento', note: 'Campania', lat: 40.630, lon: 14.370, facing: 345, approx: true }
  ],
  mondo: [],
  marche: [
    { id: 'pesaro', name: 'Pesaro', zone: 'costa', lat: 43.9100, lon: 12.9133 },
    { id: 'fano', name: 'Fano', zone: 'costa', lat: 43.8408, lon: 13.0194 },
    { id: 'senigallia', name: 'Senigallia', zone: 'costa', lat: 43.7141, lon: 13.2194 },
    { id: 'ancona', name: 'Ancona', zone: 'costa', lat: 43.6158, lon: 13.5189 },
    { id: 'civitanova', name: 'Civitanova Marche', zone: 'costa', lat: 43.3072, lon: 13.7280 },
    { id: 'psg', name: 'Porto San Giorgio', zone: 'costa', lat: 43.1833, lon: 13.8000 },
    { id: 'sbt', name: 'San Benedetto del Tronto', zone: 'costa', lat: 42.9461, lon: 13.8798 },

    { id: 'urbino', name: 'Urbino', zone: 'colline', lat: 43.7262, lon: 12.6364 },
    { id: 'jesi', name: 'Jesi', zone: 'colline', lat: 43.5236, lon: 13.2430 },
    { id: 'osimo', name: 'Osimo', zone: 'colline', lat: 43.4850, lon: 13.4810 },
    { id: 'recanati', name: 'Recanati', zone: 'colline', lat: 43.4030, lon: 13.5480 },
    { id: 'macerata', name: 'Macerata', zone: 'colline', lat: 43.3003, lon: 13.4531 },
    { id: 'tolentino', name: 'Tolentino', zone: 'colline', lat: 43.2090, lon: 13.2840 },
    { id: 'fermo', name: 'Fermo', zone: 'colline', lat: 43.1604, lon: 13.7188 },
    { id: 'ascoli', name: 'Ascoli Piceno', zone: 'colline', lat: 42.8537, lon: 13.5746 },

    { id: 'cagli', name: 'Cagli', zone: 'appennino', snow: true, lat: 43.5450, lon: 12.6460 },
    { id: 'fabriano', name: 'Fabriano', zone: 'appennino', snow: true, lat: 43.3364, lon: 12.9042 },
    { id: 'camerino', name: 'Camerino', zone: 'appennino', snow: true, lat: 43.1350, lon: 13.0670 },
    { id: 'sarnano', name: 'Sarnano', zone: 'appennino', snow: true, lat: 43.0330, lon: 13.3050 },
    { id: 'amandola', name: 'Amandola', zone: 'appennino', snow: true, lat: 42.9810, lon: 13.3550 },
    { id: 'visso', name: 'Visso', zone: 'appennino', snow: true, lat: 42.9320, lon: 13.0840 },
    { id: 'ussita', name: 'Ussita', zone: 'appennino', snow: true, lat: 42.9390, lon: 13.1380 },
    { id: 'arquata', name: 'Arquata del Tronto', zone: 'appennino', snow: true, lat: 42.7720, lon: 13.2940 }
  ],
  italia: [
    { id: 'torino', name: 'Torino', zone: 'nord', lat: 45.0703, lon: 7.6869 },
    { id: 'milano', name: 'Milano', zone: 'nord', lat: 45.4642, lon: 9.1900 },
    { id: 'venezia', name: 'Venezia', zone: 'nord', lat: 45.4408, lon: 12.3155 },
    { id: 'genova', name: 'Genova', zone: 'nord', lat: 44.4056, lon: 8.9463 },
    { id: 'bologna', name: 'Bologna', zone: 'nord', lat: 44.4949, lon: 11.3426 },
    { id: 'trieste', name: 'Trieste', zone: 'nord', lat: 45.6495, lon: 13.7768 },
    { id: 'trento', name: 'Trento', zone: 'nord', snow: true, lat: 46.0679, lon: 11.1211 },
    { id: 'bolzano', name: 'Bolzano', zone: 'nord', snow: true, lat: 46.4983, lon: 11.3548 },
    { id: 'aosta', name: 'Aosta', zone: 'nord', snow: true, lat: 45.7370, lon: 7.3150 },

    { id: 'firenze', name: 'Firenze', zone: 'centro', lat: 43.7696, lon: 11.2558 },
    { id: 'roma', name: 'Roma', zone: 'centro', lat: 41.9028, lon: 12.4964 },
    { id: 'perugia', name: 'Perugia', zone: 'centro', lat: 43.1107, lon: 12.3908 },
    { id: 'aquila', name: 'L’Aquila', zone: 'centro', snow: true, lat: 42.3498, lon: 13.3995 },
    { id: 'pescara', name: 'Pescara', zone: 'centro', lat: 42.4618, lon: 14.2161 },

    { id: 'napoli', name: 'Napoli', zone: 'sud', lat: 40.8518, lon: 14.2681 },
    { id: 'bari', name: 'Bari', zone: 'sud', lat: 41.1171, lon: 16.8719 },
    { id: 'lecce', name: 'Lecce', zone: 'sud', lat: 40.3515, lon: 18.1750 },
    { id: 'campobasso', name: 'Campobasso', zone: 'sud', snow: true, lat: 41.5603, lon: 14.6627 },
    { id: 'potenza', name: 'Potenza', zone: 'sud', snow: true, lat: 40.6404, lon: 15.8056 },
    { id: 'catanzaro', name: 'Catanzaro', zone: 'sud', lat: 38.9098, lon: 16.5877 },
    { id: 'reggio', name: 'Reggio Calabria', zone: 'sud', lat: 38.1114, lon: 15.6619 },

    { id: 'palermo', name: 'Palermo', zone: 'isole', lat: 38.1157, lon: 13.3615 },
    { id: 'catania', name: 'Catania', zone: 'isole', lat: 37.5079, lon: 15.0830 },
    { id: 'cagliari', name: 'Cagliari', zone: 'isole', lat: 39.2238, lon: 9.1217 }
  ]
};

/* Gruppi di zona mostrati negli elenchi Marche e Italia: [chiave, titolo]. */
window.ZONES = {
  marche: [['costa', 'Costa'], ['colline', 'Colline e valli'], ['appennino', 'Appennino']],
  italia: [['nord', 'Nord'], ['centro', 'Centro'], ['sud', 'Sud'], ['isole', 'Isole']]
};
