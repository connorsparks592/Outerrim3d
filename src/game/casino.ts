import * as THREE from 'three';
import type { TextureLibrary } from './textures';
import { bakeVerticalAO } from './vertexAO';
import { buildCitizenNPC, type CitizenActor } from './actors';
import type { BoxCollider, CircleCollider } from './wastesAndArena';

// ============================================================================
// 1. SABACC CARD GAME ENGINE (Corellian / Classic Outer Rim Rules)
// ============================================================================

export type SabaccSuit = 'Sand' | 'Flask' | 'Saber' | 'Stave' | 'Coin' | 'Sylop';

export interface SabaccCard {
  id: number;
  value: number; // -10..-1, 0 (Sylop), +1..+10
  suit: SabaccSuit;
  label: string;
}

export type SabaccPhase = 'BETTING' | 'PLAYING' | 'RESULT';

export interface SabaccSnapshot {
  phase: SabaccPhase;
  round: number;
  maxRounds: number;
  wager: number;
  mainPot: number;
  sabaccPot: number;
  playerHand: SabaccCard[];
  playerTotal: number;
  playerStood: boolean;
  dealerHand: SabaccCard[];
  dealerTotal: number | null; // hidden until RESULT
  dealerStood: boolean;
  swapMode: boolean;
  lastShift: string | null;
  statusMessage: string;
  lastOutcome: 'win' | 'sabacc' | 'loss' | 'push' | 'fold' | null;
  handsPlayed: number;
}

let cardIdCounter = 1;

