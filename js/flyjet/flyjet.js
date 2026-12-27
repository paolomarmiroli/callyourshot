"use strict";
/* ============================================================================
   CallYourShot — js/flyjet/flyjet.js
   M5.7 v1.4.4 — Fly Jet (pallone aerostatico, seed deterministico)
   ----------------------------------------------------------------------------
   NOVITA' v1.4.4 (M5.7 — fascia HUD a 30 px):
   - TETTO_Y: 48 -> 60. Con la fascia CYS_HUD da 30 px il pallone al tetto
     arrivava a y ~ 21 e sbucava sotto la fascia. Ora il bordo alto del
     pallone (centro - 27) resta sempre sotto i 30 px.
   - _disegnaHUD: rimossa la fascia scura manuale da 22 px ("rgba(38,32,66,
     0.55)"), ormai ridondante: la fascia la disegna CYS_HUD.fascia (30 px).
   NESSUNA modifica a fisica, punteggi, _generaOstacoliFinoA,
   _generaMoneteFinoA, gen.rng, gen.rngMonete, FJ_infoPercorso.
   ----------------------------------------------------------------------------
   NOVITA' v1.4.3:
   - CIELO PIU' SCURO: gradiente #8FB8DA -> #B3D2E8 -> #E4D7B6 (era
     #CFEBFF -> #EAF6FF -> #FFF3DC), cosi' gli ostacoli chiari (saetta,
     fiamma, eliche del drone, monete) restano leggibili.
     - sole e alone attenuati (alpha 0.55 / 0.40, era 0.95 / 0.75);
     - nuvolette piu' trasparenti (0.55, era 0.88);
     - foschia d'orizzonte ridotta (0.25, era 0.55);
     - canvas.style.background coerente col cielo (#8fb8da).
   - VITE: confermate 3 (VITE_INIZIALI: 3). Ogni urto (fulmine, fiamma,
     drone, uccello, suolo) toglie una vita e concede INVULNERABILE_S di
     respiro; la run finisce a vite <= 0.
   - CONTRASTO OSTACOLI: bordo chiaro dell'uccello portato a 0.70 e
     contorno scuro alla saetta (prima era solo chiara sul chiaro).
   NESSUNA modifica a _generaOstacoliFinoA, _generaMoneteFinoA, gen.rng,
   gen.rngMonete, FJ_infoPercorso: i numeri delle simulazioni restano identici.
   ----------------------------------------------------------------------------
   NOVITA' v1.4.2 (solo grafica, nessuna regola toccata):
   - SFONDO CHIARO: cielo a tre fasce con sole e alone in alto a destra,
     nuvolette in parallasse, citta' pastello su due strati, foschia
     d'orizzonte.
   - SUOLO sabbioso in gradiente con strisce che scorrono.
   - OSTACOLI in silhouette scura con bordo chiaro: uccello #242a36, drone
     #2f3648 con cornice, nuvola del fulmine #4a4f6b, saetta con spessore
     ciano; fiamma con contorno scuro.
   - MONETE con bordo scuro (senza, il giallo spariva sul cielo chiaro).
   - PALLONE rosso #E0442E con strisce crema #FFE7C2 e bordo piu' marcato.
   - Testo d'avvio in inchiostro scuro; fascia scura semitrasparente dietro
     la HUD per tenerla leggibile sul chiaro.
   - EVENTI via CYS_FX (ponte _fx, sicuro anche senza js/effetti.js):
     colpo -> flash+pulse+shake; whoosh -> flash+pulse; moneta -> ripple;
     traguardi 500/1000 m -> ripple+pulse; fine -> pulse se risolto.
   NESSUNA modifica a _generaOstacoliFinoA, _generaMoneteFinoA, gen.rng,
   gen.rngMonete, FJ_infoPercorso: i numeri delle simulazioni restano identici.
   ----------------------------------------------------------------------------
   NOVITA' v1.4.1 (M5.4.1):
   - FJ_infoPercorso allineato al generatore vero: rimosse l'estrazione in
     piu' ("gap extra") e quella in piu' sulle monete, e corretti i limiti
     di generazione (cam + W + 280 per gli ostacoli, cam + W + 220 per le
     monete). Ora i conteggi di ostacoli e monete coincidono con quelli
     del percorso giocato.
   ----------------------------------------------------------------------------
   NOVITA' v1.4 (M5.4):
   - HUD unica CYS_HUD: fascia (metri | barra avanzamento | monete+avanzamento)
     e vite come pip in basso, coerente con gli altri giochi.
   - EFFETTI: oscillazione del pallone (pendolo legata a vy), scia del
     bruciatore proporzionale alla spinta, anello d'oro alla raccolta moneta,
     whoosh quando si sfiora un ostacolo, vignetta rossa + micro slow-mo
     quando si viene colpiti, campanella ai traguardi parziali (500/1000 m),
     monete con campo magnetico entro 30 px.
   - SUONI (js/audio.js): colpo (urto), monetina (raccolta), scoppio (danno),
     campanella (traguardo parziale), traguardo/morte a fine run.
   - Esporta window.FJ_infoPercorso(seed) -> {nOstacoli, nMonete} per
     giochi.js (simulazione amici sui dati veri del percorso del giorno).
   Contratto (INVARIATO nella firma):
     window.avviaFlyJet(seed, fine [, contenitore])
       fine -> { risolto, punti 0-100, dettaglio,
                 extra: { distanza_m, monete, ostacoli_superati,
                          durata_s, vite_perse, causa } }
   CONTROLLI: tieni premuto (dito/mouse) in qualsiasi punto del campo;
     lasci: scende. Frecce/spazio da tastiera. H: audio on/off.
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
    VITE_INIZIALI: 2,             /* 3 VITE (richiesta post-collaudo) */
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
    canvas.style.background = "#8fb8da";   /* v1.4.3: coerente col cielo piu' scuro */
    canvas.style.borderRadius = "12px";
    contenitore.innerHTML = "";
    contenitore.appendChild(canvas);

    var ctx = canvas.getContext("2d");
    var W = FJ_CONFIG.LARGHEZZA, H = FJ_CONFIG.ALTEZZA;
    var PX = FJ_CONFIG.GIOCATORE_X;
    var SUOLO_Y = H - 46;              /* superficie del suolo */
    var TETTO_Y = 60;                  /* M5.7: limite alto, il pallone resta sotto la fascia HUD (30 px) */
    var RAGGIO = FJ_CONFIG.RAGGIO_COLLISIONE;

    var seedN = (typeof seed === "number") ? seed : 42;
    var gen = {
      rng: _mulberry32(((seedN >>> 0) ^ 0xF1E7A2) >>> 0),          /* ostacoli */
      rngMonete: _mulberry32(((seedN >>> 0) ^ 0x30FFEE) >>> 0),    /* monete: flusso separato */
      prossimoX: FJ_CONFIG.PRIMI_METRI_GENTILI * FJ_CONFIG.PX_PER_M + 320,
      moneteX: 260
    };

    /* ostacoli in coord. mondo: {tipo:"fulmine"|"fiamma"|"drone"|"uccello", x, y, w, h, vx} */
    var ostacoli = [];
    var monete = [];     /* {x, y} */
    var traguardiFatti = { 500: false, 1000: false };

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
      slowmo: 0,
      inclinazione: 0,              /* pendolo del pallone (rad) */
      iniziata: false,
      finita: false,
      esito: "",
      vel: FJ_CONFIG.VEL_BASE,
      particelle: [],
      etichette: [],
      anelli: []                    /* anelli alla raccolta moneta */
    };

    /* ------------------------------ audio --------------------------------- */

    function _sfx(nome, arg) {
      if (!window.H2_AUDIO) return;
      var f = window.H2_AUDIO[nome];
      if (typeof f !== "function") return;
      try { f(arg); } catch (e) { /* audio non critico */ }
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
        if (gen.rngMonete() < 0.78) {
          var n = 3 + Math.floor(gen.rngMonete() * 4);
          var baseY = 100 + gen.rngMonete() * (SUOLO_Y - 220);
          var arco = gen.rngMonete() < 0.5;
          for (var i = 0; i < n; i++) {
            var cx = gen.moneteX + i * 26;
            var cy = arco ? baseY - Math.sin((i / Math.max(1, n - 1)) * Math.PI) * 55 : baseY;
            cy = _clamp(cy, 70, SUOLO_Y - 34);
            if (!_ostacoloVicino(cx, cy)) monete.push({ x: cx, y: cy });
          }
        }
        gen.moneteX += 170 + gen.rngMonete() * 150;
      }
    }

    /* ----------------------------- input ---------------------------------- */

    function _premi() {
      if (S.finita) return;
      if (window.H2_AUDIO && window.H2_AUDIO.avvia) { try { window.H2_AUDIO.avvia(); } catch (e) {} }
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
      if (e.code === "KeyH" && window.H2_AUDIO && window.H2_AUDIO.toggleMute) {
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
    /* braci del bruciatore */
    function _fiamma() {
      S.particelle.push({
        x: PX + (Math.random() - 0.5) * 8, y: S.y + 4,
        vx: -20 - Math.random() * 30, vy: 26 + Math.random() * 34,
        vita: 0.16 + Math.random() * 0.16,
        r: 1.6 + Math.random() * 2,
        colore: Math.random() < 0.5 ? "#ffb347" : "#ff7043"
      });
    }
    function _anello(x, y, colore) {
      S.anelli.push({ x: x, y: y, r: 6, vita: 0.22, colore: colore || "#ffd166" });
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
      for (var k = S.anelli.length - 1; k >= 0; k--) {
        var a = S.anelli[k];
        a.vita -= dt; a.r += 90 * dt; a.x -= scorr;
        if (a.vita <= 0) S.anelli.splice(k, 1);
      }
    }

    /* ----------------------------- regole --------------------------------- */

    function _colpito() {
      if (S.invuln > 0 || S.finita) return;
      S.vite--;
      S.vitePerse++;
      S.invuln = FJ_CONFIG.INVULNERABILE_S;
      S.flashDanno = 0.25;
      S.slowmo = 0.10;
      _sfx("scoppio", 2);
      _sparks(PX, S.y, 18, "#ff5a4a");
      _fx("flash", 0.10, 140);
      _fx("pulse", 1.04, 220);
      _fx("shake", 3);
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
      if (window.H2_AUDIO && window.H2_AUDIO.ferma) {
        setTimeout(function () { try { window.H2_AUDIO.ferma(); } catch (e) {} }, 2500);
      }
      if (risolto) _fx("pulse", 1.05, 320);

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
      if (S.slowmo > 0) S.slowmo -= dt;

      /* scorrimento e difficolta' */
      var diff = Math.min(1, (S.distanzaPx / FJ_CONFIG.PX_PER_M) / FJ_CONFIG.DISTANZA_TRAGUARDO_M);
      S.vel = FJ_CONFIG.VEL_BASE + (FJ_CONFIG.VEL_MAX - FJ_CONFIG.VEL_BASE) * diff;
      S.distanzaPx += S.vel * dt;

      /* fisica verticale */
      S.vy += FJ_CONFIG.GRAVITA * dt;
      if (S.spinta) S.vy -= FJ_CONFIG.SPINTA * dt;
      S.vy = _clamp(S.vy, -FJ_CONFIG.VY_MAX, FJ_CONFIG.VY_MAX);
      S.y += S.vy * dt;

      /* pendolo: il pallone si inclina seguendo la velocita' verticale */
      var inclTarget = _clamp(S.vy / FJ_CONFIG.VY_MAX, -1, 1) * 0.16;
      S.inclinazione += (inclTarget - S.inclinazione) * Math.min(1, dt * 8);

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

      /* traguardi parziali: campanella e banner */
      var dmOra = S.distanzaPx / FJ_CONFIG.PX_PER_M;
      if (!traguardiFatti[500] && dmOra >= 500) { traguardiFatti[500] = true; _sfx("campanella"); _etichetta(PX + 20, S.y - 30, "500 m"); _fx("ripple", PX, S.y - 20, "#FFE08A"); _fx("pulse", 1.02, 200); }
      if (!traguardiFatti[1000] && dmOra >= 1000) { traguardiFatti[1000] = true; _sfx("campanella"); _etichetta(PX + 20, S.y - 30, "1000 m"); _fx("ripple", PX, S.y - 20, "#FFE08A"); _fx("pulse", 1.02, 200); }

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

        /* whoosh quasi-schivata */
        if (!o.sfiorato && sx > PX - 40 && sx < PX + 40 && S.invuln <= 0) {
          var ddxS = PX - _clamp(PX, sx, sx + o.w);
          var ddyS = S.y - _clamp(S.y, o.y, o.y + o.h);
          if (ddxS * ddxS + ddyS * ddyS < 26 * 26) {
            o.sfiorato = true;
            _sfx("rimbalzo");
            _sparks(PX + 12, S.y, 4, "#ffffff");
            _fx("flash", 0.05, 90);
            _fx("pulse", 1.02, 160);
          }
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

      /* monete con campo magnetico (attrazione entro 30 px) */
      for (var k = monete.length - 1; k >= 0; k--) {
        var c = monete[k];
        var scx = c.x - cam;
        if (scx < -30) { monete.splice(k, 1); continue; }
        var mdx = scx - PX, mdy = c.y - S.y;
        var dist2 = mdx * mdx + mdy * mdy;
        if (dist2 < 30 * 30 && dist2 > 1) {
          var dist = Math.sqrt(dist2);
          var tira = (30 - dist) / 30 * 90 * dt;
          c.x -= (mdx / dist) * tira;
          c.y -= (mdy / dist) * tira;
          mdx = c.x - cam - PX; mdy = c.y - S.y;
          dist2 = mdx * mdx + mdy * mdy;
        }
        if (dist2 < 22 * 22) {
          monete.splice(k, 1);
          S.monetePrese++;
          _sfx("monetina");
          _sparks(scx, c.y, 6, "#ffd166");
          _anello(scx, c.y, "#ffd166");
          _etichetta(scx, c.y - 8, "+1");
          _fx("ripple", scx, c.y, "#ffd166");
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

    var _fondFJ = null;
    function _disegnaSfondo() {
      if (!_fondFJ) {
        _fondFJ = document.createElement("canvas");
        _fondFJ.width = W; _fondFJ.height = H;
        var fg = _fondFJ.getContext("2d");
        /* v1.4.3: cielo piu' scuro (#8FB8DA -> #B3D2E8 -> #E4D7B6) per dare
           contrasto agli ostacoli chiari (saetta, fiamma, eliche, monete) */
        var g = fg.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, "#8FB8DA");
        g.addColorStop(0.52, "#B3D2E8");
        g.addColorStop(1, "#E4D7B6");
        fg.fillStyle = g; fg.fillRect(0, 0, W, H);
        /* sole in alto a destra con alone a due raggi (attenuato) */
        var s = fg.createRadialGradient(268, 46, 4, 268, 46, 96);
        s.addColorStop(0, "rgba(255,255,255,0.55)");
        s.addColorStop(0.28, "rgba(255,246,214,0.40)");
        s.addColorStop(1, "rgba(255,246,214,0)");
        fg.fillStyle = s;
        fg.beginPath(); fg.arc(268, 46, 96, 0, Math.PI * 2); fg.fill();
      }
      ctx.drawImage(_fondFJ, 0, 0);

      /* nuvolette in parallasse (strato lento), piu' trasparenti sul cielo scuro */
      var off = (S.distanzaPx * 0.10) % 220;
      for (var i = -1; i < 3; i++) {
        var cx = i * 220 - off + 60;
        var cy = 80 + ((i + 4) % 3) * 54;
        ctx.fillStyle = "rgba(255,255,255,0.55)";
        ctx.beginPath(); ctx.ellipse(cx, cy, 34, 12, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(cx + 26, cy + 4, 22, 9, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "rgba(160,196,224,0.40)";
        ctx.beginPath(); ctx.ellipse(cx, cy + 8, 36, 6, 0, 0, Math.PI * 2); ctx.fill();
      }

      /* citta' lontana in controluce, due strati (pastello sul chiaro) */
      _disegnaCitta("rgba(126,146,194,0.48)", 0.18, SUOLO_Y, 40, 46, 120);
      _disegnaCitta("rgba(98,120,172,0.75)", 0.34, SUOLO_Y, 52, 70, 160);

      /* foschia all'orizzonte: stacca il suolo dal cielo, ma lieve */
      var hz = ctx.createLinearGradient(0, SUOLO_Y - 70, 0, SUOLO_Y);
      hz.addColorStop(0, "rgba(255,255,255,0)");
      hz.addColorStop(1, "rgba(255,255,255,0.25)");
      ctx.fillStyle = hz;
      ctx.fillRect(0, SUOLO_Y - 70, W, 70);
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
      var g = ctx.createLinearGradient(0, SUOLO_Y, 0, H);
      g.addColorStop(0, "#F2D9A8");
      g.addColorStop(1, "#D9B77E");
      ctx.fillStyle = g;
      ctx.fillRect(0, SUOLO_Y, W, H - SUOLO_Y);
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.fillRect(0, SUOLO_Y, W, 2);
      ctx.fillStyle = "rgba(120,90,50,0.35)";
      ctx.fillRect(0, SUOLO_Y + 2, W, 2);
      /* strisce che scorrono: danno velocita' al terreno */
      ctx.fillStyle = "rgba(150,110,60,0.18)";
      for (var i = 0; i < 12; i++) {
        var x = (i * 34 - (S.distanzaPx % 408) + 408) % 408 - 20;
        ctx.fillRect(x, SUOLO_Y + 12 + (i % 3) * 7, 16, 2);
      }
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
          /* ombra di contatto leggera */
          ctx.fillStyle = "rgba(60,44,84,0.12)";
          ctx.beginPath();
          ctx.ellipse(cxu, cyu + 12, 12, 3, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "rgba(255,255,255,0.16)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(sx + o.w + 6, cyu - 3); ctx.lineTo(sx + o.w + 26, cyu - 3);
          ctx.moveTo(sx + o.w + 8, cyu + 3); ctx.lineTo(sx + o.w + 22, cyu + 3);
          ctx.stroke();
          /* ali */
          ctx.fillStyle = "#33405e";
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
          ctx.fillStyle = "#242a36";
          ctx.beginPath();
          ctx.ellipse(cxu, cyu, 9, 5, 0, 0, Math.PI * 2);
          ctx.fill();
          /* bordo chiaro: stacca la sagoma dal cielo (v1.4.3: 0.70) */
          ctx.strokeStyle = "rgba(255,255,255,0.70)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.ellipse(cxu, cyu, 9, 5, 0, 0, Math.PI * 2);
          ctx.stroke();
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
          /* ombra di contatto */
          ctx.fillStyle = "rgba(60,44,84,0.10)";
          ctx.beginPath();
          ctx.ellipse(cxd, o.y + o.h + 8, o.w * 0.4, 4, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "rgba(255,255,255,0.75)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(cxd - 16 - spin, o.y - 6); ctx.lineTo(cxd - 16 + spin, o.y - 6);
          ctx.moveTo(cxd + 16 - spin, o.y - 6); ctx.lineTo(cxd + 16 + spin, o.y - 6);
          ctx.stroke();
          ctx.fillStyle = "#2f3648";
          ctx.fillRect(sx, o.y, o.w, o.h);
          ctx.strokeStyle = "rgba(255,255,255,0.45)";
          ctx.lineWidth = 1;
          ctx.strokeRect(sx + 0.5, o.y + 0.5, o.w - 1, o.h - 1);
          ctx.fillStyle = "#7c85a0";
          ctx.fillRect(sx + 3, o.y + 2, o.w - 6, 2);
          ctx.fillStyle = "#1c2233";
          ctx.fillRect(sx + 4, o.y + o.h - 3, o.w - 8, 3);
          ctx.fillStyle = (Math.floor(t * 4 + i) % 2) ? "#ff5a4a" : "#7a2020";
          ctx.beginPath(); ctx.arc(sx + o.w - 5, o.y + 5, 2, 0, Math.PI * 2); ctx.fill();
        } else if (o.tipo === "fiamma") {
          /* getto di fuoco dal suolo */
          var cxf = sx + o.w / 2, base = o.y + o.h, top = o.y;
          ctx.fillStyle = "#4b5563";
          ctx.fillRect(sx - 6, SUOLO_Y - 4, o.w + 12, 6);
          var g2 = ctx.createLinearGradient(0, base, 0, top);
          g2.addColorStop(0, "rgba(255,245,170,0.98)");
          g2.addColorStop(0.45, "rgba(255,150,40,0.95)");
          g2.addColorStop(1, "rgba(226,66,18,0.55)");
          var fl = Math.sin(t * 14 + i) * 3;
          ctx.beginPath();
          ctx.moveTo(cxf - 9, base);
          ctx.quadraticCurveTo(cxf - 8 + fl, (base + top) / 2, cxf + fl, top);
          ctx.quadraticCurveTo(cxf + 8 + fl, (base + top) / 2, cxf + 9, base);
          ctx.closePath();
          ctx.fillStyle = g2;
          ctx.fill();
          /* contorno scuro: la fiamma resta leggibile sul chiaro */
          ctx.strokeStyle = "rgba(120,40,10,0.55)";
          ctx.lineWidth = 1;
          ctx.stroke();
        } else {
          /* fulmine: nuvola in alto + saetta a zig-zag */
          var cxl = sx + o.w / 2;
          var puls = 0.55 + 0.45 * Math.abs(Math.sin(t * 11 + i * 1.3));
          ctx.fillStyle = "#4a4f6b";
          ctx.beginPath();
          ctx.ellipse(cxl - 8, o.y + 4, 15, 9, 0, 0, Math.PI * 2);
          ctx.ellipse(cxl + 16, o.y + 4, 15, 9, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "rgba(255,255,255,0.45)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.ellipse(cxl - 8, o.y + 4, 15, 9, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.ellipse(cxl + 16, o.y + 4, 15, 9, 0, 0, Math.PI * 2);
          ctx.stroke();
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
          /* v1.4.3: contorno scuro prima dello spessore ciano, cosi' la saetta
             non sparisce sul cielo chiaro */
          ctx.strokeStyle = "rgba(150,110,20,0.55)";
          ctx.lineWidth = 4;
          ctx.stroke();
          /* spessore ciano + lama bianca */
          ctx.strokeStyle = "rgba(127,231,255,0.55)";
          ctx.lineWidth = 3;
          ctx.stroke();
          ctx.strokeStyle = "rgba(255,255,255,0.9)";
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
        ctx.fillStyle = "rgba(226,168,40,0.20)";
        ctx.beginPath(); ctx.arc(sx, c.y, 9, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#ffd166";
        ctx.beginPath(); ctx.ellipse(sx, c.y, rx, 6.5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#a67c00";
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(sx, c.y, rx, 6.5, 0, 0, Math.PI * 2); ctx.stroke();
        if (rx > 3.5) {
          ctx.fillStyle = "#fff0a8";
          ctx.beginPath(); ctx.ellipse(sx - rx * 0.25, c.y - 2, rx * 0.3, 2, 0, 0, Math.PI * 2); ctx.fill();
        }
      }
    }

    /* Il pallone aerostatico, con pendolo: S.y e' il centro per la collisione */
    function _disegnaPilota() {
      var x = PX, y = S.y;
      if (S.invuln > 0 && Math.floor(_ora() / 90) % 2 === 0) return;

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(S.inclinazione);
      ctx.translate(-x, -y);

      /* corde */
      ctx.strokeStyle = "rgba(120,80,60,0.55)";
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
      ctx.fillStyle = "#E0442E";
      ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
      ctx.fillStyle = "#FFE7C2";
      ctx.fillRect(cx - 8, cy - ry, 5, ry * 2);
      ctx.fillRect(cx + 3, cy - ry, 5, ry * 2);
      ctx.fillStyle = "rgba(255,255,255,0.22)";
      ctx.beginPath();
      ctx.ellipse(cx - 6, cy - 7, 6, 4, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = "rgba(120,30,20,0.55)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();

      /* bruciatore acceso mentre si sale */
      if (S.spinta) {
        var f = 1 + Math.abs(Math.sin(_ora() / 40)) * 0.6;
        var fg = ctx.createLinearGradient(0, y + 2, 0, y - 4 - (f - 1) * 4);
        fg.addColorStop(0, "#FFF1B0");
        fg.addColorStop(0.5, "#FF9A3D");
        fg.addColorStop(1, "#7FE7FF");
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.moveTo(x - 3, y + 2);
        ctx.lineTo(x, y - 4 - (f - 1) * 4);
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
      ctx.strokeStyle = "rgba(0,0,0,0.35)";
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

      ctx.restore();
    }

    function _disegnaEffetti() {
      /* anelli */
      for (var a = 0; a < S.anelli.length; a++) {
        var an = S.anelli[a];
        ctx.globalAlpha = Math.max(0, Math.min(1, an.vita / 0.22));
        ctx.strokeStyle = an.colore;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(an.x, an.y, an.r, 0, Math.PI * 2); ctx.stroke();
      }
      /* particelle */
      for (var i = 0; i < S.particelle.length; i++) {
        var p = S.particelle[i];
        ctx.globalAlpha = Math.max(0, Math.min(1, p.vita * 3));
        ctx.fillStyle = p.colore;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      var font = (window.CYS_HUD ? window.CYS_HUD.FONT : "'Segoe UI', sans-serif");
      ctx.font = "bold 11px " + font;
      ctx.textAlign = "center";
      for (var k = 0; k < S.etichette.length; k++) {
        var e = S.etichette[k];
        ctx.globalAlpha = Math.max(0, Math.min(1, e.vita * 1.7));
        ctx.fillStyle = "#8a5a00";
        ctx.fillText(e.testo, e.x, e.y);
      }
      ctx.globalAlpha = 1;
      ctx.textAlign = "left";
    }

    /* HUD unica CYS_HUD: fascia 30 px (metri | avanzamento | monete) + vite */
    function _disegnaHUD() {
      if (!window.CYS_HUD) return;
      /* M5.7: la fascia (30 px) la disegna CYS_HUD.fascia: via il velo manuale da 22 px */
      var z = CYS_HUD.fascia(ctx, W);
      var dm = Math.floor(S.distanzaPx / FJ_CONFIG.PX_PER_M);
      CYS_HUD.voce(ctx, z.xo, z.y, "metri", dm);

      /* barra di avanzamento al centro, sotto la scritta del tempo */
      var prog = _clamp(dm / FJ_CONFIG.DISTANZA_TRAGUARDO_M, 0, 1);
      var bw = 96, bx = z.xc - bw / 2, by = z.h - 5;
      ctx.fillStyle = "rgba(255,255,255,0.18)";
      ctx.fillRect(bx, by, bw, 4);
      ctx.fillStyle = "#ffd166";
      ctx.fillRect(bx, by, bw * prog, 4);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(bx + bw - 2, by - 1, 2, 6);

      /* monete a destra (davanti ai pip vita, che stanno subito a sinistra) */
      CYS_HUD.vite(ctx, z.xd, z.y, S.vite, FJ_CONFIG.VITE_INIZIALI, "#ff4b3e");
      var font = (window.CYS_HUD ? CYS_HUD.FONT : "'Segoe UI', sans-serif");
      ctx.save();
      ctx.textAlign = "right";
      ctx.textBaseline = "alphabetic";
      ctx.font = "bold 12px " + font;
      ctx.fillStyle = CYS_HUD.COLORI.TENUE;
      ctx.fillText("\u25CF " + S.monetePrese, z.xd - 4 * 11 - 8, z.y);
      ctx.restore();

      /* audio in basso a destra */
      if (window.H2_AUDIO && typeof window.H2_AUDIO.eMuto === "function") {
        CYS_HUD.nota(ctx, W - 8, H - 6,
          window.H2_AUDIO.eMuto() ? "[H] audio OFF" : "[H] audio ON", "right");
      }
    }

    function _disegnaAvvio() {
      if (S.iniziata || S.finita) return;
      var font = (window.CYS_HUD ? window.CYS_HUD.FONT : "'Segoe UI', sans-serif");
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(46,32,66,0.92)";
      ctx.font = "bold 13px " + font;
      ctx.fillText("tieni premuto per salire", W / 2, H * 0.62);
      ctx.font = "11px " + font;
      ctx.fillStyle = "rgba(46,32,66,0.62)";
      ctx.fillText("lascia per scendere \u00b7 evita fulmini e fiamme", W / 2, H * 0.62 + 18);
      ctx.textAlign = "left";
    }

    function _disegnaOverlay(risolto) {
      var font = (window.CYS_HUD ? window.CYS_HUD.FONT : "'Segoe UI', sans-serif");
      ctx.fillStyle = "rgba(18,14,34,0.78)";
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = "center";
      ctx.fillStyle = "#f0ede6";
      ctx.font = "bold 20px " + font;
      var titolo = risolto ? "TRAGUARDO!"
        : (S.esito === "tempo" ? "TEMPO SCADUTO" : "INCIDENTE!");
      ctx.fillText(titolo, W / 2, 190);
      ctx.font = "14px " + font;
      ctx.fillStyle = "#ffd166";
      ctx.fillText(Math.round(S.distanzaPx / FJ_CONFIG.PX_PER_M) + " m \u00b7 " +
                   S.monetePrese + " monete \u00b7 " + S.ostacoliSuperati + " ostacoli",
                   W / 2, 220);
      ctx.fillText(Math.round(S.tempo) + " s", W / 2, 242);
      ctx.font = "24px " + font;
      ctx.fillText(risolto ? "\uD83E\uDD73\uD83C\uDFC6" : "\uD83D\uDCA5", W / 2, 292);
      ctx.textAlign = "left";
    }

    /* ------------------------------- loop --------------------------------- */

    var _ultimo = 0, _rafId = 0;
    function _frame(ts) {
      if (!_ultimo) _ultimo = ts;
      var dt = Math.min(0.033, (ts - _ultimo) / 1000);
      _ultimo = ts;

      /* micro slow-mo sul colpo */
      if (S.slowmo > 0) { S.slowmo -= dt; dt *= 0.55; }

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

  /* --------------------- dati del percorso per le simulazioni -------------- */
  /* giochi.js la usa per la simulazione amici sui dati veri del percorso.
     M5.4.1: stesso ordine e stesso numero di estrazioni del generatore vero
     (_generaOstacoliFinoA / _generaMoneteFinoA), stessi limiti di generazione. */
  window.FJ_infoPercorso = function (seed) {
    var s = (seed >>> 0);
    var rng = _mulberry32(((s) ^ 0xF1E7A2) >>> 0);
    var rngM = _mulberry32(((s) ^ 0x30FFEE) >>> 0);
    var pxPorM = FJ_CONFIG.PX_PER_M;
    var limiteOst = FJ_CONFIG.DISTANZA_TRAGUARDO_M * pxPorM + FJ_CONFIG.LARGHEZZA + 280;
    var limiteMon = FJ_CONFIG.DISTANZA_TRAGUARDO_M * pxPorM + FJ_CONFIG.LARGHEZZA + 220;
    var prossimoX = FJ_CONFIG.PRIMI_METRI_GENTILI * pxPorM + 320;
    var nOst = 0;
    while (prossimoX < limiteOst) {
      var dm = prossimoX / pxPorM;
      var diff = Math.min(1, dm / FJ_CONFIG.DISTANZA_TRAGUARDO_M);
      var r = rng();
      if (r < 0.34) rng();
      else if (r < 0.68) rng();
      else if (r < 0.90) { rng(); rng(); }
      else rng();
      nOst++;
      prossimoX += 320 - diff * 60 + rng() * 140;
    }
    var moneteX = 260, nMon = 0;
    while (moneteX < limiteMon) {
      if (rngM() < 0.78) {
        var n = 3 + Math.floor(rngM() * 4);
        rngM(); rngM();                 /* baseY, arco */
        nMon += n;
      }
      moneteX += 170 + rngM() * 150;
    }
    return { nOstacoli: Math.max(1, nOst), nMonete: Math.max(1, nMon) };
  };

  window.FJ_CONFIG = FJ_CONFIG;
  window.avviaFlyJet = _avvia;

})();
