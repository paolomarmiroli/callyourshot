"use strict";
/* ============================================================================
   CallYourShot — js/brickbreaker/brickbreaker.js
   M3.1 rev.B: multi-palla + effetti (scintille, lampeggi, shake, scia, combo)
   ----------------------------------------------------------------------------
   NOVITA' REV.B (richiesta owner: "poco entusiasmante, servono effetti"):
   - CAPSULA MULTI: sdoppia la pallina in 3 (fino a 6 in campo)
   - SCINTILLE: esplosione di particelle su ogni mattone rotto
   - LAMPEGGIO: il mattone colpito lampeggia
   - SCIA: la pallina lascia una scia luminosa
   - SCREEN SHAKE: micro-scossa al colpo che rompe il mattone
   - COMBO: colpi consecutivi senza toccare la barra -> etichetta x2, x3...
   - HUD: palline in campo, capsule attive
   - BONUS PUNTI RIDEFINITO (max 100):
       mattoni rotti/totali x 60 (max 60)
     + bonus struttura 10 (tutti i 3-vite distrutti)
     + capsule prese x 3 (max 15, fino a 5 capsule)
     + muro completato 10
     + tempo: +5 se chiudi entro meta' tempo (4 dei 8 minuti)
   ----------------------------------------------------------------------------
   Contratto (INVARIATO nella firma):
     window.avviaBrickBreaker(seed, fine [, contenitore])
       fine -> { risolto, punti 0-100, dettaglio,
                 extra: { mattoni_rotti, durata_s, palline_perse,
                          vita_massima_mattone, powerup_presi, causa } }
   Config: 8 minuti di tetto, 2 vite, muro 10x10, capsule 6-9 a partita.
   ============================================================================ */
