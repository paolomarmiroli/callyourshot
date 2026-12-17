"use strict";
/* ============================================================================
   CallYourShot — js/brickbreaker/brickbreaker.js
   M3.1: Brick Breaker v1 — barra-faccina "Bruno", muro seedato dal giorno
   ----------------------------------------------------------------------------
   Contratto (SPECIFICA BRICKBREAKER-M3 v1.0):
     window.avviaBrickBreaker(seed, fine [, contenitore])
       seed  -> numero (seed del giorno, fornito dal motore)
       fine  -> callback UNA sola volta a fine run con:
                { risolto: bool,            // muro completato
                  punti: 0-100,
                  dettaglio: stringa,
                  extra: {
                    mattoni_rotti: n,
                    durata_s: n,
                    palline_perse: 0-3,
                    vita_massima_mattone: n,     // 1..3 (0 se nessun rotto)
                    powerup_presi: [...nomi],    // es. ["LARGHEZZA","VITE+1"]
                    causa: "" | "pallina persa x3" | "muro completato!" | "tempo scaduto"
                  } }
   PUNTI (max 100):
     mattoni rotti / totali x 60  (max 60)
   + bonus struttura 10          (TUTTI i mattoni 3-vite distrutti)
   + power-up non usati x 5       (max 25: 5 capsule)
   + muro completato 5
   --------------------------------------------------------------------------------
   DESIGN (dalla spec approvata):
   - Pallina UNICA. Drag assoluto sotto la barra (dito mai sul campo).
     Su desktop: mouse o frecce sinistra/destra.
   - Muro seedato: layout identico per tutti dal seed del giorno.
     Mattoni 1/2/3 vite + "oro" (indistruttibile, +punti).
   - Capsule power-up deterministiche dal seed: LARGHEZZA, SLOW, VITE+1.
   - Tetto di fine run: muro finito OPPURE 3 palline perse OPPURE 150 s.
   - Bruno: barra con occhi che seguono la pallina, espressioni sobrie.
   - Palette "arcade adulto" coordinata con Hurdles (niente kawaii).
   - AUDIO: si aggancia a H2_AUDIO se presente (stesse guardie soft);
     per Brick Breaker: musica riutilizzata in modalita' "prato", SFX dedicati.
   ============================================================================ */
