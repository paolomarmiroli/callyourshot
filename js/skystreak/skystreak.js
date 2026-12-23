// ============================================================
// SKY STREAK - v1.5 "collaudo 1"
// Basata sulla 1.4 (prototipo CYS M1) - file rinominato
// da main.js a skystreak.js, come gli altri giochi.
// ------------------------------------------------------------
// MODIFICHE DELLA 1.5 (dall'esito del collaudo 1):
// 1) DIFFICOLTA' - curva vera, non parete:
//    - pressione di base piu' alta dalla prima ondata
//      (fattore 1.18 invece di 1.0);
//    - intervallo tra ondate piu' corto (2500 ms -> 900 ms);
//    - la numerosita' delle formazioni cresce con l'ondata;
//    - "ASSEDIO" (ondata 20): il secondo picco/wow, prima del
//      Guardiano. Stesso peso narrativo, a meta' run.
// 2) FORMAZIONI DAL SEED DEL GIORNO (motore del replay):
//    - 4 formazioni leggibili: COLONNA, VENTAGLIO, CORAZZATA,
//      INCROCIO; l'ordine per blocchi di 4 ondate e' deciso dal
//      seed (uguale per tutti quel giorno, diverso domani);
//    - ogni formazione ha un "tell" (banner + lampo/campanella)
//      e un punto debole leggibile;
//    - direzione d'ingresso (specchio) e posizione della
//      formazione variano col seed;
//    - il piano ondate usa un rng SEPARATO (seedRun + 4242):
//      non consuma this.rng, quindi resta identico per tutti
//      indipendentemente da come si gioca.
// 3) TATTICHE - da "tutti Fuoco Pesante" a una scelta vera:
//    - GIRI STRETTI: schiva (invulnerabilita' 1.8s, hitbox
//      ridotta), fuoco standard (220ms, danno 1);
//    - FUOCO PESANTE: colpo ogni 260ms, DANNO 2, ideale
//      contro corazzati e Guardiano, lento contro lo sciame;
//    - RAFFICA A VENTAGLIO: 3 colpi a raggiera, danno 1,
//      ideale contro sciami e formazioni affiancate;
//    - PERFORANTE: colpo che attraversa fino a 3 nemici
//      allineati, ideale contro la COLONNA, lento il resto;
//    - il bonus tattica ora premia la "tattica sfidante"
//      del giorno (scelta dal seed): +10 se si vince con quella.
// 4) GRAFICA "WOW":
//    - fondale pre-renderizzato in texture (gradiente notte);
//    - nebulosa additiva con tinta che scorre viola -> ciano
//      col progredire delle ondate (e rossa col Guardiano);
//    - stelle su 3 piani di profondita' (velocita' diverse);
//    - scia della navetta (14 punti additivi) e fiamme in ADD;
//    - onda d'urto additiva + lampo schermo alle esplosioni
//      e all'ASSEDIO;
//    - flash 0.10 al colpo subito; nessun shadowBlur.
//    - EFFETTI_RIDOTTI / prefers-reduced-motion: si spengono
//      flash, shake e onde (restano colori e leggibilita').
// 5) AUDIO: resta tutto delegato a js/audio.js (CYS_AUDIO).
//    Nuovi cue dagli SFX gia' esistenti del modulo unico:
//    campanella, lampo, catena, colpo, ping. Nessun suono nuovo.
//    Musica "spazio" come prima (parte con la tattica, ferma
//    a fine run).
// 6) AVVIO: il passaggio di seed/fine al motore ora usa
//    scene.add('gioco', ScenaGioco, true, {seed, fine})
//    (l'evento 'ready' del vecchio avvio non esiste in Phaser
//    3: la versione precedente partiva quasi sempre col seed
//    di default).
//
// INVARIATI: contratto finestra.avviaSkyStreak(seed, fine[,
// contenitore]) e formato callback fine({risolto, punti,
// dettaglio, extra}); formula del punteggio composito
// ondata/40*60 + vite*10 + bonus tattica (max 10).
// ============================================================

const CONFIG = {
  width: 480,
  height: 854,
  coloreSfondo: 0x0a0a1a,
  coloreNave: 0x6d4aff,
  cadenzaSparo: 220,
  velocitaProiettile: 900,
  frequenzaOnda: 2500,
  frequenzaMinima: 900,
  ondateTotali: 40,
  maxNemiciInScena: 15,
  volume: 1.0,
  forzaShakeDanno: 0.006,
  forzaShakeBoss: 0.012,
  seed: 42,                    // usato SOLO se il gioco gira da solo
  chiaveRecord: 'skystreak_record'
};

// -------------------- TATTICHE DEL BRIEF --------------------
// Ogni tattica ha: cadenza, danno per colpo, quanti colpi a
// salva, apertura del ventaglio (rad), penetrazione e difesa.
// La somma rende tutte e quattro competitive su nemici diversi.
const DOTTRINE = {
  giriStretti: {
    chiave: 'giriStretti',
    nome: 'GIRI STRETTI',
    colore: '#00e5ff',
    riga1: 'SCHIVA E SOPRAVVIVI',
    riga2: 'invulnerabilita 1.8s - hitbox ridotta',
    riga3: 'ideale contro: kamikaze e caos',
    cadenzaSparo: 220,
    danno: 1,
    colpi: 1,
    apertura: 0,
    penetra: 0,
    largoColpo: 6, altoColpo: 20,
    coloreColpo: 0xffd166,
    invulnerabilita: 1800,
    raggioNave: 24
  },
  fuocoPesante: {
    chiave: 'fuocoPesante',
    nome: 'FUOCO PESANTE',
    colore: '#ff9f1c',
    riga1: 'AGGREDI E DISTRUGGI',
    riga2: 'sparo ogni 260ms - danno 2',
    riga3: 'ideale contro: corazzati e Guardiano',
    cadenzaSparo: 260,
    danno: 2,
    colpi: 1,
    apertura: 0,
    penetra: 0,
    largoColpo: 10, altoColpo: 26,
    coloreColpo: 0xff9f1c,
    invulnerabilita: 1400,
    raggioNave: 30
  },
  ventaglio: {
    chiave: 'ventaglio',
    nome: 'RAFFICA A VENTAGLIO',
    colore: '#ff4bd8',
    riga1: 'COPRI IL VENTAGLIO',
    riga2: '3 colpi a raggiera - danno 1',
    riga3: 'ideale contro: sciami e ventaglio',
    cadenzaSparo: 330,
    danno: 1,
    colpi: 3,
    apertura: 0.24,
    penetra: 0,
    largoColpo: 5, altoColpo: 16,
    coloreColpo: 0xff8be3,
    invulnerabilita: 1500,
    raggioNave: 28
  },
  perforante: {
    chiave: 'perforante',
    nome: 'PERFORANTE',
    colore: '#ffd166',
    riga1: 'ATTRAVERSA LE FILE',
    riga2: 'colpo perforante (fino a 3 nemici)',
    riga3: 'ideale contro: colonne allineate',
    cadenzaSparo: 420,
    danno: 1,
    colpi: 1,
    apertura: 0,
    penetra: 2,
    largoColpo: 5, altoColpo: 34,
    coloreColpo: 0xfff0a8,
    invulnerabilita: 1500,
    raggioNave: 28
  }
};

const ELENCO_TATTICHE = ['giriStretti', 'fuocoPesante', 'ventaglio', 'perforante'];

// Generatore pseudo-casuale con SEME
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// -------------------- PALETTE GIORNALIERE --------------------
const PALETTE_NEMICI = [
  { nome: 'Ambra',     drone: 0xff9f1c, tiratore: 0xffbf69, kamikaze: 0xff4b3e, incrociatore: 0xe07a3f },
  { nome: 'Ghiaccio',  drone: 0x9fd8ff, tiratore: 0xc7ecff, kamikaze: 0x4b9fff, incrociatore: 0x6db5ff },
  { nome: 'Tossico',   drone: 0x9fff4b, tiratore: 0xd8ffa3, kamikaze: 0xff4bd8, incrociatore: 0x4bd88a },
  { nome: 'Magma',     drone: 0xff6b3d, tiratore: 0xffa38a, kamikaze: 0xffd166, incrociatore: 0xb53b1e },
  { nome: 'Viola',     drone: 0xb84bff, tiratore: 0xd8a3ff, kamikaze: 0xff4b6b, incrociatore: 0x7a3fd8 }
];