function createSabaccDeck(): SabaccCard[] {
  const deck: SabaccCard[] = [];
  const posSuits: SabaccSuit[] = ['Sand', 'Flask', 'Saber'];
  const negSuits: SabaccSuit[] = ['Stave', 'Coin'];
  // Positive 1..10 (2 copies each suite mix -> 30 positive)
  for (let v = 1; v <= 10; v++) {
    for (let s = 0; s < 3; s++) {
      deck.push({ id: cardIdCounter++, value: v, suit: posSuits[s], label: `+${v}` });
    }
  }
  // Negative -1..-10 (3 copies across negative suits -> 30 negative)
  for (let v = -1; v >= -10; v--) {
    for (let s = 0; s < 3; s++) {
      deck.push({ id: cardIdCounter++, value: v, suit: negSuits[s % 2], label: `${v}` });
    }
  }
  // Two iconic 0 Sylop wild cards
  deck.push({ id: cardIdCounter++, value: 0, suit: 'Sylop', label: '0' });
  deck.push({ id: cardIdCounter++, value: 0, suit: 'Sylop', label: '0' });

  // Fisher-Yates shuffle
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function sumHand(hand: SabaccCard[]): number {
  return hand.reduce((acc, c) => acc + c.value, 0);
}

export class SabaccEngine {
  public phase: SabaccPhase = 'BETTING';
  public round = 1;
  public readonly maxRounds = 3;
  public wager = 25;
  public mainPot = 0;
  public sabaccPot = 120;
  public playerHand: SabaccCard[] = [];
  public dealerHand: SabaccCard[] = [];
  public playerStood = false;
  public dealerStood = false;
  public swapMode = false;
  public lastShift: string | null = null;
  public statusMessage = 'Set your stake and deal into Krayt\'s Luck Sabacc.';
  public lastOutcome: SabaccSnapshot['lastOutcome'] = null;
  public handsPlayed = 0;

  private deck: SabaccCard[] = [];
  private audioCtx: AudioContext | null = null;

  private ensureAudio(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.audioCtx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) this.audioCtx = new AC();
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume();
    }
    return this.audioCtx;
  }

  private playTone(freq: number, endFreq: number, dur: number, type: OscillatorType, vol: number, muted: boolean) {
    if (muted) return;
    const ctx = this.ensureAudio();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private drawCard(): SabaccCard {
    if (this.deck.length === 0) this.deck = createSabaccDeck();
    return this.deck.pop()!;
  }

  public deal(amount: number, availableCredits: number, muted: boolean): number {
    const bet = Math.floor(Math.min(availableCredits, Math.max(5, amount)));
    if (availableCredits < 5 || bet <= 0) {
      this.statusMessage = 'Need at least 5 CR to sit at the Sabacc table.';
      return 0;
    }
    this.wager = bet;
    this.mainPot = bet * 2;
    this.sabaccPot += 5;
    this.deck = createSabaccDeck();
    this.playerHand = [this.drawCard(), this.drawCard()];
    this.dealerHand = [this.drawCard(), this.drawCard()];
    this.round = 1;
    this.playerStood = false;
    this.dealerStood = false;
    this.swapMode = false;
    this.lastShift = null;
    this.lastOutcome = null;
    this.phase = 'PLAYING';
    this.statusMessage = `Round 1/${this.maxRounds} — Closest to 0 wins! Draw, Swap, or Stand.`;
    this.playTone(460, 720, 0.08, 'triangle', 0.06, muted);
    return bet;
  }

  public toggleSwapMode(): void {
    if (this.phase !== 'PLAYING' || this.playerStood) return;
    this.swapMode = !this.swapMode;
    this.statusMessage = this.swapMode
      ? 'Click a card in your hand to swap it with the deck.'
      : `Round ${this.round}/${this.maxRounds} — Choose your move.`;
  }

  public draw(muted: boolean): { payout: number } {
    if (this.phase !== 'PLAYING' || this.playerStood) return { payout: 0 };
    if (this.playerHand.length >= 5) {
      this.statusMessage = 'Hand full (5 cards) — Swap a card or Stand.';
      return { payout: 0 };
    }
    this.swapMode = false;
    this.playerHand.push(this.drawCard());
    this.playTone(520, 840, 0.07, 'triangle', 0.06, muted);
    return this.advanceTurn('You drew a card.', muted);
  }

  public swapCard(index: number, muted: boolean): { payout: number } {
    if (this.phase !== 'PLAYING' || this.playerStood) return { payout: 0 };
    if (index < 0 || index >= this.playerHand.length) return { payout: 0 };
    this.swapMode = false;
    const oldCard = this.playerHand[index];
    this.playerHand[index] = this.drawCard();
    this.playTone(620, 380, 0.09, 'sine', 0.06, muted);
    return this.advanceTurn(`You swapped ${oldCard.label} for ${this.playerHand[index].label}.`, muted);
  }

  public stand(muted: boolean): { payout: number } {
    if (this.phase !== 'PLAYING') return { payout: 0 };
    this.swapMode = false;
    this.playerStood = true;
    this.playTone(320, 320, 0.08, 'sine', 0.05, muted);
    return this.advanceTurn('You stand.', muted);
  }

  public fold(muted: boolean): { payout: number } {
    if (this.phase !== 'PLAYING') return { payout: 0 };
    this.swapMode = false;
    this.sabaccPot += Math.floor(this.wager * 0.5);
    this.phase = 'RESULT';
    this.lastOutcome = 'fold';
    this.handsPlayed += 1;
    this.statusMessage = `You folded. Lost ${this.wager} CR.`;
    this.playTone(260, 140, 0.22, 'sawtooth', 0.05, muted);
    return { payout: 0 };
  }

  private dealerAct(): string {
    if (this.dealerStood) return 'Dealer stands.';
    const dTotal = sumHand(this.dealerHand);
    const absD = Math.abs(dTotal);
    if (absD <= 1) {
      this.dealerStood = true;
      return 'Dealer stands.';
    }
    // Find card whose removal gets dealer closest to 0, or draw if far from 0
    if (this.dealerHand.length < 4 && absD >= 4 && Math.random() < 0.65) {
      this.dealerHand.push(this.drawCard());
      return 'Dealer draws a card.';
    }
    let worstIdx = 0;
    let bestScore = Infinity;
    this.dealerHand.forEach((_, idx) => {
      const rest = this.dealerHand.reduce((s, c, j) => (j === idx ? s : s + c.value), 0);
      if (Math.abs(rest) < bestScore) {
        bestScore = Math.abs(rest);
        worstIdx = idx;
      }
    });
    if (bestScore < absD) {
      this.dealerHand[worstIdx] = this.drawCard();
      return 'Dealer swaps a card.';
    }
    this.dealerStood = true;
    return 'Dealer stands.';
  }

  private advanceTurn(playerNote: string, muted: boolean): { payout: number } {
    const dealerNote = this.dealerAct();
    if (this.round >= this.maxRounds || (this.playerStood && this.dealerStood)) {
      return this.resolveShowdown(muted);
    }

    // Dramatic Chance Cubes roll -> Sabacc Shift!
    const d1 = 1 + Math.floor(Math.random() * 6);
    const d2 = 1 + Math.floor(Math.random() * 6);
    if (d1 === d2 || Math.random() < 0.16) {
      const idx = Math.floor(Math.random() * this.playerHand.length);
      const old = this.playerHand[idx];
      this.playerHand[idx] = this.drawCard();
      this.lastShift = `Sabacc Shift! (${d1}·${d2}) ${old.label} shifted → ${this.playerHand[idx].label}`;
      this.playTone(300, 960, 0.2, 'triangle', 0.06, muted);
    } else {
      this.lastShift = null;
    }

    this.round += 1;
    this.statusMessage = `${playerNote} ${dealerNote} Round ${this.round}/${this.maxRounds}.`;
    return { payout: 0 };
  }

  private resolveShowdown(muted: boolean): { payout: number } {
    this.phase = 'RESULT';
    this.handsPlayed += 1;
    const pTotal = sumHand(this.playerHand);
    const dTotal = sumHand(this.dealerHand);
    const pAbs = Math.abs(pTotal);
    const dAbs = Math.abs(dTotal);

    let winner: 'player' | 'dealer' | 'push' = 'push';
    if (pAbs < dAbs) winner = 'player';
    else if (dAbs < pAbs) winner = 'dealer';
    else if (this.playerHand.length > this.dealerHand.length) winner = 'player';
    else if (this.dealerHand.length > this.playerHand.length) winner = 'dealer';
    else if (pTotal > dTotal) winner = 'player';
    else if (dTotal > pTotal) winner = 'dealer';

    if (winner === 'player') {
      const pureSabacc = pTotal === 0;
      const bonus = pureSabacc ? this.sabaccPot : 0;
      const payout = this.mainPot + bonus;
      if (pureSabacc) {
        this.sabaccPot = 120;
        this.lastOutcome = 'sabacc';
        this.statusMessage = `PURE SABACC (0)! You win ${this.mainPot} + ${bonus} CR Sabacc Pot!`;
        this.playTone(523, 1046, 0.35, 'triangle', 0.09, muted);
      } else {
        this.lastOutcome = 'win';
        this.statusMessage = `You win ${payout} CR! (${pTotal} vs Dealer ${dTotal})`;
        this.playTone(440, 660, 0.24, 'triangle', 0.07, muted);
      }
      return { payout };
    }
    if (winner === 'push') {
      this.lastOutcome = 'push';
      this.statusMessage = `Push! (${pTotal} vs ${dTotal}) Stake returned.`;
      this.playTone(392, 392, 0.14, 'sine', 0.06, muted);
      return { payout: this.wager };
    }
    this.lastOutcome = 'loss';
    this.statusMessage = `Dealer wins (${dTotal} vs your ${pTotal}).`;
    this.playTone(290, 140, 0.26, 'sawtooth', 0.06, muted);
    return { payout: 0 };
  }

  public getSnapshot(): SabaccSnapshot {
    return {
      phase: this.phase,
      round: this.round,
      maxRounds: this.maxRounds,
      wager: this.wager,
      mainPot: this.mainPot,
      sabaccPot: this.sabaccPot,
      playerHand: this.playerHand.map((c) => ({ ...c })),
      playerTotal: sumHand(this.playerHand),
      playerStood: this.playerStood,
      dealerHand: this.phase === 'RESULT' ? this.dealerHand.map((c) => ({ ...c })) : [],
      dealerTotal: this.phase === 'RESULT' ? sumHand(this.dealerHand) : null,
      dealerStood: this.dealerStood,
      swapMode: this.swapMode,
      lastShift: this.lastShift,
      statusMessage: this.statusMessage,
      lastOutcome: this.lastOutcome,
      handsPlayed: this.handsPlayed,
    };
  }
}

