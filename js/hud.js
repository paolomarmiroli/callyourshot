"use strict";
/* ============================================================================
   CallYourShot — js/hud.js  ·  HUD unico (M5.6 — palette Incastri)
   ----------------------------------------------------------------------------
   M5.6: in CYS_PALETTE la voce "analogia" diventa "blocchi"
   (accento #FFB45C, complementare #9B85FF, sfondo scuro #1b2038 -> #111424).
   Nessuna modifica alla resa: fascia 30 px, etichette 11 / valori 15 /
   tempo 15 bianco pieno, opacità 0,82, pip 4,5, pillola 13.

   Stessa API della M5.4: fascia / voce / centro / vite / pillola / tempo / nota.
   Cambia solo la resa, per leggere la fascia a colpo d'occhio anche sul
   telefono (dove il canvas viene rimpicciolito):
     - fascia da 22 a 30 px  (CYS_HUD.ALTEZZA)
     - etichette 9 -> 11 px, valori 13 -> 15 px, centro 12 -> 15 px e bianco
       pieno (prima era grigio al 55%: il tempo si perdeva)
     - pip vita raggio 3,5 -> 4,5 px, passo 4 -> 5
     - testi secondari piu' netti: TENUE da 0,55 a 0,82 di opacita'
     - fascia un po' piu' solida: 0,55 -> 0,66
     - pillola 11 -> 13 px (altezza 16 -> 20), nota 10 -> 12 px
     - margini laterali 8 -> 10 px

   ATTENZIONE — chi disegna dentro la fascia deve stare sotto 30 px:
     * Popped Bubbles partiva a TOP_Y 18 -> portare a 32
     * Brick Breaker partiva a 46 -> resta valido
     * Sky Streak (HUD in Phaser/canvas propria): nessuna modifica
     * Hurdles / Fly Jet / Sequenza / Incastri: il contenuto parte da 32 px
       in giu' (Sequenza e Incastri partono da 60/142)
   Se preferisci non toccare gli altri giochi, basta rimettere ALT a 22:
   la tipografia piu' grande entra comunque (valore 15 px in 22 px di fascia,
   con y = int(h/2)+5 = 16), solo un po' piu' stretta.

   USO:
     CYS_HUD.fascia(ctx, W);   -> { xo, xc, xd, y, h }
     CYS_HUD.voce(ctx, z.xo, z.y, "mattoni", "12/53");
     CYS_HUD.centro(ctx, z.xc, z.y, "1:42");
     CYS_HUD.vite(ctx, z.xd, z.y, 2, 3, "#ffd166");
   ============================================================================ */