// -------------------- RECORD PERSONALE --------------------
function leggiRecord() {
  try { return parseInt(localStorage.getItem(CONFIG.chiaveRecord) || '0', 10); }
  catch (e) { return 0; }
}
function salvaRecord(punti) {
  try { localStorage.setItem(CONFIG.chiaveRecord, String(punti)); } catch (e) { }
}

// ======================= AUDIO (delegato a js/audio.js) =======================
// Solo chiamate al modulo unico: nessun AudioContext qui.
function getAudio() { return (window.CYS_AUDIO ? CYS_AUDIO.avvia() : null); }
function suonoSparo()       { if (window.CYS_AUDIO) CYS_AUDIO.sparo(); }
function suonoEsplosione()  { if (window.CYS_AUDIO) CYS_AUDIO.esplosione(); }
function suonoColpoSubito() { if (window.CYS_AUDIO) CYS_AUDIO.colpoSubito(); }
function suonoVittoria()    { if (window.CYS_AUDIO) CYS_AUDIO.vittoria(); }
function suonoSconfitta()   { if (window.CYS_AUDIO) CYS_AUDIO.sconfitta(); }
function suonoAllarme()     { if (window.CYS_AUDIO) CYS_AUDIO.allarme(); }
function suonoCampanella()  { if (window.CYS_AUDIO) CYS_AUDIO.campanella(); }
function suonoLampo()       { if (window.CYS_AUDIO) CYS_AUDIO.lampo(); }
function suonoCatena()      { if (window.CYS_AUDIO) CYS_AUDIO.catena(); }
function suonoColpo()       { if (window.CYS_AUDIO) CYS_AUDIO.colpo(); }
function suonoPing()        { if (window.CYS_AUDIO) CYS_AUDIO.ping(); }

// -------------------- COLORI: utilità di interpolazione ----------
function coloreLerp(a, b, t) {
  t = Math.max(0, Math.min(1, t));
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return (r << 16) | (g << 8) | bl;
}

// ======================= GIOCO =======================

class ScenaGioco extends Phaser.Scene {

  constructor() {
    super('gioco');
    this.ditoAttivo = false;
    this.distanzaDalDito = { x: 0, y: 0 };
  }

  init(dati) {
    // Il motore passa: seed del giorno, callback fine(), eventuale
    // contenitore. Da solo (senza dati) si usa il seed di default.
    this.seedRun = (dati && dati.seed) ? dati.seed : CONFIG.seed;
    this.callbackFine = (dati && dati.fine) ? dati.fine : null;
    this.giaFinita = false;

    // Varianti del giorno: tutte derivate dal seed PRIMA della partita.
    const rv = mulberry32((this.seedRun + 777) >>> 0);
    this.palette = PALETTE_NEMICI[Math.floor(rv() * PALETTE_NEMICI.length)];
    this.ampiezzaDrone = 25 + rv() * 45;             // 25..70 px
    this.velocitaKamikaze = 0.85 + rv() * 0.5;       // x0.85..x1.35
    // Tattica "sfidante" del giorno: vincerci vale +10 di bonus.
    this.tatticaSfidante = ELENCO_TATTICHE[Math.floor(rv() * ELENCO_TATTICHE.length)];

    // Piano delle ondate: rng SEPARATO (non tocca this.rng), quindi
    // le formazioni sono identiche per tutti i giocatori del giorno.
    this.pianoOndate = this._pianificaGiorno();
  }

  // ======================= PIANO DEL GIORNO =======================
  // Ogni ondata riceve dal seed: formazione, numerosita', direzione
  // d'ingresso, posizione orizzontale. L'ordine procede a blocchi di
  // 4 ondate (una permutazione delle 4 formazioni per blocco): il
  // giocatore impara a riconoscerle, non a prevederle.
  _pianificaGiorno() {
    const rp = mulberry32((this.seedRun + 4242) >>> 0);
    const base = ['colonna', 'ventaglio', 'corazzata', 'incrociato'];
    const piano = [];

    for (let blocco = 0; blocco < 10; blocco++) {
      const ordine = base.slice();
      for (let i = ordine.length - 1; i > 0; i--) {
        const j = Math.floor(rp() * (i + 1));
        const t = ordine[i]; ordine[i] = ordine[j]; ordine[j] = t;
      }
      for (let k = 0; k < 4; k++) {
        const nOndata = blocco * 4 + k + 1;          // 1..40
        const formazione = ordine[k];
        let n;
        if (formazione === 'colonna') n = Math.min(3 + Math.floor(nOndata / 8), 6);
        else if (formazione === 'ventaglio') n = Math.min(4 + Math.floor(nOndata / 10), 7);
        else if (formazione === 'corazzata') n = nOndata >= 12 ? 3 : 2;   // 2 = incrociatore+1 tiratore, 3 = +2 tiratori
        else n = Math.min(3 + Math.floor(nOndata / 9), 5);                // incrociato: 2 kamikaze + (n-2) droni

        piano.push({
          formazione: (nOndata === 20) ? 'assedio' : formazione,
          dir: rp() < 0.5 ? 1 : -1,
          pos: rp(),
          n: n
        });
      }
    }
    return piano;
  }

