"use strict";
/* ============================================================================
   CallYourShot — js/hurdles/hurdles.js
   M2.3 rev.E.2: HUD unico (CYS_HUD) + audio completo (tema "prato" -> "deserto")
                 + pacchetto grafico CYS_FX (colori, riflessi, luci, wow)
   ----------------------------------------------------------------------------
   NOVITA' rev.E.2 (solo grafica, nessuna regola toccata):
   - FONDALE ridisegnato: cielo in gradiente (profondo in alto, chiaro
     all'orizzonte), sole con alone a due raggi e puntino speculare, nuvole a
     due strati, colline in parallasse, terreno in gradiente con cresta
     luminosa e vignetta leggera.
   - MONETA: alone morbido, corpo con gradiente metallico, bordo invariato.
   - CHIOMA ALBERI e CACTUS: luce in alto a sinistra / sul fianco sinistro.
   - EVENTI via CYS_FX (ponte _fx, sicuro anche senza js/effetti.js):
     cambio zona -> ripple + pulse + flash; ultimi 400 m -> ripple + pulse;
     monetina -> ripple; atterraggio -> ripple di polvere; fine -> pulse se
     risolto, flash + shake se morto.
   NESSUNA modifica a _generaTracciato, _generaMonete, _velocitaMS,
   H2_infoTracciato: i numeri del tracciato restano identici.
   ----------------------------------------------------------------------------
   NOVITA' rev.E.1 (FIX AUDIO):
   - MUSICA: il tema "prato" parte al primo tocco (_musicaInizio, una volta
     sola) e passa a "deserto" quando si supera la soglia dei 1200 m;
     a fine run _chiudi ferma tutto dopo 2,5 s.
   - Sostituite due chiamate a funzioni che il modulo audio unico non ha
     (bannerZona, fine): ora usano _sfx("campanella").
   - SFX: salto, monetina, atterraggio, morte, traguardo (via CYS_AUDIO).

   NOTA: questo file parla con l'audio tramite window.H2_AUDIO (alias di
   CYS_AUDIO) e con guardie: se js/audio.js non e' caricato (o ha un errore
   di sintassi) il gioco gira comunque, semplicemente muto. L'errore che
   blocca tutto l'audio sta in js/audio.js (SyntaxError: Unexpected token
   "..."), non qui.

   NOVITA' rev.E (M5.4):
   - HUD disegnata col modulo unico CYS_HUD: fascia 22 px (metri | monetine),
     niente piu' testi a mano in alto a sinistra; indicatore audio in basso.
   - anello d'oro alla raccolta della monetina.
   ----------------------------------------------------------------------------
   Contratto (INVARIATO nella firma):
     window.avviaHurdles(seed, fine [, contenitore])
       fine -> { risolto, punti 0-100, dettaglio,
                 extra: { distanza_m, salti, ostacoli_superati,
                          monetine, causa, tempo_s } }
   Punti: distanza/2600 x 50 (max 50) + ostacoli x 2 (max 30)
          + arrivo 10 + min(10, monetine)
   Un solo gesto: tap/spazio = salto; rilascio anticipato = salto piu' corto.
   ============================================================================ */
