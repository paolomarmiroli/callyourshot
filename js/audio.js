"use strict";
/* ============================================================================
   CallYourShot — js/audio.js
   M5.4 — MODULO AUDIO UNICO (CYS_AUDIO, alias H2_AUDIO per i giochi)
   ----------------------------------------------------------------------------
   Cosa contiene:
   - un solo AudioContext, un solo master gain, un solo mute in localStorage
     (legge/scive sia "cys_audio_muted" sia la vecchia "h2_audio_muted");
   - SFX comuni: salto, monetina, atterraggio, morte, traguardo, verdetto;
   - SFX Sky Streak: sparo, esplosione, colpoSubito, allarme, vittoria, sconfitta;
   - SFX condivisi M5.4: colpo, scoppio(n), catena, rimbalzo, ping, capsula,
     lampo, campanella;
   - musica(tema) con tre temi: "prato", "deserto", "spazio";
     zona(tema) cambia tema se la musica e' gia' partita; ferma() la spegne;
   - sblocco globale: il primo tocco/tasto sulla pagina crea e riprende
     l'AudioContext (serve a Sky Streak, che suona dal ciclo di gioco e non
     dentro un gesto dell'utente).
   ------------------------------------------------------------
   ATTENZIONE: questo file e' scritto in JS classico (var, function, nessun
   operatore spread "..."): e' proprio quello che, nell'ultima versione, dava
   "SyntaxError: Unexpected token '...'" e impediva il caricamento di tutto
   l'audio. Qui non c'e' nessun "..." nel codice.
   ============================================================================ */
