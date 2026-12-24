"use strict";
/* ============================================================================
   CallYourShot — js/analogia/analogia.js
   v1.1 — ANALOGIA DI PAROLE (canvas 2D, deterministica dal seed del giorno)
   ----------------------------------------------------------------------------
   Idea del gioco (dall'indirizzo grafico condiviso con gli altri 7):
   "lavagna": fondo #1E2233 con grana di gesso, inchiostro #F2F4F8, accento
   ambra #FFB45C. Sei analogie per run, 3 vite, tentativi illimitati sulla
   stessa domanda finche' restano vite.

   NOVITA' v1.1: BANCA ESTESA a 20 relazioni / ~200 coppie.
   Aggiunte 10 nuove relazioni (liv. 1-3): materiale di, categoria,
   colore tipico, funzione oggetto, sinonimo, mezzo e ambiente,
   parte del corpo e senso, causa ed effetto, maschile e femminile,
   strumento e misura. Il gioco non cambia: legge sempre dalla BANCA.

   LA BANCA E' STRUTTURATA, NON UN ELENCO DI QUIZ:
   ogni voce e' una coppia + relazione  { a, b, rel }
   raggruppata per relazione (20 relazioni, ~200 coppie).
   Da UNA coppia nascono piu' domande: la diretta (A:B :: C:?) e l'inversa
   (B:A :: D:?), e i distrattori si DERIVANO dalla stessa relazione (le altre
   parole che stanno "nello stesso posto": lo sbaglio tipico).
   Il seed del giorno decide relazione, coppie, forma (diretta/inversa),
   ordine delle opzioni e distrattori. Stesso seed = stesse sei domande per
   tutti i giocatori dello stesso giorno.

   GRAFICA/WOW:
   - fondale pre-renderizzato (lavagna + grana + riga sottile, zero per frame);
   - tessere-parola con bordo luminoso quando afferrate e ombra di contatto;
   - risposta giusta: una CURVA DI BEZIER si disegna in 300 ms dalla scelta
     allo slot "?", poi FIORISCE in particelle lungo la curva (la luce segue
     il gesto);
   - risposta sbagliata: la parola si spegne, croce e scossa leggera;
   - EFFETTI_RIDOTTI / prefers-reduced-motion: niente scossa, nessuna fioritura.
   EFFETTI condivisi via CYS_FX (ripple, flash, pulse) con ponte _fx.
   AUDIO: solo CYS_AUDIO (colpo, campanella, catena, scoppio, traguardo, morte).
   HUD: CYS_HUD (fascia 22 px; la lavagna e' scura, i testi chiari vanno bene).

   Contratto:
     window.avviaAnalogia(seed, fine [, contenitore])
       fine -> { risolto, punti 0-100, dettaglio,
                 extra: { corrette, domande, vite, tempo_s, tentativi,
                          livello_max, causa } }
     window.AN_infoGiorno(seed) -> { nDomande, livelli, relazioni }
   ============================================================================ */
