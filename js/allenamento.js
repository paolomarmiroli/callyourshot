"use strict";
/* ============================================================
   CallYourShot — js/allenamento.js
   Run d'allenamento con SEED LIBERO: non tocca streak, profezie,
   classifica, responso del giorno. Massimo 3 al giorno.
   API:  CYS_ALLENAMENTO.apri(voceGioco)
         CYS_ALLENAMENTO.disponibili()
   ============================================================ */
(function () {

  var MAX_AL_GIORNO = 3;

  function _oggi() {
    var d = new Date();
    return d.getUTCFullYear() + "-" + (d.getUTCMonth() + 1) + "-" + d.getUTCDate();
  }
  function _chiave() { return "cys_all_used_" + _oggi(); }
  function _usati() {
    try { return parseInt(localStorage.getItem(_chiave()) || "0", 10) || 0; }
    catch (e) { return 0; }
  }
  function _segnaUsato() {
    try { localStorage.setItem(_chiave(), String(_usati() + 1)); } catch (e) {}
  }
  function disponibili() { return Math.max(0, MAX_AL_GIORNO - _usati()); }

  function _nuovoSeed() {
    /* seed libero ma "misto": data, contatore e orologio.
       Non coincide mai col seed del giorno (che e' puro numero di data). */
    var t = Date.now();
    var s = ((t & 0xffffffff) ^ ((t / 1000) | 0) ^ (_usati() * 7919)) >>> 0;
    return s || 1;
  }

  function _chiudi(overlay) {
    if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
  }

  function apri(voce) {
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
    testa.style.cssText = "width:100%;max-width:480px;display:flex;justify-content:space-between;align-items:center;color:#efedf7;font:bold 15px 'Segoe UI',sans-serif;padding:6px 4px";
    var tit = document.createElement("span");
    tit.textContent = S("g_all_titolo", { g: voce.nome, n: disponibili() });
    var chiudi = document.createElement("button");
    chiudi.textContent = "✕";
    chiudi.style.cssText = "background:none;border:none;color:#9b97b8;font-size:20px;cursor:pointer;padding:0 8px";
    chiudi.onclick = function () { _chiudi(overlay); };
    testa.appendChild(tit); testa.appendChild(chiudi);

    var contenitore = document.createElement("div");
    contenitore.id = "cornice-allenamento";
    contenitore.style.cssText = "width:100%;max-width:480px;margin:0 auto";

    overlay.appendChild(testa);
    overlay.appendChild(contenitore);
    document.body.appendChild(overlay);

    _segnaUsato();

    var finito = false;
    voce.monta(contenitore, _nuovoSeed(), function (esito) {
      if (finito) return;
      finito = true;
      var pannello = document.createElement("div");
      pannello.style.cssText =
        "position:absolute;inset:0;background:rgba(20,18,31,0.94);display:flex;" +
        "flex-direction:column;align-items:center;justify-content:center;color:#efedf7;" +
        "font:16px 'Segoe UI',sans-serif;gap:14px;padding:20px;text-align:center";
      var t1 = document.createElement("div");
      t1.style.cssText = "font:bold 22px 'Segoe UI',sans-serif";
      t1.textContent = esito && esito.risolto ? S("g_all_riuscito") : S("g_all_mancato");
      var t2 = document.createElement("div");
      t2.style.cssText = "color:#9b97b8;font-size:14px;max-width:340px";
      t2.textContent = (esito && esito.dettaglio ? esito.dettaglio + " · " : "") + S("g_all_nonconta");
      var t3 = document.createElement("div");
      t3.style.cssText = "font:bold 18px 'Segoe UI',sans-serif;color:#ffc94d";
      t3.textContent = S("g_all_punti", { p: esito && esito.punti != null ? esito.punti : 0 });
      pannello.appendChild(t1); pannello.appendChild(t2); pannello.appendChild(t3);

      if (disponibili() > 0) {
        var ancora = document.createElement("button");
        ancora.textContent = S("g_all_ancora");
        ancora.style.cssText = "background:#6d4aff;border:none;border-radius:10px;color:#fff;font:bold 15px 'Segoe UI',sans-serif;padding:12px 22px;cursor:pointer";
        ancora.onclick = function () { _chiudi(overlay); apri(voce); };
        pannello.appendChild(ancora);
      }
      var esci = document.createElement("button");
      esci.textContent = S("g_all_chiudi");
      esci.style.cssText = "background:none;border:1px solid #4a4570;border-radius:10px;color:#9b97b8;font:14px 'Segoe UI',sans-serif;padding:10px 20px;cursor:pointer";
      esci.onclick = function () { _chiudi(overlay); };
      pannello.appendChild(esci);

      overlay.style.position = "fixed";
      overlay.style.overflow = "hidden";
      overlay.appendChild(pannello);
    });
  }

  window.CYS_ALLENAMENTO = { apri: apri, disponibili: disponibili, MAX: MAX_AL_GIORNO };

})();