// ============================================================================
// 2. KRAYT'S LUCK GRAND CASINO & SABACC PALACE (Expanded PS2-Era Architecture)
// ============================================================================

export interface SlotMachineObject {
  id: string;
  group: THREE.Group;
  leverPivot: THREE.Group;
  reels: THREE.Mesh[];
  reelsSpinning: boolean;
  reelAngles: [number, number, number];
  reelSpeeds: [number, number, number];
  spinTimer: number;
  jackpotLight: THREE.PointLight;
  pos: THREE.Vector3;
  cost: number;
  resultIndices: [number, number, number];
  payoutPending: boolean;
}

/** Procedural 256x256 Slot Reel Canvas Texture with 8 Star Wars Symbols */
function makeSlotReelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const symbols = [
    { label: '7', color: '#fbbf24', bg: '#451a03' },
    { label: 'CR', color: '#38bdf8', bg: '#082f49' },
    { label: '⚔', color: '#22c55e', bg: '#052e16' },
    { label: '▲', color: '#f59e0b', bg: '#291404' },
    { label: '◆', color: '#ec4899', bg: '#4c0519' },
    { label: '★', color: '#a855f7', bg: '#3b0764' },
    { label: 'BAR', color: '#e2e8f0', bg: '#1e293b' },
    { label: '7', color: '#f59e0b', bg: '#3b1d11' },
  ];

  const sliceH = 256 / symbols.length;
  symbols.forEach((s, i) => {
    const y = i * sliceH;
    ctx.fillStyle = s.bg;
    ctx.fillRect(0, y, 256, sliceH);

    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 2;
    ctx.strokeRect(4, y + 2, 248, sliceH - 4);

    ctx.fillStyle = s.color;
    ctx.font = 'bold 22px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(s.label, 128, y + sliceH * 0.5);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Builds an interactive 3D Czerka / Corellian Slot Machine */
function buildSlotMachine(
  id: string,
  tex: TextureLibrary,
  x: number,
  z: number,
  yaw: number,
  cost = 10
): SlotMachineObject {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = yaw;

  const brassMat = new THREE.MeshPhongMaterial({ map: tex.metalPlating, color: 0xd4a44d, shininess: 75 });
  const darkMetal = new THREE.MeshPhongMaterial({ color: 0x1f1917, shininess: 45 });
  const goldTrim = new THREE.MeshPhongMaterial({ color: 0xf59e0b, shininess: 90 });

  // Main Cabinet Chassis (Tapered Arcade Housing)
  const chassis = new THREE.Mesh(
    bakeVerticalAO(new THREE.BoxGeometry(1.05, 1.95, 0.95), -0.98, 0.98, 0.55, 1.05),
    darkMetal
  );
  chassis.position.y = 0.98;
  chassis.castShadow = true;
  group.add(chassis);

  // Brass Bevel Base
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.22, 1.05), brassMat);
  base.position.y = 0.11;
  group.add(base);

  // Upper Illuminated Marquee Sign
  const marquee = new THREE.Mesh(
    new THREE.BoxGeometry(0.98, 0.42, 0.24),
    new THREE.MeshPhongMaterial({
      map: tex.aurebeshSignAmber,
      emissiveMap: tex.aurebeshSignAmber,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.25,
    })
  );
  marquee.position.set(0, 1.82, 0.42);
  group.add(marquee);

  // Glass Window for the 3 Reels
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(0.82, 0.48, 0.08),
    new THREE.MeshPhongMaterial({ color: 0x0f172a, opacity: 0.85, transparent: true, shininess: 95 })
  );
  glass.position.set(0, 1.25, 0.49);
  group.add(glass);

  // 3 Cylindrical Reels
  const reelTex = makeSlotReelTexture();
  const reelMat = new THREE.MeshPhongMaterial({ map: reelTex, shininess: 25 });
  const reelGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.22, 16);
  reelGeo.rotateZ(Math.PI / 2);

  const reels: THREE.Mesh[] = [];
  [-0.26, 0, 0.26].forEach((rx) => {
    const reel = new THREE.Mesh(reelGeo, reelMat);
    reel.position.set(rx, 1.25, 0.38);
    group.add(reel);
    reels.push(reel);
  });

  // Pull Lever on Right Side
  const leverPivot = new THREE.Group();
  leverPivot.position.set(0.56, 1.15, 0.12);
  group.add(leverPivot);

  const leverArm = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.48, 8), brassMat);
  leverArm.position.y = 0.24;
  leverPivot.add(leverArm);

  const leverKnob = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), new THREE.MeshPhongMaterial({ color: 0xd97706, shininess: 85 }));
  leverKnob.position.y = 0.48;
  leverPivot.add(leverKnob);

  // Coin Payout Hopper Tray at Bottom
  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.18, 0.32), brassMat);
  tray.position.set(0, 0.45, 0.46);
  group.add(tray);

  const coins = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.08, 12), goldTrim);
  coins.position.set(0, 0.49, 0.46);
  group.add(coins);

  // Jackpot Beacon Light
  const jackpotLight = new THREE.PointLight(0xf59e0b, 0, 8, 1.8);
  jackpotLight.position.set(0, 2.1, 0.5);
  group.add(jackpotLight);

  return {
    id,
    group,
    leverPivot,
    reels,
    reelsSpinning: false,
    reelAngles: [0, 0, 0],
    reelSpeeds: [0, 0, 0],
    spinTimer: 0,
    jackpotLight,
    pos: new THREE.Vector3(x, 0, z),
    cost,
    resultIndices: [0, 0, 0],
    payoutPending: false,
  };
}

