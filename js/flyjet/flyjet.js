"use strict";
/* ============================================================================
   CallYourShot — js/flyjet/flyjet.js
   M4.1 v1.1 — Fly Jet (versione FACILE)
   ----------------------------------------------------------------------------
   TUNING v1.1 (dopo collaudo: "molto difficile, con 5 vite non si finisce"):
   - 3 vite iniziali (era 2), invulnerabilita' 2,0 s dopo un colpo (era 1,6)
   - respawn a mezz'aria dopo lo schianto al suolo (niente vite perse a raffica)
   - hitbox ridotta a 9 px (era 11): si sfiorano piu' facilmente gli ostacoli
   - traguardo a 1500 m (era 2000): run da ~80-100 s
   - scorrimento piu' dolce: 165 -> 250 px/s (era 200 -> 360)
   - ostacoli piu' corti e piu' distanziati; missili piu' lenti e rari
   - primi ~55 m senza ostacoli (partenza morbida)
   ----------------------------------------------------------------------------
   CONTRATTO:
     window.avviaFlyJet(seed, fine [, contenitore])
       fine -> { risolto, punti 0-100, dettaglio,
                 extra: { distanza_m, monete, ostacoli_superati,
                          durata_s, vite_perse, causa } }
   CONTROLLI:
     - tieni premuto (dito/mouse) in qualsiasi punto del campo: spinta;
       lasci: gravita'. In alternativa barra spaziatrice / frecce.
     - H: audio on/off
   FINE RUN: 3 vite esaurite ("incidente"), 1500 m ("traguardo"),
     oppure 300 s ("tempo scaduto").
   PUNTI (max 100): distanza/1500 x50 + monete x0.5 (max 20)
     + ostacoli superati/30 x15 + traguardo 15.
   CAMPO: deterministico dal seed del giorno (stesso percorso per tutti).
   ============================================================================ */
