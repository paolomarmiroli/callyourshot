"use strict";
/* ============================================================================
   CallYourShot — js/blocchi/blocchi.js
   v1.0 — INCASTRI (blocchi da incastrare · canvas 2D, seed deterministico)
   ----------------------------------------------------------------------------
   SOSTITUISCE ANALOGIA nel registro dei giochi.
   ----------------------------------------------------------------------------
   REGOLE:
   - griglia 8x8; in mano tre pezzi alla volta, pescati dalla borsa del
     giorno (deterministica sul seed: stessa borsa per tutti).
   - si trascina un pezzo dalla riva alla griglia (o si tocca il pezzo e
     poi la cella: tocco = selezione).
   - riga o colonna piena -> si cancella, punti in piu' e combo.
   - partita di 3:00 (180 s). Finisce anche quando nessuno dei tre pezzi
     in mano entra piu' da qualche parte.
   - PUNTI: 1 per cella piazzata + 10 x linee^2 x combo (combo max x5).
     Il punteggio interno si converte in 0..100 sul responso:
     100 punti = 800 di punteggio interno; "obiettivo raggiunto"
     (risolto) da 60 punti in su.
   ----------------------------------------------------------------------------
   DIFFICOLTA' MEDIA: pezzi fino a 3x3 (1x1 raro, 3x3 quasi assente).
   ----------------------------------------------------------------------------
   Contratto:
     window.avviaBlocchi(seed, fine [, contenitore])
     window.BL_infoGiorno(seed) -> { nPezzi, celleMedie, scoreRif, sogliaRisolto }
   ============================================================================ */
