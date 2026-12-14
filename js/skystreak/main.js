// ============================================================
// SKY STREAK - Prototipo 1.4 (patch CALLYOURSHOT M1)
// Base: 1.3 Release Candidate MVP 1
//
// CAMBIAMENTI DI QUESTA VERSIONE (rispetto alla 1.3):
// - MODALITA' MOTORE: il gioco puo' essere avviato dal motore
//   CallYourShot tramite window.avviaSkyStreak(seed, contenitore,
//   fine). Restando APERTO DA SOLO, funziona come la 1.3.
// - SEED DEL GIORNO: quando il motore passa il seed, le ondate
//   sono identiche per tutti i giocatori nello stesso giorno.
// - VARIANTI GIORNALIERE: palette colori nemici, ampiezza
//   sinusoidale droni e velocita' kamikaze cambiano col seed.
// - FINE RUN STRUTTURATA: callback fine({risolto, punti,
//   dettaglio, extra}) per il responso del motore.
// - FIX: il kamikaze che sperona la nave non assegna piu' i
//   propri punti al giocatore.
// - PUNTEGGIO COMPOSITO GIORNALIERO (opzione B firmata):
//   ondata/40*60 + vite*10 + bonus tattica fino a 10.
//   Il punteggio "grezzo" del gioco resta invariato.
// ============================================================

const CONFIG = {
  width: 480,
  height: 854,
  coloreSfondo: 0x0a0a1a,
  coloreNave: 0x6d4aff,
  cadenzaSparo: 220,
  velocitaProiettile: 900,
  frequenzaOnda: 3200,
  frequenzaMinima: 1500,
  ondateTotali: 40,
  maxNemiciInScena: 15,
  volume: 1.0,
  forzaShakeDanno: 0.006,
  forzaShakeBoss: 0.012,
  seed: 42,                    // usato SOLO se il gioco gira da solo
  chiaveRecord: 'skystreak_record'
};

// -------------------- TATTICHE DEL BRIEF --------------------
const DOTTRINE = {
  giriStretti: {
    chiave: 'giriStretti',
    nome: 'GIRI STRETTI',
    colore: '#00e5ff',
    riga1: 'SCHIVA E SOPRAVVIVI',
    riga2: 'invulnerabilita 1.8s - hitbox ridotta',
    riga3: 'fuoco standard (220ms)',
    cadenzaSparo: 220,
    invulnerabilita: 1800,
    raggioNave: 24
  },
  fuocoPesante: {
    chiave: 'fuocoPesante',
    nome: 'FUOCO PESANTE',
    colore: '#ff9f1c',
    riga1: 'AGGREDI E DISTRUGGI',
    riga2: 'sparo ogni 180ms',
    riga3: 'difesa standard (1.4s)',
    cadenzaSparo: 180,
    invulnerabilita: 1400,
    raggioNave: 30
  }
};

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
// La palette del giorno si deriva dal seed: forma/colore/movimento
// dei nemici cambiano da giorno a giorno, ma restano identici per
// tutti i giocatori dello stesso giorno (richiesta esplicita dei tester).
const PALETTE_NEMICI = [
  { nome: 'Ambra',     drone: 0xff9f1c, tiratore: 0xffbf69, kamikaze: 0xff4b3e, incrociatore: 0xe07a3f },  // classiche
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

// ======================= AUDIO SINTETICO (WebAudio) =======================

let audioCtx = null;

function getAudio() {
  if (!audioCtx) {
    try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); }
    catch (e) { audioCtx = null; }
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

function suonoSparo() {
  const ctx = getAudio(); if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'square';
  o.frequency.setValueAtTime(880, ctx.currentTime);
  o.frequency.exponentialRampToValueAtTime(220, ctx.currentTime + 0.08);
  g.gain.setValueAtTime(0.05 * CONFIG.volume, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.09);
  o.connect(g); g.connect(ctx.destination);
  o.start(); o.stop(ctx.currentTime + 0.1);
}

function suonoEsplosione() {
  const ctx = getAudio(); if (!ctx) return;
  const durata = 0.25;
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * durata), ctx.sampleRate);
  const dati = buffer.getChannelData(0);
  for (let i = 0; i < dati.length; i++) {
    dati[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / dati.length, 2);
  }
  const sorgente = ctx.createBufferSource(); sorgente.buffer = buffer;
  const filtro = ctx.createBiquadFilter();
  filtro.type = 'lowpass'; filtro.frequency.value = 900;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.25 * CONFIG.volume, ctx.currentTime);
  sorgente.connect(filtro); filtro.connect(g); g.connect(ctx.destination);
  sorgente.start();
}

