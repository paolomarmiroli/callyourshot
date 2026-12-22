"use strict";
/* ============================================================
   CallYourShot — stringhe.js (M5.4.1)
   ------------------------------------------------------------
   Strategia: IT completo ora; EN e ES arrivano dopo il gate M4.
   Regola di fallback: chiave mancante nella lingua attiva ->
   si usa l'italiano. Nessuna schermata resta mai senza testo.
   Vietato scrivere testo visibile nei file giochi.js/motore.js:
   tutto passa da S("chiave") con {variabili} per i valori dinamici.
   ------------------------------------------------------------
   M5.4.1: rimosse le chiavi g_brickbreaker_* DUPLICATE (la seconda
   copia, quella vecchia dello stub, sovrascriveva la nuova e
   mostrava ancora "Paddle, rimbalzi e un muro da demolire…");
   aggiunta la chiave gioco_errore usata dal try/catch del motore.
   ============================================================ */

const STRINGHE = {
  it: {
    app_nome: "🔭 CallYourShot",
    home_sotto: "Sfida del {d} (UTC) · schema identico per tutti",
    come_titolo: "Come funziona",
    come_1: "1. Sigilli le profezie sui tuoi amici.",
    come_2: "2. Giochi lo schema del giorno (identico per tutti).",
    come_3: "3. Al responso: punti per il gioco + 30 punti per ogni profezia indovinata.",
    btn_inizia: "Inizia la sfida di oggi",
    btn_rivedi: "Rivedi il responso",
    streak_zero: "Il tuo streak parte oggi: torna domani.",
    streak_bar: "🔥 Streak: {n} {parola}{extra}",
    extra_6: " — a un passo dal 7!",
    giorno: "giorno",
    giorni: "giorni",
    profezie_titolo: "🔮 Chiama il colpo",
    profezie_sotto: "Prima di giocare: come se la caveranno i tuoi amici oggi? Ogni profezia vale 30 punti.",
    pred_si: "✅ Ce la fa",
    pred_no: "❌ Sbaglia",
    btn_sigilla: "Sigilla le profezie e gioca",
    gioco_sotto: "Uno schema, tre colpi: chiudilo al primo per fare 100 punti.",
    gioco_errore: "Gioco non caricato:",
    badge_settimana: "Gioco della settimana: {g}",
    responso_titolo: "📜 Il responso",
    lbl_pt_gioco: "Punti gioco",
    lbl_pt_prof: "Punti profezia",
    data_risultato: "Sfida del {d} · {g} · {det}",
    titolo_run: "{g} — {d}",
    streak7: "🏆 Settimana perfetta: 7 giorni di fila!",
    streak6: "🔥 6 giorni di fila — domani il traguardo del 7!",
    streak4: "🔥 4 giorni di fila: sei entrato nel ritmo!",
    streak_res: "🔥 Streak: {n} {parola}",
    veggente_linea: "🔮 Veggente della settimana: {p} punti profezia — la corsa resta aperta.",
    verdetti_titolo: "Le tue profezie",
    dicevi: "dicevi",
    ce_fa: "ce la fa",
    sbaglia_lbl: "sbaglia",
    classifica_titolo: "Classifica di oggi",
    condividi_titolo: "Condividi nel gruppo",
    btn_copia: "Copia risultato",
    copiato_alert: "Copiato! Incollalo nella chat del gruppo.",
    btn_azzera: "Svuota dati di oggi (solo sviluppo)",
    nota_marco: "impulsivo",
    nota_anna: "metodica",
    nota_giulia: "imprevedibile",
    btn_allenamento: "Allenamento",
    titolo_allenamento: "Allenamento · {g} (non conta)",

    g_seq_nome: "La Sequenza",
    g_seq_desc: "Trova il numero che completa la sequenza. Primo colpo: 100 punti, secondo 70, terzo 50.",
    g_seq_teaser: "Domani cambia gioco: ti attende qualcosa che cresce a passi regolari…",
    g_ana_nome: "L'Analogia",
    g_ana_desc: "Completa la coppia: A sta a B come C sta a…? Primo colpo 100 punti, poi 70, poi 50.",
    g_ana_teaser: "Domani cambia gioco: ti attende qualcosa dove niente sta mai da solo…",
    g_flyjet_nome: "Fly Jet",
    g_flyjet_desc: "Tieni premuto per volare, schiva le scariche, raccogli le monete. Arriva a 1500 m.",
    g_flyjet_teaser: "Fino a dove arrivi?",
    g_brickbreaker_nome: "Brick Breaker",
    g_brickbreaker_desc: "Bruno e la pallina: smonta il muro, prendi le capsule, non perdere le due vite.",
    g_brickbreaker_teaser: "Il muro di oggi non è quello di ieri.",
    g_hurdles_nome: "Hurdles",
    g_hurdles_desc: "Il runner degli ostacoli: corri, salta, supera la barriera del giorno.",
    g_hurdles_teaser: "Domani cambia gioco: ti attende qualcuno che corre e non si ferma mai…",
    g_poppedbubbles_nome: "Popped Bubbles",
    g_poppedbubbles_desc: "Ugo l'orango: mira col dito, doppio tap e via le bolle.",
    g_poppedbubbles_teaser: "Quante bolle resistono?",
    g_skystreak_nome: "Sky Streak",
    g_skystreak_desc: "Lo spara-spara a ondate: la tua scia contro il Guardiano. Punti: ondate, vite residue e bonus tattica.",
    g_skystreak_teaser: "Domani cambia gioco: ti attende una scia che taglia il cielo…",

    stub_msg: "🚧 Questo gioco è in costruzione: entrerà in rotazione nelle prossime settimane. Oggi la giornata si chiude in modalità demo.",
    stub_btn: "Chiudi la giornata (demo) → 60 punti",
    stub_det: "run dimostrativa",
    chiusa_colpo: "chiusa al {n}° colpo",
    colpi_vuoto: "tre colpi a vuoto",

    /* --- Sky Streak: caricamento e simulazione amici --- */
    g_st_caricamento: "🚀 Decollo in corso…",
    g_st_sim_v: "vittoria col Guardiano, {v} vite residue",
    g_st_sim_m: "fermata all'ondata {n}"
  },
  en: {},
  es: {}
};

/* Lingua del dispositivo se supportata, altrimenti IT. Fallback a IT per ogni chiave mancante. */
let LINGUA = (navigator.language || "it").substring(0, 2).toLowerCase();
if (!STRINGHE[LINGUA]) LINGUA = "it";

function S(chiave, vars) {
  let t = STRINGHE[LINGUA][chiave] || STRINGHE.it[chiave] || chiave;
  if (vars) for (const k in vars) t = t.split("{" + k + "}").join(String(vars[k]));
  return t;
}