  create() {
    // --- Reset completo dello stato partita ---
    this.punti = 0;
    this.uccisioni = 0;
    this.vite = 3;
    this.invulnerabile = false;
    this.ditoAttivo = false;
    this.fineGioco = false;
    this.numeroOnda = 0;
    this.ultimaOndaRaggiunta = false;
    this.vittoriaMostrata = false;
    this.bossSpawnato = false;
    this.precedenteXNave = null;
    this.faseBossPrecedente = 0;
    this.recordPrecedente = leggiRecord();
    this.attesaDottrina = false;

    this.rng = mulberry32(this.seedRun);

    // Effetti ridotti (accessibilita' / prestazioni)
    this.fxRidotti = (typeof window.EFFETTI_RIDOTTI !== 'undefined' && !!window.EFFETTI_RIDOTTI) ||
      (typeof window.matchMedia === 'function' &&
       window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    this._creaFondo();

    // --- Stelle su 3 piani di profondita' ---
    this.stelle = [];
    const piani = [
      { n: 60, velMin: 0.35, velMax: 0.75, rMin: 1, rMax: 1, aMin: 0.18, aMax: 0.40 },
      { n: 46, velMin: 0.85, velMax: 1.3, rMin: 1, rMax: 2, aMin: 0.40, aMax: 0.70 },
      { n: 22, velMin: 1.8, velMax: 2.8, rMin: 2, rMax: 3, aMin: 0.60, aMax: 0.90 }
    ];
    piani.forEach((p, livello) => {
      for (let i = 0; i < p.n; i++) {
        const stella = this.add.circle(
          Math.random() * CONFIG.width,
          Math.random() * CONFIG.height,
          p.rMin + Math.random() * (p.rMax - p.rMin),
          0xffffff,
          p.aMin + Math.random() * (p.aMax - p.aMin));
        stella.setDepth(2);
        stella.velocita = p.velMin + Math.random() * (p.velMax - p.velMin);
        stella.livello = livello;
        this.stelle.push(stella);
      }
    });

    // --- Scia della navetta (14 punti additivi, riusati ogni frame) ---
    this.scia = [];
    for (let i = 0; i < 14; i++) {
      const punto = this.add.circle(CONFIG.width / 2, CONFIG.height - 90, 7 - i * 0.4, 0x8a63ff, 0);
      punto.setDepth(4);
      punto.blendMode = Phaser.BlendModes.ADD;
      punto.alpha = Math.max(0.04, 0.5 - i * 0.033);
      this.scia.push(punto);
    }

    // --- Nave v3 "Nova" (scalata 85%) ---
    this.scalaNave = 0.85;
    this.nave = this.add.graphics({ x: CONFIG.width / 2, y: CONFIG.height - 150 });
    this.nave.setDepth(5);
    this.disegnaNave(this.nave);
    this.nave.setScale(this.scalaNave);

    this.fiammaSx = this.add.circle(0, 0, 5, 0x00e5ff, 0.9).setDepth(6);
    this.fiammaDx = this.add.circle(0, 0, 5, 0x00e5ff, 0.9).setDepth(6);
    this.fiammaSx.blendMode = Phaser.BlendModes.ADD;
    this.fiammaDx.blendMode = Phaser.BlendModes.ADD;

    // --- Collezioni di gioco ---
    this.poolProiettili = [];
    this.poolProiettiliNemici = [];
    this.nemici = [];

    // --- HUD ---
    this.testoPunti = this.add.text(16, 36, 'PUNTI 0', { fontSize: '26px', color: '#ffffff', fontStyle: 'bold' }).setDepth(10);
    this.testoVite = this.add.text(CONFIG.width - 16, 36, 'VITE 3', { fontSize: '26px', color: '#ff9f1c', fontStyle: 'bold' }).setOrigin(1, 0).setDepth(10);
    this.testoOnda = this.add.text(CONFIG.width / 2, 36, 'ONDATA 0/' + CONFIG.ondateTotali, { fontSize: '20px', color: '#888888', fontStyle: 'bold' }).setOrigin(0.5, 0).setDepth(10);
    this.testoPalette = this.add.text(CONFIG.width / 2, 62, 'SETTORE: ' + this.palette.nome, { fontSize: '13px', color: '#555577', fontStyle: 'bold' }).setOrigin(0.5, 0).setDepth(10);

    this.testoDottrina = this.add.text(16, 68, '', { fontSize: '16px', fontStyle: 'bold' }).setDepth(10);

    // --- Barra di vita del boss ---
    this.barraBossSfondo = this.add.rectangle(CONFIG.width / 2, 90, CONFIG.width - 80, 14, 0x333355, 0.8).setOrigin(0.5).setDepth(10).setVisible(false);
    this.barraBoss = this.add.rectangle(40, 83, CONFIG.width - 80, 8, 0xff4b3e, 1).setOrigin(0, 0.5).setDepth(10).setVisible(false);
    this.testoBoss = this.add.text(CONFIG.width / 2, 108, 'IL GUARDIANO', { fontSize: '16px', color: '#ff4b3e', fontStyle: 'bold' }).setOrigin(0.5, 0).setDepth(10).setVisible(false);

    // --- Input ---
    this.input.on('pointerdown', (p) => {
      getAudio();
      if (this.fineGioco) return;

      if (this.attesaDottrina) {
        this.gestisciToccoBrief(p);
        return;
      }

      this.ditoAttivo = true;
      this.distanzaDalDito.x = this.nave.x - p.worldX;
      this.distanzaDalDito.y = this.nave.y - p.worldY;
    });
    this.input.on('pointermove', (p) => {
      if (!this.ditoAttivo || this.fineGioco || this.attesaDottrina) return;
      this.nave.x = p.worldX + this.distanzaDalDito.x;
      this.nave.y = p.worldY + this.distanzaDalDito.y;
    });
    this.input.on('pointerup', () => { this.ditoAttivo = false; });

    this.mostraBrief();
  }

  // ======================= FONDALE "WOW" =======================
  // Tutto pre-renderizzato una volta in texture: zero costo per frame.
  _creaFondo() {
    if (!this.textures.exists('ss-fondo')) {
      const tex = this.textures.createCanvas('ss-fondo', CONFIG.width, CONFIG.height);
      const g = tex.getSourceImage().getContext('2d');
      const grad = g.createLinearGradient(0, 0, 0, CONFIG.height);
      grad.addColorStop(0, '#05040c');
      grad.addColorStop(0.5, '#0c0a20');
      grad.addColorStop(1, '#181138');
      g.fillStyle = grad;
      g.fillRect(0, 0, CONFIG.width, CONFIG.height);
      // vignetta
      const vg = g.createRadialGradient(CONFIG.width / 2, CONFIG.height * 0.45, 160,
                                        CONFIG.width / 2, CONFIG.height * 0.45, 560);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.45)');
      g.fillStyle = vg;
      g.fillRect(0, 0, CONFIG.width, CONFIG.height);
      tex.refresh();
    }
    this.add.image(0, 0, 'ss-fondo').setOrigin(0).setDepth(0);

    if (!this.textures.exists('ss-nebbia')) {
      const tex = this.textures.createCanvas('ss-nebbia', CONFIG.width, CONFIG.height);
      const g = tex.getSourceImage().getContext('2d');
      const blob = (x, y, r, a) => {
        const rg = g.createRadialGradient(x, y, 0, x, y, r);
        rg.addColorStop(0, 'rgba(255,255,255,' + a + ')');
        rg.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = rg;
        g.fillRect(x - r, y - r, r * 2, r * 2);
      };
      blob(120, 200, 220, 0.55);
      blob(370, 430, 260, 0.45);
      blob(200, 730, 240, 0.35);
      tex.refresh();
    }
    // nebulosa additiva: la tinta scorre viola -> ciano con le ondate
    this.nebbia = this.add.image(0, 0, 'ss-nebbia').setOrigin(0).setDepth(1);
    this.nebbia.blendMode = Phaser.BlendModes.ADD;
    this.nebbia.setTint(0x7a3cff);
    this.nebbia.alpha = 0.22;
  }

  // Aggiorna la tinta della nebulosa e la velocita' delle stelle
  // in base al progredire della run.
  _aggiornaCielo() {
    if (this.nebbia) {
      if (this.bossSpawnato) {
        this.nebbia.setTint(0xff5a3c);
        this.nebbia.alpha = 0.28;
      } else {
        const p = Math.min(this.numeroOnda / CONFIG.ondateTotali, 1);
        this.nebbia.setTint(coloreLerp(0x7a3cff, 0x35c8ff, p));
        this.nebbia.alpha = 0.18 + p * 0.14;
      }
    }
  }

  // ======================= EFFETTI CONDIVISI =======================

  // Onda d'urto additiva (sostituisce il glow: niente shadowBlur)
  onda(x, y, colore, raggio) {
    if (this.fxRidotti) return;
    const o = this.add.circle(x, y, 8, colore, 0.85).setDepth(8);
    o.blendMode = Phaser.BlendModes.ADD;
    this.tweens.add({
      targets: o,
      scale: (raggio || 90) / 8,
      alpha: 0,
      duration: 260,
      ease: 'Cubic.easeOut',
      onComplete: () => o.destroy()
    });
  }

  // Lampo a schermo intero (uno solo per evento)
  lampoSchermo(alpha, ms) {
    if (this.fxRidotti) return;
    const f = this.add.rectangle(CONFIG.width / 2, CONFIG.height / 2,
      CONFIG.width, CONFIG.height, 0xffffff, alpha).setDepth(88);
    this.tweens.add({ targets: f, alpha: 0, duration: ms || 180, onComplete: () => f.destroy() });
  }

  // Banner del tell di formazione
  banner(testo, colore) {
    const t = this.add.text(CONFIG.width / 2, 132, testo,
      { fontSize: '16px', color: colore || '#ffffff', fontStyle: 'bold' })
      .setOrigin(0.5).setDepth(40).setAlpha(0.95);
    this.tweens.add({
      targets: t, y: 114, alpha: 0, duration: 900, ease: 'Sine.easeIn',
      onComplete: () => t.destroy()
    });
  }

  // ======================= BRIEF TATTICO =======================

  mostraBrief() {
    this.attesaDottrina = true;

    this.briefSfondo = this.add.rectangle(CONFIG.width / 2, CONFIG.height / 2,
      CONFIG.width, CONFIG.height, 0x0a0a1a, 0.92).setDepth(50);

    this.briefTesti = [];

    const titolo = this.add.text(CONFIG.width / 2, 100, 'BRIEF TATTICO',
      { fontSize: '36px', color: '#ffffff', fontStyle: 'bold' })
      .setOrigin(0.5).setDepth(51);
    this.briefTesti.push(titolo);

    const sottotitolo = this.add.text(CONFIG.width / 2, 142,
      'Settore ' + this.palette.nome + ' · schemi del ' + (this.callbackFine ? 'giorno' : 'record'),
      { fontSize: '17px', color: '#888888' })
      .setOrigin(0.5).setDepth(51);
    this.briefTesti.push(sottotitolo);

    // 4 pannelli: una tattica per pannello
    this.pannelli = [];
    const ys = [262, 390, 518, 646];
    ELENCO_TATTICHE.forEach((chiave, i) => {
      this.pannelli.push(this.creaPannelloDottrina(DOTTRINE[chiave], ys[i]));
    });

    // Tattica sfidante del giorno (vincerci vale +10)
    const sfidante = DOTTRINE[this.tatticaSfidante];
    this.briefTesti.push(
      this.add.text(CONFIG.width / 2, 724,
        'Sfidante del giorno: ' + sfidante.nome + ' (+10 punti)',
        { fontSize: '14px', color: '#ffd166', fontStyle: 'bold' })
        .setOrigin(0.5).setDepth(51));

    this.briefTesti.push(
      this.add.text(CONFIG.width / 2, 768,
        'tocca una tattica per decollare',
        { fontSize: '17px', color: '#888888' })
        .setOrigin(0.5).setDepth(51));
  }

