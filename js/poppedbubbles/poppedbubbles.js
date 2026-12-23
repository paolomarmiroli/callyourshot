"use strict";
/* ============================================================================
   CallYourShot — js/poppedbubbles/poppedbubbles.js
   M5.1 v1.4.2 — Popped Bubbles (bubble shooter)
   ----------------------------------------------------------------------------
   NOVITA' v1.4.2 (FIX BLOCCO DOPO IL PRIMO LANCIO):
   - _disegnaBolla protetta: se CYS_FX.bolla manca o lancia un'eccezione,
     si torna alla bolla piatta senza interrompere il frame.
   - _frame protetta da try/catch: un errore in qualunque funzione di disegno
     non uccide piu' il ciclo di gioco (prima la griglia restava ferma e Ugo
     spariva perche' il requestAnimationFrame non veniva piu' richiamato).
     L'errore viene stampato una sola volta in console come
     "[Popped Bubbles] errore nel frame: ..." e lo stato torna a "mira".
   - Raggio di disegno minimo: niente bolle con raggio <= 0.5 (scala 0 negli
     scoppi elastici).
   ----------------------------------------------------------------------------
   NOVITA' v1.4.1 (solo grafica, nessuna regola toccata):
   - FONDALE pre-renderizzato in cache: notte blu (#0a1626 -> #16213a) con
     vignetta; lucciole che brillano; bolle di sfondo con riflesso in alto a
     sinistra; velo di luce sotto la fascia HUD.
   - BOLLE IRIDESCENTI via CYS_FX.bolla (gradiente radiale a tre stop, arco di
     riflesso bianco, puntino speculare). Se js/effetti.js non c'e', resta la
     bolla piatta di prima.
   - EVENTI via CYS_FX (ponte _fx, sicuro anche senza modulo):
       gruppo scoppiato -> ripple + pop
       gruppo >= 5      -> flash 0.04 + pulse
   - Colore di base del canvas #0a1626.
   NESSUNA modifica a _campoDelGiorno, _potaStaccateGriglia, _genera*,
   PB_infoCampo: il campo del giorno e i conteggi restano identici.
   ----------------------------------------------------------------------------
   NOVITA' v1.4 (FIX SIMULAZIONI):
   - Il campo del giorno si costruisce in un'unica funzione a livello di
     modulo (_campoDelGiorno) che consuma il generatore con lo STESSO ordine
     di estrazioni del gioco (comprese le estrazioni dei colori e la potatura
     delle bolle staccate). Prima la libera _formaDelGiorno contava le bolle
     senza estrarre i colori: con lo schema "libero" il conteggio divergeva
     da quello vero e PB_infoCampo dava un numero sbagliato.
   - PB_infoCampo(seed) ora restituisce esattamente {schema, nBolle} del campo
     che si gioca (serve a giochi.js per _simulaPoppedBubbles).
   - Spostata la nota "[H] audio ON/OFF" in basso a sinistra: si accavallava
     con la bolla "poi" a destra.
   ----------------------------------------------------------------------------
   NOVITA' v1.1: SCHEMI DEL GIORNO (7 sagome + libero, dal seed).
   NOVITA' v1.2: LANCIO SOLO SU UGO (doppio tap sulla testa/spalle).
   NOVITA' v1.3 (M5.4):
   - HUD unica CYS_HUD: fascia 22 px (bolle | tempo | colpi).
   - EFFETTI: scoppio elastico in cascata (40 ms tra una bolla e l'altra),
     caduta rotante delle bolle staccate, mira "marciante" (i puntini scorrono
     verso il bersaglio), rinculo di Ugo al lancio, battito di ciglia,
     bolle di sfondo che salgono, riga di pericolo pulsante quando si avvicina.
   - SUONI (js/audio.js): scoppio (altezza col gruppo), catena, colpo (Lancio),
     monetina (capsule cadute), rimbalzo (pareti).
   CONTRATTO (invariato):
     window.avviaPoppedBubbles(seed, fine [, contenitore])
       fine -> { risolto, punti 0-100, dettaglio,
                 extra: { bolle_scoppiate, bolle_totali, bolle_cadute,
                          colpi_sparati, gruppo_massimo, durata_s, causa } }
   CONTROLLI:
     - trascina (dito/mouse): ruota la mira
     - doppio tap su Ugo (due tocchi entro 400 ms): spara
     - tastiera: frecce sinistra/destra ruotano la mira, spazio spara
     - H: audio on/off
   ============================================================================ */