(function () {

  var CHIAVE_MUTO = "cys_audio_muted";
  var CHIAVE_MUTO_VECCHIA = "h2_audio_muted";

  var ctx = null;
  var master = null;
  var muto = false;

  /* ------------------------------ mute ---------------------------------- */

  function _leggiMuto() {
    try {
      var v = localStorage.getItem(CHIAVE_MUTO);
      if (v === null) v = localStorage.getItem(CHIAVE_MUTO_VECCHIA);
      return v === "1" || v === "true";
    } catch (e) { return false; }
  }
  function _scriviMuto() {
    try {
      localStorage.setItem(CHIAVE_MUTO, muto ? "1" : "0");
      localStorage.setItem(CHIAVE_MUTO_VECCHIA, muto ? "1" : "0");
    } catch (e) {}
  }

  muto = _leggiMuto();

  /* --------------------------- AudioContext ----------------------------- */

  function _ctx() {
    if (!ctx) {
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = muto ? 0 : 1;
        master.connect(ctx.destination);
      } catch (e) { ctx = null; master = null; }
    }
    if (ctx && ctx.state === "suspended") {
      try { ctx.resume(); } catch (e) {}
    }
    return ctx;
  }

  function avvia() { return _ctx(); }
  function eMuto() { return muto; }

  function toggleMute() {
    muto = !muto;
    _scriviMuto();
    if (master) {
      try { master.gain.value = muto ? 0 : 1; } catch (e) {}
    }
    return muto;
  }

  /* ------------------------------ suoni -------------------------------- */

  function _tonoAbs(freq, dur, tipo, vol, t0, freqFine) {
    var c = _ctx();
    if (!c || !master) return;
    try {
      var o = c.createOscillator();
      var g = c.createGain();
      o.type = tipo || "sine";
      o.frequency.setValueAtTime(Math.max(1, freq), t0);
      if (freqFine) {
        o.frequency.exponentialRampToValueAtTime(Math.max(1, freqFine), t0 + dur);
      }
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol), t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g);
      g.connect(master);
      o.start(t0);
      o.stop(t0 + dur + 0.03);
    } catch (e) {}
  }

  function _tono(freq, dur, tipo, vol, ritardo, freqFine) {
    var c = _ctx();
    if (!c) return;
    _tonoAbs(freq, dur, tipo, vol, c.currentTime + (ritardo || 0), freqFine);
  }

  var _bufRumore = null;
  function _rumore(dur, freqFiltro, vol, ritardo) {
    var c = _ctx();
    if (!c || !master) return;
    try {
      if (!_bufRumore) {
        var len = Math.floor(c.sampleRate * 1);
        _bufRumore = c.createBuffer(1, len, c.sampleRate);
        var d = _bufRumore.getChannelData(0);
        for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      }
      var src = c.createBufferSource();
      src.buffer = _bufRumore;
      var f = c.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = freqFiltro || 1200;
      var g = c.createGain();
      var t0 = c.currentTime + (ritardo || 0);
      g.gain.setValueAtTime(Math.max(0.0001, vol || 0.1), t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f);
      f.connect(g);
      g.connect(master);
      src.start(t0);
      src.stop(t0 + dur + 0.02);
    } catch (e) {}
  }

  /* SFX comuni */
  function salto() { _tono(392, 0.12, "square", 0.09, 0, 784); }

  function monetina() {
    _tono(987.77, 0.06, "square", 0.08, 0);
    _tono(1318.51, 0.12, "square", 0.08, 0.06);
  }

  function atterraggio() { _tono(160, 0.09, "sine", 0.16, 0, 70); }

  function morte() {
    _tono(392, 0.16, "triangle", 0.14, 0);
    _tono(293.66, 0.16, "triangle", 0.14, 0.14);
    _tono(220, 0.32, "triangle", 0.14, 0.28, 110);
  }

  function traguardo() {
    var note = [523.25, 659.25, 783.99, 1046.5];
    for (var i = 0; i < note.length; i++) {
      _tono(note[i], 0.18, "triangle", 0.12, i * 0.11);
    }
  }

  function verdetto() {
    _tono(523.25, 0.12, "sine", 0.12, 0);
    _tono(783.99, 0.26, "sine", 0.12, 0.10);
  }

  /* SFX Sky Streak */
  function sparo() { _tono(880, 0.06, "square", 0.07, 0, 220); }

  function esplosione() {
    _rumore(0.25, 900, 0.16);
    _tono(120, 0.2, "sine", 0.10, 0, 50);
  }

  function colpoSubito() {
    _tono(220, 0.15, "square", 0.12, 0, 70);
    _rumore(0.1, 600, 0.10);
  }

  function allarme() {
    _tono(660, 0.12, "square", 0.07, 0);
    _tono(880, 0.12, "square", 0.07, 0.14);
  }

  function vittoria() {
    var note = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    for (var i = 0; i < note.length; i++) {
      _tono(note[i], 0.14, "triangle", 0.12, i * 0.10);
    }
  }

  function sconfitta() {
    _tono(392, 0.16, "triangle", 0.13, 0);
    _tono(329.63, 0.16, "triangle", 0.13, 0.16);
    _tono(261.63, 0.32, "triangle", 0.13, 0.32, 130.81);
  }

  /* SFX condivisi M5.4 */
  function colpo() { _tono(220, 0.05, "square", 0.10, 0, 140); }

  function scoppio(n) {
    var f = 420 + Math.min(6, (n || 1)) * 70;
    _tono(f, 0.07, "triangle", 0.14, 0, f * 1.8);
  }

  function catena() {
    _tono(660, 0.05, "square", 0.08, 0);
    _tono(880, 0.06, "square", 0.08, 0.05);
  }

  function rimbalzo() { _tono(520, 0.04, "sine", 0.08, 0); }

  function ping() {
    _tono(1760, 0.12, "sine", 0.10, 0);
    _tono(2637, 0.10, "sine", 0.06, 0.03);
  }

  function capsula() {
    _tono(659.25, 0.09, "triangle", 0.10, 0);
    _tono(880, 0.09, "triangle", 0.10, 0.08);
    _tono(1108.73, 0.16, "triangle", 0.10, 0.16);
  }

  function lampo() { _rumore(0.12, 1800, 0.12); }

  function campanella() {
    _tono(1046.5, 0.20, "sine", 0.12, 0);
    _tono(1568, 0.25, "sine", 0.08, 0.06);
  }

  /* ------------------------------ musica -------------------------------- */
  /* Ogni tema: bpm, timbro della melodia (onda), melodia e basso in Hz.
     Un passo = una croma (1/2 battito). 0 = pausa. */

  var TEMI = {
    prato: {
      bpm: 104,
      onda: "triangle",
      mel: [
        523.25, 0, 659.25, 0, 783.99, 659.25, 0, 587.33,
        523.25, 0, 659.25, 783.99, 0, 880.00, 783.99, 0
      ],
      bass: [
        130.81, 0, 0, 0, 0, 0, 0, 0,
        110.00, 0, 0, 0, 0, 0, 0, 0
      ]
    },
    deserto: {
      bpm: 96,
      onda: "sine",
      mel: [
        293.66, 0, 349.23, 0, 392.00, 440.00, 0, 392.00,
        293.66, 0, 349.23, 392.00, 0, 523.25, 440.00, 0
      ],
      bass: [
        146.83, 0, 0, 0, 0, 0, 0, 0,
        130.81, 0, 0, 0, 0, 0, 0, 0
      ]
    },
    spazio: {
      bpm: 128,
      onda: "square",
      mel: [
        440.00, 0, 659.25, 0, 880.00, 0, 659.25, 0,
        440.00, 0, 587.33, 0, 783.99, 0, 587.33, 0
      ],
      bass: [
        110.00, 0, 0, 0, 110.00, 0, 0, 0,
        98.00, 0, 0, 0, 98.00, 0, 0, 0
      ]
    }
  };

  var _mus = { timer: null, tema: null, passo: 0, prossimo: 0, inizio: 0 };

  function _tickMusica() {
    if (!_mus.tema) return;
    var c = _ctx();
    if (!c) return;
    var t = TEMI[_mus.tema];
    if (!t) return;
    var passoDur = 60 / t.bpm / 2;
    var ora = c.currentTime;
    if (_mus.prossimo < ora) _mus.prossimo = ora + 0.05;
    var guardia = 0;
    while (_mus.prossimo < ora + 0.25 && guardia < 8) {
      guardia++;
      var i = _mus.passo % t.mel.length;
      if (t.mel[i]) {
        _tonoAbs(t.mel[i], passoDur * 0.9, t.onda, 0.035, _mus.prossimo);
      }
      var bi = _mus.passo % t.bass.length;
      if (t.bass[bi]) {
        _tonoAbs(t.bass[bi], passoDur * 1.8, "sine", 0.04, _mus.prossimo);
      }
      _mus.passo++;
      _mus.prossimo += passoDur;
    }
  }

  function _fermaOra() {
    if (_mus.timer) {
      clearInterval(_mus.timer);
      _mus.timer = null;
    }
    _mus.tema = null;
  }

  function musica(tema) {
    if (!TEMI[tema]) tema = "prato";
    if (_mus.timer && _mus.tema === tema) return;
    _fermaOra();
    _mus.tema = tema;
    _mus.passo = 0;
    _mus.inizio = Date.now();
    var c = _ctx();
    _mus.prossimo = c ? (c.currentTime + 0.05) : 0;
    _mus.timer = setInterval(_tickMusica, 60);
  }

  function zona(tema) {
    if (!TEMI[tema]) return;
    if (_mus.timer && _mus.tema === tema) return;
    musica(tema);
  }

  /* Ferma la musica. Se la musica e' appena partita (meno di 800 ms) ignora
     la richiesta: evita la "gara" con il setTimeout di 2,5 s che i giochi
     lanciano a fine run (ferma() in coda non spegne il tema del gioco nuovo). */
  function ferma() {
    if (_mus.timer && _mus.inizio && (Date.now() - _mus.inizio) < 800) return;
    _fermaOra();
  }

  /* ------------------------------- API ---------------------------------- */

  var API = {
    avvia: avvia,
    eMuto: eMuto,
    toggleMute: toggleMute,
    ferma: ferma,
    musica: musica,
    zona: zona,
    /* comuni */
    salto: salto, monetina: monetina, atterraggio: atterraggio,
    morte: morte, traguardo: traguardo, verdetto: verdetto,
    /* condivisi M5.4 */
    colpo: colpo, scoppio: scoppio, catena: catena, rimbalzo: rimbalzo,
    ping: ping, capsula: capsula, lampo: lampo, campanella: campanella,
    /* Sky Streak */
    sparo: sparo, esplosione: esplosione, colpoSubito: colpoSubito,
    allarme: allarme, vittoria: vittoria, sconfitta: sconfitta,
    /* comodita': esegue un SFX per nome se esiste */
    sfx: function (nome, arg) {
      if (typeof API[nome] === "function") API[nome](arg);
    }
  };

  window.CYS_AUDIO = API;
  window.H2_AUDIO = API;

  /* ---------------------- sblocco globale dell'audio -------------------- */
  /* Il primo tocco/tasto sulla pagina crea e riprende l'AudioContext.
     Serve a tutti i giochi, in particolare a Sky Streak (Phaser), i cui
     suoni partono dal ciclo di gioco e quindi non da un gesto dell'utente. */
  if (typeof document !== "undefined") {
    var _sbloccaAudio = function () {
      try { API.avvia(); } catch (e) {}
      document.removeEventListener("pointerdown", _sbloccaAudio, true);
      document.removeEventListener("touchstart", _sbloccaAudio, true);
      document.removeEventListener("keydown", _sbloccaAudio, true);
    };
    document.addEventListener("pointerdown", _sbloccaAudio, true);
    document.addEventListener("touchstart", _sbloccaAudio, true);
    document.addEventListener("keydown", _sbloccaAudio, true);
  }

})();