  creaPannelloDottrina(dottrina, y) {
    const gruppo = { dottrina: dottrina, y: y, elementi: [] };
    const riquadro = this.add.rectangle(CONFIG.width / 2, y, CONFIG.width - 60, 118,
      0x181233, 1).setStrokeStyle(2, 0x6d4aff, 1).setDepth(51);
    const titolo = this.add.text(CONFIG.width / 2, y - 36, dottrina.nome,
      { fontSize: '22px', color: dottrina.colore, fontStyle: 'bold' })
      .setOrigin(0.5).setDepth(52);
    const r1 = this.add.text(CONFIG.width / 2, y - 8, dottrina.riga1,
      { fontSize: '15px', color: '#ffffff', fontStyle: 'bold' })
      .setOrigin(0.5).setDepth(52);
    const r2 = this.add.text(CONFIG.width / 2, y + 16, dottrina.riga2,
      { fontSize: '13px', color: '#bbbbcc' })
      .setOrigin(0.5).setDepth(52);
    const r3 = this.add.text(CONFIG.width / 2, y + 38, dottrina.riga3,
      { fontSize: '13px', color: '#8a8fa8' })
      .setOrigin(0.5).setDepth(52);
    gruppo.elementi = [riquadro, titolo, r1, r2, r3];
    return gruppo;
  }

  gestisciToccoBrief(p) {
    const dentroX = p.worldX > 30 && p.worldX < CONFIG.width - 30;
    if (!dentroX) return;
    for (const pannello of this.pannelli) {
      if (p.worldY > pannello.y - 59 && p.worldY < pannello.y + 59) {
        this.selezionaDottrina(pannello.dottrina);
        return;
      }
    }
  }

  selezionaDottrina(dottrina) {
    this.dottrina = dottrina;

    this.briefSfondo.destroy();
    this.pannelli.forEach((pannello) => {
      pannello.elementi.forEach((el) => el.destroy());
    });
    this.briefTesti.forEach((t) => t.destroy());
    this.briefTesti = [];
    this.attesaDottrina = false;

    this.testoDottrina.setText('TATTICA  ' + dottrina.nome);
    this.testoDottrina.setColor(dottrina.colore);

    // Musica del tema "spazio" (modulo audio unico) solo in modalita' motore:
    // da solo il file resta come la 1.3 (muto).
    if (this.callbackFine && window.CYS_AUDIO) CYS_AUDIO.musica('spazio');

    this.timerSparo = this.time.addEvent({
      delay: dottrina.cadenzaSparo, loop: true,
      callback: this.spara, callbackScope: this
    });
    this.time.delayedCall(CONFIG.frequenzaOnda, () => this.spawnaOnda());
  }

  // ======================= DIFFICOLTA' =======================

  fattoreDifficolta() {
    return Math.min(1.18 + this.numeroOnda * 0.048, 2.95);
  }

  intervalloOnda() {
    return Math.max(CONFIG.frequenzaMinima, CONFIG.frequenzaOnda - this.numeroOnda * 36);
  }

  // ======================= DISEGNI =======================

  disegnaNave(g) {
    g.fillStyle(0x00e5ff, 1);
    g.fillTriangle(0, -66, -58, 48, 58, 48);
    g.fillStyle(0x8a63ff, 1);
    g.fillTriangle(0, -12, -52, 44, -10, 36);
    g.fillTriangle(0, -12, 52, 44, 10, 36);
    g.fillStyle(0x00e5ff, 1);
    g.fillTriangle(0, -12, -52, 44, -44, 44);
    g.fillTriangle(0, -12, 52, 44, 44, 44);
    g.fillStyle(0xe8e2ff, 1);
    g.fillTriangle(0, -64, -12, 24, 12, 24);
    g.fillRect(-12, 24, 24, 16);
    g.fillStyle(0x00e5ff, 1);
    g.fillTriangle(0, -52, -3, -2, 3, -2);
    g.fillRect(-3, -2, 6, 40);
    g.fillStyle(0x5b3bd6, 1);
    g.fillTriangle(0, -64, -6, -48, 6, -48);
    g.fillStyle(0x00e5ff, 0.9);
    g.fillEllipse(0, -26, 12, 22);
    g.fillStyle(0xffffff, 0.6);
    g.fillEllipse(0, -32, 6, 8);
    g.fillStyle(0xff4bd8, 1);
    g.fillTriangle(-10, 14, -26, 46, -10, 40);
    g.fillTriangle(10, 14, 26, 46, 10, 40);
    g.fillStyle(0x140f33, 1);
    g.fillRect(-14, 40, 28, 12);
    g.fillStyle(0x0a0a1a, 1);
    g.fillRect(-11, 48, 8, 6);
    g.fillRect(3, 48, 8, 6);
    g.fillStyle(0xffffff, 1);
    g.fillRect(-51, 41, 4, 4);
    g.fillRect(47, 41, 4, 4);
  }

  // ======================= ONDATE =======================

  spawnaOnda() {
    if (this.fineGioco || this.bossSpawnato || this.attesaDottrina) return;
    this.numeroOnda += 1;
    this.testoOnda.setText('ONDATA ' + this.numeroOnda + '/' + CONFIG.ondateTotali);

    const f = this.fattoreDifficolta();
    const desc = this.pianoOndate[this.numeroOnda - 1] ||
                 { formazione: 'ventaglio', dir: 1, pos: 0.5, n: 4 };

    this._aggiornaCielo();
    this.creaFormazione(desc, f);

    // Pressione extra: entra il prima possibile e cresce con l'ondata,
    // sempre entro il tetto di nemici in scena.
    if (this.nemici.length < CONFIG.maxNemiciInScena) {
      if (this.numeroOnda >= 5 && this.numeroOnda % 3 === 0) {
        const rx = 100 + this.rng() * (CONFIG.width - 200);
        this.creaNemico('kamikaze', rx, -80, f);
      }
      if (this.numeroOnda >= 9 && this.numeroOnda % 2 === 0) {
        this.creaNemico('drone', 80, -120, f);
        this.creaNemico('drone', CONFIG.width - 80, -120, f);
      }
      if (this.numeroOnda >= 13 && this.numeroOnda % 4 === 0) {
        this.creaNemico('incrociatore', 140, -90, f);
      }
      if (this.numeroOnda >= 21 && this.numeroOnda % 3 === 0) {
        this.creaNemico('kamikaze', 60, -80, f);
        this.creaNemico('kamikaze', CONFIG.width - 60, -80, f);
      }
      if (this.numeroOnda >= 25 && this.numeroOnda % 3 === 0) {
        this.creaNemico('tiratore', 100 + this.rng() * (CONFIG.width - 200), -160, f);
      }
    }

    if (this.numeroOnda < CONFIG.ondateTotali) {
      this.time.delayedCall(this.intervalloOnda(), () => this.spawnaOnda());
    } else {
      this.ultimaOndaRaggiunta = true;
      this.testoOnda.setText('BONIFICA IN CORSO...');
    }
  }

