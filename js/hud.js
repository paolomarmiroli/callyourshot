"use strict";
/* ============================================================================
   CallYourShot — js/hud.js  ·  HUD unico (M5.4)
   ----------------------------------------------------------------------------
   Una sola fascia in cima a tutti i giochi canvas, con lo stesso fondo,
   la stessa tipografia e tre zone fisse:
       sinistra : la metrica del gioco (mattoni, metri, bolle, ondata)
       centro   : tempo o progressione (m:ss, n/40)
       destra   : le vite come icone (mai testo)
   Fuori dalla fascia, in basso e solo se serve, restano le cose proprie
   di ogni gioco (barra del boss, linea di pericolo, barra di avanzamento).

   USO (canvas 2D):
     CYS_HUD.fascia(ctx, W);            // disegna la fascia; ritorna le zone
     CYS_HUD.voce(ctx, z.xo, z.y, "mattoni", "12/53");
     CYS_HUD.centro(ctx, z.xc, z.y, "1:42");
     CYS_HUD.vite(ctx, z.xd, z.y, 2, 3, "#ff4b3e");
     CYS_HUD.pillola(ctx, x, y, "x4"); // etichetta combo, stesso stile ovunque

   USO (Phaser, Sky Streak):
     le costanti CYS_HUD.COLORI.* e CYS_HUD.FONT danno gli stessi colori:
       this.add.text(x, y, "VITE 3", { fontFamily: CYS_HUD.FONT, fontSize: "13px",
                                        color: CYS_HUD.COLORI.TESTO, fontStyle: "bold" });
   ----------------------------------------------------------------------------
   Nota dimensioni: la fascia e' alta 22 px. Chi disegna un campo che partiva
   a TOP_Y 18 (Popped Bubbles) o 46 (Brick Breaker) deve solo trovarsi sotto 22.
   ============================================================================ */
(function () {

  var COL = {
    TESTO:   "#f0ede6",                  /* valori */
    TENUE:   "rgba(240,237,230,0.55)",   /* etichette, tempo */
    ACCENTO: "#ffd166",                  /* oro: combo, metriche speciali */
    PERICOLO:"#ff4b3e",
    FASCIA:  "rgba(10,10,18,0.55)",
    VUOTO:   "rgba(240,237,230,0.28)"    /* bordo del pip vita esaurita */
  };

  var FONT = "'Segoe UI', system-ui, sans-serif";
  var ALT = 22;                          /* altezza della fascia */
  var R_PIP = 3.5;                       /* raggio del pip vita */

  /* ----------------------------- fascia --------------------------------- */

  /* Disegna la fascia in cima e ritorna le tre zone, con la linea di base
     del testo già pronta: { xo, xc, xd, y }. */
  function fascia(ctx, larghezza, altezza) {
    var h = altezza || ALT;
    ctx.save();
    ctx.fillStyle = COL.FASCIA;
    ctx.fillRect(0, 0, larghezza, h);
    ctx.restore();
    return { xo: 8, xc: larghezza / 2, xd: larghezza - 8, y: Math.round(h / 2) + 4, h: h };
  }

  /* ------------------------- zone di testo ------------------------------- */

  /* Sinistra: etichetta piccola + valore. Ritorna la x dopo il valore. */
  function voce(ctx, x, y, etichetta, valore) {
    ctx.save();
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.font = "9px " + FONT;
    ctx.fillStyle = COL.TENUE;
    var e = String(etichetta || "");
    ctx.fillText(e, x, y - 1);
    var larghE = ctx.measureText(e).width;
    ctx.font = "bold 13px " + FONT;
    ctx.fillStyle = COL.TESTO;
    ctx.fillText(String(valore), x + larghE + 5, y);
    var fine = x + larghE + 5 + ctx.measureText(String(valore)).width;
    ctx.restore();
    return fine;
  }

  /* Centro: tempo o progressione. */
  function centro(ctx, xc, y, testo) {
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.font = "bold 12px " + FONT;
    ctx.fillStyle = COL.TENUE;
    ctx.fillText(String(testo), xc, y);
    ctx.restore();
  }

  /* ------------------------------ vite ----------------------------------- */

  /* Destra: pip pieni (n) su massimo (max). Sopra i 5 pip si usa il
     contatore testuale (♥ x7). Ritorna la x dove comincia il disegno. */
  function vite(ctx, xd, y, n, max, colore) {
    n = Math.max(0, n | 0);
    max = Math.max(0, max | 0);
    var acc = colore || COL.ACCENTO;
    ctx.save();
    ctx.textAlign = "right";
    ctx.textBaseline = "alphabetic";

    if (max > 5) {
      ctx.font = "bold 13px " + FONT;
      ctx.fillStyle = n > 0 ? COL.TESTO : COL.VUOTO;
      ctx.fillText("\u2665 \u00d7" + n, xd, y);
      ctx.restore();
      return xd;
    }

    var passo = R_PIP * 2 + 4;
    var inizio = xd - (max * passo - 4);
    for (var i = 0; i < max; i++) {
      var cx = inizio + i * passo + R_PIP;
      if (i < n) {
        ctx.fillStyle = acc;
        ctx.beginPath(); ctx.arc(cx, y - 4, R_PIP, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.45)";
        ctx.beginPath(); ctx.arc(cx - 1, y - 5, R_PIP * 0.38, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.strokeStyle = COL.VUOTO;
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(cx, y - 4, R_PIP - 0.5, 0, Math.PI * 2); ctx.stroke();
      }
    }
    ctx.restore();
    return inizio;
  }

  /* ---------------------------- etichette -------------------------------- */

  /* Pillola (combo, bonus): stesso stile in tutti i giochi. */
  function pillola(ctx, x, y, testo, colore) {
    ctx.save();
    ctx.font = "bold 11px " + FONT;
    var w = ctx.measureText(String(testo)).width + 12;
    var h = 16;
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
    ctx.fillStyle = "#1a1026";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(testo), x, y + 0.5);
    ctx.restore();
  }

  /* ------------------------------ utility -------------------------------- */

  /* Formatta i secondi in m:ss (per la zona centrale). */
  function tempo(sec) {
    sec = Math.max(0, Math.ceil(sec));
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ":" + (s < 10 ? "0" : "") + s;
  }

  /* Testo in basso (istruzioni, audio), stessa resa in tutti i giochi. */
  function nota(ctx, x, y, testo, allineamento) {
    ctx.save();
    ctx.font = "10px " + FONT;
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
  analogia:     { accento: '#F2F4F8', complementare: '#FFB45C', sfondo: ['#1E2233', '#262B40'] }
};
   
  window.CYS_HUD = {
    COLORI: COL,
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
