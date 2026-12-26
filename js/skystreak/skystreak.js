"use strict";
/* ============================================================================
   CallYourShot — js/skystreak/skystreak.js
   v2.1 — CANVAS 2D (Phaser eliminato) + riequilibrio post-collaudo 1
   ----------------------------------------------------------------------------
   NOVITA' v2.1 (leggibilita' e stabilita', nessun cambio di equilibrio):
   - HUD allineata alla fascia CYS_HUD M5.5 (30 px): "TATTICA" scende a y 54,
     barra del Guardiano a y 86 (altezza 14), nome a y 118. Con la fascia
     vecchia da 22 il testo della tattica finiva sopra il bordo.
   - BRIEF TATTICO piu' leggibile: sottotitolo 18 px, nome tattica 23 px,
     riga1 16 px bianca, riga2 15 px chiara (#d6d6e6), riga3 14 px (#b8bcd0),
     "Sfidante del giorno" 16 px, invito 18 px. Prima 13-14 px su grigio scuro.
   - SCHERMATA FINALE: titolo 40, punti 26, esito 20, tattica 18, record 18,
     "tocca per riprovare" 18.
   - Guardiano: compare solo a campo libero (S.nemici.length === 0), come
     diceva il commento e come serve perche' l'entrata non si sovrapponga
     all'ultima ondata.
   - BANNER delle formazioni a 18 px.
   - console.info("[skystreak] v2.1") all'avvio, per sapere in un secondo
     quale versione sta girando.
   - Confermato il fix ondaCd = CONFIG.frequenzaOnda / 1000 in inizializza()
     e selezionaDottrina().

   Cosa c'era nella v2.0 (invariato):
   1) NIENTE PHASER: il gioco e' un canvas 2D con requestAnimationFrame.
      phaser.min.js non serve piu' e puo' essere rimosso dal progetto.
      Stessa logica: seed del giorno, piano delle ondate, formazioni,
      tattiche, punteggio composito, contratto avviaSkyStreak(seed, fine[, cont]).
   2) EQUILIBRIO (esito del test "solo il ventaglio finisce lo schema"):
      - pressione delle ondate ridotta: fattore max 2.25 (era 2.95),
        intervallo tra ondate piu' lungo (max 1150 ms, base 2600 ms);
      - formazioni con meno nemici nelle ondate alte;
      - rinforzi extra dimezzati e tetto in scena 13;
      - ASSEDIO (ondata 20) alleggerito da 9 a 7 nemici;
      - Guardiano da 70 a 60 HP.
   3) TATTICHE RIPENSATE (tutte giocabili, non solo il ventaglio):
      - GIRI STRETTI  : cadenza 185 ms, invulnerabilita' 2.2 s, hitbox 22 px
                        -> la tattica di sopravvivenza, ora con DPS decente;
      - FUOCO PESANTE : danno 2 + ESPLOSIONE ad area (36 px, 1 danno ai
                        vicini) -> copre anche i gruppi, non solo il boss;
      - VENTAGLIO    : 3 colpi a raggiera, cadenza 340 ms -> forte sugli
                        sciami, debole su corazzati e Guardiano;
      - PERFORANTE   : attraversa fino a 4 nemici, cadenza 390 ms -> forte
                        sulle colonne, debole sui gruppi larghi.
      La sfidante del giorno (scelta dal seed) vale +10 punti; le altre +5.
   4) GRAFICA: fondale pre-renderizzato, nebulosa additiva viola->ciano,
      stelle su 3 piani, scia, fiamme additive, onde d'urto, lampi;
      rispetta EFFETTI_RIDOTTI / prefers-reduced-motion.
   5) HUD: usa CYS_HUD se presente, altrimenti HUD propria.
      Effetti: usa CYS_FX se presente (flash/ripple/pop), altrimenti
      effetti interni. Audio: solo CYS_AUDIO (nessun AudioContext qui).
   ========================================================================== */

