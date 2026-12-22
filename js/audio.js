"use strict";
/* ============================================================================
   CallYourShot — js/audio.js  ·  Modulo audio UNICO (M5.2)
   ----------------------------------------------------------------------------
   Un solo AudioContext, un solo master gain, un solo mute, per TUTTI i giochi
   e per il motore.
     window.CYS_AUDIO          il modulo
     window.H2_AUDIO           alias di compatibilita' (Hurdles, Brick Breaker,
                               Fly Jet, Popped Bubbles continuano a funzionare)
   API usata dai giochi (H2_AUDIO):
     avvia()            sblocca l'audio al primo gesto (ritorna il ctx)
     eMuto()            true se l'audio e' muto
     toggleMute()       inverte il mute (persistente in localStorage)
     salto() monetina() atterraggio() morte() traguardo()
     ferma()            ferma la musica (i SFX restano)
     zona("prato"|"deserto")   cambia tema musicale (Hurdles)
     musica("prato"|"deserto"|"spazio")   avvia un tema
   API usata da Sky Streak:
     sparo() esplosione() colpoSubito() allarme() vittoria() sconfitta()
   API usata dal MOTORE:
     verdetto()         il suono unico del responso
   ----------------------------------------------------------------------------
   Nota: i suoni di Sky Streak sono gli stessi che main.js sintetizzava da solo
   (stesse frequenze/durate), solo spostati qui: main.js viene svuotato del
   blocco audio e chiama questo modulo.
   ============================================================================ */