function suonoColpoSubito() {
  const ctx = getAudio(); if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(200, ctx.currentTime);
  o.frequency.exponentialRampToValueAtTime(55, ctx.currentTime + 0.3);
  g.gain.setValueAtTime(0.22 * CONFIG.volume, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.32);
  o.connect(g); g.connect(ctx.destination);
  o.start(); o.stop(ctx.currentTime + 0.35);
}

function suonoArpeggio(notaBase, versoLalto) {
  const ctx = getAudio(); if (!ctx) return;
  const semi = versoLalto ? [0, 4, 7, 12] : [12, 7, 4, 0];
  semi.forEach(function (semitono, i) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    const inizio = ctx.currentTime + i * 0.13;
    o.type = 'triangle';
    o.frequency.value = notaBase * Math.pow(2, semitono / 12);
    g.gain.setValueAtTime(0.0001, inizio);
    g.gain.linearRampToValueAtTime(0.18 * CONFIG.volume, inizio + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, inizio + 0.4);
    o.connect(g); g.connect(ctx.destination);
    o.start(inizio); o.stop(inizio + 0.45);
  });
}
function suonoVittoria()  { suonoArpeggio(523, true);  }
function suonoSconfitta() { suonoArpeggio(392, false); }

function suonoAllarme() {
  const ctx = getAudio(); if (!ctx) return;
  [0, 0.35].forEach(function (pausa) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    const inizio = ctx.currentTime + pausa;
    o.type = 'square';
    o.frequency.setValueAtTime(660, inizio);
    o.frequency.linearRampToValueAtTime(880, inizio + 0.25);
    g.gain.setValueAtTime(0.12 * CONFIG.volume, inizio);
    g.gain.exponentialRampToValueAtTime(0.001, inizio + 0.3);
    o.connect(g); g.connect(ctx.destination);
    o.start(inizio); o.stop(inizio + 0.32);
  });
}

// ======================= GIOCO =======================

class ScenaGioco extends Phaser.Scene {

  constructor() {
    super('gioco');
    this.ditoAttivo = false;
    this.distanzaDalDito = { x: 0, y: 0 };
  }

