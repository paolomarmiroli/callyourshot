"use strict";
/* ============================================================================
   CallYourShot — js/hurdles/audio.js — REV.B (16/12)
   Musica meno monotona + fix export "zona" (era zona:'prato' stringa nella
   copia precedente corrotta -> "H2_AUDIO.zona is not a function").
   ----------------------------------------------------------------------------
   NOVITA' REV.B:
   - Struttura A/B: due sezioni melodiche alternate ogni 32 sedicesimi
   - Basso accordale progressivo (progressione di gradi, non nota fissa)
   - Hi-hat in ottavi + snare sul backbeat (sezione B) — groove
   - Abbellimenti progressivi: note di passaggio casuali che aumentano
     col progredire della run (ogni giro si aggiunge "pepe")
   - Deserto: melodia con bending (glide) e scala modale — teso
   - API IDENTICA alla rev.A: avvia/zona/fine/ferma/salto/atterraggio/
     monetina/morte/traguardo/bannerZona/toggleMute/eMuto
   Installazione: sostituire INTEGRALMENTE js/hurdles/audio.js.
   hurdles.js non richiede nessuna modifica (le API non cambiano).
   ============================================================================ */
var H2_AUDIO = (function () {

  /* ------------------------------ stato ---------------------------------- */

  var AC = null;
  var masterGain = null, musicGain = null, sfxGain = null;
  var avviato = false;
  var muted = false;
  var _zona = "prato";          /* stato interno (nome diverso dall'API) */
  var timerMusica = 0;
  var bpm = 116;
  var passo = 0;                /* sedicesimo globale */
  var giro = 0;                 /* quante battute di 32 completate */
  var pitchCounter = 0;
  var tickFine = false;
  var snareBuf = null;
  var ornamentoSeed = 12345;    /* LCG per gli abbellimenti */

  try { muted = (localStorage.getItem("h2_audio_muted") === "1"); }
  catch (e) { muted = false; }

  /* ------------------------- infrastruttura WebAudio -------------------- */

  function _init() {
    if (AC) return true;
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return false;
    AC = new Ctx();
    masterGain = AC.createGain();
    masterGain.gain.value = muted ? 0 : 0.55;
    masterGain.connect(AC.destination);
    musicGain = AC.createGain();
    musicGain.gain.value = 0.5;
    musicGain.connect(masterGain);
    sfxGain = AC.createGain();
    sfxGain.gain.value = 0.9;
    sfxGain.connect(masterGain);
    /* buffer di rumore per lo snare */
    var len = Math.floor(AC.sampleRate * 0.18);
    snareBuf = AC.createBuffer(1, len, AC.sampleRate);
    var d = snareBuf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    return true;
  }

  function _resume() { if (AC && AC.state === "suspended") AC.resume(); }
  function _freq(n) { return 440 * Math.pow(2, (n - 69) / 12); }

  /* ------------------------------ voci ----------------------------------- */

  function _nota(freq, dur, vol, dest, tipo, glideTo) {
    if (!AC) return;
    var o = AC.createOscillator();
    var g = AC.createGain();
    var t = AC.currentTime;
    o.type = tipo || "square";
    o.frequency.setValueAtTime(freq, t);
    if (glideTo) o.frequency.linearRampToValueAtTime(glideTo, t + dur * 0.9);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(dest || musicGain);
    o.start(t); o.stop(t + dur + 0.05);
  }

  function _kick(dur, vol) {
    if (!AC) return;
    var o = AC.createOscillator();
    var g = AC.createGain();
    var t = AC.currentTime;
    o.type = "sine";
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(45, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(musicGain);
    o.start(t); o.stop(t + dur + 0.05);
  }

  function _snare(vol) {
    if (!AC || !snareBuf) return;
    var s = AC.createBufferSource();
    var g = AC.createGain();
    var f = AC.createBiquadFilter();
    f.type = "highpass"; f.frequency.value = 1800;
    s.buffer = snareBuf;
    g.gain.setValueAtTime(vol, AC.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + 0.15);
    s.connect(f); f.connect(g); g.connect(musicGain);
    s.start();
  }

  function _hat(vol) {
    if (!AC || !snareBuf) return;
    var s = AC.createBufferSource();
    var g = AC.createGain();
    var f = AC.createBiquadFilter();
    f.type = "highpass"; f.frequency.value = 7000;
    s.buffer = snareBuf;
    g.gain.setValueAtTime(vol, AC.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + 0.04);
    s.connect(f); f.connect(g); g.connect(musicGain);
    s.start();
  }

  /* ------------------------------ temi ------------------------------------ */
  /* Scale: prato pentatonica maggiore su C; deserto modale (frigio-ish) su D */

  var SCALA_PRATO   = [60, 62, 64, 67, 69, 72];
  var SCALA_DESERTO = [50, 51, 53, 55, 57, 60];

  /* melodie: gradi della scala, -1 = pausa. Sezione A e B da 32 step */
  var MELO_PRATO_A = [
    4,-1, 2,-1, 4,-1, 5,-1,  3,-1, 4,-1, 2,-1, 0,-1,
    4,-1, 2,-1, 5,-1, 4,-1,  2,-1, 3,-1, 4,-1,-1,-1
  ];
  var MELO_PRATO_B = [
    3,-1, 4,-1, 5,-1, 4,-1,  3,-1, 2,-1, 0,-1,-1,-1,
    3,-1, 4,-1, 5,-1, 7>=6?5:5, 4,-1,  5,-1, 4,-1, 3,-1, 2,-1,-1,-1,-1
  ];
  var MELO_DESERTO_A = [
    -1,-1, 3,-1, -1,-1, 4,-1,  -1,-1, 2,-1, -1,-1, 3,-1,
    -1,-1, 3,-1, -1,-1, 4,-1,  -1,-1, 5,-1,  4,-1,-1,-1
  ];
  var MELO_DESERTO_B = [
    -1,-1, 4,-1, -1, 5,-1, -1,  -1,-1, 3,-1, -1,-1, 2,-1,
    -1,-1, 4,-1, -1, 5,-1, -1,  4,-1, 3,-1,  2,-1,-1,-1
  ];

  /* basso: un grado per battere (4 step). 8 battute per giro A+B */
  var BASSO_PRATO   = [0, 0, 3, 3, 2, 2, 4, 4];
  var BASSO_DESERTO = [0, 0, 1, 1, 0, 0, 2, 2];

  /* --------------------------- sequencer --------------------------------- */

  function _lcg() {
    ornamentoSeed = (ornamentoSeed * 1664525 + 1013904223) >>> 0;
    return ornamentoSeed / 4294967296;
  }

  function _step() {
    if (!AC || muted) return;

    var scala, meloA, meloB, basso, swingDeserto;
    if (_zona === "deserto") {
      scala = SCALA_DESERTO; meloA = MELO_DESERTO_A; meloB = MELO_DESERTO_B;
      basso = BASSO_DESERTO; swingDeserto = true;
    } else {
      scala = SCALA_PRATO; meloA = MELO_PRATO_A; meloB = MELO_PRATO_B;
      basso = BASSO_PRATO; swingDeserto = false;
    }

    var p = passo % 64;                      /* giro A (0-31) poi B (32-63) */
    var sezioneB = (p >= 32);
    var q = sezioneB ? p - 32 : p;           /* posizione nella sezione */
    var inGiro = Math.floor(passo / 64);

    /* --- basso: un battuta ogni 4 step, progressione per grado --- */
    if (p % 4 === 0) {
      var battuta = Math.floor(p / 4);      /* 0..7 */
      var nB = scala[basso[battuta]] - 12;
      _nota(_freq(nB), swingDeserto ? 0.55 : 0.34, 0.16, musicGain, "triangle");
    }

    /* --- melodia --- */
    var melo = sezioneB ? meloB : meloA;
    var m = melo[q];
    if (m >= 0) {
      var nM = scala[Math.min(m, scala.length - 1)];
      var dur = swingDeserto ? 0.42 : 0.18;
      var vol = swingDeserto ? 0.11 : 0.13;
      /* nel deserto: bending verso mezza sotto (colore modale) */
      if (swingDeserto) {
        _nota(_freq(nM), dur, vol, musicGain, "square", _freq(nM) * 0.944);
      } else {
        _nota(_freq(nM), dur, vol, musicGain, "square");
      }
    }

    /* --- batteria --- */
    if (p % 4 === 0) _kick(0.14, 0.22);
    if (p % 2 === 0) _hat((p % 8 === 4) ? 0.06 : 0.035);
    if (sezioneB && (q === 4 || q === 12 || q === 20 || q === 28)) _snare(0.10);

    /* --- abbellimenti progressivi: piu' la run va, piu' note di passaggio ---
       (negli ultimi giri la melodia "fa i capricci": mai monotona uguale) */
    if (m === -1 && q % 2 === 1) {
      var pepe = Math.min(0.05 + inGiro * 0.015, 0.18);
      if (_lcg() < pepe) {
        var gr = Math.floor(_lcg() * scala.length);
        _nota(_freq(scala[gr] + 12), 0.09, 0.07, musicGain, "square");
      }
    }

    /* --- fill a fine giro: rullino di snare sugli ultimi 4 step di B --- */
    if (sezioneB && q >= 28 && q % 1 === 0 && (q === 28 || q === 29 || q === 30 || q === 31)) {
      _snare(0.05 + (q - 28) * 0.02);
    }

    /* --- tic-tac finale (dopo i 2200 m, attivato dal gioco) --- */
    if (tickFine && (p % 4 === 0)) {
      _nota(1800, 0.03, 0.05, musicGain, "square");
    }

    passo++;
    if (p === 63) giro++;
  }

  /* ------------------------------ API musica ----------------------------- */

  function avvia() {
    if (avviato) { _resume(); return; }
    if (!_init()) return;
    avviato = true;
    _resume();
    var msStep = (60 / bpm / 4) * 1000;
    timerMusica = setInterval(_step, msStep);
  }

  function zona(z) {
    if (typeof z !== "string") return;      /* robustezza anti-copia-corrotta */
    if (z === _zona) return;
    _zona = z;
    if (AC && !muted) _nota(_freq(72), 0.4, 0.10, musicGain, "triangle");
  }

  function fine(attiva) { tickFine = !!attiva; }

  function ferma() {
    if (timerMusica) { clearInterval(timerMusica); timerMusica = 0; }
    passo = 0; giro = 0; tickFine = false; pitchCounter = 0;
    if (AC) {
      try { AC.close(); AC = null; avviato = false; }
      catch (e) {}
    }
  }

  /* ------------------------------ SFX ------------------------------------ */

  function salto() {
    if (!AC || muted) return;
    _nota(330, 0.18, 0.22, sfxGain, "square", 660);
  }
  function atterraggio() {
    if (!AC || muted) return;
    _nota(180, 0.10, 0.15, sfxGain, "triangle", 90);
  }
  function monetina() {
    if (!AC || muted) return;
    var n = 72 + [0, 2, 4, 7, 9][pitchCounter % 5] + 12 * Math.floor(pitchCounter / 5);
    pitchCounter++;
    _nota(_freq(n), 0.14, 0.20, sfxGain, "square");
    _nota(_freq(n + 7), 0.10, 0.12, sfxGain, "square");
  }
  function morte() {
    if (!AC || muted) return;
    _nota(_freq(62), 0.9, 0.22, sfxGain, "sawtooth", _freq(48));
    setTimeout(function () {
      if (AC && !muted) _nota(_freq(55), 0.7, 0.18, sfxGain, "sawtooth", _freq(43));
    }, 300);
  }
  function traguardo() {
    if (!AC || muted) return;
    var seq = [60, 64, 67, 72];
    for (var i = 0; i < seq.length; i++) {
      (function (n, d) {
        setTimeout(function () {
          if (AC && !muted) _nota(_freq(n), 0.22, 0.20, sfxGain, "square");
        }, d);
      })(seq[i], i * 110);
    }
  }
  function bannerZona() {
    if (!AC || muted) return;
    _nota(_freq(55), 0.5, 0.16, sfxGain, "triangle");
    _nota(_freq(62), 0.5, 0.12, sfxGain, "triangle");
  }

  /* ------------------------------ mute ----------------------------------- */

  function toggleMute() {
    muted = !muted;
    try { localStorage.setItem("h2_audio_muted", muted ? "1" : "0"); }
    catch (e) {}
    if (masterGain) masterGain.gain.value = muted ? 0 : 0.55;
    return muted;
  }
  function eMuto() { return muted; }

  return {
    avvia: avvia,
    zona: zona,
    fine: fine,
    ferma: ferma,
    salto: salto,
    atterraggio: atterraggio,
    monetina: monetina,
    morte: morte,
    traguardo: traguardo,
    bannerZona: bannerZona,
    toggleMute: toggleMute,
    eMuto: eMuto
  };

})();

window.H2_AUDIO = H2_AUDIO;