(function () {

  var PB_CONFIG = {
    LARGHEZZA: 320, ALTEZZA: 480,
    R: 13, D: 26, RH: 22.5,          /* raggio, diametro, riga esagonale */
    COLONNE: 11, RIGHE_MAX: 14,
    RIGHE_INIZIALI: 5,
    COLORI: 4,
    MARGINE_SX: 17, MARGINE_DX: 303, /* bordi del campo */
    TOP_Y: 62,                       /* sotto la fascia HUD (22 px) */
    ORIGINE_X: 160, ORIGINE_Y: 408,  /* dove nasce la bolla (mani dell'orango) */
    TIRATORE_Y: 442,                 /* centro della testa del personaggio */
    VEL_BOLLA: 430,
    TETTO_TEMPO_S: 300,
    DOPPIO_TAP_MS: 400,
    RIGA_MORTE: 12,                  /* se una bolla arriva qui: fine */
    RIGA_AVVISO: 9,                  /* da qui in giu' la riga di pericolo pulsa */
    ANGOLO_MAX: 75 * Math.PI / 180,
    Punti: { scoppiate: 60, gruppo: 15, pulizia: 20, tempo: 5 }
  };

  /* 4 colori (i primi 4 della lista), vivaci sul fondo scuro */
  var COLORI = ["#ff5a8a", "#4fc3f7", "#ffd166", "#8bd450", "#b388ff"];

  /* hue di ogni colore: serve all'iridescenza di CYS_FX.bolla */
  var PB_HUE = { "#ff5a8a": 340, "#4fc3f7": 197, "#ffd166": 45, "#8bd450": 100, "#b388ff": 262 };

  /* ------------------------ schemi del muro (7 + libero) ------------------ */
  var PB_FORME = [
    { nome: "libero" },
    { nome: "piramide", g: [
      "###########",
      ".#########.",
      "..#######..",
      "...#####...",
      "....###....",
      ".....#....."
    ]},
    { nome: "onda", g: [
      "###########",
      "###########",
      "###########",
      "######.....",
      "#####......",
      "###........"
    ]},
    { nome: "arcobaleno", g: [
      "###########",
      "###########",
      ".####.####.",
      "..##...##..",
      "..#.....#.."
    ]},
    { nome: "scacchiera", g: [
      "##.##.##.##",
      "##.##.##.##",
      ".##.##.##.#",
      ".##.##.##.#",
      "##.##.##.##",
      "##.##.##.##"
    ]},
    { nome: "torri", g: [
      "###.###.###",
      "###.###.###",
      "###.###.###",
      "###.###.###",
      "###.###.###"
    ]},
    { nome: "anello", g: [
      "..#######..",
      ".####.####.",
      "###.....###",
      ".####.####.",
      "..#######.."
    ]},
    { nome: "ali", g: [
      "##.......##",
      "###.....###",
      "####...####",
      "#####.#####",
      "###########"
    ]}
  ];

  /* ------------------------------ utilita' ------------------------------- */

  function _clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function _mulberry32(a) {
    a = a >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function _ora() {
    return (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
  }

  /* ponte verso js/effetti.js: se manca, il gioco funziona come prima */
  function _fx(nome, a, b, c, d) {
    if (!window.CYS_FX) return;
    var f = window.CYS_FX[nome];
    if (typeof f !== "function") return;
    try {
      if (nome === "calore" || nome === "flash") f(a, b);
      else f(a, b, c, d);
    } catch (e) { /* effetti non critici */ }
  }

  /* --------------------- griglia del giorno (modulo) --------------------- */
  /* Serve sia al gioco (per costruire il campo) sia a PB_infoCampo
     (per le simulazioni di giochi.js): una sola fonte di verita'. */

  function _nRigaMod(r) { return (r % 2 === 0) ? PB_CONFIG.COLONNE : PB_CONFIG.COLONNE - 1; }

  function _occupataGriglia(g, r, c) {
    if (r < 0 || r >= PB_CONFIG.RIGHE_MAX) return false;
    if (c < 0 || c >= _nRigaMod(r)) return false;
    return g[r][c] !== null;
  }

  function _vicinatoGriglia(g, r, c) {
    var out = [];
    function add(rr, cc) { if (_occupataGriglia(g, rr, cc)) out.push([rr, cc]); }
    add(r, c - 1); add(r, c + 1);
    if (r % 2 === 0) { add(r - 1, c - 1); add(r - 1, c); add(r + 1, c - 1); add(r + 1, c); }
    else { add(r - 1, c); add(r - 1, c + 1); add(r + 1, c); add(r + 1, c + 1); }
    return out;
  }

  /* toglie le bolle non collegate al soffitto: nessuna bolla "appesa" in partenza */
  function _potaStaccateGriglia(g) {
    var visti = {}, coda = [];
    for (var c = 0; c < _nRigaMod(0); c++) {
      if (g[0][c] !== null) { visti["0," + c] = true; coda.push([0, c]); }
    }
    while (coda.length) {
      var cur = coda.shift(), v = _vicinatoGriglia(g, cur[0], cur[1]);
      for (var i = 0; i < v.length; i++) {
        var k = v[i][0] + "," + v[i][1];
        if (visti[k]) continue;
        visti[k] = true;
        coda.push(v[i]);
      }
    }
    for (var r = 0; r < PB_CONFIG.RIGHE_MAX; r++) {
      for (var cc = 0; cc < _nRigaMod(r); cc++) {
        if (g[r][cc] !== null && !visti[r + "," + cc]) g[r][cc] = null;
      }
    }
  }

  /* Costruisce la griglia del giorno: STESSO flusso del gioco (colori compresi),
     cosi' il conteggio di PB_infoCampo coincide sempre con le bolle giocate. */
  function _campoDelGiorno(seed) {
    var RMAX = PB_CONFIG.RIGHE_MAX;
    var rng = _mulberry32(((seed >>> 0) ^ 0xB0BB1E55) >>> 0);
    var g = [];
    for (var r = 0; r < RMAX; r++) {
      var fila = [];
      for (var c = 0; c < _nRigaMod(r); c++) fila.push(null);
      g.push(fila);
    }

    /* schema del giorno: 7 sagome + "libero", scelto dal seed */
    var forma = PB_FORME[Math.floor(rng() * PB_FORME.length)];
    var specchia = (forma.g && rng() < 0.5) ? true : false;

    if (!forma.g) {
      /* schema libero: prime righe piene, con qualche buco */
      for (var rr = 0; rr < PB_CONFIG.RIGHE_INIZIALI; rr++) {
        for (var cc = 0; cc < _nRigaMod(rr); cc++) {
          if (rr === 0 || rng() < 0.82) {
            g[rr][cc] = Math.floor(rng() * PB_CONFIG.COLORI);
          }
        }
      }
    } else {
      for (var r2 = 0; r2 < forma.g.length && r2 < RMAX; r2++) {
        var riga = forma.g[r2];
        for (var c2 = 0; c2 < _nRigaMod(r2); c2++) {
          var cc2 = specchia ? (_nRigaMod(r2) - 1 - c2) : c2;
          if (riga.charAt(cc2) === "#") {
            g[r2][c2] = Math.floor(rng() * PB_CONFIG.COLORI);
          }
        }
      }
    }

    _potaStaccateGriglia(g);
    return { nome: forma.nome, griglia: g };
  }

  /* ------------------------------ il gioco -------------------------------- */

  function _avvia(seed, fine, contenitore) {

    contenitore = contenitore ||
                  document.querySelector("#cornice-poppedbubbles") ||
                  document.querySelector('[data-slot="poppedbubbles"]') ||
                  document.getElementById("cornice-gioco") ||
                  document.body;
    if (typeof fine !== "function") {
      throw new Error("[Popped Bubbles] manca la callback fine(runEnd)");
    }

    /* Cornice dimensionata PRIMA del canvas (stessa cura degli altri giochi). */
    contenitore.style.width = "100%";
    contenitore.style.maxWidth = "380px";
    contenitore.style.margin = "0 auto";
    var largh = Math.min(contenitore.clientWidth || 380, 380);
    var alt = Math.min(Math.round(largh * PB_CONFIG.ALTEZZA / PB_CONFIG.LARGHEZZA),
                       Math.round(window.innerHeight * 0.85));
    var larghezzaFinale = Math.round(alt * PB_CONFIG.LARGHEZZA / PB_CONFIG.ALTEZZA);
    var canvas = document.createElement("canvas");
    canvas.id = "poppedbubbles-canvas";
    canvas.width = PB_CONFIG.LARGHEZZA;
    canvas.height = PB_CONFIG.ALTEZZA;
    canvas.style.width = larghezzaFinale + "px";
    canvas.style.height = alt + "px";
    canvas.style.display = "block";
    canvas.style.margin = "0 auto";
    canvas.style.touchAction = "none";
    canvas.style.background = "#0a1626";
    canvas.style.borderRadius = "12px";
    contenitore.innerHTML = "";
    contenitore.appendChild(canvas);

    var ctx = canvas.getContext("2d");
    var W = PB_CONFIG.LARGHEZZA, H = PB_CONFIG.ALTEZZA;
    var R = PB_CONFIG.R, D = PB_CONFIG.D, RH = PB_CONFIG.RH;
    var SX = PB_CONFIG.MARGINE_SX, DX = PB_CONFIG.MARGINE_DX;
    var COL = PB_CONFIG.COLONNE, RMAX = PB_CONFIG.RIGHE_MAX;
    var OX = PB_CONFIG.ORIGINE_X, OY = PB_CONFIG.ORIGINE_Y;

    var seedN = (typeof seed === "number") ? seed : 42;

    /* --------------------------- griglia --------------------------- */

    var griglia = [];

    function _nRiga(r) { return (r % 2 === 0) ? COL : COL - 1; }
    function _cx(r, c) {
      return (r % 2 === 0) ? (SX + R + c * D) : (SX + 2 * R + c * D);
    }
    function _cy(r) { return PB_CONFIG.TOP_Y + R + r * RH; }

    function _occupata(r, c) {
      if (r < 0 || r >= RMAX) return false;
      if (c < 0 || c >= _nRiga(r)) return false;
      return griglia[r][c] !== null;
    }

    function _vicinato(r, c) {
      var out = [];
      function add(rr, cc) { if (_occupata(rr, cc)) out.push([rr, cc]); }
      add(r, c - 1); add(r, c + 1);
      if (r % 2 === 0) { add(r - 1, c - 1); add(r - 1, c); add(r + 1, c - 1); add(r + 1, c); }
      else { add(r - 1, c); add(r - 1, c + 1); add(r + 1, c); add(r + 1, c + 1); }
      return out;
    }

    function _adiacenteAOccupata(r, c) {
      if (r === 0) return true;
      var cand = (r % 2 === 0)
        ? [[r - 1, c - 1], [r - 1, c], [r, c - 1], [r, c + 1]]
        : [[r - 1, c], [r - 1, c + 1], [r, c - 1], [r, c + 1]];
      for (var i = 0; i < cand.length; i++) {
        if (_occupata(cand[i][0], cand[i][1])) return true;
      }
      return false;
    }

    function _contaBolle() {
      var n = 0;
      for (var r = 0; r < RMAX; r++)
        for (var c = 0; c < _nRiga(r); c++)
          if (griglia[r][c] !== null) n++;
      return n;
    }

    function _rigaPiuBassa() {
      for (var r = RMAX - 1; r >= 0; r--)
        for (var c = 0; c < _nRiga(r); c++)
          if (griglia[r][c] !== null) return r;
      return -1;
    }

    var rngCol = _mulberry32(((seedN >>> 0) ^ 0xA11CE77) >>> 0);
    function _prossimoColore() { return Math.floor(rngCol() * PB_CONFIG.COLORI); }

    /* --------------------------- stato ---------------------------------- */

    var S = {
      tempo: 0,
      stato: "mira",              /* "mira" | "volo" */
      angolo: 0,                  /* 0 = verso l'alto */
      ultimoTocco: 0,
      bolla: -1,                  /* bolla caricata */
      prossima: -1,               /* bolla dopo */
      proiettile: null,
      bolleIniziali: 0,
      scoppiate: 0,
      cadute: 0,
      colpi: 0,
      gruppoMassimo: 0,
      shake: 0,
      finita: false,
      esito: "",
      particelle: [],
      etichette: [],
      cadenti: [],                /* bolle staccate che cadono */
      scoppiElastici: [],         /* bolle in scoppio animato (rev.D) */
      rinculo: 0,                 /* rinculo di Ugo al lancio */
      blinkT: 2, blink: 0,        /* battito di ciglia */
      sfondoBolle: [],            /* bolle decorative di sfondo */
      faseMira: 0                 /* fase della mira "marciante" */
    };

    /* campo del giorno: stessa funzione usata da PB_infoCampo */
    griglia = _campoDelGiorno(seedN).griglia;
    S.bolleIniziali = _contaBolle();
    S.bolla = _prossimoColore();
    S.prossima = _prossimoColore();

    /* bolle decorative di sfondo */
    for (var sb = 0; sb < 12; sb++) {
      S.sfondoBolle.push({
        x: 10 + Math.random() * (W - 20),
        y: Math.random() * H,
        r: 4 + Math.random() * 10,
        v: 12 + Math.random() * 22,
        a: 0.05 + Math.random() * 0.07
      });
    }

    /* ------------------------------ audio --------------------------------- */

    function _sfx(nome, arg) {
      if (!window.H2_AUDIO) return;
      var f = window.H2_AUDIO[nome];
      if (typeof f !== "function") return;
      try { f(arg); } catch (e) { /* audio non critico */ }
    }

    /* --------------------------- effetti ---------------------------------- */

    function _sparks(x, y, n, colore) {
      for (var i = 0; i < n; i++) {
        var a = Math.random() * Math.PI * 2;
        var sp = 40 + Math.random() * 130;
        S.particelle.push({
          x: x, y: y,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30,
          vita: 0.25 + Math.random() * 0.3,
          r: 1 + Math.random() * 2.2,
          colore: colore || "#ffd166"
        });
      }
    }
    function _etichetta(x, y, testo) {
      S.etichette.push({ x: x, y: y, testo: testo, vita: 0.9 });
    }
    function _aggiornaParticelle(dt) {
      var i, p;
      for (i = S.particelle.length - 1; i >= 0; i--) {
        p = S.particelle[i];
        p.vita -= dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt;
        if (p.vita <= 0) S.particelle.splice(i, 1);
      }
      for (i = S.etichette.length - 1; i >= 0; i--) {
        var e = S.etichette[i];
        e.vita -= dt; e.y -= 22 * dt;
        if (e.vita <= 0) S.etichette.splice(i, 1);
      }
      for (i = S.cadenti.length - 1; i >= 0; i--) {
        var c = S.cadenti[i];
        c.vy += 900 * dt;
        c.x += c.vx * dt; c.y += c.vy * dt;
        c.rot += (c.rotv || 0) * dt;
        if (c.y > H + 30) S.cadenti.splice(i, 1);
      }
      /* scoppi elastici: micro-animazione scala 1 -> 1.25 -> 0 */
      for (i = S.scoppiElastici.length - 1; i >= 0; i--) {
        var se = S.scoppiElastici[i];
        se.ritardo -= dt;
        if (se.ritardo > 0) continue;
        se.t += dt / 0.15;
        if (se.t >= 1) { S.scoppiElastici.splice(i, 1); continue; }
      }
      /* bolle di sfondo salgono */
      for (i = 0; i < S.sfondoBolle.length; i++) {
        var b = S.sfondoBolle[i];
        b.y -= b.v * dt;
        if (b.y + b.r < 0) { b.y = H + b.r; b.x = 10 + Math.random() * (W - 20); }
      }
      /* blink di Ugo */
      S.blinkT -= dt;
      if (S.blinkT <= 0) { S.blink = 0.12; S.blinkT = 2.4 + Math.random() * 2.6; }
      if (S.blink > 0) S.blink -= dt;
      /* rinculo di Ugo */
      if (S.rinculo > 0) S.rinculo = Math.max(0, S.rinculo - dt * 6);
      S.faseMira -= dt;
    }

    /* ----------------------------- input ---------------------------------- */

    function _pos(e) {
      var rect = canvas.getBoundingClientRect();
      return { x: (e.clientX - rect.left) * (W / rect.width),
               y: (e.clientY - rect.top) * (H / rect.height) };
    }
    function _angoloDaPunt(x, y) {
      var dx = x - OX, dy = y - OY;
      return _clamp(Math.atan2(dx, -dy), -PB_CONFIG.ANGOLO_MAX, PB_CONFIG.ANGOLO_MAX);
    }

    /* la zona cliccabile dell'orango: testa + spalle/petto */
    function _toccaUgo(x, y) {
      var dx = x - OX, dy = y - PB_CONFIG.TIRATORE_Y;
      if (dx * dx + dy * dy <= 22 * 22) return true;            /* testa */
      var ex = (x - OX) / 36, ey = (y - (PB_CONFIG.TIRATORE_Y + 30)) / 28;
      return ex * ex + ey * ey <= 1;                            /* spalle e petto */
    }

    function _spara() {
      if (S.finita || S.stato !== "mira") return;
      S.stato = "volo";
      S.colpi++;
      S.rinculo = 1;
      var v = PB_CONFIG.VEL_BOLLA;
      S.proiettile = {
        x: OX, y: OY,
        vx: Math.sin(S.angolo) * v,
        vy: -Math.cos(S.angolo) * v,
        colore: S.bolla
      };
      S.bolla = S.prossima;
      S.prossima = _prossimoColore();
      _sfx("colpo");
    }

    canvas.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      if (window.H2_AUDIO && typeof window.H2_AUDIO.avvia === "function") {
        try { window.H2_AUDIO.avvia(); } catch (err) {}
      }
      var p = _pos(e);
      if (S.finita || S.stato !== "mira") return;

      if (_toccaUgo(p.x, p.y)) {
        /* tocco sull'orango: NON muove la mira, conta solo per il doppio tap */
        var ora = _ora();
        if (S.ultimoTocco && (ora - S.ultimoTocco) <= PB_CONFIG.DOPPIO_TAP_MS) {
          S.ultimoTocco = 0;
          _spara();
        } else {
          S.ultimoTocco = ora;
        }
        return;
      }

      /* tocco altrove: si mira soltanto */
      S.ultimoTocco = 0;
      S.angolo = _angoloDaPunt(p.x, p.y);
    });

    canvas.addEventListener("pointermove", function (e) {
      if (e.buttons === 0 && e.pointerType === "mouse") return;
      var p = _pos(e);
      if (!S.finita && S.stato === "mira") S.angolo = _angoloDaPunt(p.x, p.y);
    });

    window.addEventListener("keydown", function (e) {
      if (e.code === "ArrowLeft") { S.angolo = _clamp(S.angolo - 0.07, -PB_CONFIG.ANGOLO_MAX, PB_CONFIG.ANGOLO_MAX); e.preventDefault(); }
      if (e.code === "ArrowRight") { S.angolo = _clamp(S.angolo + 0.07, -PB_CONFIG.ANGOLO_MAX, PB_CONFIG.ANGOLO_MAX); e.preventDefault(); }
      if (e.code === "Space") { _spara(); e.preventDefault(); }
      if (e.code === "KeyH" && window.H2_AUDIO && typeof window.H2_AUDIO.toggleMute === "function") {
        window.H2_AUDIO.toggleMute();
      }
    });

    /* ----------------------------- regole --------------------------------- */

    function _cellaLibera(x, y) {
      var best = null, bestD = 1e9;
      for (var r = 0; r < RMAX; r++) {
        for (var c = 0; c < _nRiga(r); c++) {
          if (griglia[r][c] !== null) continue;
          if (!_adiacenteAOccupata(r, c)) continue;
          var dx = _cx(r, c) - x, dy = _cy(r) - y;
          var d = dx * dx + dy * dy;
          if (d < bestD) { bestD = d; best = { r: r, c: c }; }
        }
      }
      return best;
    }

    function _colpisce(p) {
      var rStima = Math.floor((p.y - PB_CONFIG.TOP_Y - R) / RH);
      var r0 = Math.max(0, rStima - 1), r1 = Math.min(RMAX - 1, rStima + 1);
      for (var r = r0; r <= r1; r++) {
        for (var c = 0; c < _nRiga(r); c++) {
          if (griglia[r][c] === null) continue;
          var dx = _cx(r, c) - p.x, dy = _cy(r) - p.y;
          if (dx * dx + dy * dy < D * D * 0.78) return true;
        }
      }
      return false;
    }

    function _gruppo(r0, c0, col) {
      var visti = {}, out = [], coda = [[r0, c0]];
      visti[r0 + "," + c0] = true;
      while (coda.length) {
        var cur = coda.shift();
        out.push(cur);
        var v = _vicinato(cur[0], cur[1]);
        for (var i = 0; i < v.length; i++) {
          var rr = v[i][0], cc = v[i][1];
          var k = rr + "," + cc;
          if (visti[k]) continue;
          if (griglia[rr][cc] !== col) continue;
          visti[k] = true;
          coda.push([rr, cc]);
        }
      }
      return out;
    }

    /* bolle rimaste staccate dal soffitto: cadono (con rotazione) */
    function _staccaCadenti() {
      var visti = {};
      var coda = [];
      for (var c = 0; c < _nRiga(0); c++) {
        if (griglia[0][c] !== null) { visti["0," + c] = true; coda.push([0, c]); }
      }
      while (coda.length) {
        var cur = coda.shift();
        var v = _vicinato(cur[0], cur[1]);
        for (var i = 0; i < v.length; i++) {
          var k = v[i][0] + "," + v[i][1];
          if (visti[k]) continue;
          visti[k] = true;
          coda.push(v[i]);
        }
      }
      var caduteOra = 0;
      for (var r = 0; r < RMAX; r++) {
        for (var cc2 = 0; cc2 < _nRiga(r); cc2++) {
          if (griglia[r][cc2] === null) continue;
          if (visti[r + "," + cc2]) continue;
          S.cadenti.push({
            x: _cx(r, cc2), y: _cy(r),
            vx: (Math.random() - 0.5) * 50, vy: 30 + Math.random() * 50,
            rot: 0, rotv: (Math.random() - 0.5) * 4,
            colore: griglia[r][cc2]
          });
          griglia[r][cc2] = null;
          caduteOra++;
        }
      }
      S.cadute += caduteOra;
      if (caduteOra > 0) { S.shake = 0.08; _sfx("monetina"); }
      return caduteOra;
    }

    function _risolvi(r, c) {
      var col = griglia[r][c];
      var gruppo = _gruppo(r, c, col);
      if (gruppo.length >= 3) {
        /* scoppio elastico in cascata: 40 ms di ritardo tra una bolla e l'altra */
        for (var i = 0; i < gruppo.length; i++) {
          var rr = gruppo[i][0], cc = gruppo[i][1];
          S.scoppiElastici.push({
            x: _cx(rr, cc), y: _cy(rr), colore: COLORI[col],
            ritardo: i * 0.04, t: 0
          });
          griglia[rr][cc] = null;
        }
        S.scoppiate += gruppo.length;
        if (gruppo.length > S.gruppoMassimo) S.gruppoMassimo = gruppo.length;
        _etichetta(_cx(r, c), _cy(r) - 10, "+" + gruppo.length);
        S.shake = 0.1;
        _sfx("scoppio", gruppo.length);
        _fx("ripple", _cx(r, c), _cy(r), COLORI[col]);
        _fx("pop", _cx(r, c), _cy(r), Math.min(14, gruppo.length * 2), COLORI[col]);
        if (gruppo.length >= 5) {
          _fx("flash", 0.04, 120);
          _fx("pulse", 1.02, 160);
        }
        if (gruppo.length >= 5) _sfx("catena");
        _staccaCadenti();
      }
      S.stato = "mira";
      if (_contaBolle() === 0) { S.esito = "pulito"; _chiudi(true); return; }
      if (_rigaPiuBassa() >= PB_CONFIG.RIGA_MORTE) { S.esito = "bolle in basso"; _chiudi(false); return; }
    }

    function _aggancia(p) {
      var cell = _cellaLibera(p.x, p.y);
      S.proiettile = null;
      if (!cell) { S.stato = "mira"; return; }
      griglia[cell.r][cell.c] = p.colore;
      _risolvi(cell.r, cell.c);
    }

    /* ----------------------------- fine run ------------------------------- */

    function _chiudi(risolto) {
      if (S.finita) return;
      S.finita = true;
      var tot = Math.max(1, S.bolleIniziali);
      var elim = S.scoppiate + S.cadute;
      var p1 = Math.round(PB_CONFIG.Punti.scoppiate * Math.min(1, elim / tot));
      var p2 = S.gruppoMassimo >= 7 ? PB_CONFIG.Punti.gruppo
             : S.gruppoMassimo >= 5 ? 10
             : S.gruppoMassimo >= 4 ? 5 : 0;
      var p3 = risolto ? PB_CONFIG.Punti.pulizia : 0;
      var p4 = (risolto && S.tempo <= PB_CONFIG.TETTO_TEMPO_S / 2) ? PB_CONFIG.Punti.tempo : 0;

      var dettaglio = risolto
        ? "campo pulito in " + Math.round(S.tempo) + " s (" + S.colpi + " colpi)"
        : S.scoppiate + "+" + S.cadute + " bolle, " + S.esito;

      _sfx(risolto ? "traguardo" : "morte");
      if (window.H2_AUDIO && typeof window.H2_AUDIO.ferma === "function") {
        setTimeout(function () {
          try { window.H2_AUDIO.ferma(); } catch (e) {}
        }, 2500);
      }

      fine({
        risolto: risolto,
        punti: p1 + p2 + p3 + p4,
        dettaglio: dettaglio,
        extra: {
          bolle_scoppiate: S.scoppiate,
          bolle_totali: S.bolleIniziali,
          bolle_cadute: S.cadute,
          colpi_sparati: S.colpi,
          gruppo_massimo: S.gruppoMassimo,
          durata_s: Math.round(S.tempo),
          causa: risolto ? "" : S.esito
        }
      });
    }

    /* ----------------------------- update --------------------------------- */

    function _update(dt) {
      if (S.finita) return;
      S.tempo += dt;
      if (S.shake > 0) S.shake -= dt;

      _aggiornaParticelle(dt);

      if (S.stato === "volo" && S.proiettile) {
        var p = S.proiettile;
        var vel = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
        var passi = Math.max(1, Math.ceil(vel * dt / 5));
        var h = dt / passi;
        for (var s = 0; s < passi; s++) {
          p.x += p.vx * h; p.y += p.vy * h;
          if (p.x - R <= SX) { p.x = SX + R; p.vx = Math.abs(p.vx); _sfx("rimbalzo"); }
          if (p.x + R >= DX) { p.x = DX - R; p.vx = -Math.abs(p.vx); _sfx("rimbalzo"); }
          if (p.y - R <= PB_CONFIG.TOP_Y) { _aggancia(p); break; }
          if (_colpisce(p)) { _aggancia(p); break; }
          if (S.finita) return;
        }
      }

      if (!S.finita && S.tempo >= PB_CONFIG.TETTO_TEMPO_S) {
        S.esito = "tempo scaduto";
        _chiudi(false);
      }
    }

    /* ------------------------------ disegno ------------------------------- */

    var _fondPB = null;
    function _disegnaSfondo() {
      if (!_fondPB) {
        _fondPB = document.createElement("canvas");
        _fondPB.width = W; _fondPB.height = H;
        var fg = _fondPB.getContext("2d");
        var g = fg.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, "#0a1626");
        g.addColorStop(0.55, "#101c2e");
        g.addColorStop(1, "#16213a");
        fg.fillStyle = g; fg.fillRect(0, 0, W, H);
        var v = fg.createRadialGradient(W / 2, H * 0.45, 80, W / 2, H * 0.45, 330);
        v.addColorStop(0, "rgba(0,0,0,0)");
        v.addColorStop(1, "rgba(0,0,0,0.45)");
        fg.fillStyle = v; fg.fillRect(0, 0, W, H);
      }
      ctx.drawImage(_fondPB, 0, 0);

      /* lucciole che brillano (prima erano stelle fisse) */
      var t = S.tempo;
      for (var i = 0; i < 30; i++) {
        var sx = ((i * 97 + 31) % 1000) / 1000 * W;
        var sy = ((i * 57 + 13) % 1000) / 1000 * (H * 0.7);
        var tw = 0.16 + 0.30 * (0.5 + 0.5 * Math.sin(t * 1.7 + i * 1.3));
        ctx.fillStyle = "rgba(200,190,255," + tw.toFixed(2) + ")";
        ctx.fillRect(sx, sy, 1.5, 1.5);
      }

      /* bolle di sfondo che salgono, con riflesso in alto a sinistra */
      for (var k = 0; k < S.sfondoBolle.length; k++) {
        var b = S.sfondoBolle[k];
        ctx.strokeStyle = "rgba(200,190,255," + b.a.toFixed(2) + ")";
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = "rgba(255,255,255," + Math.min(0.5, b.a * 1.6).toFixed(2) + ")";
        ctx.beginPath(); ctx.arc(b.x, b.y, Math.max(1, b.r - 1), Math.PI * 1.1, Math.PI * 1.5); ctx.stroke();
      }

      /* velo di luce sotto la HUD, come un soffitto di vetro */
      var cg = ctx.createLinearGradient(0, PB_CONFIG.TOP_Y, 0, PB_CONFIG.TOP_Y + 16);
      cg.addColorStop(0, "rgba(255,255,255,0.10)");
      cg.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = cg;
      ctx.fillRect(PB_CONFIG.MARGINE_SX, PB_CONFIG.TOP_Y,
                   PB_CONFIG.MARGINE_DX - PB_CONFIG.MARGINE_SX, 16);
    }

    /* Bolla: iridescente via CYS_FX, con ripiego sul disegno piatto.
       La chiamata al modulo esterno e' protetta: se fallisce, il frame vive. */
    function _disegnaBolla(x, y, colore, r) {
      if (!(r > 0.5)) return;
      var hue = PB_HUE[colore];
      if (window.CYS_FX && typeof CYS_FX.bolla === "function" && hue != null) {
        try { CYS_FX.bolla(ctx, x, y, r, hue, 78, 55); return; }
        catch (e) { /* si prosegue col disegno piatto */ }
      }
      ctx.fillStyle = colore;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.beginPath();
      ctx.ellipse(x - r * 0.3, y - r * 0.35, r * 0.35, r * 0.22, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.25)";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
    }

    function _disegnaGriglia() {
      for (var r = 0; r < RMAX; r++) {
        for (var c = 0; c < _nRiga(r); c++) {
          if (griglia[r][c] === null) continue;
          _disegnaBolla(_cx(r, c), _cy(r), COLORI[griglia[r][c]], R);
        }
      }
    }

    /* scoppi elastici in cascata: scala 1 -> 1.25 -> 0 */
    function _disegnaScoppi() {
      for (var i = 0; i < S.scoppiElastici.length; i++) {
        var se = S.scoppiElastici[i];
        if (se.t <= 0) continue;
        var sc = se.t < 0.35 ? 1 + se.t / 0.35 * 0.25
                : 1.25 * (1 - (se.t - 0.35) / 0.65);
        if (sc <= 0) continue;
        ctx.globalAlpha = Math.max(0, 1 - se.t);
        _disegnaBolla(se.x, se.y, se.colore, R * sc);
      }
      ctx.globalAlpha = 1;
    }

    function _disegnaCadenti() {
      for (var i = 0; i < S.cadenti.length; i++) {
        var c = S.cadenti[i];
        ctx.save();
        ctx.translate(c.x, c.y);
        if (c.rot) ctx.rotate(c.rot);
        _disegnaBolla(0, 0, COLORI[c.colore], R);
        ctx.restore();
      }
    }

    /* linea tratteggiata che mostra dove finirebbe la bolla, con puntini
       che scorrono verso il bersaglio (mira "marciante") */
    function _disegnaMira() {
      if (S.stato !== "mira" || S.finita) return;
      var x = OX, y = OY;
      var dx = Math.sin(S.angolo), dy = -Math.cos(S.angolo);
      ctx.fillStyle = "rgba(255,255,255,0.38)";
      var scorr = (S.faseMira * 40) % 18;
      var dist = 0;
      for (var i = 0; i < 160; i++) {
        x += dx * 6; y += dy * 6; dist += 6;
        if (x - R <= SX) { x = SX + R; dx = -dx; }
        if (x + R >= DX) { x = DX - R; dx = -dx; }
        if (y - R <= PB_CONFIG.TOP_Y) break;
        var ferma = false;
        var rStima = Math.floor((y - PB_CONFIG.TOP_Y - R) / RH);
        var r0 = Math.max(0, rStima - 1), r1 = Math.min(RMAX - 1, rStima + 1);
        for (var r = r0; r <= r1 && !ferma; r++) {
          for (var c = 0; c < _nRiga(r); c++) {
            if (griglia[r][c] === null) continue;
            var ex = _cx(r, c) - x, ey = _cy(r) - y;
            if (ex * ex + ey * ey < D * D * 0.78) { ferma = true; break; }
          }
        }
        if (ferma) break;
        if (((dist + scorr) % 18) < 6) { ctx.beginPath(); ctx.arc(x, y, 2, 0, Math.PI * 2); ctx.fill(); }
      }
    }

    function _disegnaOrango() {
      var hx = OX, hy = PB_CONFIG.TIRATORE_Y + S.rinculo * 3;   /* rinculo: arretra di 3 px */

      /* spalle e petto */
      ctx.fillStyle = "#b45c1a";
      ctx.beginPath(); ctx.ellipse(hx, hy + 30, 34, 26, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#e9a05a";
      ctx.beginPath(); ctx.ellipse(hx, hy + 34, 20, 18, 0, 0, Math.PI * 2); ctx.fill();

      /* orecchie */
      ctx.fillStyle = "#c96a1e";
      ctx.beginPath(); ctx.arc(hx - 18, hy - 2, 6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(hx + 18, hy - 2, 6, 0, Math.PI * 2); ctx.fill();

      /* testa */
      ctx.beginPath(); ctx.arc(hx, hy, 17, 0, Math.PI * 2); ctx.fill();

      /* ciuffo */
      ctx.beginPath();
      ctx.moveTo(hx - 5, hy - 15);
      ctx.lineTo(hx - 2, hy - 23);
      ctx.lineTo(hx + 2, hy - 17);
      ctx.lineTo(hx + 5, hy - 23);
      ctx.lineTo(hx + 6, hy - 14);
      ctx.closePath(); ctx.fill();

      /* muso */
      ctx.fillStyle = "#ffd9b3";
      ctx.beginPath(); ctx.ellipse(hx, hy + 4, 12, 10, 0, 0, Math.PI * 2); ctx.fill();

      /* occhi: seguono la mira, con battito di ciglia */
      var ex = Math.sin(S.angolo) * 2.4, ey = -Math.cos(S.angolo) * 1.8;
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.arc(hx - 5, hy - 3, 3.6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(hx + 5, hy - 3, 3.6, 0, Math.PI * 2); ctx.fill();
      if (S.blink > 0) {
        ctx.strokeStyle = "#1a1a22"; ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(hx - 8, hy - 3); ctx.lineTo(hx - 2, hy - 3);
        ctx.moveTo(hx + 2, hy - 3); ctx.lineTo(hx + 8, hy - 3);
        ctx.stroke();
      } else {
        ctx.fillStyle = "#1a1a22";
        ctx.beginPath(); ctx.arc(hx - 5 + ex, hy - 3 + ey, 1.8, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(hx + 5 + ex, hy - 3 + ey, 1.8, 0, Math.PI * 2); ctx.fill();
      }

      /* bocca: si apre leggermente al lancio */
      ctx.strokeStyle = "#7a3b12"; ctx.lineWidth = 1.6;
      ctx.beginPath();
      if (S.rinculo > 0.4) ctx.arc(hx, hy + 6, 3.4, 0.15, Math.PI - 0.15);
      else ctx.arc(hx, hy + 6, 4, 0.15, Math.PI - 0.15);
      ctx.stroke();

      /* braccio alzato che regge la bolla */
      ctx.strokeStyle = "#c96a1e"; ctx.lineWidth = 8; ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(hx + 22, hy + 6);
      ctx.quadraticCurveTo(hx + 32, hy - 22, OX + 10, OY + 12);
      ctx.stroke();
      ctx.lineCap = "butt";
    }

    function _disegnaBollaInVolo() {
      if (S.stato === "volo" && S.proiettile) {
        _disegnaBolla(S.proiettile.x, S.proiettile.y, COLORI[S.proiettile.colore], R);
      } else {
        _disegnaBolla(OX, OY - S.rinculo * 2, COLORI[S.bolla], R);
      }
    }

    function _disegnaProssima() {
      var px = W - 46, py = 458;
      var font = (window.CYS_HUD ? window.CYS_HUD.FONT : "'Segoe UI', sans-serif");
      ctx.fillStyle = "rgba(240,237,230,0.45)";
      ctx.font = "9px " + font;
      ctx.textAlign = "center";
      ctx.fillText("poi", px, py - 16);
      ctx.textAlign = "left";
      _disegnaBolla(px, py, COLORI[S.prossima], 9);
    }

    function _disegnaEffetti() {
      for (var i = 0; i < S.particelle.length; i++) {
        var p = S.particelle[i];
        ctx.globalAlpha = Math.max(0, Math.min(1, p.vita * 2.5));
        ctx.fillStyle = p.colore;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      var font = (window.CYS_HUD ? window.CYS_HUD.FONT : "'Segoe UI', sans-serif");
      ctx.font = "bold 12px " + font;
      ctx.textAlign = "center";
      for (var k = 0; k < S.etichette.length; k++) {
        var e = S.etichette[k];
        ctx.globalAlpha = Math.max(0, Math.min(1, e.vita * 1.6));
        ctx.fillStyle = "#ffd166";
        ctx.fillText(e.testo, e.x, e.y);
      }
      ctx.globalAlpha = 1;
      ctx.textAlign = "left";
    }

    /* HUD unica CYS_HUD: fascia 22 px (bolle | tempo | colpi) */
    function _disegnaHUD() {
      if (!window.CYS_HUD) return;
      var z = CYS_HUD.fascia(ctx, W);
      CYS_HUD.voce(ctx, z.xo, z.y, "bolle", _contaBolle());
      CYS_HUD.centro(ctx, z.xc, z.y, CYS_HUD.tempo(PB_CONFIG.TETTO_TEMPO_S - S.tempo));

      /* colpi a destra (dove negli altri giochi ci sono le vite) */
      ctx.save();
      ctx.textAlign = "right";
      ctx.textBaseline = "alphabetic";
      ctx.font = "bold 13px " + (window.CYS_HUD ? CYS_HUD.FONT : "'Segoe UI', sans-serif");
      ctx.fillStyle = CYS_HUD.COLORI.TESTO;
      ctx.fillText("colpi " + S.colpi, z.xd, z.y);
      ctx.restore();

      /* linea di pericolo: pulsa quando le bolle si avvicinano */
      var rigaBassa = _rigaPiuBassa();
      var vicina = rigaBassa >= PB_CONFIG.RIGA_AVVISO;
      var alphaLinea = vicina
        ? 0.45 + 0.35 * Math.abs(Math.sin(S.tempo * 6))
        : 0.45;
      ctx.strokeStyle = "rgba(255,90,74," + alphaLinea.toFixed(2) + ")";
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = vicina ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(SX, _cy(PB_CONFIG.RIGA_MORTE) - R);
      ctx.lineTo(DX, _cy(PB_CONFIG.RIGA_MORTE) - R);
      ctx.stroke();
      ctx.setLineDash([]);

      if (S.colpi === 0 && !S.finita) {
        CYS_HUD.nota(ctx, W / 2, H - 10,
          "trascina per mirare \u00b7 doppio tap su Ugo per sparare", "center");
      }

      /* audio in basso a sinistra (a destra c'e' la bolla "poi") */
      if (window.H2_AUDIO && typeof window.H2_AUDIO.eMuto === "function") {
        CYS_HUD.nota(ctx, 8, 460,
          window.H2_AUDIO.eMuto() ? "[H] audio OFF" : "[H] audio ON", "left");
      }
    }

    function _disegnaOverlay(risolto) {
      var font = (window.CYS_HUD ? window.CYS_HUD.FONT : "'Segoe UI', sans-serif");
      ctx.fillStyle = "rgba(10,8,20,0.76)";
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = "center";
      ctx.fillStyle = "#f0ede6";
      ctx.font = "bold 20px " + font;
      var titolo = risolto ? "CAMPO PULITO!"
        : (S.esito === "tempo scaduto" ? "TEMPO SCADUTO" : "BOLLE IN BASSO");
      ctx.fillText(titolo, W / 2, 190);
      ctx.font = "14px " + font;
      ctx.fillStyle = "#ffd166";
      ctx.fillText(S.scoppiate + " + " + S.cadute + " bolle \u00b7 " + S.colpi + " colpi",
                   W / 2, 220);
      ctx.fillText(Math.round(S.tempo) + " s", W / 2, 242);
      ctx.font = "24px " + font;
      ctx.fillText(risolto ? "\uD83E\uDD73\uD83C\uDFC6" : "\uD83D\uDCA5", W / 2, 292);
      ctx.textAlign = "left";
    }

    /* ------------------------------- loop --------------------------------- */

    var _erroreSegnalato = false;
    var _ultimo = 0, _rafId = 0;
    function _frame(ts) {
      if (!_ultimo) _ultimo = ts;
      var dt = Math.min(0.033, (ts - _ultimo) / 1000);
      _ultimo = ts;

      var sh = S.shake > 0 ? S.shake * 40 : 0;

      try {
        _update(dt);

        ctx.save();
        if (sh > 0) ctx.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
        _disegnaSfondo();
        _disegnaGriglia();
        _disegnaScoppi();
        _disegnaCadenti();
        _disegnaMira();
        _disegnaOrango();
        _disegnaBollaInVolo();
        _disegnaProssima();
        _disegnaEffetti();
        _disegnaHUD();
        ctx.restore();
        if (S.finita) _disegnaOverlay(S.esito === "pulito");
      } catch (e) {
        /* una grafica che fallisce non deve fermare la partita:
           il ciclo continua, lo stato torna a "mira" e l'errore
           viene segnalato una sola volta in console. */
        if (!_erroreSegnalato) {
          _erroreSegnalato = true;
          try { console.error("[Popped Bubbles] errore nel frame:", e); } catch (e2) {}
        }
        try { ctx.restore(); } catch (e3) {}
        S.proiettile = null;
        if (S.stato === "volo") S.stato = "mira";
      }

      if (!S.finita) _rafId = requestAnimationFrame(_frame);
    }

    _rafId = requestAnimationFrame(_frame);
  }

  /* --------------------- dati del campo per le simulazioni ---------------- */
  window.PB_infoCampo = function (seed) {
    var c = _campoDelGiorno((typeof seed === "number") ? seed : 42);
    var n = 0;
    for (var r = 0; r < c.griglia.length; r++)
      for (var k = 0; k < c.griglia[r].length; k++)
        if (c.griglia[r][k] !== null) n++;
    return { schema: c.nome, nBolle: Math.max(1, n) };
  };

  window.PB_CONFIG = PB_CONFIG;
  window.avviaPoppedBubbles = _avvia;

})();