(function () {

  var AN_CONFIG = {
    LARGHEZZA: 480, ALTEZZA: 854,
    NUM_DOMANDE: 6,
    VITE: 3,
    TETTO_TEMPO_S: 240,
    LIVELLI: [1, 1, 2, 2, 3, 3]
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
  function _mischia(arr, r) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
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

  /* =========================================================================
     BANCA STRUTTURATA: 20 relazioni, ~200 coppie
     ========================================================================= */

  var BANCA = [
    /* ---------------- relazioni della prima stesura ---------------- */
    { rel: "rifugio", liv: 1, coppie: [
      ["ORSO", "TANA"], ["UCCELLO", "NIDO"], ["APE", "ARNIA"], ["CANE", "CUCCIA"],
      ["CAVALLO", "STALLA"], ["FORMICA", "FORMICAIO"], ["PECORA", "OVILE"],
      ["CONIGLIO", "CONIGLIERA"], ["RAGNO", "TELA"], ["LUPO", "TANA"] ]},

    { rel: "luogo di lavoro", liv: 1, coppie: [
      ["MEDICO", "OSPEDALE"], ["CUOCO", "CUCINA"], ["MAESTRO", "SCUOLA"],
      ["POMPIERE", "CASERMA"], ["PANETTIERE", "FORNO"], ["CONTADINO", "CAMPO"],
      ["BARBIERE", "BOTTEGA"], ["POLIZIOTTO", "QUESTURA"],
      ["BIBLIOTECARIO", "BIBLIOTECA"], ["ASTRONAUTA", "STAZIONE"] ]},

    { rel: "strumento", liv: 1, coppie: [
      ["MEDICO", "STETOSCOPIO"], ["CUOCO", "MESTOLO"], ["PITTORE", "PENNELLO"],
      ["FALEGNAME", "SEGA"], ["CONTADINO", "ARATRO"], ["BARBIERE", "FORBICI"],
      ["IDRAULICO", "CHIAVE"], ["VIOLINISTA", "ARCO"], ["TAILOR", "AGO"],
      ["MURATORE", "CAZZUOLA"] ]},

    { rel: "parte di", liv: 1, coppie: [
      ["BICICLETTA", "RUOTA"], ["ALBERO", "RADICE"], ["CASA", "TETTO"],
      ["LIBRO", "PAGINA"], ["MANO", "DITO"], ["TAVOLO", "GAMBA"],
      ["FIORE", "PETALO"], ["AUTO", "VOLANTE"], ["CHITARRA", "CORDA"],
      ["MONTAGNA", "CIMA"] ]},

    { rel: "contrario", liv: 1, coppie: [
      ["NOTTE", "GIORNO"], ["CALDO", "FREDDO"], ["ALTO", "BASSO"],
      ["VELOCE", "LENTO"], ["PESANTE", "LEGGERO"], ["PIENO", "VUOTO"],
      ["PICCOLO", "GRANDE"], ["DENTRO", "FUORI"], ["APERTO", "CHIUSO"],
      ["LUCE", "BUIO"] ]},

    { rel: "contenitore", liv: 2, coppie: [
      ["ACQUA", "BOTTIGLIA"], ["LIBRI", "SCAFFALE"], ["LETTERA", "BUSTA"],
      ["CIBO", "FRIGORIFERO"], ["VESTITI", "ARMADIO"], ["DENARO", "PORTAFOGLI"],
      ["FIORI", "VASO"], ["SALE", "SALIERA"], ["MATITE", "ASTUCCIO"],
      ["CENERE", "POSACENERE"] ]},

    { rel: "cibo preferito", liv: 2, coppie: [
      ["CONIGLIO", "CAROTA"], ["MUCCA", "ERBA"], ["GATTO", "PESCE"],
      ["CANE", "OSSO"], ["TOPO", "FORMAGGIO"], ["SCOIATTOLO", "NOCI"],
      ["SCIMMIA", "BANANA"], ["ORSO", "MIELE"], ["CAVALLO", "FIENO"],
      ["PAPPAGALLO", "SEMI"] ]},

    { rel: "piccolo di", liv: 2, coppie: [
      ["GATTO", "GATTINO"], ["CANE", "CUCCIOLO"], ["MUCCA", "VITELLO"],
      ["PECORA", "AGNELLO"], ["CAVALLO", "PULEDRO"], ["UCCELLO", "PULCINO"],
      ["RANA", "GIRINO"], ["PESCE", "AVANNOTTO"], ["CERVO", "CERBIATTO"],
      ["CAPRA", "CAPRETTO"] ]},

    { rel: "verso", liv: 3, coppie: [
      ["CANE", "ABBAIARE"], ["GATTO", "MIAGOLARE"], ["MUCCA", "MUGGIRE"],
      ["LEONE", "RUGGIRE"], ["UCCELLO", "CINGUETTARE"], ["LUPO", "ULULARE"],
      ["PECORA", "BELARE"], ["CAVALLO", "NITRIRE"], ["MAIALE", "GRUGNIRE"],
      ["ASINO", "RAGLIARE"] ]},

    { rel: "prodotto di", liv: 3, coppie: [
      ["MUCCA", "LATTE"], ["PECORA", "LANA"], ["GALLINA", "UOVO"],
      ["APE", "MIELE"], ["VITE", "VINO"], ["OLIVO", "OLIO"],
      ["FRUMENTO", "FARINA"], ["UVA", "SUCCO"], ["COTONE", "TESSUTO"],
      ["BOZZOLO", "SETA"] ]},

    /* ---------------- nuove relazioni (v1.1) ---------------- */
    { rel: "materiale di", liv: 1, coppie: [
      ["TAVOLO", "LEGNO"], ["FINESTRA", "VETRO"], ["MAGLIONE", "LANA"],
      ["QUADERNO", "CARTA"], ["CHIAVE", "FERRO"], ["ANELLO", "ORO"],
      ["BOTTIGLIA", "PLASTICA"], ["MURO", "MATTONE"], ["SCARPA", "CUOIO"],
      ["STATUA", "MARMO"] ]},

    { rel: "categoria", liv: 1, coppie: [
      ["MELA", "FRUTTO"], ["CANE", "ANIMALE"], ["MARGHERITA", "FIORE"],
      ["MARTELLO", "ATTREZZO"], ["ROSSO", "COLORE"], ["VIOLINO", "STRUMENTO"],
      ["CALCIO", "SPORT"], ["QUERCIA", "ALBERO"], ["CAMICIA", "INDUMENTO"],
      ["TRENO", "VEICOLO"] ]},

    { rel: "colore tipico", liv: 1, coppie: [
      ["NEVE", "BIANCO"], ["CARBONE", "NERO"], ["ERBA", "VERDE"],
      ["SOLE", "GIALLO"], ["CIELO", "AZZURRO"], ["FRAGOLA", "ROSSO"],
      ["CAROTA", "ARANCIONE"], ["CIOCCOLATO", "MARRONE"], ["FENICOTTERO", "ROSA"],
      ["MELANZANA", "VIOLA"] ]},

    { rel: "funzione oggetto", liv: 1, coppie: [
      ["FORBICI", "TAGLIARE"], ["PENNA", "SCRIVERE"], ["SPAZZOLA", "PETTINARE"],
      ["SCOPA", "SPAZZARE"], ["COLTELLO", "AFFETTARE"], ["OMBRELLO", "RIPARARE"],
      ["LAMPADA", "ILLUMINARE"], ["BILANCIA", "PESARE"], ["TERMOMETRO", "MISURARE"],
      ["GOMMA", "CANCELLARE"] ]},

    { rel: "sinonimo", liv: 2, coppie: [
      ["FELICE", "CONTENTO"], ["TRISTE", "MALINCONICO"], ["VELOCE", "RAPIDO"],
      ["GRANDE", "ENORME"], ["BELLO", "GRAZIOSO"], ["PAURA", "TIMORE"],
      ["CASA", "ABITAZIONE"], ["INIZIARE", "COMINCIARE"], ["FINIRE", "TERMINARE"],
      ["PARLARE", "DISCUTERE"] ]},

    { rel: "mezzo e ambiente", liv: 2, coppie: [
      ["NAVE", "MARE"], ["AEREO", "CIELO"], ["TRENO", "BINARI"],
      ["AUTO", "STRADA"], ["SOTTOMARINO", "ABISSI"], ["BICICLETTA", "PISTA"],
      ["RAZZO", "SPAZIO"], ["FUNIVIA", "MONTAGNA"], ["GONDOLA", "CANALE"],
      ["METRO", "GALLERIA"] ]},

    { rel: "parte del corpo e senso", liv: 2, coppie: [
      ["OCCHIO", "VISTA"], ["ORECCHIO", "UDITO"], ["NASO", "OLFATTO"],
      ["LINGUA", "GUSTO"], ["MANO", "TATTO"], ["CERVELLO", "PENSIERO"],
      ["CUORE", "BATTITO"], ["POLMONE", "RESPIRO"], ["STOMACO", "DIGESTIONE"],
      ["GAMBA", "CAMMINATA"] ]},

    { rel: "causa ed effetto", liv: 3, coppie: [
      ["FUOCO", "FUMO"], ["PIOGGIA", "POZZANGHERA"], ["SOLE", "CALORE"],
      ["VENTO", "ONDA"], ["FREDDO", "GHIACCIO"], ["STANCHEZZA", "SONNO"],
      ["FAME", "APPETITO"], ["STUDIO", "CONOSCENZA"], ["ALLENAMENTO", "FORZA"],
      ["SEME", "PIANTA"] ]},

    { rel: "maschile e femminile", liv: 3, coppie: [
      ["RE", "REGINA"], ["ATTORE", "ATTRICE"], ["LEONE", "LEONESSA"],
      ["GALLO", "GALLINA"], ["TORO", "MUCCA"], ["PADRE", "MADRE"],
      ["FRATELLO", "SORELLA"], ["PRINCIPE", "PRINCIPESSA"], ["DOTTORE", "DOTTORESSA"],
      ["MARITO", "MOGLIE"] ]},

    { rel: "strumento e misura", liv: 3, coppie: [
      ["OROLOGIO", "TEMPO"], ["RIGHELLO", "LUNGHEZZA"], ["TERMOMETRO", "TEMPERATURA"],
      ["BILANCIA", "PESO"], ["BUSSOLA", "DIREZIONE"], ["CRONOMETRO", "SECONDI"],
      ["CALENDARIO", "GIORNI"], ["TACHIMETRO", "VELOCITÀ"], ["BAROMETRO", "PRESSIONE"],
      ["CONTALITRI", "VOLUME"] ]}
  ];

  /* ------------------------- generazione domanda ------------------------- */

  function _scegliGruppo(r, liv) {
    var cand = [], i;
    for (i = 0; i < BANCA.length; i++) if (BANCA[i].liv <= liv) cand.push(i);
    return cand[Math.floor(r() * cand.length)];
  }

  /* distrattori: parole che occupano LO STESSO POSTO nella stessa relazione
     (b per la diretta, a per l'inversa), piu' - per i livelli alti - un
     intruso che viene da un'altra relazione */
  function _distrattori(r, G, campo, escludi, vietati, liv) {
    var pool = [], i, v;
    for (i = 0; i < G.coppie.length; i++) {
      v = campo === "b" ? G.coppie[i][1] : G.coppie[i][0];
      if (v === escludi || vietati[v]) continue;
      if (pool.indexOf(v) < 0) pool.push(v);
    }
    pool = _mischia(pool, r);
    var out = [], maxDaPool = (liv >= 3 ? 2 : 3);
    for (i = 0; i < pool.length && out.length < maxDaPool; i++) out.push(pool[i]);

    /* intruso da un'altra relazione: solo dal livello 2 */
    if (liv >= 2 && out.length < 3) {
      var altri = [], j, k;
      for (j = 0; j < BANCA.length; j++) {
        if (j === G.gruppo) continue;
        if (BANCA[j].liv > liv) continue;
        for (k = 0; k < BANCA[j].coppie.length; k++) {
          var w = campo === "b" ? BANCA[j].coppie[k][1] : BANCA[j].coppie[k][0];
          if (w !== escludi && !vietati[w] && altri.indexOf(w) < 0) altri.push(w);
        }
      }
      altri = _mischia(altri, r);
      while (out.length < 3 && altri.length) {
        var w2 = altri.shift();
        if (w2 !== escludi && !vietati[w2] && out.indexOf(w2) < 0) out.push(w2);
      }
    }

    /* rete di sicurezza: parole generiche per riempire */
    var riemp = ["CASA", "MARE", "SOLE", "VENTO", "TEMPO", "FUOCO", "LUNA", "FIORE"];
    var t = 0;
    while (out.length < 3 && t < riemp.length) {
      if (riemp[t] !== escludi && !vietati[riemp[t]] && out.indexOf(riemp[t]) < 0) out.push(riemp[t]);
      t++;
    }
    return out.slice(0, 3);
  }

  function _generaDomanda(r, liv) {
    var gi = _scegliGruppo(r, liv);
    var G = BANCA[gi];
    var tipo = r() < 0.5 ? "diretta" : "inversa";
    var i1 = Math.floor(r() * G.coppie.length);
    var i2 = Math.floor(r() * G.coppie.length);
    var tent = 0;
    while (i2 === i1 && tent < 30) { i2 = Math.floor(r() * G.coppie.length); tent++; }
    if (i2 === i1) i2 = (i1 + 1) % G.coppie.length;

    var P = G.coppie[i1], Q = G.coppie[i2];
    /* diretta: a1:b1 :: a2:?  -> risposta b2
       inversa: b1:a1 :: b2:?  -> risposta a2 */
    var a = tipo === "diretta" ? P[0] : P[1];
    var b = tipo === "diretta" ? P[1] : P[0];
    var c = tipo === "diretta" ? Q[0] : Q[1];
    var risposta = tipo === "diretta" ? Q[1] : Q[0];

    var vietati = {};
    vietati[P[0]] = true; vietati[P[1]] = true;
    vietati[Q[0]] = true; vietati[Q[1]] = true;

    var campo = tipo === "diretta" ? "b" : "a";
    var Grp = { rel: G.rel, liv: G.liv, coppie: G.coppie, gruppo: gi };
    var dis = _distrattori(r, Grp, campo, risposta, vietati, liv);
    dis = dis.filter(function (x) { return x !== risposta; });
    while (dis.length < 3) dis.push("OPZIONE " + dis.length);

    /* scarta eventuali doppioni tra le 4 opzioni */
    var uniche = [risposta];
    for (var z = 0; z < dis.length && uniche.length < 4; z++) {
      if (uniche.indexOf(dis[z]) < 0) uniche.push(dis[z]);
    }
    var riemp = ["CASA", "MARE", "SOLE", "VENTO", "TEMPO", "FUOCO", "LUNA", "FIORE"];
    var w = 0;
    while (uniche.length < 4 && w < riemp.length) {
      if (uniche.indexOf(riemp[w]) < 0) uniche.push(riemp[w]);
      w++;
    }

    return {
      tipo: tipo, a: a, b: b, c: c, risposta: risposta,
      opzioni: _mischia(uniche, r),
      rel: G.rel
    };
  }

  function _generaGiorno(seed) {
    var r = _mulberry32(((seed >>> 0) ^ 0x5A17A9) >>> 0);
    var out = [], i;
    for (i = 0; i < AN_CONFIG.LIVELLI.length; i++) out.push(_generaDomanda(r, AN_CONFIG.LIVELLI[i]));
    return out;
  }

  /* --------------------- dati del giorno per giochi.js -------------------- */
  window.AN_infoGiorno = function (seed) {
    var dom = _generaGiorno((seed >>> 0));
    var rel = [], i;
    for (i = 0; i < dom.length; i++) rel.push(dom[i].rel);
    return { nDomande: dom.length, livelli: AN_CONFIG.LIVELLI.slice(), relazioni: rel };
  };

  /* =========================================================================
     IL GIOCO
     ========================================================================= */

  function _avvia(seed, fine, contenitore) {

    contenitore = contenitore ||
                  document.querySelector("#cornice-analogia") ||
                  document.getElementById("corpo-gioco") ||
                  document.body;

    contenitore.style.width = "100%";
    contenitore.style.maxWidth = "480px";
    contenitore.style.margin = "0 auto";
    var largh = Math.min(contenitore.clientWidth || 480, 480);
    var alt = Math.min(Math.round(largh * AN_CONFIG.ALTEZZA / AN_CONFIG.LARGHEZZA),
                       Math.round(window.innerHeight * 0.9));
    var canvas = document.createElement("canvas");
    canvas.id = "analogia-canvas";
    canvas.width = AN_CONFIG.LARGHEZZA;
    canvas.height = AN_CONFIG.ALTEZZA;
    canvas.style.width = Math.round(alt * AN_CONFIG.LARGHEZZA / AN_CONFIG.ALTEZZA) + "px";
    canvas.style.height = alt + "px";
    canvas.style.display = "block";
    canvas.style.margin = "0 auto";
    canvas.style.touchAction = "none";
    canvas.style.background = "#1e2233";
    canvas.style.borderRadius = "12px";
    contenitore.innerHTML = "";
    contenitore.appendChild(canvas);

    var ctx = canvas.getContext("2d");
    var W = AN_CONFIG.LARGHEZZA, H = AN_CONFIG.ALTEZZA;
    var font = (window.CYS_HUD && window.CYS_HUD.FONT) ? window.CYS_HUD.FONT : "'Segoe UI', sans-serif";
    var rngFx = _mulberry32(((seed >>> 0) ^ 0x1C3F5E) >>> 0);

    var fxRidotti = (typeof window.EFFETTI_RIDOTTI !== "undefined" && !!window.EFFETTI_RIDOTTI) ||
      (typeof window.matchMedia === "function" &&
       window.matchMedia("(prefers-reduced-motion: reduce)").matches);

    var piano = _generaGiorno((typeof seed === "number" ? seed : 42) >>> 0);

    /* --------------------------- costanti di layout ---------------------- */
    var ROW1_Y = 206, ROW2_Y = 292;
    var OPT_W = 190, OPT_H = 62, OPT_GAPX = 16, OPT_GAPY = 18;
    var OPT_X0 = Math.round((W - (2 * OPT_W + OPT_GAPX)) / 2);
    var OPT_Y0 = 520;

    /* ------------------------------- stato ------------------------------- */
    var S = {
      fase: "intro",            /* intro | domanda | ok | ko | fine */
      idx: 0,
      vite: AN_CONFIG.VITE,
      corrette: 0,
      tentativi: 0,
      tempo: 0,
      tAnim: 0,
      scelto: -1,
      opStato: [],
      curva: null,              /* {daX, daY, versoX, versoY, t, fiorito} */
      scossa: 0,
      lampo: 0,
      particelle: [],
      animata: false,
      occhi: { px: 0, py: 0 },
      blink: 0, blinkTimer: 2,
      risolto: false,
      causa: "",
      fineMostrata: false,
      tempoFine: 0
    };

    /* --------------------------- fondale in cache ------------------------ */
    var _sfondo = null;
    function _creaSfondo() {
      if (_sfondo) return;
      _sfondo = document.createElement("canvas");
      _sfondo.width = W; _sfondo.height = H;
      var g = _sfondo.getContext("2d");

      var grad = g.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, "#232840");
      grad.addColorStop(0.55, "#1E2233");
      grad.addColorStop(1, "#171a26");
      g.fillStyle = grad; g.fillRect(0, 0, W, H);

      /* grana di gesso: puntini deterministici */
      var gr = _mulberry32(0xC4A1C4);
      for (var i = 0; i < 3000; i++) {
        var x = gr() * W, yy = gr() * H;
        var a = 0.012 + gr() * 0.03;
        g.fillStyle = "rgba(255,255,255," + a.toFixed(3) + ")";
        g.fillRect(x, yy, 1, 1);
      }
      /* riga di gesso all'orizzonte */
      g.fillStyle = "rgba(255,255,255,0.06)";
      g.fillRect(0, H * 0.44, W, 1);

      var vg = g.createRadialGradient(W / 2, H * 0.45, 180, W / 2, H * 0.45, 560);
      vg.addColorStop(0, "rgba(0,0,0,0)");
      vg.addColorStop(1, "rgba(0,0,0,0.35)");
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

    function _larghezzaParola(testo, fs) {
      ctx.font = "bold " + fs + "px " + font;
      return Math.min(300, ctx.measureText(testo).width + 34);
    }

    /* tessera-parola: stato "normale" | "accesa" | "spenta" | "slot" | "giusta" | "sbagliata" */
    function _parola(cx, cy, testo, stato, fsBase) {
      var fs = fsBase || 22;
      var w = Math.max(84, _larghezzaParola(testo, fs));
      var h = 62;
      var x = cx - w / 2, y = cy - h / 2;
      var r = 12;
      ctx.save();

      if (stato === "slot") {
        var battio = fxRidotti ? 0 : (0.55 + 0.25 * Math.sin(_ora() / 280));
        ctx.fillStyle = "rgba(255,255,255,0.04)";
        _rr(x, y, w, h, r); ctx.fill();
        ctx.setLineDash([7, 6]);
        ctx.strokeStyle = "rgba(255,180,92," + (0.55 + 0.35 * battio).toFixed(2) + ")";
        ctx.lineWidth = 2;
        _rr(x + 1, y + 1, w - 2, h - 2, r); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "rgba(255,180,92," + (0.5 + 0.35 * battio).toFixed(2) + ")";
        ctx.font = "bold 24px " + font;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("?", cx, cy + 1);
        ctx.restore();
        return;
      }

      /* ombra di contatto */
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      _rr(x + 1, y + 3, w, h, r); ctx.fill();

      var g = ctx.createLinearGradient(0, y, 0, y + h);
      if (stato === "accesa" || stato === "giusta") {
        g.addColorStop(0, "#5b4a2e"); g.addColorStop(0.5, "#3a2f1e"); g.addColorStop(1, "#2a2216");
      } else if (stato === "spenta") {
        g.addColorStop(0, "#2a2f42"); g.addColorStop(1, "#22263a");
      } else if (stato === "sbagliata") {
        g.addColorStop(0, "#7a2f2f"); g.addColorStop(1, "#5a1f1f");
      } else {
        g.addColorStop(0, "#2f3550"); g.addColorStop(0.55, "#262b40"); g.addColorStop(1, "#1f2334");
      }
      ctx.fillStyle = g;
      _rr(x, y, w, h, r); ctx.fill();

      /* bordo luminoso */
      if (stato === "accesa" || stato === "giusta") ctx.strokeStyle = "rgba(255,180,92,0.95)";
      else if (stato === "sbagliata") ctx.strokeStyle = "rgba(255,90,90,0.85)";
      else if (stato === "spenta") ctx.strokeStyle = "rgba(255,255,255,0.12)";
      else ctx.strokeStyle = "rgba(242,244,248,0.42)";
      ctx.lineWidth = 1.8;
      _rr(x + 1, y + 1, w - 2, h - 2, r); ctx.stroke();

      /* riflesso superiore */
      ctx.save(); _rr(x, y, w, h, r); ctx.clip();
      ctx.fillStyle = "rgba(255,255,255,0.10)";
      ctx.fillRect(x, y, w, 2);
      ctx.restore();

      /* testo */
      ctx.fillStyle = (stato === "accesa" || stato === "giusta") ? "#FFF3DC"
                    : (stato === "spenta" ? "rgba(242,244,248,0.35)" : "#F2F4F8");
      var lung = String(testo).length;
      var fs2 = lung >= 11 ? 15 : (lung === 10 ? 17 : (lung >= 8 ? 19 : fs));
      ctx.font = "bold " + fs2 + "px " + font;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(testo), cx, cy + 1);
      ctx.restore();

      /* croce sull'opzione sbagliata */
      if (stato === "sbagliata") {
        ctx.strokeStyle = "rgba(255,255,255,0.95)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x + w - 22, y + h / 2 - 8);
        ctx.lineTo(x + w - 10, y + h / 2 + 8);
        ctx.moveTo(x + w - 10, y + h / 2 - 8);
        ctx.lineTo(x + w - 22, y + h / 2 + 8);
        ctx.stroke();
      }
    }

    /* --------------------------- bottoni/opzioni ------------------------- */
    function _zonaOpzione(i) {
      var col = i % 2, riga = Math.floor(i / 2);
      return {
        x: OPT_X0 + col * (OPT_W + OPT_GAPX),
        y: OPT_Y0 + riga * (OPT_H + OPT_GAPY),
        w: OPT_W, h: OPT_H
      };
    }

    function _opzione(i) {
      var z = _zonaOpzione(i);
      var testo = piano[S.idx].opzioni[i];
      _parola(z.x + z.w / 2, z.y + z.h / 2, testo, S.opStato[i] || "normale", 20);
    }

    /* ------------------------------ HUD ---------------------------------- */
    function _formattaTempo(s) {
      s = Math.max(0, Math.ceil(s));
      var m = Math.floor(s / 60), r = s % 60;
      return m + ":" + (r < 10 ? "0" : "") + r;
    }

    function _disegnaHUD() {
      if (window.CYS_HUD && typeof CYS_HUD.fascia === "function") {
        ctx.fillStyle = "rgba(10,12,20,0.55)";
        ctx.fillRect(0, 0, W, 22);
        var z = CYS_HUD.fascia(ctx, W);
        CYS_HUD.voce(ctx, z.xo, z.y, "analogia", (S.idx + 1) + "/" + piano.length);
        CYS_HUD.centro(ctx, z.xc, z.y, _formattaTempo(AN_CONFIG.TETTO_TEMPO_S - S.tempo));
        CYS_HUD.vite(ctx, z.xd, z.y, Math.max(S.vite, 0), AN_CONFIG.VITE, "#FFB45C");
      } else {
        ctx.fillStyle = "rgba(10,12,20,0.55)";
        ctx.fillRect(0, 0, W, 22);
        ctx.font = "bold 13px " + font;
        ctx.fillStyle = "#ffffff";
        ctx.textAlign = "left";
        ctx.fillText("ANALOGIA " + (S.idx + 1) + "/" + piano.length, 10, 15);
        ctx.textAlign = "center";
        ctx.fillText(_formattaTempo(AN_CONFIG.TETTO_TEMPO_S - S.tempo), W / 2, 15);
        ctx.textAlign = "right";
        ctx.fillStyle = "#FFB45C";
        ctx.fillText("VITE " + Math.max(S.vite, 0), W - 10, 15);
      }
      ctx.textAlign = "left";
    }

    /* --------------------------- schermata gioco ------------------------- */
    function _disegnaGioco() {
      var it = piano[S.idx];

      ctx.textAlign = "center";
      ctx.fillStyle = "#FFB45C";
      ctx.font = "bold 15px " + font;
      ctx.fillText("ANALOGIA", W / 2, 62);
      ctx.fillStyle = "rgba(242,244,248,0.55)";
      ctx.font = "13px " + font;
      ctx.fillText("quale parola completa la coppia?", W / 2, 82);

      /* riga 1: a : b */
      var wa = _larghezzaParola(it.a, 22), wb = _larghezzaParola(it.b, 22);
      var gap = 44;
      var tot1 = wa + gap + wb;
      var x1 = (W - tot1) / 2;
      _parola(x1 + wa / 2, ROW1_Y, it.a, "normale", 22);
      ctx.fillStyle = "rgba(242,244,248,0.65)";
      ctx.font = "bold 26px " + font;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(":", x1 + wa + gap / 2, ROW1_Y);
      _parola(x1 + wa + gap + wb / 2, ROW1_Y, it.b, "normale", 22);

      /* separatore "::" */
      ctx.fillStyle = "rgba(255,180,92,0.55)";
      ctx.font = "bold 22px " + font;
      ctx.fillText("::", W / 2, (ROW1_Y + ROW2_Y) / 2);

      /* riga 2: c : ? */
      var wc = _lunghezzaSlotParola(it.c);
      var tot2 = wc + gap + 92;
      var x2 = (W - tot2) / 2;
      _parola(x2 + wc / 2, ROW2_Y, it.c, "normale", 22);
      ctx.fillStyle = "rgba(242,244,248,0.65)";
      ctx.font = "bold 26px " + font;
      ctx.fillText(":", x2 + wc + gap / 2, ROW2_Y);

      var slotX = x2 + wc + gap + 46;
      if (S.fase === "ok") {
        _parola(slotX, ROW2_Y, it.risposta, "giusta", 22);
      } else {
        _parola(slotX, ROW2_Y, "?", "slot", 22);
      }

      /* feedback */
      if (S.fase === "ok") {
        ctx.textAlign = "center";
        ctx.fillStyle = "rgba(255,180,92,0.9)";
        ctx.font = "bold 14px " + font;
        ctx.fillText("relazione: " + it.rel, W / 2, 372);
      }
      if (S.fase === "ko" && S.scelto >= 0) {
        ctx.textAlign = "center";
        ctx.fillStyle = "rgba(255,120,120,0.95)";
        ctx.font = "bold 14px " + font;
        ctx.fillText("no: riprova", W / 2, 372);
      }

      /* nota in basso */
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(242,244,248,0.42)";
      ctx.font = "12px " + font;
      ctx.fillText("vite rimaste: " + Math.max(S.vite, 0), W / 2, H - 26);
    }

    function _lunghezzaSlotParola(testo) {
      return Math.max(84, _larghParolaNoDraw(testo));
    }
    function _larghParolaNoDraw(testo) {
      ctx.font = "bold 22px " + font;
      return Math.min(300, ctx.measureText(testo).width + 34);
    }

    /* curva di Bezier + fioritura */
    function _disegnaCurva() {
      if (!S.curva) return;
      var c = S.curva;
      var t = Math.min(1, c.t / 0.3);
      var e = 1 - Math.pow(1 - t, 3);

      /* punto di controllo: in alto, cosi' la curva "respira" */
      var mx = (c.daX + c.versoX) / 2;
      var my = Math.min(c.daY, c.versoY) - 110;

      ctx.save();
      ctx.strokeStyle = "rgba(255,180,92," + (0.9 * e).toFixed(2) + ")";
      ctx.lineWidth = 3;
      ctx.beginPath();
      var passi = 40;
      for (var i = 0; i <= passi * e; i++) {
        var u = (i / passi);
        var x = (1 - u) * (1 - u) * c.daX + 2 * (1 - u) * u * mx + u * u * c.versoX;
        var y = (1 - u) * (1 - u) * c.daY + 2 * (1 - u) * u * my + u * u * c.versoY;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();

      /* fioritura: particelle lungo la curva (solo se non ridotti) */
      if (!fxRidotti && t >= 0.95 && !c.fiorito) {
        c.fiorito = true;
        for (var k = 0; k < 18; k++) {
          var u2 = k / 18;
          var px = (1 - u2) * (1 - u2) * c.daX + 2 * (1 - u2) * u2 * mx + u2 * u2 * c.versoX;
          var py = (1 - u2) * (1 - u2) * c.daY + 2 * (1 - u2) * u2 * my + u2 * u2 * c.versoY;
          var ang = rngFx() * Math.PI * 2;
          var sp = 20 + rngFx() * 60;
          S.particelle.push({
            x: px, y: py,
            vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 20,
            vita: 0.35 + rngFx() * 0.3, vitaMax: 0.65,
            r: 1.4 + rngFx() * 2, colore: "#FFB45C"
          });
        }
      }
      ctx.restore();
    }

    function _disegnaParticelle() {
      for (var i = 0; i < S.particelle.length; i++) {
        var p = S.particelle[i];
        ctx.globalAlpha = Math.max(0, Math.min(1, p.vita / p.vitaMax));
        ctx.fillStyle = p.colore;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    /* --------------------------- intro / fine ---------------------------- */
    function _disegnaIntro() {
      ctx.fillStyle = "rgba(30,34,51,0.94)";
      ctx.fillRect(0, 0, W, H);

      ctx.textAlign = "center";
      ctx.fillStyle = "#F2F4F8";
      ctx.font = "bold 40px " + font;
      ctx.fillText("ANALOGIA", W / 2, 250);

      ctx.fillStyle = "#FFB45C";
      ctx.font = "bold 16px " + font;
      ctx.fillText("DI PAROLE", W / 2, 282);

      var px = 46, py = 330, pw = W - 92, ph = 200;
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      _rr(px + 1, py + 4, pw, ph, 16); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.05)";
      _rr(px, py, pw, ph, 16); ctx.fill();
      ctx.strokeStyle = "rgba(255,180,92,0.35)";
      ctx.lineWidth = 1.5;
      _rr(px + 0.5, py + 0.5, pw - 1, ph - 1, 16); ctx.stroke();

      ctx.fillStyle = "#F2F4F8";
      ctx.font = "15px " + font;
      ctx.fillText("Guarda la coppia di parole.", W / 2, py + 46);
      ctx.fillText("Trova la relazione che le lega.", W / 2, py + 74);
      ctx.fillText("Scegli la parola che completa l'altra coppia.", W / 2, py + 102);
      ctx.fillStyle = "rgba(242,244,248,0.6)";
      ctx.font = "13px " + font;
      ctx.fillText("6 analogie \u00b7 3 vite \u00b7 4 minuti", W / 2, py + 148);
      ctx.fillStyle = "#FFB45C";
      ctx.font = "bold 13px " + font;
      ctx.fillText("stesso schema per tutti, oggi", W / 2, py + 172);

      ctx.fillStyle = "rgba(242,244,248,0.5)";
      ctx.font = "15px " + font;
      ctx.fillText("tocca per iniziare", W / 2, 590);
      ctx.textAlign = "left";
    }

    function _disegnaFine() {
      ctx.fillStyle = "rgba(30,34,51,0.95)";
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = "center";

      ctx.fillStyle = S.risolto ? "#FFB45C" : "#ff6b6b";
      ctx.font = "bold 34px " + font;
      ctx.fillText(S.risolto ? "ANALOGIE COMPLETE" : "ANALOGIE FINITE", W / 2, 250);

      ctx.fillStyle = "#F2F4F8";
      ctx.font = "bold 24px " + font;
      ctx.fillText(S.corrette + "/" + piano.length + " corrette", W / 2, 300);

      ctx.fillStyle = "rgba(242,244,248,0.65)";
      ctx.font = "15px " + font;
      ctx.fillText("in " + Math.round(S.tempo) + " s \u00b7 " + S.tentativi + " tentativi", W / 2, 332);

      ctx.fillStyle = "#FFB45C";
      ctx.font = "bold 16px " + font;
      ctx.fillText("PUNTI " + _punti().tot, W / 2, 372);
      ctx.textAlign = "left";
    }

    /* --------------------------- punti / fine ---------------------------- */
    function _punti() {
      var daCorrette = Math.round((S.corrette / piano.length) * 70);
      var daVite = Math.max(S.vite, 0) * 10;
      return { daCorrette: daCorrette, daVite: daVite, tot: daCorrette + daVite };
    }

    function _segnalaFine() {
      if (S.fase !== "fine" || S.fineMostrata) return;
      S.fineMostrata = true;
      var p = _punti();
      var dett = S.risolto
        ? "tutte le " + piano.length + " analogie risolte in " + Math.round(S.tempo) + " s"
        : "fermata all'analogia " + (S.idx + 1) + "/" + piano.length +
          ", " + S.corrette + " corrette";
      if (typeof fine === "function") {
        try {
          fine({
            risolto: S.risolto,
            punti: Math.max(0, Math.min(100, p.tot)),
            dettaglio: dett,
            extra: {
              corrette: S.corrette,
              domande: piano.length,
              vite: Math.max(S.vite, 0),
              tempo_s: Math.round(S.tempo),
              tentativi: S.tentativi,
              livello_max: AN_CONFIG.LIVELLI[Math.min(S.idx, AN_CONFIG.LIVELLI.length - 1)],
              causa: S.risolto ? "" : S.causa
            }
          });
        } catch (e) { /* una callback difettosa non rompe il gioco */ }
      }
    }

    /* ---------------------------- eventi gioco --------------------------- */
    function _caricaDomanda() {
      S.fase = "domanda";
      S.scelto = -1;
      S.opStato = ["normale", "normale", "normale", "normale"];
      S.tAnim = 0;
      S.curva = null;
      S.animata = false;
    }

    function _tocco(p) {
      if (S.fase === "intro") { _caricaDomanda(); return; }
      if (S.fase === "fine") return;
      if (S.fase !== "domanda") return;
      for (var i = 0; i < 4; i++) {
        var z = _zonaOpzione(i);
        if (p.x >= z.x && p.x <= z.x + z.w && p.y >= z.y && p.y <= z.y + z.h) {
          if (S.opStato[i] === "spenta") return;
          _scelta(i);
          return;
        }
      }
    }

    function _scelta(i) {
      var it = piano[S.idx];
      var parola = it.opzioni[i];
      S.tentativi++;
      S.scelto = i;
      _suono("colpo");

      if (parola === it.risposta) {
        S.fase = "ok";
        S.tAnim = 0;
        S.opStato[i] = "giusta";
        var z = _zonaOpzione(i);
        S.curva = {
          daX: z.x + z.w / 2, daY: z.y + z.h / 2,
          versoX: W / 2, versoY: ROW2_Y,
          t: 0, fiorito: false
        };
        _suono("campanella");
        _ponte("ripple", z.x + z.w / 2, z.y + z.h / 2, "#FFB45C");
        _ponte("pulse", 1.02, 160);
      } else {
        S.fase = "ko";
        S.tAnim = 0;
        S.opStato[i] = "sbagliata";
        S.vite--;
        S.scossa = fxRidotti ? 0 : 0.22;
        _suono("scoppio", 2);
        _ponte("flash", 0.10, 140);
        _ponte("ripple", z.x + z.w / 2, z.y + z.h / 2, "#ff6b6b");
        if (S.vite <= 0) {
          S.causa = "vite esaurite";
          S.risolto = false;
          S.fase = "fine";
          S.tempoFine = 0;
          _suono("morte");
        }
      }
    }

    function _update(dt) {
      S.tempo += dt;

      if (S.scossa > 0) S.scossa -= dt;
      if (S.lampo > 0) S.lampo -= dt;

      if (S.fase === "gioco" || S.fase === "domanda" || S.fase === "ok" || S.fase === "ko") {
        if (S.tempo >= AN_CONFIG.TETTO_TEMPO_S) {
          S.causa = "tempo scaduto";
          S.risolto = false;
          S.fase = "fine";
          S.tempoFine = 0;
          _suono("morte");
        }
      }

      if (S.fase === "ok") {
        S.tAnim += dt;
        if (S.curva) {
          S.curva.t += dt;
          if (S.curva.t >= 0.3 && !S.animata) {
            S.animata = true;
            S.lampo = 0.18;
            _ponte("flash", 0.08, 160);
            _suono("catena");
          }
        }
        if (S.tAnim >= 1.0) {
          S.corrette++;
          if (S.idx + 1 >= piano.length) {
            S.risolto = true;
            S.fase = "fine";
            S.tempoFine = 0;
            _suono("traguardo");
            _ponte("pulse", 1.04, 260);
          } else {
            S.idx++;
            _caricaDomanda();
          }
        }
      } else if (S.fase === "ko") {
        S.tAnim += dt;
        if (S.tAnim >= 0.45) _caricaDomanda();
      } else if (S.fase === "fine") {
        S.tempoFine += dt * 1000;
        _segnalaFine();
      }

      for (var i = S.particelle.length - 1; i >= 0; i--) {
        var p = S.particelle[i];
        p.vita -= dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 120 * dt;
        if (p.vita <= 0) S.particelle.splice(i, 1);
      }

      S.blinkTimer -= dt;
      if (S.blinkTimer <= 0) { S.blink = 0.15; S.blinkTimer = 2 + rngFx() * 3; }
      if (S.blink > 0) S.blink -= dt;
    }

    /* ------------------------------- disegno ----------------------------- */
    function _disegna() {
      _creaSfondo();
      ctx.save();

      if (S.scossa > 0 && !fxRidotti) {
        var sh = S.scossa * 12;
        ctx.translate((rngFx() - 0.5) * sh, (rngFx() - 0.5) * sh);
      }

      ctx.drawImage(_sfondo, 0, 0);

      if (S.fase === "intro") { ctx.restore(); _disegnaIntro(); return; }
      if (S.fase === "fine") { ctx.restore(); _disegnaFine(); return; }

      _disegnaGioco();
      for (var i = 0; i < 4; i++) _opzione(i);
      _disegnaCurva();
      _disegnaParticelle();
      _disegnaHUD();
      ctx.restore();

      if (S.lampo > 0) {
        ctx.fillStyle = "rgba(255,200,140," + (S.lampo / 0.18 * 0.25).toFixed(2) + ")";
        ctx.fillRect(0, 0, W, H);
      }
    }

    /* ------------------------------- input ------------------------------- */
    function _coord(e) {
      var rect = canvas.getBoundingClientRect();
      return {
        x: (e.clientX - rect.left) * W / rect.width,
        y: (e.clientY - rect.top) * H / rect.height
      };
    }
    var primo = false;
    canvas.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      if (!primo) {
        primo = true;
        if (window.CYS_AUDIO && window.CYS_AUDIO.avvia) { try { window.CYS_AUDIO.avvia(); } catch (err) {} }
      }
      _tocco(_coord(e));
    });

    /* -------------------------------- loop ------------------------------- */
    var ultimo = 0, raf = 0;
    function frame(ts) {
      if (!ultimo) ultimo = ts;
      var dt = Math.min(0.033, (ts - ultimo) / 1000);
      ultimo = ts;
      _update(dt);
      _disegna();
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
  }

  /* ------------------------------- API ---------------------------------- */
  window.avviaAnalogia = function (seed, fine, contenitore) {
    _avvia((typeof seed === "number" ? seed : 42) >>> 0,
           (typeof fine === "function" ? fine : null),
           contenitore);
  };
  window.AN_CONFIG = AN_CONFIG;
  window.AN_BANCA = BANCA;

})();
