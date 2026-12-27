"use strict";
/* ============================================================
   CallYourShot — stringhe.js (M5.8)
   ------------------------------------------------------------
   Strategia: IT completo; EN e ES completi per le schermate
   dell'app e dei giochi. Fallback: chiave mancante nella lingua
   attiva -> si usa l'italiano. Nessuna schermata resta mai
   senza testo.
   Vietato scrivere testo visibile nei file giochi.js/motore.js:
   tutto passa da S("chiave") con {variabili} per i valori dinamici.
   ------------------------------------------------------------
   M5.8: SEQUENZA v2.1 — NUMERI E FIGURE (in tre lingue).
   - g_seq_intro_tit2: "DI NUMERI" -> "DI NUMERI E FIGURE"
     (IT / EN / ES).
   - g_seq_desc: ora parla di serie tra numeri e figure.
   - Riattivate le chiavi della regola delle figure usate da
     sequenza.js v2.1:
       fig_rot  -> g_seq_reg_rot   ("gira di {d}° a ogni passo")
       fig_alt  -> g_seq_reg_forma ("due forme si alternano")
       fig_lati -> g_seq_reg_lati  ("i lati in ciclo, al massimo 6")
       fig_fraz -> g_seq_reg_fraz  ("le fette in ciclo, da 2 a 5")
     Restano inattive: g_seq_reg_punti, _quad, _slot, _prog.
   - g_seq_meta invariata: "10 serie · 1 errore · 3 minuti".
   ------------------------------------------------------------
   M5.7: CARICAMENTO GENERICO.
   - Nuova chiave g_caricamento ("Caricamento…" / "Loading…" /
     "Cargando…") usata da giochi.js M5.7 per l'attesa di ogni
     gioco. g_st_caricamento ("🚀 Decollo in corso…") resta nel
     file ma non e' piu' richiamata: si puo' togliere in un
     secondo momento.
   ------------------------------------------------------------
   M5.6: ALLENAMENTO — DUE RUN PER GIOCO AL GIORNO.
   - g_all_finiti: "Hai fatto i 3 allenamenti" -> "Hai fatto i 2
     allenamenti di oggi su questo gioco" (IT/EN/ES), di pari
     passo con allenamento.js v1.2 (MAX_AL_GIORNO = 2 per gioco).
   - Il resto delle chiavi g_all_* e' invariato: titolo con {n}
     rimasti, esito, punti, pulsanti.
   ------------------------------------------------------------
   M5.5: INCASTRI SOSTITUISCE ANALOGIA + SEQUENZA v2.0.
   - Nuove chiavi g_blo_* (21 in IT, EN, ES): nome, descrizione,
     teaser, HUD, intro, fine, cause. Sono le chiavi che servono
     a giochi.js M5.5 e a js/blocchi/blocchi.js.
   - SEQUENZA v2.0 (10 serie, 3 minuti, un solo errore tollerato):
       g_seq_meta   "10 serie · 1 errore · 3 minuti" (IT/EN/ES)
       g_seq_desc   il testo con "Tre colpi: 100, 70, 50" non vale
                    piu' (i punti ora sono 80 dalle serie + 10 a vita)
   - Le chiavi g_ana_* e g_rel_* restano nel file ma nessun gioco
     le usa piu': si possono togliere in un secondo momento
     (prima REL_CHIAVI e SR() in fondo, poi le chiavi).
   ------------------------------------------------------------
   M5.4.9: btn_home ("Torna alla home" / "Back to home" /
           "Volver al inicio") per il pulsante in fondo al responso.
   M5.4.8: SEQUENZA v1.4 (solo numeri) e ANALOGIA v1.5 (2 minuti),
           g_seq_hud_punti / g_ana_hud_punti.
   M5.4.7: SEQUENZA v1.3: g_seq_meta a 2 MINUTI (IT/EN/ES).
   M5.4.6: SEQUENZA v1.2 (figure): 8 chiavi g_seq_reg_* figure,
           chiavi g_all_* allenamento, g_seq_desc aggiornata.
   M5.4.5: 7 chiavi della regola numerica di Sequenza.
   M5.4.4: chiavi di Sequenza e Analogia, 20 relazioni g_rel_*,
           REL_CHIAVI + SR(), EN e ES popolati.
   M5.4.1: rimosse le chiavi g_brickbreaker_* duplicate;
           aggiunta giochi_errore/gioco_errore.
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
    btn_home: "Torna alla home",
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
    g_caricamento: "Caricamento…",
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

    /* --- Allenamento (seed libero, 2 run al giorno per gioco) --- */
    g_all_titolo: "Allenamento · {g} · {n} rimasti",
    g_all_riuscito: "Allenamento riuscito!",
    g_all_mancato: "Allenamento non riuscito",
    g_all_nonconta: "non conta per la sfida di oggi",
    g_all_punti: "punti allenamento: {p}",
    g_all_ancora: "Ancora un allenamento",
    g_all_chiudi: "Chiudi",
    g_all_finiti: "Hai fatto i 2 allenamenti di oggi su questo gioco: domani si ricomincia.",
    g_all_esaurito: "oggi hai finito",

    g_seq_nome: "La Sequenza",
    g_seq_desc: "Trova la regola che lega la serie e scegli cosa viene dopo. 10 serie tra numeri e figure, 3 minuti, un solo errore tollerato.",
    g_seq_teaser: "Domani cambia gioco: ti attende qualcosa che cresce a passi regolari…",
    g_ana_nome: "L'Analogia",
    g_ana_desc: "Completa la coppia: A sta a B come C sta a…? Primo colpo 100 punti, poi 70, poi 50.",
    g_ana_teaser: "Domani cambia gioco: ti attende qualcosa dove niente sta mai da solo…",
    g_flyjet_nome: "Fly Jet",
    g_flyjet_desc: "Tieni premuto per volare, schiva le scariche, raccogli le monete. Arriva a 1500 m.",
    g_flyjet_teaser: "Fino a dove arrivi?",
    g_brickbreaker_nome: "Brick Breaker",
    g_brickbreaker_desc: "Bruno e la pallina: smonta il muro, prendi le capsule, non perdere l'unica vita.",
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
    g_st_sim_m: "fermata all'ondata {n}",

    /* --- Sequenza v2.1: numeri e figure · 10 serie · 3 minuti · 1 errore --- */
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
    g_seq_hud: "sequenza",
    g_seq_hud_tempo: "tempo",
    g_seq_hud_punti: "punti",

    /* --- Sequenza: regola numerica (M5.4.5) --- */
    g_seq_regola: "regola: {r}",
    g_seq_reg_fib: "somma degli ultimi due",
    g_seq_reg_quadrati: "quadrati",
    g_seq_reg_cubi: "cubi",
    g_seq_reg_diff: "differenza +1 a ogni passo",
    g_seq_reg_intrecciata: "due serie alternate (+{p} e +{q})",
    g_seq_reg_primi: "numeri primi",

    /* --- Sequenza: regola delle figure (riattivate dal v2.1) ---
       usate: _rot (fig_rot), _forma (fig_alt), _lati (fig_lati),
       _fraz (fig_fraz). Inattive: _punti, _quad, _slot, _prog. */
    g_seq_reg_rot: "gira di {d}° a ogni passo",
    g_seq_reg_punti: "aggiunge {d} per volta",
    g_seq_reg_forma: "due forme si alternano",
    g_seq_reg_quad: "il quadrato cresce di {d}",
    g_seq_reg_slot: "avanza di uno slot in senso orario",
    g_seq_reg_lati: "i lati in ciclo, al massimo 6",
    g_seq_reg_fraz: "le fette in ciclo, da 2 a 5",
    g_seq_reg_prog: "cresce di {d} in più a ogni passo",

    /* --- Incastri (blocchi, 8x8, 3 minuti) — M5.5 --- */
    g_blo_nome: "Incastri",
    g_blo_desc: "Trascina i blocchi sulla griglia, riempi righe e colonne, fai punti. Tre minuti, griglia 8×8.",
    g_blo_teaser: "Domani cambia gioco: ti attende qualcosa che va incastrato per bene…",
    g_blo_hud: "incastri",
    g_blo_hud_punti: "punti",
    g_blo_intro_tit2: "DI BLOCCHI",
    g_blo_intro1: "Trascina un blocco sulla griglia.",
    g_blo_intro2: "Riempi una riga o una colonna.",
    g_blo_intro3: "La linea piena sparisce e fai punti.",
    g_blo_meta: "3 minuti · griglia 8×8",
    g_blo_obiettivo: "obiettivo: {n} punti su 100",
    g_blo_giorno: "stesso schema per tutti, oggi",
    g_blo_tocca: "tocca per iniziare",
    g_blo_combo: "combo ×{n}",
    g_blo_ok_tit: "OBIETTIVO RAGGIUNTO",
    g_blo_ko_tit: "PARTITA CHIUSA",
    g_blo_punti: "PUNTI {p}",
    g_blo_det: "{l} linee · {p} pezzi · {s} punti",
    g_blo_causa_tempo: "tempo scaduto",
    g_blo_causa_blocco: "nessun blocco entra più",

    /* --- Analogia di parole (v1.5 — non piu' in rotazione dal M5.5) --- */
    g_ana_intro_tit2: "DI PAROLE",
    g_ana_intro1: "Guarda la coppia di parole.",
    g_ana_intro2: "Trova la relazione che le lega.",
    g_ana_intro3: "Scegli la parola che completa l'altra coppia.",
    g_ana_meta: "6 analogie · 3 vite · 2 minuti",
    g_ana_giorno: "stesso schema per tutti, oggi",
    g_ana_tocca: "tocca per iniziare",
    g_ana_domanda: "quale parola completa la coppia?",
    g_ana_relazione: "relazione: {r}",
    g_ana_riprova: "no: riprova",
    g_ana_vite_rimaste: "vite rimaste: {n}",
    g_ana_ok_tit: "ANALOGIE COMPLETE",
    g_ana_ko_tit: "ANALOGIE FINITE",
    g_ana_corrette: "{c}/{n} corrette",
    g_ana_tempo_tent: "in {t} s · {k} tentativi",
    g_ana_punti: "PUNTI {p}",
    g_ana_det_v: "tutte le {n} analogie risolte in {t} s",
    g_ana_det_m: "fermata all'analogia {i}/{n}, {c} corrette",
    g_ana_causa_vite: "vite esaurite",
    g_ana_causa_tempo: "tempo scaduto",
    g_ana_hud: "analogia",
    g_ana_hud_tempo: "tempo",
    g_ana_hud_punti: "punti",

    /* --- relazioni della banca di Analogia (inattive dal M5.5) --- */
    g_rel_rifugio: "rifugio",
    g_rel_luogo_di_lavoro: "luogo di lavoro",
    g_rel_strumento: "strumento",
    g_rel_parte_di: "parte di",
    g_rel_contrario: "contrario",
    g_rel_contenitore: "contenitore",
    g_rel_cibo_preferito: "cibo preferito",
    g_rel_piccolo_di: "piccolo di",
    g_rel_verso: "verso",
    g_rel_prodotto_di: "prodotto di",
    g_rel_materiale_di: "materiale di",
    g_rel_categoria: "categoria",
    g_rel_colore_tipico: "colore tipico",
    g_rel_funzione_oggetto: "funzione oggetto",
    g_rel_sinonimo: "sinonimo",
    g_rel_mezzo_e_ambiente: "mezzo e ambiente",
    g_rel_parte_corpo_senso: "parte del corpo e senso",
    g_rel_causa_effetto: "causa ed effetto",
    g_rel_maschile_femminile: "maschile e femminile",
    g_rel_strumento_misura: "strumento e misura"
  },

  en: {
    app_nome: "🔭 CallYourShot",
    home_sotto: "Today's challenge ({d}, UTC) · same set for everyone",
    come_titolo: "How it works",
    come_1: "1. Seal your prophecies about your friends.",
    come_2: "2. Play today's set (the same for everyone).",
    come_3: "3. In the verdict: game points + 30 points for each prophecy you got right.",
    btn_inizia: "Start today's challenge",
    btn_rivedi: "Review the verdict",
    btn_home: "Back to home",
    streak_zero: "Your streak starts today: come back tomorrow.",
    streak_bar: "🔥 Streak: {n} {parola}{extra}",
    extra_6: " — one step from 7!",
    giorno: "day",
    giorni: "days",
    profezie_titolo: "🔮 Call your shot",
    profezie_sotto: "Before playing: how will your friends do today? Each prophecy is worth 30 points.",
    pred_si: "✅ They make it",
    pred_no: "❌ They fail",
    btn_sigilla: "Seal the prophecies and play",
    gioco_sotto: "One set, three shots: close it on the first for 100 points.",
    gioco_errore: "Game not loaded:",
    g_caricamento: "Loading…",
    badge_settimana: "Game of the week: {g}",
    responso_titolo: "📜 The verdict",
    lbl_pt_gioco: "Game points",
    lbl_pt_prof: "Prophecy points",
    data_risultato: "Challenge {d} · {g} · {det}",
    titolo_run: "{g} — {d}",
    streak7: "🏆 Perfect week: 7 days in a row!",
    streak6: "🔥 6 days in a row — tomorrow you reach 7!",
    streak4: "🔥 4 days in a row: you're in the rhythm!",
    streak_res: "🔥 Streak: {n} {parola}",
    veggente_linea: "🔮 Seer of the week: {p} prophecy points — the race is still open.",
    verdetti_titolo: "Your prophecies",
    dicevi: "you said",
    ce_fa: "they make it",
    sbaglia_lbl: "they fail",
    classifica_titolo: "Today's leaderboard",
    condividi_titolo: "Share in the group",
    btn_copia: "Copy result",
    copiato_alert: "Copied! Paste it into the group chat.",
    btn_azzera: "Clear today's data (dev only)",
    nota_marco: "impulsive",
    nota_anna: "methodical",
    nota_giulia: "unpredictable",
    btn_allenamento: "Practice",
    titolo_allenamento: "Practice · {g} (doesn't count)",

    /* --- Practice (free seed, 2 runs a day per game) --- */
    g_all_titolo: "Practice · {g} · {n} left",
    g_all_riuscito: "Practice complete!",
    g_all_mancato: "Practice failed",
    g_all_nonconta: "doesn't count for today's challenge",
    g_all_punti: "practice points: {p}",
    g_all_ancora: "One more practice",
    g_all_chiudi: "Close",
    g_all_finiti: "You've used your 2 practice runs for this game today: back tomorrow.",
    g_all_esaurito: "done for today",

    g_seq_nome: "The Sequence",
    g_seq_desc: "Find the rule that links the series and pick what comes next. 10 series mixing numbers and shapes, 3 minutes, only one mistake allowed.",
    g_seq_teaser: "Tomorrow the game changes: something that grows in regular steps awaits you…",
    g_ana_nome: "The Analogy",
    g_ana_desc: "Complete the pair: A is to B as C is to…? First shot 100 points, then 70, then 50.",
    g_ana_teaser: "Tomorrow the game changes: something where nothing ever stands alone awaits you…",
    g_flyjet_nome: "Fly Jet",
    g_flyjet_desc: "Hold to fly, dodge the strikes, collect the coins. Reach 1500 m.",
    g_flyjet_teaser: "How far can you go?",
    g_brickbreaker_nome: "Brick Breaker",
    g_brickbreaker_desc: "Bruno and the ball: tear down the wall, grab the capsules, don't lose your only life.",
    g_brickbreaker_teaser: "Today's wall is not yesterday's.",
    g_hurdles_nome: "Hurdles",
    g_hurdles_desc: "The obstacle runner: run, jump, clear today's barrier.",
    g_hurdles_teaser: "Tomorrow the game changes: someone who runs and never stops awaits you…",
    g_poppedbubbles_nome: "Popped Bubbles",
    g_poppedbubbles_desc: "Ugo the orangutan: aim with your finger, double tap and pop the bubbles.",
    g_poppedbubbles_teaser: "How many bubbles hold out?",
    g_skystreak_nome: "Sky Streak",
    g_skystreak_desc: "The wave shooter: your trail against the Guardian. Points: waves, lives left and tactic bonus.",
    g_skystreak_teaser: "Tomorrow the game changes: a trail that cuts the sky awaits you…",

    stub_msg: "🚧 This game is under construction: it joins the rotation in the coming weeks. Today the day closes in demo mode.",
    stub_btn: "Close the day (demo) → 60 points",
    stub_det: "demo run",
    chiusa_colpo: "closed on shot {n}",
    colpi_vuoto: "three shots missed",

    /* --- Sky Streak: loading and friend simulation --- */
    g_st_caricamento: "🚀 Taking off…",
    g_st_sim_v: "victory over the Guardian, {v} lives left",
    g_st_sim_m: "stopped at wave {n}",

    /* --- Sequence v2.1: numbers and shapes · 10 series · 3 minutes · 1 mistake --- */
    g_seq_intro_tit2: "OF NUMBERS AND SHAPES",
    g_seq_intro1: "Look at the series.",
    g_seq_intro2: "Find the rule that links it.",
    g_seq_intro3: "Pick what comes next.",
    g_seq_meta: "10 series · 1 mistake · 3 minutes",
    g_seq_giorno: "same set for everyone, today",
    g_seq_tocca: "tap to start",
    g_seq_domanda: "what completes the series?",
    g_seq_riprova: "no: try again",
    g_seq_vite_rimaste: "lives left: {n}",
    g_seq_ok_tit: "SEQUENCES COMPLETE",
    g_seq_ko_tit: "OUT OF LIVES",
    g_seq_corrette: "{c}/{n} correct",
    g_seq_tempo_tent: "in {t}s · {k} tries",
    g_seq_punti: "SCORE {p}",
    g_seq_det_v: "all {n} sequences solved in {t}s",
    g_seq_det_m: "stopped at sequence {i}/{n}, {c} correct",
    g_seq_causa_vite: "out of lives",
    g_seq_causa_tempo: "time up",
    g_seq_hud: "sequence",
    g_seq_hud_tempo: "time",
    g_seq_hud_punti: "points",

    /* --- Sequence: number rule (M5.4.5) --- */
    g_seq_regola: "rule: {r}",
    g_seq_reg_fib: "sum of the last two",
    g_seq_reg_quadrati: "squares",
    g_seq_reg_cubi: "cubes",
    g_seq_reg_diff: "difference +1 at each step",
    g_seq_reg_intrecciata: "two interleaved series (+{p} and +{q})",
    g_seq_reg_primi: "prime numbers",

    /* --- Sequence: shape rule (active again since v2.1) ---
       used: _rot (fig_rot), _forma (fig_alt), _lati (fig_lati),
       _fraz (fig_fraz). Unused: _punti, _quad, _slot, _prog. */
    g_seq_reg_rot: "turns {d}° each step",
    g_seq_reg_punti: "adds {d} each time",
    g_seq_reg_forma: "two shapes alternate",
    g_seq_reg_quad: "the square grows by {d}",
    g_seq_reg_slot: "one slot forward clockwise",
    g_seq_reg_lati: "sides in a cycle, at most 6",
    g_seq_reg_fraz: "slices in a cycle, from 2 to 5",
    g_seq_reg_prog: "grows by {d} more each step",

    /* --- Incastri (blocks, 8x8, 3 minutes) — M5.5 --- */
    g_blo_nome: "Blocks",
    g_blo_desc: "Drag the blocks onto the grid, fill rows and columns, score points. Three minutes, 8×8 grid.",
    g_blo_teaser: "Tomorrow the game changes: something that needs fitting together awaits you…",
    g_blo_hud: "blocks",
    g_blo_hud_punti: "points",
    g_blo_intro_tit2: "OF BLOCKS",
    g_blo_intro1: "Drag a block onto the grid.",
    g_blo_intro2: "Fill a row or a column.",
    g_blo_intro3: "The full line vanishes and scores.",
    g_blo_meta: "3 minutes · 8×8 grid",
    g_blo_obiettivo: "target: {n} points out of 100",
    g_blo_giorno: "same set for everyone, today",
    g_blo_tocca: "tap to start",
    g_blo_combo: "combo ×{n}",
    g_blo_ok_tit: "TARGET REACHED",
    g_blo_ko_tit: "GAME OVER",
    g_blo_punti: "SCORE {p}",
    g_blo_det: "{l} lines · {p} pieces · {s} points",
    g_blo_causa_tempo: "time up",
    g_blo_causa_blocco: "no block fits anymore",

    /* --- Word analogy (v1.5 — no longer in rotation since M5.5) --- */
    g_ana_intro_tit2: "OF WORDS",
    g_ana_intro1: "Look at the pair of words.",
    g_ana_intro2: "Find the relation that links them.",
    g_ana_intro3: "Pick the word that completes the other pair.",
    g_ana_meta: "6 analogies · 3 lives · 2 minutes",
    g_ana_giorno: "same set for everyone, today",
    g_ana_tocca: "tap to start",
    g_ana_domanda: "which word completes the pair?",
    g_ana_relazione: "relation: {r}",
    g_ana_riprova: "no: try again",
    g_ana_vite_rimaste: "lives left: {n}",
    g_ana_ok_tit: "ANALOGIES COMPLETE",
    g_ana_ko_tit: "OUT OF LIVES",
    g_ana_corrette: "{c}/{n} correct",
    g_ana_tempo_tent: "in {t}s · {k} tries",
    g_ana_punti: "SCORE {p}",
    g_ana_det_v: "all {n} analogies solved in {t}s",
    g_ana_det_m: "stopped at analogy {i}/{n}, {c} correct",
    g_ana_causa_vite: "out of lives",
    g_ana_causa_tempo: "time up",
    g_ana_hud: "analogy",
    g_ana_hud_tempo: "time",
    g_ana_hud_punti: "points",

    /* --- analogy bank relations (unused since M5.5) --- */
    g_rel_rifugio: "shelter",
    g_rel_luogo_di_lavoro: "workplace",
    g_rel_strumento: "tool",
    g_rel_parte_di: "part of",
    g_rel_contrario: "opposite",
    g_rel_contenitore: "container",
    g_rel_cibo_preferito: "favourite food",
    g_rel_piccolo_di: "young of",
    g_rel_verso: "animal sound",
    g_rel_prodotto_di: "product of",
    g_rel_materiale_di: "made of",
    g_rel_categoria: "category",
    g_rel_colore_tipico: "typical colour",
    g_rel_funzione_oggetto: "function",
    g_rel_sinonimo: "synonym",
    g_rel_mezzo_e_ambiente: "vehicle and place",
    g_rel_parte_corpo_senso: "body part and sense",
    g_rel_causa_effetto: "cause and effect",
    g_rel_maschile_femminile: "masculine and feminine",
    g_rel_strumento_misura: "instrument and measure"
  },

  es: {
    app_nome: "🔭 CallYourShot",
    home_sotto: "Reto del {d} (UTC) · esquema idéntico para todos",
    come_titolo: "Cómo funciona",
    come_1: "1. Sellas las profecías sobre tus amigos.",
    come_2: "2. Juegas el esquema del día (idéntico para todos).",
    come_3: "3. En el veredicto: puntos por el juego + 30 puntos por cada profecía acertada.",
    btn_inizia: "Empieza el reto de hoy",
    btn_rivedi: "Revisar el veredicto",
    btn_home: "Volver al inicio",
    streak_zero: "Tu racha empieza hoy: vuelve mañana.",
    streak_bar: "🔥 Racha: {n} {parola}{extra}",
    extra_6: " — ¡a un paso de 7!",
    giorno: "día",
    giorni: "días",
    profezie_titolo: "🔮 Elige tu jugada",
    profezie_sotto: "Antes de jugar: ¿cómo les irá hoy a tus amigos? Cada profecía vale 30 puntos.",
    pred_si: "✅ Lo logra",
    pred_no: "❌ Falla",
    btn_sigilla: "Sellar las profecías y jugar",
    gioco_sotto: "Un esquema, tres tiros: ciérralo al primero para hacer 100 puntos.",
    gioco_errore: "Juego no cargado:",
    g_caricamento: "Cargando…",
    badge_settimana: "Juego de la semana: {g}",
    responso_titolo: "📜 El veredicto",
    lbl_pt_gioco: "Puntos juego",
    lbl_pt_prof: "Puntos profecía",
    data_risultato: "Reto del {d} · {g} · {det}",
    titolo_run: "{g} — {d}",
    streak7: "🏆 Semana perfecta: ¡7 días seguidos!",
    streak6: "🔥 6 días seguidos — ¡mañana el reto del 7!",
    streak4: "🔥 4 días seguidos: ¡has entrado en el ritmo!",
    streak_res: "🔥 Racha: {n} {parola}",
    veggente_linea: "🔮 Vidente de la semana: {p} puntos de profecía — la carrera sigue abierta.",
    verdetti_titolo: "Tus profecías",
    dicevi: "decías",
    ce_fa: "lo logra",
    sbaglia_lbl: "falla",
    classifica_titolo: "Clasificación de hoy",
    condividi_titolo: "Comparte en el grupo",
    btn_copia: "Copiar resultado",
    copiato_alert: "¡Copiado! Pégalo en el chat del grupo.",
    btn_azzera: "Vaciar datos de hoy (solo desarrollo)",
    nota_marco: "impulsivo",
    nota_anna: "metódica",
    nota_giulia: "impredecible",
    btn_allenamento: "Entrenamiento",
    titolo_allenamento: "Entrenamiento · {g} (no cuenta)",

    /* --- Entrenamiento (semilla libre, 2 partidas al día por juego) --- */
    g_all_titolo: "Entrenamiento · {g} · {n} restantes",
    g_all_riuscito: "¡Entrenamiento superado!",
    g_all_mancato: "Entrenamiento fallido",
    g_all_nonconta: "no cuenta para el reto de hoy",
    g_all_punti: "puntos de entrenamiento: {p}",
    g_all_ancora: "Otro entrenamiento",
    g_all_chiudi: "Cerrar",
    g_all_finiti: "Has hecho los 2 entrenamientos de hoy en este juego: mañana se reanuda.",
    g_all_esaurito: "hoy ya está",

    g_seq_nome: "La Secuencia",
    g_seq_desc: "Encuentra la regla que une la serie y elige lo que viene después. 10 series entre números y figuras, 3 minutos, solo un error permitido.",
    g_seq_teaser: "Mañana cambia el juego: te espera algo que crece a pasos regulares…",
    g_ana_nome: "La Analogía",
    g_ana_desc: "Completa el par: A es a B como C es a…? Primer tiro 100 puntos, luego 70, luego 50.",
    g_ana_teaser: "Mañana cambia el juego: te espera algo donde nada está nunca solo…",
    g_flyjet_nome: "Fly Jet",
    g_flyjet_desc: "Mantén pulsado para volar, esquiva las descargas, recoge las monedas. Llega a 1500 m.",
    g_flyjet_teaser: "¿Hasta dónde llegas?",
    g_brickbreaker_nome: "Brick Breaker",
    g_brickbreaker_desc: "Bruno y la pelota: derriba el muro, coge las cápsulas, no pierdas tu única vida.",
    g_brickbreaker_teaser: "El muro de hoy no es el de ayer.",
    g_hurdles_nome: "Hurdles",
    g_hurdles_desc: "El runner de obstáculos: corre, salta, supera la barrera del día.",
    g_hurdles_teaser: "Mañana cambia el juego: te espera alguien que corre y nunca se detiene…",
    g_poppedbubbles_nome: "Popped Bubbles",
    g_poppedbubbles_desc: "Ugo el orangután: apunta con el dedo, doble toque y fuera burbujas.",
    g_poppedbubbles_teaser: "¿Cuántas burbujas resisten?",
    g_skystreak_nome: "Sky Streak",
    g_skystreak_desc: "El shooter por oleadas: tu estela contra el Guardián. Puntos: oleadas, vidas restantes y bonus de táctica.",
    g_skystreak_teaser: "Mañana cambia el juego: te espera una estela que corta el cielo…",

    stub_msg: "🚧 Este juego está en construcción: entrará en rotación en las próximas semanas. Hoy la jornada se cierra en modo demo.",
    stub_btn: "Cerrar la jornada (demo) → 60 puntos",
    stub_det: "partida demostrativa",
    chiusa_colpo: "cerrado al {n}º tiro",
    colpi_vuoto: "tres tiros fallidos",

    /* --- Sky Streak: carga y simulación de amigos --- */
    g_st_caricamento: "🚀 Despegando…",
    g_st_sim_v: "victoria sobre el Guardián, {v} vidas restantes",
    g_st_sim_m: "detenido en la oleada {n}",

    /* --- Secuencia v2.1: números y figuras · 10 series · 3 minutos · 1 error --- */
    g_seq_intro_tit2: "DE NÚMEROS Y FIGURAS",
    g_seq_intro1: "Mira la serie.",
    g_seq_intro2: "Encuentra la regla que la une.",
    g_seq_intro3: "Elige lo que viene después.",
    g_seq_meta: "10 series · 1 error · 3 minutos",
    g_seq_giorno: "mismo esquema para todos, hoy",
    g_seq_tocca: "toca para empezar",
    g_seq_domanda: "¿qué completa la serie?",
    g_seq_riprova: "no: inténtalo de nuevo",
    g_seq_vite_rimaste: "vidas restantes: {n}",
    g_seq_ok_tit: "SECUENCIAS COMPLETAS",
    g_seq_ko_tit: "SECUENCIAS AGOTADAS",
    g_seq_corrette: "{c}/{n} correctas",
    g_seq_tempo_tent: "en {t} s · {k} intentos",
    g_seq_punti: "PUNTOS {p}",
    g_seq_det_v: "las {n} secuencias resueltas en {t} s",
    g_seq_det_m: "se detuvo en la secuencia {i}/{n}, {c} correctas",
    g_seq_causa_vite: "vidas agotadas",
    g_seq_causa_tempo: "tiempo agotado",
    g_seq_hud: "secuencia",
    g_seq_hud_tempo: "tiempo",
    g_seq_hud_punti: "puntos",

    /* --- Secuencia: regla numérica (M5.4.5) --- */
    g_seq_regola: "regla: {r}",
    g_seq_reg_fib: "suma de los dos últimos",
    g_seq_reg_quadrati: "cuadrados",
    g_seq_reg_cubi: "cubos",
    g_seq_reg_diff: "diferencia +1 en cada paso",
    g_seq_reg_intrecciata: "dos series intercaladas (+{p} y +{q})",
    g_seq_reg_primi: "números primos",

    /* --- Secuencia: regla de las figuras (reactivadas desde v2.1) ---
       usadas: _rot (fig_rot), _forma (fig_alt), _lati (fig_lati),
       _fraz (fig_fraz). Sin uso: _punti, _quad, _slot, _prog. */
    g_seq_reg_rot: "gira {d}° en cada paso",
    g_seq_reg_punti: "añade {d} por vez",
    g_seq_reg_forma: "dos formas se alternan",
    g_seq_reg_quad: "el cuadrado crece de {d}",
    g_seq_reg_slot: "avanza un hueco en sentido horario",
    g_seq_reg_lati: "los lados en ciclo, como máximo 6",
    g_seq_reg_fraz: "las porciones en ciclo, de 2 a 5",
    g_seq_reg_prog: "crece {d} más en cada paso",

    /* --- Incastri (bloques, 8x8, 3 minutos) — M5.5 --- */
    g_blo_nome: "Bloques",
    g_blo_desc: "Arrastra los bloques a la cuadrícula, completa filas y columnas, suma puntos. Tres minutos, cuadrícula 8×8.",
    g_blo_teaser: "Mañana cambia el juego: te espera algo que hay que encajar bien…",
    g_blo_hud: "bloques",
    g_blo_hud_punti: "puntos",
    g_blo_intro_tit2: "DE BLOQUES",
    g_blo_intro1: "Arrastra un bloque a la cuadrícula.",
    g_blo_intro2: "Completa una fila o una columna.",
    g_blo_intro3: "La línea completa desaparece y suma puntos.",
    g_blo_meta: "3 minutos · cuadrícula 8×8",
    g_blo_obiettivo: "objetivo: {n} puntos de 100",
    g_blo_giorno: "mismo esquema para todos, hoy",
    g_blo_tocca: "toca para empezar",
    g_blo_combo: "combo ×{n}",
    g_blo_ok_tit: "OBJETIVO LOGRADO",
    g_blo_ko_tit: "PARTIDA CERRADA",
    g_blo_punti: "PUNTOS {p}",
    g_blo_det: "{l} líneas · {p} piezas · {s} puntos",
    g_blo_causa_tempo: "tiempo agotado",
    g_blo_causa_blocco: "ya no entra ningún bloque",

    /* --- Analogía de palabras (v1.5 — fuera de rotación desde M5.5) --- */
    g_ana_intro_tit2: "DE PALABRAS",
    g_ana_intro1: "Mira el par de palabras.",
    g_ana_intro2: "Encuentra la relación que las une.",
    g_ana_intro3: "Elige la palabra que completa el otro par.",
    g_ana_meta: "6 analogías · 3 vidas · 2 minutos",
    g_ana_giorno: "mismo esquema para todos, hoy",
    g_ana_tocca: "toca para empezar",
    g_ana_domanda: "¿qué palabra completa el par?",
    g_ana_relazione: "relación: {r}",
    g_ana_riprova: "no: inténtalo de nuevo",
    g_ana_vite_rimaste: "vidas restantes: {n}",
    g_ana_ok_tit: "ANALOGÍAS COMPLETAS",
    g_ana_ko_tit: "ANALOGÍAS AGOTADAS",
    g_ana_corrette: "{c}/{n} correctas",
    g_ana_tempo_tent: "en {t} s · {k} intentos",
    g_ana_punti: "PUNTOS {p}",
    g_ana_det_v: "las {n} analogías resueltas en {t} s",
    g_ana_det_m: "se detuvo en la analogía {i}/{n}, {c} correctas",
    g_ana_causa_vite: "vidas agotadas",
    g_ana_causa_tempo: "tiempo agotado",
    g_ana_hud: "analogía",
    g_ana_hud_tempo: "tiempo",
    g_ana_hud_punti: "puntos",

    /* --- relaciones del banco de Analogía (sin uso desde M5.5) --- */
    g_rel_rifugio: "refugio",
    g_rel_luogo_di_lavoro: "lugar de trabajo",
    g_rel_strumento: "herramienta",
    g_rel_parte_di: "parte de",
    g_rel_contrario: "contrario",
    g_rel_contenitore: "contenedor",
    g_rel_cibo_preferito: "comida preferida",
    g_rel_piccolo_di: "cría de",
    g_rel_verso: "sonido del animal",
    g_rel_prodotto_di: "producto de",
    g_rel_materiale_di: "hecho de",
    g_rel_categoria: "categoría",
    g_rel_colore_tipico: "color típico",
    g_rel_funzione_oggetto: "función",
    g_rel_sinonimo: "sinónimo",
    g_rel_mezzo_e_ambiente: "vehículo y entorno",
    g_rel_parte_corpo_senso: "parte del cuerpo y sentido",
    g_rel_causa_effetto: "causa y efecto",
    g_rel_maschile_femminile: "masculino y femenino",
    g_rel_strumento_misura: "instrumento y medida"
  }
};