  // Le 4 formazioni leggibili (+ ASSEDIO a meta' run). Il tell e' un
  // banner + un cue audio esistente; il punto debole e' dichiarato
  // nelle righe del brief.
  creaFormazione(desc, f) {
    const W = CONFIG.width;
    const dir = desc.dir;
    const n = desc.n;

    if (desc.formazione === 'colonna') {
      // allineata in verticale: il PERFORANTE la trapassa
      const x = 90 + desc.pos * (W - 180);
      for (let i = 0; i < n; i++) this.creaNemico('drone', x, -60 - i * 58, f);
      this.banner('COLONNA', '#9fd8ff');
      suonoLampo();

    } else if (desc.formazione === 'ventaglio') {
      // aperta in orizzontale: il VENTAGLIO la copre tutta
      for (let i = 0; i < n; i++) {
        const t = i - (n - 1) / 2;
        this.creaNemico('drone', W / 2 + t * 60 * dir, -60 - Math.abs(t) * 18, f);
      }
      this.banner('VENTAGLIO', '#9fd8ff');
      suonoLampo();

    } else if (desc.formazione === 'corazzata') {
      // incrociatore + tiratori: serve il FUOCO PESANTE
      this.creaNemico('incrociatore', W / 2 - 60 * dir, -100, f);
      const tiri = n >= 3 ? 2 : 1;
      for (let i = 0; i < tiri; i++) {
        this.creaNemico('tiratore', W / 2 + (110 + i * 70) * dir, -180 - i * 70, f);
      }
      this.banner('CORAZZATA', '#ffbf69');
      suonoCampanella();

    } else if (desc.formazione === 'incrociato') {
      // kamikaze dai due lati + droni: premia i GIRI STRETTI
      this.creaNemico('kamikaze', dir > 0 ? 80 : W - 80, -60, f);
      this.creaNemico('kamikaze', dir > 0 ? W - 80 : 80, -120, f);
      for (let i = 2; i < n; i++) {
        this.creaNemico('drone', W / 2 + (i - 2) * 90 * dir, -70, f);
      }
      this.banner('INCROCIO', '#ff9f1c');
      suonoCampanella();

    } else {
      // ASSEDIO (ondata 20): il secondo momento "wow" della run
      this.creaNemico('incrociatore', W / 2, -100, f);
      this.creaNemico('tiratore', W / 2 - 120, -190, f);
      this.creaNemico('tiratore', W / 2 + 120, -250, f);
      for (let i = 0; i < 4; i++) this.creaNemico('drone', 100 + i * 90, -60 - i * 14, f);
      this.creaNemico('kamikaze', 100, -140, f);
      this.creaNemico('kamikaze', W - 100, -140, f);
      this.banner('ASSEDIO', '#ff4b3e');
      suonoAllarme();
      suonoCampanella();
      this.lampoSchermo(0.26, 240);
      this.onda(W / 2, 140, 0xff4b3e, 260);
      if (!this.fxRidotti) this.cameras.main.shake(220, CONFIG.forzaShakeDanno);
    }
  }

  // ======================= NEMICI =======================

  creaNemico(tipo, x, y, f) {
    const g = this.add.graphics({ x: x, y: y }).setDepth(3);
    g.tipo = tipo;
    g.fattore = f;
    const pal = this.palette;

    if (tipo === 'drone') {
      g.fillStyle(pal.drone, 1); g.fillCircle(0, 0, 26);
      g.fillStyle(0x0a0a1a, 1); g.fillCircle(0, 6, 10);
      g.hp = 1; g.punti = 10; g.raggio = 26;
      g.vy = (105 + this.rng() * 40) * f;
      g.fase = this.rng() * 6.28;
    } else if (tipo === 'tiratore') {
      g.fillStyle(pal.tiratore, 1); g.fillRect(-26, -20, 52, 40);
      g.fillStyle(0x0a0a1a, 1); g.fillRect(-6, 14, 12, 16);
      g.fillStyle(0x0a0a1a, 1);
      g.fillCircle(-11, -8, 6); g.fillCircle(11, -8, 6);
      g.hp = 2; g.punti = 25; g.raggio = 28;
      g.vy = 70; g.yTarget = 150 + this.rng() * 150;
      g.contatoreFuoco = 1100 + this.rng() * 600;
      g.colpiRimasti = 8;
    } else if (tipo === 'incrociatore') {
      g.fillStyle(pal.incrociatore, 1); g.fillRect(-45, -26, 90, 52);
      g.fillStyle(0x0a0a1a, 1); g.fillRect(-30, -12, 16, 16);
      g.fillRect(14, -12, 16, 16);
      g.fillRect(-8, 16, 16, 14);
      g.hp = 5; g.punti = 60; g.raggio = 42;
      g.vy = 55; g.yTarget = 170 + this.rng() * 80;
      g.contatoreFuoco = 1200 + this.rng() * 500;
      g.colpiRimasti = 6;
    } else {  // kamikaze
      g.fillStyle(pal.kamikaze, 1); g.fillTriangle(0, -26, -22, 22, 22, 22);
      g.hp = 1; g.punti = 15; g.raggio = 22;
      g.stato = 'mira'; g.tempoStato = 650; g.vx = 0; g.vy = 60 * f * this.velocitaKamikaze;
    }

    g.vivo = true;
    this.nemici.push(g);
  }

  // ======================= BOSS v3: IL GUARDIANO =======================

  spawnaBoss() {
    this.bossSpawnato = true;
    this.testoOnda.setText('IL GUARDIANO');
    suonoAllarme();
    this._aggiornaCielo();
    this.onda(CONFIG.width / 2, 120, 0xff4b3e, 320);

    const g = this.add.graphics({ x: CONFIG.width / 2, y: -120 }).setDepth(3);
    g.tipo = 'boss';
    g.fattore = 1;
    g.vivo = true;

    g.fillStyle(0x3d2314, 1);
    g.fillTriangle(0, -60, -80, 60, 80, 60);
    g.fillStyle(0xe07a3f, 1);
    g.fillRect(-70, -10, 140, 50);
    g.fillStyle(0xff9f1c, 1);
    g.fillRect(-50, 40, 100, 16);
    g.fillStyle(0x0a0a1a, 1);
    g.fillRect(-56, 0, 20, 14); g.fillRect(36, 0, 20, 14);
    g.fillRect(-8, 46, 16, 20);
    g.fillStyle(0xff4b3e, 1);
    g.fillCircle(0, -18, 12);
    g.fillStyle(0x0a0a1a, 1);
    g.fillCircle(0, -18, 5);

    g.hp = 70; g.hpMax = 70; g.punti = 500; g.raggio = 70;
    g.stato = 'entrata'; g.yTarget = 230;
    g.contatoreFuoco = 1000;
    g.angoloSpirale = 0;
    g.tempoSopravvivenza = 0;
    this.nemici.push(g);
    this.boss = g;

    this.barraBossSfondo.setVisible(true);
    this.barraBoss.setVisible(true);
    this.testoBoss.setVisible(true);
  }

  aggiornaBarraBoss() {
    if (!this.boss || !this.boss.vivo) return;
    const percento = Math.max(this.boss.hp, 0) / this.boss.hpMax;
    this.barraBoss.width = (CONFIG.width - 80) * percento;
  }

  teatroFase() {
    suonoAllarme();
    if (this.boss && this.boss.vivo) {
      this.onda(this.boss.x, this.boss.y, 0xff4b3e, 200);
    }
    if (!this.fxRidotti) {
      const flash = this.add.rectangle(CONFIG.width / 2, CONFIG.height / 2,
        CONFIG.width, CONFIG.height, 0xffffff, 0.35).setDepth(89);
      this.tweens.add({
        targets: flash, alpha: 0, duration: 350,
        onComplete: () => flash.destroy()
      });
      if (this.boss && this.boss.vivo) {
        this.tweens.add({
          targets: this.boss,
          alpha: { from: 1, to: 0.15 },
          duration: 130, yoyo: true, repeat: 3,
          onComplete: () => { if (this.boss) this.boss.alpha = 1; }
        });
      }
    }
  }