function buildSabaccTable(tex: TextureLibrary, scale = 1.0): { group: THREE.Group; holoRing: THREE.Mesh } {
  const group = new THREE.Group();
  const woodMat = new THREE.MeshPhongMaterial({ map: tex.barkWood, color: 0x3b2316, shininess: 38 });
  const brassMat = new THREE.MeshPhongMaterial({ map: tex.metalPlating, color: 0xd4a44d, shininess: 75, specular: 0xffe4a0 });
  const feltMat = new THREE.MeshPhongMaterial({ color: 0x065f46, emissive: 0x064e3b, emissiveIntensity: 0.55, shininess: 18 });

  const ped = new THREE.Mesh(
    bakeVerticalAO(new THREE.CylinderGeometry(0.95, 1.35, 0.88, 8), -0.44, 0.44, 0.55, 1.02),
    woodMat
  );
  ped.position.y = 0.44;
  ped.castShadow = true;
  group.add(ped);

  const rim = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.02, 0.24, 8), woodMat);
  rim.position.y = 0.94;
  rim.castShadow = true;
  rim.receiveShadow = true;
  group.add(rim);

  const brassTrim = new THREE.Mesh(new THREE.CylinderGeometry(2.18, 2.18, 0.08, 8), brassMat);
  brassTrim.position.y = 0.96;
  group.add(brassTrim);

  const felt = new THREE.Mesh(new THREE.CylinderGeometry(1.78, 1.78, 0.06, 8), feltMat);
  felt.position.y = 1.06;
  group.add(felt);

  // Floating holographic Sabacc card ring spinning gently above table center
  const holoRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.85, 0.04, 6, 16),
    new THREE.MeshBasicMaterial({ color: 0x34d399 })
  );
  holoRing.rotation.x = Math.PI / 2;
  holoRing.position.y = 1.68;
  group.add(holoRing);

  // Credit chip stacks around rim
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const chip = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.18 + (i % 2) * 0.08, 8), brassMat);
    chip.position.set(Math.sin(a) * 1.48, 1.16, Math.cos(a) * 1.48);
    group.add(chip);
  }

  // Stools encircling player side
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI * 0.55 + (i / 4) * Math.PI * 1.1;
    const sPole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.62, 6), brassMat);
    sPole.position.set(Math.sin(a) * 2.55, 0.31, Math.cos(a) * 2.55);
    group.add(sPole);
    const sTop = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.14, 8), new THREE.MeshPhongMaterial({ color: 0x7f1d1d, shininess: 22 }));
    sTop.position.set(Math.sin(a) * 2.55, 0.66, Math.cos(a) * 2.55);
    group.add(sTop);
  }

  group.scale.setScalar(scale);
  return { group, holoRing };
}

