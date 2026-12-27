"use strict";
/* ============================================================================
   CallYourShot — js/sequenza/sequenza.js
   v2.1 — LA SEQUENZA (numeri e figure · canvas 2D, seed deterministico)
   ----------------------------------------------------------------------------
   NOVITA' v2.1:
   - FIGURE DI NUOVO IN GIOCO, IN MIX CON I NUMERI: su 10 serie del giorno,
     quattro sono a figure (posizioni scelte dal seed tra la 2a e la 10a,
     mai la prima) e sei numeriche. Livello della posizione = difficolta'
     della famiglia, come per i numeri.
   - QUATTRO FAMIGLIE DI FIGURE, tutte con al massimo 6 lati / 4 fette:
       fig_rot   la stessa figura gira di 45° a ogni passo (3-6 lati)
       fig_alt   due forme si alternano (3-6 lati)
       fig_lati  le forme si ripetono in ciclo di quattro (3,4,5,6 / 6,5,4,3)
       fig_fraz  la torta ripete in ciclo 2,3,4,5 fette (mai 6 o piu')
     I distrattori sono figure dello stesso tipo: stessa forma con rotazione
     sbagliata (fig_rot) o altro numero di lati/fette, mai oltre 6.
   - DISEGNO: poligoni regolari generati (3-6 lati) con il vertice 0
     evidenziato (cosi' la rotazione si legge), torte a fette con riempimento
     alternato. Le figure compaiono in tessera, opzioni e tessera in volo.
   - Il poligono e' disegnato da un solo ciclo: oltre i 6 lati non se ne
     generano, come richiesto (su smartphone i lati in piu' non si leggono).
   - INVARIATI: 10 serie, VITE 2, TETTO_TEMPO_S 180, punteggi 80 + 10·vite,
     HUD CYS_HUD, suoni, effetti, seed deterministico.
   ----------------------------------------------------------------------------
   Da aggiornare in stringhe.js (IT/EN/ES):
     g_seq_intro_tit2  "DI NUMERI" -> "DI NUMERI E FIGURE" (e equivalenti)
     g_seq_desc        il testo con "Tre colpi: 100, 70, 50" -> 10 serie tra
                       numeri e figure
     Le chiavi g_seq_reg_rot / _forma / _fraz / _lati esistono gia'.
   ----------------------------------------------------------------------------
   Contratto (invariato):
     window.avviaSequenza(seed, fine [, contenitore])
     window.SQ_infoGiorno(seed) -> { nDomande, livelli, famiglie, tipi }
       tipi: "num" | "fig" per ogni voce
   ============================================================================ */
