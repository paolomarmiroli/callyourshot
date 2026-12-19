"use strict";
/* ============================================================================
   CallYourShot — js/clevermole/clevermole.js
   M4.1 v1.0 — Clever Mole
   ----------------------------------------------------------------------------
   Talpa che scava gallerie, gonfia i nemici con la pompa e fa cadere i massi.
   Ispirato al genere arcade dello scavatore; personaggi e grafica originali.
   CONTRATTO:
     window.avviaCleverMole(seed, fine [, contenitore])
       fine -> { risolto, punti 0-100, dettaglio,
                 extra: { nemici_sgonfiati, nemici_totali, gemme, sassi_caduti,
                          profondita_m, durata_s, vite_perse, causa } }
   CONTROLLI:
     - trascina (mouse/dito) per scavare verso il punto indicato
     - tieni premuto SU un nemico (con la talpa vicina) per gonfiarlo:
       3 stadi e scoppia; se sposti il dito si sgonfia
     - frecce: passo singolo (comodo su desktop) · H: audio on/off
   FINE RUN: 3 vite perse oppure 300 s. Se sgonfi tutti i nemici la partita
   CONTINUA (si scavano gemme e si fanno cadere massi fino al tetto tempo);
   "risolto" resta vero perché tutti i nemici sono stati sgonfiati.
   PUNTI (max 100): nemici sgonfiati/totali x55 + gemme x3 (max 15)
     + massi su nemico x5 (max 10) + completato 10 + bonus tempo 5 (tutti i
     nemici entro meta' tetto, 150 s).
   CAMPO: 10x12 celle (32x40 px), generato dal seed del giorno.
   ============================================================================ */