(function () {

  var BB_CONFIG = {
    LARGHEZZA: 320, ALTEZZA: 480,
    MARGINE: 8,
    TERRENO_BARRA_Y: 420,
    BARRA_W: 64, BARRA_H: 12,
    BARRA_W_LARGA: 90,
    PALLOLA_R: 6,
    VEL_PALLA_PX: 230,
    VEL_MAX_PX: 380,
    RAMP_VEL: 0.05,
    VITE_INIZIALI: 2,
    TETTO_TEMPO_S: 480,            /* 8 minuti */
    COLONNE: 10, RIGHE_MURO: 10,
    MATTONE_W: 29, MATTONE_H: 14,
    MURO_X0: 12, MURO_Y0: 46,
    CAPSULA_W: 22, CAPSULA_H: 11,
    VEL_CAPSULA: 90,
    N_CAPSULE_MIN: 6,
    N_CAPSULE_MAX: 9,
    POWERUP_DURATA_LARGHEZZA: 12,
    POWERUP_DURATA_SLOW: 10,
    MAX_PALLE: 6,
    Punti: {
      mattoni: 60, struttura: 10,
      capsula: 3, capsula_max: 15,
      completato: 10, tempo: 5
    }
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

  /* ------------------------ generazione del muro ------------------------ */
  /* Versione "facile" per partite da 8 minuti con 2 vite:
     fila 0: coronamento con 2 oro agli angoli + 2-vite;
     resto: 55% 1-vita, 30% 2-vite, 12% 3-vite, 3% oro. */
  function _generaMuro(seed) {
    var rng = _mulberry32(seed >>> 0);
    var muro = [];
    var nRighe = BB_CONFIG.RIGHE_MURO, nCol = BB_CONFIG.COLONNE;
    for (var r = 0; r < nRighe; r++) {
      var fila = [];
      for (var c = 0; c < nCol; c++) {
        var p = rng(), vita;
        if (r === 0) {
          vita = (c === 0 || c === nCol - 1) ? "oro" : 2;
        } else if (p < 0.55) vita = 1;
        else if (p < 0.85) vita = 2;
        else if (p < 0.97) vita = 3;
        else vita = "oro";
        fila.push({ vita: vita, max: (vita === "oro") ? Infinity : vita, flash: 0 });
      }
      muro.push(fila);
    }
    return muro;
  }

  /* capsule: deterministiche dal seed; 6-9 a partita, 4 tipi */
  function _pianificaCapsule(seed) {
    var rng = _mulberry32(((seed >>> 0) ^ 0xC0FFEE) >>> 0);
    var totale = BB_CONFIG.COLONNE * BB_CONFIG.RIGHE_MURO;
    var nCaps = BB_CONFIG.N_CAPSULE_MIN +
                Math.floor(rng() * (BB_CONFIG.N_CAPSULE_MAX - BB_CONFIG.N_CAPSULE_MIN + 1));
    var ordine = [];
    for (var i = 0; i < nCaps; i++) {
      ordine.push(Math.floor(rng() * totale * 0.9) + 1);
    }
    ordine.sort(function (a, b) { return a - b; });
    var tipi = ["LARGHEZZA", "SLOW", "VITE+1", "MULTI"];
    var soglie = [0.28, 0.44, 0.58, 1.00];   /* LARG 28%, SLOW 16%, VITE 14%, MULTI 42% */
    var caps = [];
    for (var k = 0; k < nCaps; k++) {
      var p = rng(), tipo = tipi[3];
      for (var t = 0; t < soglie.length; t++) {
        if (p < soglie[t]) { tipo = tipi[t]; break; }
      }
      caps.push({ suRottura: ordine[k], tipo: tipo });
    }
    return caps;
  }

  /* ------------------------------ il gioco -------------------------------- */

  function _avvia(seed, fine, contenitore) {

    contenitore = contenitore ||
                  document.querySelector("#cornice-brickbreaker") ||
                  document.querySelector('[data-slot="brickbreaker"]') ||
                  document.getElementById("cornice-gioco") ||
                  document.body;
    if (typeof fine !== "function") {
      throw new Error("[Brick Breaker] manca la callback fine(runEnd)");
    }

    /* Cornice dimensionata PRIMA del canvas (fix "schermata immensa"). */
    contenitore.style.width = "100%";
    contenitore.style.maxWidth = "380px";
    contenitore.style.margin = "0 auto";
    var largh = Math.min(contenitore.clientWidth || 380, 380);
    var alt = Math.min(Math.round(largh * BB_CONFIG.ALTEZZA / BB_CONFIG.LARGHEZZA),
                       Math.round(window.innerHeight * 0.85));
    var larghezzaFinale = Math.round(alt * BB_CONFIG.LARGHEZZA / BB_CONFIG.ALTEZZA);
    var canvas = document.createElement("canvas");
    canvas.id = "brickbreaker-canvas";
    canvas.width = BB_CONFIG.LARGHEZZA;
    canvas.height = BB_CONFIG.ALTEZZA;
    canvas.style.width = larghezzaFinale + "px";
    canvas.style.height = alt + "px";
    canvas.style.display = "block";
    canvas.style.margin = "0 auto";
    canvas.style.touchAction = "none";
    canvas.style.background = "#20242c";
    canvas.style.borderRadius = "12px";
    contenitore.innerHTML = "";
    contenitore.appendChild(canvas);

    var ctx = canvas.getContext("2d");

    var muro = _generaMuro(typeof seed === "number" ? seed : 42);
    var capsule = _pianificaCapsule(typeof seed === "number" ? seed : 42);
    var iCap = 0;

    var totali = 0, oroTot = 0, duriOro = 0;
    for (var r0 = 0; r0 < muro.length; r0++)
      for (var c0 = 0; c0 < muro[r0].length; c0++) {
        totali++;
        if (muro[r0][c0].vita === "oro") oroTot++;
      }
    function _contoDuri() {
      var n = 0;
      for (var r = 0; r < muro.length; r++)
        for (var c = 0; c < muro[r].length; c++)
          if (muro[r][c].vita === 3) n++;
      return n;
    }
    duriOro = _contoDuri();

    var S = {
      tempo: 0,
      barraX: (BB_CONFIG.LARGHEZZA - BB_CONFIG.BARRA_W) / 2,
      barraW: BB_CONFIG.BARRA_W,
      barraLargaTimer: 0,
      slowTimer: 0,
      vite: BB_CONFIG.VITE_INIZIALI,
      pallinePerse: 0,
      lanciata: false,
      palle: [],                     /* {x,y,vx,vy} — 1 o piu' (MULTI) */
      rotte: 0,
      duriRotti: 0,
      vitaMaxRotta: 0,
      combo: 0,
      powerupPresi: [],
      capsuleCadenti: [],
      particelle: [],
      etichette: [],                 /* testi fluttuanti (combo) */
      causa: "",
      finita: false,
      occhi: { px: 0, py: 0 },
      espressione: "neutra",
      blinkTimer: 2 + Math.random() * 3, blink: 0,
      dragAttivo: false,
      shake: 0,
      scia: []                       /* scia delle palline */
    };

    function _pallaNuova() {
      return {
        x: S.barraX + S.barraW / 2,
        y: BB_CONFIG.TERRENO_BARRA_Y - BB_CONFIG.PALLOLA_R - 2,
        vx: 0, vy: 0
      };
    }
    S.palle = [_pallaNuova()];

    function _pallaPronta() {
      S.palle = [_pallaNuova()];
      S.lanciata = false;
      S.scia = [];
    }

    /* ---------------- input: drag sotto la barra ---------------- */
    function _muoviBarra(x) {
      var half = S.barraW / 2;
      S.barraX = _clamp(x - half, BB_CONFIG.MARGINE,
                        BB_CONFIG.LARGHEZZA - BB_CONFIG.MARGINE - S.barraW);
      if (!S.lanciata && S.palle.length === 1) {
        S.palle[0].x = S.barraX + S.barraW / 2;
        S.palle[0].y = BB_CONFIG.TERRENO_BARRA_Y - BB_CONFIG.PALLOLA_R - 2;
      }
    }
    function _lanciaMax() { _lanciaPalla(); }
    function _lanciaPalla() {
      if (S.lanciata || S.finita) return;
      S.lanciata = true;
      var ang = (-Math.PI / 2) + (Math.random() * 0.4 - 0.2);
      var v = _velocitaPalla();
      S.palle[0].vx = Math.sin(ang) * v;
      S.palle[0].vy = Math.cos(ang) * v;
      if (S.palle[0].vy > -v * 0.5) S.palle[0].vy = -v * 0.5;
      if (window.H2_AUDIO) H2_AUDIO.salto();
    }
    canvas.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      if (window.H2_AUDIO) H2_AUDIO.avvia();
      S.dragAttivo = true;
      var rect = canvas.getBoundingClientRect();
      var scaleX = BB_CONFIG.LARGHEZZA / rect.width;
      _muoviBarra((e.clientX - rect.left) * scaleX);
      _lanciaPalla();
    });
    canvas.addEventListener("pointermove", function (e) {
      if (!S.dragAttivo) return;
      var rect = canvas.getBoundingClientRect();
      var scaleX = BB_CONFIG.LARGHEZZA / rect.width;
      _muoviBarra((e.clientX - rect.left) * scaleX);
    });
    window.addEventListener("pointerup", function () { S.dragAttivo = false; });
    window.addEventListener("keydown", function (e) {
      if (e.code === "ArrowLeft")  _muoviBarra(S.barraX + S.barraW / 2 - 18);
      if (e.code === "ArrowRight") _muoviBarra(S.barraX + S.barraW / 2 + 18);
      if (e.code === "Space") { _lanciaPalla(); if (window.H2_AUDIO) H2_AUDIO.avvia(); }
      if (e.code === "KeyH" && window.H2_AUDIO) H2_AUDIO.toggleMute();
    });

    function _velocitaPalla() {
      var frac = S.rotte / Math.max(1, totali - oroTot);
      var v = BB_CONFIG.VEL_PALLA_PX * (1 + BB_CONFIG.RAMP_VEL * frac * 10 * 0.1);
      v = Math.min(v, BB_CONFIG.VEL_MAX_PX);
      if (S.slowTimer > 0) v *= 0.75;
      return v;
    }

    /* -------------------------- effetti ----------------------------------- */

    function _sparks(x, y, n, colore) {
      for (var i = 0; i < n; i++) {
        var a = Math.random() * Math.PI * 2;
        var sp = 40 + Math.random() * 120;
        S.particelle.push({
          x: x, y: y,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30,
          vita: 0.25 + Math.random() * 0.35,
          r: 1 + Math.random() * 2.4,
          colore: colore || "#dcae3e"
        });
      }
    }
    function _etichetta(x, y, testo) {
      S.etichette.push({ x: x, y: y, testo: testo, vita: 0.8 });
    }

    /* -------------------------- fine run ---------------------------------- */

    function _chiudi(risolto) {
      if (S.finita) return;
      S.finita = true;
      var base = totali - oroTot;
      var punti = Math.min(BB_CONFIG.Punti.mattoni,
                           Math.round(S.rotte / Math.max(1, base) * BB_CONFIG.Punti.mattoni)) +
                  (S.duriRotti >= duriOro ? BB_CONFIG.Punti.struttura : 0) +
                  Math.min(BB_CONFIG.Punti.capsula_max, S.powerupPresi.length * BB_CONFIG.Punti.capsula) +
                  (risolto ? BB_CONFIG.Punti.completato : 0) +
                  (risolto && S.tempo <= BB_CONFIG.TETTO_TEMPO_S / 2 ? BB_CONFIG.Punti.tempo : 0);

      var dettaglio = risolto
        ? "muro completato in " + Math.round(S.tempo) + " s (" + S.powerupPresi.length + " capsule)"
        : S.causa;

      if (risolto) {
        _sparks(BB_CONFIG.LARGHEZZA / 2, 200, 80, "#dcae3e");
        if (window.H2_AUDIO) H2_AUDIO.traguardo();
      } else if (window.H2_AUDIO) H2_AUDIO.morte();
      if (window.H2_AUDIO) setTimeout(H2_AUDIO.ferma, 2500);

      fine({
        risolto: risolto,
        punti: punti,
        dettaglio: dettaglio,
        extra: {
          mattoni_rotti: S.rotte,
          durata_s: Math.round(S.tempo),
          palline_perse: S.pallinePerse,
          vita_massima_mattone: S.vitaMaxRotta,
          powerup_presi: S.powerupPresi.slice(),
          causa: risolto ? "" : S.causa
        }
      });
    }

    /* --------------------------- aggiornamento ---------------------------- */

    function _update(dt) {
      if (S.finita) return;
      S.tempo += dt;

      /* timers */
      if (S.barraLargaTimer > 0) {
        S.barraLargaTimer -= dt;
        if (S.barraLargaTimer <= 0) S.barraW = BB_CONFIG.BARRA_W;
      }
      if (S.slowTimer > 0) S.slowTimer -= dt;

      /* blink di Bruno */
      S.blinkTimer -= dt;
      if (S.blinkTimer <= 0) { S.blink = 0.15; S.blinkTimer = 2 + Math.random() * 3; }
      if (S.blink > 0) S.blink -= dt;

      /* lampeggio mattoni */
      for (var fr = 0; fr < muro.length; fr++)
        for (var fc = 0; fc < muro[fr].length; fc++)
          if (muro[fr][fc].flash > 0) muro[fr][fc].flash -= dt;

      /* shapke */
      if (S.shake > 0) S.shake -= dt;

      /* particelle */
      for (var pi = S.particelle.length - 1; pi >= 0; pi--) {
        var pt = S.particelle[pi];
        pt.vita -= dt;
        pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 220 * dt;
        if (pt.vita <= 0) S.particelle.splice(pi, 1);
      }
      /* etichette */
      for (var ei = S.etichette.length - 1; ei >= 0; ei--) {
        var et = S.etichette[ei];
        et.vita -= dt; et.y -= 24 * dt;
        if (et.vita <= 0) S.etichette.splice(ei, 1);
      }

      /* capsule cadenti */
      for (var i = S.capsuleCadenti.length - 1; i >= 0; i--) {
        var cap = S.capsuleCadenti[i];
        cap.y += BB_CONFIG.VEL_CAPSULA * dt;
        if (cap.y + BB_CONFIG.CAPSULA_H >= BB_CONFIG.TERRENO_BARRA_Y &&
            cap.y <= BB_CONFIG.TERRENO_BARRA_Y + BB_CONFIG.BARRA_H &&
            cap.x + BB_CONFIG.CAPSULA_W >= S.barraX &&
            cap.x <= S.barraX + S.barraW) {
          S.capsuleCadenti.splice(i, 1);
          _applicaCapsula(cap.tipo);
        } else if (cap.y > BB_CONFIG.ALTEZZA) {
          S.capsuleCadenti.splice(i, 1);
        }
      }

      /* palla(e) */
      if (S.lanciata) {
        var v = _velocitaPalla();
        for (var bi = S.palle.length - 1; bi >= 0; bi--) {
          var b = S.palle[bi];
          var sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy) || 1;
          b.vx = b.vx / sp * v;
          b.vy = b.vy / sp * v;

          b.x += b.vx * dt;
          b.y += b.vy * dt;

          /* muri */
          if (b.x < BB_CONFIG.MARGINE + BB_CONFIG.PALLOLA_R) {
            b.x = BB_CONFIG.MARGINE + BB_CONFIG.PALLOLA_R;
            b.vx = Math.abs(b.vx);
          }
          if (b.x > BB_CONFIG.LARGHEZZA - BB_CONFIG.MARGINE - BB_CONFIG.PALLOLA_R) {
            b.x = BB_CONFIG.LARGHEZZA - BB_CONFIG.MARGINE - BB_CONFIG.PALLOLA_R;
            b.vx = -Math.abs(b.vx);
          }
          if (b.y < BB_CONFIG.MARGINE + BB_CONFIG.PALLOLA_R) {
            b.y = BB_CONFIG.MARGINE + BB_CONFIG.PALLOLA_R;
            b.vy = Math.abs(b.vy);
          }

          /* barra */
          if (b.vy > 0 &&
              b.y + BB_CONFIG.PALLOLA_R >= BB_CONFIG.TERRENO_BARRA_Y &&
              b.y <= BB_CONFIG.TERRENO_BARRA_Y + BB_CONFIG.BARRA_H &&
              b.x >= S.barraX - BB_CONFIG.PALLOLA_R &&
              b.x <= S.barraX + S.barraW + BB_CONFIG.PALLOLA_R) {
            b.y = BB_CONFIG.TERRENO_BARRA_Y - BB_CONFIG.PALLOLA_R;
            var rel = _clamp((b.x - (S.barraX + S.barraW / 2)) / (S.barraW / 2), -1, 1);
            var angolo = rel * (Math.PI / 3);
            b.vx = Math.sin(angolo) * v;
            b.vy = -Math.cos(angolo) * v;
            S.combo = 0;                       /* toccare la barra azzera la combo */
            if (window.H2_AUDIO) H2_AUDIO.salto();
          }

          /* sotto il fondo: questa pallina e' persa */
          if (b.y > BB_CONFIG.ALTEZZA + 20) {
            S.palle.splice(bi, 1);
            continue;
          }

          /* mattoni */
          _collideMattoni(b);
        }

        /* nessuna pallina in campo -> si perde una vita */
        if (S.palle.length === 0) {
          S.pallinePerse++;
          S.vite--;
          S.combo = 0;
          if (S.vite <= 0) {
            S.causa = "pallina persa x" + BB_CONFIG.VITE_INIZIALI;
            _chiudi(false);
            return;
          }
          _pallaPronta();
        }

        /* muro completato? */
        if (S.rotte >= totali - oroTot) {
          S.causa = "muro completato!";
          _chiudi(true);
          return;
        }

        /* tempo scaduto */
        if (S.tempo >= BB_CONFIG.TETTO_TEMPO_S) {
          S.causa = "tempo scaduto";
          _chiudi(false);
          return;
        }
      }

      /* scia */
      if (S.lanciata && S.palle.length > 0) {
        S.scia.push({ x: S.palle[0].x, y: S.palle[0].y, vita: 0.22 });
      }
      for (var si = S.scia.length - 1; si >= 0; si--) {
        S.scia[si].vita -= dt;
        if (S.scia[si].vita <= 0) S.scia.splice(si, 1);
      }
      if (S.scia.length > 120) S.scia.splice(0, S.scia.length - 120);

      /* espressione e occhi di Bruno (seguono la pallina piu' vicina) */
      var mira = S.palle[0] || { x: BB_CONFIG.LARGHEZZA / 2, y: BB_CONFIG.TERRENO_BARRA_Y };
      var bestD = 1e9;
      for (var mi = 0; mi < S.palle.length; mi++) {
        var dd = BB_CONFIG.TERRENO_BARRA_Y - S.palle[mi].y;
        if (dd < bestD) { bestD = dd; mira = S.palle[mi]; }
      }
      if (bestD < 90 && mira.vy > 0) S.espressione = "preoccupata";
      else S.espressione = (S.rotte > 0 && S.rotte >= totali - oroTot - 8) ? "felice" : "neutra";

      var dx = mira.x - (S.barraX + S.barraW / 2);
      var dy = mira.y - BB_CONFIG.TERRENO_BARRA_Y;
      var dlen = Math.sqrt(dx * dx + dy * dy) || 1;
      S.occhi.px = (dx / dlen) * 2.5;
      S.occhi.py = (dy / dlen) * 1.5;
    }

    function _applicaCapsula(tipo) {
      S.powerupPresi.push(tipo);
      if (tipo === "LARGHEZZA") {
        S.barraW = BB_CONFIG.BARRA_W_LARGA;
        S.barraLargaTimer = BB_CONFIG.POWERUP_DURATA_LARGHEZZA;
      } else if (tipo === "SLOW") {
        S.slowTimer = BB_CONFIG.POWERUP_DURATA_SLOW;
      } else if (tipo === "VITE+1") {
        S.vite += 1;
      } else if (tipo === "MULTI") {
        _sdoppiaPalla();
      }
      if (window.H2_AUDIO) H2_AUDIO.monetina();
      _etichetta(S.barraX + S.barraW / 2, BB_CONFIG.TERRENO_BARRA_Y - 24, tipo);
    }

    /* MULTI: aggiunge 2 palline attorno alla prima (fino a MAX_PALLE) */
    function _sdoppiaPalla() {
      if (S.palle.length === 0) return;
      var src = S.palle[0];
      var v = _velocitaPalla();
      var angBase = Math.atan2(src.vy, src.vx);
      var aggiunte = 0;
      for (var k = 0; k < 2 && S.palle.length < BB_CONFIG.MAX_PALLE; k++) {
        var off = (k === 0 ? -0.55 : 0.55);   /* ± ~32 gradi */
        S.palle.push({
          x: src.x, y: src.y,
          vx: Math.cos(angBase + off) * v,
          vy: Math.sin(angBase + off) * v
        });
        aggiunte++;
      }
      if (aggiunte > 0) _sparks(src.x, src.y, 12, "#f0ede6");
    }

    function _collideMattoni(b) {
      var raggio = BB_CONFIG.PALLOLA_R;
      var cx = b.x, cy = b.y;
      var cMin = Math.floor((cx - raggio - BB_CONFIG.MURO_X0) / (BB_CONFIG.MATTONE_W + 1));
      var cMax = Math.floor((cx + raggio - BB_CONFIG.MURO_X0) / (BB_CONFIG.MATTONE_W + 1));
      var rMin = Math.floor((cy - raggio - BB_CONFIG.MURO_Y0) / (BB_CONFIG.MATTONE_H + 2));
      var rMax = Math.floor((cy + raggio - BB_CONFIG.MURO_Y0) / (BB_CONFIG.MATTONE_H + 2));
      for (var r = Math.max(0, rMin); r <= Math.min(muro.length - 1, rMax); r++) {
        for (var c = Math.max(0, cMin); c <= Math.min(muro[0].length - 1, cMax); c++) {
          var m = muro[r][c];
          if (m.vita === 0) continue;
          var bx = BB_CONFIG.MURO_X0 + c * (BB_CONFIG.MATTONE_W + 1);
          var by = BB_CONFIG.MURO_Y0 + r * (BB_CONFIG.MATTONE_H + 2);
          var nx = Math.max(bx, Math.min(cx, bx + BB_CONFIG.MATTONE_W));
          var ny = Math.max(by, Math.min(cy, by + BB_CONFIG.MATTONE_H));
          var ddx = cx - nx, ddy = cy - ny;
          if (ddx * ddx + ddy * ddy <= raggio * raggio) {
            var overlapX = raggio - Math.abs(ddx);
            var overlapY = raggio - Math.abs(ddy);
            if (overlapX < overlapY) {
              b.vx = (cx < nx ? -Math.abs(b.vx) : Math.abs(b.vx));
            } else {
              b.vy = (cy < ny ? -Math.abs(b.vy) : Math.abs(b.vy));
            }
            m.flash = 0.12;

            if (m.vita !== "oro") {
              m.vita--;
              var cxBottone = bx + BB_CONFIG.MATTONE_W / 2;
              var cyBottone = by + BB_CONFIG.MATTONE_H / 2;
              if (m.vita === 0) {
                S.rotte++;
                S.combo++;
                S.shake = 0.06;
                if (m.max === 3) S.duriRotti++;
                S.vitaMaxRotta = Math.max(S.vitaMaxRotta, m.max === Infinity ? 0 : m.max);

                _sparks(cxBottone, cyBottone, 7 + (m.max === 3 ? 5 : 0), _coloreMat(m.max));

                /* capsule: e' il momento giusto? */
                while (iCap < capsule.length && capsule[iCap].suRottura <= S.rotte) {
                  S.capsuleCadenti.push({
                    x: bx, y: by, tipo: capsule[iCap].tipo
                  });
                  iCap++;
                }

                if (S.combo >= 2) _etichetta(cxBottone, cyBottone, "x" + S.combo);

                if (window.H2_AUDIO) H2_AUDIO.atterraggio();
              } else {
                S.vitaMaxRotta = Math.max(S.vitaMaxRotta, m.vita + 1);
                _sparks(cxBottone, cyBottone, 3, "#f0ede6");
                if (window.H2_AUDIO) H2_AUDIO.atterraggio();
              }
            } else {
              _sparks(cxBottone, cyBottone, 4, "#b99043");
            }
            return;
          }
        }
      }
    }

    function _coloreMat(v) {
      if (v === 3) return "#8a5a44";
      if (v === 2) return "#5a6b8a";
      return "#4a5d3a";
    }

    /* ----------------------------- disegno -------------------------------- */

    function _disegnaSfondo() {
      ctx.fillStyle = "#20242c";
      ctx.fillRect(0, 0, BB_CONFIG.LARGHEZZA, BB_CONFIG.ALTEZZA);
      ctx.strokeStyle = "rgba(255,255,255,0.03)";
      ctx.lineWidth = 1;
      for (var x = BB_CONFIG.MARGINE; x < BB_CONFIG.LARGHEZZA; x += 30) {
        ctx.beginPath();
        ctx.moveTo(x, 0); ctx.lineTo(x, BB_CONFIG.ALTEZZA);
        ctx.stroke();
      }
      ctx.fillStyle = "rgba(200,80,60,0.15)";
      ctx.fillRect(BB_CONFIG.MARGINE, BB_CONFIG.TERRENO_BARRA_Y + BB_CONFIG.BARRA_H + 2,
                   BB_CONFIG.LARGHEZZA - 2 * BB_CONFIG.MARGINE, 4);
    }

    function _disegnaMuro() {
      for (var r = 0; r < muro.length; r++) {
        for (var c = 0; c < muro[r].length; c++) {
          var m = muro[r][c];
          if (m.vita === 0) continue;
          var bx = BB_CONFIG.MURO_X0 + c * (BB_CONFIG.MATTONE_W + 1);
          var by = BB_CONFIG.MURO_Y0 + r * (BB_CONFIG.MATTONE_H + 2);
          var colore;
          if (m.vita === "oro") colore = "#b99043";
          else if (m.vita === 3) colore = "#8a5a44";
          else if (m.vita === 2) colore = "#5a6b8a";
          else colore = "#4a5d3a";
          ctx.fillStyle = colore;
          ctx.fillRect(bx, by, BB_CONFIG.MATTONE_W, BB_CONFIG.MATTONE_H);

          if (m.vita !== "oro" && m.max > 1 && m.vita < m.max) {
            ctx.strokeStyle = "rgba(0,0,0,0.35)";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(bx + 4, by + 2); ctx.lineTo(bx + 10, by + 8);
            ctx.stroke();
            if (m.vita === 1 && m.max === 3) {
              ctx.beginPath();
              ctx.moveTo(bx + 20, by + 3); ctx.lineTo(bx + 14, by + 11);
              ctx.stroke();
            }
          }
          if (m.vita === "oro" || m.vita === 3) {
            ctx.fillStyle = "rgba(255,255,255,0.10)";
            ctx.fillRect(bx, by, BB_CONFIG.MATTONE_W, 3);
          }
          /* lampeggio del colpo */
          if (m.flash > 0) {
            ctx.fillStyle = "rgba(255,255,255," + (m.flash / 0.12 * 0.55) + ")";
            ctx.fillRect(bx, by, BB_CONFIG.MATTONE_W, BB_CONFIG.MATTONE_H);
          }
        }
      }
    }

    function _disegnaBruno() {
      var y = BB_CONFIG.TERRENO_BARRA_Y;
      var x = S.barraX, w = S.barraW, h = BB_CONFIG.BARRA_H;
      var corpo = "#8a94a2", scuro = "#6e7682";

      ctx.fillStyle = "rgba(0,0,0,0.25)";
      ctx.fillRect(x + 2, y + 3, w, h);
      ctx.fillStyle = corpo;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = scuro;
      ctx.fillRect(x, y + h - 3, w, 3);

      var occhioDX = Math.min(11, w / 5);
      var cxBarra = x + w / 2;
      [cxBarra - occhioDX, cxBarra + occhioDX].forEach(function (ox) {
        ctx.fillStyle = "#f0ede6";
        ctx.beginPath();
        ctx.ellipse(ox, y + 4, 4, 3.4, 0, 0, Math.PI * 2);
        ctx.fill();
        if (S.blink > 0) {
          ctx.strokeStyle = "#222"; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(ox - 3, y + 4); ctx.lineTo(ox + 3, y + 4); ctx.stroke();
        } else {
          ctx.fillStyle = "#222";
          ctx.beginPath();
          ctx.arc(ox + S.occhi.px, y + 4 + S.occhi.py, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      ctx.strokeStyle = "#3a3a42"; ctx.lineWidth = 1.5;
      if (S.espressione === "preoccupata") {
        ctx.beginPath();
        ctx.moveTo(cxBarra - 5, y + 9); ctx.lineTo(cxBarra + 5, y + 7);
        ctx.stroke();
      } else if (S.espressione === "felice") {
        ctx.beginPath();
        ctx.arc(cxBarra, y + 6, 5, 0.15, Math.PI - 0.15);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(cxBarra - 4, y + 8); ctx.lineTo(cxBarra + 4, y + 8);
        ctx.stroke();
      }
    }

    function _disegnaPalle() {
      var r = BB_CONFIG.PALLOLA_R;
      /* scia */
      for (var i = 0; i < S.scia.length; i++) {
        var s = S.scia[i];
        ctx.fillStyle = "rgba(232,228,216," + (s.vita / 0.22 * 0.18) + ")";
        ctx.beginPath(); ctx.arc(s.x, s.y, r * 0.8, 0, Math.PI * 2); ctx.fill();
      }
      for (var k = 0; k < S.palle.length; k++) {
        var p = S.palle[k];
        ctx.fillStyle = "rgba(0,0,0,0.25)";
        ctx.beginPath(); ctx.arc(p.x + 2, p.y + 3, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#e8e4d8";
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.5)";
        ctx.beginPath(); ctx.arc(p.x - 2, p.y - 2, r * 0.35, 0, Math.PI * 2); ctx.fill();
      }
      if (!S.lanciata) {
        ctx.fillStyle = "rgba(240,237,230,0.85)";
        ctx.font = "bold 12px 'Segoe UI', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("tocca per lanciare", BB_CONFIG.LARGHEZZA / 2, BB_CONFIG.TERRENO_BARRA_Y - 40);
        ctx.textAlign = "left";
      }
    }

    function _disegnaCapsule() {
      for (var i = 0; i < S.capsuleCadenti.length; i++) {
        var cap = S.capsuleCadenti[i];
        var colore = cap.tipo === "LARGHEZZA" ? "#5a6b8a"
                   : cap.tipo === "SLOW" ? "#4a5d3a"
                   : cap.tipo === "MULTI" ? "#7a4a8a"
                   : "#b99043";
        ctx.fillStyle = colore;
        ctx.fillRect(cap.x, cap.y, BB_CONFIG.CAPSULA_W, BB_CONFIG.CAPSULA_H);
        ctx.fillStyle = "rgba(255,255,255,0.35)";
        ctx.fillRect(cap.x, cap.y, BB_CONFIG.CAPSULA_W, 2);
        ctx.fillStyle = "#fff";
        ctx.font = "bold 9px 'Segoe UI', sans-serif";
        var lettera = cap.tipo === "LARGHEZZA" ? "L"
                    : cap.tipo === "SLOW" ? "S"
                    : cap.tipo === "MULTI" ? "M" : "V";
        ctx.fillText(lettera, cap.x + BB_CONFIG.CAPSULA_W / 2 - 3, cap.y + BB_CONFIG.CAPSULA_H - 2);
      }
    }

    function _disegnaEffetti() {
      /* particelle */
      for (var i = 0; i < S.particelle.length; i++) {
        var p = S.particelle[i];
        ctx.globalAlpha = Math.max(0, Math.min(1, p.vita * 2.5));
        ctx.fillStyle = p.colore;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      /* etichette */
      for (var k = 0; k < S.etichette.length; k++) {
        var e = S.etichette[k];
        ctx.globalAlpha = Math.max(0, Math.min(1, e.vita * 1.6));
        ctx.fillStyle = "#ffd166";
        ctx.font = "bold 14px 'Segoe UI', sans-serif";
        ctx.fillText(e.testo, e.x, e.y);
      }
      ctx.globalAlpha = 1;
    }

    function _disegnaHUD() {
      ctx.fillStyle = "rgba(240,237,230,0.75)";
      ctx.font = "bold 12px 'Segoe UI', sans-serif";
      var vx = BB_CONFIG.LARGHEZZA - BB_CONFIG.MARGINE - 8;
      for (var i = 0; i < S.vite; i++) {
        ctx.fillStyle = "#e8e4d8";
        ctx.beginPath(); ctx.arc(vx - i * 14, 16, 4, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = "rgba(240,237,230,0.75)";
      ctx.fillText(S.rotte + "/" + (totali - oroTot) + " mattoni", 10, 20);
      var t = Math.max(0, BB_CONFIG.TETTO_TEMPO_S - S.tempo);
      ctx.fillText(Math.ceil(t) + " s", BB_CONFIG.LARGHEZZA / 2 - 12, 20);
      if (S.palle.length > 1) {
        ctx.fillStyle = "#c9a9e0";
        ctx.fillText("\u25CF\u25CF " + S.palle.length + " palline", BB_CONFIG.LARGHEZZA / 2 - 28, 36);
      }
      if (window.H2_AUDIO) {
        ctx.fillStyle = "rgba(240,237,230,0.4)";
        ctx.font = "10px 'Segoe UI', sans-serif";
        ctx.fillText(window.H2_AUDIO.eMuto() ? "[H] audio OFF" : "[H] audio ON", 10, BB_CONFIG.ALTEZZA - 10);
      }
      var py = 36;
      if (S.barraLargaTimer > 0) {
        ctx.fillStyle = "rgba(140,160,200,0.9)";
        ctx.fillText("LARGHEZZA " + Math.ceil(S.barraLargaTimer) + "s", 10, py); py += 13;
      }
      if (S.slowTimer > 0) {
        ctx.fillStyle = "rgba(130,160,100,0.9)";
        ctx.fillText("SLOW " + Math.ceil(S.slowTimer) + "s", 10, py); py += 13;
      }
    }

    function _disegnaOverlay(risolto) {
      ctx.fillStyle = "rgba(18,18,24,0.72)";
      ctx.fillRect(0, 0, BB_CONFIG.LARGHEZZA, BB_CONFIG.ALTEZZA);
      ctx.textAlign = "center";
      ctx.fillStyle = "#f0ede6";
      ctx.font = "bold 20px 'Segoe UI', sans-serif";
      var titolo = risolto ? "MURO COMPLETATO!"
        : (S.causa === "tempo scaduto" ? "TEMPO SCADUTO" : "PALLINE ESAURITE");
      ctx.fillText(titolo, BB_CONFIG.LARGHEZZA / 2, 200);
      ctx.font = "14px 'Segoe UI', sans-serif";
      ctx.fillStyle = "#dcae3e";
      ctx.fillText(S.rotte + " mattoni in " + Math.round(S.tempo) + " s", BB_CONFIG.LARGHEZZA / 2, 228);
      ctx.fillText(S.pallinePerse + " palline perse, " + S.powerupPresi.length + " capsule prese",
                   BB_CONFIG.LARGHEZZA / 2, 250);
      ctx.font = "24px 'Segoe UI', sans-serif";
      ctx.fillText(risolto ? "\uD83E\uDD73\uD83C\uDFC6" : "\uD83E\uDD73", BB_CONFIG.LARGHEZZA / 2, 296);
      ctx.textAlign = "left";
    }

    /* ------------------------------ il loop ------------------------------- */
    var _ultimo = 0, _rafId = 0;

    function _frame(ts) {
      if (!_ultimo) _ultimo = ts;
      var dt = Math.min(0.033, (ts - _ultimo) / 1000);
      _ultimo = ts;

      _update(dt);

      /* micro-scossa */
      var sh = S.shake > 0 ? S.shake * 40 : 0;
      ctx.save();
      if (sh > 0) ctx.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);

      _disegnaSfondo();
      _disegnaMuro();
      _disegnaCapsule();
      _disegnaBruno();
      _disegnaPalle();
      _disegnaEffetti();
      _disegnaHUD();
      ctx.restore();

      if (S.finita) _disegnaOverlay(S.rotte >= totali - oroTot);

      if (!S.finita) _rafId = requestAnimationFrame(_frame);
    }

    _rafId = requestAnimationFrame(_frame);
  }

  window.BB_CONFIG = BB_CONFIG;
  window.avviaBrickBreaker = _avvia;

})();