(function () {

  var SQ_CONFIG = {
    LARGHEZZA: 480, ALTEZZA: 854,
    NUM_DOMANDE: 10,
    VITE: 2,                    /* v2.0: un solo errore tollerato */
    TETTO_TEMPO_S: 180,         /* v2.0: 3 minuti */
    LIVELLI: [1, 1, 2, 2, 2, 3, 3, 3, 3, 3],
    FIGURE_AL_GIORNO: 4,        /* v2.1: quante serie a figure nel piano */
    MAX_LATI: 6                 /* v2.1: mai oltre 6 lati (smartphone) */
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
  function _intero(r, lo, hi) { return lo + Math.floor(r() * (hi - lo + 1)); }
  function _mischia(arr, r) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* --------------------- testi via stringhe.js -------------------------- */
  var _FALLBACK = {
    g_seq_hud: "sequenza",
    g_seq_hud_punti: "punti",
    g_seq_hud_tempo: "tempo",
    g_seq_nome: "La Sequenza",
    g_seq_intro_tit2: "DI NUMERI E FIGURE",
    g_seq_intro1: "Guarda la serie.",
    g_seq_intro2: "Trova la regola che la lega.",
    g_seq_intro3: "Scegli cosa viene dopo.",
    g_seq_meta: "10 serie · 1 errore · 3 minuti",
    g_seq_giorno: "stesso schema per tutti, oggi",
    g_seq_tocca: "tocca per iniziare",
    g_seq_domanda: "cosa completa la serie?",
    g_seq_riprova: "no: riprova",
    g_seq_vite_rimaste: "vite rimaste: {n}",
    g_seq_ok_tit: "SEQUENZE COMPLETE",
    g_seq_ko_tit: "SEQUENZE FINITE",
    g_seq_corrette: "{c}/{n} corrette",
    g_seq_tempo_tent: "in {t} s · {k} tentativi",
    g_seq_punti: "PUNTI {p}",
    g_seq_det_v: "tutte le {n} sequenze risolte in {t} s",
    g_seq_det_m: "fermata alla sequenza {i}/{n}, {c} corrette",
    g_seq_causa_vite: "vite esaurite",
    g_seq_causa_tempo: "tempo scaduto",
    g_seq_regola: "regola: {r}",
    g_seq_reg_fib: "somma degli ultimi due",
    g_seq_reg_quadrati: "quadrati",
    g_seq_reg_cubi: "cubi",
    g_seq_reg_diff: "differenza +1 a ogni passo",
    g_seq_reg_intrecciata: "due serie alternate (+{p} e +{q})",
    g_seq_reg_primi: "numeri primi",
    /* figure (v2.1) */
    g_seq_reg_rot: "gira di {d}° a ogni passo",
    g_seq_reg_forma: "le forme si ripetono in ciclo",
    g_seq_reg_lati: "un lato in più a ogni passo",
    g_seq_reg_fraz: "una fetta in più a ogni passo"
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

  var _REG_NUM = {
    fibonacci: "g_seq_reg_fib",
    quadrati: "g_seq_reg_quadrati",
    differenze: "g_seq_reg_diff",
    primi: "g_seq_reg_primi"
  };

  function _regola(it) {
    if (!it) return "";
    if (it.tipo === "fig") {
      if (it.famiglia === "fig_rot") return _S("g_seq_reg_rot", { d: it.passo || 45 });
      if (it.famiglia === "fig_fraz") return _S("g_seq_reg_fraz");
      if (it.famiglia === "fig_lati") return _S("g_seq_reg_lati");
      return _S("g_seq_reg_forma");
    }
    if (it.famiglia === "quadrati") {
      return it.regola === "cubi" ? _S("g_seq_reg_cubi") : _S("g_seq_reg_quadrati");
    }
    if (it.famiglia === "intrecciata") {
      var m = /\(\+(\d+)\s+e\s+\+(\d+)\)/.exec(it.regola || "");
      if (m) return _S("g_seq_reg_intrecciata", { p: m[1], q: m[2] });
      return it.regola || "";
    }
    var k = _REG_NUM[it.famiglia];
    if (k) return _S(k);
    return it.regola || "";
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
     GENERATORE NUMERICO
     ========================================================================= */

  var PRIMI = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71];

  var FAMIGLIE = [
    { id: "aritmetica", liv: 1, gen: function (r, liv) {
      var a = _intero(r, 3, 15);
      var d = liv >= 3 ? _intero(r, 7, 14) : (liv === 2 ? _intero(r, 4, 9) : _intero(r, 2, 6));
      var t = [], i;
      for (i = 0; i < 5; i++) t.push(a + d * i);
      return { termini: t, risposta: a + d * 5, passo: d, regola: "+ " + d };
    }},

    { id: "alternata", liv: 1, gen: function (r, liv) {
      var a = _intero(r, 10, 24);
      var p = liv >= 3 ? _intero(r, 7, 13) : _intero(r, 5, 9);
      var q = _intero(r, 2, 5);
      var t = [a], i;
      for (i = 0; i < 4; i++) t.push(t[t.length - 1] + (i % 2 === 0 ? p : -q));
      return { termini: t, risposta: t[4] + p, passo: p, regola: "+" + p + " / -" + q };
    }},

    { id: "geometrica", liv: 2, gen: function (r, liv) {
      var k = 2;
      if (liv >= 3) { var z = r(); k = z < 0.4 ? 4 : (z < 0.75 ? 3 : 2); }
      var a = (k === 2) ? _intero(r, 2, 4) : _intero(r, 1, 2);
      var t = [], v = a, i;
      for (i = 0; i < 4; i++) { t.push(v); v *= k; }
      return { termini: t, risposta: v, passo: Math.max(1, Math.round(v / k - t[3])),
               regola: "x " + k };
    }},

    { id: "fibonacci", liv: 2, gen: function (r, liv) {
      var x = _intero(r, 1, 5), y = _intero(r, 2, 7);
      if (x === y) y += 1;
      var t = [x, y], i;
      while (t.length < 5) t.push(t[t.length - 1] + t[t.length - 2]);
      return { termini: t, risposta: t[4] + t[3], passo: t[3],
               regola: "somma degli ultimi due" };
    }},

    { id: "quadrati", liv: 2, gen: function (r, liv) {
      var cubi = (liv >= 3 && r() < 0.6);
      var n0 = cubi ? _intero(r, 1, 3) : (liv >= 3 ? _intero(r, 4, 7) : _intero(r, 2, 5));
      var t = [], i;
      for (i = 0; i < 5; i++) {
        var n = n0 + i;
        t.push(cubi ? n * n * n : n * n);
      }
      var m = n0 + 5;
      return { termini: t, risposta: cubi ? m * m * m : m * m,
               passo: Math.max(1, Math.abs((cubi ? m * m * m : m * m) - t[4])),
               regola: cubi ? "cubi" : "quadrati" };
    }},

    { id: "differenze", liv: 2, gen: function (r, liv) {
      var a = _intero(r, 2, 12), df = liv >= 3 ? _intero(r, 3, 7) : _intero(r, 2, 4);
      var t = [a], i;
      for (i = 0; i < 4; i++) { t.push(t[t.length - 1] + df); df++; }
      return { termini: t, risposta: t[4] + df, passo: df,
               regola: "differenza +1 a ogni passo" };
    }},

    { id: "moltalt", liv: 2, gen: function (r, liv) {
      var a = _intero(r, 1, 4), c = _intero(r, 3, 7);
      var k = (liv >= 3 && r() < 0.5) ? 3 : 2;
      var t = [a], i;
      for (i = 0; i < 4; i++) t.push(i % 2 === 0 ? t[t.length - 1] * k : t[t.length - 1] + c);
      return { termini: t, risposta: t[4] * k, passo: Math.max(1, t[4]),
               regola: "x" + k + " / +" + c + " alternati" };
    }},

    { id: "intrecciata", liv: 3, gen: function (r, liv) {
      var a = _intero(r, 2, 14), b = _intero(r, 3, 15);
      var p = _intero(r, 2, 8), q = _intero(r, 2, 8);
      if (p === q) q = (q === 2) ? 3 : q - 1;
      if (a === b) b += 1;
      var t = [a, b, a + p, b + q, a + 2 * p];
      return { termini: t, risposta: b + 2 * q, passo: q,
               regola: "due serie alternate (+" + p + " e +" + q + ")" };
    }},

    { id: "primi", liv: 3, gen: function (r, liv) {
      var i0 = _intero(r, 0, 6);
      var t = PRIMI.slice(i0, i0 + 5);
      var ris = PRIMI[i0 + 5];
      return { termini: t, risposta: ris, passo: Math.max(1, ris - t[4]),
               regola: "numeri primi" };
    }}
  ];

  function _regoleValide(t) {
    var out = [], n = t.length, d = [], i;
    for (i = 1; i < n; i++) d.push(t[i] - t[i - 1]);

    var arit = true;
    for (i = 1; i < d.length; i++) if (d[i] !== d[0]) arit = false;
    if (arit) out.push({ nome: "aritmetica", prossimo: t[n - 1] + d[0] });

    var geo = true, k = null;
    for (i = 1; i < n; i++) {
      if (t[i - 1] === 0 || t[i] % t[i - 1] !== 0) { geo = false; break; }
      var kk = t[i] / t[i - 1];
      if (k === null) k = kk; else if (kk !== k) { geo = false; break; }
    }
    if (geo && k !== null && k >= 2) out.push({ nome: "geometrica", prossimo: t[n - 1] * k });

    if (d.length >= 3) {
      var alt = true;
      for (i = 2; i < d.length; i++) if (d[i] !== d[i % 2]) alt = false;
      if (alt) out.push({ nome: "alternata", prossimo: t[n - 1] + d[(n - 1) % 2] });
    }

    if (n >= 4) {
      var fib = true;
      for (i = 2; i < n; i++) if (t[i] !== t[i - 1] + t[i - 2]) fib = false;
      if (fib) out.push({ nome: "fibonacci", prossimo: t[n - 1] + t[n - 2] });
    }

    if (d.length >= 3) {
      var dc = true, dd = d[1] - d[0];
      for (i = 2; i < d.length; i++) if (d[i] - d[i - 1] !== dd) dc = false;
      if (dc) out.push({ nome: "differenze", prossimo: t[n - 1] + d[d.length - 1] + dd });
    }

    return out;
  }

  function _scegliFamiglia(r, liv) {
    var cand = [], i;
    for (i = 0; i < FAMIGLIE.length; i++) if (FAMIGLIE[i].liv <= liv) cand.push(FAMIGLIE[i]);
    return cand[Math.floor(r() * cand.length)];
  }

  function _distrattori(r, it, vietati) {
    var ris = it.risposta;
    var p = it.passo || 1;
    var grezzi = [
      ris + p, ris - p, ris + 1, ris - 1, ris + p + 1, ris - p - 1,
      ris + 2, ris - 2, Math.round(ris * 1.5), ris + p * 2, ris - p * 2
    ];
    var visti = {}, buoni = [], i;
    for (i = 0; i < it.termini.length; i++) visti[it.termini[i]] = true;
    for (i = 0; i < grezzi.length; i++) {
      var v = grezzi[i];
      if (!(v > 0) || Math.floor(v) !== v) continue;
      if (v === ris || visti[v] || vietati[v]) continue;
      if (buoni.indexOf(v) >= 0) continue;
      buoni.push(v);
    }
    buoni = _mischia(buoni, r);
    var out = [], j;
    for (i = 0; i < buoni.length && out.length < 3; i++) out.push(buoni[i]);
    j = 3;
    while (out.length < 3) {
      var vb = ris + j;
      if (!visti[vb] && !vietati[vb] && vb !== ris && out.indexOf(vb) < 0) out.push(vb);
      j++;
    }
    return out.slice(0, 3);
  }

  function _generaItem(r, liv) {
    var tent = 0, it, fam;
    while (tent < 60) {
      tent++;
      fam = _scegliFamiglia(r, liv);
      it = fam.gen(r, liv);
      var regole = _regoleValide(it.termini);
      var set = {}, keys = [], i;
      for (i = 0; i < regole.length; i++) {
        if (!set[regole[i].prossimo]) { set[regole[i].prossimo] = true; keys.push(regole[i].prossimo); }
      }
      if (keys.length !== 1 || keys[0] !== it.risposta) continue;
      var dis = _distrattori(r, it, set);
      if (dis.length < 3) continue;
      it.famiglia = fam.id;
      it.tipo = "num";
      it.opzioni = _mischia([it.risposta].concat(dis), r);
      return it;
    }
    var a = 4, d = 3, t = [], k;
    for (k = 0; k < 5; k++) t.push(a + d * k);
    return { termini: t, risposta: a + d * 5, passo: d, regola: "+ " + d,
             famiglia: "aritmetica", tipo: "num",
             opzioni: _mischia([a + d * 5, a + d * 6, a + d * 4, a + d * 5 + 1], r) };
  }

  /* =========================================================================
     GENERATORE DI FIGURE (v2.1)
     Una figura e' un oggetto puro: { fig:true, lati, rot, fraz }
       - lati  3..6 (mai piu' di 6: su smartphone i lati in piu' non si vedono)
       - rot   gradi di rotazione (0..315, passo 45)
       - fraz  numero di fette della torta (0 = non e' una torta)
     ========================================================================= */

  function _fig(lati, rot, fraz) {
    var L = lati || 4;
    if (L > SQ_CONFIG.MAX_LATI) L = SQ_CONFIG.MAX_LATI;
    return { fig: true, lati: L, rot: ((rot || 0) % 360 + 360) % 360, fraz: fraz || 0 };
  }
  function _figChiave(f) { return f.lati + "|" + f.fraz + "|" + Math.round(f.rot); }

  var FIG_FAMIGLIE = [
    /* rotazione: la stessa figure gira di 45° a ogni passo */
    { id: "fig_rot", liv: 1, gen: function (r, liv) {
      var lati = (liv >= 3) ? _intero(r, 3, 6)
               : (liv === 2 ? _intero(r, 4, 6)
                            : (r() < 0.5 ? 3 : 4));
      var r0 = _intero(r, 0, 7) * 45;
      var t = [], i;
      for (i = 0; i < 5; i++) t.push(_fig(lati, r0 + 45 * i, 0));
      var ris = _fig(lati, r0 + 45 * 5, 0);
      var offs = _mischia([45, -45, 180], r);
      var dis = [], visti = {};
      visti[_figChiave(ris)] = true;
      for (i = 0; i < offs.length; i++) {
        var f2 = _fig(lati, ris.rot + offs[i], 0);
        if (!visti[_figChiave(f2)]) { visti[_figChiave(f2)] = true; dis.push(f2); }
      }
      var g = 90;
      while (dis.length < 3) {
        var f3 = _fig(lati, ris.rot + g, 0);
        if (!visti[_figChiave(f3)]) { visti[_figChiave(f3)] = true; dis.push(f3); }
        g += 45;
      }
      return { termini: t, risposta: ris, passo: 45, regola: "rot 45", distr: dis };
    }},

    /* alternanza: due forme si danno il cambio */
    { id: "fig_alt", liv: 1, gen: function (r, liv) {
      var a = _intero(r, 3, 6), b = _intero(r, 3, 6), i;
      while (b === a) b = _intero(r, 3, 6);
      var t = [];
      for (i = 0; i < 5; i++) t.push(_fig(i % 2 === 0 ? a : b, 0, 0));
      var ris = _fig(b, 0, 0);
      var altri = [], n;
      for (n = 3; n <= 6; n++) if (n !== b) altri.push(_fig(n, 0, 0));
      return { termini: t, risposta: ris, passo: 1, regola: "alt", distr: _mischia(altri, r) };
    }},

    /* ciclo di lati: 3,4,5,6 (o all'incontrario), poi si riparte da capo */
    { id: "fig_lati", liv: 2, gen: function (r, liv) {
      var su = r() < 0.5;
      var ciclo = su ? [3, 4, 5, 6] : [6, 5, 4, 3];
      var s0 = _intero(r, 0, 3);
      var t = [], i;
      for (i = 0; i < 5; i++) t.push(_fig(ciclo[(s0 + i) % 4], 0, 0));
      var risN = ciclo[(s0 + 5) % 4];
      var ris = _fig(risN, 0, 0);
      var altri = [], n;
      for (n = 3; n <= 6; n++) if (n !== risN) altri.push(_fig(n, 0, 0));
      return { termini: t, risposta: ris, passo: 1, regola: "ciclo lati", distr: _mischia(altri, r) };
    }},

    /* torta: il numero di fette ripete in ciclo 2,3,4,5 (mai oltre 5) */
    { id: "fig_fraz", liv: 3, gen: function (r, liv) {
      var su = r() < 0.5;
      var ciclo = su ? [2, 3, 4, 5] : [5, 4, 3, 2];
      var s0 = _intero(r, 0, 3);
      var t = [], i;
      for (i = 0; i < 5; i++) t.push(_fig(0, 0, ciclo[(s0 + i) % 4]));
      var risN = ciclo[(s0 + 5) % 4];
      var ris = _fig(0, 0, risN);
      var altri = [], n;
      for (n = 2; n <= 5; n++) if (n !== risN) altri.push(_fig(0, 0, n));
      return { termini: t, risposta: ris, passo: 1, regola: "ciclo fette", distr: _mischia(altri, r) };
    }}
  ];

  function _scegliFamigliaFig(r, liv) {
    var cand = [], i;
    for (i = 0; i < FIG_FAMIGLIE.length; i++) {
      if (FIG_FAMIGLIE[i].liv <= liv) cand.push(FIG_FAMIGLIE[i]);
    }
    return cand[Math.floor(r() * cand.length)];
  }

  function _generaItemFig(r, liv) {
    var fam = _scegliFamigliaFig(r, liv);
    var it = fam.gen(r, liv);
    it.famiglia = fam.id;
    it.tipo = "fig";
    it.opzioni = _mischia([it.risposta].concat(it.distr), r);
    delete it.distr;
    return it;
  }

  function _uguale(a, b) {
    if (a === b) return true;
    if (a && b && a.fig && b.fig) return _figChiave(a) === _figChiave(b);
    return false;
  }

  /* PIANO DEL GIORNO — v2.1: dieci serie, sei numeriche e quattro a figure.
     Le posizioni delle figure sono scelte dal seed tra la 2a e la 10a:
     la prima serie resta sempre numerica (rientro morbido). */
  function _generaGiorno(seed) {
    var r = _mulberry32(((seed >>> 0) ^ 0xA5A5A5A5) >>> 0);
    var n = SQ_CONFIG.LIVELLI.length;
    var indici = [], i;
    for (i = 1; i < n; i++) indici.push(i);
    for (i = indici.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1));
      var tt = indici[i]; indici[i] = indici[j]; indici[j] = tt;
    }
    var posFig = {};
    var nFig = Math.min(SQ_CONFIG.FIGURE_AL_GIORNO, indici.length);
    for (i = 0; i < nFig; i++) posFig[indici[i]] = true;

    var out = [];
    for (i = 0; i < n; i++) {
      if (posFig[i]) out.push(_generaItemFig(r, SQ_CONFIG.LIVELLI[i]));
      else out.push(_generaItem(r, SQ_CONFIG.LIVELLI[i]));
    }
    return out;
  }

  /* --------------------- dati del giorno per giochi.js -------------------- */
  window.SQ_infoGiorno = function (seed) {
    var dom = _generaGiorno((seed >>> 0));
    var fam = [], tipi = [], i;
    for (i = 0; i < dom.length; i++) { fam.push(dom[i].famiglia); tipi.push(dom[i].tipo); }
    return { nDomande: dom.length, livelli: SQ_CONFIG.LIVELLI.slice(),
             famiglie: fam, tipi: tipi };
  };

  /* =========================================================================
     IL GIOCO
     ========================================================================= */

  function _avvia(seed, fine, contenitore) {

    contenitore = contenitore ||
                  document.querySelector("#cornice-sequenza") ||
                  document.getElementById("corpo-gioco") ||
                  document.body;

    contenitore.style.width = "100%";
    contenitore.style.maxWidth = "480px";
    contenitore.style.margin = "0 auto";
    var largh = Math.min(contenitore.clientWidth || 480, 480);
    var alt = Math.min(Math.round(largh * SQ_CONFIG.ALTEZZA / SQ_CONFIG.LARGHEZZA),
                       Math.round(window.innerHeight * 0.9));
    var canvas = document.createElement("canvas");
    canvas.id = "sequenza-canvas";
    canvas.width = SQ_CONFIG.LARGHEZZA;
    canvas.height = SQ_CONFIG.ALTEZZA;
    canvas.style.width = Math.round(alt * SQ_CONFIG.LARGHEZZA / SQ_CONFIG.ALTEZZA) + "px";
    canvas.style.height = alt + "px";
    canvas.style.display = "block";
    canvas.style.margin = "0 auto";
    canvas.style.touchAction = "none";
    canvas.style.background = "#f7f1e3";
    canvas.style.borderRadius = "12px";
    contenitore.innerHTML = "";
    contenitore.appendChild(canvas);

    var ctx = canvas.getContext("2d");
    var W = SQ_CONFIG.LARGHEZZA, H = SQ_CONFIG.ALTEZZA;
    var font = (window.CYS_HUD && window.CYS_HUD.FONT) ? window.CYS_HUD.FONT : "'Segoe UI', sans-serif";
    var rngFx = _mulberry32(((seed >>> 0) ^ 0x9E3779B9) >>> 0);

    var fxRidotti = (typeof window.EFFETTI_RIDOTTI !== "undefined" && !!window.EFFETTI_RIDOTTI) ||
      (typeof window.matchMedia === "function" &&
       window.matchMedia("(prefers-reduced-motion: reduce)").matches);

    var piano = _generaGiorno((typeof seed === "number" ? seed : 42) >>> 0);

    /* --------------------------- costanti di layout ---------------------- */
    var TILE_W = 70, TILE_H = 70, TILE_GAP = 6, TILE_Y = 262;
    var N_TESS = 6;
    var TILE_X0 = Math.round((W - (N_TESS * TILE_W + (N_TESS - 1) * TILE_GAP)) / 2);
    var OPT_W = 198, OPT_H = 78, OPT_GAPX = 14, OPT_GAPY = 18;
    var OPT_X0 = Math.round((W - (2 * OPT_W + OPT_GAPX)) / 2);
    var OPT_Y0 = 530;

    /* ------------------------------- stato ------------------------------- */
    var S = {
      fase: "intro",
      idx: 0,
      vite: SQ_CONFIG.VITE,
      corrette: 0,
      tentativi: 0,
      tempo: 0,
      tAnim: 0,
      scelto: -1,
      opStato: [],
      volo: null,
      scossa: 0,
      lampo: 0,
      cascata: -1,
      animata: false,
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
      grad.addColorStop(0, "#FBF6EA");
      grad.addColorStop(0.55, "#F7F1E3");
      grad.addColorStop(1, "#EFE6D2");
      g.fillStyle = grad; g.fillRect(0, 0, W, H);

      g.strokeStyle = "rgba(30,34,51,0.035)";
      g.lineWidth = 1;
      for (var y = 46; y < H; y += 34) {
        g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(W, y + 0.5); g.stroke();
      }

      var gr = _mulberry32(0xC4A7A1);
      for (var i = 0; i < 2600; i++) {
        var x = gr() * W, yy = gr() * H;
        var a = 0.015 + gr() * 0.035;
        g.fillStyle = (gr() < 0.5)
          ? "rgba(120,104,78," + a.toFixed(3) + ")"
          : "rgba(255,255,255," + (a * 1.6).toFixed(3) + ")";
        g.fillRect(x, yy, 1, 1);
      }

      var vg = g.createRadialGradient(W / 2, H * 0.45, 180, W / 2, H * 0.45, 560);
      vg.addColorStop(0, "rgba(0,0,0,0)");
      vg.addColorStop(1, "rgba(60,44,20,0.12)");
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

    /* ---------------------- figure (v2.1) ------------------------------- */
    /* Disegna una figura: poligono regolare (3-6 lati, ruotato, con il
       vertice 0 evidenziato per leggere la rotazione) oppure torta a fette.
       Il contorno non supera mai i 6 lati; fette da 2 a 5. */
    function _disegnaFigura(cx, cy, R, f, colore, spessore) {
      ctx.save();
      ctx.strokeStyle = colore;
      ctx.fillStyle = colore;
      ctx.lineWidth = Math.max(1.6, spessore || 2.4);
      ctx.lineJoin = "round";
      ctx.lineCap = "round";

      if (f.fraz > 0) {
        var n = Math.max(2, Math.min(5, f.fraz));
        for (var i = 0; i < n; i++) {
          var a0 = -Math.PI / 2 + i * Math.PI * 2 / n;
          var a1 = a0 + Math.PI * 2 / n;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.arc(cx, cy, R, a0, a1);
          ctx.closePath();
          if (i % 2 === 0) { ctx.globalAlpha = 0.26; ctx.fill(); ctx.globalAlpha = 1; }
          ctx.stroke();
        }
      } else {
        var nL = Math.max(3, Math.min(SQ_CONFIG.MAX_LATI, f.lati || 4));
        var rot = (f.rot || 0) * Math.PI / 180;
        ctx.beginPath();
        for (var k = 0; k < nL; k++) {
          var ang = -Math.PI / 2 + rot + k * Math.PI * 2 / nL;
          var px = cx + Math.cos(ang) * R;
          var py = cy + Math.sin(ang) * R;
          if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.globalAlpha = 0.14;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.stroke();
        /* vertice di partenza marcato: la rotazione della forma si legge */
        var ax = cx + Math.cos(-Math.PI / 2 + rot) * R;
        var ay = cy + Math.sin(-Math.PI / 2 + rot) * R;
        ctx.beginPath();
        ctx.arc(ax, ay, Math.max(2.6, R * 0.16), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    /* --------------------------- tessere --------------------------------- */
    function _tessera(x, y, w, h, valore, stato, scala) {
      var r = 10;
      var sc = scala || 1;
      ctx.save();

      if (stato === "slot") {
        var battio = fxRidotti ? 0 : (0.55 + 0.25 * Math.sin(_ora() / 280));
        ctx.fillStyle = "rgba(255,253,245,0.75)";
        _rr(x, y, w, h, r); ctx.fill();
        ctx.setLineDash([6, 5]);
        ctx.strokeStyle = "rgba(59,76,202," + (0.55 + 0.35 * battio).toFixed(2) + ")";
        ctx.lineWidth = 2;
        _rr(x + 1, y + 1, w - 2, h - 2, r); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "rgba(59,76,202," + (0.45 + 0.35 * battio).toFixed(2) + ")";
        ctx.font = "bold " + Math.round(28 * sc) + "px " + font;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("?", x + w / 2, y + h / 2 + 1);
        ctx.restore();
        return;
      }

      /* ombra di contatto */
      ctx.fillStyle = "rgba(60,44,20,0.16)";
      _rr(x + 1, y + 3, w, h, r); ctx.fill();

      if (stato === "accesa" || stato === "giusta") {
        var g = ctx.createLinearGradient(0, y, 0, y + h);
        g.addColorStop(0, "#5b6ae0");
        g.addColorStop(0.55, "#3B4CCA");
        g.addColorStop(1, "#2b39a0");
        ctx.fillStyle = g;
      } else if (stato === "spenta") {
        var gs = ctx.createLinearGradient(0, y, 0, y + h);
        gs.addColorStop(0, "#e6dfd0");
        gs.addColorStop(1, "#cfc6b4");
        ctx.fillStyle = gs;
      } else if (stato === "sbagliata") {
        var gb = ctx.createLinearGradient(0, y, 0, y + h);
        gb.addColorStop(0, "#f08a84");
        gb.addColorStop(1, "#c0392b");
        ctx.fillStyle = gb;
      } else {
        var gn = ctx.createLinearGradient(0, y, 0, y + h);
        gn.addColorStop(0, "#FFFDF7");
        gn.addColorStop(0.55, "#F3ECDA");
        gn.addColorStop(1, "#E4DAC2");
        ctx.fillStyle = gn;
      }
      _rr(x, y, w, h, r); ctx.fill();

      /* bisello chiaro/scuro */
      ctx.save();
      _rr(x, y, w, h, r); ctx.clip();
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.fillRect(x, y, w, 2);
      ctx.fillRect(x, y, 2, h);
      ctx.fillStyle = "rgba(0,0,0,0.10)";
      ctx.fillRect(x, y + h - 2, w, 2);
      ctx.fillRect(x + w - 2, y, 2, h);
      ctx.restore();

      /* bordo */
      if (stato === "spenta") ctx.strokeStyle = "rgba(120,110,90,0.35)";
      else if (stato === "giusta" || stato === "accesa") ctx.strokeStyle = "rgba(255,255,255,0.55)";
      else ctx.strokeStyle = "rgba(59,76,202,0.35)";
      ctx.lineWidth = 1.5;
      _rr(x + 1, y + 1, w - 2, h - 2, r); ctx.stroke();

      /* contenuto: cifra oppure figura */
      if (valore && valore.fig) {
        var colF = (stato === "accesa" || stato === "giusta") ? "#FFFDF5"
                 : (stato === "spenta" ? "rgba(90,80,60,0.55)" : "#2b39a0");
        _disegnaFigura(x + w / 2, y + h / 2 + 1, Math.min(w, h) * 0.30 * sc, valore, colF, 2.4 * sc);
      } else {
        ctx.fillStyle = (stato === "accesa" || stato === "giusta") ? "#FFFDF5"
                      : (stato === "spenta" ? "rgba(90,80,60,0.55)" : "#1E2233");
        var lung = String(valore).length;
        var base = lung >= 5 ? 16 : (lung === 4 ? 20 : (lung === 3 ? 26 : 31));
        ctx.font = "bold " + Math.round(base * sc) + "px " + font;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(valore), x + w / 2, y + h / 2 + 1);
      }
      ctx.restore();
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

    function _disegnaOpzioni() {
      if (S.fase !== "domanda" && S.fase !== "ko") return;
      var it = piano[S.idx];
      if (!it) return;
      for (var i = 0; i < 4; i++) {
        var z = _zonaOpzione(i);
        var stato = (S.opStato[i] || "normale");
        _opzione(z, it.opzioni[i], stato);
      }
    }

    function _opzione(z, valore, stato) {
      var r = 12;
      ctx.save();
      ctx.fillStyle = "rgba(60,44,20,0.14)";
      _rr(z.x + 1, z.y + 3, z.w, z.h, r); ctx.fill();

      var g = ctx.createLinearGradient(0, z.y, 0, z.y + z.h);
      if (stato === "giusta") { g.addColorStop(0, "#5b6ae0"); g.addColorStop(1, "#2b39a0"); }
      else if (stato === "sbagliata") { g.addColorStop(0, "#f08a84"); g.addColorStop(1, "#c0392b"); }
      else if (stato === "spenta") { g.addColorStop(0, "#e6dfd0"); g.addColorStop(1, "#cfc6b4"); }
      else { g.addColorStop(0, "#FFFDF7"); g.addColorStop(1, "#EFE7D3"); }
      ctx.fillStyle = g;
      _rr(z.x, z.y, z.w, z.h, r); ctx.fill();

      if (stato === "normale") {
        ctx.save(); _rr(z.x, z.y, z.w, z.h, r); ctx.clip();
        ctx.fillStyle = "rgba(255,255,255,0.6)"; ctx.fillRect(z.x, z.y, z.w, 2);
        ctx.fillStyle = "rgba(0,0,0,0.08)"; ctx.fillRect(z.x, z.y + z.h - 2, z.w, 2);
        ctx.restore();
      }

      ctx.strokeStyle = (stato === "giusta" || stato === "sbagliata")
        ? "rgba(255,255,255,0.55)" : "rgba(59,76,202,0.45)";
      ctx.lineWidth = 1.5;
      _rr(z.x + 1, z.y + 1, z.w - 2, z.h - 2, r); ctx.stroke();

      if (valore && valore.fig) {
        var colO = (stato === "giusta" || stato === "sbagliata") ? "#FFFDF5"
                 : (stato === "spenta" ? "rgba(90,80,60,0.5)" : "#2b39a0");
        _disegnaFigura(z.x + z.w / 2, z.y + z.h / 2 + 1, Math.min(z.w, z.h) * 0.30, valore, colO, 2.6);
      } else {
        ctx.fillStyle = (stato === "giusta" || stato === "sbagliata") ? "#FFFDF5"
                      : (stato === "spenta" ? "rgba(90,80,60,0.5)" : "#1E2233");
        ctx.font = "bold 32px " + font;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(valore), z.x + z.w / 2, z.y + z.h / 2 + 2);
      }

      if (stato === "sbagliata") {
        ctx.strokeStyle = "rgba(255,255,255,0.95)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(z.x + 14, z.y + z.h / 2 - 10);
        ctx.lineTo(z.x + 30, z.y + z.h / 2 + 10);
        ctx.moveTo(z.x + 30, z.y + z.h / 2 - 10);
        ctx.lineTo(z.x + 14, z.y + z.h / 2 + 10);
        ctx.stroke();
      }
      ctx.restore();
    }

    /* ------------------------------ HUD ---------------------------------- */
    function _formattaTempo(s) {
      s = Math.max(0, Math.ceil(s));
      var m = Math.floor(s / 60), r = s % 60;
      return m + ":" + (r < 10 ? "0" : "") + r;
    }

    function _disegnaHUD() {
      var p = _punti().tot;
      if (window.CYS_HUD && typeof window.CYS_HUD.fascia === "function") {
        var z = window.CYS_HUD.fascia(ctx, W);
        var fineX = window.CYS_HUD.voce(ctx, z.xo, z.y, _S("g_seq_hud"),
                                        (S.idx + 1) + "/" + piano.length);
        if (typeof window.CYS_HUD.voce === "function") {
          window.CYS_HUD.voce(ctx, fineX + 14, z.y, _S("g_seq_hud_punti"), String(p));
        }
        if (typeof window.CYS_HUD.centro === "function") {
          window.CYS_HUD.centro(ctx, z.xc, z.y, _formattaTempo(SQ_CONFIG.TETTO_TEMPO_S - S.tempo));
        } else {
          window.CYS_HUD.voce(ctx, z.xc, z.y, _S("g_seq_hud_tempo"),
                              _formattaTempo(SQ_CONFIG.TETTO_TEMPO_S - S.tempo));
        }
        if (typeof window.CYS_HUD.vite === "function") {
          window.CYS_HUD.vite(ctx, z.xd, z.y, Math.max(S.vite, 0), SQ_CONFIG.VITE, "#ffd166");
        }
      } else {
        ctx.save();
        ctx.fillStyle = "rgba(10,10,18,0.55)";
        ctx.fillRect(0, 0, W, 22);
        ctx.font = "bold 13px " + font;
        ctx.fillStyle = "#f0ede6";
        ctx.textBaseline = "alphabetic";
        ctx.textAlign = "left";
        ctx.fillText(_S("g_seq_hud") + " " + (S.idx + 1) + "/" + piano.length, 8, 15);
        ctx.fillText(_S("g_seq_hud_punti") + " " + p, 120, 15);
        ctx.textAlign = "center";
        ctx.fillText(_formattaTempo(SQ_CONFIG.TETTO_TEMPO_S - S.tempo), W / 2, 15);
        ctx.textAlign = "right";
        ctx.fillStyle = "#ffd166";
        ctx.fillText("\u2665 " + Math.max(S.vite, 0), W - 8, 15);
        ctx.restore();
      }
      ctx.textAlign = "left";
    }

    /* --------------------------- schermata gioco ------------------------- */
    function _disegnaGioco() {
      var it = piano[S.idx];

      ctx.textAlign = "center";
      ctx.fillStyle = "#2b39a0";
      ctx.font = "bold 20px " + font;
      ctx.fillText(_S("g_seq_hud").toUpperCase(), W / 2, 60);
      ctx.fillStyle = "rgba(30,34,51,0.78)";
      ctx.font = "18px " + font;
      ctx.fillText(_S("g_seq_domanda"), W / 2, 88);

      /* pannello */
      var px = 18, py = 200, pw = W - 36, ph = 176;
      ctx.save();
      ctx.fillStyle = "rgba(60,44,20,0.12)";
      _rr(px + 1, py + 4, pw, ph, 16); ctx.fill();
      var gp = ctx.createLinearGradient(0, py, 0, py + ph);
      gp.addColorStop(0, "#FFFEFA");
      gp.addColorStop(1, "#F5EEDC");
      ctx.fillStyle = gp;
      _rr(px, py, pw, ph, 16); ctx.fill();
      ctx.strokeStyle = "rgba(59,76,202,0.16)";
      ctx.lineWidth = 1.5;
      _rr(px + 0.5, py + 0.5, pw - 1, ph - 1, 16); ctx.stroke();
      ctx.restore();

      /* tessere */
      for (var i = 0; i < N_TESS; i++) {
        var x = TILE_X0 + i * (TILE_W + TILE_GAP);
        if (i < 5) {
          var acceso = (S.fase === "ok" && S.cascata >= i);
          var stato = acceso ? "accesa" : "normale";
          _tessera(x, TILE_Y, TILE_W, TILE_H, it.termini[i], stato);
        } else {
          if (S.fase === "ok") {
            _tessera(x, TILE_Y, TILE_W, TILE_H, it.risposta, "giusta");
          } else {
            _tessera(x, TILE_Y, TILE_W, TILE_H, "?", "slot");
          }
        }
      }

      if (S.fase === "ok") {
        ctx.textAlign = "center";
        ctx.fillStyle = "rgba(43,57,160,0.95)";
        ctx.font = "bold 19px " + font;
        ctx.fillText(_S("g_seq_regola", { r: _regola(it) }), W / 2, 408);
      }
      if (S.fase === "ko" && S.scelto >= 0) {
        ctx.textAlign = "center";
        ctx.fillStyle = "rgba(192,57,43,0.95)";
        ctx.font = "bold 19px " + font;
        ctx.fillText(_S("g_seq_riprova"), W / 2, 408);
      }

      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(30,34,51,0.70)";
      ctx.font = "17px " + font;
      ctx.fillText(_S("g_seq_vite_rimaste", { n: Math.max(S.vite, 0) }), W / 2, H - 22);

      /* la tessera in volo (snap magnetico) */
      if (S.volo) {
        var v = S.volo;
        var t = Math.min(1, v.t / 0.24);
        var e = 1 - Math.pow(1 - t, 3);
        var vx = v.daX + (v.versoX - v.daX) * e;
        var vy = v.daY + (v.versoY - v.daY) * e;
        var sc = 1 - 0.12 * e;
        ctx.save();
        ctx.translate(vx + TILE_W / 2, vy + TILE_H / 2);
        ctx.scale(sc, sc);
        ctx.fillStyle = "rgba(59,76,202,0.95)";
        _rr(-TILE_W / 2, -TILE_H / 2, TILE_W, TILE_H, 10); ctx.fill();
        if (v.valore && v.valore.fig) {
          _disegnaFigura(0, 1, TILE_W * 0.30, v.valore, "#FFFDF5", 2.4);
        } else {
          ctx.fillStyle = "#FFFDF5";
          ctx.font = "bold 27px " + font;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(String(v.valore), 0, 1);
        }
        ctx.restore();
      }
    }

    /* --------------------------- intro / fine ---------------------------- */
    function _disegnaIntro() {
      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "#FBF6EA");
      g.addColorStop(1, "#EFE6D2");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";

      ctx.fillStyle = "#141826";
      ctx.font = "bold 54px " + font;
      ctx.fillText(_S("g_seq_nome"), W / 2, 178);

      ctx.fillStyle = "#2b39a0";
      ctx.font = "bold 26px " + font;
      ctx.fillText(_S("g_seq_intro_tit2"), W / 2, 222);

      var px = 28, py = 268, pw = W - 56, ph = 318;
      ctx.fillStyle = "rgba(60,44,20,0.14)";
      _rr(px + 1, py + 5, pw, ph, 18); ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      _rr(px, py, pw, ph, 18); ctx.fill();
      ctx.strokeStyle = "rgba(43,57,160,0.30)";
      ctx.lineWidth = 2;
      _rr(px + 1, py + 1, pw - 2, ph - 2, 18); ctx.stroke();

      ctx.fillStyle = "#141826";
      ctx.font = "24px " + font;
      ctx.fillText(_S("g_seq_intro1"), W / 2, py + 62);
      ctx.fillText(_S("g_seq_intro2"), W / 2, py + 108);
      ctx.fillText(_S("g_seq_intro3"), W / 2, py + 154);

      /* mini-serie di esempio: 2 5 8 ? */
      var mw = 44, mg = 8, mTot = 4 * mw + 3 * mg;
      var mx0 = Math.round((W - mTot) / 2), my = py + 190;
      _tessera(mx0, my, mw, mw, 2, "normale", 0.62);
      _tessera(mx0 + mw + mg, my, mw, mw, 5, "normale", 0.62);
      _tessera(mx0 + 2 * (mw + mg), my, mw, mw, 8, "normale", 0.62);
      _tessera(mx0 + 3 * (mw + mg), my, mw, mw, "?", "slot", 0.62);

      ctx.fillStyle = "#2A2E3D";
      ctx.font = "20px " + font;
      ctx.fillText(_S("g_seq_meta"), W / 2, py + 274);

      ctx.fillStyle = "#2b39a0";
      ctx.font = "bold 19px " + font;
      ctx.fillText(_S("g_seq_giorno"), W / 2, 646);

      ctx.fillStyle = "#141826";
      ctx.font = "bold 24px " + font;
      ctx.fillText(_S("g_seq_tocca"), W / 2, 716);
      ctx.textAlign = "left";
    }

    function _disegnaFine() {
      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "#FBF6EA");
      g.addColorStop(1, "#EFE6D2");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = "center";

      ctx.fillStyle = S.risolto ? "#2b39a0" : "#c0392b";
      ctx.font = "bold 40px " + font;
      ctx.fillText(_S(S.risolto ? "g_seq_ok_tit" : "g_seq_ko_tit"), W / 2, 250);

      ctx.fillStyle = "#141826";
      ctx.font = "bold 30px " + font;
      ctx.fillText(_S("g_seq_corrette", { c: S.corrette, n: piano.length }), W / 2, 316);

      ctx.fillStyle = "rgba(30,34,51,0.80)";
      ctx.font = "19px " + font;
      ctx.fillText(_S("g_seq_tempo_tent", { t: Math.round(S.tempo), k: S.tentativi }), W / 2, 356);

      ctx.fillStyle = "#8a5a00";
      ctx.font = "bold 22px " + font;
      ctx.fillText(_S("g_seq_punti", { p: _punti().tot }), W / 2, 410);
      ctx.textAlign = "left";
    }

    /* --------------------------- punti / fine ---------------------------- */
    function _punti() {
      /* v2.0: 80 dai risultati + 10 a vita residua (max 20 con due vite) = 100 */
      var daCorrette = Math.round((S.corrette / piano.length) * 80);
      var daVite = Math.max(S.vite, 0) * 10;
      return { daCorrette: daCorrette, daVite: daVite, tot: daCorrette + daVite };
    }

    function _segnalaFine() {
      if (S.fase !== "fine" || S.fineMostrata) return;
      S.fineMostrata = true;
      var p = _punti();
      var dett = S.risolto
        ? _S("g_seq_det_v", { n: piano.length, t: Math.round(S.tempo) })
        : _S("g_seq_det_m", { i: S.idx + 1, n: piano.length, c: S.corrette });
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
              livello_max: SQ_CONFIG.LIVELLI[Math.min(S.idx, SQ_CONFIG.LIVELLI.length - 1)],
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
      S.cascata = -1;
      S.volo = null;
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
      var valore = it.opzioni[i];
      S.tentativi++;
      S.scelto = i;
      _suono("colpo");

      if (_uguale(valore, it.risposta)) {
        S.fase = "ok";
        S.tAnim = 0;
        S.cascata = -1;
        var z = _zonaOpzione(i);
        S.opStato[i] = "giusta";
        S.volo = {
          daX: z.x + (z.w - TILE_W) / 2,
          daY: z.y + (z.h - TILE_H) / 2,
          versoX: TILE_X0 + 5 * (TILE_W + TILE_GAP),
          versoY: TILE_Y,
          valore: valore,
          t: 0
        };
        _suono("campanella");
        _ponte("ripple", z.x + z.w / 2, z.y + z.h / 2, "#3B4CCA");
        _ponte("pulse", 1.02, 160);
      } else {
        S.fase = "ko";
        S.tAnim = 0;
        S.opStato[i] = "sbagliata";
        S.vite--;
        S.scossa = fxRidotti ? 0 : 0.22;
        _suono("scoppio", 2);
        _ponte("flash", 0.10, 140);
        _ponte("ripple", z.x + z.w / 2, z.y + z.h / 2, "#c0392b");
        if (S.vite <= 0) {
          S.causa = _S("g_seq_causa_vite");
          S.risolto = false;
          S.fase = "fine";
          S.tempoFine = 0;
          _suono("morte");
        }
      }
    }

    function _update(dt) {
      /* v1.4: il tempo scorre solo in partita */
      if (S.fase !== "intro" && S.fase !== "fine") S.tempo += dt;
      if (S.scossa > 0) S.scossa -= dt;
      if (S.lampo > 0) S.lampo -= dt;

      if (S.fase === "domanda" || S.fase === "ok" || S.fase === "ko") {
        if (S.tempo >= SQ_CONFIG.TETTO_TEMPO_S) {
          S.causa = _S("g_seq_causa_tempo");
          S.risolto = false;
          S.fase = "fine";
          S.tempoFine = 0;
          _suono("morte");
        }
      }

      if (S.fase === "ok") {
        S.tAnim += dt;
        if (S.volo) {
          S.volo.t += dt;
          if (S.volo.t >= 0.24) S.volo = null;
        }
        var k = Math.floor((S.tAnim - 0.26) / 0.06) + 1;
        if (S.tAnim >= 0.26 && k > S.cascata) {
          S.cascata = Math.min(5, k);
          if (S.cascata <= 5) _suono("catena");
        }
        if (S.tAnim >= 0.26 && !S.animata) {
          S.animata = true;
          S.lampo = 0.18;
          _ponte("flash", 0.08, 160);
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

      if (S.fase === "intro") {
        ctx.restore();
        _disegnaIntro();
        return;
      }
      if (S.fase === "fine") {
        ctx.restore();
        _disegnaFine();
        return;
      }

      _disegnaGioco();
      _disegnaOpzioni();
      _disegnaHUD();
      ctx.restore();

      if (S.lampo > 0) {
        ctx.fillStyle = "rgba(255,236,180," + (S.lampo / 0.18 * 0.35).toFixed(2) + ")";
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
    var ultimo = 0;
    function frame(ts) {
      if (!ultimo) ultimo = ts;
      var dt = Math.min(0.033, (ts - ultimo) / 1000);
      ultimo = ts;
      _update(dt);
      _disegna();
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  /* ------------------------------- API ---------------------------------- */
  window.avviaSequenza = function (seed, fine, contenitore) {
    _avvia((typeof seed === "number" ? seed : 42) >>> 0,
           (typeof fine === "function" ? fine : null),
           contenitore);
  };
  window.SQ_CONFIG = SQ_CONFIG;

})();
