"use strict";
/* ============================================================================
   CallYourShot — js/flyjet/flyjet.js
   M4.1 v1.2 — Fly Jet (pallone aerostatico)
   ----------------------------------------------------------------------------
   NOVITA' v1.2:
   - IL CONGEGNO E' UN PALLONE AEROSTATICO (niente zainetto a reazione):
     cesto, corde, fuso a spicchi e bruciatore che si accende mentre si sale.
     E' la differenziazione visiva dal genere: il salto e' dato dal bruciatore,
     la discesa lasciando raffreddare il pallone.
   - OSTACOLI RIFATTI:
       fulmine   (era "zapper" dal soffitto)  -> nuvola + saetta a zig-zag
       fiamma    (era "zapper" dal suolo)     -> getto di fuoco da un bruciatore
       drone     (era "barra")                -> drone con eliche e luce rossa
       uccello   (era "missile")              -> stormo che arriva da destra
     La logica di collisione e' IDENTICA (stessi rettangoli): cambia solo il
     disegno e il nome interno del tipo.
   - GRAVITA' a 500 (valore trovato in collaudo dall'owner): discesa morbida.
     SPINTA resta 1850: sale deciso, scende piano.
   - Testi d'avvio aggiornati ("tieni premuto per salire").
   ----------------------------------------------------------------------------
   CONTRATTO:
     window.avviaFlyJet(seed, fine [, contenitore])
       fine -> { risolto, punti 0-100, dettaglio,
                 extra: { distanza_m, monete, ostacoli_superati,
                          durata_s, vite_perse, causa } }
   CONTROLLI:
     - tieni premuto (dito/mouse) in qualsiasi punto del campo: bruciatore;
       lasci: il pallone scende. In alternativa barra spaziatrice / frecce.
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
    GIOCATORE_X: 76,              /* x fissa del pallone sullo schermo */
    GRAVITA: 500,                 /* px/s^2 verso il basso (tarato in collaudo) */
    SPINTA: 1850,                 /* px/s^2 verso l'alto (bruciatore acceso) */
    VY_MAX: 400,                  /* velocita' verticale massima */
    PX_PER_M: 12,                 /* 12 px = 1 m */
    DISTANZA_TRAGUARDO_M: 1500,
    VEL_BASE: 165, VEL_MAX: 250,  /* scorrimento dolce */
    VITE_INIZIALI: 3,
    TETTO_TEMPO_S: 300,
    INVULNERABILE_S: 2.0,         /* dopo un colpo */
    RAGGIO_COLLISIONE: 9,         /* hitbox piu' piccola del pallone: perdona */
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
    var TETTO_Y = 48;                  /* limite alto (sotto la HUD: ci sta il pallone) */
    var RAGGIO = FJ_CONFIG.RAGGIO_COLLISIONE;

    var seedN = (typeof seed === "number") ? seed : 42;
    var gen = {
      rng: _mulberry32(((seedN >>> 0) ^ 0xF1E7A2) >>> 0),
      prossimoX: FJ_CONFIG.PRIMI_METRI_GENTILI * FJ_CONFIG.PX_PER_M + 320,
      moneteX: 260
    };

    /* ostacoli in coord. mondo: {tipo:"fulmine"|"fiamma"|"drone"|"uccello", x, y, w, h, vx} */
    var ostacoli = [];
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
          /* fulmine dalla nuvola */
          var L1 = 55 + gen.rng() * (45 + diff * 50);
          ostacoli.push({ tipo: "fulmine", x: x, y: TETTO_Y, w: 12, h: L1, vx: 0 });
        } else if (r < 0.68) {
          /* getto di fuoco dal suolo */
          var L2 = 55 + gen.rng() * (45 + diff * 50);
          ostacoli.push({ tipo: "fiamma", x: x, y: SUOLO_Y - L2, w: 12, h: L2, vx: 0 });
        } else if (r < 0.90) {
          /* drone in volo orizzontale */
          var yy = 130 + gen.rng() * (SUOLO_Y - 220);
          ostacoli.push({ tipo: "drone", x: x, y: yy, w: 50 + gen.rng() * 28, h: 12, vx: 0 });
        } else {
          /* stormo che arriva da destra, piu' veloce */
          var ym = 110 + gen.rng() * (SUOLO_Y - 200);
          ostacoli.push({ tipo: "uccello", x: x + 250, y: ym, w: 26, h: 14,
                          vx: -(40 + 50 * diff) });
        }
        /* respiro: 320 px di base, si stringe poco col crescere */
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
    /* braci del bruciatore (partono sotto il fuso, ricadono e restano indietro) */
    function _fiamma() {
      S.particelle.push({
        x: PX + (Math.random() - 0.5) * 8, y: S.y + 4,
        vx: -20 - Math.random() * 30, vy: 26 + Math.random() * 34,
        vita: 0.16 + Math.random() * 0.16,
        r: 1.6 + Math.random() * 2,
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
        p.x += p.vx * dt - scorr; p.y += p.vy * dt; p.vy += 40 * dt;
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
      /* libera la zona davanti al pallone per dare un attimo di respiro */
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

      /* prima del primo tocco: il pallone oscilla, il mondo non scorre */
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

      /* suolo: schianto del cesto (una volta sola, poi si riparte in volo) */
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

        if (o.tipo === "uccello") {
          /* stormo che arriva da destra: punta a sinistra */
          var cxu = sx + o.w / 2, cyu = o.y + o.h / 2;
          var flap = Math.sin(t * 18 + i * 1.1);
          ctx.strokeStyle = "rgba(255,255,255,0.16)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(sx + o.w + 6, cyu - 3); ctx.lineTo(sx + o.w + 26, cyu - 3);
          ctx.moveTo(sx + o.w + 8, cyu + 3); ctx.lineTo(sx + o.w + 22, cyu + 3);
          ctx.stroke();
          /* ali */
          ctx.fillStyle = "#3b4a6b";
          ctx.beginPath();
          ctx.moveTo(cxu + 1, cyu - 2);
          ctx.lineTo(cxu + 9, cyu - 10 - 5 * flap);
          ctx.lineTo(cxu + 13, cyu - 2);
          ctx.closePath(); ctx.fill();
          ctx.beginPath();
          ctx.moveTo(cxu + 1, cyu + 2);
          ctx.lineTo(cxu + 9, cyu + 10 + 5 * flap);
          ctx.lineTo(cxu + 13, cyu + 2);
          ctx.closePath(); ctx.fill();
          /* corpo */
          ctx.fillStyle = "#2f3540";
          ctx.beginPath();
          ctx.ellipse(cxu, cyu, 9, 5, 0, 0, Math.PI * 2);
          ctx.fill();
          /* becco */
          ctx.fillStyle = "#ffb347";
          ctx.beginPath();
          ctx.moveTo(cxu - 9, cyu);
          ctx.lineTo(cxu - 15, cyu + 2);
          ctx.lineTo(cxu - 9, cyu + 4);
          ctx.closePath(); ctx.fill();
          /* occhio */
          ctx.fillStyle = "#fff";
          ctx.beginPath(); ctx.arc(cxu - 4, cyu - 2, 1.5, 0, Math.PI * 2); ctx.fill();
        } else if (o.tipo === "drone") {
          /* drone orizzontale con eliche e luce rossa */
          var cxd = sx + o.w / 2, cyd = o.y + o.h / 2;
          var spin = Math.sin(t * 30 + i) * 9;
          ctx.strokeStyle = "rgba(220,230,255,0.75)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(cxd - 16 - spin, o.y - 6); ctx.lineTo(cxd - 16 + spin, o.y - 6);
          ctx.moveTo(cxd + 16 - spin, o.y - 6); ctx.lineTo(cxd + 16 + spin, o.y - 6);
          ctx.stroke();
          ctx.fillStyle = "#3f4658";
          ctx.fillRect(sx, o.y, o.w, o.h);
          ctx.fillStyle = "#7c85a0";
          ctx.fillRect(sx + 3, o.y + 2, o.w - 6, 2);
          ctx.fillStyle = "#2b3142";
          ctx.fillRect(sx + 4, o.y + o.h - 3, o.w - 8, 3);
          ctx.fillStyle = (Math.floor(t * 4 + i) % 2) ? "#ff5a4a" : "#7a2020";
          ctx.beginPath(); ctx.arc(sx + o.w - 5, o.y + 5, 2, 0, Math.PI * 2); ctx.fill();
        } else if (o.tipo === "fiamma") {
          /* getto di fuoco dal suolo */
          var cxf = sx + o.w / 2, base = o.y + o.h, top = o.y;
          ctx.fillStyle = "#4b5563";
          ctx.fillRect(sx - 6, SUOLO_Y - 4, o.w + 12, 6);
          var g2 = ctx.createLinearGradient(0, base, 0, top);
          g2.addColorStop(0, "rgba(255,240,150,0.95)");
          g2.addColorStop(0.5, "rgba(255,150,40,0.85)");
          g2.addColorStop(1, "rgba(255,60,20,0)");
          var fl = Math.sin(t * 14 + i) * 3;
          ctx.beginPath();
          ctx.moveTo(cxf - 9, base);
          ctx.quadraticCurveTo(cxf - 8 + fl, (base + top) / 2, cxf + fl, top);
          ctx.quadraticCurveTo(cxf + 8 + fl, (base + top) / 2, cxf + 9, base);
          ctx.closePath();
          ctx.fillStyle = g2;
          ctx.fill();
        } else {
          /* fulmine: nuvola in alto + saetta a zig-zag */
          var cxl = sx + o.w / 2;
          var puls = 0.55 + 0.45 * Math.abs(Math.sin(t * 11 + i * 1.3));
          ctx.fillStyle = "#5b5f7a";
          ctx.beginPath();
          ctx.ellipse(cxl - 8, o.y + 4, 15, 9, 0, 0, Math.PI * 2);
          ctx.ellipse(cxl + 16, o.y + 4, 15, 9, 0, 0, Math.PI * 2);
          ctx.fill();
          var topY = o.y + 8, botY = o.y + o.h;
          var h3 = botY - topY;
          ctx.beginPath();
          ctx.moveTo(cxl - 3, topY);
          ctx.lineTo(cxl + 5, topY + h3 * 0.25);
          ctx.lineTo(cxl - 4, topY + h3 * 0.5);
          ctx.lineTo(cxl + 5, topY + h3 * 0.75);
          ctx.lineTo(cxl - 1, botY);
          ctx.lineTo(cxl + 4, botY);
          ctx.lineTo(cxl + 10, topY + h3 * 0.75);
          ctx.lineTo(cxl + 2, topY + h3 * 0.5);
          ctx.lineTo(cxl + 10, topY + h3 * 0.25);
          ctx.lineTo(cxl + 3, topY);
          ctx.closePath();
          ctx.fillStyle = "rgba(255,238,140," + puls.toFixed(2) + ")";
          ctx.fill();
          ctx.strokeStyle = "rgba(255,255,255,0.85)";
          ctx.lineWidth = 1;
          ctx.stroke();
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

    /* Il pallone aerostatico: S.y e' il centro del pallone (per la collisione) */
    function _disegnaPilota() {
      var x = PX, y = S.y;
      if (S.invuln > 0 && Math.floor(_ora() / 90) % 2 === 0) return;

      /* corde */
      ctx.strokeStyle = "rgba(240,237,230,0.55)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x - 6, y + 9); ctx.lineTo(x - 11, y + 1);
      ctx.moveTo(x + 6, y + 9); ctx.lineTo(x + 11, y + 1);
      ctx.stroke();

      /* fuso (cupola) con spicchi */
      var cx = x, cy = y - 12, rx = 17, ry = 15;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = "#e64a3b";
      ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
      ctx.fillStyle = "#ffd166";
      ctx.fillRect(cx - 8, cy - ry, 5, ry * 2);
      ctx.fillRect(cx + 3, cy - ry, 5, ry * 2);
      ctx.fillStyle = "rgba(255,255,255,0.18)";
      ctx.beginPath();
      ctx.ellipse(cx - 6, cy - 7, 6, 4, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = "rgba(0,0,0,0.35)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();

      /* bruciatore acceso mentre si sale */
      if (S.spinta) {
        ctx.fillStyle = "#ffb347";
        ctx.beginPath();
        ctx.moveTo(x - 3, y + 2);
        ctx.lineTo(x, y - 4 - Math.abs(Math.sin(_ora() / 40)) * 2);
        ctx.lineTo(x + 3, y + 2);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#fff3c0";
        ctx.beginPath();
        ctx.moveTo(x - 1.5, y + 2);
        ctx.lineTo(x, y - 2);
        ctx.lineTo(x + 1.5, y + 2);
        ctx.closePath();
        ctx.fill();
      }

      /* cesto */
      ctx.fillStyle = "#8a5a2b";
      ctx.fillRect(x - 8, y + 9, 16, 11);
      ctx.fillStyle = "#6b4420";
      ctx.fillRect(x - 8, y + 9, 16, 2);
      ctx.fillRect(x - 8, y + 17, 16, 1);
      ctx.strokeStyle = "rgba(0,0,0,0.25)";
      ctx.lineWidth = 1;
      ctx.strokeRect(x - 8.5, y + 9.5, 17, 10);

      /* pilota: testa e spalle sopra il bordo del cesto */
      ctx.fillStyle = "#f2c9a0";
      ctx.beginPath(); ctx.arc(x, y + 11, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#3b4a6b";
      ctx.beginPath(); ctx.arc(x, y + 9, 5.4, Math.PI, 0); ctx.fill();
      ctx.fillStyle = "#1a1a22";
      ctx.beginPath();
      ctx.arc(x - 1.8, y + 11, 0.9, 0, Math.PI * 2);
      ctx.arc(x + 1.8, y + 11, 0.9, 0, Math.PI * 2);
      ctx.fill();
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
      ctx.fillText("tieni premuto per salire", W / 2, H * 0.62);
      ctx.font = "11px 'Segoe UI', sans-serif";
      ctx.fillStyle = "rgba(240,237,230,0.55)";
      ctx.fillText("lascia per scendere \u00b7 evita fulmini e fiamme", W / 2, H * 0.62 + 18);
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