export function buildCasinoInteriorGroup(tex: TextureLibrary): {
  group: THREE.Group;
  circles: CircleCollider[];
  boxes: BoxCollider[];
  citizens: CitizenActor[];
  holoRings: THREE.Mesh[];
  slotMachines: SlotMachineObject[];
  tablePositions: { id: string; x: number; z: number; label: string }[];
} {
  const group = new THREE.Group();
  const circles: CircleCollider[] = [];
  const boxes: BoxCollider[] = [];
  const citizens: CitizenActor[] = [];
  const holoRings: THREE.Mesh[] = [];
  const slotMachines: SlotMachineObject[] = [];

  const wallMat = new THREE.MeshPhongMaterial({
    map: tex.stoneWallArcade,
    normalMap: tex.stoneWallNormal,
    color: 0x3b271c,
    shininess: 14,
    vertexColors: true,
    side: THREE.BackSide,
  });
  const floorMat = new THREE.MeshPhongMaterial({
    map: tex.cobblestonePaving,
    normalMap: tex.cobblestoneNormal,
    color: 0x2b1d16,
    shininess: 28,
    specular: 0x8b6e44,
  });
  const brassMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0xd4a44d,
    shininess: 68,
  });

  // ==========================================================================
  // 1. MASSIVE CASINO PALACE FLOOR & VAULTED CEILING (Radius 34m, Height 14m)
  // ==========================================================================
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(34.0, 34.0, 0.25, 32), floorMat);
  floor.position.y = -0.125;
  floor.receiveShadow = true;
  group.add(floor);

  // Outer Promenade Velvet Carpeting
  const outerCarpet = new THREE.Mesh(
    new THREE.RingGeometry(12.0, 32.5, 32),
    new THREE.MeshPhongMaterial({ color: 0x3f0b12, shininess: 12 })
  );
  outerCarpet.rotation.x = -Math.PI / 2;
  outerCarpet.position.y = 0.02;
  group.add(outerCarpet);

  // Central Sunken Sabacc Pit (Radius 11m, Sunken 0.65m with concentric steps)
  const pitWall = new THREE.Mesh(
    new THREE.CylinderGeometry(11.2, 11.2, 0.72, 28, 1, true),
    new THREE.MeshPhongMaterial({ map: tex.barkWood, color: 0x2b150c, shininess: 35 })
  );
  pitWall.position.y = 0.36;
  group.add(pitWall);

  const pitFelt = new THREE.Mesh(
    new THREE.CircleGeometry(11.0, 28),
    new THREE.MeshPhongMaterial({ color: 0x064e3b, shininess: 14 })
  );
  pitFelt.rotation.x = -Math.PI / 2;
  pitFelt.position.y = 0.03;
  group.add(pitFelt);

  // Gold Guard Railing encircling the sunken Sabacc pit (leaving gaps for stairs)
  for (let i = 0; i < 16; i++) {
    // Leave entry gaps at South (angle near -PI/2) and North (angle near PI/2)
    const a = (i / 16) * Math.PI * 2;
    if (Math.abs(a - Math.PI / 2) < 0.25 || Math.abs(a - (Math.PI * 1.5)) < 0.25) continue;
    const rx = Math.cos(a) * 11.35;
    const rz = Math.sin(a) * 11.35;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.95, 8), brassMat);
    post.position.set(rx, 0.48, rz);
    group.add(post);
  }

  // Vaulted Palatial Walls & Grand Dome Ceiling
  const walls = new THREE.Mesh(new THREE.CylinderGeometry(33.8, 33.8, 14.5, 32, 1, true), wallMat);
  walls.position.y = 7.25;
  group.add(walls);

  const ceiling = new THREE.Mesh(
    new THREE.SphereGeometry(34.0, 32, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
    new THREE.MeshPhongMaterial({ color: 0x1a100a, shininess: 12, side: THREE.BackSide })
  );
  ceiling.scale.set(1, 0.52, 1);
  ceiling.position.y = 14.5;
  group.add(ceiling);

  // 12 Grand Perimeter Marble & Brass Columns
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const px = Math.sin(a) * 31.0;
    const pz = Math.cos(a) * 31.0;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 14.5, 10), new THREE.MeshPhongMaterial({ color: 0x3d2417, shininess: 25 }));
    pillar.position.set(px, 7.25, pz);
    group.add(pillar);
    circles.push({ x: px, z: pz, r: 1.45 });

    const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 0.42, 10), brassMat);
    ring.position.set(px, 8.5, pz);
    group.add(ring);

    const sconce = new THREE.Mesh(new THREE.SphereGeometry(0.38, 8, 6), new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0x34d399 : 0xfbbf24 }));
    sconce.position.set(Math.sin(a) * 29.5, 6.5, Math.cos(a) * 29.5);
    group.add(sconce);
  }

  // ==========================================================================
  // 2. SOUTH GRAND FOYER & SPACEPORT EXIT PORTAL at (0, 0, -28.0)
  // ==========================================================================
  const exitFrame = new THREE.Mesh(
    bakeVerticalAO(new THREE.BoxGeometry(6.5, 5.8, 1.8), -2.9, 2.9, 0.6, 1.05),
    new THREE.MeshPhongMaterial({ color: 0x563928, vertexColors: true })
  );
  exitFrame.position.set(0, 2.9, -29.2);
  group.add(exitFrame);

  const exitPortal = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 4.4),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee, opacity: 0.85, transparent: true })
  );
  exitPortal.position.set(0, 2.2, -28.25);
  group.add(exitPortal);

  const exitSign = new THREE.Mesh(
    new THREE.BoxGeometry(4.8, 1.15, 0.28),
    new THREE.MeshPhongMaterial({
      map: tex.aurebeshSignAmber,
      emissiveMap: tex.aurebeshSignAmber,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.25,
    })
  );
  exitSign.position.set(0, 5.4, -28.1);
  group.add(exitSign);
  boxes.push({ minX: -4.0, maxX: 4.0, minZ: -30.5, maxZ: -28.5 });

  // ==========================================================================
  // 3. THREE SABACC TABLES (Center High-Roller, West Mid-Stakes, East Low-Stakes)
  // ==========================================================================
  const tablePositions = [
    { id: 'sabacc_center', x: 0, z: 0, label: 'High-Stakes Sabacc Table (100 CR)' },
    { id: 'sabacc_west', x: -6.5, z: -1.2, label: 'Mid-Stakes Sabacc Table (25 CR)' },
    { id: 'sabacc_east', x: 6.5, z: -1.2, label: 'Low-Stakes Sabacc Table (10 CR)' },
  ];
  tablePositions.forEach((tp, idx) => {
    const { group: tbl, holoRing } = buildSabaccTable(tex, idx === 0 ? 1.22 : 0.98);
    tbl.position.set(tp.x, 0, tp.z);
    group.add(tbl);
    holoRings.push(holoRing);
    circles.push({ x: tp.x, z: tp.z, r: 2.6 });

    // Elegant Dealer NPC behind each table
    const dealer = buildCitizenNPC(tex, idx === 0 ? 'noble_teal' : 'lady_teal');
    dealer.group.position.set(tp.x, 0, tp.z + 2.25);
    dealer.group.rotation.y = Math.PI;
    group.add(dealer.group);
    citizens.push({
      ...dealer,
      homeX: tp.x,
      homeZ: tp.z + 2.25,
      patrolRadius: 0,
      angle: idx,
      speed: 0,
      hasParasol: false,
    });
  });

  // ==========================================================================
  // 4. EAST WING: CZERKA & CORELLIAN SLOT MACHINE ALLEY (8 3D Slot Machines!)
  // ==========================================================================
  const slotConfigs = [
    { id: 'slot_1', x: 19.5, z: -10.0, yaw: -Math.PI * 0.45, cost: 10 },
    { id: 'slot_2', x: 19.5, z: -6.5, yaw: -Math.PI * 0.45, cost: 10 },
    { id: 'slot_3', x: 19.5, z: -3.0, yaw: -Math.PI * 0.45, cost: 25 },
    { id: 'slot_4', x: 19.5, z: 0.5, yaw: -Math.PI * 0.45, cost: 25 },
    { id: 'slot_5', x: 23.5, z: -10.0, yaw: Math.PI * 0.55, cost: 10 },
    { id: 'slot_6', x: 23.5, z: -6.5, yaw: Math.PI * 0.55, cost: 10 },
    { id: 'slot_7', x: 23.5, z: -3.0, yaw: Math.PI * 0.55, cost: 50 },
    { id: 'slot_8', x: 23.5, z: 0.5, yaw: Math.PI * 0.55, cost: 100 },
  ];
  slotConfigs.forEach((sc) => {
    const sm = buildSlotMachine(sc.id, tex, sc.x, sc.z, sc.yaw, sc.cost);
    group.add(sm.group);
    slotMachines.push(sm);
    circles.push({ x: sc.x, z: sc.z, r: 0.95 });
  });

  // Flashing Overhead Neon Canopy over Slot Alley
  const slotArch = new THREE.Mesh(
    new THREE.BoxGeometry(7.5, 0.45, 14.5),
    new THREE.MeshPhongMaterial({ map: tex.metalPlating, color: 0x451a03, shininess: 45 })
  );
  slotArch.position.set(21.5, 5.2, -4.8);
  group.add(slotArch);

  const slotLight = new THREE.PointLight(0xf59e0b, 28, 22, 1.4);
  slotLight.position.set(21.5, 4.8, -4.8);
  group.add(slotLight);

  // ==========================================================================
  // 5. WEST WING: LUXURY VIP LOUNGE & CANTINA BAR
  // ==========================================================================
  const barCounter = new THREE.Mesh(
    bakeVerticalAO(new THREE.BoxGeometry(14.5, 1.35, 2.4), -0.68, 0.68, 0.58, 1.02),
    new THREE.MeshPhongMaterial({ map: tex.barkWood, color: 0x3b2316, shininess: 45 })
  );
  barCounter.position.set(-20.5, 0.68, 0);
  barCounter.rotation.y = Math.PI / 2;
  group.add(barCounter);
  boxes.push({ minX: -22.0, maxX: -19.0, minZ: -7.5, maxZ: 7.5 });

  const barGlow = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.15, 14.2), new THREE.MeshBasicMaterial({ color: 0x34d399 }));
  barGlow.position.set(-19.3, 1.32, 0);
  group.add(barGlow);

  // Glowing Corellian Liquor Dispenser Towers on Bar
  for (const bz of [-4.5, -1.5, 1.5, 4.5]) {
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.12, 0.85, 10),
      new THREE.MeshBasicMaterial({ color: bz > 0 ? 0x38bdf8 : 0xf43f5e })
    );
    tube.position.set(-21.2, 1.65, bz);
    group.add(tube);
  }

  const barkeep = buildCitizenNPC(tex, 'merchant_sand');
  barkeep.group.position.set(-22.2, 0, 0);
  barkeep.group.rotation.y = Math.PI / 2;
  group.add(barkeep.group);

  // Stools along the bar
  for (let i = -5; i <= 5; i += 2) {
    const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.72, 8), brassMat);
    stool.position.set(-18.5, 0.36, i * 1.15);
    group.add(stool);
    circles.push({ x: -18.5, z: i * 1.15, r: 0.45 });
  }

  // ==========================================================================
  // 6. NORTH WING: BITH SWING BAND STAGE & CREDIT VAULT
  // ==========================================================================
  const stage = new THREE.Mesh(
    bakeVerticalAO(new THREE.CylinderGeometry(7.5, 7.8, 0.85, 16), -0.42, 0.42, 0.6, 1.05),
    new THREE.MeshPhongMaterial({ map: tex.barkWood, color: 0x2b150c, shininess: 40 })
  );
  stage.position.set(0, 0.42, 22.5);
  group.add(stage);
  circles.push({ x: 0, z: 22.5, r: 7.2 });

  // Bith Musician Trio on Stage
  [-2.2, 0, 2.2].forEach((bx, idx) => {
    const bith = buildCitizenNPC(tex, 'merchant_sand');
    bith.group.position.set(bx, 0.85, 22.5);
    bith.group.rotation.y = Math.PI;
    group.add(bith.group);
    citizens.push({
      ...bith,
      homeX: bx,
      homeZ: 22.5,
      patrolRadius: 0,
      angle: idx * 1.5,
      speed: 0,
      hasParasol: false,
    });
  });

  // Grand Blast Vault Door on North Wall
  const vaultFrame = new THREE.Mesh(new THREE.BoxGeometry(6.2, 5.2, 1.5), brassMat);
  vaultFrame.position.set(0, 2.6, 32.5);
  group.add(vaultFrame);

  const vaultDoor = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 0.45, 24), new THREE.MeshPhongMaterial({ color: 0x475569, shininess: 85 }));
  vaultDoor.rotation.x = Math.PI / 2;
  vaultDoor.position.set(0, 2.6, 31.8);
  group.add(vaultDoor);

  const vaultWheel = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.08, 8, 16), brassMat);
  vaultWheel.position.set(0, 2.6, 31.5);
  group.add(vaultWheel);

  // Armored Guards flanking Vault
  for (const gx of [-3.8, 3.8]) {
    const guard = buildCitizenNPC(tex, 'noble_teal');
    guard.group.position.set(gx, 0, 30.5);
    guard.group.rotation.y = Math.PI;
    group.add(guard.group);
    citizens.push({
      ...guard,
      homeX: gx,
      homeZ: 30.5,
      patrolRadius: 0,
      angle: gx,
      speed: 0,
      hasParasol: false,
    });
  }

  // ==========================================================================
  // 7. OVERHEAD GLOWING REPULSOR CHANDELIERS & AMBIENT CASINO LIGHTING
  // ==========================================================================
  const chanRing = new THREE.Mesh(new THREE.TorusGeometry(6.8, 0.28, 8, 28), brassMat);
  chanRing.rotation.x = Math.PI / 2;
  chanRing.position.set(0, 10.5, 0);
  group.add(chanRing);

  const centerChandelier = new THREE.PointLight(0xfff1cf, 48, 45, 1.2);
  centerChandelier.position.set(0, 10.0, 0);
  group.add(centerChandelier);

  const pitGlow = new THREE.PointLight(0x10b981, 32, 28, 1.4);
  pitGlow.position.set(0, 4.5, 0);
  group.add(pitGlow);

  const barLight = new THREE.PointLight(0x38bdf8, 28, 26, 1.4);
  barLight.position.set(-20.5, 5.5, 0);
  group.add(barLight);

  const stageLight = new THREE.PointLight(0xf43f5e, 32, 28, 1.3);
  stageLight.position.set(0, 6.5, 22.5);
  group.add(stageLight);

  // Strolling High-Roller Patrons
  [
    { variant: 'lady_olive' as const, x: -7.5, z: -14.5, yaw: 0.5, patrol: 2.5 },
    { variant: 'noble_teal' as const, x: 7.5, z: -14.5, yaw: -0.5, patrol: 2.4 },
    { variant: 'merchant_sand' as const, x: -14.5, z: 8.5, yaw: 1.1, patrol: 2.1 },
    { variant: 'lady_teal' as const, x: 12.5, z: 12.5, yaw: -1.8, patrol: 2.2 },
  ].forEach((p, idx) => {
    const c = buildCitizenNPC(tex, p.variant);
    c.group.position.set(p.x, 0, p.z);
    c.group.rotation.y = p.yaw;
    group.add(c.group);
    citizens.push({
      ...c,
      homeX: p.x,
      homeZ: p.z,
      patrolRadius: p.patrol,
      angle: idx * 2.1,
      speed: 0.48,
      hasParasol: false,
    });
  });

  return { group, circles, boxes, citizens, holoRings, slotMachines, tablePositions };
}