(function () {

  var BB_CONFIG = {
    LARGHEZZA: 320, ALTEZZA: 480,
    MARGINE: 8,
    TERRENO_BARRA_Y: 420,          /* y della barra */
    BARRA_W: 64, BARRA_H: 12,
    BARRA_W_LARGA: 90,
    PALLOLA_R: 6,
    VEL_PALLA_PX: 250,             /* px/s iniziale */
    VEL_MAX_PX: 420,               /* tetto moderato */
    RAMP_VEL: 0.06,                /* +6% ogni 10% di muro distrutto */
    VITE_INIZIALI: 3,
    TETTO_TEMPO_S: 150,
    COLONNE: 10, RIGHE_MURO: 12,
    MATTONE_W: 29, MATTONE_H: 14,
    MURO_X0: 12, MURO_Y0: 46,
    CAPSULA_W: 22, CAPSULA_H: 11,
    VEL_CAPSULA: 90,
    POWERUP_DURATA_LARGHEZZA: 12,
    POWERUP_DURATA_SLOW: 10,
    Punti: { struttura: 10, powerup_non_usato: 5, muro_completato: 5 }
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
  /* Seed -> layout. Distribuzione: 40% 1vita, 30% 2vite, 20% 3vite, 10% oro.
     Fila 0 (in alto): mattoni piu' duri. Angoli: oro (firma del giorno). */

  function _generaMuro(seed) {
    var rng = _mulberry32(seed >>> 0);
    var muro = [];
    var nRighe = BB_CONFIG.RIGHE_MURO, nCol = BB_CONFIG.COLONNE;
    for (var r = 0; r < nRighe; r++) {
      var fila = [];
      for (var c = 0; c < nCol; c++) {
        var p = rng(), vita;
        if (r === 0) {
          vita = (c === 0 || c === nCol - 1 || p < 0.20) ? "oro" : 3;
        } else if (p < 0.40) vita = 1;
        else if (p < 0.70) vita = 2;
        else if (p < 0.90) vita = 3;
        else vita = "oro";
        fila.push({ vita: vita, max: (vita === "oro") ? Infinity : vita });
      }
      muro.push(fila);
    }
    return muro;
  }

  /* capsule: deterministiche, circa 1 ogni ~14 mattoni distrutti-sfortunati */
  function _pianificaCapsule(seed) {
    var rng = _mulberry32(((seed >>> 0) ^ 0xC0FFEE) >>> 0);
    var totale = BB_CONFIG.COLONNE * BB_CONFIG.RIGHE_MURO;
    var nCaps = 4 + Math.floor(rng() * 3);      /* 4-6 capsule */
    var ordine = [];                             /* su quale rottura cade */
    for (var i = 0; i < nCaps; i++) {
      ordine.push(Math.floor(rng() * totale * 0.9) + 1);  /* mai a fine muro */
    }
    ordine.sort(function (a, b) { return a - b; });
    var tipi = ["LARGHEZZA", "SLOW", "VITE+1"];
    var pesi = [0.45, 0.35, 0.20];
    var caps = [];
    for (var k = 0; k < nCaps; k++) {
      var p = rng(), tipo = tipi[0];
      if (p < pesi[0]) tipo = tipi[0];
      else if (p < pesi[0] + pesi[1]) tipo = tipi[1];
      else tipo = tipi[2];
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

    /* Cornice dimensionata PRIMA del canvas: il canvas 320x480 deve stare
       nella colonna e nello schermo, altrimenti il CSS width:100% lo fa
       esplodere a tutta finestra. Stessa logica del fix di Sky Streak. */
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
    var rottiTotali = 0;
    var totali = 0, oroTot = 0;
    for (var r0 = 0; r0 < muro.length; r0++)
      for (var c0 = 0; c0 < muro[r0].length; c0++) {
        totali++;
        if (muro[r0][c0].vita === "oro") oroTot++;
      }

    var S = {
      tempo: 0,
      barraX: (BB_CONFIG.LARGHEZZA - BB_CONFIG.BARRA_W) / 2,
      barraW: BB_CONFIG.BARRA_W,
      barraLargaTimer: 0,
      slowTimer: 0,
      vite: BB_CONFIG.VITE_INIZIALI,
      pallinePerse: 0,
      lanciata: false,
      palla: { x: 0, y: 0, vx: 0, vy: 0 },
      rotte: 0,                      /* mattoni distrutti (contatore) */
      duriRotti: 0,                   /* mattoni 3-vita distrutti */
      powerupPresi: [],
      powerupNonUsati: 0,
      capsuleCadenti: [],
      causa: "",
      finita: false,
      occhi: { px: 0, py: 0 },        /* offset pupille */
      espressione: "neutra",          /* neutra | felice | preoccupata */
      blinkTimer: 2 + Math.random() * 3, blink: 0,
      dragAttivo: false
    };

    function _pallaPronta() {
      /* palla in attesa sopra la barra */
      S.palla.x = S.barraX + S.barraW / 2;
      S.palla.y = BB_CONFIG.TERRENO_BARRA_Y - BB_CONFIG.PALLOLA_R - 2;
      S.lanciata = false;
    }
    _pallaPronta();

    /* ---------------- input: UN SOLO GESTO (drag sotto la barra) ---------- */
    function _muoviBarra(x) {
      var half = S.barraW / 2;
      S.barraX = _clamp(x - half, BB_CONFIG.MARGINE,
                        BB_CONFIG.LARGHEZZA - BB_CONFIG.MARGINE - S.barraW);
      if (!S.lanciata) {
        S.palla.x = S.barraX + S.barraW / 2;
        S.palla.y = BB_CONFIG.TERRENO_BARRA_Y - BB_CONFIG.PALLOLA_R - 2;
      }
    }
    function _lanciapalla() {
      if (S.lanciata || S.finita) return;
      S.lanciata = true;
      /* angolo dipendente dalla posizione sulla barra: angolo ~30-60 gradi */
      var ang = (-Math.PI / 2) + (Math.random() * 0.4 - 0.2);
      var v = _velocitaPalla();
      S.palla.vx = Math.sin(ang) * v;
      S.palla.vy = Math.cos(ang) * v;   /* cos(pi/2-ish) < 0: verso l'alto */
      if (S.palla.vy > -v * 0.5) S.palla.vy = -v * 0.5;
    }
    canvas.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      if (window.H2_AUDIO) H2_AUDIO.avvia();
      S.dragAttivo = true;
      var rect = canvas.getBoundingClientRect();
      var scaleX = BB_CONFIG.LARGHEZZA / rect.width;
      _muoviBarra((e.clientX - rect.left) * scaleX);
      _lanciapalla();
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
      if (e.code === "Space") { _lanciapalla(); if (window.H2_AUDIO) H2_AUDIO.avvia(); }
    });

    function _velocitaPalla() {
      var frac = S.rotte / Math.max(1, totali - oroTot);
      var v = BB_CONFIG.VEL_PALLA_PX * (1 + BB_CONFIG.RAMP_VEL * frac * 10 * 0.1);
      v = Math.min(v, BB_CONFIG.VEL_MAX_PX);
      if (S.slowTimer > 0) v *= 0.75;
      return v;
    }

    /* -------------------------- fine run ---------------------------------- */

    function _chiudi(risolto) {
      if (S.finita) return;
      S.finita = true;
      var punti = Math.min(60, Math.round(S.rotte / Math.max(1, totali - oroTot) * 60)) +
                  (S.duriRotti >= _contoDuri() ? BB_CONFIG.Punti.struttura : 0) +
                  Math.min(25, S.powerupNonUsati * BB_CONFIG.Punti.powerup_non_usato) +
                  (risolto ? BB_CONFIG.Punti.muro_completato : 0);
      var dettaglio = risolto
        ? "muro completato in " + Math.round(S.tempo) + " s"
        : S.causa;
      if (risolto && window.H2_AUDIO) H2_AUDIO.traguardo();
      if (!risolto && window.H2_AUDIO) H2_AUDIO.morte();
      if (window.H2_AUDIO) setTimeout(H2_AUDIO.ferma, 2500);
      fine({
        risolto: risolto,
        punti: punti,
        dettaglio: dettaglio,
        extra: {
          mattoni_rotti: S.rotte,
          durata_s: Math.round(S.tempo),
          palline_perse: S.pallinePerse,
          vita_massima_mattone: _vitaMassima(),
          powerup_presi: S.powerupPresi.slice(),
          causa: risolto ? "" : S.causa
        }
      });
    }

    function _contoDuri() {
      /* totale mattoni 3-vita (per il bonus struttura) */
      var n = 0;
      for (var r = 0; r < muro.length; r++)
        for (var c = 0; c < muro[r].length; c++)
          if (muro[r][c].vita === 3) n++;
      return n;
    }
    function _vitaMassima() {
      /* la vita piu' alta tra i mattoni rotti (0 se nessuno) */
      var vm = 0;
      /* ricostruibile: memorizziamo l'ultimo colpito con la vita piu' alta */
      return S._vitaMaxRotta || 0;
    }

    /* --------------------------- aggiornamento ---------------------------- */

    function _update(dt) {
      if (S.finita) return;
      S.tempo += dt;

      /* timer power-up */
      if (S.barraLargaTimer > 0) {
        S.barraLargaTimer -= dt;
        if (S.barraLargaTimer <= 0) { S.barraW = BB_CONFIG.BARRA_W; }
      }
      if (S.slowTimer > 0) S.slowTimer -= dt;

      /* blink di Bruno */
      S.blinkTimer -= dt;
      if (S.blinkTimer <= 0) { S.blink = 0.15; S.blinkTimer = 2 + Math.random() * 3; }
      if (S.blink > 0) S.blink -= dt;

      /* capsule cadenti */
      for (var i = S.capsuleCadenti.length - 1; i >= 0; i--) {
        var cap = S.capsuleCadenti[i];
        cap.y += BB_CONFIG.VEL_CAPSULA * dt;
        /* presa dalla barra? */
        if (cap.y + BB_CONFIG.CAPSULA_H >= BB_CONFIG.TERRENO_BARRA_Y &&
            cap.y <= BB_CONFIG.TERRENO_BARRA_Y + BB_CONFIG.BARRA_H &&
            cap.x + BB_CONFIG.CAPSULA_W >= S.barraX &&
            cap.x <= S.barraX + S.barraW) {
          S.capsuleCadenti.splice(i, 1);
          S.powerupPresi.push(cap.tipo);
          /* effetto immediato o "in tasca" */
          if (cap.tipo === "LARGHEZZA") { S.barraW = BB_CONFIG.BARRA_W_LARGA; S.barraLargaTimer = BB_CONFIG.POWERUP_DURATA_LARGHEZZA; }
          else if (cap.tipo === "SLOW") { S.slowTimer = BB_CONFIG.POWERUP_DURATA_SLOW; }
          else if (cap.tipo === "VITE+1") { S.vite += 1; }
          if (window.H2_AUDIO) H2_AUDIO.monetina();
        }
        /* persa? */
        else if (cap.y > BB_CONFIG.ALTEZZA) {
          S.capsuleCadenti.splice(i, 1);
        }
      }

      /* palla */
      if (S.lanciata) {
        var v = _velocitaPalla();
        /* normalizza la velocita' corrente verso v */
        var sp = Math.sqrt(S.palla.vx * S.palla.vx + S.palla.vy * S.palla.vy) || 1;
        S.palla.vx = S.palla.vx / sp * v;
        S.palla.vy = S.palla.vy / sp * v;

        S.palla.x += S.palla.vx * dt;
        S.palla.y += S.palla.vy * dt;

        /* muri laterali */
        if (S.palla.x < BB_CONFIG.MARGINE + BB_CONFIG.PALLOLA_R) {
          S.palla.x = BB_CONFIG.MARGINE + BB_CONFIG.PALLOLA_R;
          S.palla.vx = Math.abs(S.palla.vx);
          if (window.H2_AUDIO) H2_AUDIO.atterraggio();
        }
        if (S.palla.x > BB_CONFIG.LARGHEZZA - BB_CONFIG.MARGINE - BB_CONFIG.PALLOLA_R) {
          S.palla.x = BB_CONFIG.LARGHEZZA - BB_CONFIG.MARGINE - BB_CONFIG.PALLOLA_R;
          S.palla.vx = -Math.abs(S.palla.vx);
          if (window.H2_AUDIO) H2_AUDIO.atterraggio();
        }
        if (S.palla.y < BB_CONFIG.MARGINE + BB_CONFIG.PALLOLA_R) {
          S.palla.y = BB_CONFIG.MARGINE + BB_CONFIG.PALLOLA_R;
          S.palla.vy = Math.abs(S.palla.vy);
          if (window.H2_AUDIO) H2_AUDIO.atterraggio();
        }

        /* barra */
        if (S.palla.vy > 0 &&
            S.palla.y + BB_CONFIG.PALLOLA_R >= BB_CONFIG.TERRENO_BARRA_Y &&
            S.palla.y <= BB_CONFIG.TERRENO_BARRA_Y + BB_CONFIG.BARRA_H &&
            S.palla.x >= S.barraX - BB_CONFIG.PALLOLA_R &&
            S.palla.x <= S.barraX + S.barraW + BB_CONFIG.PALLOLA_R) {
          S.palla.y = BB_CONFIG.TERRENO_BARRA_Y - BB_CONFIG.PALLOLA_R;
          /* rimbalzo con angolo dipendente dal punto colpito */
          var rel = (S.palla.x - (S.barraX + S.barraW / 2)) / (S.barraW / 2);
          rel = _clamp(rel, -1, 1);
          var angolo = rel * (Math.PI / 3);   /* max 60 gradi */
          var vv = _velocitaPalla();
          S.palla.vx = Math.sin(angolo) * vv;
          S.palla.vy = -Math.cos(angolo) * vv;
          if (window.H2_AUDIO) H2_AUDIO.salto();
        }

        /* pallina persa */
        if (S.palla.y > BB_CONFIG.ALTEZZA + 20) {
          S.pallinePerse++;
          S.vite--;
          if (S.vite <= 0) {
            S.causa = "pallina persa x3";
            _chiudi(false);
            return;
          }
          _pallaPronta();
        }

        /* mattoni: collisione a intervalli (per ogni cella attraversata) */
        _collideMattoni();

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

      /* espressione di Bruno */
      var dist = BB_CONFIG.TERRENO_BARRA_Y - S.palla.y;
      if (dist < 90 && S.palla.vy > 0) S.espressione = "preoccupata";
      else if (S.blink > 0) S.espressione = "neutra";
      else S.espressione = S.rotte > totali - oroTot - 10 && S.rotte > 0 ? "felice" : "neutra";

      /* occhi seguono la pallina */
      var dx = S.palla.x - (S.barraX + S.barraW / 2);
      var dy = S.palla.y - BB_CONFIG.TERRENO_BARRA_Y;
      var dlen = Math.sqrt(dx * dx + dy * dy) || 1;
      S.occhi.px = (dx / dlen) * 2.5;
      S.occhi.py = (dy / dlen) * 1.5;
    }

    function _collideMattoni() {
      var raggio = BB_CONFIG.PALLOLA_R;
      /* cella approssimativa della palla */
      var cx = S.palla.x, cy = S.palla.y;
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
          /* sovrapposizione */
          var nx = Math.max(bx, Math.min(cx, bx + BB_CONFIG.MATTONE_W));
          var ny = Math.max(by, Math.min(cy, by + BB_CONFIG.MATTONE_H));
          var ddx = cx - nx, ddy = cy - ny;
          if (ddx * ddx + ddy * ddy <= raggio * raggio) {
            /* da che lato rimbalzare */
            var overlapX = raggio - Math.abs(ddx);
            var overlapY = raggio - Math.abs(ddy);
            if (overlapX < overlapY) {
              S.palla.vx = (cx < nx ? -Math.abs(S.palla.vx) : Math.abs(S.palla.vx));
            } else {
              S.palla.vy = (cy < ny ? -Math.abs(S.palla.vy) : Math.abs(S.palla.vy));
            }
            /* colpo: decrementa la vita */
            if (m.vita !== "oro") {
              m.vita--;
              if (m.vita === 0) {
                S.rotte++;
                if (m.max === 3) { S.duriRotti++; S._vitaMaxRotta = Math.max(S._vitaMaxRotta || 0, 3); }
                else S._vitaMaxRotta = Math.max(S._vitaMaxRotta || 0, m.max);
                /* capsule: e' il momento giusto? */
                while (iCap < capsule.length && capsule[iCap].suRottura <= S.rotte) {
                  var capTipo = capsule[iCap].tipo;
                  S.capsuleCadenti.push({
                    x: bx, y: by,
                    tipo: capTipo,
                    usoImmediato: (capTipo === "LARGHEZZA" || capTipo === "SLOW" || capTipo === "VITE+1")
                  });
                  iCap++;
                }
                if (window.H2_AUDIO) H2_AUDIO.atterraggio();
              } else {
                S._vitaMaxRotta = Math.max(S._vitaMaxRotta || 0, m.vita + 1);
                if (window.H2_AUDIO) H2_AUDIO.atterraggio();
              }
            } else {
              /* oro: rimbalza, nessun danno, nessun punto */
              if (window.H2_AUDIO) H2_AUDIO.atterraggio();
            }
            return;   /* un solo mattone per frame */
          }
        }
      }
    }

    /* ----------------------------- disegno -------------------------------- */

    function _disegnaSfondo() {
      /* campo sobrio: blu notte con vignetta leggera */
      ctx.fillStyle = "#20242c";
      ctx.fillRect(0, 0, BB_CONFIG.LARGHEZZA, BB_CONFIG.ALTEZZA);
      /* corsie fantasma (linee discreta) */
      ctx.strokeStyle = "rgba(255,255,255,0.03)";
      ctx.lineWidth = 1;
      for (var x = BB_CONFIG.MARGINE; x < BB_CONFIG.LARGHEZZA; x += 30) {
        ctx.beginPath();
        ctx.moveTo(x, 0); ctx.lineTo(x, BB_CONFIG.ALTEZZA);
        ctx.stroke();
      }
      /* linea del fondo: zona "caduta" */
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
          /* crepe progressive per i 2/3-vita */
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
          /* riflesso lucido sui mattoni duri */
          if (m.vita === "oro" || m.vita === 3) {
            ctx.fillStyle = "rgba(255,255,255,0.10)";
            ctx.fillRect(bx, by, BB_CONFIG.MATTONE_W, 3);
          }
        }
      }
    }

    /* Bruno: la barra con la faccia */
    function _disegnaBruno() {
      var y = BB_CONFIG.TERRENO_BARRA_Y;
      var x = S.barraX, w = S.barraW, h = BB_CONFIG.BARRA_H;
      var corpo = "#8a94a2", scuro = "#6e7682";

      /* ombra */
      ctx.fillStyle = "rgba(0,0,0,0.25)";
      ctx.fillRect(x + 2, y + 3, w, h);

      /* corpo barra */
      ctx.fillStyle = corpo;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = scuro;
      ctx.fillRect(x, y + h - 3, w, 3);        /* base */

      /* occhi: seguono la pallina */
      var occhioDX = 11;
      var cxBarra = x + w / 2;
      [cxBarra - occhioDX, cxBarra + occhioDX].forEach(function (ox) {
        /* bianco */
        ctx.fillStyle = "#f0ede6";
        ctx.beginPath();
        ctx.ellipse(ox, y + 4, 4, 3.4, 0, 0, Math.PI * 2);
        ctx.fill();
        /* pupilla */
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

      /* bocca: espressione */
      ctx.strokeStyle = "#3a3a42"; ctx.lineWidth = 1.5;
      var bx0 = cxBarra, by0 = y + 8;
      if (S.espressione === "preoccupata") {
        ctx.beginPath();
        ctx.moveTo(bx0 - 5, by0 + 1); ctx.lineTo(bx0 + 5, by0 - 1);
        ctx.stroke();
      } else if (S.espressione === "felice") {
        ctx.beginPath();
        ctx.arc(bx0, by0 - 2, 5, 0.15, Math.PI - 0.15);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(bx0 - 4, by0); ctx.lineTo(bx0 + 4, by0);
        ctx.stroke();
      }
    }

    function _disegnaPalla() {
      var r = BB_CONFIG.PALLOLA_R;
      ctx.fillStyle = "rgba(0,0,0,0.25)";
      ctx.beginPath(); ctx.arc(S.palla.x + 2, S.palla.y + 3, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#e8e4d8";
      ctx.beginPath(); ctx.arc(S.palla.x, S.palla.y, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.5)";
      ctx.beginPath(); ctx.arc(S.palla.x - 2, S.palla.y - 2, r * 0.35, 0, Math.PI * 2); ctx.fill();

      if (!S.lanciata) {
        /* suggerimento: tocca per lanciare */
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
                   : "#b99043";
        ctx.fillStyle = colore;
        ctx.fillRect(cap.x, cap.y, BB_CONFIG.CAPSULA_W, BB_CONFIG.CAPSULA_H);
        ctx.fillStyle = "rgba(255,255,255,0.35)";
        ctx.fillRect(cap.x, cap.y, BB_CONFIG.CAPSULA_W, 2);
        /* lettera */
        ctx.fillStyle = "#fff";
        ctx.font = "bold 9px 'Segoe UI', sans-serif";
        ctx.fillText(cap.tipo === "LARGHEZZA" ? "L" : cap.tipo === "SLOW" ? "S" : "V",
                     cap.x + BB_CONFIG.CAPSULA_W / 2 - 3, cap.y + BB_CONFIG.CAPSULA_H - 2);
      }
    }

    function _disegnaHUD() {
      ctx.fillStyle = "rgba(240,237,230,0.75)";
      ctx.font = "bold 12px 'Segoe UI', sans-serif";
      /* vite come palline */
      var vx = BB_CONFIG.LARGHEZZA - BB_CONFIG.MARGINE - 8;
      for (var i = 0; i < S.vite; i++) {
        ctx.fillStyle = "#e8e4d8";
        ctx.beginPath(); ctx.arc(vx - i * 14, 16, 4, 0, Math.PI * 2); ctx.fill();
      }
      /* mattoni rotti / totali */
      ctx.fillStyle = "rgba(240,237,230,0.75)";
      ctx.fillText(S.rotte + "/" + (totali - oroTot) + " mattoni", 10, 20);
      /* tempo */
      var t = Math.max(0, BB_CONFIG.TETTO_TEMPO_S - S.tempo);
      ctx.fillText(Math.ceil(t) + " s", BB_CONFIG.LARGHEZZA / 2 - 12, 20);
      if (window.H2_AUDIO) {
        ctx.fillStyle = "rgba(240,237,230,0.4)";
        ctx.font = "10px 'Segoe UI', sans-serif";
        ctx.fillText(window.H2_AUDIO.eMuto() ? "[H] audio OFF" : "[H] audio ON", 10, BB_CONFIG.ALTEZZA - 10);
      }
      /* power-up attivi */
      var py = 36;
      if (S.barraLargaTimer > 0) {
        ctx.fillStyle = "rgba(90,107,138,0.9)";
        ctx.fillText("LARGHEZZA " + Math.ceil(S.barraLargaTimer) + "s", 10, py); py += 13;
      }
      if (S.slowTimer > 0) {
        ctx.fillStyle = "rgba(74,93,58,0.9)";
        ctx.fillText("SLOW " + Math.ceil(S.slowTimer) + "s", 10, py); py += 13;
      }
    }

    function _disegnaOverlay(risolto) {
      ctx.fillStyle = "rgba(18,18,24,0.72)";
      ctx.fillRect(0, 0, BB_CONFIG.LARGHEZZA, BB_CONFIG.ALTEZZA);
      ctx.textAlign = "center";
      ctx.fillStyle = "#f0ede6";
      ctx.font = "bold 20px 'Segoe UI', sans-serif";
      var titolo = risolto ? "MURO COMPLETATO!" :
        (S.causa === "tempo scaduto" ? "TEMPO SCADUTO" : "PALLINE ESAURITE");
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

      _disegnaSfondo();
      _disegnaMuro();
      _disegnaCapsule();
      _disegnaBruno();
      _disegnaPalla();
      _disegnaHUD();
      if (S.finita) _disegnaOverlay(S.rotte >= totali - oroTot);

      if (!S.finita) _rafId = requestAnimationFrame(_frame);
    }

    _rafId = requestAnimationFrame(_frame);
  }

  window.BB_CONFIG = BB_CONFIG;
  window.avviaBrickBreaker = _avvia;

})();