/* Lingua del dispositivo se supportata, altrimenti IT. Fallback a IT per ogni chiave mancante. */
let LINGUA = (navigator.language || "it").substring(0, 2).toLowerCase();
if (!STRINGHE[LINGUA]) LINGUA = "it";

function S(chiave, vars) {
  let t = STRINGHE[LINGUA][chiave] || STRINGHE.it[chiave] || chiave;
  if (vars) for (const k in vars) t = t.split("{" + k + "}").join(String(vars[k]));
  return t;
}

/* ---------------------------------------------------------------------
   Relazioni della banca di Analogia -> chiave di traduzione.
   La banca (analogia.js) tiene il campo "rel" in italiano: qui si
   traduce il nome mostrato a schermo senza toccare i dati.
   Uso: SR("rifugio") -> "rifugio" / "shelter" / "refugio"
   (nessun gioco lo usa piu' dal M5.5: si puo' eliminare questa parte
   insieme alle chiavi g_rel_* nelle tre lingue)
   --------------------------------------------------------------------- */
const REL_CHIAVI = {
  "rifugio": "g_rel_rifugio",
  "luogo di lavoro": "g_rel_luogo_di_lavoro",
  "strumento": "g_rel_strumento",
  "parte di": "g_rel_parte_di",
  "contrario": "g_rel_contrario",
  "contenitore": "g_rel_contenitore",
  "cibo preferito": "g_rel_cibo_preferito",
  "piccolo di": "g_rel_piccolo_di",
  "verso": "g_rel_verso",
  "prodotto di": "g_rel_prodotto_di",
  "materiale di": "g_rel_materiale_di",
  "categoria": "g_rel_categoria",
  "colore tipico": "g_rel_colore_tipico",
  "funzione oggetto": "g_rel_funzione_oggetto",
  "sinonimo": "g_rel_sinonimo",
  "mezzo e ambiente": "g_rel_mezzo_e_ambiente",
  "parte del corpo e senso": "g_rel_parte_corpo_senso",
  "causa ed effetto": "g_rel_causa_effetto",
  "maschile e femminile": "g_rel_maschile_femminile",
  "strumento e misura": "g_rel_strumento_misura"
};

function SR(rel) {
  const k = REL_CHIAVI[rel];
  return k ? S(k) : String(rel);
}