(function () {
  "use strict";

  console.info("[skystreak] v2.1");

  var CONFIG = {
    width: 480,
    height: 854,
    ondateTotali: 40,
    viteIniziali: 3,
    maxNemiciInScena: 13,
    velProiettile: 900,
    chiaveRecord: "skystreak_record",
    seedDefault: 42,
    frequenzaOnda: 2600,
    frequenzaMinima: 1150
  };

  /* -------------------- TATTICHE (bilanciate) -------------------- */
  var TATTICHE = {
    giriStretti: {
      chiave: "giriStretti", nome: "GIRI STRETTI", colore: "#00e5ff",
      riga1: "SCHIVA E SOPRAVVIVI",
      riga2: "invulnerabilita 2.2s - hitbox ridotta",
      riga3: "ideale contro: kamikaze e caos",
      cadenza: 185, danno: 1, colpi: 1, apertura: 0, penetra: 0, splash: 0,
      largo: 6, alto: 22, coloreColpo: "#ffd166",
      invuln: 2200, raggio: 22
    },
    fuocoPesante: {
      chiave: "fuocoPesante", nome: "FUOCO PESANTE", colore: "#ff9f1c",
      riga1: "DISTRUGGI E SCHIACCIA",
      riga2: "danno 2 - esplosione d'area 36px",
      riga3: "ideale contro: corazzati e Guardiano",
      cadenza: 250, danno: 2, colpi: 1, apertura: 0, penetra: 0, splash: 36,
      largo: 12, alto: 28, coloreColpo: "#ff9f1c",
      invuln: 1400, raggio: 30
    },
    ventaglio: {
      chiave: "ventaglio", nome: "RAFFICA A VENTAGLIO", colore: "#ff4bd8",
      riga1: "COPRI IL VENTAGLIO",
      riga2: "3 colpi a raggiera - danno 1",
      riga3: "ideale contro: sciami e ventaglio",
      cadenza: 340, danno: 1, colpi: 3, apertura: 0.22, penetra: 0, splash: 0,
      largo: 5, alto: 16, coloreColpo: "#ff8be3",
      invuln: 1500, raggio: 28
    },
    perforante: {
      chiave: "perforante", nome: "PERFORANTE", colore: "#ffd166",
      riga1: "ATTRAVERSA LE FILE",
      riga2: "colpo perforante (fino a 4 nemici)",
      riga3: "ideale contro: colonne allineate",
      cadenza: 390, danno: 1, colpi: 1, apertura: 0, penetra: 3, splash: 0,
      largo: 5, alto: 36, coloreColpo: "#fff0a8",
      invuln: 1500, raggio: 28
    }
  };
  var ELENCO_TATTICHE = ["giriStretti", "fuocoPesante", "ventaglio", "perforante"];

  /* -------------------- PALETTE GIORNALIERE -------------------- */
  var PALETTE = [
    { nome: "Ambra",    drone: "#ff9f1c", tiratore: "#ffbf69", kamikaze: "#ff4b3e", incrociatore: "#e07a3f" },
    { nome: "Ghiaccio", drone: "#9fd8ff", tiratore: "#c7ecff", kamikaze: "#4b9fff", incrociatore: "#6db5ff" },
    { nome: "Tossico",  drone: "#9fff4b", tiratore: "#d8ffa3", kamikaze: "#ff4bd8", incrociatore: "#4bd88a" },
    { nome: "Magma",    drone: "#ff6b3d", tiratore: "#ffa38a", kamikaze: "#ffd166", incrociatore: "#b53b1e" },
    { nome: "Viola",    drone: "#b84bff", tiratore: "#d8a3ff", kamikaze: "#ff4b6b", incrociatore: "#7a3fd8" }
  ];

  /* -------------------- UTILITA' -------------------- */
  function mulberry32(a) {
    a = a >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function mixHex(a, b, t) {
    t = clamp(t, 0, 1);
    var ar = parseInt(a.substr(1, 2), 16), ag = parseInt(a.substr(3, 2), 16), ab = parseInt(a.substr(5, 2), 16);
    var br = parseInt(b.substr(1, 2), 16), bg = parseInt(b.substr(3, 2), 16), bb = parseInt(b.substr(5, 2), 16);
    return "rgb(" + Math.round(lerp(ar, br, t)) + "," + Math.round(lerp(ag, bg, t)) + "," +
           Math.round(lerp(ab, bb, t)) + ")";
  }
  function ora() { return (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now(); }
  void ora;

  /* -------------------- AUDIO (solo modulo unico) -------------------- */
  function a(nome) {
    if (!window.CYS_AUDIO) return;
    var f = window.CYS_AUDIO[nome];
    if (typeof f === "function") { try { f(); } catch (e) {} }
  }

  /* -------------------- EFFETTI CONDIVISI -------------------- */
  function fx(nome, p1, p2, p3, p4) {
    if (!window.CYS_FX) return;
    var f = window.CYS_FX[nome];
    if (typeof f === "function") { try { f(p1, p2, p3, p4); } catch (e) {} }
  }

  function leggiRecord() {
    try { return parseInt(localStorage.getItem(CONFIG.chiaveRecord) || "0", 10) || 0; }
    catch (e) { return 0; }
  }
  function salvaRecord(v) {
    try { localStorage.setItem(CONFIG.chiaveRecord, String(v)); } catch (e) {}
  }

  /* -------------------- CANVAS -------------------- */
  function creaCanvas(contenitore) {
    contenitore.style.width = "100%";
    contenitore.style.maxWidth = "480px";
    contenitore.style.margin = "0 auto";
    var c = document.createElement("canvas");
    c.width = CONFIG.width;
    c.height = CONFIG.height;
    var larg = Math.min(contenitore.clientWidth || 480, 480);
    var alt = Math.min(Math.round(larg * CONFIG.height / CONFIG.width),
                       Math.round(window.innerHeight * 0.9));
    c.style.width = Math.round(alt * CONFIG.width / CONFIG.height) + "px";
    c.style.height = alt + "px";
    c.style.display = "block";
    c.style.margin = "0 auto";
    c.style.touchAction = "none";
    c.style.background = "#0a0a1a";
    c.style.borderRadius = "12px";
    contenitore.innerHTML = "";
    contenitore.appendChild(c);
    return c;
  }

  /* =========================================================================
     PARTITA
     ========================================================================= */
  function avvia(seedRun, callbackFine, contenitore, standalone) {
    var canvas = creaCanvas(contenitore);
    var ctx = canvas.getContext("2d");
    var fontHUD = (window.CYS_HUD && window.CYS_HUD.FONT) ? window.CYS_HUD.FONT : "'Segoe UI', sans-serif";

    /* v2.1: con CYS_HUD M5.5 la fascia e' 30 px; la nostra HUD interna
       (fallback) usa la stessa altezza, cosi' i testi sotto non si spostano */
    var HUD_H = (window.CYS_HUD && window.CYS_HUD.ALTEZZA) ? window.CYS_HUD.ALTEZZA : 30;

    var fxRng = mulberry32(((seedRun >>> 0) ^ 0x9E3779B9) >>> 0);
    var rng = mulberry32(seedRun >>> 0);

    var fxRidotti = (typeof window.EFFETTI_RIDOTTI !== "undefined" && !!window.EFFETTI_RIDOTTI) ||
      (typeof window.matchMedia === "function" &&
       window.matchMedia("(prefers-reduced-motion: reduce)").matches);

    var S = {};

    /* ---------------- parti valide dal seed (una volta sola) ---------------- */
    var rv = mulberry32((seedRun + 777) >>> 0);
    var palette = PALETTE[Math.floor(rv() * PALETTE.length)];
    var ampiezzaDrone = 25 + rv() * 45;
    var velocitaKamikaze = 0.85 + rv() * 0.5;
    var tatticaSfidante = ELENCO_TATTICHE[Math.floor(rv() * ELENCO_TATTICHE.length)];

    var pianoOndate = (function () {
      var rp = mulberry32((seedRun + 4242) >>> 0);
      var base = ["colonna", "ventaglio", "corazzata", "incrociato"];
      var piano = [];
      for (var blocco = 0; blocco < 10; blocco++) {
        var ordine = base.slice();
        for (var i = ordine.length - 1; i > 0; i--) {
          var j = Math.floor(rp() * (i + 1));
          var t = ordine[i]; ordine[i] = ordine[j]; ordine[j] = t;
        }
        for (var k = 0; k < 4; k++) {
          var nOndata = blocco * 4 + k + 1;
          var formazione = ordine[k];
          var n;
          if (formazione === "colonna") n = Math.min(3 + Math.floor(nOndata / 9), 5);
          else if (formazione === "ventaglio") n = Math.min(4 + Math.floor(nOndata / 12), 6);
          else if (formazione === "corazzata") n = (nOndata >= 14) ? 3 : 2;
          else n = Math.min(3 + Math.floor(nOndata / 10), 4);
          piano.push({
            formazione: (nOndata === 20) ? "assedio" : formazione,
            dir: rp() < 0.5 ? 1 : -1,
            pos: rp(),
            n: n
          });
        }
      }
      return piano;
    })();

    /* ---------------- fondale pre-renderizzato ---------------- */
    var fondale = document.createElement("canvas");
    fondale.width = CONFIG.width; fondale.height = CONFIG.height;
    (function () {
      var g = fondale.getContext("2d");
      var grad = g.createLinearGradient(0, 0, 0, CONFIG.height);
      grad.addColorStop(0, "#05040c");
      grad.addColorStop(0.5, "#0c0a20");
      grad.addColorStop(1, "#181138");
      g.fillStyle = grad; g.fillRect(0, 0, CONFIG.width, CONFIG.height);
      var vg = g.createRadialGradient(CONFIG.width / 2, CONFIG.height * 0.45, 160,
                                      CONFIG.width / 2, CONFIG.height * 0.45, 560);
      vg.addColorStop(0, "rgba(0,0,0,0)");
      vg.addColorStop(1, "rgba(0,0,0,0.45)");
      g.fillStyle = vg; g.fillRect(0, 0, CONFIG.width, CONFIG.height);
    })();

    /* ---------------- stato ---------------- */
    function inizializza() {
      S = {
        fase: "brief",            // brief | gioco | fine
        tempo: 0,                 // ms di gioco
        punti: 0,
        uccisioni: 0,
        vite: CONFIG.viteIniziali,
        dottrina: null,
        numeroOnda: 0,
        ultimaOndaRaggiunta: false,
        bossSpawnato: false,
        boss: null,
        nemici: [],
        proiettili: [],
        proiettiliNemici: [],
        particelle: [],
        anelli: [],
        banner: [],
        lampi: [],
        testi: [],
        attese: [],               // chiamate ritardate {t, fn}
        stelle: [],
        scia: [],
        nave: { x: CONFIG.width / 2, y: CONFIG.height - 150, rot: 0, alpha: 1 },
        drag: false, offX: 0, offY: 0,
        invuln: 0,
        fireCd: 0,
        ondaCd: CONFIG.frequenzaOnda / 1000,
        shake: 0,
        recordPrecedente: leggiRecord(),
        nuovaFine: false,
        vittoriaMostrata: false,
        panelTocco: false,
        tempoFine: 0,
        fermo: false,
        pannelli: [],
        bossFasePrec: 0,
        angoloSpirale: 0,
        espressione: "neutra",
        blink: 0, blinkTimer: 2,
        occhi: { px: 0, py: 0 }
      };

      // stelle su 3 piani di profondita'
      var piani = [
        { n: 60, velMin: 0.35, velMax: 0.75, rMin: 1, rMax: 1, aMin: 0.18, aMax: 0.40 },
        { n: 46, velMin: 0.85, velMax: 1.30, rMin: 2, rMax: 2, aMin: 0.40, aMax: 0.70 },
        { n: 22, velMin: 1.80, velMax: 2.80, rMin: 3, rMax: 3, aMin: 0.60, aMax: 0.90 }
      ];
      for (var p = 0; p < piani.length; p++) {
        var pp = piani[p];
        for (var i = 0; i < pp.n; i++) {
          S.stelle.push({
            x: fxRng() * CONFIG.width,
            y: fxRng() * CONFIG.height,
            r: pp.rMin + fxRng() * (pp.rMax - pp.rMin),
            a: pp.aMin + fxRng() * (pp.aMax - pp.aMin),
            vel: pp.velMin + fxRng() * (pp.velMax - pp.velMin),
            livello: p
          });
        }
      }

      // scia: 14 punti
      for (var s = 0; s < 14; s++) {
        S.scia.push({ x: S.nave.x, y: S.nave.y + 60, a: Math.max(0.04, 0.5 - s * 0.033), r: 7 - s * 0.4 });
      }

      creaPannelliBrief();
    }

    /* ---------------- input ---------------- */
    function coord(e) {
      var rect = canvas.getBoundingClientRect();
      return {
        x: (e.clientX - rect.left) * CONFIG.width / rect.width,
        y: (e.clientY - rect.top) * CONFIG.height / rect.height
      };
    }
    var primoPointer = false;
    canvas.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      if (!primoPointer) { primoPointer = true; a("avvia"); }
      var p = coord(e);
      if (S.fase === "brief") { toccoBrief(p); return; }
      if (S.fase === "fine") {
        if (standalone && S.tempoFine > 600) { S.fermo = true; avvia(seedRun, callbackFine, contenitore, true); }
        return;
      }
      S.drag = true;
      S.offX = S.nave.x - p.x;
      S.offY = S.nave.y - p.y;
    });
    canvas.addEventListener("pointermove", function (e) {
      if (!S.drag || S.fase !== "gioco") return;
      var p = coord(e);
      S.nave.x = p.x + S.offX;
      S.nave.y = p.y + S.offY;
    });
    function suRilascio() { S.drag = false; }
    window.addEventListener("pointerup", suRilascio);
    window.addEventListener("pointercancel", suRilascio);

    /* ===================== BRIEF TATTICO ===================== */
    function creaPannelliBrief() {
      var ys = [270, 396, 522, 648];
      S.pannelli = ELENCO_TATTICHE.map(function (chiave, i) {
        return { t: TATTICHE[chiave], y: ys[i] };
      });
    }
    function toccoBrief(p) {
      if (p.x < 30 || p.x > CONFIG.width - 30) return;
      for (var i = 0; i < S.pannelli.length; i++) {
        if (p.y > S.pannelli[i].y - 58 && p.y < S.pannelli[i].y + 58) {
          selezionaDottrina(S.pannelli[i].t);
          return;
        }
      }
    }
    function selezionaDottrina(d) {
      S.dottrina = d;
      S.fase = "gioco";
      S.fireCd = 0;
      S.ondaCd = CONFIG.frequenzaOnda / 1000;
      a("avvia");
      a("musicaSpazio");
    }

    /* ===================== DIFFICOLTA' ===================== */
    function fattoreDifficolta() {
      return Math.min(1.10 + S.numeroOnda * 0.036, 2.25);
    }
    function intervalloOnda() {
      return Math.max(CONFIG.frequenzaMinima, CONFIG.frequenzaOnda - S.numeroOnda * 34);
    }

    /* ===================== EFFETTI INTERNI ===================== */
    function anello(x, y, colore, raggio) {
      if (fxRidotti) return;
      S.anelli.push({ x: x, y: y, colore: colore, r: 8, rMax: raggio || 90, vita: 0.26, vitaMax: 0.26 });
    }
    function lampo(alpha, ms) {
      if (fxRidotti) return;
      S.lampi.push({ a: alpha, vita: (ms || 180) / 1000, vitaMax: (ms || 180) / 1000 });
    }
    function banner(testo, colore) {
      S.banner.push({ testo: testo, colore: colore || "#ffffff", vita: 0.9, vitaMax: 0.9, y: 136 });
    }
    function esplosione(x, y, colore) {
      anello(x, y, colore, 90);
      for (var i = 0; i < 12; i++) {
        var ang = fxRng() * Math.PI * 2;
        var sp = 90 + fxRng() * 160;
        S.particelle.push({
          x: x, y: y,
          vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
          vita: 0.35 + fxRng() * 0.25, vitaMax: 0.6,
          r: 2 + fxRng() * 4, colore: colore
        });
      }
      fx("pop", x, y, 8, colore);
    }

    /* ===================== ONDATE ===================== */
    function spawnaOnda() {
      if (S.fase !== "gioco" || S.bossSpawnato) return;
      S.numeroOnda += 1;
      var f = fattoreDifficolta();
      var desc = pianoOndate[S.numeroOnda - 1] ||
                 { formazione: "ventaglio", dir: 1, pos: 0.5, n: 4 };
      creaFormazione(desc, f);

      // rinforzi extra: meno frequenti e solo se c'e' spazio in scena
      if (S.nemici.length < CONFIG.maxNemiciInScena) {
        if (S.numeroOnda >= 6 && S.numeroOnda % 4 === 0)
          creaNemico("kamikaze", 80 + rng() * (CONFIG.width - 160), -80, f);
        if (S.numeroOnda >= 10 && S.numeroOnda % 3 === 0)
          creaNemico("drone", 80, -120, f);
        if (S.numeroOnda >= 15 && S.numeroOnda % 5 === 0)
          creaNemico("tiratore", 100 + rng() * (CONFIG.width - 200), -160, f);
        if (S.numeroOnda >= 24 && S.numeroOnda % 4 === 0)
          creaNemico("incrociatore", 140, -90, f);
      }

      if (S.numeroOnda < CONFIG.ondateTotali) {
        S.ondaCd = intervalloOnda() / 1000;
      } else {
        S.ultimaOndaRaggiunta = true;
      }
    }

    function creaFormazione(desc, f) {
      var W = CONFIG.width, dir = desc.dir, n = desc.n, i, t;

      if (desc.formazione === "colonna") {
        var x = 90 + desc.pos * (W - 180);
        for (i = 0; i < n; i++) creaNemico("drone", x, -60 - i * 58, f);
        banner("COLONNA", "#9fd8ff"); a("lampo");

      } else if (desc.formazione === "ventaglio") {
        for (i = 0; i < n; i++) {
          t = i - (n - 1) / 2;
          creaNemico("drone", W / 2 + t * 60 * dir, -60 - Math.abs(t) * 18, f);
        }
        banner("VENTAGLIO", "#9fd8ff"); a("lampo");

      } else if (desc.formazione === "corazzata") {
        creaNemico("incrociatore", W / 2 - 60 * dir, -100, f);
        var tiri = n >= 3 ? 2 : 1;
        for (i = 0; i < tiri; i++)
          creaNemico("tiratore", W / 2 + (110 + i * 70) * dir, -180 - i * 70, f);
        banner("CORAZZATA", "#ffbf69"); a("campanella");

      } else if (desc.formazione === "incrociato") {
        creaNemico("kamikaze", dir > 0 ? 80 : W - 80, -60, f);
        creaNemico("kamikaze", dir > 0 ? W - 80 : 80, -120, f);
        for (i = 2; i < n; i++)
          creaNemico("drone", W / 2 + (i - 2) * 90 * dir, -70, f);
        banner("INCROCIO", "#ff9f1c"); a("campanella");

      } else {
        // ASSEDIO (ondata 20) — secondo picco "wow", alleggerito
        creaNemico("incrociatore", W / 2, -100, f);
        creaNemico("tiratore", W / 2 - 120, -190, f);
        creaNemico("tiratore", W / 2 + 120, -250, f);
        for (i = 0; i < 2; i++) creaNemico("drone", 120 + i * 240, -60 - i * 14, f);
        creaNemico("kamikaze", 100, -140, f);
        creaNemico("kamikaze", W - 100, -140, f);
        banner("ASSEDIO", "#ff4b3e"); a("allarme"); a("campanella");
        lampo(0.26, 240); anello(W / 2, 140, "#ff4b3e", 260);
        if (!fxRidotti) S.shake = 0.22;
      }
    }

    /* ===================== NEMICI ===================== */
    function creaNemico(tipo, x, y, f) {
      var e = { tipo: tipo, x: x, y: y, vivo: true, hp: 1, punti: 10, raggio: 26, fattore: f };
      if (tipo === "drone") {
        e.hp = 1; e.punti = 10; e.raggio = 26;
        e.vy = (105 + rng() * 40) * f;
        e.fase = rng() * 6.28;
      } else if (tipo === "tiratore") {
        e.hp = 2; e.punti = 25; e.raggio = 28;
        e.vy = 70; e.yTarget = 150 + rng() * 150;
        e.contatoreFuoco = 1100 + rng() * 600;
        e.colpiRimasti = 6;
      } else if (tipo === "incrociatore") {
        e.hp = 5; e.punti = 60; e.raggio = 42;
        e.vy = 55; e.yTarget = 170 + rng() * 80;
        e.contatoreFuoco = 1200 + rng() * 500;
        e.colpiRimasti = 5;
      } else { // kamikaze
        e.hp = 1; e.punti = 15; e.raggio = 22;
        e.stato = "mira"; e.tempoStato = 650;
        e.vx = 0; e.vy = 60 * f * velocitaKamikaze;
      }
      S.nemici.push(e);
    }

    function spawnaBoss() {
      S.bossSpawnato = true;
      a("allarme");
      anello(CONFIG.width / 2, 120, "#ff4b3e", 320);
      var e = { tipo: "boss", x: CONFIG.width / 2, y: -120, vivo: true,
                hp: 60, hpMax: 60, punti: 500, raggio: 70,
                stato: "entrata", yTarget: 230, contatoreFuoco: 1000, tempoSopravvivenza: 0 };
      S.nemici.push(e);
      S.boss = e;
    }

    function teatroFase() {
      a("allarme");
      if (S.boss && S.boss.vivo) anello(S.boss.x, S.boss.y, "#ff4b3e", 200);
      if (!fxRidotti) lampo(0.35, 350);
    }

    function aggiornaBoss(e, dt) {
      if (e.stato === "entrata") {
        e.y += 80 * dt;
        if (e.y >= e.yTarget) e.stato = "fase1";
        return;
      }
      e.tempoSopravvivenza += dt * 1000;
      var furia = Math.min(1 + (e.tempoSopravvivenza / 1000) * 0.02, 2.0);
      e.x = CONFIG.width / 2 + Math.sin(S.tempo / (900 / furia)) * 130;

      var rapportoVita = e.hp / e.hpMax;
      var fase = rapportoVita > 0.66 ? 1 : (rapportoVita > 0.33 ? 2 : 3);
      if (fase !== S.bossFasePrec) { S.bossFasePrec = fase; teatroFase(); }

      e.contatoreFuoco -= dt * 1000 * furia;

      if (fase === 1) {
        if (e.contatoreFuoco <= 0) {
          for (var i = -2; i <= 2; i++) sparoNemicoAngolo(e.x, e.y + 60, i * 14, 290 * furia);
          e.contatoreFuoco = 1500;
        }
      } else if (fase === 2) {
        if (e.contatoreFuoco <= 0) {
          for (var k = -1; k <= 1; k++) sparoNemicoAngolo(e.x, e.y + 60, k * 9, 330 * furia);
          if (rng() < 0.4) creaNemico("kamikaze", e.x, e.y + 60, 2.4);
          e.contatoreFuoco = 1200;
        }
      } else {
        if (e.contatoreFuoco <= 0) {
          sparoNemicoAngolo(e.x, e.y + 50, S.angoloSpirale, 270 * furia);
          S.angoloSpirale += 0.5;
          e.contatoreFuoco = 160;
        }
      }
    }

    /* ===================== TATTICHE: SPARO ===================== */
    function spara() {
      if (S.fase !== "gioco" || !S.dottrina) return;
      var d = S.dottrina;
      for (var i = 0; i < d.colpi; i++) {
        var ang = 0;
        if (d.colpi > 1) ang = (i - (d.colpi - 1) / 2) * d.apertura;
        S.proiettili.push({
          x: S.nave.x, y: S.nave.y - 60,
          vx: Math.sin(ang) * CONFIG.velProiettile,
          vy: -Math.cos(ang) * CONFIG.velProiettile,
          danno: d.danno, penetra: d.penetra, splash: d.splash,
          ultimo: null, colore: d.coloreColpo, w: d.largo, h: d.alto
        });
      }
      a("sparo");
    }

    function sparoNemicoAngolo(x, y, gradi, velocita) {
      var dx = S.nave.x - x, dy = S.nave.y - y;
      var lun = Math.max(Math.sqrt(dx * dx + dy * dy), 1);
      var vx0 = dx / lun * velocita, vy0 = dy / lun * velocita;
      var rad = gradi * Math.PI / 180;
      var cos = Math.cos(rad), sin = Math.sin(rad);
      S.proiettiliNemici.push({ x: x, y: y, vx: vx0 * cos - vy0 * sin, vy: vx0 * sin + vy0 * cos });
    }

    /* ===================== DANNI ===================== */
    function uccidiNemico(e) {
      if (e.tipo === "kamikaze" && e.sperone) {
        esplosione(e.x, e.y, palette.kamikaze);
        a("esplosione");
        e.vivo = false;
        return;
      }
      S.punti += e.punti;
      S.uccisioni += 1;

      if (e.tipo === "boss") {
        a("esplosione"); a("esplosione");
        lampo(0.35, 400); anello(e.x, e.y, "#ff9f1c", 340);
        if (!fxRidotti) S.shake = 0.6;
        (function (bx, by) {
          for (var i = 0; i < 6; i++) {
            (function (k) {
              S.attese.push({ t: (k * 120) / 1000, fn: function () {
                esplosione(bx + (fxRng() - 0.5) * 140, by + (fxRng() - 0.5) * 80, "#ff9f1c");
              }});
            })(i);
          }
        })(e.x, e.y);
        e.vivo = false;
        S.boss = null;
        S.attese.push({ t: 0.9, fn: function () { vittoria(); } });
        return;
      }

      var colori = { drone: palette.drone, tiratore: palette.tiratore,
                     kamikaze: palette.kamikaze, incrociatore: palette.incrociatore };
      esplosione(e.x, e.y, colori[e.tipo] || "#ffffff");
      a("esplosione");
      e.vivo = false;
    }

    function naveColpita() {
      if (S.invuln > 0 || S.fase !== "gioco") return;
      S.vite -= 1;
      S.invuln = S.dottrina.invuln / 1000;
      a("colpoSubito");
      lampo(0.10, 160);
      fx("flash", 0.10, 160);
      if (!fxRidotti) S.shake = 0.25;
      if (S.vite <= 0) gameOver();
    }

    /* ===================== PUNTEGGIO ===================== */
    function puntiCompositi(vinta) {
      var daOndata = Math.round((S.numeroOnda / CONFIG.ondateTotali) * 60);
      var daVite = Math.max(S.vite, 0) * 10;
      var bonus = vinta ? (S.dottrina.chiave === tatticaSfidante ? 10 : 5) : 0;
      return { daOndata: daOndata, daVite: daVite, bonus: bonus, tot: daOndata + daVite + bonus };
    }

    function segnalaFine(vinta) {
      if (!callbackFine) return;
      var comp = puntiCompositi(vinta);
      var dettaglio = vinta
        ? "vittoria col Guardiano, " + S.vite + " vite residue"
        : "fermata all'ondata " + S.numeroOnda + "/" + CONFIG.ondateTotali +
          ", " + Math.max(S.vite, 0) + " vite residue";
      try {
        callbackFine({
          risolto: vinta,
          punti: comp.tot,
          dettaglio: dettaglio,
          extra: {
            tattica: S.dottrina.chiave,
            tatticaSfidante: tatticaSfidante,
            vite: Math.max(S.vite, 0),
            ondata: S.numeroOnda,
            uccisioni: S.uccisioni,
            puntiGrezzo: S.punti,
            scomposizione: comp
          }
        });
      } catch (e) { /* una callback difettosa non deve rompere il gioco */ }
    }

    function registraRecord() {
      S.nuovaFine = S.punti > S.recordPrecedente;
      if (S.nuovaFine) { S.recordPrecedente = S.punti; salvaRecord(S.punti); }
      return S.nuovaFine;
    }

    function gameOver() {
      S.fase = "fine";
      S.tempoFine = 0;
      a("ferma"); a("sconfitta");
      segnalaFine(false);
      registraRecord();
    }
    function vittoria() {
      if (S.vittoriaMostrata) return;
      S.vittoriaMostrata = true;
      S.fase = "fine";
      S.tempoFine = 0;
      a("ferma");
      S.punti += 1000 + Math.max(S.vite, 0) * 300;
      a("vittoria");
      lampo(0.30, 400);
      segnalaFine(true);
      registraRecord();
    }

    /* ===================== AGGIORNAMENTO ===================== */
    function update(dt) {
      S.tempo += dt * 1000;

      // attese ritardate
      for (var ai = S.attese.length - 1; ai >= 0; ai--) {
        S.attese[ai].t -= dt;
        if (S.attese[ai].t <= 0) {
          var fn = S.attese[ai].fn;
          S.attese.splice(ai, 1);
          fn();
          if (S.fase !== "gioco") return;
        }
      }

      if (S.invuln > 0) S.invuln -= dt;
      if (S.shake > 0) S.shake -= dt;

      // stelle
      var velCielo = 1 + Math.min(S.numeroOnda * 0.015, 0.6);
      for (var si = 0; si < S.stelle.length; si++) {
        var st = S.stelle[si];
        st.y += st.vel * 55 * dt * velCielo;
        if (st.y > CONFIG.height + 6) { st.y = -6; st.x = fxRng() * CONFIG.width; }
      }

      // nave
      S.nave.x = clamp(S.nave.x, 60, CONFIG.width - 60);
      S.nave.y = clamp(S.nave.y, 100, CONFIG.height - 60);
      S.nave.rot = lerp(S.nave.rot, 0, Math.min(1, dt * 8));

      // scia
      for (var k = S.scia.length - 1; k > 0; k--) {
        S.scia[k].x = S.scia[k - 1].x;
        S.scia[k].y = S.scia[k - 1].y;
      }
      S.scia[0].x = S.nave.x;
      S.scia[0].y = S.nave.y + 56;

      // blink
      S.blinkTimer -= dt;
      if (S.blinkTimer <= 0) { S.blink = 0.15; S.blinkTimer = 2 + fxRng() * 3; }
      if (S.blink > 0) S.blink -= dt;

      // ondata in arrivo
      if (!S.ultimaOndaRaggiunta) {
        S.ondaCd -= dt;
        if (S.ondaCd <= 0) { S.ondaCd = 9999; spawnaOnda(); }
      }

      // sparo automatico
      S.fireCd -= dt;
      if (S.fireCd <= 0) {
        spara();
        S.fireCd = S.dottrina.cadenza / 1000;
      }

      // proiettili del giocatore
      for (var pi = S.proiettili.length - 1; pi >= 0; pi--) {
        var p = S.proiettili[pi];
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.y < -40 || p.x < -40 || p.x > CONFIG.width + 40) { S.proiettili.splice(pi, 1); continue; }

        var colpito = false;
        for (var ei = 0; ei < S.nemici.length; ei++) {
          var e = S.nemici[ei];
          if (!e.vivo || e === p.ultimo) continue;
          var dx = p.x - e.x, dy = p.y - e.y;
          var rr = e.raggio + 8;
          if (dx * dx + dy * dy < rr * rr) {
            var danno = p.danno;
            e.hp -= danno;
            if (e.hp <= 0) {
              uccidiNemico(e);
            } else {
              anello(p.x, p.y, "#ffffff", 26);
              a("colpo");
              if (e.tipo === "boss") anello(e.x, e.y, "#ffd166", 40);
            }
            // esplosione d'area del Fuoco Pesante
            if (p.splash > 0) {
              var r2 = p.splash * p.splash;
              for (var ni = 0; ni < S.nemici.length; ni++) {
                var v = S.nemici[ni];
                if (!v.vivo || v === e) continue;
                var ddx = v.x - e.x, ddy = v.y - e.y;
                if (ddx * ddx + ddy * ddy < r2) {
                  v.hp -= 1;
                  if (v.hp <= 0) uccidiNemico(v);
                }
              }
              anello(e.x, e.y, "#ff9f1c", p.splash + 20);
            }
            if (p.penetra > 0 && e.vivo) {
              p.penetra -= 1;
              p.ultimo = e;
              a("catena");
              colpito = false;
              break;
            }
            colpito = true;
            break;
          }
        }
        if (colpito) S.proiettili.splice(pi, 1);
      }

      // proiettili nemici
      var raggio = S.dottrina.raggio;
      for (var bi = S.proiettiliNemici.length - 1; bi >= 0; bi--) {
        var b = S.proiettiliNemici[bi];
        b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.y > CONFIG.height + 20 || b.x < -20 || b.x > CONFIG.width + 20) {
          S.proiettiliNemici.splice(bi, 1); continue;
        }
        var ddx2 = b.x - S.nave.x, ddy2 = b.y - S.nave.y;
        if (ddx2 * ddx2 + ddy2 * ddy2 < raggio * raggio) {
          S.proiettiliNemici.splice(bi, 1);
          naveColpita();
          if (S.fase !== "gioco") return;
        }
      }

      // nemici
      for (var qi = S.nemici.length - 1; qi >= 0; qi--) {
        var q = S.nemici[qi];
        if (!q.vivo) { S.nemici.splice(qi, 1); continue; }

        if (q.tipo === "boss") {
          aggiornaBoss(q, dt);

        } else if (q.tipo === "drone") {
          q.y += q.vy * dt;
          q.x += Math.sin(S.tempo / 450 + q.fase) * ampiezzaDrone * dt;

        } else if (q.tipo === "tiratore") {
          if (q.y < q.yTarget) {
            q.y += q.vy * dt;
          } else {
            q.contatoreFuoco -= dt * 1000 * q.fattore;
            if (q.colpiRimasti > 0 && q.contatoreFuoco <= 0) {
              sparoNemicoAngolo(q.x, q.y + 24, 0, 240 + (q.fattore - 1) * 100);
              q.colpiRimasti -= 1;
              if (q.colpiRimasti === 0) q.yTarget = CONFIG.height + 200;
              else q.contatoreFuoco = 1500 + rng() * 900;
            }
          }

        } else if (q.tipo === "incrociatore") {
          if (q.y < q.yTarget) {
            q.y += q.vy * dt;
          } else {
            q.contatoreFuoco -= dt * 1000 * q.fattore;
            if (q.colpiRimasti > 0 && q.contatoreFuoco <= 0) {
              sparoNemicoAngolo(q.x, q.y + 30, 0, 240 + (q.fattore - 1) * 100);
              sparoNemicoAngolo(q.x, q.y + 30, 18, 240 + (q.fattore - 1) * 100);
              sparoNemicoAngolo(q.x, q.y + 30, -18, 240 + (q.fattore - 1) * 100);
              q.colpiRimasti -= 1;
              if (q.colpiRimasti === 0) q.yTarget = CONFIG.height + 200;
              else q.contatoreFuoco = 1700 + rng() * 700;
            }
          }

        } else if (q.tipo === "kamikaze") {
          if (q.stato === "mira") {
            q.y += q.vy * dt;
            q.tempoStato -= dt * 1000;
            if (q.tempoStato <= 0) {
              var kx = S.nave.x - q.x, ky = S.nave.y - q.y;
              var kl = Math.max(Math.sqrt(kx * kx + ky * ky), 1);
              var vCarica = Math.min(360 * q.fattore, 500);
              q.vx = kx / kl * vCarica; q.vy = ky / kl * vCarica;
              q.stato = "carica";
            }
          } else {
            q.x += q.vx * dt; q.y += q.vy * dt;
            var cx2 = q.x - S.nave.x, cy2 = q.y - S.nave.y;
            if (cx2 * cx2 + cy2 * cy2 < (raggio + 8) * (raggio + 8)) {
              q.sperone = true;
              uccidiNemico(q);
              naveColpita();
              if (S.fase !== "gioco") return;
            }
          }
        }

        if (q.vivo && q.tipo !== "boss" && (q.y > CONFIG.height + 80 || q.x < -120 || q.x > CONFIG.width + 120)) {
          q.vivo = false;
          S.nemici.splice(qi, 1);
        }
      }

      // v2.1: boss in arrivo solo a campo libero (dopo l'ultima ondata)
      if (S.ultimaOndaRaggiunta && !S.bossSpawnato && !S.boss && S.nemici.length === 0) spawnaBoss();

      // particelle
      for (var ti = S.particelle.length - 1; ti >= 0; ti--) {
        var pt = S.particelle[ti];
        pt.vita -= dt;
        pt.x += pt.vx * dt; pt.y += pt.vy * dt;
        if (pt.vita <= 0) S.particelle.splice(ti, 1);
      }
      // anelli
      for (var ri = S.anelli.length - 1; ri >= 0; ri--) {
        var an = S.anelli[ri];
        an.vita -= dt;
        an.r = lerp(an.r, an.rMax, Math.min(1, dt * 9));
        if (an.vita <= 0) S.anelli.splice(ri, 1);
      }
      // banner
      for (var bI = S.banner.length - 1; bI >= 0; bI--) {
        S.banner[bI].vita -= dt;
        S.banner[bI].y -= dt * 18;
        if (S.banner[bI].vita <= 0) S.banner.splice(bI, 1);
      }
      // lampi
      for (var li = S.lampi.length - 1; li >= 0; li--) {
        S.lampi[li].vita -= dt;
        if (S.lampi[li].vita <= 0) S.lampi.splice(li, 1);
      }

      // occhi della nave verso il nemico piu' vicino
      var mira = null, md = 1e9;
      for (var mi = 0; mi < S.nemici.length; mi++) {
        var n2 = S.nemici[mi];
        if (!n2.vivo) continue;
        var dd = Math.abs(n2.y - S.nave.y) + Math.abs(n2.x - S.nave.x) * 0.4;
        if (dd < md) { md = dd; mira = n2; }
      }
      if (mira) {
        var ox = mira.x - S.nave.x, oy = mira.y - S.nave.y;
        var ol = Math.max(Math.sqrt(ox * ox + oy * oy), 1);
        S.occhi.px = ox / ol * 2.4; S.occhi.py = oy / ol * 1.4;
        S.espressione = (S.boss && S.boss.vivo) ? "preoccupata" : "neutra";
      }
    }

    /* ===================== DISEGNO ===================== */
    function _tri(g, ax, ay, bx, by, cx, cy, colore) {
      g.fillStyle = colore;
      g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.lineTo(cx, cy); g.closePath(); g.fill();
    }
    function _rect(g, x, y, w, h, colore) { g.fillStyle = colore; g.fillRect(x, y, w, h); }

    function disegnaFondo() {
      ctx.drawImage(fondale, 0, 0);

      // nebulosa additiva (3 gradienti radiali), viola -> ciano
      var p = Math.min(S.numeroOnda / CONFIG.ondateTotali, 1);
      var col = S.bossSpawnato ? "255,90,60"
              : (function () {
                  var c = mixHex("#7a3cff", "#35c8ff", p);
                  return c.replace("rgb(", "").replace(")", "");
                })();
      var alfa = S.bossSpawnato ? 0.28 : (0.18 + p * 0.14);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      var blob = function (x, y, r, a) {
        var rg = ctx.createRadialGradient(x, y, 0, x, y, r);
        rg.addColorStop(0, "rgba(" + col + "," + (a * alfa) + ")");
        rg.addColorStop(1, "rgba(" + col + ",0)");
        ctx.fillStyle = rg;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      };
      blob(120, 200, 220, 1);
      blob(370, 430, 260, 0.8);
      blob(200, 730, 240, 0.6);
      ctx.restore();

      // stelle
      for (var i = 0; i < S.stelle.length; i++) {
        var s = S.stelle[i];
        ctx.globalAlpha = s.a;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(s.x, s.y, s.r, s.r * (s.livello === 2 ? 2.2 : 1.4));
      }
      ctx.globalAlpha = 1;
    }

    function disegnaNave() {
      var g = ctx;
      g.save();
      g.translate(S.nave.x, S.nave.y);
      g.rotate(S.nave.rot);
      g.scale(0.85, 0.85);

      // scia additiva
      g.globalCompositeOperation = "lighter";
      for (var i = S.scia.length - 1; i >= 0; i--) {
        var q = S.scia[i];
        g.save();
        g.translate(q.x - S.nave.x, q.y - S.nave.y);
        g.globalAlpha = q.a;
        g.fillStyle = "#8a63ff";
        g.beginPath(); g.arc(0, 0, q.r, 0, Math.PI * 2); g.fill();
        g.restore();
      }
      g.globalAlpha = 1;
      // fiamme
      var puls = 1 + Math.sin(S.tempo / 60) * 0.35;
      g.fillStyle = "rgba(0,229,255,0.9)";
      g.beginPath(); g.arc(-7, 56, 5 * puls, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(7, 56, 5 * puls, 0, Math.PI * 2); g.fill();
      g.globalCompositeOperation = "source-over";

      if (S.invuln > 0) g.globalAlpha = 0.45 + 0.35 * Math.sin(S.tempo / 60);

      // corpo: Nova scalata
      _tri(g, 0, -66, -58, 48, 58, 48, "#00e5ff");
      _tri(g, 0, -12, -52, 44, -10, 36, "#8a63ff");
      _tri(g, 0, -12, 52, 44, 10, 36, "#8a63ff");
      _tri(g, 0, -12, -52, 44, -44, 44, "#00e5ff");
      _tri(g, 0, -12, 52, 44, 44, 44, "#00e5ff");
      _tri(g, 0, -64, -12, 24, 12, 24, "#e8e2ff");
      _rect(g, -12, 24, 24, 16, "#e8e2ff");
      _tri(g, 0, -52, -3, -2, 3, -2, "#00e5ff");
      _rect(g, -3, -2, 6, 40, "#00e5ff");
      _tri(g, 0, -64, -6, -48, 6, -48, "#5b3bd6");
      _tri(g, -10, 14, -26, 46, -10, 40, "#ff4bd8");
      _tri(g, 10, 14, 26, 46, 10, 40, "#ff4bd8");
      _rect(g, -14, 40, 28, 12, "#140f33");
      _rect(g, -11, 48, 8, 6, "#0a0a1a");
      _rect(g, 3, 48, 8, 6, "#0a0a1a");
      _rect(g, -51, 41, 4, 4, "#ffffff");
      _rect(g, 47, 41, 4, 4, "#ffffff");
      g.globalAlpha = 1;
      g.restore();
    }

    function disegnaNemico(e) {
      var g = ctx;
      g.save();
      g.translate(e.x, e.y);

      if (e.tipo === "drone") {
        g.fillStyle = palette.drone;
        g.beginPath(); g.arc(0, 0, 26, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#0a0a1a";
        g.beginPath(); g.arc(0, 6, 10, 0, Math.PI * 2); g.fill();

      } else if (e.tipo === "tiratore") {
        _rect(g, -26, -20, 52, 40, palette.tiratore);
        _rect(g, -6, 14, 12, 16, "#0a0a1a");
        g.fillStyle = "#0a0a1a";
        g.beginPath(); g.arc(-11, -8, 6, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.arc(11, -8, 6, 0, Math.PI * 2); g.fill();

      } else if (e.tipo === "incrociatore") {
        _rect(g, -45, -26, 90, 52, palette.incrociatore);
        _rect(g, -30, -12, 16, 16, "#0a0a1a");
        _rect(g, 14, -12, 16, 16, "#0a0a1a");
        _rect(g, -8, 16, 16, 14, "#0a0a1a");

      } else if (e.tipo === "kamikaze") {
        _tri(g, 0, -26, -22, 22, 22, 22, palette.kamikaze);

      } else if (e.tipo === "boss") {
        _tri(g, 0, -60, -80, 60, 80, 60, "#3d2314");
        _rect(g, -70, -10, 140, 50, "#e07a3f");
        _rect(g, -50, 40, 100, 16, "#ff9f1c");
        _rect(g, -56, 0, 20, 14, "#0a0a1a");
        _rect(g, 36, 0, 20, 14, "#0a0a1a");
        _rect(g, -8, 46, 16, 20, "#0a0a1a");
        g.fillStyle = "#ff4b3e";
        g.beginPath(); g.arc(0, -18, 12, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#0a0a1a";
        g.beginPath(); g.arc(0, -18, 5, 0, Math.PI * 2); g.fill();
      }
      g.restore();
    }

    function disegnaProiettili() {
      var g = ctx;
      // giocatore
      for (var i = 0; i < S.proiettili.length; i++) {
        var p = S.proiettili[i];
        g.save();
        g.globalCompositeOperation = "lighter";
        g.fillStyle = p.colore;
        g.globalAlpha = 0.35;
        g.fillRect(p.x - p.w, p.y - p.h / 2 - 2, p.w * 2, p.h + 4);
        g.restore();
        g.fillStyle = p.colore;
        g.fillRect(p.x - p.w / 2, p.y - p.h / 2, p.w, p.h);
        g.fillStyle = "#ffffff";
        g.fillRect(p.x - 1, p.y - p.h / 2, 2, p.h * 0.6);
      }
      // nemici
      for (var k = 0; k < S.proiettiliNemici.length; k++) {
        var b = S.proiettiliNemici[k];
        g.save();
        g.globalCompositeOperation = "lighter";
        g.fillStyle = "rgba(255,75,62,0.35)";
        g.beginPath(); g.arc(b.x, b.y, 11, 0, Math.PI * 2); g.fill();
        g.restore();
        g.fillStyle = "#ff4b3e";
        g.beginPath(); g.arc(b.x, b.y, 6, 0, Math.PI * 2); g.fill();
      }
    }

    function disegnaEffetti() {
      var g = ctx;
      // anelli
      g.save();
      g.globalCompositeOperation = "lighter";
      for (var i = 0; i < S.anelli.length; i++) {
        var an = S.anelli[i];
        g.globalAlpha = Math.max(0, an.vita / an.vitaMax);
        g.strokeStyle = an.colore;
        g.lineWidth = 3;
        g.beginPath(); g.arc(an.x, an.y, an.r, 0, Math.PI * 2); g.stroke();
      }
      // particelle
      for (var k = 0; k < S.particelle.length; k++) {
        var pt = S.particelle[k];
        g.globalAlpha = Math.max(0, pt.vita / pt.vitaMax);
        g.fillStyle = pt.colore;
        g.beginPath(); g.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2); g.fill();
      }
      g.restore();
      g.globalAlpha = 1;
    }

    function disegnaBanner() {
      for (var i = 0; i < S.banner.length; i++) {
        var b = S.banner[i];
        ctx.globalAlpha = Math.min(1, b.vita / 0.5);
        ctx.fillStyle = b.colore;
        ctx.font = "bold 18px " + fontHUD;
        ctx.textAlign = "center";
        ctx.fillText(b.testo, CONFIG.width / 2, b.y);
      }
      ctx.globalAlpha = 1;
      ctx.textAlign = "left";
    }

    function disegnaHUD() {
      if (window.CYS_HUD && typeof window.CYS_HUD.fascia === "function") {
        var z = window.CYS_HUD.fascia(ctx, CONFIG.width);
        window.CYS_HUD.voce(ctx, z.xo, z.y, "ondata", S.numeroOnda + "/" + CONFIG.ondateTotali);
        if (typeof window.CYS_HUD.centro === "function")
          window.CYS_HUD.centro(ctx, z.xc, z.y, "PUNTI " + S.punti);
        window.CYS_HUD.vite(ctx, z.xd, z.y, Math.max(S.vite, 0), CONFIG.viteIniziali, "#ff9f1c");
      } else {
        var hF = HUD_H;
        ctx.fillStyle = "rgba(10,10,26,0.66)";
        ctx.fillRect(0, 0, CONFIG.width, hF);
        ctx.textAlign = "left";
        ctx.font = "bold 15px " + fontHUD;
        ctx.fillStyle = "#ffffff";
        ctx.fillText("PUNTI " + S.punti, 12, hF - 9);
        ctx.textAlign = "center";
        ctx.fillText("ONDATA " + S.numeroOnda + "/" + CONFIG.ondateTotali, CONFIG.width / 2, hF - 9);
        ctx.textAlign = "right";
        ctx.fillStyle = "#ff9f1c";
        ctx.fillText("VITE " + Math.max(S.vite, 0), CONFIG.width - 12, hF - 9);
        ctx.textAlign = "left";
      }

      /* v2.1: riga tattica e barra del Guardiano sotto la fascia (30 px) */
      ctx.font = "bold 15px " + fontHUD;
      ctx.fillStyle = S.dottrina.colore;
      ctx.textAlign = "left";
      ctx.fillText("TATTICA  " + S.dottrina.nome, 14, HUD_H + 24);

      if (S.boss && S.boss.vivo) {
        var pct = Math.max(S.boss.hp, 0) / S.boss.hpMax;
        var yb = HUD_H + 56;
        ctx.fillStyle = "rgba(51,51,85,0.90)";
        ctx.fillRect(40, yb, CONFIG.width - 80, 14);
        ctx.fillStyle = "#ff4b3e";
        ctx.fillRect(40, yb, (CONFIG.width - 80) * pct, 14);
        ctx.textAlign = "center";
        ctx.font = "bold 17px " + fontHUD;
        ctx.fillStyle = "#ff4b3e";
        ctx.fillText("IL GUARDIANO", CONFIG.width / 2, yb + 36);
        ctx.textAlign = "left";
      }
    }

    function disegnaBrief() {
      var g = ctx;
      g.fillStyle = "rgba(10,10,26,0.94)";
      g.fillRect(0, 0, CONFIG.width, CONFIG.height);

      g.textAlign = "center";
      g.fillStyle = "#ffffff";
      g.font = "bold 34px " + fontHUD;
      g.fillText("BRIEF TATTICO", CONFIG.width / 2, 108);

      g.fillStyle = "#c9c9dd";
      g.font = "18px " + fontHUD;
      g.fillText("Settore " + palette.nome + " · schemi del giorno", CONFIG.width / 2, 144);

      for (var i = 0; i < S.pannelli.length; i++) {
        var pn = S.pannelli[i];
        var y = pn.y, d = pn.t;
        g.fillStyle = "#181233";
        g.fillRect(30, y - 58, CONFIG.width - 60, 116);
        g.strokeStyle = "#6d4aff";
        g.lineWidth = 2;
        g.strokeRect(30.5, y - 57.5, CONFIG.width - 61, 115);

        g.fillStyle = d.colore;
        g.font = "bold 23px " + fontHUD;
        g.fillText(d.nome, CONFIG.width / 2, y - 30);

        g.fillStyle = "#ffffff";
        g.font = "bold 16px " + fontHUD;
        g.fillText(d.riga1, CONFIG.width / 2, y - 3);

        g.fillStyle = "#d6d6e6";
        g.font = "15px " + fontHUD;
        g.fillText(d.riga2, CONFIG.width / 2, y + 19);

        g.fillStyle = "#b8bcd0";
        g.font = "14px " + fontHUD;
        g.fillText(d.riga3, CONFIG.width / 2, y + 41);
      }

      g.fillStyle = "#ffd166";
      g.font = "bold 16px " + fontHUD;
      g.fillText("Sfidante del giorno: " + TATTICHE[tatticaSfidante].nome + " (+10 punti)",
                 CONFIG.width / 2, 726);

      g.fillStyle = "#d6d6e6";
      g.font = "18px " + fontHUD;
      g.fillText("tocca una tattica per decollare", CONFIG.width / 2, 772);
      g.textAlign = "left";
    }

    function disegnaFine() {
      var g = ctx;
      g.fillStyle = "rgba(10,10,26,0.93)";
      g.fillRect(0, 0, CONFIG.width, CONFIG.height);
      g.textAlign = "center";

      var vinta = S.vittoriaMostrata;
      g.fillStyle = vinta ? "#00e5ff" : "#ff4b3e";
      g.font = "bold 40px " + fontHUD;
      g.fillText(vinta ? "MISSIONE COMPIUTA" : "MISSIONE FALLITA", CONFIG.width / 2, CONFIG.height / 2 - 110);

      g.fillStyle = "#ffffff";
      g.font = "bold 26px " + fontHUD;
      g.fillText("PUNTI " + S.punti + "  •  ABBATTUTI " + S.uccisioni, CONFIG.width / 2, CONFIG.height / 2 - 58);

      g.fillStyle = "#d6d6e6";
      g.font = "20px " + fontHUD;
      var saggio = vinta ? "IL GUARDIANO E' CADUTO"
        : (S.bossSpawnato ? "ABBATTUTO DAL GUARDIANO"
                          : "FERMATO ALL'ONDATA " + S.numeroOnda + "/" + CONFIG.ondateTotali);
      g.fillText(saggio, CONFIG.width / 2, CONFIG.height / 2 - 20);

      g.fillStyle = S.dottrina.colore;
      g.font = "bold 18px " + fontHUD;
      g.fillText("TATTICA  " + S.dottrina.nome, CONFIG.width / 2, CONFIG.height / 2 + 16);

      if (S.nuovaFine) {
        g.fillStyle = "#ffd166";
        g.font = "bold 18px " + fontHUD;
        g.fillText("NUOVO RECORD PERSONALE!", CONFIG.width / 2, CONFIG.height / 2 + 48);
      } else {
        g.fillStyle = "#b8bcd0";
        g.font = "18px " + fontHUD;
        g.fillText("RECORD: " + S.recordPrecedente, CONFIG.width / 2, CONFIG.height / 2 + 48);
      }

      if (standalone) {
        g.fillStyle = "#d6d6e6";
        g.font = "18px " + fontHUD;
        g.fillText("tocca per riprovare", CONFIG.width / 2, CONFIG.height / 2 + 92);
      }
      g.textAlign = "left";
    }

    function disegna() {
      ctx.save();

      // micro-scossa
      if (S.shake > 0 && !fxRidotti) {
        var sh = Math.min(S.shake, 0.6) * 40;
        ctx.translate((fxRng() - 0.5) * sh, (fxRng() - 0.5) * sh);
      }

      disegnaFondo();

      if (S.fase === "brief") {
        ctx.restore();
        disegnaBrief();
        return;
      }

      for (var i = 0; i < S.nemici.length; i++) if (S.nemici[i].vivo) disegnaNemico(S.nemici[i]);
      disegnaProiettili();
      disegnaNave();
      disegnaEffetti();

      if (S.fase === "gioco") {
        disegnaBanner();
        disegnaHUD();
      }

      ctx.restore();

      // lampi a schermo
      for (var l = 0; l < S.lampi.length; l++) {
        ctx.fillStyle = "rgba(255,255,255," + (S.lampi[l].a * (S.lampi[l].vita / S.lampi[l].vitaMax)).toFixed(3) + ")";
        ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);
      }

      if (S.fase === "fine") disegnaFine();
    }

    /* ===================== LOOP ===================== */
    var ultimo = 0, rafId = 0;
    function frame(ts) {
      if (S.fermo) return;
      if (!ultimo) ultimo = ts;
      var dt = Math.min(0.033, (ts - ultimo) / 1000);
      ultimo = ts;

      if (S.fase === "gioco") update(dt);
      else if (S.fase === "fine") S.tempoFine += dt * 1000;
      else if (S.fase === "brief") {
        // il tempo scala anche il blink delle stelle
        for (var si = 0; si < S.stelle.length; si++) {
          var st = S.stelle[si];
          st.y += st.vel * 55 * dt;
          if (st.y > CONFIG.height + 6) { st.y = -6; st.x = fxRng() * CONFIG.width; }
        }
      }

      disegna();
      rafId = requestAnimationFrame(frame);
      void rafId;
    }

    inizializza();
    rafId = requestAnimationFrame(frame);
  }

  /* =========================================================================
     API PUBBLICA
     ========================================================================= */
  window.avviaSkyStreak = function (seed, fine, contenitore) {
    if (!contenitore) contenitore = document.getElementById("corpo-gioco");
    if (!contenitore) {
      console.error("[SkyStreak] contenitore mancante");
      return;
    }
    avvia((typeof seed === "number" ? seed : CONFIG.seedDefault) >>> 0,
         (typeof fine === "function" ? fine : null),
         contenitore, false);
  };

  window.SKY_CONFIG = CONFIG;
  window.SKY_TATTICHE = TATTICHE;

  // modalita' 1: il file gira da solo (pagina con <div id="gioco">)
  if (document.getElementById("gioco")) {
    avvia(CONFIG.seedDefault, null, document.getElementById("gioco"), true);
  }

})();
