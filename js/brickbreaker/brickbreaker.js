"use strict";
/* ============================================================================
   CallYourShot — js/brickbreaker/brickbreaker.js
   M3.1 rev.D.2: HUD unico (CYS_HUD) + effetti (anelli, schegge, squash, slow-mo)
                 + pacchetto grafico CYS_FX (colori, riflessi, luci, wow)
   ----------------------------------------------------------------------------
   NOVITA' rev.D.2 (FIX PALLINA CHE ZIGZAGA / "BALL STUCK"):
   - _collideMattoni: dopo l'inversione di vx/vy la pallina viene ANCHE
     spostata fuori dal mattone (uscita posizionale). Prima la posizione non
     veniva corretta: restando sovrapposta al bordo, la collisione si ripeteva
     a ogni frame e la direzione si ri-invertiva a raffica (zig-zag infinito).
   - _update: rete anti-blocco. Se una pallina non cambia quota di 28 px per
     oltre 1,2 s, la direzione viene inclinata di ±0,4 rad (incluso il caso
     della pallina intrappolata fra due mattoni uno sopra l'altro).
   NESSUNA modifica a _generaMuro, _pianificaCapsule, BB_infoMuro: i numeri
   del muro del giorno restano identici.
   ----------------------------------------------------------------------------
   NOVITA' rev.D.1 (solo grafica, nessuna regola toccata):
   - FONDALE pre-renderizzato in cache: gradiente viola notte, vignetta calda,
     griglia della lastra, cornice, linea di fuoco sfumata.
   - MATTONI: ombra di contatto, gradiente verticale luce -> base -> ombra,
     bisello alto/sinistra chiaro e basso/destra scuro, bordo, crepe a 3 stadi,
     sheen diagonale che scorre sull'oro + puntino speculare.
   - PALLINE: alone additivo a due gradienti (niente shadowBlur), nucleo piu'
     chiaro, scia invariata.
   - CAPSULE: corpo in vetro (gradiente + bordo chiaro + riflesso curvo).
   - EVENTI via CYS_FX (se js/effetti.js e' caricato; altrimenti il gioco gira
     identico a prima grazie al ponte _fx):
       mattone rotto -> pop + ripple (in piu' rispetto a scintille/schegge)
       combo x3/x5/x8 -> pulse
       oro colpito -> ripple
       capsula presa -> ripple + pulse
       palla persa -> flash 0.10
       combo heat -> CYS_FX.calore (la vignetta la disegna CYS_FX; il vecchio
       _disegnaComboGlow resta come fallback se CYS_FX manca)
   - Il colore di fondo del canvas passa a #141127 (coerente col fondale).
   ----------------------------------------------------------------------------
   NOVITA' rev.D (M5.4):
   - HUD disegnata col modulo unico CYS_HUD (fascia 22 px: mattoni | tempo | vite)
     e etichette in basso per palline, LARGHEZZA, SLOW, audio.
   - EFFETTI: anello d'impatto e schegge quando un mattone si rompe; squash
     della barra al rimbalzo; flash bianco alle combo x3/x5/x8; slow-mo breve
     quando resta l'ultimo mattone; etichetta combo come pillola CYS_HUD.
   - SUONI (js/audio.js): colpo (rimbalzo barra), rimbalzo (pareti/mattoni
     danneggiati), scoppio (mattone rotto, altezza col combo), catena, ping
     (oro), capsula.
   - Esporta window.BB_infoMuro(seed) -> { rompibili, duriOro }: serve a
     giochi.js per la simulazione amici sui dati veri del muro del giorno.
   Contratto (INVARIATO nella firma):
     window.avviaBrickBreaker(seed, fine [, contenitore])
       fine -> { risolto, punti 0-100, dettaglio,
                 extra: { mattoni_rotti, durata_s, palline_perse,
                          vita_massima_mattone, powerup_presi, causa } }
   Config: tetto 5 minuti, 2 vite, muro 10x10 a forma variabile, capsule 6-9.
   ============================================================================ */
