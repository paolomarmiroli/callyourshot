"use strict";
/* ============================================================================
   CallYourShot — js/sequenza/sequenza.js
   v1.1 — SEQUENZA DI NUMERI (canvas 2D, deterministica dal seed del giorno)
   ----------------------------------------------------------------------------
   NOVITA' v1.1 — PARAMETRIZZAZIONE DEI TESTI (IT / EN / ES):
   - Nessun testo visibile hardcoded: ogni frase passa da _S("chiave")
     (js/stringhe.js) con i segnaposto {n} {c} {t} {i} {p} {k}
     come il resto del progetto. Chiavi usate: g_seq_* .
   - La REGOLA mostrata dopo la risposta giusta passa da _regola(it):
     le espressioni numeriche (+ 3, x 2, +5 / -3) sono universali e
     restano generate; le descrizioni (fibonacci, quadrati, cubi,
     differenze, intrecciata, primi) usano chiavi g_seq_reg_*.
   - _S() ha un fallback italiano locale: se stringhe.js non ha la
     chiave, il gioco mostra comunque il testo e non una chiave grezza.
   Nessuna modifica a generatore, validatore, punteggi, contratto.

   v1.0 (invariata):
   - GENERATORE (non un archivio di quiz): 9 famiglie di regole
     (aritmetica, alternata, geometrica, fibonacci, quadrati/cubi,
     differenze crescenti, intrecciata, alternata moltiplicativa, primi);
     il seed del giorno decide famiglia per livello (1,1,2,2,3,3),
     parametri, ordine delle opzioni e distrattori;
   - DISTRATTORI PER DERIVAZIONE (si sbaglia "di poco" la regola);
   - VALIDATORE: l'item e' rifiutato se un'altra regola semplice spiega
     i termini visibili con un proseguimento diverso;
   - stesso seed = stesse sei domande per tutti i giocatori.

   GRAFICA/WOW:
   - fondale pre-renderizzato in cache (carta + grana + righe di quaderno);
   - tessera con gradiente, bisello chiaro/scuro, ombra di contatto;
   - slot "?" con bordo indaco tratteggiato e battito;
   - risposta giusta: la tessera "vola" nello slot, lampo caldo, poi
     la serie si accende a cascata a effetto domino (60 ms/cifra);
   - risposta sbagliata: scossa leggera, croce rossa, tessera spenta;
   - EFFETTI_RIDOTTI / prefers-reduced-motion: niente scossa ne' cascata.
   EFFETTI via CYS_FX con ponte _ponte.
   AUDIO: solo CYS_AUDIO (colpo, rimbalzo, campanella, catena, scoppio,
   traguardo, morte). Nessun AudioContext qui.
   HUD: CYS_HUD su striscia scura (i testi chiari restano leggibili sulla
   carta chiara) con fallback proprio.

   Contratto:
     window.avviaSequenza(seed, fine [, contenitore])
       fine -> { risolto, punti 0-100, dettaglio,
                 extra: { corrette, domande, vite, tempo_s, tentativi,
                          livello_max, causa } }
     window.SQ_infoGiorno(seed) -> { nDomande, livelli, famiglie }
   ============================================================================ */