(function () {

  var CM_CONFIG = {
    LARGHEZZA: 320, ALTEZZA: 480,
    COLONNE: 10, RIGHE: 12,
    CELLA_W: 32, CELLA_H: 40,
    VEL_TALPA: 130,               /* px/s di scavo */
    VEL_NEMICO: 52,               /* px/s base */
    VEL_NEMICO_MAX: 108,          /* px/s quando tutti i nemici sono quasi sgonfiati */
    VEL_MASSO: 300,               /* px/s di caduta masso */
    ATTESA_MASSO: 0.40,           /* s di "scricchiolio" prima di cadere */
    VITE_INIZIALI: 3,
    TETTO_TEMPO_S: 300,           /* 5 minuti */
    N_NEMICI_MIN: 6, N_NEMICI_MAX: 10,
    N_MASSI: 7,
    N_GEMME: 5,
    POMPA_TEMPO: 0.45,            /* s per stadio di gonfiaggio */
    POMPA_STADI: 3,
    INVULNERABILE_S: 1.6,
    RAGGIO_POMPA: 28,             /* px: il dito deve essere sul nemico */
    RAGGIO_VICINO: 54,            /* px: la talpa deve essere vicina */
    Punti: { nemici: 55, gemma: 3, gemma_max: 15, masso: 5, masso_max: 10,
             completato: 10, tempo: 5 }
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

  /* --------------------------- generazione campo -------------------------- */

  function _generaCampo(seed) {
    var rng = _mulberry32(((seed >>> 0) ^ 0xC1E7E2) >>> 0);
    var COL = CM_CONFIG.COLONNE, RIG = CM_CONFIG.RIGHE;
    var celle = [];
    for (var r = 0; r < RIG; r++) {
      var fila = [];
      for (var c = 0; c < COL; c++) fila.push({ scavata: false, masso: false, gemma: false });
      celle.push(fila);
    }
    function k(c, r) { return c + "," + r; }
    var occupate = {};
    var startC = Math.floor(COL / 2), startR = 0;

    /* massi: righe 3..RIG-2 */
    var massi = [];
    var guardia = 0;
    while (massi.length < CM_CONFIG.N_MASSI && guardia++ < 400) {
      var mc = Math.floor(rng() * COL);
      var mr = 3 + Math.floor(rng() * (RIG - 4));
      if (celle[mr][mc].masso || occupate[k(mc, mr)]) continue;
      if (Math.abs(mc - startC) <= 1 && mr <= 3) continue;
      celle[mr][mc].masso = true;
      occupate[k(mc, mr)] = true;
      massi.push({ gc: mc, gr: mr, yoff: 0, cadendo: false, attesa: 0 });
    }

    /* nemici: righe 2..RIG-1 */
    var nNem = CM_CONFIG.N_NEMICI_MIN +
               Math.floor(rng() * (CM_CONFIG.N_NEMICI_MAX - CM_CONFIG.N_NEMICI_MIN + 1));
    var nemici = [];
    guardia = 0;
    while (nemici.length < nNem && guardia++ < 600) {
      var ec = Math.floor(rng() * COL);
      var er = 2 + Math.floor(rng() * (RIG - 2));
      if (celle[er][ec].masso || occupate[k(ec, er)]) continue;
      occupate[k(ec, er)] = true;
      nemici.push({
        gc: ec, gr: er,
        x: (ec + 0.5) * CM_CONFIG.CELLA_W,
        y: (er + 0.5) * CM_CONFIG.CELLA_H,
        tipo: rng() < 0.6 ? "lombrico" : "grillo",
        ang: rng() * Math.PI * 2,
        timer: 0.4 + rng() * 1.2,
        puff: 0
      });
    }

    /* gemme: righe 1..RIG-1 */
    var gemme = [], gCount = 0;
    guardia = 0;
    while (gCount < CM_CONFIG.N_GEMME && guardia++ < 400) {
      var gc = Math.floor(rng() * COL);
      var gr = 1 + Math.floor(rng() * (RIG - 1));
      if (celle[gr][gc].masso || occupate[k(gc, gr)] || celle[gr][gc].gemma) continue;
      celle[gr][gc].gemma = true;
      gemme.push({ c: gc, r: gr });
      gCount++;
    }

    return { celle: celle, massi: massi, nemici: nemici, gemme: gemme,
             startC: startC, startR: startR, nNemici: nemici.length,
             nGemme: gemme.length };
  }

  /* ------------------------------ il gioco -------------------------------- */

  function _avvia(seed, fine, contenitore) {

    contenitore = contenitore ||
                  document.querySelector("#cornice-clevermole") ||
                  document.querySelector('[data-slot="clevermole"]') ||
                  document.getElementById("cornice-gioco") ||
                  document.body;
    if (typeof fine !== "function") {
      throw new Error("[Clever Mole] manca la callback fine(runEnd)");
    }

    /* Cornice dimensionata PRIMA del canvas (stessa cura degli altri giochi). */
    contenitore.style.width = "100%";
    contenitore.style.maxWidth = "380px";
    contenitore.style.margin = "0 auto";
    var largh = Math.min(contenitore.clientWidth || 380, 380);
    var alt = Math.min(Math.round(largh * CM_CONFIG.ALTEZZA / CM_CONFIG.LARGHEZZA),
                       Math.round(window.innerHeight * 0.85));
    var larghezzaFinale = Math.round(alt * CM_CONFIG.LARGHEZZA / CM_CONFIG.ALTEZZA);
    var canvas = document.createElement("canvas");
    canvas.id = "clevermole-canvas";
    canvas.width = CM_CONFIG.LARGHEZZA;
    canvas.height = CM_CONFIG.ALTEZZA;
    canvas.style.width = larghezzaFinale + "px";
    canvas.style.height = alt + "px";
    canvas.style.display = "block";
    canvas.style.margin = "0 auto";
    canvas.style.touchAction = "none";
    canvas.style.background = "#17131f";
    canvas.style.borderRadius = "12px";
    contenitore.innerHTML = "";
    contenitore.appendChild(canvas);

    var ctx = canvas.getContext("2d");
    var W = CM_CONFIG.LARGHEZZA, H = CM_CONFIG.ALTEZZA;
    var COL = CM_CONFIG.COLONNE, RIG = CM_CONFIG.RIGHE;
    var CW = CM_CONFIG.CELLA_W, CH = CM_CONFIG.CELLA_H;

    var seedN = (typeof seed === "number") ? seed : 42;
    var campo = _generaCampo(seedN);
    var celle = campo.celle, massi = campo.massi, nemici = campo.nemici;

    var S = {
      tempo: 0,
      vite: CM_CONFIG.VITE_INIZIALI,
      vitePerse: 0,
      nemiciSgonfiati: 0,
      nemiciTotali: campo.nNemici,
      gemme: 0,
      gemmeTotali: campo.nGemme,
      sassi: 0,
      profonditaMax: 0,
      invuln: 0,
      finita: false,
      esito: "",
      mole: {
        x: (campo.startC + 0.5) * CW,
        y: (campo.startR + 0.5) * CH,
        gc: campo.startC, gr: campo.startR
      },
      percorso: [],
      punt: { x: 0, y: 0, attivo: false },
      tRiprova: 0,
      pompando: null,
      particelle: [],
      etichette: [],
      rngGioco: _mulberry32(((seedN >>> 0) ^ 0x9E3779B9) >>> 0),
      flashDanno: 0,
      bannerTutti: 0
    };
    celle[campo.startR][campo.startC].scavata = true;

    /* ------------------------------ audio --------------------------------- */

    function _sfx(nome) {
      if (window.H2_AUDIO && typeof window.H2_AUDIO[nome] === "function") {
        try { window.H2_AUDIO[nome](); } catch (e) { /* audio non critico */ }
      }
    }

    /* ------------------------------ BFS ----------------------------------- */

    function _bfs(sc, sr, tc, tr) {
      var q = [{ c: sc, r: sr }];
      var seen = {}; var came = {};
      var key = function (c, r) { return c + "," + r; };
      seen[key(sc, sr)] = true;
      var best = { c: sc, r: sr }, bestD = Math.abs(sc - tc) + Math.abs(sr - tr);
      var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      while (q.length) {
        var cur = q.shift();
        var d = Math.abs(cur.c - tc) + Math.abs(cur.r - tr);
        if (d < bestD) { bestD = d; best = cur; }
        if (d === 0) break;
        for (var i = 0; i < 4; i++) {
          var nc = cur.c + dirs[i][0], nr = cur.r + dirs[i][1];
          if (nc < 0 || nc >= COL || nr < 0 || nr >= RIG) continue;
          var kk = key(nc, nr);
          if (seen[kk]) continue;
          if (celle[nr][nc].masso) continue;
          seen[kk] = true;
          came[kk] = cur;
          q.push({ c: nc, r: nr });
        }
      }
      /* se la cella bersaglio non è raggiungibile (masso), si va alla
         cella raggiungibile più vicina */
      var path = [];
      var node = best;
      var g = 0;
      while (!(node.c === sc && node.r === sr) && g++ < 500) {
        path.unshift({ c: node.c, r: node.r });
        node = came[key(node.c, node.r)];
        if (!node) break;
      }
      return path;
    }

    /* ----------------------------- input ---------------------------------- */

    function _puntDaEvento(e) {
      var rect = canvas.getBoundingClientRect();
      var sx = W / rect.width, sy = H / rect.height;
      S.punt.x = _clamp((e.clientX - rect.left) * sx, 0, W - 1);
      S.punt.y = _clamp((e.clientY - rect.top) * sy, 0, H - 1);
    }
    canvas.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      if (window.H2_AUDIO && typeof window.H2_AUDIO.avvia === "function") {
        try { window.H2_AUDIO.avvia(); } catch (err) {}
      }
      S.punt.attivo = true;
      _puntDaEvento(e);
      S.tRiprova = 0;
    });
    canvas.addEventListener("pointermove", function (e) {
      if (!S.punt.attivo) return;
      e.preventDefault();
      _puntDaEvento(e);
    });
    function _finePunt() {
      S.punt.attivo = false;
      S.percorso = [];
    }
    canvas.addEventListener("pointerup", _finePunt);
    canvas.addEventListener("pointercancel", _finePunt);
    canvas.addEventListener("pointerleave", function () { if (!S.punt.attivo) return; });
    window.addEventListener("pointerup", function () { S.punt.attivo = false; });

    window.addEventListener("keydown", function (ev) {
      if (ev.code === "KeyH" && window.H2_AUDIO && typeof window.H2_AUDIO.toggleMute === "function") {
        window.H2_AUDIO.toggleMute();
      }
      var dc = 0, dr = 0;
      if (ev.code === "ArrowLeft") dc = -1;
      else if (ev.code === "ArrowRight") dc = 1;
      else if (ev.code === "ArrowUp") dr = -1;
      else if (ev.code === "ArrowDown") dr = 1;
      else return;
      ev.preventDefault();
      var nc = _clamp(S.mole.gc + dc, 0, COL - 1);
      var nr = _clamp(S.mole.gr + dr, 0, RIG - 1);
      if (!celle[nr][nc].masso) S.percorso = [{ c: nc, r: nr }];
    });

    /* --------------------------- effetti -------------------------------- */

    function _sparks(x, y, n, colore) {
      for (var i = 0; i < n; i++) {
        var a = Math.random() * Math.PI * 2;
        var sp = 40 + Math.random() * 110;
        S.particelle.push({
          x: x, y: y,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 20,
          vita: 0.28 + Math.random() * 0.32,
          r: 1 + Math.random() * 2.2,
          colore: colore || "#ffd166"
        });
      }
    }
    function _etichetta(x, y, testo) {
      S.etichette.push({ x: x, y: y, testo: testo, vita: 0.9 });
    }
    function _aggiornaParticelle(dt) {
      for (var i = S.particelle.length - 1; i >= 0; i--) {
        var p = S.particelle[i];
        p.vita -= dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 200 * dt;
        if (p.vita <= 0) S.particelle.splice(i, 1);
      }
      for (var j = S.etichette.length - 1; j >= 0; j--) {
        var e = S.etichette[j];
        e.vita -= dt; e.y -= 22 * dt;
        if (e.vita <= 0) S.etichette.splice(j, 1);
      }
    }

    /* --------------------------- regole ---------------------------------- */

    function _arrivaCella(c, r) {
      celle[r][c].scavata = true;
      if (r > S.profonditaMax) S.profonditaMax = r;
      if (celle[r][c].gemma) {
        celle[r][c].gemma = false;
        S.gemme++;
        _sfx("monetina");
        var gx = (c + 0.5) * CW, gy = (r + 0.5) * CH;
        _etichetta(gx, gy - 6, "+1");
        _sparks(gx, gy, 8, "#39d5ff");
      }
    }

    function _muoviTalpa(dt) {
      if (S.percorso.length === 0) return;
      var nx = S.percorso[0];
      var tx = (nx.c + 0.5) * CW, ty = (nx.r + 0.5) * CH;
      var dx = tx - S.mole.x, dy = ty - S.mole.y;
      var d = Math.sqrt(dx * dx + dy * dy);
      var passo = CM_CONFIG.VEL_TALPA * dt;
      if (d <= passo || d < 0.01) {
        S.mole.x = tx; S.mole.y = ty;
        S.mole.gc = nx.c; S.mole.gr = nx.r;
        S.percorso.shift();
        _arrivaCella(nx.c, nx.r);
      } else {
        S.mole.x += dx / d * passo;
        S.mole.y += dy / d * passo;
      }
    }

    function _sgonfiaNemico(idx, daMasso) {
      var e = nemici[idx];
      if (!e) return;
      var colore = daMasso ? "#9aa0a8" : (e.tipo === "lombrico" ? "#ff7a90" : "#8ad14b");
      _sparks(e.x, e.y, daMasso ? 16 : 10 + Math.round(e.puff * 3), colore);
      _etichetta(e.x, e.y - 10, daMasso ? "SASSATA!" : "+1");
      nemici.splice(idx, 1);
      S.nemiciSgonfiati++;
      S.flashDanno = 0.08;
      if (daMasso) S.sassi++;
      _sfx("monetina");
      if (S.nemiciSgonfiati >= S.nemiciTotali && !S.bannerTutti) {
        S.bannerTutti = 1;
        _etichetta(W / 2 - 30, 150, "TUTTI SGONFIATI!");
        _sparks(W / 2, 170, 40, "#ffd166");
        _sfx("traguardo");
      }
    }

    function _talpaMuore() {
      if (S.invuln > 0 || S.finita) return;
      S.vite--; S.vitePerse++;
      S.flashDanno = 0.25;
      _sfx("morte");
      S.percorso = [];
      if (S.vite <= 0) {
        S.esito = "vite";
        _chiudi();
        return;
      }
      S.mole.gc = campo.startC; S.mole.gr = campo.startR;
      S.mole.x = (campo.startC + 0.5) * CW;
      S.mole.y = (campo.startR + 0.5) * CH;
      S.invuln = CM_CONFIG.INVULNERABILE_S;
      S.pompando = null;
    }

    function _massoColpisce(m, x, y) {
      /* nemici sotto il masso */
      for (var i = nemici.length - 1; i >= 0; i--) {
        var e = nemici[i];
        if (e.x >= x - 6 && e.x <= x + CW + 6 && e.y >= y - 4 && e.y <= y + CH + 4) {
          _sgonfiaNemico(i, true);
        }
      }
      /* la talpa sotto il masso */
      if (S.invuln <= 0 && !S.finita) {
        var mx = S.mole.x, my = S.mole.y;
        if (mx > x - 6 && mx < x + CW + 6 && my > y - 6 && my < y + CH + 6) {
          _talpaMuore();
        }
      }
    }

    function _muoviMassi(dt) {
      for (var i = 0; i < massi.length; i++) {
        var m = massi[i];
        if (!m.cadendo) {
          var rn = m.gr + 1;
          var puo = (rn < RIG) && celle[rn][m.gc].scavata && !celle[rn][m.gc].masso;
          if (!puo) { m.attesa = 0; continue; }
          m.attesa = (m.attesa || 0) + dt;
          if (m.attesa < CM_CONFIG.ATTESA_MASSO) continue;
          /* stacca il masso: la cella di partenza diventa galleria */
          celle[m.gr][m.gc].masso = false;
          celle[m.gr][m.gc].scavata = true;
          m.cadendo = true;
          m.yoff = 0;
          m.attesa = 0;
          _sfx("salto");
        }
        m.yoff += (CM_CONFIG.VEL_MASSO / CH) * dt;
        var topY = (m.gr + m.yoff) * CH;
        var leftX = m.gc * CW;
        _massoColpisce(m, leftX, topY);
        if (S.finita) return;
        while (m.yoff >= 1) { m.yoff -= 1; m.gr += 1; }
        var rNext = m.gr + 1;
        var continua = (rNext < RIG) && celle[rNext][m.gc].scavata && !celle[rNext][m.gc].masso;
        if (!continua) {
          m.cadendo = false; m.yoff = 0;
          if (m.gr < RIG) {
            celle[m.gr][m.gc].masso = true;
            celle[m.gr][m.gc].scavata = false;
          }
          _massoColpisce(m, leftX, m.gr * CH);
          if (S.finita) return;
          _sfx("atterraggio");
        }
      }
    }

    /* ----------------------------- update --------------------------------- */

    function _update(dt) {
      if (S.finita) return;
      S.tempo += dt;
      if (S.invuln > 0) S.invuln -= dt;
      if (S.flashDanno > 0) S.flashDanno -= dt;

      /* percorso verso il puntatore (ricalcolato a intervalli brevi) */
      if (S.punt.attivo) {
        S.tRiprova -= dt;
        if (S.tRiprova <= 0) {
          S.tRiprova = 0.12;
          var tc = _clamp(Math.floor(S.punt.x / CW), 0, COL - 1);
          var tr = _clamp(Math.floor(S.punt.y / CH), 0, RIG - 1);
          S.percorso = _bfs(S.mole.gc, S.mole.gr, tc, tr);
        }
      }

      /* chi c'è sotto il dito? se è un nemico vicino alla talpa -> pompa */
      var pump = null;
      if (S.punt.attivo) {
        var bd = 1e9;
        for (var i = 0; i < nemici.length; i++) {
          var en = nemici[i];
          var dxp = en.x - S.punt.x, dyp = en.y - S.punt.y;
          var dp = Math.sqrt(dxp * dxp + dyp * dyp);
          if (dp >= CM_CONFIG.RAGGIO_POMPA || dp >= bd) continue;
          var dmx = en.x - S.mole.x, dmy = en.y - S.mole.y;
          if (Math.sqrt(dmx * dmx + dmy * dmy) < CM_CONFIG.RAGGIO_VICINO) {
            bd = dp; pump = en;
          }
        }
      }
      S.pompando = pump;

      /* nemici: gonfiaggio, movimento, contatto */
      var rampa = 1;
      if (S.nemiciTotali > 0) {
        rampa = 1 + (CM_CONFIG.VEL_NEMICO_MAX / CM_CONFIG.VEL_NEMICO - 1) *
                    (S.nemiciSgonfiati / S.nemiciTotali);
      }
      var minX = 14, maxX = W - 14, minY = CH * 1.2, maxY = H - 14;
      for (var ei = nemici.length - 1; ei >= 0; ei--) {
        var e = nemici[ei];
        if (pump === e) {
          e.puff += dt / CM_CONFIG.POMPA_TEMPO;
          if (e.puff >= CM_CONFIG.POMPA_STADI) {
            _sgonfiaNemico(ei, false);
            continue;
          }
        } else if (e.puff > 0) {
          e.puff = Math.max(0, e.puff - dt * 1.1);
        }
        var vel = CM_CONFIG.VEL_NEMICO * rampa * (1 - e.puff * 0.25);
        e.timer -= dt;
        if (e.timer <= 0) {
          e.timer = 0.5 + S.rngGioco() * 1.1;
          e.ang = S.rngGioco() * Math.PI * 2;
        }
        e.x += Math.cos(e.ang) * vel * dt;
        e.y += Math.sin(e.ang) * vel * dt;
        if (e.x < minX) { e.x = minX; e.ang = Math.PI - e.ang; }
        if (e.x > maxX) { e.x = maxX; e.ang = Math.PI - e.ang; }
        if (e.y < minY) { e.y = minY; e.ang = -e.ang; }
        if (e.y > maxY) { e.y = maxY; e.ang = -e.ang; }
        e.gc = _clamp(Math.floor(e.x / CW), 0, COL - 1);
        e.gr = _clamp(Math.floor(e.y / CH), 0, RIG - 1);

        /* la talpa viene toccata? */
        if (S.invuln <= 0 && pump !== e) {
          var dxm = e.x - S.mole.x, dym = e.y - S.mole.y;
          if (dxm * dxm + dym * dym < 15 * 15) {
            _talpaMuore();
            if (S.finita) return;
          }
        }
      }

      _muoviTalpa(dt);
      _muoviMassi(dt);
      if (S.finita) return;
      _aggiornaParticelle(dt);

      if (S.tempo >= CM_CONFIG.TETTO_TEMPO_S) {
        S.esito = "tempo";
        _chiudi();
      }
    }

    /* ----------------------------- fine run ------------------------------- */

    function _chiudi() {
      if (S.finita) return;
      S.finita = true;
      var risolto = S.nemiciSgonfiati >= S.nemiciTotali;
      var punti =
        Math.min(CM_CONFIG.Punti.nemici,
                 Math.round(S.nemiciSgonfiati / Math.max(1, S.nemiciTotali) * CM_CONFIG.Punti.nemici)) +
        Math.min(CM_CONFIG.Punti.gemma_max, S.gemme * CM_CONFIG.Punti.gemma) +
        Math.min(CM_CONFIG.Punti.masso_max, S.sassi * CM_CONFIG.Punti.masso) +
        (risolto ? CM_CONFIG.Punti.completato : 0) +
        (risolto && S.tempo <= CM_CONFIG.TETTO_TEMPO_S / 2 ? CM_CONFIG.Punti.tempo : 0);

      var causa = (S.esito === "vite") ? "vite esaurite" : "tempo scaduto";
      var dettaglio = risolto
        ? "tutti i " + S.nemiciTotali + " nemici in " + Math.round(S.tempo) + " s (" + S.gemme + " gemme)"
        : S.nemiciSgonfiati + "/" + S.nemiciTotali + " nemici, " + causa;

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
          nemici_sgonfiati: S.nemiciSgonfiati,
          nemici_totali: S.nemiciTotali,
          gemme: S.gemme,
          sassi_caduti: S.sassi,
          profondita_m: S.profonditaMax,
          durata_s: Math.round(S.tempo),
          vite_perse: S.vitePerse,
          causa: risolto ? "" : causa
        }
      });
    }

    /* ------------------------------ disegno ------------------------------- */

    function _coloreTerra(r) {
      if (r < 2) return r === 0 ? "#2f6e3d" : "#347843";
      if (r < 5) return "#7a5233";
      if (r < 9) return "#6a462b";
      return "#5a3b24";
    }

    function _disegnaCelle() {
      for (var r = 0; r < RIG; r++) {
        for (var c = 0; c < COL; c++) {
          var x = c * CW, y = r * CH;
          if (celle[r][c].scavata) {
            ctx.fillStyle = "#17131f";
            ctx.fillRect(x, y, CW, CH);
            ctx.fillStyle = "rgba(255,255,255,0.03)";
            ctx.fillRect(x, y, CW, 2);
          } else {
            ctx.fillStyle = _coloreTerra(r);
            ctx.fillRect(x, y, CW, CH);
            /* grana leggera della terra */
            ctx.fillStyle = "rgba(0,0,0,0.06)";
            ctx.fillRect(x, y + CH - 3, CW, 3);
          }
          if (celle[r][c].gemma) _disegnaGemma(x + CW / 2, y + CH / 2);
        }
      }
    }

    function _disegnaGemma(cx, cy) {
      var t = _ora() / 1000;
      var pulse = 1 + Math.sin(t * 4 + cx) * 0.08;
      var r = 7 * pulse;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = "rgba(57,213,255,0.25)";
      ctx.beginPath(); ctx.arc(0, 0, r + 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#39d5ff";
      ctx.beginPath();
      ctx.moveTo(0, -r); ctx.lineTo(r * 0.8, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.8, 0);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.7)";
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.8); ctx.lineTo(r * 0.35, -r * 0.1); ctx.lineTo(0, 0);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }

    function _disegnaMassi() {
      var t = _ora() / 1000;
      for (var i = 0; i < massi.length; i++) {
        var m = massi[i];
        var x = m.gc * CW;
        var y = (m.gr + m.yoff) * CH;
        if (!m.cadendo && m.attesa > 0) {
          x += Math.sin(t * 70 + i) * 1.5;
        }
        ctx.fillStyle = "rgba(0,0,0,0.3)";
        ctx.beginPath();
        ctx.ellipse(x + CW / 2, y + CH - 5, CW / 2 - 3, 4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#7b7f88";
        ctx.beginPath();
        ctx.moveTo(x + 4, y + CH - 6);
        ctx.quadraticCurveTo(x + 2, y + 8, x + CW / 2, y + 5);
        ctx.quadraticCurveTo(x + CW - 2, y + 8, x + CW - 4, y + CH - 6);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#9aa0a8";
        ctx.beginPath();
        ctx.ellipse(x + CW / 2 - 3, y + 13, 6, 3.5, -0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(0,0,0,0.3)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + CW / 2, y + 10); ctx.lineTo(x + CW / 2 - 4, y + 20);
        ctx.lineTo(x + CW / 2 + 2, y + 28);
        ctx.stroke();
      }
    }

    function _disegnaNemico(e) {
      var t = _ora() / 1000;
      var r = 9 + e.puff * 2.6;
      var col = e.tipo === "lombrico" ? "#ff7a90" : "#8ad14b";
      var col2 = e.tipo === "lombrico" ? "#ffc2cd" : "#c9f09e";
      var wob = 1 + Math.sin(t * 6 + e.x * 0.12) * 0.05;

      ctx.fillStyle = "rgba(0,0,0,0.3)";
      ctx.beginPath();
      ctx.ellipse(e.x, e.y + r * 0.75, r * 0.9, r * 0.35, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = col;
      ctx.beginPath(); ctx.ellipse(e.x, e.y, r, r * wob, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = col2;
      ctx.beginPath(); ctx.ellipse(e.x, e.y + 1.5, r * 0.58, r * 0.48, 0, 0, Math.PI * 2); ctx.fill();

      /* occhi che guardano la talpa */
      var dx = S.mole.x - e.x, dy = S.mole.y - e.y;
      var dl = Math.sqrt(dx * dx + dy * dy) || 1;
      var ex = dx / dl * 1.6, ey = dy / dl * 1.1;
      for (var s = -1; s <= 1; s += 2) {
        ctx.fillStyle = "#fff";
        ctx.beginPath(); ctx.arc(e.x + s * 3.6, e.y - 3, 2.8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#1a1a22";
        ctx.beginPath(); ctx.arc(e.x + s * 3.6 + ex, e.y - 3 + ey, 1.3, 0, Math.PI * 2); ctx.fill();
      }
      /* boccuccia a volte */
      if (e.puff > 0.6) {
        ctx.strokeStyle = "#1a1a22"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(e.x, e.y + 4, 2.4, 0, Math.PI, false); ctx.stroke();
      }
      /* contorno da gonfiaggio */
      if (e.puff > 0) {
        ctx.strokeStyle = "rgba(255,255,255," + Math.min(1, 0.35 + e.puff * 0.25).toFixed(2) + ")";
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(e.x, e.y, r + 2.5, 0, Math.PI * 2); ctx.stroke();
      }
      if (S.pompando === e) {
        ctx.strokeStyle = "#ffd166";
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(e.x, e.y, r + 5.5, 0, Math.PI * 2); ctx.stroke();
      }
    }

    function _disegnaTalpa() {
      if (S.invuln > 0 && Math.floor(_ora() / 90) % 2 === 0) return;
      var m = S.mole;
      ctx.fillStyle = "rgba(0,0,0,0.3)";
      ctx.beginPath(); ctx.ellipse(m.x, m.y + 8, 11, 5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#6b4226";
      ctx.beginPath(); ctx.ellipse(m.x, m.y, 11, 12, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#a5714a";
      ctx.beginPath(); ctx.ellipse(m.x, m.y + 3.5, 6.5, 7.5, 0, 0, Math.PI * 2); ctx.fill();
      /* occhiali rotondi (la talpa "clever") */
      ctx.strokeStyle = "#f0e9d8";
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(m.x - 4, m.y - 4, 3.6, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(m.x + 4, m.y - 4, 3.6, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(m.x - 0.5, m.y - 4); ctx.lineTo(m.x + 0.5, m.y - 4); ctx.stroke();
      /* pupille verso il puntatore */
      var dxp = S.punt.x - m.x, dyp = S.punt.y - m.y;
      var dlp = Math.sqrt(dxp * dxp + dyp * dyp) || 1;
      var px = dxp / dlp * 1.2, py = dyp / dlp * 1.0;
      ctx.fillStyle = "#1a1a22";
      ctx.beginPath(); ctx.arc(m.x - 4 + px, m.y - 4 + py, 1.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(m.x + 4 + px, m.y - 4 + py, 1.2, 0, Math.PI * 2); ctx.fill();
      /* naso */
      ctx.fillStyle = "#ff9aa8";
      ctx.beginPath(); ctx.arc(m.x, m.y + 1.5, 3.2, 0, Math.PI * 2); ctx.fill();
    }

    function _disegnaEffetti() {
      for (var i = 0; i < S.particelle.length; i++) {
        var p = S.particelle[i];
        ctx.globalAlpha = Math.max(0, Math.min(1, p.vita * 2.5));
        ctx.fillStyle = p.colore;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.font = "bold 12px 'Segoe UI', sans-serif";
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

    function _disegnaHUD() {
      /* barra alta */
      ctx.fillStyle = "rgba(10,10,16,0.62)";
      ctx.fillRect(0, 0, W, 18);
      ctx.font = "bold 11px 'Segoe UI', sans-serif";
      ctx.fillStyle = "#f0ede6";
      ctx.fillText("nemici " + S.nemiciSgonfiati + "/" + S.nemiciTotali, 8, 13);
      var sec = Math.max(0, Math.ceil(CM_CONFIG.TETTO_TEMPO_S - S.tempo));
      var mm = Math.floor(sec / 60), ss = sec % 60;
      ctx.textAlign = "center";
      ctx.fillText(mm + ":" + (ss < 10 ? "0" : "") + ss, W / 2, 13);
      ctx.textAlign = "right";
      ctx.fillStyle = "#7fe0ff";
      ctx.fillText("\u25C6 " + S.gemme + "/" + S.gemmeTotali, W - 8, 13);
      ctx.textAlign = "left";

      /* barra bassa: vite + nota audio */
      ctx.fillStyle = "rgba(10,10,16,0.62)";
      ctx.fillRect(0, H - 18, W, 18);
      for (var i = 0; i < S.vite; i++) {
        ctx.fillStyle = "#ff5a4a";
        ctx.beginPath(); ctx.arc(12 + i * 14, H - 9, 4, 0, Math.PI * 2); ctx.fill();
      }
      ctx.font = "10px 'Segoe UI', sans-serif";
      ctx.fillStyle = "rgba(240,237,230,0.45)";
      ctx.fillText("trascina per scavare \u00b7 tieni premuto sul nemico", 8, H - 21);
      if (window.H2_AUDIO && typeof window.H2_AUDIO.eMuto === "function") {
        ctx.textAlign = "right";
        ctx.fillStyle = "rgba(240,237,230,0.4)";
        ctx.fillText(window.H2_AUDIO.eMuto() ? "[H] audio OFF" : "[H] audio ON", W - 8, H - 4);
        ctx.textAlign = "left";
      }
    }

    function _disegnaOverlay(risolto) {
      ctx.fillStyle = "rgba(14,12,20,0.76)";
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = "center";
      ctx.fillStyle = "#f0ede6";
      ctx.font = "bold 20px 'Segoe UI', sans-serif";
      var titolo = risolto ? "TUTTI SGONFIATI!"
        : (S.esito === "tempo" ? "TEMPO SCADUTO" : "VITE ESAURITE");
      ctx.fillText(titolo, W / 2, 200);
      ctx.font = "14px 'Segoe UI', sans-serif";
      ctx.fillStyle = "#ffd166";
      ctx.fillText(S.nemiciSgonfiati + "/" + S.nemiciTotali + " nemici \u00b7 " +
                   S.gemme + " gemme \u00b7 " + S.sassi + " sassate", W / 2, 230);
      ctx.fillText(Math.round(S.tempo) + " s", W / 2, 252);
      ctx.font = "24px 'Segoe UI', sans-serif";
      ctx.fillText(risolto ? "\uD83E\uDD73\uD83C\uDFC6" : "\uD83E\uDD73", W / 2, 298);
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
      _disegnaCelle();
      _disegnaMassi();
      for (var i = 0; i < nemici.length; i++) _disegnaNemico(nemici[i]);
      _disegnaTalpa();
      _disegnaEffetti();
      _disegnaHUD();
      if (S.flashDanno > 0) {
        ctx.fillStyle = "rgba(255,60,60," + Math.min(0.35, S.flashDanno * 1.4).toFixed(2) + ")";
        ctx.fillRect(0, 0, W, H);
      }
      if (S.finita) _disegnaOverlay(S.nemiciSgonfiati >= S.nemiciTotali);

      if (!S.finita) _rafId = requestAnimationFrame(_frame);
    }

    _rafId = requestAnimationFrame(_frame);
  }

  window.CM_CONFIG = CM_CONFIG;
  window.avviaCleverMole = _avvia;

})();