(function () {

  var CHIAVE_MUTO = "cys_audio_muted";
  var VOLUME_MASTER = 0.55;

  var ctx = null, master = null;
  var muto = (localStorage.getItem(CHIAVE_MUTO) === "1") ||
             (localStorage.getItem("h2_audio_muted") === "1");

  /* ----------------------------- motore audio ----------------------------- */

  function _ctx() {
    if (!ctx) {
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = VOLUME_MASTER;
        master.connect(ctx.destination);
      } catch (e) { ctx = null; master = null; }
    }
    if (ctx && ctx.state === "suspended") { try { ctx.resume(); } catch (e) {} }
    return ctx;
  }
  function _attivo() { return !muto && _ctx(); }

  function _tono(freq, durata, tipo, vol, ritardo, freqFine) {
    var c = _attivo(); if (!c) return;
    var t0 = c.currentTime + (ritardo || 0);
    var o = c.createOscillator(), g = c.createGain();
    o.type = tipo || "sine";
    o.frequency.setValueAtTime(freq, t0);
    if (freqFine) o.frequency.exponentialRampToValueAtTime(Math.max(1, freqFine), t0 + durata);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol || 0.15, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + durata);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + durata + 0.02);
  }

  function _rumore(durata, taglio, vol) {
    var c = _attivo(); if (!c) return;
    var n = Math.max(1, Math.floor(c.sampleRate * durata));
    var buf = c.createBuffer(1, n, c.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
    var s = c.createBufferSource(); s.buffer = buf;
    var f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = taglio || 900;
    var g = c.createGain();
    g.gain.setValueAtTime(vol || 0.2, c.currentTime);
    s.connect(f); f.connect(g); g.connect(master);
    s.start();
  }

  function _arpeggio(nota, versoAlto) {
    var semi = versoAlto ? [0, 4, 7, 12] : [12, 7, 4, 0];
    for (var i = 0; i < semi.length; i++) {
      _tono(nota * Math.pow(2, semi[i] / 12), 0.4, "triangle", 0.18, i * 0.13);
    }
  }

  /* ------------------------------ SFX comuni ------------------------------ */

  function salto() { _tono(330, 0.10, "triangle", 0.18, 0, 620); }
  function monetina() {
    _tono(988, 0.06, "square", 0.10);
    _tono(1319, 0.12, "square", 0.10, 0.055);
  }
  function atterraggio() { _tono(150, 0.08, "sine", 0.22, 0, 70); }
  function morte() { _tono(260, 0.35, "sawtooth", 0.16, 0, 60); }
  function traguardo() { _arpeggio(523, true); }
  function sconfitta() { _arpeggio(392, false); }
  /* il suono unico del responso (motore): campanellino neutro, due note */
  function verdetto() {
    _tono(587.33, 0.16, "sine", 0.16);
    _tono(783.99, 0.26, "sine", 0.14, 0.09);
  }
/* SFX di gioco condivisi (M5.4) */
  function colpo()     { _tono(220, 0.05, "square", 0.10, 0, 140); }       /* rimbalzo barra / tocco */
  function scoppio(n)  {                                                    /* pitch sale col gruppo */
    var f = 420 + Math.min(6, (n || 1)) * 70;
    _tono(f, 0.07, "triangle", 0.14, 0, f * 1.8);
  }
  function catena()    { _tono(660, 0.05, "square", 0.08); _tono(880, 0.05, "square", 0.08, 0.05); }
  function rimbalzo()  { _tono(520, 0.04, "sine", 0.08); }
  function ping()      { _tono(1760, 0.12, "sine", 0.10); _tono(2637, 0.10, "sine", 0.06, 0.03); } /* metallo, oro */
  function capsula()   { _arpeggio(659, true); }
  function lampo()     { _rumore(0.12, 1800, 0.12); }
  function campanella(){ _tono(1047, 0.20, "sine", 0.12); _tono(1568, 0.25, "sine", 0.08, 0.06); } /* traguardo parziale */
  /* --------------------------- SFX di Sky Streak --------------------------- */

  function sparo() { _tono(880, 0.08, "square", 0.09, 0, 220); }
  function esplosione() { _rumore(0.25, 900, 0.25); }
  function colpoSubito() { _tono(200, 0.30, "sawtooth", 0.22, 0, 55); }
  function vittoria() { _arpeggio(523, true); }
  function allarme() {
    _tono(660, 0.25, "square", 0.12, 0, 880);
    _tono(660, 0.25, "square", 0.12, 0.35, 880);
  }

  /* ------------------------------- musica --------------------------------- */

  /* Sequencer minimale: 16 passi, coda di note in scala. */
  var TEMI = {
    prato:   { bpm: 112, radice: 261.63, scala: [0, 2, 4, 7, 9],       // pentatonica C
               melodia: [0, -1, 2, 3, -1, 4, 2, -1, 0, 3, -1, 2, 4, -1, 3, -1],
               percussione: true },
    deserto: { bpm: 96,  radice: 293.66, scala: [0, 1, 3, 5, 7, 8, 10], // frigio D
               melodia: [0, -1, 1, 3, -1, 2, 1, -1, 0, 4, -1, 3, 2, -1, 1, -1],
               percussione: true },
    spazio:  { bpm: 128, radice: 220.00, scala: [0, 3, 5, 7, 10],      // minore pent.
               melodia: [0, 2, -1, 1, 3, -1, 4, 2, -1, 3, 1, -1, 0, 2, -1, 4],
               percussione: true }
  };
  var mus = { timer: null, tema: null, passo: 0, prossimo: 0 };

  function _nota(deg, ottava) {
    var t = mus.tema;
    var s = t.scala[((deg % t.scala.length) + t.scala.length) % t.scala.length];
    return t.radice * Math.pow(2, (s + 12 * (ottava || 0)) / 12);
  }

  function _tick() {
    if (!mus.tema || muto || !ctx) return;
    var t = mus.tema;
    var passoDur = 60 / t.bpm / 4;             /* sedicesimi */
    while (mus.prossimo < ctx.currentTime + 0.12) {
      var p = mus.passo % 16;
      var nota = t.melodia[p];
      if (nota >= 0) {
        var f = _nota(nota, 0);
        _tono(f, passoDur * 1.8, "square", 0.055, mus.prossimo - ctx.currentTime);
      }
      if (p % 4 === 0) _tono(_nota(0, -2), passoDur * 3.5, "triangle", 0.10, mus.prossimo - ctx.currentTime);
      if (t.percussione && p % 2 === 0) _rumore(0.03, 6000, 0.035);
      mus.passo++;
      mus.prossimo += passoDur;
    }
  }

  function musica(nome) {
    ferma();
    if (!nome) return;
    var t = TEMI[nome]; if (!t) return;
    if (!_attivo()) return;
    mus.tema = t; mus.passo = 0; mus.prossimo = ctx.currentTime + 0.05;
    mus.timer = setInterval(_tick, 60);
  }
  function zona(nome) { if (nome && TEMI[nome]) musica(nome); }
  function ferma() {
    if (mus.timer) { clearInterval(mus.timer); mus.timer = null; }
    mus.tema = null;
  }

  /* ------------------------------- pubblica ------------------------------- */

  var API = {
    avvia: function () { return _ctx(); },
    eMuto: function () { return muto; },
    toggleMute: function () {
      muto = !muto;
      try {
        localStorage.setItem(CHIAVE_MUTO, muto ? "1" : "0");
        localStorage.setItem("h2_audio_muted", muto ? "1" : "0");
      } catch (e) {}
      if (muto) ferma();
      return muto;
    },
    /* SFX comuni */
    salto: salto, monetina: monetina, atterraggio: atterraggio,
    morte: morte, traguardo: traguardo, verdetto: verdetto,
    /* SFX di gioco condivisi (M5.4) */
    colpo: colpo, scoppio: scoppio, catena: catena, rimbalzo: rimbalzo,
    ping: ping, capsula: capsula, lampo: lampo, campanella: campanella,
    /* SFX Sky Streak */
    sparo: sparo, esplosione: esplosione, colpoSubito: colpoSubito,
    allarme: allarme, vittoria: vittoria, sconfitta: sconfitta,
    /* musica */
    musica: musica, zona: zona, ferma: ferma,
    /* comodita': esegue un SFX per nome se esiste */
    sfx: function (nome) { if (typeof API[nome] === "function") API[nome](); }
  };

  window.CYS_AUDIO = API;
  window.H2_AUDIO = API;      /* alias di compatibilita' */

})();