(function () {

  var COL = {
    TESTO:   "#ffffff",                  /* valori e tempo */
    TENUE:   "rgba(255,255,255,0.82)",   /* etichette */
    ACCENTO: "#ffd166",                  /* oro: combo, metriche speciali */
    PERICOLO:"#ff4b3e",
    FASCIA:  "rgba(10,10,18,0.66)",
    VUOTO:   "rgba(255,255,255,0.38)"    /* bordo del pip vita esaurita */
  };

  var FONT = "'Segoe UI', system-ui, sans-serif";
  var ALT = 30;                          /* M5.5: era 22 */
  var R_PIP = 4.5;                       /* M5.5: era 3,5 */

  /* ----------------------------- fascia --------------------------------- */

  function fascia(ctx, larghezza, altezza) {
    var h = altezza || ALT;
    ctx.save();
    ctx.fillStyle = COL.FASCIA;
    ctx.fillRect(0, 0, larghezza, h);
    ctx.restore();
    return { xo: 10, xc: larghezza / 2, xd: larghezza - 10,
             y: Math.round(h / 2) + 5, h: h };
  }

  /* ------------------------- zone di testo ------------------------------- */

  /* Sinistra: etichetta piccola + valore. Ritorna la x dopo il valore. */
  function voce(ctx, x, y, etichetta, valore) {
    ctx.save();
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.font = "11px " + FONT;
    ctx.fillStyle = COL.TENUE;
    var e = String(etichetta || "");
    ctx.fillText(e, x, y - 1);
    var larghE = ctx.measureText(e).width;
    ctx.font = "bold 15px " + FONT;
    ctx.fillStyle = COL.TESTO;
    ctx.fillText(String(valore), x + larghE + 6, y);
    var fine = x + larghE + 6 + ctx.measureText(String(valore)).width;
    ctx.restore();
    return fine;
  }

  /* Centro: tempo o progressione. Bianco pieno, non piu' grigio tenue. */
  function centro(ctx, xc, y, testo) {
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.font = "bold 15px " + FONT;
    ctx.fillStyle = COL.TESTO;
    ctx.fillText(String(testo), xc, y);
    ctx.restore();
  }

  /* ------------------------------ vite ----------------------------------- */

  function vite(ctx, xd, y, n, max, colore) {
    n = Math.max(0, n | 0);
    max = Math.max(0, max | 0);
    var acc = colore || COL.ACCENTO;
    ctx.save();
    ctx.textAlign = "right";
    ctx.textBaseline = "alphabetic";

    if (max > 5) {
      ctx.font = "bold 15px " + FONT;
      ctx.fillStyle = n > 0 ? COL.TESTO : COL.VUOTO;
      ctx.fillText("\u2665 \u00d7" + n, xd, y);
      ctx.restore();
      return xd;
    }

    var passo = R_PIP * 2 + 5;
    var inizio = xd - (max * passo - 5);
    for (var i = 0; i < max; i++) {
      var cx = inizio + i * passo + R_PIP;
      if (i < n) {
        ctx.fillStyle = acc;
        ctx.beginPath(); ctx.arc(cx, y - 5, R_PIP, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.50)";
        ctx.beginPath(); ctx.arc(cx - 1.2, y - 6.2, R_PIP * 0.38, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.strokeStyle = COL.VUOTO;
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(cx, y - 5, R_PIP - 0.6, 0, Math.PI * 2); ctx.stroke();
      }
    }
    ctx.restore();
    return inizio;
  }

  /* ---------------------------- etichette -------------------------------- */

  function pillola(ctx, x, y, testo, colore) {
    ctx.save();
    ctx.font = "bold 13px " + FONT;
    var w = ctx.measureText(String(testo)).width + 16;
    var h = 20;
    ctx.fillStyle = colore || COL.ACCENTO;
    var r = h / 2;
    ctx.beginPath();
    ctx.moveTo(x - w / 2 + r, y - h / 2);
    ctx.arcTo(x + w / 2, y - h / 2, x + w / 2, y + h / 2, r);
    ctx.arcTo(x + w / 2, y + h / 2, x - w / 2, y + h / 2, r);
    ctx.arcTo(x - w / 2, y + h / 2, x - w / 2, y - h / 2, r);
    ctx.arcTo(x - w / 2, y - h / 2, x + w / 2, y - h / 2, r);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#141020";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(testo), x, y + 0.5);
    ctx.restore();
  }

  /* ------------------------------ utility -------------------------------- */

  function tempo(sec) {
    sec = Math.max(0, Math.ceil(sec));
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ":" + (s < 10 ? "0" : "") + s;
  }

  function nota(ctx, x, y, testo, allineamento) {
    ctx.save();
    ctx.font = "12px " + FONT;
    ctx.fillStyle = COL.TENUE;
    ctx.textAlign = allineamento || "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(String(testo), x, y);
    ctx.restore();
  }

  /* Costanti colore per tutti i giochi */
  var CYS_PALETTE = {
    skystreak:    { accento: '#C4B5FF', complementare: '#7A3CFF', sfondo: ['#0B0B1F', '#2A1B5E'] },
    hurdles:      { accento: '#FFE08A', complementare: '#8FD36A', sfondo: ['#BFE8FF', '#8FD36A'] },
    brickbreaker: { accento: '#FFD15C', complementare: '#E5534B', sfondo: ['#141127', '#1A1630'] },
    poppedbubbles:{ accento: '#7FD8FF', complementare: '#FF9AD2', sfondo: ['#0A1626', '#101C2E'] },
    flyjet:       { accento: '#E0442E', complementare: '#7FE7FF', sfondo: ['#CFEBFF', '#EAF6FF', '#FFF3DC'] },
    sequenza:     { accento: '#3B4CCA', complementare: '#37B37A', sfondo: ['#F7F1E3', '#EFE7D6'] },
    blocchi:      { accento: '#FFB45C', complementare: '#9B85FF', sfondo: ['#1B2038', '#111424'] }
  };

  window.CYS_HUD = {
    COLORI: COL,
    PALETTE: CYS_PALETTE,
    FONT: FONT,
    ALTEZZA: ALT,
    fascia: fascia,
    voce: voce,
    centro: centro,
    vite: vite,
    pillola: pillola,
    tempo: tempo,
    nota: nota
  };

})();