(function () {

  var FJ_CONFIG = {
    LARGHEZZA: 320, ALTEZZA: 480,
    GIOCATORE_X: 76,              /* x fissa del pilota sullo schermo */
    GRAVITA: 850,                 /* px/s^2 verso il basso */
    SPINTA: 1850,                 /* px/s^2 verso l'alto (tenendo premuto) */
    VY_MAX: 400,                  /* velocita' verticale massima */
    PX_PER_M: 12,                 /* 12 px = 1 m */
    DISTANZA_TRAGUARDO_M: 1500,   /* era 2000 */
    VEL_BASE: 165, VEL_MAX: 250,  /* scorrimento piu' dolce (era 200 -> 360) */
    VITE_INIZIALI: 3,             /* era 2 */
    TETTO_TEMPO_S: 300,
    INVULNERABILE_S: 2.0,         /* era 1,6 */
    RAGGIO_COLLISIONE: 9,         /* era 11: hitbox piu' permissiva */
    PRIMI_METRI_GENTILI: 55,      /* nessun ostacolo nei primi 55 m */
    Punti: { distanza: 50, monete_per: 0.5, monete_max: 20,
             ostacoli_rif: 30, ostacoli: 15, traguardo: 15 }
  };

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

  /* ------------------------------ il gioco -------------------------------- */

  function _avvia(seed, fine, contenitore) {

    contenitore = contenitore ||
                  document.querySelector("#cornice-flyjet") ||
                  document.querySelector('[data-slot="flyjet"]') ||
                  document.getElementById("cornice-gioco") ||
                  document.body;
    if (typeof fine !== "function") {
      throw new Error("[Fly Jet] manca la callback fine(runEnd)");
    }

    /* Cornice dimensionata PRIMA del canvas (stessa cura degli altri giochi). */
    contenitore.style.width = "100%";
    contenitore.style.maxWidth = "380px";
    contenitore.style.margin = "0 auto";
    var largh = Math.min(contenitore.clientWidth || 380, 380);
    var alt = Math.min(Math.round(largh * FJ_CONFIG.ALTEZZA / FJ_CONFIG.LARGHEZZA),
                       Math.round(window.innerHeight * 0.85));
    var larghezzaFinale = Math.round(alt * FJ_CONFIG.LARGHEZZA / FJ_CONFIG.ALTEZZA);
    var canvas = document.createElement("canvas");
    canvas.id = "flyjet-canvas";
    canvas.width = FJ_CONFIG.LARGHEZZA;
    canvas.height = FJ_CONFIG.ALTEZZA;
    canvas.style.width = larghezzaFinale + "px";
    canvas.style.height = alt + "px";
    canvas.style.display = "block";
    canvas.style.margin = "0 auto";
    canvas.style.touchAction = "none";
    canvas.style.background = "#141126";
    canvas.style.borderRadius = "12px";
    contenitore.innerHTML = "";
    contenitore.appendChild(canvas);

    var ctx = canvas.getContext("2d");
    var W = FJ_CONFIG.LARGHEZZA, H = FJ_CONFIG.ALTEZZA;
    var PX = FJ_CONFIG.GIOCATORE_X;
    var SUOLO_Y = H - 46;              /* superficie del suolo */
    var TETTO_Y = 26;                  /* limite alto (sotto la HUD) */
    var RAGGIO = FJ_CONFIG.RAGGIO_COLLISIONE;

    var seedN = (typeof seed === "number") ? seed : 42;
    var gen = {
      rng: _mulberry32(((seedN >>> 0) ^ 0xF1E7A2) >>> 0),
      prossimoX: FJ_CONFIG.PRIMI_METRI_GENTILI * FJ_CONFIG.PX_PER_M + 320,
      moneteX: 260
    };

    var ostacoli = [];   /* {tipo:"zapper"|"barra"|"missile", x, y, w, h, vx} */
    var monete = [];     /* {x, y} */

    var S = {
      tempo: 0,
      distanzaPx: 0,
      y: H * 0.45,
      vy: 0,
      spinta: false,
      vite: FJ_CONFIG.VITE_INIZIALI,
      vitePerse: 0,
      monetePrese: 0,
      ostacoliSuperati: 0,
      invuln: 0,
      flashDanno: 0,
      iniziata: false,
      finita: false,
      esito: "",
      vel: FJ_CONFIG.VEL_BASE,
      particelle: [],
      etichette: []
    };

    /* ------------------------------ audio --------------------------------- */

    function _sfx(nome) {
      if (window.H2_AUDIO && typeof window.H2_AUDIO[nome] === "function") {
        try { window.H2_AUDIO[nome](); } catch (e) { /* audio non critico */ }
      }
    }

    /* --------------------------- generazione ----------------------------- */

    function _ostacoloVicino(cx, cy) {
      for (var i = 0; i < ostacoli.length; i++) {
        var o = ostacoli[i];
        if (cx > o.x - 10 && cx < o.x + o.w + 10 && cy > o.y - 10 && cy < o.y + o.h + 10) return true;
      }
      return false;
    }

    function _generaOstacoliFinoA(limiteX) {
      while (gen.prossimoX < limiteX) {
        var dm = gen.prossimoX / FJ_CONFIG.PX_PER_M;
        var diff = Math.min(1, dm / FJ_CONFIG.DISTANZA_TRAGUARDO_M);
        var x = gen.prossimoX;
        var r = gen.rng();
        if (r < 0.34) {
          /* scarica elettrica appesa al soffitto: piu' corta di prima */
          var L1 = 55 + gen.rng() * (45 + diff * 50);
          ostacoli.push({ tipo: "zapper", x: x, y: TETTO_Y, w: 12, h: L1, vx: 0 });
        } else if (r < 0.68) {
          /* scarica elettrica che sale dal suolo */
          var L2 = 55 + gen.rng() * (45 + diff * 50);
          ostacoli.push({ tipo: "zapper", x: x, y: SUOLO_Y - L2, w: 12, h: L2, vx: 0 });
        } else if (r < 0.90) {
          /* sbarra orizzontale fluttuante: piu' stretta */
          var yy = 130 + gen.rng() * (SUOLO_Y - 220);
          ostacoli.push({ tipo: "barra", x: x, y: yy, w: 50 + gen.rng() * 28, h: 12, vx: 0 });
        } else {
          /* missile: raro (10%) e piu' lento */
          var ym = 110 + gen.rng() * (SUOLO_Y - 200);
          ostacoli.push({ tipo: "missile", x: x + 240, y: ym, w: 30, h: 12,
                          vx: -(35 + 45 * diff) });
        }
        /* respiro: 320 px di base (era 235), si stringe poco col crescere */
        var gap = 320 - diff * 60 + gen.rng() * 140;
        gen.prossimoX += gap;
      }
    }

    function _generaMoneteFinoA(limiteX) {
      while (gen.moneteX < limiteX) {
        if (gen.rng() < 0.78) {
          var n = 3 + Math.floor(gen.rng() * 4);
          var baseY = 100 + gen.rng() * (SUOLO_Y - 220);
          var arco = gen.rng() < 0.5;
          for (var i = 0; i < n; i++) {
            var cx = gen.moneteX + i * 26;
            var cy = arco ? baseY - Math.sin((i / Math.max(1, n - 1)) * Math.PI) * 55 : baseY;
            cy = _clamp(cy, 70, SUOLO_Y - 34);
            if (!_ostacoloVicino(cx, cy)) monete.push({ x: cx, y: cy });
          }
        }
        gen.moneteX += 170 + gen.rng() * 150;
      }
    }

    /* ----------------------------- input ---------------------------------- */

    function _premi() {
      if (S.finita) return;
      if (window.H2_AUDIO && typeof window.H2_AUDIO.avvia === "function") {
        try { window.H2_AUDIO.avvia(); } catch (e) {}
      }
      S.spinta = true;
      S.iniziata = true;
    }
    function _rilascia() { S.spinta = false; }

    canvas.addEventListener("pointerdown", function (e) { e.preventDefault(); _premi(); });
    window.addEventListener("pointerup", _rilascia);
    canvas.addEventListener("pointercancel", _rilascia);
    window.addEventListener("keydown", function (e) {
      if (e.code === "Space" || e.code === "ArrowUp" || e.code === "ArrowDown") {
        e.preventDefault();
        _premi();
      }
      if (e.code === "KeyH" && window.H2_AUDIO && typeof window.H2_AUDIO.toggleMute === "function") {
        window.H2_AUDIO.toggleMute();
      }
    });
    window.addEventListener("keyup", function (e) {
      if (e.code === "Space" || e.code === "ArrowUp" || e.code === "ArrowDown") _rilascia();
    });

    /* --------------------------- effetti ---------------------------------- */

    function _sparks(x, y, n, colore) {
      for (var i = 0; i < n; i++) {
        var a = Math.random() * Math.PI * 2;
        var sp = 40 + Math.random() * 120;
        S.particelle.push({
          x: x, y: y,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 20,
          vita: 0.25 + Math.random() * 0.3,
          r: 1 + Math.random() * 2.2,
          colore: colore || "#ffd166"
        });
      }
    }
    function _fiamma() {
      S.particelle.push({
        x: PX - 10 + Math.random() * 3, y: S.y + 10 + Math.random() * 4,
        vx: -60 - Math.random() * 70, vy: 30 + Math.random() * 60,
        vita: 0.18 + Math.random() * 0.18,
        r: 2 + Math.random() * 2.4,
        colore: Math.random() < 0.5 ? "#ffb347" : "#ff7043"
      });
    }
    function _etichetta(x, y, testo) {
      S.etichette.push({ x: x, y: y, testo: testo, vita: 0.7 });
    }
    function _aggiornaParticelle(dt) {
      /* le particelle vive nel mondo scorrono con esso */
      var scorr = S.iniziata ? S.vel * dt : 0;
      for (var i = S.particelle.length - 1; i >= 0; i--) {
        var p = S.particelle[i];
        p.vita -= dt;
        p.x += p.vx * dt - scorr; p.y += p.vy * dt; p.vy += 120 * dt;
        if (p.vita <= 0) S.particelle.splice(i, 1);
      }
      for (var j = S.etichette.length - 1; j >= 0; j--) {
        var e = S.etichette[j];
        e.vita -= dt; e.y -= 24 * dt; e.x -= scorr;
        if (e.vita <= 0) S.etichette.splice(j, 1);
      }
    }

    /* ----------------------------- regole --------------------------------- */

    function _colpito() {
      if (S.invuln > 0 || S.finita) return;
      S.vite--;
      S.vitePerse++;
      S.invuln = FJ_CONFIG.INVULNERABILE_S;
      S.flashDanno = 0.25;
      _sfx("morte");
      _sparks(PX, S.y, 18, "#ff5a4a");
      /* libera la zona davanti al pilota per dare un attimo di respiro */
      for (var i = ostacoli.length - 1; i >= 0; i--) {
        var sx = ostacoli[i].x - S.distanzaPx;
        if (sx > PX - 40 && sx < PX + 190) ostacoli.splice(i, 1);
      }
      if (S.vite <= 0) {
        S.esito = "incidente";
        _chiudi(false);
      }
    }

    function _chiudi(risolto) {
      if (S.finita) return;
      S.finita = true;
      var dm = S.distanzaPx / FJ_CONFIG.PX_PER_M;
      var punti =
        Math.min(FJ_CONFIG.Punti.distanza,
                 Math.round(Math.min(1, dm / FJ_CONFIG.DISTANZA_TRAGUARDO_M) * FJ_CONFIG.Punti.distanza)) +
        Math.min(FJ_CONFIG.Punti.monete_max, Math.round(S.monetePrese * FJ_CONFIG.Punti.monete_per)) +
        Math.min(FJ_CONFIG.Punti.ostacoli,
                 Math.round(S.ostacoliSuperati / FJ_CONFIG.Punti.ostacoli_rif * FJ_CONFIG.Punti.ostacoli)) +
        (risolto ? FJ_CONFIG.Punti.traguardo : 0);

      var causa = risolto ? "" : (S.esito === "tempo" ? "tempo scaduto" : "incidente");
      var dettaglio = risolto
        ? "traguardo " + FJ_CONFIG.DISTANZA_TRAGUARDO_M + " m in " + Math.round(S.tempo) +
          " s (" + S.monetePrese + " monete)"
        : Math.round(dm) + " m, " + S.monetePrese + " monete, " + causa;

      _sfx(risolto ? "traguardo" : "morte");
      if (window.H2_AUDIO && typeof window.H2_AUDIO.ferma === "function") {
        setTimeout(function () {
          try { window.H2_AUDIO.ferma(); } catch (e) {}
        }, 2500);
      }

      fine({
        risolto: risolto,
        punti: punti,
        dettaglio: dettaglio,
        extra: {
          distanza_m: Math.round(dm),
          monete: S.monetePrese,
          ostacoli_superati: S.ostacoliSuperati,
          durata_s: Math.round(S.tempo),
          vite_perse: S.vitePerse,
          causa: causa
        }
      });
    }

    /* ----------------------------- update --------------------------------- */

    function _update(dt) {
      if (S.finita) return;

      /* prima del primo tocco: il pilota flotta, il mondo non scorre */
      if (!S.iniziata) {
        S.y = H * 0.45 + Math.sin(_ora() / 300) * 6;
        _aggiornaParticelle(dt);
        return;
      }

      S.tempo += dt;
      if (S.invuln > 0) S.invuln -= dt;
      if (S.flashDanno > 0) S.flashDanno -= dt;

      /* scorrimento e difficolta' */
      var diff = Math.min(1, (S.distanzaPx / FJ_CONFIG.PX_PER_M) / FJ_CONFIG.DISTANZA_TRAGUARDO_M);
      S.vel = FJ_CONFIG.VEL_BASE + (FJ_CONFIG.VEL_MAX - FJ_CONFIG.VEL_BASE) * diff;
      S.distanzaPx += S.vel * dt;

      /* fisica verticale */
      S.vy += FJ_CONFIG.GRAVITA * dt;
      if (S.spinta) S.vy -= FJ_CONFIG.SPINTA * dt;
      S.vy = _clamp(S.vy, -FJ_CONFIG.VY_MAX, FJ_CONFIG.VY_MAX);
      S.y += S.vy * dt;

      if (S.y < TETTO_Y) { S.y = TETTO_Y; if (S.vy < 0) S.vy = 0; }
      if (S.spinta && S.particelle.length < 260) _fiamma();

      /* suolo: schianto (una volta sola, poi si riparte in volo) */
      if (S.y >= SUOLO_Y - 12) {
        S.y = SUOLO_Y - 12;
        if (S.vy > 0) S.vy = 0;
        if (S.invuln <= 0) {
          _colpito();
          if (S.finita) return;
          S.y = H * 0.45;          /* respawn a mezz'aria */
          S.vy = 0;
        }
      }

      /* generazione */
      var cam = S.distanzaPx;
      _generaOstacoliFinoA(cam + W + 280);
      _generaMoneteFinoA(cam + W + 220);

      /* ostacoli: movimento, passaggio, collisione */
      for (var i = ostacoli.length - 1; i >= 0; i--) {
        var o = ostacoli[i];
        if (o.vx) o.x += o.vx * dt;
        var sx = o.x - cam;
        if (sx + o.w < -60) { ostacoli.splice(i, 1); continue; }

        if (!o.passato && sx + o.w < PX - 8) {
          o.passato = true;
          S.ostacoliSuperati++;
        }

        if (S.invuln <= 0) {
          var cx = _clamp(PX, sx, sx + o.w);
          var cy = _clamp(S.y, o.y, o.y + o.h);
          var ddx = PX - cx, ddy = S.y - cy;
          if (ddx * ddx + ddy * ddy < RAGGIO * RAGGIO) {
            _colpito();
            if (S.finita) return;
          }
        }
      }

      /* monete */
      for (var k = monete.length - 1; k >= 0; k--) {
        var c = monete[k];
        var scx = c.x - cam;
        if (scx < -30) { monete.splice(k, 1); continue; }
        var mdx = scx - PX, mdy = c.y - S.y;
        if (mdx * mdx + mdy * mdy < 22 * 22) {
          monete.splice(k, 1);
          S.monetePrese++;
          _sfx("monetina");
          _sparks(scx, c.y, 6, "#ffd166");
          _etichetta(scx, c.y - 8, "+1");
        }
      }

      _aggiornaParticelle(dt);

      /* fine run */
      if (S.distanzaPx / FJ_CONFIG.PX_PER_M >= FJ_CONFIG.DISTANZA_TRAGUARDO_M) {
        S.esito = "traguardo";
        _chiudi(true);
        return;
      }
      if (S.tempo >= FJ_CONFIG.TETTO_TEMPO_S) {
        S.esito = "tempo";
        _chiudi(false);
        return;
      }
    }

    /* ------------------------------ disegno ------------------------------- */

    function _disegnaSfondo() {
      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "#141126");
      g.addColorStop(0.55, "#231a3f");
      g.addColorStop(1, "#3a2350");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      /* stelle fisse */
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      for (var i = 0; i < 42; i++) {
        var sx = ((i * 97 + 31) % 1000) / 1000 * W;
        var sy = ((i * 57 + 13) % 1000) / 1000 * (H * 0.5);
        var tw = 0.6 + 0.4 * Math.sin(_ora() / 600 + i);
        ctx.globalAlpha = tw;
        ctx.fillRect(sx, sy, 1.5, 1.5);
      }
      ctx.globalAlpha = 1;

      /* due strati di citta' in parallasse */
      _disegnaCitta("rgba(60,45,100,0.55)", 0.12, SUOLO_Y, 34, 30, 90);
      _disegnaCitta("rgba(35,25,60,0.85)", 0.30, SUOLO_Y, 46, 50, 140);
    }

    function _disegnaCitta(colore, parallasse, baseY, passo, hMin, hMax) {
      var scorr = S.distanzaPx * parallasse;
      var off = scorr % passo;
      var idx0 = Math.floor(scorr / passo);
      ctx.fillStyle = colore;
      for (var i = -1; i < W / passo + 2; i++) {
        var idx = idx0 + i;
        var m = (((idx * 73) % 97) + 97) % 97;
        var hh = hMin + (m / 97) * (hMax - hMin);
        var bx = i * passo - off;
        ctx.fillRect(bx, baseY - hh, passo - 6, hh);
      }
    }

    function _disegnaSuolo() {
      ctx.fillStyle = "#100d1a";
      ctx.fillRect(0, SUOLO_Y, W, H - SUOLO_Y);
      ctx.fillStyle = "#7c5cff";
      ctx.fillRect(0, SUOLO_Y, W, 2);
      ctx.fillStyle = "rgba(124,92,255,0.25)";
      ctx.fillRect(0, SUOLO_Y + 2, W, 1);
    }

    function _disegnaOstacoli() {
      var t = _ora() / 1000;
      var cam = S.distanzaPx;
      for (var i = 0; i < ostacoli.length; i++) {
        var o = ostacoli[i];
        var sx = o.x - cam;
        if (sx > W + 40 || sx + o.w < -40) continue;

        if (o.tipo === "missile") {
          /* scia */
          ctx.fillStyle = "rgba(255,120,80,0.5)";
          ctx.beginPath();
          ctx.moveTo(sx + o.w + 26, o.y + o.h / 2);
          ctx.lineTo(sx + o.w, o.y + 1);
          ctx.lineTo(sx + o.w, o.y + o.h - 1);
          ctx.closePath(); ctx.fill();
          /* corpo */
          ctx.fillStyle = "#e64a3b";
          ctx.fillRect(sx + 4, o.y + 1, o.w - 6, o.h - 2);
          ctx.fillStyle = "#ff9a8a";
          ctx.beginPath();
          ctx.moveTo(sx, o.y + o.h / 2);
          ctx.lineTo(sx + 6, o.y + 1);
          ctx.lineTo(sx + 6, o.y + o.h - 1);
          ctx.closePath(); ctx.fill();
          ctx.fillStyle = "#f0e9d8";
          ctx.fillRect(sx + 12, o.y + 4, 4, 4);
        } else {
          /* scarica elettrica (zapper o barra) */
          var puls = 0.55 + 0.45 * Math.abs(Math.sin(t * 9 + i * 1.7));
          ctx.fillStyle = "rgba(255,235,120,0.18)";
          ctx.fillRect(sx - 4, o.y - 2, o.w + 8, o.h + 4);
          ctx.fillStyle = "rgba(255,222,80," + puls.toFixed(2) + ")";
          ctx.fillRect(sx + 2, o.y + 2, o.w - 4, o.h - 4);
          ctx.fillStyle = "#fff6c0";
          ctx.fillRect(sx + 5, o.y + 4, 2, o.h - 8);
          /* elettrodi */
          ctx.fillStyle = "#9aa0a8";
          if (o.tipo === "zapper" && o.y <= TETTO_Y + 1) {
            ctx.fillRect(sx - 4, o.y - 4, o.w + 8, 6);
          } else {
            ctx.fillRect(sx - 3, o.y - 4, o.w + 6, 5);
            ctx.fillRect(sx - 3, o.y + o.h - 1, o.w + 6, 5);
          }
        }
      }
    }

    function _disegnaMonete() {
      var t = _ora() / 1000;
      var cam = S.distanzaPx;
      for (var i = 0; i < monete.length; i++) {
        var c = monete[i];
        var sx = c.x - cam;
        if (sx < -20 || sx > W + 20) continue;
        var spin = Math.abs(Math.cos(t * 4 + c.x * 0.05));
        var rx = 2 + spin * 5;
        ctx.fillStyle = "rgba(255,209,102,0.25)";
        ctx.beginPath(); ctx.arc(sx, c.y, 9, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#ffd166";
        ctx.beginPath(); ctx.ellipse(sx, c.y, rx, 6.5, 0, 0, Math.PI * 2); ctx.fill();
        if (rx > 3.5) {
          ctx.fillStyle = "#fff0a8";
          ctx.beginPath(); ctx.ellipse(sx - rx * 0.25, c.y - 2, rx * 0.3, 2, 0, 0, Math.PI * 2); ctx.fill();
        }
      }
    }

    function _disegnaPilota() {
      var x = PX, y = S.y;
      if (S.invuln > 0 && Math.floor(_ora() / 90) % 2 === 0) return;

      /* zainetto (dietro) */
      ctx.fillStyle = "#4b5563";
      ctx.fillRect(x - 13, y - 8, 8, 18);
      ctx.fillStyle = "#7c5cff";
      ctx.fillRect(x - 13, y - 1, 8, 4);
      /* ugello */
      ctx.fillStyle = "#2f3540";
      ctx.fillRect(x - 12, y + 9, 6, 4);

      /* corpo */
      ctx.fillStyle = "#ff8a3d";
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x - 7, y - 6, 15, 20, 5); else ctx.rect(x - 7, y - 6, 15, 20);
      ctx.fill();
      ctx.fillStyle = "#ffb26b";
      ctx.fillRect(x - 5, y + 2, 11, 3);

      /* testa */
      ctx.fillStyle = "#f2c9a0";
      ctx.beginPath(); ctx.arc(x + 2, y - 12, 8, 0, Math.PI * 2); ctx.fill();
      /* casco e occhiali */
      ctx.fillStyle = "#3b4a6b";
      ctx.beginPath(); ctx.arc(x + 2, y - 14, 8.5, Math.PI, 0); ctx.fill();
      ctx.fillStyle = "#cfe8ff";
      ctx.fillRect(x + 1, y - 14, 9, 5);
      ctx.fillStyle = "#2b3448";
      ctx.fillRect(x + 8, y - 14, 2, 5);
      /* braccio che regge lo zainetto */
      ctx.strokeStyle = "#f2c9a0"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x - 4, y - 2); ctx.lineTo(x - 11, y + 2); ctx.stroke();
      /* gambe */
      ctx.strokeStyle = "#3b4a6b"; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x - 2, y + 13); ctx.lineTo(x - 5, y + 19);
      ctx.moveTo(x + 4, y + 13); ctx.lineTo(x + 7, y + 19);
      ctx.stroke();
    }

    function _disegnaEffetti() {
      for (var i = 0; i < S.particelle.length; i++) {
        var p = S.particelle[i];
        ctx.globalAlpha = Math.max(0, Math.min(1, p.vita * 3));
        ctx.fillStyle = p.colore;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.font = "bold 11px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      for (var k = 0; k < S.etichette.length; k++) {
        var e = S.etichette[k];
        ctx.globalAlpha = Math.max(0, Math.min(1, e.vita * 1.7));
        ctx.fillStyle = "#ffd166";
        ctx.fillText(e.testo, e.x, e.y);
      }
      ctx.globalAlpha = 1;
      ctx.textAlign = "left";
    }

    function _disegnaHUD() {
      ctx.fillStyle = "rgba(10,10,18,0.62)";
      ctx.fillRect(0, 0, W, 18);
      ctx.font = "bold 11px 'Segoe UI', sans-serif";
      ctx.fillStyle = "#f0ede6";
      var dm = Math.floor(S.distanzaPx / FJ_CONFIG.PX_PER_M);
      ctx.fillText(dm + " m", 8, 13);

      /* barra di avanzamento verso il traguardo */
      var prog = _clamp(dm / FJ_CONFIG.DISTANZA_TRAGUARDO_M, 0, 1);
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      ctx.fillRect(64, 6, 104, 6);
      ctx.fillStyle = "#7c5cff";
      ctx.fillRect(64, 6, 104 * prog, 6);
      ctx.fillStyle = "#ffd166";
      ctx.fillRect(64 + 104 - 2, 5, 2, 8);

      ctx.textAlign = "right";
      ctx.fillStyle = "#ffd166";
      ctx.fillText("\u25CF " + S.monetePrese, W - 8, 13);
      ctx.textAlign = "left";

      /* vite in basso */
      for (var i = 0; i < S.vite; i++) {
        ctx.fillStyle = "#ff5a4a";
        ctx.beginPath(); ctx.arc(12 + i * 14, H - 10, 4, 0, Math.PI * 2); ctx.fill();
      }
      if (window.H2_AUDIO && typeof window.H2_AUDIO.eMuto === "function") {
        ctx.textAlign = "right";
        ctx.font = "10px 'Segoe UI', sans-serif";
        ctx.fillStyle = "rgba(240,237,230,0.4)";
        ctx.fillText(window.H2_AUDIO.eMuto() ? "[H] audio OFF" : "[H] audio ON", W - 8, H - 6);
        ctx.textAlign = "left";
      }
    }

    function _disegnaAvvio() {
      if (S.iniziata || S.finita) return;
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(240,237,230,0.92)";
      ctx.font = "bold 13px 'Segoe UI', sans-serif";
      ctx.fillText("tieni premuto per volare", W / 2, H * 0.62);
      ctx.font = "11px 'Segoe UI', sans-serif";
      ctx.fillStyle = "rgba(240,237,230,0.55)";
      ctx.fillText("lascia per scendere \u00b7 schiva le scariche", W / 2, H * 0.62 + 18);
      ctx.textAlign = "left";
    }

    function _disegnaOverlay(risolto) {
      ctx.fillStyle = "rgba(10,8,20,0.76)";
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = "center";
      ctx.fillStyle = "#f0ede6";
      ctx.font = "bold 20px 'Segoe UI', sans-serif";
      var titolo = risolto ? "TRAGUARDO!"
        : (S.esito === "tempo" ? "TEMPO SCADUTO" : "INCIDENTE!");
      ctx.fillText(titolo, W / 2, 190);
      ctx.font = "14px 'Segoe UI', sans-serif";
      ctx.fillStyle = "#ffd166";
      ctx.fillText(Math.round(S.distanzaPx / FJ_CONFIG.PX_PER_M) + " m \u00b7 " +
                   S.monetePrese + " monete \u00b7 " + S.ostacoliSuperati + " ostacoli",
                   W / 2, 220);
      ctx.fillText(Math.round(S.tempo) + " s", W / 2, 242);
      ctx.font = "24px 'Segoe UI', sans-serif";
      ctx.fillText(risolto ? "\uD83E\uDD73\uD83C\uDFC6" : "\uD83D\uDCA5", W / 2, 292);
      ctx.textAlign = "left";
    }

    /* ------------------------------- loop --------------------------------- */

    var _ultimo = 0, _rafId = 0;
    function _frame(ts) {
      if (!_ultimo) _ultimo = ts;
      var dt = Math.min(0.033, (ts - _ultimo) / 1000);
      _ultimo = ts;

      _update(dt);

      ctx.clearRect(0, 0, W, H);
      _disegnaSfondo();
      _disegnaSuolo();
      _disegnaMonete();
      _disegnaOstacoli();
      _disegnaPilota();
      _disegnaEffetti();
      _disegnaAvvio();
      _disegnaHUD();
      if (S.flashDanno > 0) {
        ctx.fillStyle = "rgba(255,60,60," + Math.min(0.35, S.flashDanno * 1.4).toFixed(2) + ")";
        ctx.fillRect(0, 0, W, H);
      }
      if (S.finita) _disegnaOverlay(S.esito === "traguardo");

      if (!S.finita) _rafId = requestAnimationFrame(_frame);
    }

    _rafId = requestAnimationFrame(_frame);
  }

  window.FJ_CONFIG = FJ_CONFIG;
  window.avviaFlyJet = _avvia;

})();