(function () {

  var H2_CONFIG = {
    LARGHEZZA: 320, ALTEZZA: 480,
    PXm: 12,
    OTTO_X: 64,
    TERRENO_Y: 400,
    TRAGUARDO_M: 2600,
    VEL_BASE_MS: 16, RAMPA_MAX: 1.60,
    SALTO_V0: 760, GRAVITA_HOLD: 1300, GRAVITA: 2400, TAGLIO_RILASCIO: 0.75,
    OVERDRIVE_SASSO: 1.12,
    ZONA_DESERTO_M: 1200, FADE_M: 80, DURATA_BANNER_MS: 2000,
    INIZIO_TRACCIATO_M: 90, GAP_INIZIALE_M: 55, GAP_MINIMO_M: 30,
    MONETA_R: 7,
    MONETA_PUNTI_MAX: 10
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
  function _lerp(a, b, t) { return a + (b - a) * t; }
  function _col(c1, c2, t) {
    return "rgb(" + Math.round(_lerp(c1[0], c2[0], t)) + "," +
                    Math.round(_lerp(c1[1], c2[1], t)) + "," +
                    Math.round(_lerp(c1[2], c2[2], t)) + ")";
  }
  function _velocitaMS(metro) {
    var p = _clamp(metro / H2_CONFIG.TRAGUARDO_M, 0, 1);
    return H2_CONFIG.VEL_BASE_MS * (1 + (H2_CONFIG.RAMPA_MAX - 1) * p);
  }

  /* ponte verso js/effetti.js: se manca, il gioco funziona come prima */
  function _fx(nome, a, b, c, d) {
    if (!window.CYS_FX) return;
    var f = window.CYS_FX[nome];
    if (typeof f !== "function") return;
    try {
      if (nome === "flash" || nome === "calore") f(a, b);
      else f(a, b, c, d);
    } catch (e) { /* effetti non critici */ }
  }

  function _generaTracciato(seed) {
    var rng = _mulberry32(seed >>> 0);
    var t = [];
    var metro = H2_CONFIG.INIZIO_TRACCIATO_M + Math.floor(rng() * 20);
    var confine = H2_CONFIG.ZONA_DESERTO_M - H2_CONFIG.FADE_M;
    while (metro < H2_CONFIG.TRAGUARDO_M - 18) {
      var p = rng(), tipo;
      var prog = metro / H2_CONFIG.TRAGUARDO_M;
      if (metro < confine) {
        if      (p < 0.20) tipo = "uccelloBasso";
        else if (p < 0.38) tipo = "uccelloAlto";
        else if (p < 0.62) tipo = "albero";
        else if (p < 0.72) tipo = "alberoDoppio";
        else if (p < 0.80) tipo = "alberoTriplo";
        else if (p < 0.91) tipo = "dossetto";
        else               tipo = "fossato";
      } else {
        if      (p < 0.16) tipo = "cactus";
        else if (p < 0.30) tipo = "cactusDoppio";
        else if (p < 0.46) tipo = "sasso";
        else if (p < 0.62) tipo = "avvoltoio";
        else if (p < 0.72) tipo = "spirale";
        else if (p < 0.84) tipo = "duna";
        else               tipo = "crepa";
      }
      var largo = 0;
      if (tipo === "fossato" || tipo === "crepa") {
        largo = Math.round(_lerp(5, 12.5, prog * prog) + rng() * 1.5);
      }
      t.push({ metro: metro, tipo: tipo, largo: largo });
      var gap = _lerp(H2_CONFIG.GAP_INIZIALE_M, H2_CONFIG.GAP_MINIMO_M, prog);
      var consumo = (largo > 0 ? largo + 6 : 0);
      metro += Math.round((gap + consumo) * (0.8 + rng() * 0.4));
    }
    return t;
  }

  function _generaMonete(seed, tracciato) {
    var rng = _mulberry32(((seed >>> 0) ^ 0xBADA55) >>> 0);
    var monete = [];
    var metro = 60;
    var confine = H2_CONFIG.ZONA_DESERTO_M - H2_CONFIG.FADE_M;

    for (var bi = 0; bi < tracciato.length; bi++) {
      var o = tracciato[bi];
      if (o.tipo !== "fossato" && o.tipo !== "crepa") continue;
      if (rng() < 0.30) continue;
      var n = 3 + Math.floor(rng() * 3);
      var centro = o.metro + o.largo / 2;
      for (var k = 0; k < n; k++) {
        var tt = (n === 1) ? 0.5 : k / (n - 1);
        var y = 150 - Math.sin(tt * Math.PI) * 45;
        monete.push({ metro: Math.round(centro + (tt - 0.5) * o.largo),
                      y: Math.round(y), presa: false, arco: true });
      }
    }

    while (metro < H2_CONFIG.TRAGUARDO_M - 30) {
      if (rng() < 0.55) {
        var n2 = 1 + Math.floor(rng() * 4);
        var altezza = rng(), yBase;
        if      (altezza < 0.30) yBase = 28;
        else if (altezza < 0.65) yBase = 90 + rng() * 20;
        else                     yBase = 145 + rng() * 20;
        var arcuato = (n2 >= 3 && rng() < 0.6);
        for (var k2 = 0; k2 < n2; k2++) {
          var y2 = yBase + (arcuato ? -Math.sin((k2 / (n2 - 1)) * Math.PI) * 18 : 0);
          monete.push({ metro: metro + k2 * 3, y: Math.round(y2), presa: false });
        }
        metro += n2 * 3 + 22 + Math.floor(rng() * 26);
      } else {
        metro += 25 + Math.floor(rng() * 30);
      }
    }

    monete.sort(function (a, b) { return a.metro - b.metro; });

    for (var i = 0; i < monete.length; i++) {
      var m = monete[i];
      if (m.arco) continue;
      for (var j = 0; j < tracciato.length; j++) {
        var oj = tracciato[j];
        if (oj.largo > 0) continue;
        if (Math.abs(oj.metro - m.metro) < 4 && m.y < 70) {
          m.y = 90;
          break;
        }
      }
    }
    return monete;
  }

  function _h2X(o, S) {
    var x = H2_CONFIG.OTTO_X + (o.metro - S.metro) * H2_CONFIG.PXm;
    if (o.tipo === "sasso") {
      x = H2_CONFIG.OTTO_X +
          (o.metro - S.metro) * H2_CONFIG.PXm * H2_CONFIG.OVERDRIVE_SASSO;
    }
    return x;
  }

  var _DIM = {
    albero:       { w: 14, h: 52 },
    alberoDoppio: { w: 32, h: 52 },
    alberoTriplo: { w: 50, h: 52 },
    cactus:       { w: 14, h: 44 },
    cactusDoppio: { w: 30, h: 44 },
    cactusTriplo: { w: 48, h: 44 },
    sasso:        { w: 26, h: 28 },
    avvoltoio:    { w: 34, h: 20 },
    spirale:      { w: 26, h: 82 },
    uccelloBasso: { w: 26, h: 22 },
    uccelloAlto:  { w: 26, h: 22 },
    dossetto:     { w: 70, h: 22 },
    duna:         { w: 90, h: 30 }
  };
  var _ALTAZZA_VOLANTI = {
    uccelloBasso: 46,
    uccelloAlto: 118,
    avvoltoio: 42
  };
  var _BUCA = { fossato: true, crepa: true };

  function _h2Box(o, x) {
    var d = _DIM[o.tipo] || { w: 20, h: 40 };
    var T = H2_CONFIG.TERRENO_Y;
    var y;
    if (o.tipo in _ALTAZZA_VOLANTI) {
      y = T - _ALTAZZA_VOLANTI[o.tipo] - d.h / 2;
    } else if (o.tipo === "dossetto" || o.tipo === "duna") {
      y = T - d.h;
      return { x: x, y: y, w: d.w, h: d.h, morbido: true };
    } else {
      y = T - d.h;
    }
    return { x: x + 3, y: y, w: d.w - 4, h: d.h };
  }
  function _sovrappone(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x &&
           a.y < b.y + b.h && a.y + a.h > b.y;
  }

  /* ------------------------------ disegno ostacoli ------------------------ */

  function _disegnaAlbero(ctx, x, o, S) {
    var T = H2_CONFIG.TERRENO_Y;
    var n = (o.tipo === "alberoTriplo") ? 3 : ((o.tipo === "alberoDoppio") ? 2 : 1);
    var vento = Math.sin(S.tempo * 2 + o.metro) * 2;
    for (var k = 0; k < n; k++) {
      var bx = x + k * 18;
      ctx.fillStyle = "#5c4433";
      ctx.fillRect(bx + 7, T - 28, 7, 28);
      ctx.fillStyle = "#4a5d3a";
      ctx.beginPath();
      ctx.arc(bx + 10, T - 38 + vento, 13, 0, Math.PI * 2);
      ctx.arc(bx + 3,  T - 44 + vento, 9,  0, Math.PI * 2);
      ctx.arc(bx + 17, T - 44 + vento, 9,  0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(122,143,92,0.55)";
      ctx.beginPath(); ctx.arc(bx + 14, T - 42 + vento, 7, 0, Math.PI * 2); ctx.fill();
      /* luce in alto a sinistra sulla chioma */
      ctx.fillStyle = "rgba(180,214,140,0.45)";
      ctx.beginPath(); ctx.arc(bx + 7, T - 44 + vento, 4.5, 0, Math.PI * 2); ctx.fill();
    }
  }

  function _disegnaCactus(ctx, x, o) {
    var T = H2_CONFIG.TERRENO_Y;
    var larghezza = o.tipo === "cactusTriplo" ? 54 : (o.tipo === "cactusDoppio" ? 36 : 18);
    ctx.fillStyle = "#5d7a4a";
    var n = larghezza / 18;
    for (var k = 0; k < n; k++) {
      var bx = x + k * 18;
      ctx.fillRect(bx + 6, T - 46, 7, 46);
      ctx.fillRect(bx, T - 32, 6, 4); ctx.fillRect(bx, T - 38, 4, 12);
      ctx.fillRect(bx + 13, T - 40, 6, 4); ctx.fillRect(bx + 15, T - 46, 4, 12);
      ctx.strokeStyle = "rgba(50,66,40,0.8)"; ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(bx + 9, T - 40); ctx.lineTo(bx + 10, T - 36);
      ctx.moveTo(bx + 9, T - 28); ctx.lineTo(bx + 10, T - 24);
      ctx.stroke();
      /* luce verticale sul fianco sinistro */
      ctx.fillStyle = "rgba(160,196,120,0.40)";
      ctx.fillRect(bx + 6, T - 46, 2, 46);
    }
  }

  function _disegnaSasso(ctx, x, o, S) {
    var T = H2_CONFIG.TERRENO_Y, r = 15;
    var rot = (S.metro * H2_CONFIG.PXm) / r;
    ctx.save();
    ctx.translate(x + r, T - r);
    ctx.rotate(rot);
    ctx.fillStyle = "#8a796a";
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#6b5c4f"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-r * 0.7, -4); ctx.lineTo(4, r * 0.7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-2, -r * 0.8); ctx.lineTo(2, -3); ctx.stroke();
    ctx.restore();
  }

  function _disegnaUccello(ctx, x, o, S) {
    var T = H2_CONFIG.TERRENO_Y;
    var alto = (o.tipo === "uccelloAlto");
    var cy = alto ? T - 107 : T - 35;
    var colore = alto ? "#8a5a44" : "#5a6b8a";
    ctx.fillStyle = colore;
    ctx.beginPath(); ctx.ellipse(x + 13, cy, 13, 9, 0, 0, Math.PI * 2); ctx.fill();
    var battito = Math.sin(S.tempo * 14 + o.metro) * 7;
    ctx.beginPath();
    ctx.moveTo(x + 13, cy - 2);
    ctx.lineTo(x + 2, cy - 10 - battito);
    ctx.lineTo(x + 20, cy - 3);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = colore; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 10, cy + 8); ctx.lineTo(x + 10, cy + 11);
    ctx.moveTo(x + 16, cy + 8); ctx.lineTo(x + 16, cy + 11);
    ctx.stroke();
    ctx.fillStyle = "#e8e4d8";
    ctx.beginPath(); ctx.arc(x + 21, cy - 3, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#222";
    ctx.beginPath(); ctx.arc(x + 22, cy - 3, 1.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#b98a4a";
    ctx.beginPath();
    ctx.moveTo(x + 25, cy - 3); ctx.lineTo(x + 31, cy - 1); ctx.lineTo(x + 25, cy + 2);
    ctx.closePath(); ctx.fill();
  }

  function _disegnaAvvoltoio(ctx, x, o, S) {
    var T = H2_CONFIG.TERRENO_Y;
    var cy = T - _ALTAZZA_VOLANTI.avvoltoio;
    var bob = Math.sin(S.tempo * 3 + o.metro) * 4;
    var ali = Math.sin(S.tempo * 5 + o.metro) * 10;
    var bx = x + 17, by = cy + bob;
    ctx.fillStyle = "#4a3b32";
    ctx.beginPath();
    ctx.moveTo(bx - 17, by - ali);
    ctx.quadraticCurveTo(bx - 6, by - 8, bx + 17, by - ali);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.ellipse(bx, by, 12, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#c9927e";
    ctx.beginPath(); ctx.arc(bx + 13, by - 4, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#a87c3a";
    ctx.beginPath();
    ctx.moveTo(bx + 17, by - 5); ctx.lineTo(bx + 22, by - 3); ctx.lineTo(bx + 17, by - 1);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#222";
    ctx.beginPath(); ctx.arc(bx + 13, by - 5, 1.5, 0, Math.PI * 2); ctx.fill();
  }

  function _disegnaSpirale(ctx, x, o, S) {
    var T = H2_CONFIG.TERRENO_Y;
    var d = _DIM.spirale;
    var cx = x + d.w / 2;
    var baseY = T;
    var rot = (S.metro * H2_CONFIG.PXm) / 20;
    ctx.save();
    ctx.globalAlpha = 0.8;
    ctx.fillStyle = "rgba(190,160,118,0.85)";
    ctx.beginPath();
    ctx.moveTo(cx, baseY - d.h);
    ctx.lineTo(cx + d.w / 2, baseY - d.h * 0.35);
    ctx.quadraticCurveTo(cx + d.w / 2 + 3, baseY, cx, baseY);
    ctx.quadraticCurveTo(cx - d.w / 2 - 3, baseY, cx - d.w / 2, baseY - d.h * 0.35);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(120,96,66,0.7)";
    for (var k = 0; k < 5; k++) {
      var a = rot + k * 1.3;
      var rr = (d.w / 2 - 4) * (1 - (k % 3) * 0.22);
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * rr,
              baseY - d.h * 0.5 + Math.sin(a) * (d.h * 0.3),
              2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function _disegnaBuca(ctx, o, S, tDeserto) {
    var T = H2_CONFIG.TERRENO_Y;
    var wpx = o.largo * H2_CONFIG.PXm;
    var x1 = _h2X(o, S);
    if (x1 > H2_CONFIG.LARGHEZZA + 40 || x1 + wpx < -40) return;
    var bordo   = tDeserto ? "#a8845c" : "#77955c";
    var fondo   = tDeserto ? "#3f3428" : "#2c3a24";
    ctx.fillStyle = fondo;
    ctx.fillRect(x1, T, wpx, H2_CONFIG.ALTEZZA - T);
    ctx.fillStyle = bordo;
    ctx.fillRect(x1, T, 3, H2_CONFIG.ALTEZZA - T);
    ctx.fillRect(x1 + wpx - 3, T, 3, H2_CONFIG.ALTEZZA - T);
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.fillRect(x1 + 4, T + 6, Math.max(0, wpx - 8), 4);
    ctx.fillStyle = tDeserto ? "#8d6e4e" : "#5a7a46";
    for (var k = 0; k < 3; k++) {
      ctx.fillRect(x1 + 5 + k * 5, T - 2, 2, 2);
    }
  }

  function _disegnaDosso(ctx, o, S, tDeserto) {
    var T = H2_CONFIG.TERRENO_Y;
    var d = _DIM[o.tipo === "duna" ? "duna" : "dossetto"];
    var wpx = d.w;
    var cx = _h2X(o, S);
    if (cx > H2_CONFIG.LARGHEZZA + 60 || cx + wpx < -60) return;
    ctx.fillStyle = tDeserto ? "#b08a58" : "#6f8a4c";
    ctx.beginPath();
    ctx.moveTo(cx - wpx / 2, T);
    ctx.quadraticCurveTo(cx, T - d.h * 2, cx + wpx / 2, T);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = tDeserto ? "rgba(216,187,143,0.6)" : "rgba(122,143,92,0.6)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - wpx / 2 + 8, T - 2);
    ctx.quadraticCurveTo(cx, T - d.h * 2 + 4, cx + wpx / 2 - 8, T - 2);
    ctx.stroke();
  }

  /* ------------------------------ il gioco -------------------------------- */

  function _avvia(seed, fine, contenitore) {

    contenitore = contenitore ||
                  document.querySelector("#cornice-hurdles") ||
                  document.querySelector('[data-slot="hurdles"]') ||
                  document.getElementById("cornice-gioco") ||
                  document.body;
    if (typeof fine !== "function") {
      throw new Error("[Hurdles] manca la callback fine(runEnd)");
    }

    var canvas = document.createElement("canvas");
    canvas.id = "hurdles-canvas";
    canvas.width = H2_CONFIG.LARGHEZZA;
    canvas.height = H2_CONFIG.ALTEZZA;
    canvas.style.width = "100%";
    canvas.style.display = "block";
    canvas.style.touchAction = "none";
    canvas.style.background = "#b8cfd8";
    contenitore.innerHTML = "";
    contenitore.appendChild(canvas);

    var ctx = canvas.getContext("2d");
    var tracciato = _generaTracciato(typeof seed === "number" ? seed : 42);
    var monete = _generaMonete(typeof seed === "number" ? seed : 42, tracciato);

    var S = {
      metro: 0, tempo: 0,
      ySalto: 0, vy: 0, inAria: false, premuto: false,
      salti: 0, ostacoli_superati: 0, monetine: 0, iDa: 0, iMoneta: 0,
      causa: "", finita: false,
      bannerMs: 0, desertoAnnunciato: false,
      yTerreno: H2_CONFIG.TERRENO_Y,
      squash: 1,
      blinkTimer: 2 + Math.random() * 3, blink: 0,
      polvere: [], polvereTimer: 0,
      scintille: [],
      anelli: [],                                /* rev.E */
      confetti: [],
      stormo: null, stormoTimer: 4,
      _ticTac: false
    };

    var OTTO_W = 34, OTTO_H = 58;

    function _sfx(nome, arg) {
      if (!window.H2_AUDIO) return;
      var f = window.H2_AUDIO[nome];
      if (typeof f !== "function") return;
      try { f(arg); } catch (e) { /* audio non critico */ }
    }

    /* rev.E.1: MUSICA del tema "prato" al primo tocco, una sola volta.
       La musica puo' partire solo dopo un gesto dell'utente (regola browser). */
    var _musicaAvviata = false;
    function _musicaInizio() {
      if (_musicaAvviata || !window.H2_AUDIO || typeof window.H2_AUDIO.musica !== "function") return;
      _musicaAvviata = true;
      try { window.H2_AUDIO.musica("prato"); } catch (e) {}
    }

    function _quotaTerreno() {
      var T = H2_CONFIG.TERRENO_Y;
      for (var i = S.iDa; i < tracciato.length; i++) {
        var o = tracciato[i];
        if (o.tipo !== "dossetto" && o.tipo !== "duna") continue;
        var x = _h2X(o, S);
        if (x > H2_CONFIG.LARGHEZZA) break;
        var d = _DIM[o.tipo === "duna" ? "duna" : "dossetto"];
        var xOtto = H2_CONFIG.OTTO_X + 17;
        var rel = (xOtto - (x - d.w / 2)) / d.w;
        if (rel >= 0 && rel <= 1) {
          return T - Math.sin(rel * Math.PI) * d.h * 1.35;
        }
      }
      return T;
    }

    function _boxOtto() {
      var yBase = S.yTerreno - S.ySalto;
      return { x: H2_CONFIG.OTTO_X + 3, y: yBase - OTTO_H + 4, w: OTTO_W - 6, h: OTTO_H - 4 };
    }

    /* ---------------- input: UN SOLO GESTO (tap = salto) ---------------- */
    function _premi(e) {
      if (e && e.preventDefault) e.preventDefault();
      if (window.H2_AUDIO && window.H2_AUDIO.avvia) { try { window.H2_AUDIO.avvia(); } catch (err) {} }
      _musicaInizio();                       /* rev.E.1: tema "prato" dal primo tocco */
      if (S.finita) return;
      S.premuto = true;
      if (!S.inAria) {
        S.inAria = true;
        S.vy = -H2_CONFIG.SALTO_V0;
        S.salti++;
        S.squash = 0.78;
        _sfx("salto");
      }
    }
    function _rilascia() {
      S.premuto = false;
      if (S.inAria && S.vy < 0) S.vy *= H2_CONFIG.TAGLIO_RILASCIO;
    }
    canvas.addEventListener("pointerdown", _premi);
    window.addEventListener("pointerup", _rilascia);
    window.addEventListener("keydown", function (e) {
      if (e.code === "KeyH" && window.H2_AUDIO && window.H2_AUDIO.toggleMute) { window.H2_AUDIO.toggleMute(); return; }
      if (e.code === "Space" || e.code === "ArrowUp") { if (!e.repeat) _premi(e); }
    });
    window.addEventListener("keyup", function (e) {
      if (e.code === "Space" || e.code === "ArrowUp") _rilascia();
    });

    /* -------------------------- particelle -------------------------------- */
    function _spawnPolvere(n, x, y) {
      for (var i = 0; i < n; i++) {
        S.polvere.push({
          x: x + (Math.random() * 14 - 7),
          y: y - Math.random() * 4,
          vx: -30 - Math.random() * 40,
          vy: -20 - Math.random() * 30,
          r: 2 + Math.random() * 3,
          vita: 0.5 + Math.random() * 0.3
        });
      }
    }
    function _spawnScintille(x, y) {
      for (var i = 0; i < 6; i++) {
        S.scintille.push({
          x: x, y: y,
          vx: (Math.random() - 0.5) * 120,
          vy: -40 - Math.random() * 80,
          r: 1.5 + Math.random() * 2,
          vita: 0.35 + Math.random() * 0.2
        });
      }
    }
    function _spawnConfetti() {
      var colori = ["#c94f39", "#d8a24a", "#5d7a4a", "#5a6b8a", "#8a6b8a"];
      for (var i = 0; i < 60; i++) {
        S.confetti.push({
          x: Math.random() * H2_CONFIG.LARGHEZZA,
          y: -10 - Math.random() * 160,
          vx: (Math.random() - 0.5) * 30,
          vy: 60 + Math.random() * 90,
          r: 2 + Math.random() * 3,
          rot: Math.random() * 6,
          colore: colori[Math.floor(Math.random() * colori.length)]
        });
      }
    }

    /* -------------------------- fine run ---------------------------------- */
    var CAUSE = {
      albero:       "finito dritto contro un albero (pessimo parkour)",
      alberoDoppio: "il bosco era doppio: figuraccia doppia",
      alberoTriplo: "triplo tronco, tripla figuraccia",
      cactus:       "inchiodato da un cactus",
      cactusDoppio: "inchiodato da un cactus doppio",
      cactusTriplo: "spalmato su un cactus triplo",
      uccelloBasso: "beccato dall'uccello basso (saltava!)",
      uccelloAlto:  "volato contro l'uccello alto (non si saltava!)",
      sasso:        "sasso rotolante: punto ai sassi",
      avvoltoio:    "l'avvoltoio non scherzava (saltava!)",
      spirale:      "risucchiato da un turbine di sabbia",
      fossato:      "dritto nel fossato: il salto corto si paga",
      crepa:        "inghiottito da una crepa del deserto"
    };

    function _chiudi(risolto) {
      if (S.finita) return;
      S.finita = true;
      if (risolto) { _spawnConfetti(); _sfx("traguardo"); _fx("pulse", 1.04, 320); }
      else { _sfx("morte"); _fx("flash", 0.12, 160); _fx("shake", 3); }
      if (window.H2_AUDIO && window.H2_AUDIO.ferma) {
        setTimeout(function () { try { window.H2_AUDIO.ferma(); } catch (e) {} }, 2500);
      }
      var distanza = Math.round(S.metro);
      var punti = Math.min(50, Math.round(distanza / H2_CONFIG.TRAGUARDO_M * 50)) +
                  Math.min(30, S.ostacoli_superati * 2) +
                  (risolto ? 10 : 0) +
                  Math.min(H2_CONFIG.MONETA_PUNTI_MAX, S.monetine);
      var dettaglio = risolto
        ? distanza + " m, " + S.ostacoli_superati + " ostacoli, " + S.monetine + " monetine, arrivo"
        : distanza + " m, " + S.causa;
      fine({
        risolto: risolto,
        punti: punti,
        dettaglio: dettaglio,
        extra: {
          distanza_m: distanza,
          salti: S.salti,
          ostacoli_superati: S.ostacoli_superati,
          monetine: S.monetine,
          causa: risolto ? "" : S.causa,
          tempo_s: Math.round(S.tempo * 10) / 10
        }
      });
    }

    /* --------------------------- aggiornamento ---------------------------- */
    function _update(dt) {
      S.tempo += dt;
      S.metro += _velocitaMS(S.metro) * dt;

      S.yTerreno = _quotaTerreno();

      if (S.inAria) {
        var g = (S.premuto && S.vy < 0) ? H2_CONFIG.GRAVITA_HOLD : H2_CONFIG.GRAVITA;
        S.vy += g * dt;
        S.ySalto += -S.vy * dt;
        if (S.ySalto <= 0) {
          var inBuca = _dentroBuca();
          if (inBuca) {
            S.causa = CAUSE[inBuca.tipo];
            S.inAria = false;
            _chiudi(false);
            return;
          }
          S.ySalto = 0; S.vy = 0; S.inAria = false;
          S.squash = 1.25;
          _spawnPolvere(6, H2_CONFIG.OTTO_X + 10, S.yTerreno);
          _sfx("atterraggio");
          _fx("ripple", H2_CONFIG.OTTO_X + 10, S.yTerreno, "#E8D9B0");
        }
      } else {
        var buca = _dentroBuca();
        if (buca) {
          S.causa = CAUSE[buca.tipo];
          _chiudi(false);
          return;
        }
      }
      S.squash += (1 - S.squash) * Math.min(1, dt * 10);

      if (!S.inAria) {
        S.polvereTimer -= dt;
        if (S.polvereTimer <= 0) {
          S.polvereTimer = 0.18;
          _spawnPolvere(1, H2_CONFIG.OTTO_X + 2, S.yTerreno);
        }
      }
      var i;
      for (i = S.polvere.length - 1; i >= 0; i--) {
        var p = S.polvere[i];
        p.vita -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 60 * dt;
        if (p.vita <= 0) S.polvere.splice(i, 1);
      }
      for (i = S.scintille.length - 1; i >= 0; i--) {
        var sp = S.scintille[i];
        sp.vita -= dt; sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.vy += 300 * dt;
        if (sp.vita <= 0) S.scintille.splice(i, 1);
      }
      for (i = S.anelli.length - 1; i >= 0; i--) {
        var an = S.anelli[i];
        an.vita -= dt; an.r += 70 * dt;
        if (an.vita <= 0) S.anelli.splice(i, 1);
      }
      for (i = S.confetti.length - 1; i >= 0; i--) {
        var cf = S.confetti[i];
        cf.y += cf.vy * dt; cf.x += cf.vx * dt; cf.rot += dt * 6;
        if (cf.y > H2_CONFIG.ALTEZZA + 20) S.confetti.splice(i, 1);
      }

      S.blinkTimer -= dt;
      if (S.blinkTimer <= 0) { S.blink = 0.15; S.blinkTimer = 2 + Math.random() * 3; }
      if (S.blink > 0) S.blink -= dt;

      if (S.stormo) {
        S.stormo.x -= S.stormo.vx * dt;
        if (S.stormo.x < -120) S.stormo = null;
      } else {
        S.stormoTimer -= dt;
        if (S.stormoTimer <= 0) {
          S.stormoTimer = 9 + Math.random() * 7;
          S.stormo = {
            x: H2_CONFIG.LARGHEZZA + 100,
            y: 60 + Math.random() * 70,
            vx: 45 + Math.random() * 25,
            n: 3 + Math.floor(Math.random() * 3),
            fase: Math.random() * 6
          };
        }
      }

      if (!S.desertoAnnunciato && S.metro >= H2_CONFIG.ZONA_DESERTO_M) {
        S.desertoAnnunciato = true;
        S.bannerMs = H2_CONFIG.DURATA_BANNER_MS / 1000;
        if (window.H2_AUDIO && window.H2_AUDIO.zona) window.H2_AUDIO.zona("deserto");
        _sfx("campanella");                    /* rev.E.1: al posto di bannerZona() */
        _fx("ripple", H2_CONFIG.LARGHEZZA / 2, 120, "#FFE08A");
        _fx("pulse", 1.02, 200);
        _fx("flash", 0.05, 300);
      }
      if (S.bannerMs > 0) S.bannerMs -= dt;

      if (S.metro > 2200 && !S._ticTac) {
        S._ticTac = true;
        _sfx("campanella");                    /* rev.E.1: ultimi 400 m, al posto di fine() */
        _fx("ripple", H2_CONFIG.LARGHEZZA / 2, 120, "#FFE08A");
        _fx("pulse", 1.02, 200);
      }

      if (S.metro >= H2_CONFIG.TRAGUARDO_M) { _chiudi(true); return; }

      while (S.iDa < tracciato.length) {
        var o0 = tracciato[S.iDa];
        if (o0.largo > 0) {
          var xb = _h2X(o0, S) + o0.largo * H2_CONFIG.PXm;
          if (xb < H2_CONFIG.OTTO_X - 6) { S.ostacoli_superati++; S.iDa++; }
          else break;
        } else {
          var b0 = _h2Box(o0, _h2X(o0, S));
          if (b0.x + b0.w < H2_CONFIG.OTTO_X - 6) { S.ostacoli_superati++; S.iDa++; }
          else break;
        }
      }

      /* RACCOLTA MONETE */
      while (S.iMoneta < monete.length && monete[S.iMoneta].metro < S.metro - 6) {
        S.iMoneta++;
      }
      var otto = _boxOtto();
      for (var mi = S.iMoneta; mi < monete.length; mi++) {
        var mo = monete[mi];
        var dxm = mo.metro - S.metro;
        if (dxm * H2_CONFIG.PXm > 60) break;
        if (mo.presa) continue;
        var mx = H2_CONFIG.OTTO_X + dxm * H2_CONFIG.PXm + 17;
        var my = S.yTerreno - mo.y;
        var rr = H2_CONFIG.MONETA_R + 4;
        if (mx > otto.x - rr && mx < otto.x + otto.w + rr &&
            my > otto.y - rr && my < otto.y + otto.h + rr) {
          mo.presa = true;
          S.monetine++;
          _spawnScintille(mx, my);
          S.anelli.push({ x: mx, y: my, r: 6, vita: 0.22 });   /* rev.E */
          _sfx("monetina");
          _fx("ripple", mx, my, "#ffd166");
        }
      }

      /* collisioni */
      for (var j = S.iDa; j < tracciato.length; j++) {
        var o = tracciato[j];
        var x = _h2X(o, S);
        if (x > H2_CONFIG.LARGHEZZA + 80) break;
        if (o.largo > 0) continue;
        var b = _h2Box(o, x);
        if (b.morbido) continue;
        if (_sovrappone(b, otto)) {
          S.causa = CAUSE[o.tipo] || "inciampato";
          _chiudi(false);
          return;
        }
      }
    }

    function _dentroBuca() {
      var xOtto = H2_CONFIG.OTTO_X + 17;
      for (var j = S.iDa; j < tracciato.length; j++) {
        var o = tracciato[j];
        var x = _h2X(o, S);
        if (x > H2_CONFIG.LARGHEZZA) break;
        if (!(o.tipo in _BUCA)) continue;
        var wpx = o.largo * H2_CONFIG.PXm;
        if (xOtto > x + 2 && xOtto < x + wpx - 2) return o;
      }
      return null;
    }

    /* ----------------------------- disegno -------------------------------- */
    function _fattoreDeserto() {
      return _clamp((S.metro - (H2_CONFIG.ZONA_DESERTO_M - H2_CONFIG.FADE_M / 2)) /
                    H2_CONFIG.FADE_M, 0, 1);
    }

    function _disegnaSfondo() {
      var T = H2_CONFIG.TERRENO_Y, L = H2_CONFIG.LARGHEZZA, A = H2_CONFIG.ALTEZZA;
      var f = _fattoreDeserto();
      var cieloTop   = _col([150, 196, 226], [246, 216, 168], f);
      var cieloBot   = _col([214, 236, 246], [255, 240, 206], f);
      var terra      = _col([112, 128, 84],  [190, 155, 100], f);
      var terraScura = _col([86, 100, 64],   [156, 124, 78],  f);
      var collina    = _col([134, 148, 108], [200, 172, 122], f);
      var foschia    = _col([168, 188, 198], [216, 196, 158], f);

      /* cielo in gradiente: profondo in alto, chiaro all'orizzonte */
      var gs = ctx.createLinearGradient(0, 0, 0, T);
      gs.addColorStop(0, cieloTop);
      gs.addColorStop(1, cieloBot);
      ctx.fillStyle = gs;
      ctx.fillRect(0, 0, L, T);

      /* sole con alone a due raggi */
      var sx = 264, sy = 58;
      var halo = ctx.createRadialGradient(sx, sy, 6, sx, sy, 54);
      halo.addColorStop(0, "rgba(255,246,214,0.55)");
      halo.addColorStop(1, "rgba(255,246,214,0)");
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(sx, sy, 54, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(255,250,232,0.95)";
      ctx.beginPath(); ctx.arc(sx, sy, 15, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.beginPath(); ctx.arc(sx - 4, sy - 4, 6, 0, Math.PI * 2); ctx.fill();

      /* nuvole a due strati */
      for (var n = 0; n < 3; n++) {
        var nx = ((L + 200) - (S.metro * (2 + n) % (L + 200))) % (L + 200) - 100;
        var ny = 80 + n * 42 + (n % 2) * 14;
        ctx.fillStyle = "rgba(255,255,255,0.72)";
        ctx.beginPath(); ctx.ellipse(nx, ny, 26 + n * 5, 6.5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.30)";
        ctx.beginPath(); ctx.ellipse(nx, ny + 5, 30 + n * 5, 5, 0, 0, Math.PI * 2); ctx.fill();
      }

      for (var h = 1; h >= 0; h--) {
        ctx.fillStyle = h === 1 ? foschia : collina;
        var offset = (S.metro * H2_CONFIG.PXm * (0.2 + h * 0.15)) % 160;
        ctx.beginPath();
        ctx.moveTo(0, T);
        for (var px = -offset; px < L + 40; px += 40) {
          ctx.quadraticCurveTo(px + 20, T - 42 - h * 26, px + 40, T);
        }
        ctx.lineTo(L, T); ctx.closePath(); ctx.fill();
      }

      /* terreno in gradiente */
      var gt = ctx.createLinearGradient(0, T, 0, A);
      gt.addColorStop(0, terra);
      gt.addColorStop(1, terraScura);
      ctx.fillStyle = gt;
      ctx.fillRect(0, T, L, A - T);

      /* cresta luminosa del terreno (erba o sabbia) */
      ctx.fillStyle = f < 0.5 ? "rgba(196,232,150,0.55)" : "rgba(255,236,190,0.55)";
      ctx.fillRect(0, T, L, 2);
      ctx.fillStyle = "rgba(0,0,0,0.16)";
      ctx.fillRect(0, T + 2, L, 2);

      if (f < 1) {
        ctx.strokeStyle = "rgba(72,92,52," + (1 - f) + ")"; ctx.lineWidth = 2;
        for (var k = 0; k < 12; k++) {
          var gx = (k * 67 - (S.metro * H2_CONFIG.PXm * 0.9) % 67 + 67) %
                   (L + 67) - 20;
          ctx.beginPath(); ctx.moveTo(gx, T + 12); ctx.lineTo(gx + 3, T + 4); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(gx + 6, T + 10); ctx.lineTo(gx + 8, T + 4); ctx.stroke();
        }
      }
      if (f > 0) {
        ctx.fillStyle = "rgba(120,98,76," + f + ")";
        for (var s = 0; s < 8; s++) {
          var px2 = (s * 89 - (S.metro * H2_CONFIG.PXm * 0.9) % 89 + 89) %
                    (L + 89) - 15;
          ctx.beginPath(); ctx.arc(px2, T + 18 + (s % 2) * 8, 3, 0, Math.PI * 2); ctx.fill();
        }
      }

      /* vignetta leggerissima: chiude la scena senza scurire i colori */
      var vg = ctx.createRadialGradient(L / 2, T * 0.55, 130, L / 2, T * 0.55, 330);
      vg.addColorStop(0, "rgba(0,0,0,0)");
      vg.addColorStop(1, "rgba(20,16,10,0.20)");
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, L, A);
    }

    function _disegnaStormo() {
      if (!S.stormo) return;
      ctx.strokeStyle = "rgba(58,62,66,0.5)";
      ctx.lineWidth = 2;
      for (var i = 0; i < S.stormo.n; i++) {
        var bx = S.stormo.x - i * 16;
        var by = S.stormo.y + Math.sin(S.stormo.fase + i) * 6;
        var fl = Math.sin(S.tempo * 10 + i * 1.7) * 4;
        ctx.beginPath();
        ctx.moveTo(bx - 6, by + fl);
        ctx.quadraticCurveTo(bx, by - 2 - fl, bx + 6, by + fl);
        ctx.stroke();
      }
    }

    function _disegnaMonete() {
      var R = H2_CONFIG.MONETA_R;
      for (var mi = S.iMoneta; mi < monete.length; mi++) {
        var mo = monete[mi];
        var dxm = mo.metro - S.metro;
        var mx = H2_CONFIG.OTTO_X + dxm * H2_CONFIG.PXm + 17;
        if (mx < -20) continue;
        if (mx > H2_CONFIG.LARGHEZZA + 40) break;
        if (mo.presa) continue;
        var my = S.yTerreno - mo.y + Math.sin(S.tempo * 3 + mo.metro) * 3;
        var gira = Math.cos(S.tempo * 5 + mo.metro * 0.7);
        var wob = Math.abs(gira) * 0.85 + 0.15;

        /* alone morbido */
        var al = ctx.createRadialGradient(mx, my, 2, mx, my, R + 8);
        al.addColorStop(0, "rgba(255,225,140,0.45)");
        al.addColorStop(1, "rgba(255,225,140,0)");
        ctx.fillStyle = al;
        ctx.beginPath(); ctx.arc(mx, my, R + 8, 0, Math.PI * 2); ctx.fill();

        /* corpo con gradiente metallico */
        var mg = ctx.createLinearGradient(mx - R, my - R, mx + R, my + R);
        mg.addColorStop(0, "#fff0b0");
        mg.addColorStop(0.45, "#dcae3e");
        mg.addColorStop(1, "#9c7416");
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.ellipse(mx, my, R * wob, R, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#a37c1e"; ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(mx, my, R * wob, R, 0, 0, Math.PI * 2);
        ctx.stroke();
        if (wob > 0.6) {
          ctx.strokeStyle = "#a37c1e"; ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(mx - R * 0.35 * wob, my - R * 0.4);
          ctx.lineTo(mx + R * 0.35 * wob, my - R * 0.4);
          ctx.moveTo(mx, my - R * 0.4); ctx.lineTo(mx, my + R * 0.45);
          ctx.stroke();
        }
      }
    }

    function _disegnaOstacoli() {
      for (var i = S.iDa; i < tracciato.length; i++) {
        var o = tracciato[i];
        if (o.largo > 0) {
          _disegnaBuca(ctx, o, S, o.tipo === "crepa");
          continue;
        }
        var x = _h2X(o, S);
        if (x > H2_CONFIG.LARGHEZZA + 80) break;
        if (o.tipo === "dossetto" || o.tipo === "duna") {
          _disegnaDosso(ctx, o, S, o.tipo === "duna");
        }
        else if (o.tipo === "uccelloBasso" || o.tipo === "uccelloAlto") _disegnaUccello(ctx, x, o, S);
        else if (o.tipo === "avvoltoio") _disegnaAvvoltoio(ctx, x, o, S);
        else if (o.tipo === "spirale")   _disegnaSpirale(ctx, x, o, S);
        else if (o.tipo === "sasso")     _disegnaSasso(ctx, x, o, S);
        else if (o.tipo.indexOf("albero") === 0) _disegnaAlbero(ctx, x, o, S);
        else _disegnaCactus(ctx, x, o);
      }
      var xf = H2_CONFIG.OTTO_X + (H2_CONFIG.TRAGUARDO_M - S.metro) * H2_CONFIG.PXm;
      if (xf > -40 && xf < H2_CONFIG.LARGHEZZA + 40) {
        var T = H2_CONFIG.TERRENO_Y;
        ctx.fillStyle = "#4a4a4a";
        ctx.fillRect(xf, T - 70, 4, 70);
        for (var qy = 0; qy < 4; qy++) {
          for (var qx = 0; qx < 4; qx++) {
            ctx.fillStyle = ((qy + qx) % 2 === 0) ? "#e8e4d8" : "#2a2a2a";
            ctx.fillRect(xf + 4 + qx * 8, T - 70 + qy * 8, 8, 8);
          }
        }
      }
    }

    function _disegnaPolvere() {
      for (var i = 0; i < S.polvere.length; i++) {
        var p = S.polvere[i];
        ctx.fillStyle = "rgba(150,142,128," + Math.max(0, p.vita) + ")";
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      }
    }

    function _disegnaScintille() {
      for (var i = 0; i < S.scintille.length; i++) {
        var s = S.scintille[i];
        ctx.fillStyle = "rgba(220,174,62," + Math.max(0, s.vita * 2.5) + ")";
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
      }
      for (var k = 0; k < S.anelli.length; k++) {
        var a = S.anelli[k];
        ctx.globalAlpha = Math.max(0, Math.min(1, a.vita / 0.22));
        ctx.strokeStyle = "#ffd166";
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    function _disegnaConfetti() {
      for (var i = 0; i < S.confetti.length; i++) {
        var c = S.confetti[i];
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.rot);
        ctx.fillStyle = c.colore;
        ctx.fillRect(-c.r, -c.r / 2, c.r * 2, c.r);
        ctx.restore();
      }
    }

    function _disegnaOtto() {
      var yTerra = S.yTerreno - S.ySalto;
      var sq = S.squash;
      var hCorpo = 34 / sq, wCorpo = 20 * sq;
      var grigio = "#8a94a2", scuro = "#6e7682", interno = "#b9bec6";
      var cx = H2_CONFIG.OTTO_X + 17;

      var sc = 1 - _clamp(S.ySalto / 220, 0, 0.55);
      ctx.fillStyle = "rgba(0,0,0,0.20)";
      ctx.beginPath();
      ctx.ellipse(cx, S.yTerreno + 4, 22 * sc, 5 * sc, 0, 0, Math.PI * 2);
      ctx.fill();

      var fase = S.inAria ? 0 : Math.sin(S.metro * 3) * 7;
      var ySpalla = yTerra - hCorpo + 6;
      ctx.fillStyle = scuro;
      var g1 = S.inAria ? -fase : Math.max(0, fase);
      var g2 = S.inAria ? fase : Math.max(0, -fase);
      ctx.fillRect(cx - 15, ySpalla, 7, (yTerra - ySpalla) - g1);
      ctx.fillRect(cx - 4,  ySpalla, 7, (yTerra - ySpalla) - g2);
      ctx.fillRect(cx + 6,  ySpalla, 7, (yTerra - ySpalla) - g1);
      ctx.fillRect(cx + 8,  ySpalla, 7, (yTerra - ySpalla) - g2);
      ctx.fillStyle = "#d8d8d4";
      ctx.fillRect(cx - 15, yTerra - g1 - 2, 7, 2);
      ctx.fillRect(cx + 6, yTerra - g1 - 2, 7, 2);

      ctx.fillStyle = grigio;
      ctx.beginPath();
      ctx.ellipse(cx, yTerra - hCorpo / 2 - 10, wCorpo, hCorpo / 2 + 2, 0, 0, Math.PI * 2);
      ctx.fill();

      var batt = Math.sin(S.tempo * 9) * (S.inAria ? 8 : 3);
      ctx.fillStyle = scuro;
      ctx.beginPath();
      ctx.ellipse(cx - 4, yTerra - hCorpo - 12 + batt * 0.3, 13, 15, -0.3 + batt * 0.02, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = interno;
      ctx.beginPath();
      ctx.ellipse(cx - 5, yTerra - hCorpo - 12 + batt * 0.3, 8, 10, -0.3 + batt * 0.02, 0, Math.PI * 2);
      ctx.fill();

      var yTesta = yTerra - hCorpo - 8;
      ctx.fillStyle = grigio;
      ctx.beginPath();
      ctx.ellipse(cx + 12, yTesta, 13, 12, 0, 0, Math.PI * 2);
      ctx.fill();

      var onda = Math.sin(S.metro * 2) * 4;
      ctx.strokeStyle = grigio;
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cx + 22, yTesta + 4);
      ctx.quadraticCurveTo(cx + 32, yTesta + 10 + onda, cx + 30, yTesta + 22 + onda);
      ctx.stroke();
      ctx.fillStyle = scuro;
      ctx.beginPath(); ctx.arc(cx + 30, yTesta + 22 + onda, 3.5, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = "#f0ede6";
      ctx.beginPath(); ctx.arc(cx + 15, yTesta - 3, 4.2, 0, Math.PI * 2); ctx.fill();
      if (S.blink > 0) {
        ctx.strokeStyle = "#222"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(cx + 11, yTesta - 3); ctx.lineTo(cx + 19, yTesta - 3); ctx.stroke();
      } else {
        ctx.fillStyle = "#222";
        ctx.beginPath(); ctx.arc(cx + 16, yTesta - 3, 2.2, 0, Math.PI * 2); ctx.fill();
      }

      ctx.fillStyle = "#ded8c8";
      ctx.beginPath();
      ctx.moveTo(cx + 22, yTesta + 8);
      ctx.quadraticCurveTo(cx + 25, yTesta + 12, cx + 21, yTesta + 14);
      ctx.quadraticCurveTo(cx + 20, yTesta + 11, cx + 22, yTesta + 8);
      ctx.fill();
    }

    /* HUD unica CYS_HUD: fascia 22 px (metri | monetine) */
    function _disegnaHUD() {
      if (window.CYS_HUD) {
        var z = CYS_HUD.fascia(ctx, H2_CONFIG.LARGHEZZA);
        CYS_HUD.voce(ctx, z.xo, z.y, "metri", Math.round(S.metro) + " / " + H2_CONFIG.TRAGUARDO_M);
        var mo = Math.min(H2_CONFIG.MONETA_PUNTI_MAX, S.monetine);
        CYS_HUD.centro(ctx, z.xc, z.y, "\u25CF " + S.monetine + " (+" + mo + ")");
        if (window.H2_AUDIO && typeof window.H2_AUDIO.eMuto === "function") {
          CYS_HUD.nota(ctx, 8, H2_CONFIG.ALTEZZA - 10,
            window.H2_AUDIO.eMuto() ? "[H] audio OFF" : "[H] audio ON", "left");
        }
      }

      if (S.bannerMs > 0) {
        var alpha = Math.min(1, S.bannerMs / 0.5);
        ctx.fillStyle = "rgba(96,66,28," + (alpha * 0.85) + ")";
        ctx.fillRect(0, 200, H2_CONFIG.LARGHEZZA, 56);
        ctx.fillStyle = "rgba(245,240,225," + alpha + ")";
        var font = (window.CYS_HUD ? window.CYS_HUD.FONT : "'Segoe UI', sans-serif");
        ctx.font = "bold 24px " + font;
        ctx.textAlign = "center";
        ctx.fillText("DESERTO", H2_CONFIG.LARGHEZZA / 2, 236);
        ctx.textAlign = "left";
      }
    }

    function _disegnaOverlay(risolto) {
      var font = (window.CYS_HUD ? window.CYS_HUD.FONT : "'Segoe UI', sans-serif");
      ctx.fillStyle = "rgba(18,18,24,0.72)";
      ctx.fillRect(0, 0, H2_CONFIG.LARGHEZZA, H2_CONFIG.ALTEZZA);
      ctx.textAlign = "center";
      ctx.fillStyle = "#f0ede6";
      ctx.font = "bold 22px " + font;
      ctx.fillText(risolto ? "TRAGUARDO TAGLIATO" : "RITORNO A CASA",
                   H2_CONFIG.LARGHEZZA / 2, 200);
      ctx.font = "15px " + font;
      ctx.fillStyle = "#dcae3e";
      var causa = risolto
        ? Math.round(S.metro) + " m in " + Math.round(S.tempo) + " s \u2014 \u25CF " + S.monetine
        : S.causa + " a " + Math.round(S.metro) + " m";
      ctx.fillText(causa, H2_CONFIG.LARGHEZZA / 2, 230);
      ctx.font = "26px " + font;
      ctx.fillText(risolto ? "\uD83D\uDC18\uD83C\uDFC6" : "\uD83D\uDC18",
                   H2_CONFIG.LARGHEZZA / 2, 290);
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
      _disegnaStormo();
      _disegnaMonete();
      _disegnaOstacoli();
      _disegnaOtto();
      _disegnaPolvere();
      _disegnaScintille();
      _disegnaHUD();
      if (S.finita) { _disegnaConfetti(); _disegnaOverlay(S.metro >= H2_CONFIG.TRAGUARDO_M); return; }

      _rafId = requestAnimationFrame(_frame);
    }

    _rafId = requestAnimationFrame(_frame);
  }

  /* --------------------- dati del tracciato per giochi.js ---------------- */
  window.H2_infoTracciato = function (seed) {
    var t = _generaTracciato((seed >>> 0));
    return { nOstacoli: Math.max(1, t.length), traguardoM: H2_CONFIG.TRAGUARDO_M };
  };

  window.H2_CONFIG = H2_CONFIG;
  window.avviaHurdles = _avvia;

})();
