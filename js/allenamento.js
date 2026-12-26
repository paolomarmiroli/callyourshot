"use strict";
/* ============================================================
   CallYourShot — js/allenamento.js  (v1.1)
   Run d'allenamento con SEED LIBERO: non tocca streak, profezie,
   classifica, responso del giorno. Massimo 3 al giorno.

   API:  CYS_ALLENAMENTO.apri(voceGioco, onChiudi)
         CYS_ALLENAMENTO.disponibili()
         CYS_ALLENAMENTO.MAX

   v1.1 (allineamento con motore.js M5.3.1):
   - firma a due argomenti: apri(voce, onChiudi). La callback
     onChiudi viene invocata in OGNI chiusura dell'overlay: ✕,
     "Chiudi" e "Ancora un allenamento" (prima di riaprire).
     Cosi' il contatore sul pulsante della home si riallinea
     subito, senza aspettare il prossimo disegno.
   - SELEZIONE AMMESSA: se si chiude prima di aver finito la run
     (✕ o "Chiudi" durante il gioco), l'allenamento viene
     restituito al contatore (rimborso), cosi' un tocco distratto
     non brucia una delle 3 run.
   - il titolo dell'overlay mostra i rimasti DOPO aver impegnato
     la run in corso.
   - seed libero: orologio + contatore, mai uguale al seed del
     giorno (controllo esplicito se seedGiorno() esiste).
   - Esc chiude l'overlay; il body viene bloccato allo scroll.
   - il contenitore del gioco viene svuotato alla fine: il canvas
     sparisce dietro il pannello e non resta visibile.
   - una sola istanza per volta (se un overlay e' gia' aperto,
     apri() non fa nulla).
   ============================================================ */