  aggiornaBoss(e, tempo, delta) {
    if (e.stato === 'entrata') {
      e.y += 80 * delta / 1000;
      if (e.y >= e.yTarget) e.stato = 'fase1';
      return;
    }

    e.tempoSopravvivenza += delta;
    const furia = Math.min(1 + (e.tempoSopravvivenza / 1000) * 0.02, 2.0);
    if (e.tempoSopravvivenza > 25000) e.stato = 'furia';

    const rapportoVita = e.hp / e.hpMax;
    const faseCorrente = rapportoVita > 0.66 ? 1 : (rapportoVita > 0.33 ? 2 : 3);
    if (faseCorrente !== this.faseBossPrecedente) {
      this.faseBossPrecedente = faseCorrente;
      this.teatroFase();
    }

    const ampPiega = 900 / furia;
    e.x = CONFIG.width / 2 + Math.sin(tempo / ampPiega) * 130;

    e.contatoreFuoco -= delta * furia;

    if (e.stato !== 'furia' && rapportoVita > 0.66) {
      if (e.contatoreFuoco <= 0) {
        for (let i = -2; i <= 2; i++) this.sparoBoss(e, i * 14, 290 * furia);
        e.contatoreFuoco = 1500;
      }
    } else if (e.stato !== 'furia' && rapportoVita > 0.33) {
      if (e.contatoreFuoco <= 0) {
        for (let i = -1; i <= 1; i++) this.sparoBoss(e, i * 9, 330 * furia);
        if (this.rng() < 0.4) this.creaNemico('kamikaze', e.x, e.y + 60, 2.4);
        e.contatoreFuoco = 1200;
      }
    } else {
      e.stato = 'furia';
      if (e.contatoreFuoco <= 0) {
        this.sparoBossAssoluto(e, this.angoloSpirale, 270 * furia);
        this.sparoBossAssoluto(e, this.angoloSpirale + Math.PI, 270 * furia);
        this.angoloSpirale += 0.5;
        if (this.rng() < 0.25) this.sparoBoss(e, 0, 350 * furia);
        e.contatoreFuoco = 160;
      }
    }
  }

  sparoBoss(e, gradi, velocita) {
    this.sparoNemicoAngoloVel(e.x, e.y + 60, gradi, velocita);
  }

  sparoBossAssoluto(e, angolo, velocita) {
    let b;
    for (const pb of this.poolProiettiliNemici) if (!pb.active) { b = pb; break; }
    if (!b) {
      b = this.add.circle(0, 0, 6, 0xff4b3e).setDepth(6).setActive(false).setVisible(false);
      this.poolProiettiliNemici.push(b);
    }
    b.x = e.x; b.y = e.y + 50;
    b.vx = Math.cos(angolo) * velocita;
    b.vy = Math.abs(Math.sin(angolo)) * velocita;
    b.setActive(true).setVisible(true);
  }

  sparoNemicoAngoloVel(x, y, gradi, velocita) {
    let b;
    for (const pb of this.poolProiettiliNemici) if (!pb.active) { b = pb; break; }
    if (!b) {
      b = this.add.circle(0, 0, 6, 0xff4b3e).setDepth(6).setActive(false).setVisible(false);
      this.poolProiettiliNemici.push(b);
    }
    const dx = this.nave.x - x, dy = this.nave.y - y;
    const lun = Math.max(Math.sqrt(dx * dx + dy * dy), 1);
    const vx0 = dx / lun * velocita, vy0 = dy / lun * velocita;
    const rad = gradi * Math.PI / 180;
    const cos = Math.cos(rad), sin = Math.sin(rad);
    b.x = x; b.y = y;
    b.vx = vx0 * cos - vy0 * sin;
    b.vy = vx0 * sin + vy0 * cos;
    b.setActive(true).setVisible(true);
  }

  // ======================= SPARI =======================

  spara() {
    if (this.attesaDottrina || this.fineGioco) return;
    const d = this.dottrina;
    const colpi = d.colpi || 1;
    const apertura = d.apertura || 0;

    for (let i = 0; i < colpi; i++) {
      const p = this.prendiProiettile();
      p.setActive(true).setVisible(true);
      p.x = this.nave.x;
      p.y = this.nave.y - 60;
      if (colpi > 1) {
        const off = (i - (colpi - 1) / 2) * apertura;
        p.vx = Math.sin(off) * CONFIG.velocitaProiettile;
        p.vy = -Math.cos(off) * CONFIG.velocitaProiettile;
      } else {
        p.vx = 0;
        p.vy = -CONFIG.velocitaProiettile;
      }
      p.danno = d.danno || 1;
      p.penetra = d.penetra || 0;
      p._ultimo = null;
      if (typeof p.setSize === 'function') p.setSize(d.largoColpo || 6, d.altoColpo || 20);
      if (typeof p.setFillStyle === 'function') p.setFillStyle(d.coloreColpo || 0xffd166, 1);
    }
    suonoSparo();
  }

  prendiProiettile() {
    for (const p of this.poolProiettili) if (!p.active) return p;
    const p = this.add.rectangle(0, 0, 6, 20, 0xffd166).setDepth(6).setActive(false).setVisible(false);
    this.poolProiettili.push(p);
    return p;
  }

  sparoNemicoAngolo(x, y, gradi) {
    const f = this.fattoreDifficolta();
    this.sparoNemicoAngoloVel(x, y, gradi, 240 + (f - 1) * 100);
  }

  sparoNemico(x, y) {
    this.sparoNemicoAngolo(x, y, 0);
  }

  // ======================= EFFETTI =======================

  esplosione(x, y, colore) {
    this.onda(x, y, colore, 90);
    for (let i = 0; i < 12; i++) {
      const pezzo = this.add.circle(x, y, Phaser.Math.Between(3, 7), colore).setDepth(8);
      const ang = Math.random() * Math.PI * 2;
      const dist = Phaser.Math.Between(40, 110);
      this.tweens.add({
        targets: pezzo,
        x: x + Math.cos(ang) * dist, y: y + Math.sin(ang) * dist,
        alpha: 0,
        duration: Phaser.Math.Between(300, 550),
        onComplete: () => pezzo.destroy()
      });
    }
  }

  uccidiNemico(e) {
    if (e.tipo === 'kamikaze' && e.sperone) {
      // FIX v1.4: il kamikaze che sperona la nave muore SENZA
      // assegnare i propri punti al giocatore colpito.
      this.esplosione(e.x, e.y, this.palette.kamikaze);
      suonoEsplosione();
      e.vivo = false;
      e.destroy();
      return;
    }
    this.punti += e.punti;
    this.uccisioni += 1;
    this.testoPunti.setText('PUNTI ' + this.punti);
    const colori = { drone: this.palette.drone, tiratore: this.palette.tiratore, kamikaze: this.palette.kamikaze, incrociatore: this.palette.incrociatore, boss: 0xff9f1c };

    if (e.tipo === 'boss') {
      suonoEsplosione();
      suonoEsplosione();
      this.lampoSchermo(0.35, 400);
      this.onda(e.x, e.y, 0xff9f1c, 340);
      if (!this.fxRidotti) this.cameras.main.shake(600, CONFIG.forzaShakeBoss);
      for (let i = 0; i < 6; i++) {
        this.time.delayedCall(i * 120, () => {
          this.esplosione(e.x + Phaser.Math.Between(-70, 70), e.y + Phaser.Math.Between(-40, 40), 0xff9f1c);
        });
      }
      e.vivo = false;
      e.destroy();
      this.barraBossSfondo.setVisible(false);
      this.barraBoss.setVisible(false);
      this.testoBoss.setVisible(false);
      this.boss = null;
      this.time.delayedCall(900, () => this.vittoria());
      return;
    }

    this.esplosione(e.x, e.y, colori[e.tipo]);
    suonoEsplosione();
    e.vivo = false;
    e.destroy();
  }

  naveColpita() {
    if (this.invulnerabile || this.fineGioco) return;
    this.vite -= 1;
    this.testoVite.setText('VITE ' + Math.max(this.vite, 0));
    this.invulnerabile = true;
    suonoColpoSubito();
    this.lampoSchermo(0.10, 160);
    if (!this.fxRidotti) this.cameras.main.shake(250, CONFIG.forzaShakeDanno);
    this.tweens.add({
      targets: this.nave,
      alpha: { from: 0.2, to: 1 },
      duration: 150, yoyo: true, repeat: 3,
      onComplete: () => { this.nave.alpha = 1; }
    });
    this.time.delayedCall(this.dottrina.invulnerabilita, () => { this.invulnerabile = false; });
    if (this.vite <= 0) this.gameOver();
  }