(function () {
  "use strict";

  var BL_CONFIG = {
    LARGHEZZA: 480, ALTEZZA: 854,
    LATO: 8,
    CELLA: 44, GAP: 5,
    TETTO_TEMPO_S: 180,
    SCORE_RIF: 800,
    SOGLIA_RISOLTO: 60,
    PEZZI_BORSA: 120,
    TRAY_CELLA: 24, TRAY_GAP: 3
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
  function _ora() {
    return (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
  }

  /* --------------------- testi via stringhe.js -------------------------- */
  var _FALLBACK = {
    g_blo_hud: "incastri",
    g_blo_hud_punti: "punti",
    g_blo_nome: "Incastri",
    g_blo_intro_tit2: "DI BLOCCHI",
    g_blo_intro1: "Trascina un blocco sulla griglia.",
    g_blo_intro2: "Riempi una riga o una colonna.",
    g_blo_intro3: "La linea piena sparisce e fai punti.",
    g_blo_meta: "3 minuti · griglia 8×8",
    g_blo_obiettivo: "obiettivo: {n} punti su 100",
    g_blo_giorno: "stesso schema per tutti, oggi",
    g_blo_tocca: "tocca per iniziare",
    g_blo_combo: "combo ×{n}",
    g_blo_ok_tit: "OBIETTIVO RAGGIUNTO",
    g_blo_ko_tit: "PARTITA CHIUSA",
    g_blo_punti: "PUNTI {p}",
    g_blo_det: "{l} linee · {p} pezzi · {s} punti",
    g_blo_causa_tempo: "tempo scaduto",
    g_blo_causa_blocco: "nessun blocco entra più"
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

  /* --------------------------- colori dei pezzi -------------------------- */
  var PAL = [
    ["#9B85FF", "#7A5CFF", "#4F37B8"],
    ["#5FD79B", "#37B37A", "#1F7A50"],
    ["#FFD08A", "#FFB45C", "#C77E2A"],
    ["#8ADAF8", "#4FC3F7", "#2187B5"],
    ["#FF9DBE", "#FF6B9D", "#C43B6C"],
    ["#FFE08A", "#FFD166", "#C79A2E"],
    ["#F58C79", "#E0442E", "#9E2A1A"],
    ["#B9F2CE", "#9AE6B4", "#4FA878"]
  ];

  /* ------------------------------ i pezzi -------------------------------- */
  /* c = elenco di [colonna, riga]. Pesi: difficolta' media. */
  var PEZZI = [
    { id: "p1",   c: [[0, 0]],                                             peso: 1.2, col: 5 },
    { id: "p2h",  c: [[0, 0], [1, 0]],                                     peso: 3.2, col: 3 },
    { id: "p2v",  c: [[0, 0], [0, 1]],                                     peso: 3.2, col: 3 },
    { id: "p3h",  c: [[0, 0], [1, 0], [2, 0]],                             peso: 2.4, col: 1 },
    { id: "p3v",  c: [[0, 0], [0, 1], [0, 2]],                             peso: 2.4, col: 1 },
    { id: "q2",   c: [[0, 0], [1, 0], [0, 1], [1, 1]],                     peso: 2.2, col: 0 },
    { id: "l3a",  c: [[0, 0], [1, 0], [1, 1]],                             peso: 1.8, col: 2 },
    { id: "l3b",  c: [[0, 0], [0, 1], [1, 1]],                             peso: 1.8, col: 2 },
    { id: "l3c",  c: [[0, 0], [0, 1], [1, 0]],                             peso: 1.8, col: 2 },
    { id: "l3d",  c: [[0, 1], [1, 0], [1, 1]],                             peso: 1.8, col: 2 },
    { id: "t4a",  c: [[0, 0], [1, 0], [2, 0], [1, 1]],                     peso: 1.4, col: 4 },
    { id: "t4b",  c: [[0, 0], [0, 1], [0, 2], [1, 1]],                     peso: 1.4, col: 4 },
    { id: "r23",  c: [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]],     peso: 1.0, col: 6 },
    { id: "r32",  c: [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2], [1, 2]],     peso: 1.0, col: 6 },
    { id: "q3",   c: [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2]], peso: 0.45, col: 7 }
  ];

  PEZZI.forEach(function (p) {
    var mw = 0, mh = 0;
    p.c.forEach(function (cc) { if (cc[0] > mw) mw = cc[0]; if (cc[1] > mh) mh = cc[1]; });
    p.w = mw + 1; p.h = mh + 1;
  });

  var PESO_TOT = 0;
  PEZZI.forEach(function (p) { PESO_TOT += p.peso; });

  function _copia(p) {
    return {
      id: p.id, w: p.w, h: p.h, col: p.col,
      celle: p.c.map(function (cc) { return [cc[0], cc[1]]; })
    };
  }
  function _pesca(r) {
    var x = r() * PESO_TOT, acc = 0, i;
    for (i = 0; i < PEZZI.length; i++) {
      acc += PEZZI[i].peso;
      if (x < acc) return _copia(PEZZI[i]);
    }
    return _copia(PEZZI[PEZZI.length - 1]);
  }
  function _borsa(seed, n) {
    var r = _mulberry32(((seed >>> 0) ^ 0x51ED270B) >>> 0);
    var out = [], i;
    for (i = 0; i < n; i++) out.push(_pesca(r));
    return out;
  }

  /* --------------------- dati del giorno per giochi.js -------------------- */
  window.BL_infoGiorno = function (seed) {
    var b = _borsa((seed >>> 0), BL_CONFIG.PEZZI_BORSA);
    var celle = 0, i;
    for (i = 0; i < b.length; i++) celle += b[i].celle.length;
    return {
      nPezzi: b.length,
      celleMedie: b.length ? celle / b.length : 3.2,
      scoreRif: BL_CONFIG.SCORE_RIF,
      sogliaRisolto: BL_CONFIG.SOGLIA_RISTOLTO || BL_CONFIG.SOGLIA_RISTOLTO
    };
  };

  /* =========================================================================
     IL GIOCO
     ========================================================================= */

  function _avvia(seed, fine, contenitore) {

    contenitore = contenitore ||
                  document.querySelector("#cornice-blocchi") ||
                  document.getElementById("corpo-gioco") ||
                  document.body;

    contenitore.style.width = "100%";
    contenitore.style.maxWidth = "480px";
    contenitore.style.margin = "0 auto";
    var largh = Math.min(contenitore.clientWidth || 480, 480);
    var alt = Math.min(Math.round(largh * BL_CONFIG.ALTEZZA / BL_CONFIG.LARGHEZZA),
                       Math.round(window.innerHeight * 0.9));

    var canvas = document.createElement("canvas");
    canvas.id = "blocchi-canvas";
    canvas.width = BL_CONFIG.LARGHEZZA;
    canvas.height = BL_CONFIG.ALTEZZA;
    canvas.style.width = Math.round(alt * BL_CONFIG.LARGHEZZA / BL_CONFIG.ALTEZZA) + "px";
    canvas.style.height = alt + "px";
    canvas.style.display = "block";
    canvas.style.margin = "0 auto";
    canvas.style.touchAction = "none";
    canvas.style.background = "#161a2c";
    canvas.style.borderRadius = "12px";
    contenitore.innerHTML = "";
    contenitore.appendChild(canvas);

    var ctx = canvas.getContext("2d");
    var W = BL_CONFIG.LARGHEZZA, H = BL_CONFIG.ALTEZZA;
    var LATO = BL_CONFIG.LATO, CELLA = BL_CONFIG.CELLA, GAP = BL_CONFIG.GAP;
    var font = (window.CYS_HUD && window.CYS_HUD.FONT) ? window.CYS_HUD.FONT : "'Segoe UI', sans-serif";

    var fxRidotti = (typeof window.EFFETTI_RIDOTTI !== "undefined" && !!window.EFFETTI_RIDOTTI) ||
      (typeof window.matchMedia === "function" &&
       window.matchMedia("(prefers-reduced-motion: reduce)").matches);

    /* --------------------------- costanti di layout ---------------------- */
    var LATO_GRIGLIA = LATO * CELLA + (LATO - 1) * GAP;        /* 387 */
    var X0 = Math.round((W - LATO_GRIGLIA) / 2);               /* 46 */
    var Y0 = 142;
    var TRAY_Y = 578, TRAY_H = 150, TRAY_W = 140;
    var TRAY_CX = [80, 240, 400];
    var TC = BL_CONFIG.TRAY_CELLA, TG = BL_CONFIG.TRAY_GAP;

    var OBIETTIVO = BL_CONFIG.SOGLIA_RISTOLTO || 60;

    /* ------------------------------- stato ------------------------------- */
    var ST = {
      fase: "intro",
      griglia: [],
      mano: [null, null, null],
      borsa: [],
      indice: 0,
      punteggio: 0,
      linee: 0,
      pezzi: 0,
      combo: 0,
      tempo: 0,
      brilla: [],
      scossa: 0,
      lampo: 0,
      causa: "",
      risolto: false,
      fineMostrata: false,
      selezione: null,
      trascina: null
    };

    function _nuovaGriglia() {
      var g = [], r, c;
      for (r = 0; r < LATO; r++) { g.push([]); for (c = 0; c < LATO; c++) g[r].push(null); }
      return g;
    }

    function _riempiMano() {
      for (var i = 0; i < 3; i++) {
        if (!ST.mano[i]) {
          ST.mano[i] = ST.borsa[ST.indice % ST.borsa.length];
          ST.indice++;
        }
      }
    }

    /* --------------------------- sfondo in cache ------------------------- */
    var _sfondo = null;
    function _creaSfondo() {
      if (_sfondo) return;
      _sfondo = document.createElement("canvas");
      _sfondo.width = W; _sfondo.height = H;
      var g = _sfondo.getContext("2d");
      var grad = g.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, "#1b2038");
      grad.addColorStop(0.5, "#161a2c");
      grad.addColorStop(1, "#111424");
      g.fillStyle = grad; g.fillRect(0, 0, W, H);

      var vg = g.createRadialGradient(W / 2, H * 0.35, 120, W / 2, H * 0.35, 620);
      vg.addColorStop(0, "rgba(255,180,92,0.06)");
      vg.addColorStop(1, "rgba(0,0,0,0)");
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

    function _blocco(x, y, s, col, alpha) {
      var p = PAL[col % PAL.length];
      var r = Math.max(3, s * 0.18);
      ctx.save();
      if (alpha != null) ctx.globalAlpha = alpha;

      ctx.fillStyle = "rgba(0,0,0,0.28)";
      _rr(x + 1, y + 2, s, s, r); ctx.fill();

      var g = ctx.createLinearGradient(0, y, 0, y + s);
      g.addColorStop(0, p[0]);
      g.addColorStop(0.55, p[1]);
      g.addColorStop(1, p[2]);
      ctx.fillStyle = g;
      _rr(x, y, s, s, r); ctx.fill();

      /* bisello claro/scuro */
      ctx.save();
      _rr(x, y, s, s, r); ctx.clip();
      ctx.fillStyle = "rgba(255,255,255,0.30)";
      ctx.fillRect(x, y, s, Math.max(1.5, s * 0.10));
      ctx.fillStyle = "rgba(0,0,0,0.16)";
      ctx.fillRect(x, y + s - Math.max(1.5, s * 0.10), s, Math.max(1.5, s * 0.10));
      ctx.restore();

      ctx.strokeStyle = "rgba(255,255,255,0.22)";
      ctx.lineWidth = 1;
      _rr(x + 0.5, y + 0.5, s - 1, s - 1, r); ctx.stroke();

      ctx.restore();
    }

    function _cellaX(c) { return X0 + c * (CELLA + GAP); }
    function _cellaY(r) { return Y0 + r * (CELLA + GAP); }

    /* ------------------------------ HUD ---------------------------------- */
    function _formattaTempo(s) {
      s = Math.max(0, Math.ceil(s));
      var m = Math.floor(s / 60), r = s % 60;
      return m + ":" + (r < 10 ? "0" : "") + r;
    }

    function _disegnaHUD() {
      if (window.CYS_HUD && typeof window.CYS_HUD.fascia === "function") {
        var z = window.CYS_HUD.fascia(ctx, W);
        window.CYS_HUD.voce(ctx, z.xo, z.y, _S("g_blo_hud_punti"), String(ST.punteggio));
        if (typeof window.CYS_HUD.centro === "function") {
          window.CYS_HUD.centro(ctx, z.xc, z.y,
            _formattaTempo(BL_CONFIG.TETTO_TEMPO_S - ST.tempo));
        }
        if (ST.combo >= 2 && typeof window.CYS_HUD.pillola === "function") {
          window.CYS_HUD.pillola(ctx, z.xd - 30, z.y - 5,
            _S("g_blo_combo", { n: ST.combo }), "#FFB45C");
        }
      } else {
        ctx.save();
        ctx.fillStyle = "rgba(10,10,18,0.55)";
        ctx.fillRect(0, 0, W, 26);
        ctx.font = "bold 14px " + font;
        ctx.fillStyle = "#ffffff";
        ctx.textBaseline = "alphabetic";
        ctx.textAlign = "left";
        ctx.fillText(_S("g_blo_hud_punti") + " " + ST.punteggio, 10, 18);
        ctx.textAlign = "center";
        ctx.fillText(_formattaTempo(BL_CONFIG.TETTO_TEMPO_S - ST.tempo), W / 2, 18);
        ctx.restore();
      }
      ctx.textAlign = "left";
    }

    /* ------------------------------ griglia ------------------------------ */
    function _disegnaGriglia() {
      /* pannello */
      ctx.save();
      ctx.fillStyle = "rgba(255,255,255,0.045)";
      _rr(X0 - 10, Y0 - 10, LATO_GRIGLIA + 20, LATO_GRIGLIA + 20, 18);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.08)";
      ctx.lineWidth = 1.5;
      _rr(X0 - 10, Y0 - 10, LATO_GRIGLIA + 20, LATO_GRIGLIA + 20, 18);
      ctx.stroke();
      ctx.restore();

      var r, c;
      for (r = 0; r < LATO; r++) {
        for (c = 0; c < LATO; c++) {
          var x = _cellaX(c), y = _cellaY(r);
          var v = ST.griglia[r][c];
          if (v == null) {
            ctx.save();
            ctx.fillStyle = "rgba(255,255,255,0.045)";
            _rr(x, y, CELLA, CELLA, 8); ctx.fill();
            ctx.strokeStyle = "rgba(255,255,255,0.06)";
            ctx.lineWidth = 1;
            _rr(x + 0.5, y + 0.5, CELLA - 1, CELLA - 1, 8); ctx.stroke();
            ctx.restore();
          } else {
            _blocco(x, y, CELLA, v, 1);
          }
        }
      }

      /* lampi di cancellazione */
      for (var i = 0; i < ST.brilla.length; i++) {
        var b = ST.brilla[i];
        var a = Math.max(0, Math.min(1, b.t / 0.26));
        ctx.save();
        ctx.globalAlpha = a * 0.85;
        ctx.fillStyle = "#ffffff";
        _rr(_cellaX(b.c), _cellaY(b.r), CELLA, CELLA, 8);
        ctx.fill();
        ctx.restore();
      }
    }

    /* --------------------------- anteprima pezzo ------------------------- */
    function _anteprima(p, x0, y0, valido) {
      for (var k = 0; k < p.celle.length; k++) {
        var cc = p.celle[k];
        var c = x0 + cc[0], r = y0 + cc[1];
        if (c < 0 || r < 0 || c >= LATO || r >= LATO) continue;
        if (valido) {
          _blocco(_cellaX(c), _cellaY(r), CELLA, p.col, 0.55);
        } else {
          ctx.save();
          ctx.fillStyle = "rgba(224,68,46,0.35)";
          _rr(_cellaX(c), _cellaY(r), CELLA, CELLA, 8); ctx.fill();
          ctx.restore();
        }
      }
    }

    /* ------------------------------- riva -------------------------------- */
    function _dimPezzo(p, cc, gp) {
      return { w: p.w * cc + (p.w - 1) * gp, h: p.h * cc + (p.h - 1) * gp };
    }

    function _disegnaPezzo(p, x, y, cc, gp, alpha) {
      for (var k = 0; k < p.celle.length; k++) {
        var cella = p.celle[k];
        _blocco(x + cella[0] * (cc + gp), y + cella[1] * (cc + gp), cc, p.col, alpha);
      }
    }

    function _disegnaRiva() {
      for (var i = 0; i < 3; i++) {
        var cx = TRAY_CX[i];
        var x = cx - TRAY_W / 2, y = TRAY_Y;
        var sel = (ST.selezione === i);
        ctx.save();
        ctx.fillStyle = sel ? "rgba(255,180,92,0.12)" : "rgba(255,255,255,0.04)";
        _rr(x, y, TRAY_W, TRAY_H, 16); ctx.fill();
        ctx.strokeStyle = sel ? "rgba(255,180,92,0.75)" : "rgba(255,255,255,0.07)";
        ctx.lineWidth = sel ? 2 : 1;
        _rr(x + 0.5, y + 0.5, TRAY_W - 1, TRAY_H - 1, 16); ctx.stroke();
        ctx.restore();

        var p = ST.mano[i];
        if (!p) continue;
        if (ST.trascina && ST.trascina.idx === i) continue;   /* lo disegna il dito */

        var d = _dimPezzo(p, TC, TG);
        _disegnaPezzo(p, cx - d.w / 2, y + (TRAY_H - d.h) / 2, TC, TG, 1);
      }
    }

    /* --------------------------- disegna partita ------------------------- */
    function _disegnaGioco() {
      _disegnaGriglia();
      _disegnaRiva();

      /* pezzo in trascinamento */
      if (ST.trascina) {
        var p = ST.mano[ST.trascina.idx];
        if (p) {
          var d = _dimPezzo(p, CELLA, GAP);
          var cella = _cellaDa(ST.trascina.x, ST.trascina.y, p);
          var ok = _puo(p, cella.c, cella.r);
          if (ok) _anteprima(p, cella.c, cella.r, true);
          _disegnaPezzo(p, ST.trascina.x - d.w / 2, ST.trascina.y - d.h / 2,
                        CELLA, GAP, 0.85);
        }
      }

      _disegnaHUD();
    }

    /* --------------------------- intro / fine ---------------------------- */
    function _disegnaIntro() {
      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "#1b2038");
      g.addColorStop(1, "#111424");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";

      ctx.fillStyle = "#F2F4F8";
      ctx.font = "bold 54px " + font;
      ctx.fillText(_S("g_blo_nome"), W / 2, 168);

      ctx.fillStyle = "#FFB45C";
      ctx.font = "bold 26px " + font;
      ctx.fillText(_S("g_blo_intro_tit2"), W / 2, 212);

      var px = 28, py = 252, pw = W - 56, ph = 318;
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      _rr(px + 1, py + 5, pw, ph, 18); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.06)";
      _rr(px, py, pw, ph, 18); ctx.fill();
      ctx.strokeStyle = "rgba(255,180,92,0.35)";
      ctx.lineWidth = 2;
      _rr(px + 1, py + 1, pw - 2, ph - 2, 18); ctx.stroke();

      ctx.fillStyle = "#F2F4F8";
      ctx.font = "24px " + font;
      ctx.fillText(_S("g_blo_intro1"), W / 2, py + 62);
      ctx.fillText(_S("g_blo_intro2"), W / 2, py + 108);
      ctx.fillText(_S("g_blo_intro3"), W / 2, py + 154);

      /* miniatura: riga di tre blocchi + uno dorato */
      var bs = 44, bg = 8, tot = 3 * bs + 2 * bg;
      var bx = Math.round((W - tot) / 2), by = py + 190;
      _blocco(bx, by, bs, 0, 1);
      _blocco(bx + bs + bg, by, bs, 0, 1);
      _blocco(bx + 2 * (bs + bg), by, bs, 0, 1);
      ctx.fillStyle = "#FFD166";
      ctx.font = "bold 22px " + font;
      ctx.fillText("✓", W / 2, by + 30);

      ctx.fillStyle = "#C9CEE0";
      ctx.font = "20px " + font;
      ctx.fillText(_S("g_blo_meta"), W / 2, py + 274);

      ctx.fillStyle = "#FFB45C";
      ctx.font = "bold 19px " + font;
      ctx.fillText(_S("g_blo_obiettivo", { n: OBIETTIVO }), W / 2, 618);

      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.font = "bold 24px " + font;
      ctx.fillText(_S("g_blo_tocca"), W / 2, 700);
      ctx.textAlign = "left";
    }

    function _disegnaFine() {
      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "#1b2038");
      g.addColorStop(1, "#111424");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.textAlign = "center";

      ctx.fillStyle = ST.risolto ? "#FFD166" : "#E0442E";
      ctx.font = "bold 38px " + font;
      ctx.fillText(_S(ST.risolto ? "g_blo_ok_tit" : "g_blo_ko_tit"), W / 2, 250);

      ctx.fillStyle = "#F2F4F8";
      ctx.font = "bold 28px " + font;
      ctx.fillText(_S("g_blo_det", { l: ST.linee, p: ST.pezzi, s: ST.punteggio }), W / 2, 316);

      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.font = "19px " + font;
      ctx.fillText(ST.causa, W / 2, 356);

      ctx.fillStyle = "#FFB45C";
      ctx.font = "bold 24px " + font;
      ctx.fillText(_S("g_blo_punti", { p: ST.punteggio }), W / 2, 408);
      ctx.textAlign = "left";
    }

    /* --------------------------- regole di gioco ------------------------- */
    function _puo(p, col0, riga0) {
      if (col0 < 0 || riga0 < 0) return false;
      if (col0 + p.w > LATO || riga0 + p.h > LATO) return false;
      for (var k = 0; k < p.celle.length; k++) {
        var cc = p.celle[k];
        if (ST.griglia[riga0 + cc[1]][col0 + cc[0]] != null) return false;
      }
      return true;
    }

    function _qualcunoEntra() {
      for (var i = 0; i < 3; i++) {
        var p = ST.mano[i];
        if (!p) continue;
        for (var r = 0; r <= LATO - p.h; r++) {
          for (var c = 0; c <= LATO - p.w; c++) {
            if (_puo(p, c, r)) return true;
          }
        }
      }
      return false;
    }

    function _puntiFinali() {
      return Math.max(0, Math.min(100,
        Math.round(ST.punteggio / BL_CONFIG.SCORE_RIF * 100)));
    }

    function _segnalaFine() {
      if (ST.fineMostrata) return;
      ST.fineMostrata = true;
      var punti = _puntiFinali();
      ST.risolto = punti >= BL_CONFIG.SOGLIA_RISTOLTO || punti >= 60 ? punti >= OBIETTIVO : false;
      ST.risolto = punti >= OBIETTIVO;

      var dett = _S("g_blo_det", { l: ST.linee, p: ST.pezzi, s: ST.punteggio });
      if (typeof fine === "function") {
        try {
          fine({
            risolto: ST.risolto,
            punti: punti,
            dettaglio: dett,
            extra: {
              linee: ST.linee,
              pezzi: ST.pezzi,
              combo_max: ST.comboMax || 0,
              punteggio: ST.punteggio,
              tempo_s: Math.round(ST.tempo),
              causa: ST.causa
            }
          });
        } catch (e) { /* callback difettosa: il gioco resta vivo */ }
      }
    }

    function _chiudi(causa) {
      if (ST.fase === "fine") return;
      ST.fase = "fine";
      ST.causa = causa;
      ST.trascina = null;
      ST.selezione = null;
      _suono("morte");
    }

    function _piazza(idx, col0, riga0) {
      var p = ST.mano[idx];
      if (!p || !_puo(p, col0, riga0)) return false;

      var k;
      for (k = 0; k < p.celle.length; k++) {
        var cc = p.celle[k];
        ST.griglia[riga0 + cc[1]][col0 + cc[0]] = p.col;
        ST.brilla.push({ c: col0 + cc[0], r: riga0 + cc[1], t: 0.26 });
      }
      ST.pezzi++;
      ST.punteggio += p.celle.length;
      ST.mano[idx] = null;
      ST.selezione = null;
      _suono("colpo");

      /* righe e colonne piene */
      var righe = [], colonne = [], i, j, piena;
      for (i = 0; i < LATO; i++) {
        piena = true;
        for (j = 0; j < LATO; j++) if (ST.griglia[i][j] == null) { piena = false; break; }
        if (piena) righe.push(i);
      }
      for (j = 0; j < LATO; j++) {
        piena = true;
        for (i = 0; i < LATO; i++) if (ST.griglia[i][j] == null) { piena = false; break; }
        if (piena) colonne.push(j);
      }

      var n = righe.length + colonne.length;
      if (n > 0) {
        ST.combo++;
        if (!ST.comboMax || ST.combo > ST.comboMax) ST.comboMax = ST.combo;
        for (i = 0; i < righe.length; i++)
          for (j = 0; j < LATO; j++) ST.griglia[righe[i]][j] = null;
        for (j = 0; j < colonne.length; j++)
          for (i = 0; i < LATO; i++) ST.griglia[i][colonne[j]] = null;

        ST.linee += n;
        ST.punteggio += Math.round(10 * n * n * Math.min(ST.combo, 5));
        ST.lampo = 0.18;

        _suono("campanella");
        _suono("catena");
        _ponte("flash", 0.08, 160);
        _ponte("pulse", 1.02, 160);
        if (!fxRidotti) ST.scossa = 0.14;
      } else {
        ST.combo = 0;
      }

      if (ST.mano[0] == null && ST.mano[1] == null && ST.mano[2] == null) _riempiMano();

      if (!_qualcunoEntra()) _chiudi(_S("g_blo_causa_blocco"));
      return true;
    }

    /* ------------------------------- input ------------------------------- */
    function _cellaDa(px, py, p) {
      var d = _dimPezzo(p, CELLA, GAP);
      var x0p = px - d.w / 2, y0p = py - d.h / 2;
      return {
        c: Math.round((x0p - X0) / (CELLA + GAP)),
        r: Math.round((y0p - Y0) / (CELLA + GAP))
      };
    }

    function _zonaRiva(x, y) {
      if (y < TRAY_Y || y > TRAY_Y + TRAY_H) return -1;
      for (var i = 0; i < 3; i++) {
        if (x >= TRAY_CX[i] - TRAY_W / 2 && x <= TRAY_CX[i] + TRAY_W / 2) return i;
      }
      return -1;
    }

    function _coord(e) {
      var rect = canvas.getBoundingClientRect();
      return {
        x: (e.clientX - rect.left) * W / rect.width,
        y: (e.clientY - rect.top) * H / rect.height
      };
    }

    function _giu(p) {
      if (ST.fase === "intro") { ST.fase = "gioco"; ST.tempo = 0; return; }
      if (ST.fase !== "gioco") return;

      var idx = _zonaRiva(p.x, p.y);
      if (idx >= 0 && ST.mano[idx]) {
        ST.trascina = { idx: idx, x0: p.x, y0: p.y, x: p.x, y: p.y, mosso: false };
        ST.selezione = null;
        return;
      }

      /* tocco sulla griglia con un pezzo selezionato */
      if (ST.selezione != null && ST.mano[ST.selezione]) {
        var pz = ST.mano[ST.selezione];
        var cella = _cellaDa(p.x, p.y, pz);
        _piazza(ST.selezione, cella.c, cella.r);
      }
    }

    function _muovi(p) {
      if (!ST.trascina) return;
      ST.trascina.x = p.x;
      ST.trascina.y = p.y;
      var dx = p.x - ST.trascina.x0, dy = p.y - ST.trascina.y0;
      if (dx * dx + dy * dy > 144) ST.trascina.mosso = true;
    }

    function _su(p) {
      if (!ST.trascina) return;
      var tr = ST.trascina;
      var pz = ST.mano[tr.idx];
      ST.trascina = null;
      if (!pz) return;
      if (tr.mosso) {
        var cella = _cellaDa(p.x, p.y, pz);
        _piazza(tr.idx, cella.c, cella.r);
      } else {
        ST.selezione = (ST.selezione === tr.idx) ? null : tr.idx;
      }
    }

    canvas.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      if (window.CYS_AUDIO && window.CYS_AUDIO.avvia) { try { window.CYS_AUDIO.avvia(); } catch (err) {} }
      _giu(_coord(e));
    });
    canvas.addEventListener("pointermove", function (e) {
      e.preventDefault();
      _muovi(_coord(e));
    });
    canvas.addEventListener("pointerup", function (e) {
      e.preventDefault();
      _su(_coord(e));
    });
    canvas.addEventListener("pointercancel", function () {
      ST.trascina = null;
    });

    /* ------------------------------ aggiorna ----------------------------- */
    function _aggiorna(dt) {
      if (ST.fase === "gioco") {
        ST.tempo += dt;
        if (ST.tempo >= BL_CONFIG.TETTO_TEMPO_S) {
          ST.tempo = BL_CONFIG.TETTO_TEMPO_S;
          _chiudi(_S("g_blo_causa_tempo"));
        }
      }
      if (ST.scossa > 0) ST.scossa -= dt;
      if (ST.lampo > 0) ST.lampo -= dt;

      var i;
      for (i = ST.brilla.length - 1; i >= 0; i--) {
        ST.brilla[i].t -= dt;
        if (ST.brilla[i].t <= 0) ST.brilla.splice(i, 1);
      }

      if (ST.fase === "fine") _segnalaFine();
    }

    /* ------------------------------- disegno ----------------------------- */
    function _disegna() {
      _creaSfondo();
      ctx.save();

      if (ST.scossa > 0 && !fxRidotti) {
        var sh = ST.scossa * 14;
        ctx.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
      }

      ctx.drawImage(_sfondo, 0, 0);

      if (ST.fase === "intro") { ctx.restore(); _disegnaIntro(); return; }
      if (ST.fase === "fine") { ctx.restore(); _disegnaFine(); return; }

      _disegnaGioco();
      ctx.restore();

      if (ST.lampo > 0) {
        ctx.fillStyle = "rgba(255,225,150," + (ST.lampo / 0.18 * 0.28).toFixed(2) + ")";
        ctx.fillRect(0, 0, W, H);
      }
    }

    /* -------------------------------- loop ------------------------------- */
    var ultimo = 0;
    function frame(ts) {
      if (!ultimo) ultimo = ts;
      var dt = Math.min(0.033, (ts - ultimo) / 1000);
      ultimo = ts;
      _aggiorna(dt);
      _disegna();
      requestAnimationFrame(frame);
    }

    /* ------------------------------- avvio ------------------------------- */
    ST.griglia = _nuovaGriglia();
    ST.borsa = _borsa((typeof seed === "number" ? seed : 42) >>> 0, BL_CONFIG.PEZZI_BORSA);
    ST.indice = 3;
    ST.mano = [ST.borsa[0], ST.borsa[1], ST.borsa[2]];
    requestAnimationFrame(frame);
  }

  /* ------------------------------- API ---------------------------------- */
  window.avviaBlocchi = function (seed, fine, contenitore) {
    _avvia((typeof seed === "number" ? seed : 42) >>> 0,
           (typeof fine === "function" ? fine : null),
           contenitore);
  };
  window.BL_CONFIG = BL_CONFIG;

})();