(function () {

  var MAX_AL_GIORNO = 3;

  /* ---------------------- contatore giornaliero (UTC) ------------------ */

  function _oggi() {
    var d = new Date();
    return d.getUTCFullYear() + "-" + (d.getUTCMonth() + 1) + "-" + d.getUTCDate();
  }
  function _chiave() { return "cys_all_used_" + _oggi(); }
  function _usati() {
    try { return parseInt(localStorage.getItem(_chiave()) || "0", 10) || 0; }
    catch (e) { return 0; }
  }
  function _scrivi(n) {
    try { localStorage.setItem(_chiave(), String(Math.max(0, n))); } catch (e) {}
  }
  function _segnaUsato() { _scrivi(_usati() + 1); }
  function _rimborsa() { if (_usati() > 0) _scrivi(_usati() - 1); }
  function disponibili() { return Math.max(0, MAX_AL_GIORNO - _usati()); }

  /* seed libero ma "misto": data, contatore e orologio.
     Non coincide mai col seed del giorno (puro numero di data). */
  function _nuovoSeed() {
    var t = Date.now();
    var s = ((t & 0xffffffff) ^ ((t / 1000) | 0) ^ (_usati() * 7919)) >>> 0;
    if (!s) s = 1;
    try {
      if (typeof window.seedGiorno === "function") {
        var g = window.seedGiorno() >>> 0;
        if (s === g) s = (s + 1) >>> 0 || 1;
      }
    } catch (e) { /* nessun controllo, va bene lo stesso */ }
    return s;
  }

  /* ------------------------------ stato modulo ------------------------- */

  var _aperto = null;          /* overlay attivo, per evitare doppie aperture */

  /* ------------------------------- apertura ---------------------------- */

  function apri(voce, onChiudi) {
    if (_aperto) return;
    if (!voce || typeof voce.monta !== "function") {
      console.warn("[allenamento] voce gioco non valida");
      return;
    }
    if (disponibili() <= 0) {
      alert(S("g_all_finiti"));
      return;
    }

    var overlay = document.createElement("div");
    overlay.style.cssText =
      "position:fixed;inset:0;z-index:9999;background:rgba(20,18,31,0.97);" +
      "display:flex;flex-direction:column;align-items:center;overflow:auto;padding:10px;box-sizing:border-box";

    var testa = document.createElement("div");
    testa.style.cssText =
      "width:100%;max-width:480px;display:flex;justify-content:space-between;align-items:center;" +
      "color:#efedf7;font:bold 15px 'Segoe UI',sans-serif;padding:6px 4px";

    /* si impegna la run subito, cosi' il titolo mostra i rimasti veri */
    _segnaUsato();

    var tit = document.createElement("span");
    tit.textContent = S("g_all_titolo", { g: voce.nome, n: disponibili() });

    var chiudi = document.createElement("button");
    chiudi.type = "button";
    chiudi.textContent = "\u2715";
    chiudi.setAttribute("aria-label", S("g_all_chiudi"));
    chiudi.style.cssText =
      "background:none;border:none;color:#9b97b8;font-size:20px;cursor:pointer;padding:0 8px";
    chiudi.onclick = function () { esci(); };

    testa.appendChild(tit);
    testa.appendChild(chiudi);

    var contenitore = document.createElement("div");
    contenitore.id = "cornice-allenamento";
    contenitore.style.cssText = "width:100%;max-width:480px;margin:0 auto";

    overlay.appendChild(testa);
    overlay.appendChild(contenitore);
    document.body.appendChild(overlay);
    _aperto = overlay;

    var overflowPrima = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    var finito = false;         /* run conclusa (fine() chiamata) */

    /* chiusura pulita in OGNI percorso: ✕, "Chiudi", "Ancora", Esc */
    function esci() {
      if (!overlay.parentNode) return;
      if (!finito) _rimborsa();            /* run interrotta: si restituisce */
      document.body.style.overflow = overflowPrima || "";
      document.removeEventListener("keydown", onKey);
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      _aperto = null;
      if (typeof onChiudi === "function") {
        try { onChiudi(); } catch (e) { /* una callback difettosa non rompe nulla */ }
      }
    }

    function onKey(e) {
      if (e.key === "Escape") esci();
    }
    document.addEventListener("keydown", onKey);

    /* --------------------------- gioco ---------------------------------- */
    voce.monta(contenitore, _nuovoSeed(), function (esito) {
      if (finito) return;
      finito = true;

      /* il canvas del gioco va via: dietro il pannello non resta nulla */
      contenitore.innerHTML = "";
      contenitore.style.display = "none";

      var pannello = document.createElement("div");
      pannello.style.cssText =
        "position:absolute;inset:0;background:rgba(20,18,31,0.94);display:flex;" +
        "flex-direction:column;align-items:center;justify-content:center;color:#efedf7;" +
        "font:17px 'Segoe UI',sans-serif;gap:14px;padding:20px;text-align:center";

      var t1 = document.createElement("div");
      t1.style.cssText = "font:bold 24px 'Segoe UI',sans-serif";
      t1.textContent = esito && esito.risolto ? S("g_all_riuscito") : S("g_all_mancato");

      var t2 = document.createElement("div");
      t2.style.cssText = "color:#b6b0cf;font-size:16px;line-height:1.45;max-width:340px";
      t2.textContent = (esito && esito.dettaglio ? esito.dettaglio + " \u00b7 " : "") + S("g_all_nonconta");

      var t3 = document.createElement("div");
      t3.style.cssText = "font:bold 20px 'Segoe UI',sans-serif;color:#ffc94d";
      t3.textContent = S("g_all_punti", { p: esito && esito.punti != null ? esito.punti : 0 });

      pannello.appendChild(t1);
      pannello.appendChild(t2);
      pannello.appendChild(t3);

      if (disponibili() > 0) {
        var ancora = document.createElement("button");
        ancora.type = "button";
        ancora.textContent = S("g_all_ancora");
        ancora.style.cssText =
          "background:#6d4aff;border:none;border-radius:10px;color:#fff;font:bold 16px 'Segoe UI',sans-serif;" +
          "padding:12px 22px;cursor:pointer";
        ancora.onclick = function () {
          esci();          /* chiude questo overlay e riallinea la home */
          apri(voce, onChiudi);
        };
        pannello.appendChild(ancora);
      }

      var esciBtn = document.createElement("button");
      esciBtn.type = "button";
      esciBtn.textContent = S("g_all_chiudi");
      esciBtn.style.cssText =
        "background:none;border:1px solid #4a4570;border-radius:10px;color:#b6b0cf;" +
        "font:15px 'Segoe UI',sans-serif;padding:10px 20px;cursor:pointer";
      esciBtn.onclick = function () { esci(); };
      pannello.appendChild(esciBtn);

      overlay.style.overflow = "hidden";
      overlay.appendChild(pannello);
    });
  }

  window.CYS_ALLENAMENTO = {
    apri: apri,
    disponibili: disponibili,
    MAX: MAX_AL_GIORNO
  };

})();