  // ======================= PUNTEGGIO COMPOSITO GIORNALIERO =======================
  // Formula firmata (opzione B): ondata/40*60 + vite*10 + bonus tattica max 10.
  // Il bonus tattica premia chi vince con la tattica sfidante del giorno
  // (scelta dal seed): +10 con quella, +5 con le altre.

  puntiCompositi(vinta) {
    const daOndata = Math.round((this.numeroOnda / CONFIG.ondateTotali) * 60);
    const daVite = Math.max(this.vite, 0) * 10;
    let bonus = 0;
    if (vinta) {
      bonus = (this.dottrina.chiave === this.tatticaSfidante) ? 10 : 5;
    }
    return { daOndata: daOndata, daVite: daVite, bonus: bonus, tot: daOndata + daVite + bonus };
  }

  // ======================= FINE PARTITA =======================

  logKillTest() {
    console.log('[KILL-TEST] tattica=' + this.dottrina.nome +
      ' ondata=' + this.numeroOnda +
      ' punti=' + this.punti +
      ' uccisioni=' + this.uccisioni);
  }

  segnalaFine(vinta) {
    // Chiama il motore UNA sola volta, col formato del contratto.
    if (this.giaFinita) return;
    this.giaFinita = true;
    if (!this.callbackFine) return;
    const comp = this.puntiCompositi(vinta);
    const dettaglio = vinta
      ? 'vittoria col Guardiano, ' + this.vite + ' vite residue'
      : 'fermata all\'ondata ' + this.numeroOnda + '/' + CONFIG.ondateTotali + ', ' + Math.max(this.vite, 0) + ' vite residue';
    this.callbackFine({
      risolto: vinta,
      punti: comp.tot,
      dettaglio: dettaglio,
      extra: {
        tattica: this.dottrina.chiave,
        tatticaSfidante: this.tatticaSfidante,
        vite: Math.max(this.vite, 0),
        ondata: this.numeroOnda,
        uccisioni: this.uccisioni,
        puntiGrezzo: this.punti,
        scomposizione: comp
      }
    });
  }

  registraRecord() {
    const nuovo = this.punti > this.recordPrecedente;
    if (nuovo) { this.recordPrecedente = this.punti; salvaRecord(this.punti); }
    return nuovo;
  }

  gameOver() {
    this.fineGioco = true;
    this.fiammaSx.setVisible(false);
    this.fiammaDx.setVisible(false);
    this.scia.forEach((punto) => punto.setVisible(false));
    if (window.CYS_AUDIO) CYS_AUDIO.ferma();
    suonoSconfitta();
    this.logKillTest();
    this.segnalaFine(false);
    const nuovoRecord = this.registraRecord();

    this.add.rectangle(CONFIG.width / 2, CONFIG.height / 2, CONFIG.width, CONFIG.height, 0x0a0a1a, 0.93).setDepth(90);
    this.add.text(CONFIG.width / 2, CONFIG.height / 2 - 80, 'MISSIONE FALLITA', { fontSize: '42px', color: '#ff4b3e', fontStyle: 'bold' }).setOrigin(0.5).setDepth(91);
    this.add.text(CONFIG.width / 2, CONFIG.height / 2 - 25, 'PUNTI ' + this.punti + '  •  ABBATTUTI ' + this.uccisioni, { fontSize: '24px', color: '#ffffff' }).setOrigin(0.5).setDepth(91);
    const saggio = this.bossSpawnato ? 'ABBATTUTO DAL GUARDIANO' : 'FERMATO ALL\'ONDATA ' + this.numeroOnda + '/' + CONFIG.ondateTotali;
    this.add.text(CONFIG.width / 2, CONFIG.height / 2 + 5, saggio, { fontSize: '20px', color: '#888888' }).setOrigin(0.5).setDepth(91);
    this.add.text(CONFIG.width / 2, CONFIG.height / 2 + 35, 'TATTICA  ' + this.dottrina.nome, { fontSize: '17px', color: this.dottrina.colore, fontStyle: 'bold' }).setOrigin(0.5).setDepth(91);
    if (nuovoRecord) {
      this.add.text(CONFIG.width / 2, CONFIG.height / 2 + 65, 'NUOVO RECORD PERSONALE!', { fontSize: '18px', color: '#ffd166', fontStyle: 'bold' }).setOrigin(0.5).setDepth(91);
    } else {
      this.add.text(CONFIG.width / 2, CONFIG.height / 2 + 65, 'RECORD: ' + this.recordPrecedente, { fontSize: '18px', color: '#888888' }).setOrigin(0.5).setDepth(91);
    }
    this.add.text(CONFIG.width / 2, CONFIG.height / 2 + 105, 'tocca per riprovare', { fontSize: '18px', color: '#888888' }).setOrigin(0.5).setDepth(91);
    this.time.delayedCall(600, () => {
      this.input.once('pointerdown', () => {
        if (this.callbackFine) return;        // modalita' motore: niente replay libero
        this.scene.restart();
      });
    });
  }

  vittoria() {
    if (this.vittoriaMostrata || this.fineGioco) return;
    this.vittoriaMostrata = true;
    this.fineGioco = true;
    this.scia.forEach((punto) => punto.setVisible(false));
    if (window.CYS_AUDIO) CYS_AUDIO.ferma();
    const bonusVittoria = 1000;
    const bonusVite = this.vite * 300;
    this.punti += bonusVittoria + bonusVite;
    suonoVittoria();
    this.lampoSchermo(0.30, 400);
    this.logKillTest();
    this.segnalaFine(true);
    const nuovoRecord = this.registraRecord();

    this.fiammaSx.setVisible(false);
    this.fiammaDx.setVisible(false);
    this.add.rectangle(CONFIG.width / 2, CONFIG.height / 2, CONFIG.width, CONFIG.height, 0x0a0a1a, 0.93).setDepth(90);
    this.add.text(CONFIG.width / 2, CONFIG.height / 2 - 90, 'MISSIONE COMPIUTA', { fontSize: '40px', color: '#00e5ff', fontStyle: 'bold' }).setOrigin(0.5).setDepth(91);
    this.add.text(CONFIG.width / 2, CONFIG.height / 2 - 45, 'IL GUARDIANO E\' CADUTO', { fontSize: '22px', color: '#ffffff' }).setOrigin(0.5).setDepth(91);
    this.add.text(CONFIG.width / 2, CONFIG.height / 2, 'PUNTI ' + this.punti, { fontSize: '30px', color: '#ffd166', fontStyle: 'bold' }).setOrigin(0.5).setDepth(91);
    this.add.text(CONFIG.width / 2, CONFIG.height / 2 + 35, 'incl. bonus vittoria 1000 + vite ' + bonusVite, { fontSize: '16px', color: '#888888' }).setOrigin(0.5).setDepth(91);
    this.add.text(CONFIG.width / 2, CONFIG.height / 2 + 60, 'TATTICA  ' + this.dottrina.nome, { fontSize: '17px', color: this.dottrina.colore, fontStyle: 'bold' }).setOrigin(0.5).setDepth(91);
    if (nuovoRecord) {
      this.add.text(CONFIG.width / 2, CONFIG.height / 2 + 88, 'NUOVO RECORD PERSONALE!', { fontSize: '18px', color: '#ffd166', fontStyle: 'bold' }).setOrigin(0.5).setDepth(91);
    } else {
      this.add.text(CONFIG.width / 2, CONFIG.height / 2 + 88, 'RECORD: ' + this.recordPrecedente, { fontSize: '18px', color: '#888888' }).setOrigin(0.5).setDepth(91);
    }
    this.add.text(CONFIG.width / 2, CONFIG.height / 2 + 125, 'tocca per riprovare', { fontSize: '18px', color: '#888888' }).setOrigin(0.5).setDepth(91);
    this.time.delayedCall(600, () => {
      this.input.once('pointerdown', () => {
        if (this.callbackFine) return;
        this.scene.restart();
      });
    });
  }

  // ======================= UPDATE (60 volte al secondo) =======================