  init(dati) {
    // Il motore puo' passare: seed del giorno, callback fine(),
    // contenitore HTML dove incastonare il canvas.
    this.seedRun = (dati && dati.seed) ? dati.seed : CONFIG.seed;
    this.callbackFine = (dati && dati.fine) ? dati.fine : null;
    this.giaFinita = false;

    // Varianti del giorno: derivate dal seed PRIMA della partita,
    // cosi' tutti i giocatori dello stesso giorno le condividono.
    const rv = mulberry32(this.seedRun + 777);
    this.palette = PALETTE_NEMICI[Math.floor(rv() * PALETTE_NEMICI.length)];
    this.ampiezzaDrone = 25 + rv() * 45;   // 25..70 px di oscillazione
    this.velocitaKamikaze = 0.85 + rv() * 0.5;  // x0.85..x1.35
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

    // --- Stelle ---
    this.stelle = [];
    for (let i = 0; i < 100; i++) {
      const stella = this.add.circle(
        Phaser.Math.Between(0, CONFIG.width),
        Phaser.Math.Between(0, CONFIG.height),
        Phaser.Math.Between(1, 3),
        0xffffff, Phaser.Math.FloatBetween(0.2, 0.8));
      stella.velocitaScorrimento = Phaser.Math.FloatBetween(0.3, 1.2);
      this.stelle.push(stella);
    }

    // --- Nave v3 "Nova" (scalata 85%) ---
    this.scalaNave = 0.85;
    this.nave = this.add.graphics({ x: CONFIG.width / 2, y: CONFIG.height - 150 });
    this.disegnaNave(this.nave);
    this.nave.setScale(this.scalaNave);

    this.fiammaSx = this.add.circle(0, 0, 5, 0x00e5ff, 0.9);
    this.fiammaDx = this.add.circle(0, 0, 5, 0x00e5ff, 0.9);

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

  // ======================= BRIEF TATTICO =======================

  mostraBrief() {
    this.attesaDottrina = true;

    this.briefSfondo = this.add.rectangle(CONFIG.width / 2, CONFIG.height / 2,
      CONFIG.width, CONFIG.height, 0x0a0a1a, 0.92).setDepth(50);

    this.briefTesti = [];

    const titolo = this.add.text(CONFIG.width / 2, 170, 'BRIEF TATTICO',
      { fontSize: '38px', color: '#ffffff', fontStyle: 'bold' })
      .setOrigin(0.5).setDepth(51);
    this.briefTesti.push(titolo);

    const sottotitolo = this.add.text(CONFIG.width / 2, 215, 'Settore ' + this.palette.nome + ' · schemi del ' + (this.callbackFine ? 'giorno' : 'record'),
      { fontSize: '18px', color: '#888888' })
      .setOrigin(0.5).setDepth(51);
    this.briefTesti.push(sottotitolo);

    this.pannello1 = this.creaPannelloDottrina(DOTTRINE.giriStretti, CONFIG.height / 2 - 90);
    this.pannello2 = this.creaPannelloDottrina(DOTTRINE.fuocoPesante, CONFIG.height / 2 + 110);

    const istruzione = this.add.text(CONFIG.width / 2, CONFIG.height / 2 + 235,
      'tocca una tattica per decollare', { fontSize: '17px', color: '#888888' })
      .setOrigin(0.5).setDepth(51);
    this.briefTesti.push(istruzione);
  }

  creaPannelloDottrina(dottrina, y) {
    const gruppo = { dottrina: dottrina, y: y, elementi: [] };
    const riquadro = this.add.rectangle(CONFIG.width / 2, y, CONFIG.width - 60, 140,
      0x181233, 1).setStrokeStyle(3, 0x6d4aff, 1).setDepth(51);
    const titolo = this.add.text(CONFIG.width / 2, y - 42, dottrina.nome,
      { fontSize: '26px', color: dottrina.colore, fontStyle: 'bold' })
      .setOrigin(0.5).setDepth(52);
    const r1 = this.add.text(CONFIG.width / 2, y - 4, dottrina.riga1,
      { fontSize: '17px', color: '#ffffff', fontStyle: 'bold' })
      .setOrigin(0.5).setDepth(52);
    const r2 = this.add.text(CONFIG.width / 2, y + 26, dottrina.riga2,
      { fontSize: '15px', color: '#bbbbcc' })
      .setOrigin(0.5).setDepth(52);
    const r3 = this.add.text(CONFIG.width / 2, y + 50, dottrina.riga3,
      { fontSize: '15px', color: '#bbbbcc' })
      .setOrigin(0.5).setDepth(52);
    gruppo.elementi = [riquadro, titolo, r1, r2, r3];
    return gruppo;
  }

  gestisciToccoBrief(p) {
    const toccaPannello = (pannello) => {
      const dentroX = p.worldX > 30 && p.worldX < CONFIG.width - 30;
      const dentroY = p.worldY > pannello.y - 70 && p.worldY < pannello.y + 70;
      return dentroX && dentroY;
    };
    if (toccaPannello(this.pannello1)) this.selezionaDottrina(DOTTRINE.giriStretti);
    else if (toccaPannello(this.pannello2)) this.selezionaDottrina(DOTTRINE.fuocoPesante);
  }

  selezionaDottrina(dottrina) {
    this.dottrina = dottrina;

    this.briefSfondo.destroy();
    [this.pannello1, this.pannello2].forEach((pannello) => {
      pannello.elementi.forEach((el) => el.destroy());
    });
    this.briefTesti.forEach((t) => t.destroy());
    this.briefTesti = [];
    this.attesaDottrina = false;

    this.testoDottrina.setText('TATTICA  ' + dottrina.nome);
    this.testoDottrina.setColor(dottrina.colore);

    this.timerSparo = this.time.addEvent({
      delay: dottrina.cadenzaSparo, loop: true,
      callback: this.spara, callbackScope: this
    });
    this.time.delayedCall(CONFIG.frequenzaOnda, () => this.spawnaOnda());
  }

  // ======================= DIFFICOLTA' =======================

  fattoreDifficolta() {
    return Math.min(1 + this.numeroOnda * 0.05, 2.8);
  }

  intervalloOnda() {
    return Math.max(CONFIG.frequenzaMinima, CONFIG.frequenzaOnda - this.numeroOnda * 42);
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

    const r = this.rng();
    const f = this.fattoreDifficolta();
    const affollamento = this.nemici.length;

    if (r < 0.28) {
      for (let i = 0; i < 5; i++) this.creaNemico('drone', 80 + i * 80, -60, f);
    } else if (r < 0.46) {
      for (let i = 0; i < 5; i++) {
        const offset = i < 3 ? i : (4 - i);
        this.creaNemico('drone', 120 + i * 60, -60 - offset * 55, f);
      }
    } else if (r < 0.62) {
      for (let i = 0; i < 3; i++) this.creaNemico('drone', CONFIG.width / 2 - 60, -60 - i * 70, f);
      this.creaNemico('tiratore', CONFIG.width / 2 + 80, -220, f);
    } else if (r < 0.70) {
      this.creaNemico('kamikaze', 100, -60, f);
      this.creaNemico('kamikaze', CONFIG.width - 100, -60, f);
    } else if (r < 0.78) {
      this.creaNemico('tiratore', 140, -80, f);
      this.creaNemico('tiratore', CONFIG.width - 140, -140, f);
    } else {
      this.creaNemico('incrociatore', CONFIG.width / 2, -80, f);
      this.creaNemico('drone', 90, -120, f);
      this.creaNemico('drone', CONFIG.width - 90, -120, f);
    }

    if (affollamento < CONFIG.maxNemiciInScena) {
      if (this.numeroOnda >= 6 && this.numeroOnda % 3 === 0) {
        const rx = 100 + this.rng() * (CONFIG.width - 200);
        this.creaNemico('kamikaze', rx, -80, f);
      }
      if (this.numeroOnda >= 10 && this.numeroOnda % 2 === 0) {
        this.creaNemico('drone', 80, -120, f);
        this.creaNemico('drone', CONFIG.width - 80, -120, f);
      }
      if (this.numeroOnda >= 14 && this.numeroOnda % 4 === 0) {
        this.creaNemico('incrociatore', 140, -90, f);
      }
      if (this.numeroOnda >= 22 && this.numeroOnda % 3 === 0) {
        this.creaNemico('kamikaze', 60, -80, f);
        this.creaNemico('kamikaze', CONFIG.width - 60, -80, f);
      }
      if (this.numeroOnda >= 26 && this.numeroOnda % 3 === 0) {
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

  // ======================= NEMICI =======================

  creaNemico(tipo, x, y, f) {
    const g = this.add.graphics({ x: x, y: y });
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

    const g = this.add.graphics({ x: CONFIG.width / 2, y: -120 });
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
      b = this.add.circle(0, 0, 6, 0xff4b3e).setActive(false).setVisible(false);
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
      b = this.add.circle(0, 0, 6, 0xff4b3e).setActive(false).setVisible(false);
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
    const p = this.prendiProiettile();
    p.setActive(true).setVisible(true);
    p.x = this.nave.x; p.y = this.nave.y - 60;
    suonoSparo();
  }

  prendiProiettile() {
    for (const p of this.poolProiettili) if (!p.active) return p;
    const p = this.add.rectangle(0, 0, 6, 20, 0xffd166).setActive(false).setVisible(false);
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
    for (let i = 0; i < 12; i++) {
      const pezzo = this.add.circle(x, y, Phaser.Math.Between(3, 7), colore);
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
      this.cameras.main.shake(600, CONFIG.forzaShakeBoss);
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
    this.cameras.main.shake(250, CONFIG.forzaShakeDanno);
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
  // Il bonus tattica premia chi vince con la tattica piu' difficile
  // della giornata; il punteggio grezzo del gioco resta invariato.

  puntiCompositi(vinta) {
    const daOndata = Math.round((this.numeroOnda / CONFIG.ondateTotali) * 60);
    const daVite = Math.max(this.vite, 0) * 10;
    let bonus = 0;
    if (vinta) {
      // Chiamata approssimata: il giorno favorisce i tattici difensivi
      // quando i kamikaze sono veloci e i droni larghi (giorni difficili).
      const difficoltaGiorno = (this.velocitaKamikaze - 0.85) + (this.ampiezzaDrone - 25) / 90;
      const vintaStretti = this.dottrina.chiave === 'giriStretti';
      bonus = (difficoltaGiorno >= 0.5) === vintaStretti ? 10 : 5;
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
        tattica: this.dottrina.chiave === 'giriStretti' ? 'stretti' : 'pesante',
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
        // Modalita' motore: la run e' della sfida, niente replay libero
        if (this.callbackFine) return;
        this.scene.restart();
      });
    });
  }

  vittoria() {
    if (this.vittoriaMostrata || this.fineGioco) return;
    this.vittoriaMostrata = true;
    this.fineGioco = true;
    const bonusVittoria = 1000;
    const bonusVite = this.vite * 300;
    this.punti += bonusVittoria + bonusVite;
    suonoVittoria();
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

    this.stelle.forEach((s) => { s.y += s.velocitaScorrimento * 2; if (s.y > CONFIG.height) s.y = 0; });

    if (this.attesaDottrina || this.fineGioco) return;

    this.nave.x = Phaser.Math.Clamp(this.nave.x, 60, CONFIG.width - 60);
    this.nave.y = Phaser.Math.Clamp(this.nave.y, 100, CONFIG.height - 60);

    if (this.precedenteXNave !== null) {
      const spostamento = this.nave.x - this.precedenteXNave;
      const angoloTarget = Phaser.Math.Clamp(spostamento * 3.5, -0.22, 0.22);
      this.nave.rotation = Phaser.Math.Linear(this.nave.rotation, angoloTarget, 0.2);
    }
    this.precedenteXNave = this.nave.x;

    const pulsare = 1 + Math.sin(tempo / 60) * 0.35;
    this.fiammaSx.x = this.nave.x - 7 * this.scalaNave; this.fiammaSx.y = this.nave.y + 56 * this.scalaNave;
    this.fiammaDx.x = this.nave.x + 7 * this.scalaNave; this.fiammaDx.y = this.nave.y + 56 * this.scalaNave;
    this.fiammaSx.scaleX = this.fiammaSx.scaleY = 0.8 * pulsare;
    this.fiammaDx.scaleX = this.fiammaDx.scaleY = 0.8 * pulsare;

    this.poolProiettili.forEach((p) => {
      if (!p.active) return;
      p.y -= CONFIG.velocitaProiettile * dt;
      if (p.y < -20) { p.setActive(false).setVisible(false); return; }
      for (const e of this.nemici) {
        if (!e.vivo) continue;
        const dx = p.x - e.x, dy = p.y - e.y;
        if (dx * dx + dy * dy < (e.raggio + 8) * (e.raggio + 8)) {
          p.setActive(false).setVisible(false);
          e.hp -= 1;
          if (e.tipo === 'boss') this.aggiornaBarraBoss();
          if (e.hp <= 0) this.uccidiNemico(e);
          else this.tweens.add({ targets: e, alpha: { from: 0.15, to: 1 }, duration: 90, yoyo: true });
          break;
        }
      }
    });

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
// Doppia vita del file:
// 1) APERTO DA SOLO (o dalla 1.3 originale su Cloudflare): come sempre.
// 2) CHIAMATO DAL MOTORE CallYourShot: window.avviaSkyStreak(seed, fine)
//    incastona il gioco nel <div> del motore e riceve il risultato.

let ISTANZA_SKYSTREAK = null;

window.avviaSkyStreak = function (seed, fine) {
  // Distruggi una partita precedente, se esiste
  if (ISTANZA_SKYSTREAK) {
    try { ISTANZA_SKYSTREAK.destroy(true); } catch (e) { }
    ISTANZA_SKYSTREAK = null;
  }
  const contenitore = document.getElementById('corpo-gioco');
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
    seed: undefined,
    scene: ScenaGioco,
    // init() della scena ricevera' questi dati:
    sceneData: null
  });
  // Phaser passa i dati di init con scene.start():
  const scena = ISTANZA_SKYSTREAK.scene.getScene('gioco');
  ISTANZA_SKYSTREAK.events.once('ready', function () {
    ISTANZA_SKYSTREAK.scene.getScene('gioco').scene.restart({ seed: seed, fine: fine });
  });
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
  