(function () {

  var BB_CONFIG = {
    LARGHEZZA: 320, ALTEZZA: 480,
    MARGINE: 8,
    TERRENO_BARRA_Y: 420,
    BARRA_W: 64, BARRA_H: 12,
    BARRA_W_LARGA: 90,
    PALLOLA_R: 6,
    VEL_PALLA_PX: 265,             /* px/s iniziale */
    VEL_MAX_PX: 420,               /* tetto */
    RAMP_VEL: 0.05,
    VITE_INIZIALI: 1,              /* 2 VITE */
    TETTO_TEMPO_S: 300,            /* 5 minuti */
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
    DOPPIO_TAP_MS: 400,            /* finestra del doppio tap/click */
    Punti: {
      mattoni: 60, struttura: 10,
      capsula: 3, capsula_max: 15,
      completato: 10, tempo: 5
    }
  };

  /* Palette mattoni: 1 vita = rosso vivo, 2 = ambra, 3 = magenta, oro = oro. */
  var BB_COLORI = {
    "1":   { base: "#ff3b30", luce: "#ff8a80", ombra: "#a81910", bordo: "#ff6a5f" },
    "2":   { base: "#ff9f1c", luce: "#ffc46b", ombra: "#a86200", bordo: "#ffbb55" },
    "3":   { base: "#c026d3", luce: "#f06bff", ombra: "#7a1088", bordo: "#e35cf5" },
    "oro": { base: "#ffcc33", luce: "#fff0a8", ombra: "#a67c00", bordo: "#ffe680" }
  };

  /* Colori capsule (vivi, così si staccano dal muro rosso/ambra/magenta) */
  var CAP_COLORI = {
    "LARGHEZZA": "#2f9bff",
    "SLOW": "#34d399",
    "MULTI": "#c026d3",
    "VITE+1": "#ffcc33"
  };
  var CAP_LETTERE = { "LARGHEZZA": "L", "SLOW": "S", "MULTI": "M", "VITE+1": "V" };

  function _stileMattone(m) {
    var k = (m && m.vita === "oro") ? "oro" : String((m && m.vita) || 1);
    return BB_COLORI[k] || BB_COLORI["1"];
  }

  function _coloreMat(v) {
    if (v === 3) return BB_COLORI["3"].base;
    if (v === 2) return BB_COLORI["2"].base;
    return BB_COLORI["1"].base;
  }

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

  /* ponte verso js/effetti.js: se manca, il gioco funziona come prima */
  function _fx(nome, a, b, c, d) {
    if (!window.CYS_FX) return;
    var f = window.CYS_FX[nome];
    if (typeof f !== "function") return;
    try { f(a, b, c, d); } catch (e) { /* effetti non critici */ }
  }

  /* ------------------------ forme del muro ------------------------ */
  /* Ogni forma è un disegno 10x10: '#' = mattone, '.' = vuoto.
     Il seed sceglie la forma, l'eventuale specchiatura, la durezza dei
     mattoni e dove stanno gli "oro". Stesso giorno = stesso muro per tutti.
     Le celle vuote sono {vita:0} (mattone spento), MAI null. */

  var BB_FORME = [
    { nome: "colonne", g: [
      "#.#.#.#.#.",
      "#.#.#.#.#.",
      "#.#.#.#.#.",
      "#.#.#.#.#.",
      "#.#.#.#.#.",
      "#.#.#.#.#.",
      "#.#.#.#.#.",
      "#.#.#.#.#.",
      "##########",
      ".........."
    ]},
    { nome: "torri", g: [
      "###.##.###",
      "###.##.###",
      "###.##.###",
      "###.##.###",
      "###.##.###",
      "###.##.###",
      "###.##.###",
      "###.##.###",
      "..........",
      ".........."
    ]},
    { nome: "cuore", g: [
      ".##....##.",
      "##########",
      "##########",
      "##########",
      ".########.",
      "..######..",
      "...####...",
      "....##....",
      "..........",
      ".........."
    ]},
    { nome: "diamante", g: [
      "....##....",
      "...####...",
      "..######..",
      ".########.",
      "##########",
      "##########",
      ".########.",
      "..######..",
      "...####...",
      "....##...."
    ]},
    { nome: "fortezza", g: [
      "##########",
      "#........#",
      "#.######.#",
      "#.######.#",
      "#.######.#",
      "#.######.#",
      "#.######.#",
      "#........#",
      "##########",
      ".........."
    ]},
    { nome: "piramide", g: [
      "....##....",
      "...####...",
      "..######..",
      ".########.",
      "##########",
      "##########",
      "##########",
      "##########",
      "##########",
      "##########"
    ]},
    { nome: "muro", g: [
      "##########",
      "##########",
      "##########",
      "##########",
      "##########",
      "##########",
      "##########",
      "##########",
      "##########",
      ".........."
    ]}
  ];

  function _generaMuro(seed) {
    var rng = _mulberry32(((seed >>> 0) ^ 0x5EED1234) >>> 0);
    var nRighe = BB_CONFIG.RIGHE_MURO, nCol = BB_CONFIG.COLONNE;

    var forma = BB_FORME[Math.floor(rng() * BB_FORME.length)];
    var specchia = rng() < 0.5;                 /* metà dei giorni: forma a specchio */

    var muro = [];
    for (var r = 0; r < nRighe; r++) {
      var fila = [];
      for (var c = 0; c < nCol; c++) {
        var cc = specchia ? (nCol - 1 - c) : c;
        var car = (forma.g[r] || "").charAt(cc);
        if (car !== "#") { fila.push({ vita: 0, max: 0 }); continue; }   /* vuoto: mattone spento */
        var p = rng(), vita;
        if (p < 0.55) vita = 1;
        else if (p < 0.85) vita = 2;
        else vita = 3;
        fila.push({ vita: vita, max: vita });
      }
      muro.push(fila);
    }

    /* oro: fino a 2, sulle estremità della riga più alta della forma */
    var rigaAlta = -1, sinistra = -1, destra = -1;
    for (var rr = 0; rr < nRighe && rigaAlta < 0; rr++) {
      for (var c2 = 0; c2 < nCol; c2++) {
        if (muro[rr][c2].vita !== 0) { rigaAlta = rr; break; }
      }
    }
    if (rigaAlta >= 0) {
      for (var c3 = 0; c3 < nCol; c3++) {
        if (muro[rigaAlta][c3].vita !== 0) {
          if (sinistra < 0) sinistra = c3;
          destra = c3;
        }
      }
      if (rng() < 0.5) muro[rigaAlta][sinistra] = { vita: "oro", max: Infinity };
      if (destra !== sinistra && rng() < 0.5) muro[rigaAlta][destra] = { vita: "oro", max: Infinity };
    }

    return muro;
  }

  function _pianificaCapsule(seed) {
    var rng = _mulberry32(((seed >>> 0) ^ 0xC0FFEE) >>> 0);
    /* conto i mattoni rompibili veri di oggi (la forma varia il totale) */
    var m = _generaMuro(seed), totale = 0;
    for (var r = 0; r < m.length; r++)
      for (var c = 0; c < m[r].length; c++)
        if (m[r][c].vita !== 0 && m[r][c].vita !== "oro") totale++;
    if (totale < 1) totale = 1;

    var nCaps = BB_CONFIG.N_CAPSULE_MIN +
                Math.floor(rng() * (BB_CONFIG.N_CAPSULE_MAX - BB_CONFIG.N_CAPSULE_MIN + 1));
    var ordine = [];
    for (var i = 0; i < nCaps; i++) {
      ordine.push(Math.floor(rng() * totale * 0.9) + 1);
    }
    ordine.sort(function (a, b) { return a - b; });
    var tipi = ["MULTI", "LARGHEZZA", "SLOW", "VITE+1"];
    var pesi = [0.42, 0.28, 0.20, 0.10];
    var caps = [];
    for (var k = 0; k < nCaps; k++) {
      var p = rng(), tipo = tipi[0], acc = 0;
      for (var t = 0; t < tipi.length; t++) {
        acc += pesi[t];
        if (p < acc) { tipo = tipi[t]; break; }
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
    canvas.style.background = "#141127";
    canvas.style.borderRadius = "12px";
    contenitore.innerHTML = "";
    contenitore.appendChild(canvas);

    var ctx = canvas.getContext("2d");

    var muro = _generaMuro(typeof seed === "number" ? seed : 42);
    var capsule = _pianificaCapsule(typeof seed === "number" ? seed : 42);
    var iCap = 0;

    /* conteggi: rompibili = mattoni con vita 1/2/3, oroTot = gli indistruttibili */
    var rompibili = 0, oroTot = 0, duriOro = 0;
    for (var r0 = 0; r0 < muro.length; r0++)
      for (var c0 = 0; c0 < muro[r0].length; c0++) {
        var mv = muro[r0][c0].vita;
        if (mv === 0) continue;
        if (mv === "oro") oroTot++;
        else { rompibili++; if (mv === 3) duriOro++; }
      }
    if (rompibili < 1) rompibili = 1;

    var S = {
      tempo: 0,
      barraX: (BB_CONFIG.LARGHEZZA - BB_CONFIG.BARRA_W) / 2,
      barraW: BB_CONFIG.BARRA_W,
      barraLargaTimer: 0,
      slowTimer: 0,
      vite: BB_CONFIG.VITE_INIZIALI,
      pallinePerse: 0,
      lanciata: false,
      ultimoTocco: 0,                /* ms dell'ultimo tocco: per il doppio tap */
      palle: [],                     /* {x,y,vx,vy} — 1 o piu' (MULTI) */
      rotte: 0,
      duriRotti: 0,
      vitaMaxRotta: 0,
      combo: 0,
      powerupPresi: [],
      capsuleCadenti: [],
      particelle: [],
      etichette: [],                 /* testi fluttuanti (combo) */
      anelli: [],                    /* anelli d'impatto (rev.D) */
      schegge: [],                   /* schegge dei mattoni (rev.D) */
      squash: 1,                     /* squash della barra al rimbalzo */
      flashCombo: 0,                 /* flash bianco alle soglie combo */
      slowmo: 0, slowmoFatto: false, /* slow-mo sull'ultimo mattone */
      causa: "",
      finita: false,
      occhi: { px: 0, py: 0 },
      espressione: "neutra",
      blinkTimer: 2 + Math.random() * 3, blink: 0,
      dragAttivo: false,
      shake: 0,
      scia: []                       /* scia delle palline */
    };

    /* suono con guardia + argomento opzionale */
    function _sfx(nome, arg) {
      if (!window.H2_AUDIO) return;
      var f = window.H2_AUDIO[nome];
      if (typeof f !== "function") return;
      try { f(arg); } catch (e) { /* audio non critico */ }
    }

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
      S.ultimoTocco = 0;             /* il doppio tap riparte da zero */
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
      if (S.lanciata || S.finita || S.palle.length === 0) return;
      S.lanciata = true;
      S.ultimoTocco = 0;
      var ang = (-Math.PI / 2) + (Math.random() * 0.4 - 0.2);
      var v = _velocitaPalla();
      S.palle[0].vx = Math.sin(ang) * v;
      S.palle[0].vy = Math.cos(ang) * v;
      if (S.palle[0].vy > -v * 0.5) S.palle[0].vy = -v * 0.5;
      _sfx("salto");
    }
    canvas.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      if (window.H2_AUDIO && window.H2_AUDIO.avvia) { try { window.H2_AUDIO.avvia(); } catch (err) {} }
      S.dragAttivo = true;
      var rect = canvas.getBoundingClientRect();
      var scaleX = BB_CONFIG.LARGHEZZA / rect.width;
      _muoviBarra((e.clientX - rect.left) * scaleX);

      /* LANCIO: solo doppio tap entro 400 ms. Il primo tocco registra
         l'istante e muove la barra; il secondo (ravvicinato) fa partire. */
      if (!S.lanciata && !S.finita) {
        var ora = _ora();
        if (S.ultimoTocco && (ora - S.ultimoTocco) <= BB_CONFIG.DOPPIO_TAP_MS) {
          _lanciaPalla();
        } else {
          S.ultimoTocco = ora;
        }
      }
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
      if (e.code === "Space") { _lanciaPalla(); if (window.H2_AUDIO && window.H2_AUDIO.avvia) { try { window.H2_AUDIO.avvia(); } catch (err) {} } }
      if (e.code === "KeyH" && window.H2_AUDIO && window.H2_AUDIO.toggleMute) window.H2_AUDIO.toggleMute();
    });

    function _velocitaPalla() {
      var frac = S.rotte / Math.max(1, rompibili);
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
    function _anello(x, y, colore) {
      S.anelli.push({ x: x, y: y, r: 5, vita: 0.2, colore: colore || "#ffcc33" });
    }
    function _schegge(x, y, colore, n) {
      n = n || 5;
      for (var i = 0; i < n; i++) {
        var a = Math.random() * Math.PI * 2;
        var sp = 60 + Math.random() * 110;
        S.schegge.push({
          x: x + (Math.random() - 0.5) * 20, y: y + (Math.random() - 0.5) * 8,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60,
          rot: Math.random() * 6, rotv: (Math.random() - 0.5) * 12,
          w: 3 + Math.random() * 3, h: 2 + Math.random() * 2,
          vita: 0.35 + Math.random() * 0.3,
          colore: colore || "#ff5a4a"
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
      var punti = Math.min(BB_CONFIG.Punti.mattoni,
                           Math.round(S.rotte / Math.max(1, rompibili) * BB_CONFIG.Punti.mattoni)) +
                  (S.duriRotti >= duriOro ? BB_CONFIG.Punti.struttura : 0) +
                  Math.min(BB_CONFIG.Punti.capsula_max, S.powerupPresi.length * BB_CONFIG.Punti.capsula) +
                  (risolto ? BB_CONFIG.Punti.completato : 0) +
                  (risolto && S.tempo <= BB_CONFIG.TETTO_TEMPO_S / 2 ? BB_CONFIG.Punti.tempo : 0);

      var dettaglio = risolto
        ? "muro completato in " + Math.round(S.tempo) + " s (" + S.powerupPresi.length + " capsule)"
        : S.causa;

      if (risolto) {
        _sparks(BB_CONFIG.LARGHEZZA / 2, 200, 80, "#ffcc33");
        _sfx("traguardo");
      } else {
        _sfx("morte");
      }
      if (window.H2_AUDIO && window.H2_AUDIO.ferma) {
        setTimeout(function () { try { window.H2_AUDIO.ferma(); } catch (e) {} }, 2500);
      }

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

      /* shake, squash, flash combo */
      if (S.shake > 0) S.shake -= dt;
      if (S.flashCombo > 0) S.flashCombo -= dt;
      S.squash += (1 - S.squash) * Math.min(1, dt * 12);

      /* particelle */
      for (var pi = S.particelle.length - 1; pi >= 0; pi--) {
        var pt = S.particelle[pi];
        pt.vita -= dt;
        pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 220 * dt;
        if (pt.vita <= 0) S.particelle.splice(pi, 1);
      }
      /* anelli */
      for (var ri = S.anelli.length - 1; ri >= 0; ri--) {
        var an = S.anelli[ri];
        an.vita -= dt; an.r += 120 * dt;
        if (an.vita <= 0) S.anelli.splice(ri, 1);
      }
      /* schegge */
      for (var gi = S.schegge.length - 1; gi >= 0; gi--) {
        var sg = S.schegge[gi];
        sg.vita -= dt;
        sg.x += sg.vx * dt; sg.y += sg.vy * dt; sg.vy += 320 * dt;
        sg.rot += sg.rotv * dt;
        if (sg.vita <= 0) S.schegge.splice(gi, 1);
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
            _sfx("rimbalzo");
          }
          if (b.x > BB_CONFIG.LARGHEZZA - BB_CONFIG.MARGINE - BB_CONFIG.PALLOLA_R) {
            b.x = BB_CONFIG.LARGHEZZA - BB_CONFIG.MARGINE - BB_CONFIG.PALLOLA_R;
            b.vx = -Math.abs(b.vx);
            _sfx("rimbalzo");
          }
          if (b.y < BB_CONFIG.MARGINE + BB_CONFIG.PALLOLA_R) {
            b.y = BB_CONFIG.MARGINE + BB_CONFIG.PALLOLA_R;
            b.vy = Math.abs(b.vy);
            _sfx("rimbalzo");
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
            S.squash = 1.12;                   /* squash della barra (rev.D) */
            _sfx("colpo");
          }

          /* sotto il fondo: questa pallina e' persa */
          if (b.y > BB_CONFIG.ALTEZZA + 20) {
            S.palle.splice(bi, 1);
            continue;
          }

          /* mattoni */
          _collideMattoni(b);
        }

        /* rete anti-blocco (rev.D.2): se una pallina non cambia quota di 28 px
           per oltre 1,2 s, la direzione viene inclinata di ±0,4 rad. Copre sia
           la vibrazione dentro un mattone sia l'incastro fra due mattoni. */
        for (var bl = 0; bl < S.palle.length; bl++) {
          var bb = S.palle[bl];
          if (bb._y0 == null || Math.abs(bb.y - bb._y0) > 28) {
            bb._y0 = bb.y; bb._t0 = S.tempo;
          } else if (S.tempo - bb._t0 > 1.2) {
            var spp = Math.sqrt(bb.vx * bb.vx + bb.vy * bb.vy) || 1;
            var ang2 = Math.atan2(bb.vy, bb.vx) + (Math.random() < 0.5 ? -0.4 : 0.4);
            bb.vx = Math.cos(ang2) * spp;
            bb.vy = Math.sin(ang2) * spp;
            bb._y0 = bb.y; bb._t0 = S.tempo;
          }
        }

        /* nessuna pallina in campo -> si perde una vita */
        if (S.palle.length === 0) {
          S.pallinePerse++;
          S.vite--;
          S.combo = 0;
          _fx("flash", 0.10, 160);
          if (S.vite <= 0) {
            S.causa = "palline esaurite";
            _chiudi(false);
            return;
          }
          _pallaPronta();
        }

        /* muro completato? */
        if (S.rotte >= rompibili) {
          S.causa = "muro completato!";
          _chiudi(true);
          return;
        }
      }

      /* tempo scaduto (vale anche se la pallina e' ferma sulla barra) */
      if (S.tempo >= BB_CONFIG.TETTO_TEMPO_S) {
        S.causa = "tempo scaduto";
        _chiudi(false);
        return;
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
      else S.espressione = (S.rotte > 0 && S.rotte >= rompibili - 8) ? "felice" : "neutra";

      var dx = mira.x - (S.barraX + S.barraW / 2);
      var dy = mira.y - BB_CONFIG.TERRENO_BARRA_Y;
      var dlen = Math.sqrt(dx * dx + dy * dy) || 1;
      S.occhi.px = (dx / dlen) * 2.5;
      S.occhi.py = (dy / dlen) * 1.5;

      /* combo heat: la vignetta calda cresce con la combo */
      _fx("calore", S.combo >= 3 ? Math.min(1, (S.combo - 2) / 6) : 0);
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
      _sfx("capsula");
      _fx("ripple", S.barraX + S.barraW / 2, BB_CONFIG.TERRENO_BARRA_Y - 6,
          CAP_COLORI[tipo] || "#ffffff");
      _fx("pulse", 1.03, 180);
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
            /* inversione + USCITA POSIZIONALE dal mattone (rev.D.2):
               senza correzione la pallina resta sovrapposta al bordo, la
               collisione si ripete a ogni frame e la direzione si ri-inverte
               a raffica (zig-zag infinito). */
            if (overlapX < overlapY) {
              var vaSX = (cx < bx + BB_CONFIG.MATTONE_W / 2);
              b.vx = (vaSX ? -1 : 1) * Math.abs(b.vx);
              b.x = vaSX ? bx - raggio - 0.01 : bx + BB_CONFIG.MATTONE_W + raggio + 0.01;
            } else {
              var vaSU = (cy < by + BB_CONFIG.MATTONE_H / 2);
              b.vy = (vaSU ? -1 : 1) * Math.abs(b.vy);
              b.y = vaSU ? by - raggio - 0.01 : by + BB_CONFIG.MATTONE_H + raggio + 0.01;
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
                _anello(cxBottone, cyBottone, _coloreMat(m.max));                 /* rev.D */
                _schegge(cxBottone, cyBottone, _coloreMat(m.max), 5);             /* rev.D */
                _fx("pop", cxBottone, cyBottone, 7 + (m.max === 3 ? 5 : 0), _coloreMat(m.max));
                _fx("ripple", cxBottone, cyBottone, _coloreMat(m.max));
                _sfx("scoppio", S.combo);
                if (S.combo >= 3) _sfx("catena");
                if (S.combo === 3 || S.combo === 5 || S.combo === 8) S.flashCombo = 0.12;
                if (S.combo === 3 || S.combo === 5 || S.combo === 8) _fx("pulse", 1.03, 180);
                if (rompibili - S.rotte === 1 && !S.slowmoFatto) {                /* ultimo mattone */
                  S.slowmoFatto = true; S.slowmo = 0.15;
                }

                /* capsule: e' il momento giusto? */
                while (iCap < capsule.length && capsule[iCap].suRottura <= S.rotte) {
                  S.capsuleCadenti.push({
                    x: bx, y: by, tipo: capsule[iCap].tipo
                  });
                  iCap++;
                }

                if (S.combo >= 2) _etichetta(cxBottone, cyBottone, "x" + S.combo);
              } else {
                S.vitaMaxRotta = Math.max(S.vitaMaxRotta, m.vita + 1);
                _sparks(cxBottone, cyBottone, 3, "#f0ede6");
                _sfx("rimbalzo");
              }
            } else {
              _sparks(cxBottone, cyBottone, 4, BB_COLORI["oro"].base);
              _anello(cxBottone, cyBottone, BB_COLORI["oro"].base);
              _sfx("ping");
              _fx("ripple", cxBottone, cyBottone, BB_COLORI["oro"].base);
            }
            return;
          }
        }
      }
    }

    /* ----------------------------- disegno -------------------------------- */

    /* fondale pre-renderizzato una volta sola: gradiente + vignetta */
    var _fondBB = null;
    function _disegnaSfondo() {
      var L = BB_CONFIG.LARGHEZZA, A = BB_CONFIG.ALTEZZA;
      if (!_fondBB) {
        _fondBB = document.createElement("canvas");
        _fondBB.width = L; _fondBB.height = A;
        var fg = _fondBB.getContext("2d");
        var gg = fg.createLinearGradient(0, 0, 0, A);
        gg.addColorStop(0, "#141127");
        gg.addColorStop(0.55, "#1c1733");
        gg.addColorStop(1, "#241a45");
        fg.fillStyle = gg; fg.fillRect(0, 0, L, A);
        var vg = fg.createRadialGradient(L / 2, A * 0.42, 90, L / 2, A * 0.42, 340);
        vg.addColorStop(0, "rgba(0,0,0,0)");
        vg.addColorStop(1, "rgba(0,0,0,0.38)");
        fg.fillStyle = vg; fg.fillRect(0, 0, L, A);
      }
      ctx.drawImage(_fondBB, 0, 0);

      /* griglia della lastra */
      ctx.strokeStyle = "rgba(255,255,255,0.035)";
      ctx.lineWidth = 1;
      for (var x = BB_CONFIG.MARGINE; x < L; x += 30) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, A); ctx.stroke();
      }
      /* cornice di gioco */
      ctx.strokeStyle = "rgba(196,181,255,0.14)";
      ctx.lineWidth = 1;
      ctx.strokeRect(BB_CONFIG.MARGINE + 0.5, BB_CONFIG.MARGINE + 0.5,
                     L - 2 * BB_CONFIG.MARGINE - 1, A - 2 * BB_CONFIG.MARGINE - 1);

      /* linea di fuoco sotto la barra, sfumata */
      var ly = BB_CONFIG.TERRENO_BARRA_Y + BB_CONFIG.BARRA_H + 2;
      var lg = ctx.createLinearGradient(0, ly, 0, ly + 6);
      lg.addColorStop(0, "rgba(255,90,70,0.32)");
      lg.addColorStop(1, "rgba(255,90,70,0)");
      ctx.fillStyle = lg;
      ctx.fillRect(BB_CONFIG.MARGINE, ly, L - 2 * BB_CONFIG.MARGINE, 6);
    }

    function _disegnaMuro() {
      var t = _ora() / 1000;
      var W = BB_CONFIG.MATTONE_W, H = BB_CONFIG.MATTONE_H;
      for (var r = 0; r < muro.length; r++) {
        for (var c = 0; c < muro[r].length; c++) {
          var m = muro[r][c];
          if (m.vita === 0) continue;
          var bx = BB_CONFIG.MURO_X0 + c * (W + 1);
          var by = BB_CONFIG.MURO_Y0 + r * (H + 2);
          var col = _stileMattone(m);

          /* ombra di contatto: il muro si stacca dallo sfondo */
          ctx.fillStyle = "rgba(0,0,0,0.30)";
          ctx.fillRect(bx + 1, by + 2, W, H);

          /* corpo con gradiente verticale (luce -> base -> ombra) */
          var cg = ctx.createLinearGradient(0, by, 0, by + H);
          cg.addColorStop(0, col.luce);
          cg.addColorStop(0.38, col.base);
          cg.addColorStop(1, col.ombra);
          ctx.fillStyle = cg;
          ctx.fillRect(bx, by, W, H);

          /* bisello: luce in alto/sinistra, ombra in basso/destra */
          ctx.fillStyle = "rgba(255,255,255,0.30)";
          ctx.fillRect(bx, by, W, 1.5);
          ctx.fillRect(bx, by, 1.5, H);
          ctx.fillStyle = "rgba(0,0,0,0.28)";
          ctx.fillRect(bx, by + H - 1.5, W, 1.5);
          ctx.fillRect(bx + W - 1.5, by, 1.5, H);

          /* bordo */
          ctx.strokeStyle = col.bordo;
          ctx.lineWidth = 1;
          ctx.strokeRect(bx + 0.5, by + 0.5, W - 1, H - 1);

          /* crepe a tre stadi */
          if (m.vita !== "oro" && m.vita < m.max) {
            ctx.strokeStyle = "rgba(20,10,10,0.55)";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(bx + 4, by + 2); ctx.lineTo(bx + 10, by + 8);
            ctx.moveTo(bx + 20, by + 3); ctx.lineTo(bx + 14, by + 11);
            if (m.vita === 1 && m.max === 3) {
              ctx.moveTo(bx + 18, by + 1); ctx.lineTo(bx + 24, by + 6);
              ctx.moveTo(bx + 6, by + 10); ctx.lineTo(bx + 13, by + 13);
            }
            ctx.stroke();
          }

          /* oro: sheen diagonale che scorre + puntino speculare */
          if (m.vita === "oro") {
            var sx = ((t * 0.55 + c * 0.13 + r * 0.07) % 1) * (W + 26) - 13;
            ctx.save();
            ctx.beginPath(); ctx.rect(bx, by, W, H); ctx.clip();
            var sg = ctx.createLinearGradient(bx + sx, by, bx + sx + 14, by + H);
            sg.addColorStop(0, "rgba(255,255,255,0)");
            sg.addColorStop(0.5, "rgba(255,255,255,0.55)");
            sg.addColorStop(1, "rgba(255,255,255,0)");
            ctx.fillStyle = sg;
            ctx.fillRect(bx + sx - 4, by, 22, H);
            ctx.restore();
            ctx.fillStyle = "rgba(255,255,255,0.75)";
            ctx.beginPath(); ctx.arc(bx + 5, by + 4, 1.6, 0, Math.PI * 2); ctx.fill();
          }

          /* lampeggio del colpo */
          if (m.flash > 0) {
            ctx.fillStyle = "rgba(255,255,255," + (m.flash / 0.12 * 0.55) + ")";
            ctx.fillRect(bx, by, W, H);
          }
        }
      }
    }

    function _disegnaBruno() {
      var y = BB_CONFIG.TERRENO_BARRA_Y;
      var x = S.barraX, w = S.barraW, h = BB_CONFIG.BARRA_H;
      var corpo = "#8a94a2", scuro = "#6e7682";
      /* squash: allarga la barra attorno al centro (solo disegno) */
      var wDraw = w * S.squash;
      var xDraw = x - (wDraw - w) / 2;

      ctx.fillStyle = "rgba(0,0,0,0.25)";
      ctx.fillRect(xDraw + 2, y + 3, wDraw, h);
      ctx.fillStyle = corpo;
      ctx.fillRect(xDraw, y, wDraw, h);
      ctx.fillStyle = scuro;
      ctx.fillRect(xDraw, y + h - 3, wDraw, 3);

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
        /* alone additivo: due gradienti, niente shadowBlur */
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        var halo = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, r * 3.2);
        halo.addColorStop(0, "rgba(255,240,200,0.55)");
        halo.addColorStop(0.45, "rgba(196,181,255,0.22)");
        halo.addColorStop(1, "rgba(196,181,255,0)");
        ctx.fillStyle = halo;
        ctx.beginPath(); ctx.arc(p.x, p.y, r * 3.2, 0, Math.PI * 2); ctx.fill();
        ctx.restore();

        ctx.fillStyle = "rgba(0,0,0,0.25)";
        ctx.beginPath(); ctx.arc(p.x + 2, p.y + 3, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#f4f0e6";
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.75)";
        ctx.beginPath(); ctx.arc(p.x - 2, p.y - 2, r * 0.35, 0, Math.PI * 2); ctx.fill();
      }
      if (!S.lanciata) {
        var font = (window.CYS_HUD ? window.CYS_HUD.FONT : "'Segoe UI', sans-serif");
        ctx.fillStyle = "rgba(240,237,230,0.85)";
        ctx.font = "bold 12px " + font;
        ctx.textAlign = "center";
        ctx.fillText("doppio tap per lanciare", BB_CONFIG.LARGHEZZA / 2, BB_CONFIG.TERRENO_BARRA_Y - 40);
        ctx.textAlign = "left";
      }
    }

    function _disegnaCapsule() {
      for (var i = 0; i < S.capsuleCadenti.length; i++) {
        var cap = S.capsuleCadenti[i];
        var colore = CAP_COLORI[cap.tipo] || "#b99043";
        var CW = BB_CONFIG.CAPSULA_W, CH = BB_CONFIG.CAPSULA_H;
        var cg = ctx.createLinearGradient(0, cap.y, 0, cap.y + CH);
        cg.addColorStop(0, "rgba(255,255,255,0.55)");
        cg.addColorStop(0.35, colore);
        cg.addColorStop(1, "rgba(0,0,0,0.35)");
        ctx.fillStyle = cg;
        ctx.fillRect(cap.x, cap.y, CW, CH);
        ctx.strokeStyle = "rgba(255,255,255,0.45)";
        ctx.lineWidth = 1;
        ctx.strokeRect(cap.x + 0.5, cap.y + 0.5, CW - 1, CH - 1);
        ctx.fillStyle = "rgba(255,255,255,0.5)";
        ctx.beginPath();
        ctx.ellipse(cap.x + CW * 0.32, cap.y + 3.2, CW * 0.22, 1.6, -0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.font = "bold 9px 'Segoe UI', sans-serif";
        ctx.fillText(CAP_LETTERE[cap.tipo] || "?", cap.x + BB_CONFIG.CAPSULA_W / 2 - 3,
                     cap.y + BB_CONFIG.CAPSULA_H - 2);
      }
    }

    function _disegnaEffetti() {
      /* anelli d'impatto */
      for (var i = 0; i < S.anelli.length; i++) {
        var an = S.anelli[i];
        ctx.globalAlpha = Math.max(0, Math.min(1, an.vita / 0.2));
        ctx.strokeStyle = an.colore;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(an.x, an.y, an.r, 0, Math.PI * 2); ctx.stroke();
      }
      /* schegge */
      for (var g = 0; g < S.schegge.length; g++) {
        var sg = S.schegge[g];
        ctx.globalAlpha = Math.max(0, Math.min(1, sg.vita * 2.2));
        ctx.fillStyle = sg.colore;
        ctx.save();
        ctx.translate(sg.x, sg.y);
        ctx.rotate(sg.rot);
        ctx.fillRect(-sg.w / 2, -sg.h / 2, sg.w, sg.h);
        ctx.restore();
      }
      /* particelle */
      for (var pI = 0; pI < S.particelle.length; pI++) {
        var p = S.particelle[pI];
        ctx.globalAlpha = Math.max(0, Math.min(1, p.vita * 2.5));
        ctx.fillStyle = p.colore;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      /* etichette: combo come pillola CYS_HUD, altre come testo */
      for (var k = 0; k < S.etichette.length; k++) {
        var e = S.etichette[k];
        var isCombo = e.testo.charAt(0) === "x";
        if (isCombo && window.CYS_HUD) {
          ctx.globalAlpha = Math.max(0, Math.min(1, e.vita * 1.6));
          CYS_HUD.pillola(ctx, e.x, e.y, e.testo, CYS_HUD.COLORI.ACCENTO);
        } else {
          ctx.globalAlpha = Math.max(0, Math.min(1, e.vita * 1.6));
          ctx.fillStyle = "#ffd166";
          ctx.font = "bold 14px 'Segoe UI', sans-serif";
          ctx.fillText(e.testo, e.x, e.y);
        }
      }
      ctx.globalAlpha = 1;
    }

    /* HUD unica CYS_HUD: fascia 22 px (mattoni | tempo | vite) */
    function _disegnaHUD() {
      if (!window.CYS_HUD) return;
      var z = CYS_HUD.fascia(ctx, BB_CONFIG.LARGHEZZA);
      CYS_HUD.voce(ctx, z.xo, z.y, "mattoni", S.rotte + "/" + rompibili);
      CYS_HUD.centro(ctx, z.xc, z.y, CYS_HUD.tempo(BB_CONFIG.TETTO_TEMPO_S - S.tempo));
      CYS_HUD.vite(ctx, z.xd, z.y, S.vite, Math.max(BB_CONFIG.VITE_INIZIALI, S.vite), "#ff4b3e");

      /* indicazioni secondarie in basso (mai sopra il muro) */
      var py = BB_CONFIG.ALTEZZA - 24;
      if (S.palle.length > 1) { CYS_HUD.nota(ctx, 8, py, "\u25CF\u25CF " + S.palle.length + " palline", "left"); py -= 12; }
      if (S.barraLargaTimer > 0) { CYS_HUD.nota(ctx, 8, py, "LARGHEZZA " + Math.ceil(S.barraLargaTimer) + "s", "left"); py -= 12; }
      if (S.slowTimer > 0) { CYS_HUD.nota(ctx, 8, py, "SLOW " + Math.ceil(S.slowTimer) + "s", "left"); py -= 12; }
      if (window.H2_AUDIO && typeof window.H2_AUDIO.eMuto === "function") {
        CYS_HUD.nota(ctx, 8, BB_CONFIG.ALTEZZA - 10,
          window.H2_AUDIO.eMuto() ? "[H] audio OFF" : "[H] audio ON", "left");
      }
    }

    function _disegnaComboGlow() {
      if (window.CYS_FX) return;   /* la vignetta calda la disegna CYS_FX.calore */
      /* da combo 3 in poi lo schermo si "accende" ai bordi */
      if (S.combo < 3) return;
      var intens = Math.min(1, (S.combo - 2) / 4);
      var cx = BB_CONFIG.LARGHEZZA / 2, cy = BB_CONFIG.ALTEZZA / 2;
      var g = ctx.createRadialGradient(cx, cy, 110, cx, cy, 300);
      g.addColorStop(0, "rgba(255,80,60,0)");
      g.addColorStop(1, "rgba(255,80,60," + (0.38 * intens).toFixed(2) + ")");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, BB_CONFIG.LARGHEZZA, BB_CONFIG.ALTEZZA);
    }

    function _disegnaOverlay(risolto) {
      var font = (window.CYS_HUD ? window.CYS_HUD.FONT : "'Segoe UI', sans-serif");
      ctx.fillStyle = "rgba(18,18,24,0.72)";
      ctx.fillRect(0, 0, BB_CONFIG.LARGHEZZA, BB_CONFIG.ALTEZZA);
      ctx.textAlign = "center";
      ctx.fillStyle = "#f0ede6";
      ctx.font = "bold 20px " + font;
      var titolo = risolto ? "MURO COMPLETATO!"
        : (S.causa === "tempo scaduto" ? "TEMPO SCADUTO" : "PALLINE ESAURITE");
      ctx.fillText(titolo, BB_CONFIG.LARGHEZZA / 2, 200);
      ctx.font = "14px " + font;
      ctx.fillStyle = "#ffcc33";
      ctx.fillText(S.rotte + " mattoni in " + Math.round(S.tempo) + " s", BB_CONFIG.LARGHEZZA / 2, 228);
      ctx.fillText(S.pallinePerse + " palline perse, " + S.powerupPresi.length + " capsule prese",
                   BB_CONFIG.LARGHEZZA / 2, 250);
      ctx.font = "24px " + font;
      ctx.fillText(risolto ? "\uD83E\uDD73\uD83C\uDFC6" : "\uD83E\uDD73", BB_CONFIG.LARGHEZZA / 2, 296);
      ctx.textAlign = "left";
    }

    /* ------------------------------ il loop ------------------------------- */
    var _ultimo = 0, _rafId = 0;

    function _frame(ts) {
      if (!_ultimo) _ultimo = ts;
      var dt = Math.min(0.033, (ts - _ultimo) / 1000);
      _ultimo = ts;

      /* slow-mo breve sull'ultimo mattone */
      if (S.slowmo > 0) { S.slowmo -= dt; dt *= 0.55; }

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
      _disegnaComboGlow();
      _disegnaHUD();
      ctx.restore();

      /* flash bianco alle soglie combo */
      if (S.flashCombo > 0) {
        ctx.fillStyle = "rgba(255,255,255," + (S.flashCombo / 0.12 * 0.32).toFixed(2) + ")";
        ctx.fillRect(0, 0, BB_CONFIG.LARGHEZZA, BB_CONFIG.ALTEZZA);
      }

      if (S.finita) _disegnaOverlay(S.rotte >= rompibili);

      if (!S.finita) _rafId = requestAnimationFrame(_frame);
    }

    _rafId = requestAnimationFrame(_frame);
  }

  /* --------------------- dati del muro per le simulazioni ------------------ */
  /* giochi.js la usa per la simulazione amici sui dati veri del giorno. */
  window.BB_infoMuro = function (seed) {
    var m = _generaMuro((seed >>> 0));
    var r = 0, d = 0;
    for (var i = 0; i < m.length; i++)
      for (var j = 0; j < m[i].length; j++) {
        var v = m[i][j].vita;
        if (v === 0 || v === "oro") continue;
        r++; if (v === 3) d++;
      }
    return { rompibili: Math.max(1, r), duriOro: d };
  };

  window.BB_CONFIG = BB_CONFIG;
  window.avviaBrickBreaker = _avvia;

})();