  update(tempo, delta) {
    const dt = delta / 1000;

    // Stelle: scorrimento piu' rapido con l'avanzare della run
    const velCielo = 1 + Math.min(this.numeroOnda * 0.015, 0.6);
    this.stelle.forEach((s) => {
      s.y += s.velocita * 2 * velCielo;
      if (s.y > CONFIG.height + 6) { s.y = -6; s.x = Math.random() * CONFIG.width; }
    });

    if (this.attesaDottrina || this.fineGioco) return;

    this.nave.x = Phaser.Math.Clamp(this.nave.x, 60, CONFIG.width - 60);
    this.nave.y = Phaser.Math.Clamp(this.nave.y, 100, CONFIG.height - 60);

    if (this.precedenteXNave !== null) {
      const spostamento = this.nave.x - this.precedenteXNave;
      const angoloTarget = Phaser.Math.Clamp(spostamento * 3.5, -0.22, 0.22);
      this.nave.rotation = Phaser.Math.Linear(this.nave.rotation, angoloTarget, 0.2);
    }
    this.precedenteXNave = this.nave.x;

    // Scia
    for (let i = this.scia.length - 1; i > 0; i--) {
      this.scia[i].x = this.scia[i - 1].x;
      this.scia[i].y = this.scia[i - 1].y;
    }
    this.scia[0].x = this.nave.x;
    this.scia[0].y = this.nave.y + 66 * this.scalaNave;

    // Fiamme (additive, pulsano)
    const pulsare = 1 + Math.sin(tempo / 60) * 0.35;
    this.fiammaSx.x = this.nave.x - 7 * this.scalaNave; this.fiammaSx.y = this.nave.y + 56 * this.scalaNave;
    this.fiammaDx.x = this.nave.x + 7 * this.scalaNave; this.fiammaDx.y = this.nave.y + 56 * this.scalaNave;
    this.fiammaSx.scaleX = this.fiammaSx.scaleY = 0.8 * pulsare;
    this.fiammaDx.scaleX = this.fiammaDx.scaleY = 0.8 * pulsare;

    // Proiettili del giocatore (danno, ventaglio, perforante)
    this.poolProiettili.forEach((p) => {
      if (!p.active) return;
      p.x += (p.vx || 0) * dt;
      p.y += p.vy * dt;
      if (p.y < -30 || p.x < -30 || p.x > CONFIG.width + 30) {
        p.setActive(false).setVisible(false);
        return;
      }
      for (const e of this.nemici) {
        if (!e.vivo || e === p._ultimo) continue;
        const dx = p.x - e.x, dy = p.y - e.y;
        const rr = e.raggio + 8;
        if (dx * dx + dy * dy < rr * rr) {
          e.hp -= (p.danno || 1);
          if (e.tipo === 'boss') this.aggiornaBarraBoss();
          if (e.hp <= 0) {
            this.uccidiNemico(e);
          } else {
            this.tweens.add({ targets: e, alpha: { from: 0.15, to: 1 }, duration: 90, yoyo: true });
            this.onda(p.x, p.y, 0xffffff, 30);
            suonoColpo();
          }
          if ((p.penetra || 0) > 0 && e.vivo) {
            p.penetra -= 1;
            p._ultimo = e;
            if (p.penetra < 0) p.penetra = 0;
            suonoCatena();
            break;
          }
          p.setActive(false).setVisible(false);
          break;
        }
      }
    });

    // Proiettili nemici
    const raggioNave = this.dottrina.raggioNave;
    this.poolProiettiliNemici.forEach((b) => {
      if (!b.active) return;
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.y > CONFIG.height + 20 || b.x < -20 || b.x > CONFIG.width + 20) { b.setActive(false).setVisible(false); return; }
      const dx = b.x - this.nave.x, dy = b.y - this.nave.y;
      if (dx * dx + dy * dy < raggioNave * raggioNave) {
        b.setActive(false).setVisible(false);
        this.naveColpita();
      }
    });

    this.nemici.forEach((e) => {
      if (!e.vivo) return;

      if (e.tipo === 'boss') {
        this.aggiornaBoss(e, tempo, delta);

      } else if (e.tipo === 'drone') {
        e.y += e.vy * dt;
        // Ampiezza sinusoidale = variante del giorno (dal seed)
        e.x += Math.sin(tempo / 450 + e.fase) * this.ampiezzaDrone * dt;

      } else if (e.tipo === 'tiratore') {
        if (e.y < e.yTarget) {
          e.y += e.vy * dt;
        } else {
          e.contatoreFuoco -= delta * e.fattore;
          if (e.colpiRimasti > 0 && e.contatoreFuoco <= 0) {
            this.sparoNemico(e.x, e.y + 24);
            e.colpiRimasti -= 1;
            if (e.colpiRimasti === 0) {
              e.yTarget = CONFIG.height + 200;
            } else {
              e.contatoreFuoco = 1500 + this.rng() * 900;
            }
          }
        }

      } else if (e.tipo === 'incrociatore') {
        if (e.y < e.yTarget) {
          e.y += e.vy * dt;
        } else {
          e.contatoreFuoco -= delta * e.fattore;
          if (e.colpiRimasti > 0 && e.contatoreFuoco <= 0) {
            this.sparoNemicoAngolo(e.x, e.y + 30, 0);
            this.sparoNemicoAngolo(e.x, e.y + 30, 18);
            this.sparoNemicoAngolo(e.x, e.y + 30, -18);
            e.colpiRimasti -= 1;
            if (e.colpiRimasti === 0) {
              e.yTarget = CONFIG.height + 200;
            } else {
              e.contatoreFuoco = 1700 + this.rng() * 700;
            }
          }
        }

      } else if (e.tipo === 'kamikaze') {
        if (e.stato === 'mira') {
          e.y += e.vy * dt;
          e.tempoStato -= delta;
          if (e.tempoStato <= 0) {
            const dx = this.nave.x - e.x, dy = this.nave.y - e.y;
            const lun = Math.max(Math.sqrt(dx * dx + dy * dy), 1);
            const vCarica = Math.min(360 * e.fattore, 500);
            e.vx = dx / lun * vCarica; e.vy = dy / lun * vCarica;
            e.stato = 'carica';
          }
        } else {
          e.x += e.vx * dt; e.y += e.vy * dt;
          const dx = e.x - this.nave.x, dy = e.y - this.nave.y;
          if (dx * dx + dy * dy < (raggioNave + 8) * (raggioNave + 8)) {
            e.sperone = true;             // marca: morto SENZA punti per il giocatore
            this.uccidiNemico(e);
            this.naveColpita();
          }
        }
      }

      if (e.vivo && e.tipo !== 'boss' && (e.y > CONFIG.height + 80 || e.x < -120 || e.x > CONFIG.width + 120)) {
        e.vivo = false;
        e.destroy();
      }
    });

    this.nemici = this.nemici.filter(e => e.vivo);

    if (this.ultimaOndaRaggiunta && !this.bossSpawnato && !this.fineGioco && this.nemici.length === 0) {
      this.spawnaBoss();
    }
  }
}

// ======================= AVVIO =======================

let ISTANZA_SKYSTREAK = null;

window.avviaSkyStreak = function (seed, fine, contenitore) {
  // Distruggi una partita precedente, se esiste
  if (ISTANZA_SKYSTREAK) {
    try { ISTANZA_SKYSTREAK.destroy(true); } catch (e) { }
    ISTANZA_SKYSTREAK = null;
  }
  if (!contenitore) contenitore = document.getElementById('corpo-gioco');
  if (!contenitore) { console.error('[SkyStreak] contenitore corpo-gioco mancante'); return; }
  contenitore.innerHTML = '';

  ISTANZA_SKYSTREAK = new Phaser.Game({
    type: Phaser.AUTO,
    parent: contenitore,
    backgroundColor: CONFIG.coloreSfondo,
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: CONFIG.width,
      height: CONFIG.height
    },
    scene: []
  });
  // seed e callback arrivano alla scena tramite scene.add (Phaser 3):
  // e' l'unico modo affidabile di passare dati di init al primo avvio.
  ISTANZA_SKYSTREAK.scene.add('gioco', ScenaGioco, true, { seed: seed, fine: fine });
};

// Modalita' 1: il file gira da solo (pagina con <div id="gioco">)
if (document.getElementById('gioco')) {
  new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'gioco',
    backgroundColor: CONFIG.coloreSfondo,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    width: CONFIG.width,
    height: CONFIG.height,
    scene: ScenaGioco
  });
}