(function () {

  var SQ_CONFIG = {
    LARGHEZZA: 480, ALTEZZA: 854,
    NUM_DOMANDE: 6,
    VITE: 3,
    TETTO_TEMPO_S: 240,
    LIVELLI: [1, 1, 2, 2, 3, 3]
  };

  /* ------------------------------ utilita' ------------------------------- */

  function _mulberry32(a) {
    a = a >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function _clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function _ora() {
    return (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
  }
  function _intero(r, lo, hi) { return lo + Math.floor(r() * (hi - lo + 1)); }
  function _mischia(arr, r) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* --------------------- testi via stringhe.js (v1.1) -------------------- */
  var _FALLBACK = {
    g_seq_hud: "sequenza",
    g_seq_hud_tempo: "tempo",
    g_seq_nome: "La Sequenza",
    g_seq_intro_tit2: "DI NUMERI",
    g_seq_intro1: "Guarda la serie di numeri.",
    g_seq_intro2: "Trova la regola che li lega.",
    g_seq_intro3: "Scegli il numero che viene dopo.",
    g_seq_meta: "6 sequenze · 3 vite · 4 minuti",
    g_seq_giorno: "stesso schema per tutti, oggi",
    g_seq_tocca: "tocca per iniziare",
    g_seq_domanda: "quale numero completa la serie?",
    g_seq_riprova: "no: riprova",
    g_seq_vite_rimaste: "vite rimaste: {n}",
    g_seq_ok_tit: "SEQUENZE COMPLETE",
    g_seq_ko_tit: "SEQUENZE FINITE",
    g_seq_corrette: "{c}/{n} corrette",
    g_seq_tempo_tent: "in {t} s · {k} tentativi",
    g_seq_punti: "PUNTI {p}",
    g_seq_det_v: "tutte le {n} sequenze risolte in {t} s",
    g_seq_det_m: "fermata alla sequenza {i}/{n}, {c} corrette",
    g_seq_causa_vite: "vite esaurite",
    g_seq_causa_tempo: "tempo scaduto",
    /* nuove: descrizione della regola */
    g_seq_regola: "regola: {r}",
    g_seq_reg_fib: "somma degli ultimi due",
    g_seq_reg_quadrati: "quadrati",
    g_seq_reg_cubi: "cubi",
    g_seq_reg_diff: "differenza +1 a ogni passo",
    g_seq_reg_intrecciata: "due serie alternate (+{p} e +{q})",
    g_seq_reg_primi: "numeri primi"
  };

  function _S(chiave, params) {
    var s = null;
    if (typeof window.S === "function") {
      try { s = params ? window.S(chiave, params) : window.S(chiave); } catch (e) { s = null; }
    } else if (typeof S === "function") {
      try { s = params ? S(chiave, params) : S(chiave); } catch (e) { s = null; }
    }
    if (typeof s === "string" && s !== chiave && s.indexOf("{") < 0) return s;
    var it = _FALLBACK[chiave];
    if (it == null) return (typeof s === "string" ? s : chiave);
    if (!params) return it;
    return it.replace(/\{(\w+)\}/g, function (m, k) { return params[k] != null ? params[k] : m; });
  }

  /* traduzione della regola mostrata alla soluzione:
     - le famiglie con espressione numerica (+ 3, x 2, +5 / -3) restano
       universali e usano la stringa generata;
     - le famiglie descrittive usano una chiave di stringhe.js. */
  var _REG_CHIAVI = {
    fibonacci: "g_seq_reg_fib",
    quadrati: "g_seq_reg_quadrati",
    differenze: "g_seq_reg_diff",
    primi: "g_seq_reg_primi"
  };
  function _regola(it) {
    if (!it) return "";
    if (it.famiglia === "quadrati") {
      return it.regola === "cubi" ? _S("g_seq_reg_cubi") : _S("g_seq_reg_quadrati");
    }
    if (it.famiglia === "intrecciata") {
      /* il generatore salva la regola come "due serie alternate (+p e +q)" */
      var m = /\(\+(\d+)\s+e\s+\+(\d+)\)/.exec(it.regola || "");
      if (m) return _S("g_seq_reg_intrecciata", { p: m[1], q: m[2] });
      return it.regola || "";
    }
    var k = _REG_CHIAVI[it.famiglia];
    if (k) return _S(k);
    return it.regola || "";
  }

  function _ponte(nome, a, b, c, d) {
    if (!window.CYS_FX) return;
    var f = window.CYS_FX[nome];
    if (typeof f !== "function") return;
    try { f(a, b, c, d); } catch (e) { /* effetti non critici */ }
  }
  function _suono(nome, arg) {
    if (!window.CYS_AUDIO) return;
    var f = window.CYS_AUDIO[nome];
    if (typeof f !== "function") return;
    try { f(arg); } catch (e) { /* audio non critico */ }
  }

  /* =========================================================================
     GENERATORE DI SEQUENZE
     Ogni famiglia restituisce { termini[5], risposta, passo, regola }.
     ========================================================================= */

  var PRIMI = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71];

  var FAMIGLIE = [
    { id: "aritmetica", liv: 1, gen: function (r, liv) {
      var a = _intero(r, 2, 12);
      var d = _intero(r, 2, liv >= 3 ? 11 : 7);
      var t = [], i;
      for (i = 0; i < 5; i++) t.push(a + d * i);
      return { termini: t, risposta: a + d * 5, passo: d, regola: "+ " + d };
    }},

    { id: "alternata", liv: 1, gen: function (r, liv) {
      var a = _intero(r, 10, 17);
      var p = _intero(r, 5, 9);
      var q = _intero(r, 2, 4);
      var t = [a], i;
      for (i = 0; i < 4; i++) t.push(t[t.length - 1] + (i % 2 === 0 ? p : -q));
      return { termini: t, risposta: t[4] + p, passo: p, regola: "+" + p + " / -" + q };
    }},

    { id: "geometrica", liv: 2, gen: function (r, liv) {
      var k = (liv >= 3 && r() < 0.5) ? 3 : 2;
      var a = (k === 2) ? _intero(r, 2, 4) : _intero(r, 1, 2);
      var t = [], v = a, i;
      for (i = 0; i < 4; i++) { t.push(v); v *= k; }
      return { termini: t, risposta: v, passo: Math.max(1, Math.round(v / k - t[3])),
               regola: "x " + k };
    }},

    { id: "fibonacci", liv: 2, gen: function (r, liv) {
      var x = _intero(r, 1, 4), y = _intero(r, 2, 6);
      if (x === y) y += 1;
      var t = [x, y], i;
      while (t.length < 5) t.push(t[t.length - 1] + t[t.length - 2]);
      return { termini: t, risposta: t[4] + t[3], passo: t[3],
               regola: "somma degli ultimi due" };
    }},

    { id: "quadrati", liv: 2, gen: function (r, liv) {
      var cubi = (liv >= 3 && r() < 0.4);
      var n0 = cubi ? _intero(r, 1, 2) : _intero(r, 2, 4);
      var t = [], i;
      for (i = 0; i < 5; i++) {
        var n = n0 + i;
        t.push(cubi ? n * n * n : n * n);
      }
      var m = n0 + 5;
      return { termini: t, risposta: cubi ? m * m * m : m * m,
               passo: Math.max(1, Math.abs((cubi ? m * m * m : m * m) - t[4])),
               regola: cubi ? "cubi" : "quadrati" };
    }},

    { id: "differenze", liv: 2, gen: function (r, liv) {
      var a = _intero(r, 2, 9), df = _intero(r, 2, 4);
      var t = [a], i;
      for (i = 0; i < 4; i++) { t.push(t[t.length - 1] + df); df++; }
      return { termini: t, risposta: t[4] + df, passo: df,
               regola: "differenza +1 a ogni passo" };
    }},

    { id: "moltalt", liv: 2, gen: function (r, liv) {
      var a = _intero(r, 1, 3), c = _intero(r, 3, 5), k = 2;
      var t = [a], i;
      for (i = 0; i < 4; i++) t.push(i % 2 === 0 ? t[t.length - 1] * k : t[t.length - 1] + c);
      return { termini: t, risposta: t[4] * k, passo: Math.max(1, t[4]),
               regola: "x" + k + " / +" + c + " alternati" };
    }},

    { id: "intrecciata", liv: 3, gen: function (r, liv) {
      var a = _intero(r, 2, 10), b = _intero(r, 3, 11);
      var p = _intero(r, 2, 6), q = _intero(r, 2, 6);
      if (p === q) q = (q === 2) ? 3 : q - 1;
      if (a === b) b += 1;
      var t = [a, b, a + p, b + q, a + 2 * p];
      return { termini: t, risposta: b + 2 * q, passo: q,
               regola: "due serie alternate (+" + p + " e +" + q + ")" };
    }},

    { id: "primi", liv: 3, gen: function (r, liv) {
      var i0 = _intero(r, 0, 4);
      var t = PRIMI.slice(i0, i0 + 5);
      var ris = PRIMI[i0 + 5];
      return { termini: t, risposta: ris, passo: Math.max(1, ris - t[4]),
               regola: "numeri primi" };
    }}
  ];

  /* regole semplici che spiegano i termini visibili: se due danno
     proseguimenti diversi, l'item e' ambiguo e viene scartato */
  function _regoleValide(t) {
    var out = [], n = t.length, d = [], i;
    for (i = 1; i < n; i++) d.push(t[i] - t[i - 1]);

    var arit = true;
    for (i = 1; i < d.length; i++) if (d[i] !== d[0]) arit = false;
    if (arit) out.push({ nome: "aritmetica", prossimo: t[n - 1] + d[0] });

    var geo = true, k = null;
    for (i = 1; i < n; i++) {
      if (t[i - 1] === 0 || t[i] % t[i - 1] !== 0) { geo = false; break; }
      var kk = t[i] / t[i - 1];
      if (k === null) k = kk; else if (kk !== k) { geo = false; break; }
    }
    if (geo && k !== null && k >= 2) out.push({ nome: "geometrica", prossimo: t[n - 1] * k });

    if (d.length >= 3) {
      var alt = true;
      for (i = 2; i < d.length; i++) if (d[i] !== d[i % 2]) alt = false;
      if (alt) out.push({ nome: "alternata", prossimo: t[n - 1] + d[(n - 1) % 2] });
    }

    if (n >= 4) {
      var fib = true;
      for (i = 2; i < n; i++) if (t[i] !== t[i - 1] + t[i - 2]) fib = false;
      if (fib) out.push({ nome: "fibonacci", prossimo: t[n - 1] + t[n - 2] });
    }

    if (d.length >= 3) {
      var dc = true, dd = d[1] - d[0];
      for (i = 2; i < d.length; i++) if (d[i] - d[i - 1] !== dd) dc = false;
      if (dc) out.push({ nome: "differenze", prossimo: t[n - 1] + d[d.length - 1] + dd });
    }

    return out;
  }

  function _scegliFamiglia(r, liv) {
    var cand = [];
    for (var i = 0; i < FAMIGLIE.length; i++) if (FAMIGLIE[i].liv <= liv) cand.push(FAMIGLIE[i]);
    return cand[Math.floor(r() * cand.length)];
  }

  function _distrattori(r, it, vietati) {
    var ris = it.risposta;
    var p = it.passo || 1;
    var grezzi = [
      ris + p, ris - p, ris + 1, ris - 1, ris + p + 1, ris - p - 1,
      ris + 2, ris - 2, Math.round(ris * 1.5), ris + p * 2, ris - p * 2
    ];
    var visti = {}, buoni = [], i;
    for (i = 0; i < it.termini.length; i++) visti[it.termini[i]] = true;
    for (i = 0; i < grezzi.length; i++) {
      var v = grezzi[i];
      if (!(v > 0) || Math.floor(v) !== v) continue;
      if (v === ris || visti[v] || vietati[v]) continue;
      if (buoni.indexOf(v) >= 0) continue;
      buoni.push(v);
    }
    buoni = _mischia(buoni, r);
    var out = [], j;
    for (i = 0; i < buoni.length && out.length < 3; i++) out.push(buoni[i]);
    /* rete di sicurezza: se mancano distrattori validi, se ne aggiungono */
    j = 3;
    while (out.length < 3) {
      var vb = ris + j;
      if (!visti[vb] && !vietati[vb] && vb !== ris && out.indexOf(vb) < 0) out.push(vb);
      j++;
    }
    return out.slice(0, 3);
  }

  function _generaItem(r, liv) {
    var tent = 0, it, fam;
    while (tent < 60) {
      tent++;
      fam = _scegliFamiglia(r, liv);
      it = fam.gen(r, liv);
      var regole = _regoleValide(it.termini);
      var set = {}, keys = [], i;
      for (i = 0; i < regole.length; i++) {
        if (!set[regole[i].prossimo]) { set[regole[i].prossimo] = true; keys.push(regole[i].prossimo); }
      }
      if (keys.length !== 1 || keys[0] !== it.risposta) continue;  /* ambiguo o sbagliato */
      var dis = _distrattori(r, it, set);
      if (dis.length < 3) continue;
      it.famiglia = fam.id;
      it.opzioni = _mischia([it.risposta].concat(dis), r);
      return it;
    }
    /* ripiego deterministico: aritmetica semplice (mai ambigua) */
    var a = 4, d = 3, t = [], k;
    for (k = 0; k < 5; k++) t.push(a + d * k);
    return { termini: t, risposta: a + d * 5, passo: d, regola: "+ " + d,
             famiglia: "aritmetica", opzioni: [a + d * 5, a + d * 6, a + d * 4, a + d * 5 + 1] };
  }

  function _generaGiorno(seed) {
    var r = _mulberry32(((seed >>> 0) ^ 0xA5A5A5A5) >>> 0);
    var out = [], i;
    for (i = 0; i < SQ_CONFIG.LIVELLI.length; i++) {
      out.push(_generaItem(r, SQ_CONFIG.LIVELLI[i]));
    }
    return out;
  }

  /* --------------------- dati del giorno per giochi.js -------------------- */
  window.SQ_infoGiorno = function (seed) {
    var dom = _generaGiorno((seed >>> 0));
    var fam = [];
    for (var i = 0; i < dom.length; i++) fam.push(dom[i].famiglia);
    return { nDomande: dom.length, livelli: SQ_CONFIG.LIVELLI.slice(), famiglie: fam };
  };

  /* =========================================================================
     IL GIOCO
     ========================================================================= */

  function _avvia(seed, fine, contenitore) {

    contenitore = contenitore ||
                  document.querySelector("#cornice-sequenza") ||
                  document.getElementById("corpo-gioco") ||
                  document.body;

    contenitore.style.width = "100%";
    contenitore.style.maxWidth = "480px";
    contenitore.style.margin = "0 auto";
    var largh = Math.min(contenitore.clientWidth || 480, 480);
    var alt = Math.min(Math.round(largh * SQ_CONFIG.ALTEZZA / SQ_CONFIG.LARGHEZZA),
                       Math.round(window.innerHeight * 0.9));
    var canvas = document.createElement("canvas");
    canvas.id = "sequenza-canvas";
    canvas.width = SQ_CONFIG.LARGHEZZA;
    canvas.height = SQ_CONFIG.ALTEZZA;
    canvas.style.width = Math.round(alt * SQ_CONFIG.LARGHEZZA / SQ_CONFIG.ALTEZZA) + "px";
    canvas.style.height = alt + "px";
    canvas.style.display = "block";
    canvas.style.margin = "0 auto";
    canvas.style.touchAction = "none";
    canvas.style.background = "#f7f1e3";
    canvas.style.borderRadius = "12px";
    contenitore.innerHTML = "";
    contenitore.appendChild(canvas);

    var ctx = canvas.getContext("2d");
    var W = SQ_CONFIG.LARGHEZZA, H = SQ_CONFIG.ALTEZZA;
    var font = (window.CYS_HUD && window.CYS_HUD.FONT) ? window.CYS_HUD.FONT : "'Segoe UI', sans-serif";
    var rngFx = _mulberry32(((seed >>> 0) ^ 0x9E3779B9) >>> 0);

    var fxRidotti = (typeof window.EFFETTI_RIDOTTI !== "undefined" && !!window.EFFETTI_RIDOTTI) ||
      (typeof window.matchMedia === "function" &&
       window.matchMedia("(prefers-reduced-motion: reduce)").matches);

    var piano = _generaGiorno((typeof seed === "number" ? seed : 42) >>> 0);

    /* --------------------------- costanti di layout ---------------------- */
    var TILE_W = 56, TILE_H = 56, TILE_GAP = 8, TILE_Y = 262;
    var N_TESS = 6;
    var TILE_X0 = Math.round((W - (N_TESS * TILE_W + (N_TESS - 1) * TILE_GAP)) / 2);
    var OPT_W = 164, OPT_H = 70, OPT_GAPX = 16, OPT_GAPY = 18;
    var OPT_X0 = Math.round((W - (2 * OPT_W + OPT_GAPX)) / 2);
    var OPT_Y0 = 530;

    /* ------------------------------- stato ------------------------------- */
    var S = {
      fase: "intro",            /* intro | domanda | ok | ko | fine */
      idx: 0,
      vite: SQ_CONFIG.VITE,
      corrette: 0,
      tentativi: 0,
      tempo: 0,
      tAnim: 0,
      scelto: -1,
      opStato: [],
      volo: null,               /* {daX, daY, versoX, versoY, t} */
      scossa: 0,
      lampo: 0,
      cascata: -1,              /* numero di tessere accese nella cascata */
      animata: false,
      occhi: { px: 0, py: 0 },
      blink: 0, blinkTimer: 2,
      risolto: false,
      causa: "",
      fineMostrata: false,
      tempoFine: 0
    };

    /* --------------------------- fondale in cache ------------------------ */
    var _sfondo = null;
    function _creaSfondo() {
      if (_sfondo) return;
      _sfondo = document.createElement("canvas");
      _sfondo.width = W; _sfondo.height = H;
      var g = _sfondo.getContext("2d");
      var grad = g.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, "#FBF6EA");
      grad.addColorStop(0.55, "#F7F1E3");
      grad.addColorStop(1, "#EFE6D2");
      g.fillStyle = grad; g.fillRect(0, 0, W, H);

      /* righe di quaderno, filtrate e leggerissime */
      g.strokeStyle = "rgba(30,34,51,0.035)";
      g.lineWidth = 1;
      for (var y = 46; y < H; y += 34) {
        g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(W, y + 0.5); g.stroke();
      }

      /* grana della carta: puntini deterministici */
      var gr = _mulberry32(0xC4A7A1);
      for (var i = 0; i < 2600; i++) {
        var x = gr() * W, yy = gr() * H;
        var a = 0.015 + gr() * 0.035;
        g.fillStyle = (gr() < 0.5)
          ? "rgba(120,104,78," + a.toFixed(3) + ")"
          : "rgba(255,255,255," + (a * 1.6).toFixed(3) + ")";
        g.fillRect(x, yy, 1, 1);
      }

      /* vignetta leggerissima */
      var vg = g.createRadialGradient(W / 2, H * 0.45, 180, W / 2, H * 0.45, 560);
      vg.addColorStop(0, "rgba(0,0,0,0)");
      vg.addColorStop(1, "rgba(60,44,20,0.12)");
      g.fillStyle = vg; g.fillRect(0, 0, W, H);
    }

    /* --------------------------- disegno base ---------------------------- */
    function _rr(x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    }

    function _tessera(x, y, w, h, testo, stato) {
      /* stato: "normale" | "accesa" | "spenta" | "slot" | "giusta" | "sbagliata" */
      var r = 10;
      ctx.save();

      if (stato === "slot") {
        var battio = fxRidotti ? 0 : (0.55 + 0.25 * Math.sin(_ora() / 280));
        ctx.fillStyle = "rgba(255,253,245,0.75)";
        _rr(x, y, w, h, r); ctx.fill();
        ctx.setLineDash([6, 5]);
        ctx.strokeStyle = "rgba(59,76,202," + (0.55 + 0.35 * battio).toFixed(2) + ")";
        ctx.lineWidth = 2;
        _rr(x + 1, y + 1, w - 2, h - 2, r); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "rgba(59,76,202," + (0.45 + 0.35 * battio).toFixed(2) + ")";
        ctx.font = "bold 24px " + font;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("?", x + w / 2, y + h / 2 + 1);
        ctx.restore();
        return;
      }

      /* ombra di contatto */
      ctx.fillStyle = "rgba(60,44,20,0.16)";
      _rr(x + 1, y + 3, w, h, r); ctx.fill();

      if (stato === "accesa" || stato === "giusta") {
        var g = ctx.createLinearGradient(0, y, 0, y + h);
        g.addColorStop(0, "#5b6ae0");
        g.addColorStop(0.55, "#3B4CCA");
        g.addColorStop(1, "#2b39a0");
        ctx.fillStyle = g;
      } else if (stato === "spenta") {
        var gs = ctx.createLinearGradient(0, y, 0, y + h);
        gs.addColorStop(0, "#e6dfd0");
        gs.addColorStop(1, "#cfc6b4");
        ctx.fillStyle = gs;
      } else if (stato === "sbagliata") {
        var gb = ctx.createLinearGradient(0, y, 0, y + h);
        gb.addColorStop(0, "#f08a84");
        gb.addColorStop(1, "#c0392b");
        ctx.fillStyle = gb;
      } else {
        var gn = ctx.createLinearGradient(0, y, 0, y + h);
        gn.addColorStop(0, "#FFFDF7");
        gn.addColorStop(0.55, "#F3ECDA");
        gn.addColorStop(1, "#E4DAC2");
        ctx.fillStyle = gn;
      }
      _rr(x, y, w, h, r); ctx.fill();

      /* bisello chiaro/scuro */
      ctx.save();
      _rr(x, y, w, h, r); ctx.clip();
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.fillRect(x, y, w, 2);
      ctx.fillRect(x, y, 2, h);
      ctx.fillStyle = "rgba(0,0,0,0.10)";
      ctx.fillRect(x, y + h - 2, w, 2);
      ctx.fillRect(x + w - 2, y, 2, h);
      ctx.restore();

      /* bordo */
      if (stato === "spenta") ctx.strokeStyle = "rgba(120,110,90,0.35)";
      else if (stato === "giusta" || stato === "accesa") ctx.strokeStyle = "rgba(255,255,255,0.55)";
      else ctx.strokeStyle = "rgba(59,76,202,0.35)";
      ctx.lineWidth = 1.5;
      _rr(x + 1, y + 1, w - 2, h - 2, r); ctx.stroke();

      /* testo */
      ctx.fillStyle = (stato === "accesa" || stato === "giusta") ? "#FFFDF5"
                    : (stato === "spenta" ? "rgba(90,80,60,0.55)" : "#1E2233");
      var lung = String(testo).length;
      var fs = lung >= 4 ? 15 : (lung === 3 ? 19 : 23);
      ctx.font = "bold " + fs + "px " + font;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(testo), x + w / 2, y + h / 2 + 1);
      ctx.restore();
    }

    /* --------------------------- bottoni/opzioni ------------------------- */
    function _zonaOpzione(i) {
      var col = i % 2, riga = Math.floor(i / 2);
      return {
        x: OPT_X0 + col * (OPT_W + OPT_GAPX),
        y: OPT_Y0 + riga * (OPT_H + OPT_GAPY),
        w: OPT_W, h: OPT_H
      };
    }

    function _disegnaOpzioni() {
      if (S.fase !== "domanda" && S.fase !== "ko") return;
      var it = piano[S.idx];
      if (!it) return;
      for (var i = 0; i < 4; i++) {
        var z = _zonaOpzione(i);
        var stato = (S.opStato[i] || "normale");
        _opzione(z, it.opzioni[i], stato, i === S.scelto ? S.tAnim : 0);
      }
    }

    function _opzione(z, valore, stato, t) {
      var r = 12;
      ctx.save();
      ctx.fillStyle = "rgba(60,44,20,0.14)";
      _rr(z.x + 1, z.y + 3, z.w, z.h, r); ctx.fill();

      var g = ctx.createLinearGradient(0, z.y, 0, z.y + z.h);
      if (stato === "giusta") { g.addColorStop(0, "#5b6ae0"); g.addColorStop(1, "#2b39a0"); }
      else if (stato === "sbagliata") { g.addColorStop(0, "#f08a84"); g.addColorStop(1, "#c0392b"); }
      else if (stato === "spenta") { g.addColorStop(0, "#e6dfd0"); g.addColorStop(1, "#cfc6b4"); }
      else { g.addColorStop(0, "#FFFDF7"); g.addColorStop(1, "#EFE7D3"); }
      ctx.fillStyle = g;
      _rr(z.x, z.y, z.w, z.h, r); ctx.fill();

      if (stato === "normale") {
        ctx.save(); _rr(z.x, z.y, z.w, z.h, r); ctx.clip();
        ctx.fillStyle = "rgba(255,255,255,0.6)"; ctx.fillRect(z.x, z.y, z.w, 2);
        ctx.fillStyle = "rgba(0,0,0,0.08)"; ctx.fillRect(z.x, z.y + z.h - 2, z.w, 2);
        ctx.restore();
      }

      ctx.strokeStyle = (stato === "giusta" || stato === "sbagliata")
        ? "rgba(255,255,255,0.55)" : "rgba(59,76,202,0.45)";
      ctx.lineWidth = 1.5;
      _rr(z.x + 1, z.y + 1, z.w - 2, z.h - 2, r); ctx.stroke();

      ctx.fillStyle = (stato === "giusta" || stato === "sbagliata") ? "#FFFDF5"
                    : (stato === "spenta" ? "rgba(90,80,60,0.5)" : "#1E2233");
      ctx.font = "bold 26px " + font;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(valore), z.x + z.w / 2, z.y + z.h / 2 + 2);

      /* croce rossa sulla scelta sbagliata */
      if (stato === "sbagliata") {
        ctx.strokeStyle = "rgba(255,255,255,0.95)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(z.x + 14, z.y + z.h / 2 - 10);
        ctx.lineTo(z.x + 30, z.y + z.h / 2 + 10);
        ctx.moveTo(z.x + 30, z.y + z.h / 2 - 10);
        ctx.lineTo(z.x + 14, z.y + z.h / 2 + 10);
        ctx.stroke();
      }
      ctx.restore();
    }

    /* ------------------------------ HUD ---------------------------------- */
    function _formattaTempo(s) {
      s = Math.max(0, Math.ceil(s));
      var m = Math.floor(s / 60), r = s % 60;
      return m + ":" + (r < 10 ? "0" : "") + r;
    }

    function _disegnaHUD() {
      ctx.fillStyle = "rgba(30,34,51,0.92)";
      ctx.fillRect(0, 0, W, 22);
      if (window.CYS_HUD && typeof CYS_HUD.fascia === "function") {
        var z = CYS_HUD.fascia(ctx, W);
        CYS_HUD.voce(ctx, z.xo, z.y, _S("g_seq_hud"), (S.idx + 1) + "/" + piano.length);
        if (CYS_HUD.centro) CYS_HUD.centro(ctx, z.xc, z.y, _formattaTempo(SQ_CONFIG.TETTO_TEMPO_S - S.tempo));
        else CYS_HUD.voce(ctx, z.xc, z.y, _S("g_seq_hud_tempo"), _formattaTempo(SQ_CONFIG.TETTO_TEMPO_S - S.tempo));
        CYS_HUD.vite(ctx, z.xd, z.y, Math.max(S.vite, 0), SQ_CONFIG.VITE, "#3B4CCA");
      } else {
        ctx.font = "bold 13px " + font;
        ctx.fillStyle = "#ffffff";
        ctx.textAlign = "left";
        ctx.fillText(_S("g_seq_hud").toUpperCase() + " " + (S.idx + 1) + "/" + piano.length, 10, 15);
        ctx.textAlign = "center";
        ctx.fillText(_formattaTempo(SQ_CONFIG.TETTO_TEMPO_S - S.tempo), W / 2, 15);
        ctx.textAlign = "right";
        ctx.fillStyle = "#9fb0ff";
        ctx.fillText("\u2665 " + Math.max(S.vite, 0), W - 10, 15);
      }
      ctx.textAlign = "left";
    }

    /* --------------------------- schermata gioco ------------------------- */
    function _disegnaGioco() {
      var it = piano[S.idx];

      /* etichetta */
      ctx.textAlign = "center";
      ctx.fillStyle = "#3B4CCA";
      ctx.font = "bold 15px " + font;
      ctx.fillText(_S("g_seq_hud").toUpperCase(), W / 2, 62);
      ctx.fillStyle = "rgba(30,34,51,0.55)";
      ctx.font = "13px " + font;
      ctx.fillText(_S("g_seq_domanda"), W / 2, 82);

      /* pannello */
      var px = 26, py = 206, pw = W - 52, ph = 168;
      ctx.save();
      ctx.fillStyle = "rgba(60,44,20,0.12)";
      _rr(px + 1, py + 4, pw, ph, 16); ctx.fill();
      var gp = ctx.createLinearGradient(0, py, 0, py + ph);
      gp.addColorStop(0, "#FFFEFA");
      gp.addColorStop(1, "#F5EEDC");
      ctx.fillStyle = gp;
      _rr(px, py, pw, ph, 16); ctx.fill();
      ctx.strokeStyle = "rgba(59,76,202,0.16)";
      ctx.lineWidth = 1.5;
      _rr(px + 0.5, py + 0.5, pw - 1, ph - 1, 16); ctx.stroke();
      ctx.restore();

      /* tessere */
      for (var i = 0; i < N_TESS; i++) {
        var x = TILE_X0 + i * (TILE_W + TILE_GAP);
        if (i < 5) {
          var acceso = (S.fase === "ok" && S.cascata >= i);
          var stato = acceso ? "accesa" : "normale";
          _tessera(x, TILE_Y, TILE_W, TILE_H, it.termini[i], stato);
        } else {
          if (S.fase === "ok") {
            _tessera(x, TILE_Y, TILE_W, TILE_H, it.risposta, "giusta");
          } else {
            _tessera(x, TILE_Y, TILE_W, TILE_H, "?", "slot");
          }
        }
      }

      /* feedback regola, dopo la risposta giusta */
      if (S.fase === "ok") {
        ctx.textAlign = "center";
        ctx.fillStyle = "rgba(59,76,202,0.85)";
        ctx.font = "bold 14px " + font;
        ctx.fillText(_S("g_seq_regola", { r: _regola(it) }), W / 2, 348);
      }
      if (S.fase === "ko" && S.scelto >= 0) {
        ctx.textAlign = "center";
        ctx.fillStyle = "rgba(192,57,43,0.9)";
        ctx.font = "bold 14px " + font;
        ctx.fillText(_S("g_seq_riprova"), W / 2, 348);
      }

      /* vite rimaste in basso */
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(30,34,51,0.45)";
      ctx.font = "12px " + font;
      ctx.fillText(_S("g_seq_vite_rimaste", { n: Math.max(S.vite, 0) }), W / 2, H - 26);

      /* la tessera in volo (snap magnetico) */
      if (S.volo) {
        var v = S.volo;
        var t = Math.min(1, v.t / 0.24);
        var e = 1 - Math.pow(1 - t, 3);
        var vx = v.daX + (v.versoX - v.daX) * e;
        var vy = v.daY + (v.versoY - v.daY) * e;
        var sc = 1 - 0.12 * e;
        ctx.save();
        ctx.translate(vx + TILE_W / 2, vy + TILE_H / 2);
        ctx.scale(sc, sc);
        ctx.fillStyle = "rgba(59,76,202,0.95)";
        _rr(-TILE_W / 2, -TILE_H / 2, TILE_W, TILE_H, 10); ctx.fill();
        ctx.fillStyle = "#FFFDF5";
        ctx.font = "bold 23px " + font;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(v.valore), 0, 1);
        ctx.restore();
      }
    }

    /* --------------------------- intro / fine ---------------------------- */
    function _disegnaIntro() {
      ctx.fillStyle = "rgba(247,241,227,0.94)";
      ctx.fillRect(0, 0, W, H);

      ctx.textAlign = "center";
      ctx.fillStyle = "#1E2233";
      ctx.font = "bold 40px " + font;
      ctx.fillText(_S("g_seq_nome"), W / 2, 250);

      ctx.fillStyle = "#3B4CCA";
      ctx.font = "bold 16px " + font;
      ctx.fillText(_S("g_seq_intro_tit2"), W / 2, 282);

      /* pannello regole */
      var px = 50, py = 330, pw = W - 100, ph = 190;
      ctx.fillStyle = "rgba(60,44,20,0.10)";
      _rr(px + 1, py + 4, pw, ph, 16); ctx.fill();
      ctx.fillStyle = "#FFFEFA";
      _rr(px, py, pw, ph, 16); ctx.fill();
      ctx.strokeStyle = "rgba(59,76,202,0.18)";
      ctx.lineWidth = 1.5;
      _rr(px + 0.5, py + 0.5, pw - 1, ph - 1, 16); ctx.stroke();

      ctx.fillStyle = "#1E2233";
      ctx.font = "15px " + font;
      ctx.fillText(_S("g_seq_intro1"), W / 2, py + 44);
      ctx.fillText(_S("g_seq_intro2"), W / 2, py + 70);
      ctx.fillText(_S("g_seq_intro3"), W / 2, py + 96);
      ctx.fillStyle = "rgba(30,34,51,0.6)";
      ctx.font = "13px " + font;
      ctx.fillText(_S("g_seq_meta"), W / 2, py + 140);
      ctx.fillStyle = "#3B4CCA";
      ctx.font = "bold 13px " + font;
      ctx.fillText(_S("g_seq_giorno"), W / 2, py + 164);

      ctx.fillStyle = "rgba(30,34,51,0.5)";
      ctx.font = "15px " + font;
      ctx.fillText(_S("g_seq_tocca"), W / 2, 590);
      ctx.textAlign = "left";
    }

    function _disegnaFine() {
      ctx.fillStyle = "rgba(247,241,227,0.95)";
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = "center";

      ctx.fillStyle = S.risolto ? "#3B4CCA" : "#c0392b";
      ctx.font = "bold 34px " + font;
      ctx.fillText(_S(S.risolto ? "g_seq_ok_tit" : "g_seq_ko_tit"), W / 2, 250);

      ctx.fillStyle = "#1E2233";
      ctx.font = "bold 24px " + font;
      ctx.fillText(_S("g_seq_corrette", { c: S.corrette, n: piano.length }), W / 2, 300);

      ctx.fillStyle = "rgba(30,34,51,0.65)";
      ctx.font = "15px " + font;
      ctx.fillText(_S("g_seq_tempo_tent", { t: Math.round(S.tempo), k: S.tentativi }), W / 2, 332);

      ctx.fillStyle = "#8a5a00";
      ctx.font = "bold 16px " + font;
      ctx.fillText(_S("g_seq_punti", { p: _punti().tot }), W / 2, 372);
      ctx.textAlign = "left";
    }

    /* --------------------------- punti / fine ---------------------------- */
    function _punti() {
      var daCorrette = Math.round((S.corrette / piano.length) * 70);
      var daVite = Math.max(S.vite, 0) * 10;
      return { daCorrette: daCorrette, daVite: daVite, tot: daCorrette + daVite };
    }

    function _segnalaFine() {
      if (S.fase !== "fine" || S.fineMostrata) return;
      S.fineMostrata = true;
      var p = _punti();
      var dett = S.risolto
        ? _S("g_seq_det_v", { n: piano.length, t: Math.round(S.tempo) })
        : _S("g_seq_det_m", { i: S.idx + 1, n: piano.length, c: S.corrette });
      if (typeof fine === "function") {
        try {
          fine({
            risolto: S.risolto,
            punti: Math.max(0, Math.min(100, p.tot)),
            dettaglio: dett,
            extra: {
              corrette: S.corrette,
              domande: piano.length,
              vite: Math.max(S.vite, 0),
              tempo_s: Math.round(S.tempo),
              tentativi: S.tentativi,
              livello_max: SQ_CONFIG.LIVELLI[Math.min(S.idx, SQ_CONFIG.LIVELLI.length - 1)],
              causa: S.risolto ? "" : S.causa
            }
          });
        } catch (e) { /* una callback difettosa non rompe il gioco */ }
      }
    }

    /* ---------------------------- eventi gioco --------------------------- */
    function _caricaDomanda() {
      S.fase = "domanda";
      S.scelto = -1;
      S.opStato = ["normale", "normale", "normale", "normale"];
      S.tAnim = 0;
      S.cascata = -1;
      S.volo = null;
      S.animata = false;
    }

    function _tocco(p) {
      if (S.fase === "intro") { _caricaDomanda(); return; }
      if (S.fase === "fine") return;
      if (S.fase !== "domanda") return;

      var it = piano[S.idx];
      for (var i = 0; i < 4; i++) {
        var z = _zonaOpzione(i);
        if (p.x >= z.x && p.x <= z.x + z.w && p.y >= z.y && p.y <= z.y + z.h) {
          if (S.opStato[i] === "spenta") return;
          _scelta(i);
          return;
        }
      }
    }

    function _scelta(i) {
      var it = piano[S.idx];
      var valore = it.opzioni[i];
      S.tentativi++;
      S.scelto = i;
      _suono("colpo");

      if (valore === it.risposta) {
        /* giusta: la tessera vola nello slot */
        S.fase = "ok";
        S.tAnim = 0;
        S.cascata = -1;
        var z = _zonaOpzione(i);
        S.opStato[i] = "giusta";
        S.volo = {
          daX: z.x + (z.w - TILE_W) / 2,
          daY: z.y + (z.h - TILE_H) / 2,
          versoX: TILE_X0 + 5 * (TILE_W + TILE_GAP),
          versoY: TILE_Y,
          valore: valore,
          t: 0
        };
        _suono("campanella");
        _ponte("ripple", z.x + z.w / 2, z.y + z.h / 2, "#3B4CCA");
        _ponte("pulse", 1.02, 160);
      } else {
        /* sbagliata: vita persa, si riprova sulla stessa domanda */
        S.fase = "ko";
        S.tAnim = 0;
        S.opStato[i] = "sbagliata";
        S.vite--;
        S.scossa = fxRidotti ? 0 : 0.22;
        _suono("scoppio", 2);
        _ponte("flash", 0.10, 140);
        _ponte("ripple", z.x + z.w / 2, z.y + z.h / 2, "#c0392b");
        if (S.vite <= 0) {
          S.causa = _S("g_seq_causa_vite");
          S.risolto = false;
          S.fase = "fine";
          S.tempoFine = 0;
          _suono("morte");
        }
      }
    }

    function _update(dt) {
      S.tempo += dt;

      if (S.scossa > 0) S.scossa -= dt;
      if (S.lampo > 0) S.lampo -= dt;

      if (S.fase === "domanda" || S.fase === "ok" || S.fase === "ko") {
        if (S.tempo >= SQ_CONFIG.TETTO_TEMPO_S) {
          S.causa = _S("g_seq_causa_tempo");
          S.risolto = false;
          S.fase = "fine";
          S.tempoFine = 0;
          _suono("morte");
        }
      }

      if (S.fase === "ok") {
        S.tAnim += dt;
        if (S.volo) {
          S.volo.t += dt;
          if (S.volo.t >= 0.24) S.volo = null;
        }
        /* cascata: una tessera ogni 60 ms, a partire da 0.26 s */
        var k = Math.floor((S.tAnim - 0.26) / 0.06) + 1;
        if (S.tAnim >= 0.26 && k > S.cascata) {
          S.cascata = Math.min(5, k);
          if (S.cascata <= 5) _suono("catena");
        }
        if (S.tAnim >= 0.26 && !S.animata) {
          S.animata = true;
          S.lampo = 0.18;
          _ponte("flash", 0.08, 160);
        }
        if (S.tAnim >= 1.0) {
          S.corrette++;
          if (S.idx + 1 >= piano.length) {
            S.risolto = true;
            S.fase = "fine";
            S.tempoFine = 0;
            _suono("traguardo");
            _ponte("pulse", 1.04, 260);
          } else {
            S.idx++;
            _caricaDomanda();
          }
        }
      } else if (S.fase === "ko") {
        S.tAnim += dt;
        if (S.tAnim >= 0.45) _caricaDomanda();
      } else if (S.fase === "fine") {
        S.tempoFine += dt * 1000;
        _segnalaFine();
      }

      /* blink */
      S.blinkTimer -= dt;
      if (S.blinkTimer <= 0) { S.blink = 0.15; S.blinkTimer = 2 + rngFx() * 3; }
      if (S.blink > 0) S.blink -= dt;
    }

    /* ------------------------------- disegno ----------------------------- */
    function _disegna() {
      _creaSfondo();
      ctx.save();

      /* scossa leggera */
      if (S.scossa > 0 && !fxRidotti) {
        var sh = S.scossa * 12;
        ctx.translate((rngFx() - 0.5) * sh, (rngFx() - 0.5) * sh);
      }

      ctx.drawImage(_sfondo, 0, 0);

      if (S.fase === "intro") {
        ctx.restore();
        _disegnaIntro();
        return;
      }
      if (S.fase === "fine") {
        ctx.restore();
        _disegnaFine();
        return;
      }

      _disegnaGioco();
      _disegnaOpzioni();
      _disegnaHUD();
      ctx.restore();

      /* lampo caldo alla soluzione */
      if (S.lampo > 0) {
        ctx.fillStyle = "rgba(255,236,180," + (S.lampo / 0.18 * 0.35).toFixed(2) + ")";
        ctx.fillRect(0, 0, W, H);
      }
    }

    /* ------------------------------- input ------------------------------- */
    function _coord(e) {
      var rect = canvas.getBoundingClientRect();
      return {
        x: (e.clientX - rect.left) * W / rect.width,
        y: (e.clientY - rect.top) * H / rect.height
      };
    }
    var primo = false;
    canvas.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      if (!primo) { primo = true; if (window.CYS_AUDIO && window.CYS_AUDIO.avvia) { try { window.CYS_AUDIO.avvia(); } catch (err) {} } }
      _tocco(_coord(e));
    });

    /* -------------------------------- loop ------------------------------- */
    var ultimo = 0, raf = 0;
    function frame(ts) {
      if (!ultimo) ultimo = ts;
      var dt = Math.min(0.033, (ts - ultimo) / 1000);
      ultimo = ts;
      _update(dt);
      _disegna();
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    void raf;
  }

  /* ------------------------------- API ---------------------------------- */
  window.avviaSequenza = function (seed, fine, contenitore) {
    _avvia((typeof seed === "number" ? seed : 42) >>> 0,
           (typeof fine === "function" ? fine : null),
           contenitore);
  };
  window.SQ_CONFIG = SQ_CONFIG;

})();
