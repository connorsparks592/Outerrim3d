import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { createProceduralTextures, type TextureLibrary } from './game/textures';
import { bakeGroundAO, bakeVerticalAO } from './game/vertexAO';
import {
  DAY_NIGHT_DURATION_SEC,
  DEFAULT_DAY_TIME,
  createDayNightState,
  computeDayNightState,
  createDynamicSkyDome,
} from './game/dayNight';
import { batchStaticGroup } from './game/staticBatcher';
import { disposeCharacterTextureCache } from './game/characterTextures';
import {
  cameraYawForBodyYaw,
  createPerfGovernor,
  getEffectiveBroadcastIntervalSec,
  getPerfConfig,
  recordPerfSample,
  selectInitialPerfTier,
  shouldRenderPodraceBroadcast,
} from './game/perfOptimizer';
import { PodraceAnnouncer } from './game/raceAnnouncer';
import {
  createGamepadEdgeState,
  moveFocusInActiveOverlay,
  pollXboxGamepad,
  type XboxGamepadInput,
} from './game/gamepad';
import {
  buildClassPlayerModel,
  buildPlayerNameplate,
  buildBartenderDroid,
  buildHoodedHunter,
  buildMechanicModel,
  buildRaiderModel,
  buildCitizenNPC,
  validateCharacterRig,
  type JointedActorRig,
  type CitizenActor,
} from './game/actors';
import {
  CLASS_ORDER,
  DEFAULT_CLASS_ID,
  PLAYER_CLASSES,
  computeClassStats,
  getClassDef,
  isValidClassId,
  type ClassId,
} from './game/classes';
import {
  generateRoomCode,
  isValidRoomCode,
  normalizeRoomCode,
  sanitizeDisplayName,
  type PartyQuestKey,
  type RemotePlayerState,
} from './game/multiplayerProtocol';
import { MultiplayerClient, type ConnectionStatus, type MpHostMode } from './game/multiplayerClient';
import {
  DROID_TYPES,
  computeDroidCreditReward,
  computeDroidPerks,
  computeTaxiFare,
  getDroidColorPreset,
  sanitizeCompanionDroid,
  type CompanionDroidConfig,
} from './game/droids';
import { buildFpvBlasterViewmodel } from './game/weapons';
import {
  buildCustomCompanionDroid,
  buildStarWarsDroid,
  buildAlienNPC,
  type AnimatedDroid,
  type AnimatedAlien,
  type AmbientVoiceEmitter,
  type AmbientVoiceKind,
} from './game/aliensAndDroids';
import {
  buildBalustradeRun,
  buildStoneStaircase,
  buildHangingVines,
  buildArcadeBuilding,
  buildDockingBayRing,
  buildDowagerSpire,
  buildMosEisleyGateArch,
  buildStreetCanopy,
  buildMesaButte,
  buildGonkDroid,
  buildFoliageTree,
  buildOrnateStreetlamp,
  buildMarketStall,
  buildSkylineBackdrop,
  buildSkySkiff,
  buildShuttleModel,
  buildSpeederModel,
  buildVaporator,
} from './game/architecture';
import {
  PodraceController,
  PODRACER_ROSTER,
  type PodraceHudState,
} from './game/podrace';
import {
  DROID_SHIPMENT_POS,
  MOS_ESPA_SEATS,
  buildJundlandWastesGroup,
  buildMosEspaArenaGroup,
  buildTaxiStand,
  getJundlandHeight,
  getMosEspaHeight,
  type BoxCollider,
  type CircleCollider,
  type SeatAnchorDef,
} from './game/wastesAndArena';
import { buildMosEisleyExpansion, getMosEisleyDistrict } from './game/mosEisley';
import { buildCasinoInteriorGroup } from './game/casino';
import { SabaccGame } from './components/SabaccGame';
import { MenuModal } from './components/MenuModal';
import { DroidPickerModal } from './components/DroidPickerModal';
import { useModalTouchScroll } from './components/modalTouchScroll';
import {
  SEAT_CAPACITY_PER_SECTION,
  SEAT_EYE_HEIGHT,
  getSeatSlotTransform,
  mapRotatedPointerDelta,
  mapRotatedStickVector,
  pickAvailableSeatSlot,
  type SeatSlotIndex,
} from './game/seats';

// ============================================================================
// 1. REGISTRIES: ZONES, ITEMS, NPCS, QUESTS
// ============================================================================

export type ZoneId = 'cantina' | 'spaceport' | 'jundland' | 'mos_espa' | 'casino';
export type SpectatorCamMode = 'stand' | 'trackside' | 'follow';

export interface ZoneDef {
  id: ZoneId;
  name: string;
  subtitle: string;
  spawnPos: [number, number, number];
  spawnYaw: number;
  skyColor: number;
  fogType: 'exp2' | 'linear';
  fogColor: number;
  fogDensity?: number;
  fogNear?: number;
  fogFar?: number;
  ambientStepType: 'stone' | 'sand';
}

export const ZONES: Record<ZoneId, ZoneDef> = {
  cantina: {
    id: 'cantina',
    name: "Chalmun's Cantina",
    subtitle: 'Mos Eisley · Spacer Lounge',
    spawnPos: [0, 0, 5.5],
    spawnYaw: Math.PI,
    skyColor: 0x1e1610,
    fogType: 'exp2',
    fogColor: 0x221912,
    fogDensity: 0.022,
    ambientStepType: 'stone',
  },
  spaceport: {
    id: 'spaceport',
    name: 'Mos Eisley Spaceport',
    subtitle: 'Tatooine · Sector 4',
    spawnPos: [0, 0, 2.8],
    spawnYaw: Math.PI,
    skyColor: 0xd6b687,
    fogType: 'linear',
    fogColor: 0xd6b687,
    fogNear: 38,
    fogFar: 162,
    ambientStepType: 'sand',
  },
  jundland: {
    id: 'jundland',
    name: 'Jundland Wastes',
    subtitle: 'Tatooine · Canyon Trail',
    spawnPos: [0, 0, 38.0],
    spawnYaw: Math.PI,
    skyColor: 0xd4ad7a,
    fogType: 'linear',
    fogColor: 0xd4ad7a,
    fogNear: 34,
    fogFar: 148,
    ambientStepType: 'sand',
  },
  mos_espa: {
    id: 'mos_espa',
    name: 'Mos Espa Grand Arena',
    subtitle: 'Tatooine · City Plaza & Circuit',
    spawnPos: [0, 0, 78.5],
    spawnYaw: Math.PI,
    skyColor: 0xd8b584,
    fogType: 'linear',
    fogColor: 0xd8b584,
    fogNear: 185,
    fogFar: 820,
    ambientStepType: 'sand',
  },
  casino: {
    id: 'casino',
    name: "Krayt's Luck Casino",
    subtitle: 'Mos Eisley · Sabacc Lounge',
    spawnPos: [0, 0, -10.5],
    spawnYaw: 0,
    skyColor: 0x160f0c,
    fogType: 'exp2',
    fogColor: 0x1c1410,
    fogDensity: 0.02,
    ambientStepType: 'stone',
  },
};

export interface ItemDef {
  id: string;
  name: string;
  category: 'weapon' | 'consumable' | 'quest' | 'gear';
  description: string;
  value: number;
}

export const ITEMS: Record<string, ItemDef> = {
  dl18_blaster: {
    id: 'dl18_blaster',
    name: 'DL-18 Spacer Blaster',
    category: 'weapon',
    description: 'Reliable Outer Rim sidearm. Deals 24 plasma damage per bolt.',
    value: 150,
  },
  bacta_vial: {
    id: 'bacta_vial',
    name: 'Bacta Stim Vial',
    category: 'consumable',
    description: 'Press [1] to inject and restore +45 HP immediately.',
    value: 35,
  },
  bounty_puck: {
    id: 'bounty_puck',
    name: 'Encrypted Bounty Puck',
    category: 'quest',
    description: 'Contract issued by WA-7: Eliminate Raider Captain Skar in the dunes.',
    value: 0,
  },
  krayt_core: {
    id: 'krayt_core',
    name: 'Stolen Hyperdrive Coil',
    category: 'quest',
    description: 'Recovered from Captain Skar. Return this to WA-7 at the Cantina bar.',
    value: 350,
  },
  beskar_charm: {
    id: 'beskar_charm',
    name: 'Reinforced Durasteel Vest',
    category: 'gear',
    description: 'Bolted armor plating awarded by WA-7. Increases Max HP by +25.',
    value: 200,
  },
  mos_espa_pass: {
    id: 'mos_espa_pass',
    name: 'Mos Espa Courier Marker',
    category: 'quest',
    description: 'Dispatch pass issued by Jek. Waives the 15 Cr City Gate Speeder Taxi fare.',
    value: 0,
  },
  droid_shipment: {
    id: 'droid_shipment',
    name: 'Stolen Droid Shipment',
    category: 'quest',
    description: 'Encrypted droid core crates recovered from smugglers in Jundland Wastes. Deliver to Orrik.',
    value: 250,
  },
};

export interface DialogueNode {
  text: string;
  choices: {
    label: string;
    action:
      | 'close'
      | 'accept_bounty'
      | 'complete_bounty'
      | 'buy_bacta'
      | 'upgrade_blaster'
      | 'accept_courier'
      | 'accept_droid_quest'
      | 'open_droid_picker'
      | 'goto';
    nextNode?: string;
  }[];
}

export interface NpcDef {
  id: string;
  name: string;
  title: string;
  zone: ZoneId;
  pos: [number, number, number];
  yaw: number;
  voicePitch: number;
  interactRadius: number;
  nodes: Record<string, DialogueNode>;
}

export const NPCS: Record<string, NpcDef> = {
  bartender_droid: {
    id: 'bartender_droid',
    name: 'WA-7 "Copper"',
    title: 'Cantina Bartender Droid',
    zone: 'cantina',
    pos: [0, 0, -0.4],
    yaw: 0,
    voicePitch: 520,
    interactRadius: 4.1,
    nodes: {
      start_0: {
        text: 'Optical sensors detect a capable scoundrel. Dune Raiders led by Captain Skar hijacked my freighter shipment out past the moisture vaporators. Bring back my Hyperdrive Coil and 350 Credits are yours.',
        choices: [
          { label: 'Accept Bounty Contract', action: 'accept_bounty', nextNode: 'accepted' },
          { label: 'Ask about Mos Korr Spaceport', action: 'goto', nextNode: 'lore' },
          { label: 'Step back', action: 'close' },
        ],
      },
      accepted: {
        text: 'Contract uploaded to your radar. Head through the northern blast arch into the Spaceport, cross the vaporator ridge, and watch your blaster energy.',
        choices: [{ label: 'Understood', action: 'close' }],
      },
      in_progress: {
        text: 'Captain Skar and his Sand Raiders are camped in the northern dunes beyond the spaceport landing pad. Recover the Hyperdrive Coil and return here.',
        choices: [
          { label: 'Buy Bacta Stim (35 Cr)', action: 'buy_bacta' },
          { label: 'Back to the hunt', action: 'close' },
        ],
      },
      turn_in: {
        text: 'By the twin suns, the Hyperdrive Coil is intact! Transferring 350 Credits and bolting a Reinforced Durasteel Vest onto your rig.',
        choices: [
          { label: 'Collect 350 Credits & Vest', action: 'complete_bounty', nextNode: 'done' },
        ],
      },
      done: {
        text: 'Docking Bay 7 is clear thanks to you, spacer. Drinks are half-price whenever you pass through Mos Korr.',
        choices: [
          { label: 'Buy Bacta Stim (35 Cr)', action: 'buy_bacta' },
          { label: 'Move along', action: 'close' },
        ],
      },
      lore: {
        text: 'Mos Eisley is the wildest spaceport on Tatooine—bazaars to the west, Docking Bay 7 through the east blast gate, and the Dune Sea past the north wall.',
        choices: [
          { label: 'Accept Bounty Contract', action: 'accept_bounty', nextNode: 'accepted' },
          { label: 'Step back', action: 'close' },
        ],
      },
    },
  },
  hooded_hunter: {
    id: 'hooded_hunter',
    name: 'Vex Talon',
    title: 'Hooded Bounty Hunter',
    zone: 'cantina',
    pos: [-8.6, 0, -4.6],
    yaw: Math.PI * 0.35,
    voicePitch: 210,
    interactRadius: 3.4,
    nodes: {
      start: {
        text: 'Keep your blaster holstered in here, spacer. If you are chasing Skar past the North Dune Gate, use Q/E or drag to track flanking raiders, and tap [1] for Bacta if your armor cracks.',
        choices: [
          { label: 'Any weakness on Captain Skar?', action: 'goto', nextNode: 'tip' },
          { label: 'Leave him to his drink', action: 'close' },
        ],
      },
      tip: {
        text: 'Skar wears a crimson cape and carries heavy armor. Keep strafing between the sandstone boulders—his red bolts light up the sand before they hit.',
        choices: [{ label: 'Good advice', action: 'close' }],
      },
    },
  },
  holo_console: {
    id: 'holo_console',
    name: 'Sector Holo-Terminal',
    title: 'Mos Eisley Tactical Uplink',
    zone: 'cantina',
    pos: [8.4, 0, -4.5],
    yaw: -Math.PI * 0.35,
    voicePitch: 680,
    interactRadius: 3.4,
    nodes: {
      start: {
        text: 'HOLO-NET UPLINK ACTIVE // Docking Bay 7 shuttle status: FUELED. West Bazaar traffic: HEAVY. Hostile Raider signatures detected 45m north of the Mos Eisley Dune Gate.',
        choices: [
          { label: 'Log Tactical Telemetry', action: 'close' },
        ],
      },
    },
  },
  dock_mechanic: {
    id: 'dock_mechanic',
    name: 'Jek "Sparks"',
    title: 'Docking Bay 7 Mechanic',
    zone: 'spaceport',
    pos: [16.8, 0, -5.8],
    yaw: -Math.PI * 0.45,
    voicePitch: 360,
    interactRadius: 3.8,
    nodes: {
      start: {
        text: 'Watch the repulsorwash inside Docking Bay 7! Raiders have been poking around the moisture vaporators past the north city wall. Also, if you are heading out past the City Gate Taxi to the Jundland Wastes or Mos Espa, I can tag you as an official courier.',
        choices: [
          { label: 'Buy Bacta Stim (35 Cr)', action: 'buy_bacta' },
          { label: 'Tune Blaster Capacitor (75 Cr)', action: 'upgrade_blaster' },
          { label: 'Take Mos Espa Courier Marker (Free Taxi)', action: 'accept_courier', nextNode: 'courier_done' },
          { label: 'Keep working', action: 'close' },
        ],
      },
      courier_done: {
        text: 'Marker encoded onto your datapad. Show it to the Speeder Taxi Stand near the East City Gate—your 15 Cr fare to the Jundland Wastes is waived.',
        choices: [{ label: 'Appreciated, Jek', action: 'close' }],
      },
    },
  },
  droid_vendor: {
    id: 'droid_vendor',
    name: 'Orrik · Droid Outfitter',
    title: 'Purple-Banner Scrap & Companion Dealer',
    zone: 'spaceport',
    pos: [-7.1, 0, -7.2],
    yaw: Math.PI * 0.25,
    voicePitch: 300,
    interactRadius: 4.2,
    nodes: {
      start_0: {
        text: 'Looking for a loyal droid partner? Smugglers hijacked my Jundland shipment right past the trailhead! Bring back those crates and I will gift you a custom Astromech or Protocol companion—your pick of chassis and paint!',
        choices: [
          { label: 'Accept Shipment Recovery Contract', action: 'accept_droid_quest', nextNode: 'accepted' },
          { label: 'Maybe later', action: 'close' },
        ],
      },
      accepted: {
        text: 'Marked in purple on your radar. Take the East Gate Taxi (or walk) to the Jundland Wastes—the smugglers are camped just ahead-right of the trailhead.',
        choices: [{ label: 'On my way', action: 'close' }],
      },
      in_progress: {
        text: 'Still waiting on that droid shipment! Look for the glowing purple crate guarded by smugglers in Jundland Wastes.',
        choices: [{ label: 'Back to the hunt', action: 'close' }],
      },
      turn_in: {
        text: 'Every seal intact! You earned yourself a companion unit. Choose between an Astromech (repair pulse & energy regen) or Protocol (bonus credits, taxi discount & tactical surge), plus any paint finish.',
        choices: [
          { label: 'Choose Companion Droid & Color', action: 'open_droid_picker' },
          { label: 'Later', action: 'close' },
        ],
      },
      done: {
        text: 'How is your companion holding up? Bring it by anytime to repaint the chassis or swap between Astromech and Protocol loadouts free of charge.',
        choices: [
          { label: 'Swap Chassis / Repaint Droid', action: 'open_droid_picker' },
          { label: 'Catch you around', action: 'close' },
        ],
      },
    },
  },
};

export interface QuestStageDef {
  stage: number;
  label: string;
  targetZone: ZoneId;
  targetLabel: string;
}

export const QUESTS = {
  bounty_coil: {
    id: 'bounty_coil',
    title: 'Outer Rim Bounty: Hyperdrive Coil',
    stages: [
      {
        stage: 0,
        label: 'Speak with WA-7 at the Cantina Bar',
        targetZone: 'cantina' as ZoneId,
        targetLabel: 'WA-7 Bartender',
      },
      {
        stage: 1,
        label: 'Defeat Raider Captain Skar in the Northern Dunes',
        targetZone: 'spaceport' as ZoneId,
        targetLabel: 'Captain Skar',
      },
      {
        stage: 2,
        label: 'Return the Hyperdrive Coil to WA-7 in the Cantina',
        targetZone: 'cantina' as ZoneId,
        targetLabel: 'WA-7 Bartender',
      },
      {
        stage: 3,
        label: 'Contract Complete — Explore Mos Eisley',
        targetZone: 'spaceport' as ZoneId,
        targetLabel: 'Docking Bay 7 Shuttle',
      },
    ] as QuestStageDef[],
  },
  droid_companion: {
    id: 'droid_companion',
    title: 'Smuggled Droid Shipment',
    stages: [
      {
        stage: 0,
        label: 'Visit Orrik (purple icon) in Mos Eisley',
        targetZone: 'spaceport' as ZoneId,
        targetLabel: 'Orrik · Droid Outfitter',
      },
      {
        stage: 1,
        label: 'Recover stolen droid shipment from smugglers in Jundland Wastes',
        targetZone: 'jundland' as ZoneId,
        targetLabel: 'Droid Shipment Crate',
      },
      {
        stage: 2,
        label: 'Return shipment to Orrik for your custom companion droid',
        targetZone: 'spaceport' as ZoneId,
        targetLabel: 'Orrik · Droid Outfitter',
      },
      {
        stage: 3,
        label: 'Companion Active — Visit Orrik anytime to repaint or swap',
        targetZone: 'spaceport' as ZoneId,
        targetLabel: 'Orrik · Droid Outfitter',
      },
    ] as QuestStageDef[],
  },
};

// ============================================================================
// 2. SAVE STATE & TYPES
// ============================================================================

const SAVE_KEY = 'outer_rim_rpg_save_v1';

interface InventoryEntry {
  id: string;
  qty: number;
}

interface GameSaveState {
  zone: ZoneId;
  playerPos: [number, number, number];
  playerYaw: number;
  classId?: ClassId;
  playerName?: string;
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  energyRegenBonus: number;
  credits: number;
  questStage: number; // 0..3
  droidQuestStage?: number; // 0..3
  companionDroid?: CompanionDroidConfig | null;
  discoveredMosEspa?: boolean;
  dayTime?: number;
  inventory: InventoryEntry[];
  defeatedEnemies: string[];
  lootedCrates: string[];
  savedAt: string;
}

interface RadarBlip {
  x: number; // normalized -1..1 in camera-oriented space
  z: number;
  color: string;
  kind: 'npc' | 'enemy' | 'door' | 'quest' | 'taxi' | 'bookie' | 'seat' | 'ticket' | 'casino' | 'sabacc' | 'landmark' | 'player' | 'droid_vendor';
  clamped?: boolean;
}

interface HudSnapshot {
  zone: ZoneId;
  zoneName: string;
  classId: ClassId;
  timeLabel: string;
  phaseLabel: 'DAWN' | 'DAY' | 'DUSK' | 'NIGHT';
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  credits: number;
  questStage: number;
  questTitle: string;
  questText: string;
  questSubtext: string | null;
  questDist: number;
  discoveredMosEspa: boolean;
  hasFreeTaxiPass: boolean;
  taxiFare: number;
  droidQuestStage: number;
  companionDroid: CompanionDroidConfig | null;
  companionCooldown: number;
  companionBuffSec: number;
  bactaCount: number;
  inventory: InventoryEntry[];
  radarBlips: RadarBlip[];
  lockReticle: {
    visible: boolean;
    x: number; // 0..100 %
    y: number; // 0..100 %
    label: string;
    prompt: string;
    isHostile: boolean;
  };
  speechBubbles: {
    id: string;
    x: number;
    y: number;
  }[];
  podrace: PodraceHudState | null;
  spectator: {
    seated: boolean;
    seatLabel: string;
    camMode: SpectatorCamMode;
    tracksideIdx: number;
    followName: string;
  };
  toast: string | null;
}

// Procedural texture library imported from ./game/textures.ts

// ============================================================================
// 4. PROCEDURAL WEB AUDIO SYNTHESIZER (ZERO EXTERNAL FILES)
// ============================================================================

class RetroAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private cantinaGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private muted = false;
  private currentZone: ZoneId = 'cantina';

  public init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.38;
    this.masterGain.connect(this.ctx.destination);

    // Cantina low generator hum
    this.cantinaGain = this.ctx.createGain();
    this.cantinaGain.gain.value = this.currentZone === 'cantina' ? 0.18 : 0.001;
    this.cantinaGain.connect(this.masterGain);

    const drone1 = this.ctx.createOscillator();
    drone1.type = 'sawtooth';
    drone1.frequency.value = 62;
    const droneFilter = this.ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 175;
    drone1.connect(droneFilter);
    droneFilter.connect(this.cantinaGain);
    drone1.start();

    const drone2 = this.ctx.createOscillator();
    drone2.type = 'triangle';
    drone2.frequency.value = 93;
    drone2.connect(droneFilter);
    drone2.start();

    // Desert wind filtered noise
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = this.currentZone === 'spaceport' ? 0.22 : 0.001;
    this.windGain.connect(this.masterGain);

    const bufLen = this.ctx.sampleRate * 2;
    const noiseBuf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufLen; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (last + 0.04 * white) / 1.04;
      last = data[i];
    }
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = noiseBuf;
    windSrc.loop = true;

    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 420;
    windFilter.Q.value = 1.8;

    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.16;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 190;
    lfo.connect(lfoGain);
    lfoGain.connect(windFilter.frequency);
    lfo.start();

    windSrc.connect(windFilter);
    windFilter.connect(this.windGain);
    windSrc.start();
  }

  public setMuted(m: boolean) {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : 0.38, this.ctx.currentTime, 0.04);
    }
  }

  public setZone(zone: ZoneId) {
    this.currentZone = zone;
    if (!this.ctx || !this.cantinaGain || !this.windGain) return;
    const t = this.ctx.currentTime;
    const isInterior = zone === 'cantina' || zone === 'casino';
    this.cantinaGain.gain.setTargetAtTime(isInterior ? 0.18 : 0.001, t, 0.35);
    this.windGain.gain.setTargetAtTime(!isInterior ? 0.24 : 0.001, t, 0.35);
  }

  /**
   * Movie-accurate Ben Burtt style Star Wars blaster synth:
   * 1) High-to-low metallic guy-wire FM twang
   * 2) Filtered resonant laser body ("PZHEW")
   * 3) Crisp transient attack snap
   * 4) Low punch + faint delayed canyon/cantina slapback bounce
   */
  public playBlaster(isEnemy = false, isHeavy = false) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const out = this.ctx.createGain();
    out.gain.setValueAtTime(isEnemy ? 0.24 : 0.34, t);
    out.connect(this.masterGain);

    // Slight natural pitch variance per shot so rapid fire sounds cinematic
    const pVar = 0.94 + Math.random() * 0.12;
    const dur = isHeavy ? 0.24 : isEnemy ? 0.18 : 0.21;

    // Layer 1: Metallic guy-wire FM twang (the iconic Star Wars radio-tower cable ping!)
    const mod = this.ctx.createOscillator();
    const modGain = this.ctx.createGain();
    const carrier = this.ctx.createOscillator();
    const twangGain = this.ctx.createGain();
    mod.type = 'sine';
    carrier.type = 'triangle';
    const startF = (isEnemy ? 3400 : isHeavy ? 2550 : 2950) * pVar;
    const endF = (isEnemy ? 240 : isHeavy ? 140 : 185) * pVar;
    carrier.frequency.setValueAtTime(startF, t);
    carrier.frequency.exponentialRampToValueAtTime(endF, t + dur * 0.85);
    mod.frequency.setValueAtTime(startF * 1.68, t);
    mod.frequency.exponentialRampToValueAtTime(endF * 1.92, t + dur * 0.85);
    modGain.gain.setValueAtTime(isEnemy ? 1200 : 1550, t);
    modGain.gain.exponentialRampToValueAtTime(40, t + dur * 0.72);
    twangGain.gain.setValueAtTime(0.46, t);
    twangGain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(twangGain);
    twangGain.connect(out);
    mod.start(t);
    carrier.start(t);
    mod.stop(t + dur + 0.02);
    carrier.stop(t + dur + 0.02);

    // Layer 2: Resonant laser body sweep
    const body = this.ctx.createOscillator();
    const bp = this.ctx.createBiquadFilter();
    const bodyGain = this.ctx.createGain();
    body.type = isEnemy ? 'sawtooth' : 'square';
    body.frequency.setValueAtTime((isEnemy ? 1280 : isHeavy ? 960 : 1120) * pVar, t);
    body.frequency.exponentialRampToValueAtTime((isEnemy ? 140 : 88) * pVar, t + dur * 0.9);
    bp.type = 'lowpass';
    bp.Q.value = 5.2;
    bp.frequency.setValueAtTime(3600 * pVar, t);
    bp.frequency.exponentialRampToValueAtTime(280, t + dur * 0.9);
    bodyGain.gain.setValueAtTime(0.32, t);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    body.connect(bp);
    bp.connect(bodyGain);
    bodyGain.connect(out);
    body.start(t);
    body.stop(t + dur + 0.02);

    // Layer 3: Crisp transient plasma snap
    const snapLen = Math.floor(this.ctx.sampleRate * 0.045);
    const snapBuf = this.ctx.createBuffer(1, snapLen, this.ctx.sampleRate);
    const sd = snapBuf.getChannelData(0);
    for (let i = 0; i < snapLen; i++) sd[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / snapLen, 2.2);
    const snapSrc = this.ctx.createBufferSource();
    snapSrc.buffer = snapBuf;
    const snapFilt = this.ctx.createBiquadFilter();
    snapFilt.type = 'bandpass';
    snapFilt.frequency.setValueAtTime(isEnemy ? 2900 : 2300, t);
    snapFilt.Q.value = 1.6;
    const snapGain = this.ctx.createGain();
    snapGain.gain.setValueAtTime(0.42, t);
    snapGain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
    snapSrc.connect(snapFilt);
    snapFilt.connect(snapGain);
    snapGain.connect(out);
    snapSrc.start(t);

    // Layer 4: Sub-bass punch + faint slapback echo (classic DL-44/DL-18 weight!)
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(isEnemy ? 165 : isHeavy ? 210 : 190, t);
    sub.frequency.exponentialRampToValueAtTime(48, t + 0.11);
    subGain.gain.setValueAtTime(isEnemy ? 0.25 : 0.45, t);
    subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    sub.connect(subGain);
    subGain.connect(out);
    sub.start(t);
    sub.stop(t + 0.13);

    // Subtle canyon/wall slapback echo
    if (!isEnemy) {
      const echo = this.ctx.createOscillator();
      const echoGain = this.ctx.createGain();
      echo.type = 'triangle';
      echo.frequency.setValueAtTime(1600 * pVar, t + 0.09);
      echo.frequency.exponentialRampToValueAtTime(160, t + 0.22);
      echoGain.gain.setValueAtTime(0.055, t + 0.09);
      echoGain.gain.exponentialRampToValueAtTime(0.001, t + 0.23);
      echo.connect(echoGain);
      echoGain.connect(out);
      echo.start(t + 0.09);
      echo.stop(t + 0.24);
    }
  }

  /** Playful Star Wars astromech binary beeps/whistles or sleek protocol chime. */
  public playDroidBeep(volume = 0.6, isProtocol = false) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const vol = Math.min(1, Math.max(0.04, volume));
    const t0 = this.ctx.currentTime;
    const noteCount = isProtocol ? 2 : 3 + Math.floor(Math.random() * 4);
    let cursor = t0;
    for (let i = 0; i < noteCount; i++) {
      const dur = isProtocol ? 0.075 : 0.045 + Math.random() * 0.08;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = isProtocol ? 'triangle' : i % 2 === 0 ? 'sine' : 'triangle';
      const f1 = isProtocol ? 520 + i * 210 + Math.random() * 60 : 620 + Math.random() * 2200;
      const f2 = isProtocol ? f1 * 0.94 : 420 + Math.random() * 2400;
      osc.frequency.setValueAtTime(f1, cursor);
      osc.frequency.exponentialRampToValueAtTime(f2, cursor + dur);
      gain.gain.setValueAtTime(0.001, cursor);
      gain.gain.linearRampToValueAtTime(0.068 * vol, cursor + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, cursor + dur);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(cursor);
      osc.stop(cursor + dur + 0.01);
      cursor += dur + 0.02 + Math.random() * 0.035;
    }
  }

  /** Formant-filtered ambient alien dialogue bursts for Mos Eisley & Tatooine zones. */
  public playAlienChatter(kind: AmbientVoiceKind, volume = 0.5) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    if (kind === 'astromech') {
      this.playDroidBeep(volume, false);
      return;
    }
    if (kind === 'protocol') {
      this.playDroidBeep(volume * 0.85, true);
      return;
    }
    const vol = Math.min(1, Math.max(0.04, volume));
    let cursor = this.ctx.currentTime;
    const syllables =
      kind === 'tusken'
        ? 2 + Math.floor(Math.random() * 2)
        : kind === 'jawa'
        ? 3 + Math.floor(Math.random() * 3)
        : 3 + Math.floor(Math.random() * 4);
    const baseFreq =
      kind === 'jawa'
        ? 430
        : kind === 'rodian'
        ? 280
        : kind === 'twilek'
        ? 235
        : kind === 'trandoshan'
        ? 86
        : kind === 'ithorian'
        ? 98
        : kind === 'tusken'
        ? 150
        : kind === 'bith'
        ? 265
        : 118; // huttese

    for (let i = 0; i < syllables; i++) {
      const dur = kind === 'tusken' ? 0.14 + Math.random() * 0.12 : kind === 'jawa' ? 0.065 + Math.random() * 0.05 : 0.075 + Math.random() * 0.09;
      const osc = this.ctx.createOscillator();
      const formant = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = kind === 'twilek' || kind === 'bith' ? 'triangle' : 'sawtooth';
      const p1 = baseFreq * (0.82 + Math.random() * 0.44);
      const p2 = kind === 'tusken' ? p1 * (Math.random() > 0.4 ? 1.38 : 0.68) : p1 * (0.78 + Math.random() * 0.48);
      osc.frequency.setValueAtTime(p1, cursor);
      osc.frequency.exponentialRampToValueAtTime(Math.max(45, p2), cursor + dur);

      formant.type = 'bandpass';
      const fCenter =
        kind === 'jawa'
          ? 1650 + Math.random() * 1100
          : kind === 'rodian'
          ? 1100 + Math.random() * 900
          : kind === 'ithorian'
          ? 340 + Math.random() * 320
          : kind === 'trandoshan'
          ? 420 + Math.random() * 480
          : kind === 'tusken'
          ? 680 + Math.random() * 820
          : 520 + Math.random() * 950;
      formant.frequency.setValueAtTime(fCenter, cursor);
      formant.Q.value = kind === 'ithorian' ? 4.2 : 3.1;

      const peak = (kind === 'trandoshan' || kind === 'huttese' ? 0.095 : 0.068) * vol;
      gain.gain.setValueAtTime(0.001, cursor);
      gain.gain.linearRampToValueAtTime(peak, cursor + dur * 0.22);
      gain.gain.exponentialRampToValueAtTime(0.001, cursor + dur);

      osc.connect(formant);
      formant.connect(gain);
      gain.connect(this.masterGain);
      osc.start(cursor);
      osc.stop(cursor + dur + 0.015);
      cursor += dur + (kind === 'tusken' ? 0.09 : 0.025 + Math.random() * 0.055);
    }
  }

  public playHolster(drawing: boolean) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    if (drawing) {
      osc.frequency.setValueAtTime(190, t);
      osc.frequency.exponentialRampToValueAtTime(640, t + 0.065);
    } else {
      osc.frequency.setValueAtTime(520, t);
      osc.frequency.exponentialRampToValueAtTime(150, t + 0.08);
    }
    gain.gain.setValueAtTime(0.11, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.095);
  }

  public playVentCool() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const dur = 0.28;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(2200, t);
    filt.frequency.exponentialRampToValueAtTime(750, t + dur);
    filt.Q.value = 1.4;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.16, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filt);
    filt.connect(gain);
    gain.connect(this.masterGain);
    src.start(t);
  }

  public playFootstep(surface: 'stone' | 'sand') {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(surface === 'stone' ? 145 : 92, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.055);
    gain.gain.setValueAtTime(surface === 'stone' ? 0.08 : 0.055, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.065);
  }

  public playHit() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.12);
    gain.gain.setValueAtTime(0.22, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.14);
  }

  public playBlip(pitch = 440) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(pitch + (Math.random() - 0.5) * 45, t);
    gain.gain.setValueAtTime(0.05, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.035);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.04);
  }

  public playDoorTransition() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(180, t);
    osc.frequency.exponentialRampToValueAtTime(75, t + 0.28);
    gain.gain.setValueAtTime(0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.32);
  }

  public playQuestFanfare() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    [440, 554.37, 659.25, 880].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + i * 0.08);
      gain.gain.setValueAtTime(0.14, t + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.08 + 0.28);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t + i * 0.08);
      osc.stop(t + i * 0.08 + 0.3);
    });
  }

  public dispose() {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

// ============================================================================
// 5. TERRAIN HEIGHT & COLLISION HELPERS
// ============================================================================

function getDesertHeight(x: number, z: number): number {
  // Keep expanded walled Mos Eisley city streets (x in [-92, 96], z in [-26, 108]) level at y = 0
  const plazaDistX = Math.max(0, Math.abs(x - 2) - 94);
  const plazaDistZ = Math.max(0, Math.abs(z - 41) - 67);
  const plazaDist = Math.hypot(plazaDistX, plazaDistZ);
  const blend = THREE.MathUtils.smoothstep(plazaDist, 0, 22);

  const dune1 = Math.sin(x * 0.075 + 0.6) * Math.cos(z * 0.068) * 2.4;
  const dune2 = Math.sin(x * 0.14 - z * 0.11) * 0.85;
  const ridge = Math.max(0, (Math.hypot(x - 2, z - 36) - 118) * 0.28);
  return Math.max(0, (dune1 + dune2 + 1.35) * blend + ridge);
}

function getLandingPadDeckHeight(x: number, z: number): number {
  // Docking Bay 7 pad centered at (26, -10), radius ~9.2m, deck y = 0.24m, West Blast Gate ramp x = 12..17.5, z = -13..-7
  const dx = x - 26;
  const dz = z + 10;
  if (Math.hypot(dx, dz) <= 9.2) return 0.24;
  if (x >= 12 && x <= 17.5 && z >= -13 && z <= -7) {
    return THREE.MathUtils.clamp((x - 12) / 5.5, 0, 1) * 0.24;
  }
  return -1;
}

function getSkyTerraceHeight(x: number, z: number): number {
  // Walkable West Bazaar Adobe Rooftop Terrace (x = -29.5..-18.3, z = -19.5..15.8) + Sandstone Stairway (x = -18.3..-13.5, z = 9.6..14.4)
  if (x <= -18.3 && x >= -29.5 && z >= -19.5 && z <= 15.8) {
    return 3.8;
  }
  if (x <= -13.5 && x >= -18.3 && z >= 9.6 && z <= 14.4) {
    return THREE.MathUtils.clamp((-13.5 - x) / 4.8, 0, 1) * 3.8;
  }
  return -1;
}

function getGroundHeight(zone: ZoneId, x: number, z: number): number {
  if (zone === 'cantina' || zone === 'casino') return 0;
  if (zone === 'jundland') return getJundlandHeight(x, z);
  if (zone === 'mos_espa') return getMosEspaHeight(x, z);
  const terraceY = getSkyTerraceHeight(x, z);
  if (terraceY >= 0) return terraceY;
  const padY = getLandingPadDeckHeight(x, z);
  const sandY = getDesertHeight(x, z);
  return padY >= 0 ? Math.max(padY, sandY) : sandY;
}

// Procedural FFXII/PS2 models imported from ./game/actors.ts and ./game/architecture.ts

// ============================================================================
// 7. MAIN APPLICATION COMPONENT
// ============================================================================

export default function App() {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<RetroAudioEngine | null>(null);
  const announcerRef = useRef<PodraceAnnouncer | null>(null);

  const [started, setStarted] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  });
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [menuTab, setMenuTab] = useState<'gear' | 'class' | 'multiplayer'>('gear');
  const [selectedClass, setSelectedClass] = useState<ClassId>(() => {
    try {
      const stored = localStorage.getItem('outer_rim_class_v1');
      if (isValidClassId(stored)) return stored;
    } catch {
      // ignore storage errors
    }
    return DEFAULT_CLASS_ID;
  });
  const selectedClassRef = useRef<ClassId>(selectedClass);
  const [playerName, setPlayerName] = useState<string>(() => {
    try {
      const stored = localStorage.getItem('outer_rim_player_name_v1');
      if (stored) return sanitizeDisplayName(stored);
    } catch {
      // ignore storage errors
    }
    return `Spacer-${Math.floor(100 + Math.random() * 899)}`;
  });
  const playerNameRef = useRef<string>(playerName);
  const initialInviteRoomRef = useRef<boolean>(
    typeof window !== 'undefined' &&
      Boolean(new URLSearchParams(window.location.search).get('room'))
  );
  const [roomCode, setRoomCode] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const fromUrl = new URLSearchParams(window.location.search).get('room');
      if (fromUrl && isValidRoomCode(fromUrl)) return normalizeRoomCode(fromUrl);
    }
    return generateRoomCode();
  });
  const roomCodeRef = useRef<string>(roomCode);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [mpStatus, setMpStatus] = useState<ConnectionStatus>('connecting');
  const [mpMode, setMpMode] = useState<MpHostMode>(() =>
    initialInviteRoomRef.current ? 'client' : 'host'
  );
  const [mpSelfId, setMpSelfId] = useState('');
  const [mpHostId, setMpHostId] = useState('');
  const [mpPlayers, setMpPlayers] = useState<RemotePlayerState[]>([]);
  const [mpFeedback, setMpFeedback] = useState<string | null>(null);
  const [partyId, setPartyId] = useState<string | null>(null);
  const [pendingPartyInvite, setPendingPartyInvite] = useState<{ fromId: string; fromName: string } | null>(null);
  const [droidPickerOpen, setDroidPickerOpen] = useState(false);
  const [fadeOpacity, setFadeOpacity] = useState(0);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [gamepadConnected, setGamepadConnected] = useState(false);
  const gamepadConnectedRef = useRef(false);
  const [isTouchDevice, setIsTouchDevice] = useState<boolean>(() =>
    typeof window !== 'undefined' &&
    (navigator.maxTouchPoints > 0 || window.matchMedia?.('(pointer: coarse)')?.matches)
  );
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>(() =>
    typeof window !== 'undefined'
      ? { w: window.innerWidth, h: window.innerHeight }
      : { w: 1280, h: 720 }
  );
  const [isPortrait, setIsPortrait] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : false
  );
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [wideLandscape, setWideLandscape] = useState<boolean>(false);
  const isHandheldWidescreen =
    !isPortrait &&
    (isTouchDevice ||
      gamepadConnected ||
      (viewportSize.w >= 680 && viewportSize.h <= 560));
  const isFullViewport = wideLandscape || isFullscreen || isHandheldWidescreen;
  const isCssRotatedLandscape = false;
  const cssRotatedRef = useRef(false);
  useEffect(() => {
    cssRotatedRef.current = false;
  }, []);
  const modalScrollTouch = useModalTouchScroll(false);
  const [touchEnabled, setTouchEnabled] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem('outer_rim_touch_v1');
      if (stored !== null) return stored === '1';
    } catch {
      // ignore storage errors
    }
    return typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
  });
  const [firstPerson, setFirstPerson] = useState<boolean>(() => {
    try {
      return localStorage.getItem('outer_rim_fpv_v1') === '1';
    } catch {
      return false;
    }
  });
  const firstPersonRef = useRef(firstPerson);
  const [touchKnob, setTouchKnob] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });
  const touchAnalogRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const stickPointerIdRef = useRef<number | null>(null);
  const stickCenterRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const [hud, setHud] = useState<HudSnapshot>({
    zone: 'cantina',
    zoneName: ZONES.cantina.name,
    classId: selectedClass,
    timeLabel: '5:18 PM',
    phaseLabel: 'DUSK',
    hp: PLAYER_CLASSES[selectedClass].baseMaxHp,
    maxHp: PLAYER_CLASSES[selectedClass].baseMaxHp,
    energy: PLAYER_CLASSES[selectedClass].baseMaxEnergy,
    maxEnergy: PLAYER_CLASSES[selectedClass].baseMaxEnergy,
    credits: 80 + PLAYER_CLASSES[selectedClass].starterCreditsBonus,
    questStage: 0,
    questTitle: 'Active Bounty',
    questText: QUESTS.bounty_coil.stages[0].label,
    questSubtext: null,
    questDist: 6,
    discoveredMosEspa: false,
    hasFreeTaxiPass: false,
    taxiFare: 15,
    droidQuestStage: 0,
    companionDroid: null,
    companionCooldown: 0,
    companionBuffSec: 0,
    bactaCount: 1,
    inventory: [
      { id: 'dl18_blaster', qty: 1 },
      { id: 'bacta_vial', qty: 1 },
    ],
    radarBlips: [],
    lockReticle: {
      visible: false,
      x: 50,
      y: 50,
      label: '',
      prompt: '',
      isHostile: false,
    },
    speechBubbles: [],
    podrace: null,
    spectator: {
      seated: false,
      seatLabel: '',
      camMode: 'stand',
      tracksideIdx: 0,
      followName: '',
    },
    toast: null,
  });

  const [dialogue, setDialogue] = useState<{
    npcId: string;
    speaker: string;
    title: string;
    nodeId: string;
    fullText: string;
    shownText: string;
    choices: DialogueNode['choices'];
  } | null>(null);

  const [taxiModalOpen, setTaxiModalOpen] = useState(false);
  const [bettingModalOpen, setBettingModalOpen] = useState(false);
  const [ticketModalOpen, setTicketModalOpen] = useState(false);
  const [sabaccModalOpen, setSabaccModalOpen] = useState(false);
  const [activeSabaccTableId, setActiveSabaccTableId] = useState<string>('sabacc_center');
  const [selectedRacerId, setSelectedRacerId] = useState<string>(PODRACER_ROSTER[0].id);
  const [wagerAmount, setWagerAmount] = useState<number>(25);
  const [vitalsOpen, setVitalsOpen] = useState(false);
  const [questOpen, setQuestOpen] = useState(false);
  const [radarOpen, setRadarOpen] = useState(false);
  const [standingsOpen, setStandingsOpen] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [quickBarOpen, setQuickBarOpen] = useState(false);
  const [spectatorBarOpen, setSpectatorBarOpen] = useState(false);

  // Mutable ref bridge between React HUD and Three.js loop
  const engineBridgeRef = useRef<{
    triggerAction?: (action: DialogueNode['choices'][number]['action'], nextNode?: string) => void;
    useBacta?: () => void;
    interact?: () => void;
    fire?: () => void;
    saveGame?: () => void;
    loadGame?: () => void;
    resetGame?: () => void;
    setPausedFlag?: (p: boolean) => void;
    setModalLockFlag?: (m: boolean) => void;
    setFirstPersonFlag?: (fp: boolean) => void;
    restoreFirstPersonPreference?: (fp: boolean) => void;
    takeTaxiTo?: (dest: 'spaceport' | 'jundland' | 'mos_espa') => void;
    placePodBet?: (racerId: string, amount: number) => void;
    startPodraceNow?: () => void;
    buySeatTicket?: (seatId: string) => void;
    setSpectatorCamMode?: (mode: SpectatorCamMode) => void;
    cycleTracksideCam?: () => void;
    adjustSpectatorZoom?: (deltaFov: number) => void;
    lookAtPodium?: () => void;
    standUpSeat?: () => void;
    applyCreditsDelta?: (delta: number) => void;
    setPlayerClass?: (classId: ClassId, silent?: boolean) => void;
    setPlayerDisplayName?: (name: string) => void;
    joinRoom?: (code: string) => void;
    createNewRoom?: () => void;
    hostCurrentRoom?: () => void;
    inviteToParty?: (targetId: string) => void;
    respondPartyInvite?: (fromId: string, accept: boolean) => void;
    leaveParty?: () => void;
    selectCompanionDroid?: (cfg: CompanionDroidConfig) => void;
    useCompanionPerk?: () => void;
    hasSave?: () => boolean;
  }>({});

  const startedRef = useRef(started);
  const pausedStateRef = useRef(paused);
  const hasDialogueRef = useRef(false);
  const menuTabRef = useRef(menuTab);
  useEffect(() => {
    startedRef.current = started;
  }, [started]);
  useEffect(() => {
    pausedStateRef.current = paused;
  }, [paused]);
  useEffect(() => {
    hasDialogueRef.current = Boolean(dialogue);
  }, [dialogue]);
  useEffect(() => {
    menuTabRef.current = menuTab;
  }, [menuTab]);

  const [hasSaveFile, setHasSaveFile] = useState<boolean>(() => {
    try {
      return Boolean(localStorage.getItem(SAVE_KEY));
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.body.dataset.state = !started ? 'title' : paused ? 'paused' : 'playing';
  }, [started, paused]);

  // Typewriter dialogue progression
  useEffect(() => {
    if (!dialogue) return;
    if (dialogue.shownText.length >= dialogue.fullText.length) return;
    const timer = window.setTimeout(() => {
      setDialogue((prev) => {
        if (!prev) return null;
        const nextLen = Math.min(prev.fullText.length, prev.shownText.length + 2);
        const npc = NPCS[prev.npcId];
        if (nextLen % 4 === 0) {
          audioRef.current?.playBlip(npc?.voicePitch ?? 440);
        }
        return { ...prev, shownText: prev.fullText.slice(0, nextLen) };
      });
    }, 22);
    return () => window.clearTimeout(timer);
  }, [dialogue]);

  // Sync paused and modal-lock state into engine loop
  useEffect(() => {
    engineBridgeRef.current.setPausedFlag?.(paused || Boolean(dialogue));
  }, [paused, dialogue]);

  useEffect(() => {
    engineBridgeRef.current.setModalLockFlag?.(
      taxiModalOpen || bettingModalOpen || ticketModalOpen || sabaccModalOpen || droidPickerOpen
    );
  }, [taxiModalOpen, bettingModalOpen, ticketModalOpen, sabaccModalOpen, droidPickerOpen]);

  const mutedRef = useRef(false);
  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      mutedRef.current = next;
      audioRef.current?.setMuted(next);
      if (next) announcerRef.current?.stop();
      return next;
    });
  }, []);

  const toggleTouchControls = useCallback(() => {
    setTouchEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('outer_rim_touch_v1', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      if (!next) {
        touchAnalogRef.current = { x: 0, y: 0 };
        setTouchKnob({ x: 0, y: 0, active: false });
      }
      return next;
    });
  }, []);

  const toggleFirstPerson = useCallback(() => {
    setFirstPerson((prev) => {
      const next = !prev;
      firstPersonRef.current = next;
      try {
        localStorage.setItem('outer_rim_fpv_v1', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      engineBridgeRef.current.setFirstPersonFlag?.(next);
      return next;
    });
  }, []);
  const toggleFirstPersonRef = useRef(toggleFirstPerson);
  useEffect(() => {
    toggleFirstPersonRef.current = toggleFirstPerson;
  }, [toggleFirstPerson]);

  const toggleFullscreenHorizontal = useCallback(async () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void>;
    };
    const fsElem = document.fullscreenElement || doc.webkitFullscreenElement;
    const currentlyActive = Boolean(fsElem) || wideLandscape;

    if (!currentlyActive) {
      const target = (viewportRef.current || document.documentElement) as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void>;
      };
      setWideLandscape(true);
      setQuickBarOpen(false);
      if (isTouchDevice) setTouchEnabled(true);
      try {
        if (target.requestFullscreen) {
          await target.requestFullscreen();
        } else if (target.webkitRequestFullscreen) {
          await target.webkitRequestFullscreen();
        }
        const orient = screen.orientation as ScreenOrientation & {
          lock?: (orientation: 'landscape' | 'landscape-primary') => Promise<void>;
        };
        if (orient?.lock) {
          await orient.lock('landscape').catch(() => orient.lock?.('landscape-primary').catch(() => undefined));
        }
      } catch {
        // Fullscreen not permitted in iframe sandbox
      }
      window.setTimeout(() => {
        setViewportSize({ w: window.innerWidth, h: window.innerHeight });
        setIsPortrait(window.innerHeight > window.innerWidth);
        window.dispatchEvent(new Event('resize'));
      }, 120);
    } else {
      setWideLandscape(false);
      if (fsElem) {
        try {
          if (document.exitFullscreen) await document.exitFullscreen();
          else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
          const orient = screen.orientation as ScreenOrientation & { unlock?: () => void };
          orient?.unlock?.();
        } catch {
          // ignore
        }
      }
      window.setTimeout(() => {
        setViewportSize({ w: window.innerWidth, h: window.innerHeight });
        setIsPortrait(window.innerHeight > window.innerWidth);
        window.dispatchEvent(new Event('resize'));
      }, 120);
    }
  }, [isTouchDevice, wideLandscape]);

  useEffect(() => {
    const onFsChange = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(document.fullscreenElement || doc.webkitFullscreenElement));
    };
    const onOrientResize = () => {
      setViewportSize({ w: window.innerWidth, h: window.innerHeight });
      setIsPortrait(window.innerHeight > window.innerWidth);
      if (navigator.maxTouchPoints > 0 || window.matchMedia?.('(pointer: coarse)')?.matches) {
        setIsTouchDevice(true);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    window.addEventListener('resize', onOrientResize);
    window.addEventListener('orientationchange', onOrientResize);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
      window.removeEventListener('resize', onOrientResize);
      window.removeEventListener('orientationchange', onOrientResize);
    };
  }, []);

  // ==========================================================================
  // THREE.JS DREAMCAST / PS2 GAME ENGINE (640x480 WebGLRenderTarget)
  // ==========================================================================
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const audio = new RetroAudioEngine();
    audioRef.current = audio;
    const announcer = new PodraceAnnouncer();
    announcerRef.current = announcer;

    // Modern PS2 HD Remaster ("4K 60") Native-Resolution Renderer
    // Avoid creating & losing a throwaway WebGL2 context (can blank Android Chrome/Firefox GPU drivers).
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'default',
        stencil: false,
        preserveDrawingBuffer: true,
        failIfMajorPerformanceCaveat: false,
      });
    } catch {
      renderer = new THREE.WebGLRenderer({
        antialias: false,
        failIfMajorPerformanceCaveat: false,
      });
    }
    const isSoftwareGl = (() => {
      try {
        const gl = renderer.getContext();
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param) || '');
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return false;
      }
    })();
    let contextLost = false;
    const onWebGlContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };
    const onWebGlContextRestored = () => {
      contextLost = false;
      if (renderer.shadowMap.enabled) {
        renderer.shadowMap.needsUpdate = true;
      }
      const w = Math.max(1, container.clientWidth || window.innerWidth || 640);
      const h = Math.max(1, container.clientHeight || window.innerHeight || 480);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    renderer.domElement.addEventListener('webglcontextlost', onWebGlContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', onWebGlContextRestored, false);

    const initW = Math.max(1, container.clientWidth || window.innerWidth || 1280);
    const initH = Math.max(1, container.clientHeight || window.innerHeight || 720);
    const initPerfTier = selectInitialPerfTier({
      isSoftwareGl,
      isTouchDevice: navigator.maxTouchPoints > 0 || window.matchMedia?.('(pointer: coarse)')?.matches,
      hardwareConcurrency: navigator.hardwareConcurrency,
    });
    const perfGovernor = createPerfGovernor(initPerfTier);
    let perfCfg = getPerfConfig(perfGovernor.tier);
    const nativeDpr = window.devicePixelRatio || 1;
    const applyRendererPixelRatio = (cap: number) => {
      const targetPr = isSoftwareGl ? 1 : Math.min(nativeDpr, cap);
      if (Math.abs(renderer.getPixelRatio() - targetPr) > 0.01) {
        renderer.setPixelRatio(targetPr);
      }
    };
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(nativeDpr, perfCfg.pixelRatioCap));
    renderer.setSize(initW, initH, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.imageRendering = 'auto';

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Secondary Offscreen Broadcast RenderTarget (crisp 512x384 PiP feed for Arena Jumbotrons & Seat Monitors)
    const broadcastRt = new THREE.WebGLRenderTarget(isSoftwareGl ? 256 : 512, isSoftwareGl ? 192 : 384, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      generateMipmaps: false,
      depthBuffer: true,
    });
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const tex = createProceduralTextures(isSoftwareGl ? Math.min(4, maxAniso) : maxAniso);

    // Main 3D Scene & Camera (near=0.35 / far=900 gives >4x higher depth precision -> eliminates z-fighting)
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(firstPersonRef.current ? 78 : 54, initW / Math.max(1, initH), 0.1, 900);
    scene.add(camera);
    const broadcastCam = new THREE.PerspectiveCamera(62, 4 / 3, 0.6, 800);
    scene.add(broadcastCam);

    // Global Dynamic Tatooine Twin-Sun Day/Night Sky Dome + Starfield (45-min full cycle)
    const dynamicSky = createDynamicSkyDome();
    scene.add(dynamicSky.group);
    const dayNight = createDayNightState();
    computeDayNightState(DEFAULT_DAY_TIME, dayNight);

    // Zone container groups
    const cantinaGroup = new THREE.Group();
    const spaceportGroup = new THREE.Group();
    scene.add(cantinaGroup);
    scene.add(spaceportGroup);

    const jundlandData = buildJundlandWastesGroup(tex);
    const jundlandGroup = jundlandData.group;
    scene.add(jundlandGroup);

    const mosEspaData = buildMosEspaArenaGroup(tex);
    const mosEspaGroup = mosEspaData.group;
    scene.add(mosEspaGroup);

    const casinoData = buildCasinoInteriorGroup(tex);
    const casinoGroup = casinoData.group;
    scene.add(casinoGroup);

    const podraceCtrl = new PodraceController(tex, broadcastRt.texture);
    mosEspaGroup.add(podraceCtrl.group);

    // Global Lighting Rig (Bright Tatooine desert sunlight + cool sky fill + crisp 2048px shadows)
    const hemiLight = new THREE.HemisphereLight(0xe8f6ff, 0xe6bd82, 1.32);
    scene.add(hemiLight);

    const fillLight = new THREE.DirectionalLight(0xcce8ff, 0.56);
    fillLight.position.set(-22, 18, 28);
    scene.add(fillLight);

    const shadowMapSize = isSoftwareGl ? 512 : perfCfg.tier === 'high' ? 1536 : 1024;
    const shadowHalfExtent = 46;
    const keySun = new THREE.DirectionalLight(0xfff8e6, 2.75);
    keySun.position.set(16, 36, 12);
    keySun.castShadow = !isSoftwareGl;
    keySun.shadow.mapSize.set(shadowMapSize, shadowMapSize);
    keySun.shadow.camera.near = 2;
    keySun.shadow.camera.far = 160;
    keySun.shadow.camera.left = -shadowHalfExtent;
    keySun.shadow.camera.right = shadowHalfExtent;
    keySun.shadow.camera.top = shadowHalfExtent;
    keySun.shadow.camera.bottom = -shadowHalfExtent;
    keySun.shadow.bias = -0.00025;
    keySun.shadow.normalBias = 0.04;
    scene.add(keySun);
    scene.add(keySun.target);

    // ------------------------------------------------------------------------
    // BUILD ZONE 1: CANTINA INTERIOR (FFXII GRAND SPICE LOUNGE & MEZZANINE)
    // ------------------------------------------------------------------------
    const cantinaCircles: CircleCollider[] = [];
    const cantinaBoxes: BoxCollider[] = [];
    const cantinaCitizens: CitizenActor[] = [];

    const wallMat = new THREE.MeshPhongMaterial({
      map: tex.stoneWallArcade,
      normalMap: tex.stoneWallNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      specularMap: tex.stoneWallSpecular,
      shininess: 18,
      specular: 0x6b5d4a,
      color: 0xc6b496,
      vertexColors: true,
    });
    const floorMat = new THREE.MeshPhongMaterial({
      map: tex.cantinaMosaic,
      normalMap: tex.cantinaMosaicNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      specularMap: tex.cantinaMosaicSpecular,
      shininess: 32,
      specular: 0x826c52,
      vertexColors: true,
    });
    const ceilingMat = new THREE.MeshLambertMaterial({ map: tex.ceilingPlaster, color: 0x6b5642 });
    const woodMetalMat = new THREE.MeshPhongMaterial({
      map: tex.metalPlating,
      normalMap: tex.metalPlatingNormal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      specularMap: tex.metalPlatingSpecular,
      color: 0x6b5640,
      shininess: 42,
    });
    const brassTrimMat = new THREE.MeshPhongMaterial({
      color: 0xcfa558,
      shininess: 85,
      specular: 0xffeec0,
    });
    const boothPadMat = new THREE.MeshPhongMaterial({
      color: 0x6b2f26,
      map: tex.clothFabric,
      normalMap: tex.clothNormal,
      normalScale: new THREE.Vector2(0.6, 0.6),
      shininess: 14,
    });
    const stainedWinMat = new THREE.MeshPhongMaterial({
      map: tex.stainedLatticeWindow,
      emissiveMap: tex.stainedLatticeEmissive,
      emissive: 0xffcf70,
      emissiveIntensity: 1.05,
      shininess: 42,
    });
    const bannerMat = new THREE.MeshLambertMaterial({
      map: tex.tapestryBanner,
      side: THREE.DoubleSide,
    });

    // Octagonal floor, inlaid medallion carpet & vaulted ceiling with baked AO
    const cFloorGeo = bakeGroundAO(
      new THREE.CylinderGeometry(15.2, 15.2, 0.2, 8).rotateY(Math.PI / 8),
      'cantina'
    );
    const cFloor = new THREE.Mesh(cFloorGeo, floorMat);
    cFloor.position.y = -0.1;
    cFloor.receiveShadow = true;
    cantinaGroup.add(cFloor);

    const floorCarpet = new THREE.Mesh(
      new THREE.CylinderGeometry(5.8, 5.8, 0.02, 24),
      new THREE.MeshPhongMaterial({
        map: tex.carpetMedallion,
        normalMap: tex.clothNormal,
        shininess: 12,
      })
    );
    floorCarpet.position.y = 0.008;
    floorCarpet.receiveShadow = true;
    cantinaGroup.add(floorCarpet);

    const cCeiling = new THREE.Mesh(new THREE.CylinderGeometry(15.2, 15.2, 0.4, 8), ceilingMat);
    cCeiling.position.y = 7.4;
    cCeiling.rotation.y = Math.PI / 8;
    cantinaGroup.add(cCeiling);

    // Vaulted ceiling cupola ring + 8 arched ceiling ribs meeting overhead
    const cupolaRing = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.16, 8, 24), brassTrimMat);
    cupolaRing.rotation.x = Math.PI / 2;
    cupolaRing.position.y = 6.9;
    cantinaGroup.add(cupolaRing);

    for (let i = 0; i < 8; i++) {
      const rAng = (i * Math.PI) / 4 + Math.PI / 8;
      const rib = new THREE.Mesh(
        bakeVerticalAO(new THREE.BoxGeometry(0.45, 0.48, 10.6), -0.24, 0.24, 0.58, 1.04),
        wallMat
      );
      rib.position.set(Math.sin(rAng) * 7.2, 6.75, Math.cos(rAng) * 7.2);
      rib.rotation.y = rAng;
      rib.rotation.x = 0.09;
      cantinaGroup.add(rib);
    }

    // 8 Octagonal Carved Travertine Walls + Glowing Stained-Glass Lattice Alcoves + Upper Mezzanine
    const wallRadius = 14.3;
    const wallWidth = 12.2;
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      const wx = Math.sin(ang) * wallRadius;
      const wz = Math.cos(ang) * wallRadius;
      const isExitWall = i === 4;
      if (!isExitWall) {
        const wGeo = bakeVerticalAO(new THREE.BoxGeometry(wallWidth, 7.4, 0.9), -3.7, 3.7, 0.52, 1.04);
        const wall = new THREE.Mesh(wGeo, wallMat);
        wall.position.set(wx, 3.7, wz);
        wall.rotation.y = ang;
        wall.receiveShadow = true;
        cantinaGroup.add(wall);

        // Glowing arched stained-glass windows + tapestry banners on walls
        const bayGroup = new THREE.Group();
        bayGroup.position.set(Math.sin(ang) * 13.78, 0, Math.cos(ang) * 13.78);
        bayGroup.rotation.y = ang + Math.PI;
        cantinaGroup.add(bayGroup);

        for (const sx of [-2.8, 2.8]) {
          const win = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 2.8), stainedWinMat);
          win.position.set(sx, 2.35, 0);
          bayGroup.add(win);

          const upperWin = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.1), stainedWinMat);
          upperWin.position.set(sx, 5.45, 0);
          bayGroup.add(upperWin);
        }
        const ban = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 2.5), bannerMat);
        ban.position.set(0, 5.2, 0.08);
        bayGroup.add(ban);
      } else {
        const lGeo = bakeVerticalAO(new THREE.BoxGeometry(4.4, 7.4, 0.9), -3.7, 3.7, 0.52, 1.04);
        const leftSeg = new THREE.Mesh(lGeo, wallMat);
        leftSeg.position.set(-4.0, 3.7, wz);
        cantinaGroup.add(leftSeg);

        const rightSeg = new THREE.Mesh(lGeo.clone(), wallMat);
        rightSeg.position.set(4.0, 3.7, wz);
        cantinaGroup.add(rightSeg);

        const lintel = new THREE.Mesh(
          bakeVerticalAO(new THREE.BoxGeometry(3.8, 3.5, 0.95), -1.75, 1.75, 0.72, 1.05),
          wallMat
        );
        lintel.position.set(0, 5.65, wz);
        cantinaGroup.add(lintel);

        const frameMat = new THREE.MeshPhongMaterial({ map: tex.metalPlating, color: 0x4b5563, shininess: 50 });
        const postL = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.9, 1.15), frameMat);
        postL.position.set(-1.85, 1.95, wz);
        cantinaGroup.add(postL);
        const postR = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.9, 1.15), frameMat);
        postR.position.set(1.85, 1.95, wz);
        cantinaGroup.add(postR);

        const portalGlow = new THREE.Mesh(
          new THREE.PlaneGeometry(3.4, 3.8),
          new THREE.MeshBasicMaterial({ color: 0xf5c878, transparent: true, opacity: 0.28, side: THREE.DoubleSide })
        );
        portalGlow.position.set(0, 1.9, wz - 0.15);
        cantinaGroup.add(portalGlow);

        const exitSign = new THREE.Mesh(
          new THREE.BoxGeometry(2.6, 0.75, 0.18),
          new THREE.MeshPhongMaterial({
            map: tex.aurebeshSignAmber,
            emissiveMap: tex.aurebeshSignAmber,
            emissive: 0xffaa44,
            emissiveIntensity: 1.05,
          })
        );
        exitSign.position.set(0, 4.45, wz + 0.56);
        cantinaGroup.add(exitSign);
      }

      // Carved corner columns + upper mezzanine balcony balustrades
      const pAng = ang + Math.PI / 8;
      const pillarGeo = bakeVerticalAO(new THREE.CylinderGeometry(0.58, 0.74, 7.4, 8), -3.7, 3.7, 0.5, 1.05);
      const pillar = new THREE.Mesh(pillarGeo, wallMat);
      pillar.position.set(Math.sin(pAng) * 12.6, 3.7, Math.cos(pAng) * 12.6);
      pillar.castShadow = true;
      cantinaGroup.add(pillar);

      if (!isExitWall) {
        const mez = new THREE.Mesh(
          bakeVerticalAO(new THREE.BoxGeometry(10.8, 0.35, 3.1), -0.17, 0.17, 0.65, 1.0),
          wallMat
        );
        mez.position.set(Math.sin(ang) * 12.4, 3.55, Math.cos(ang) * 12.4);
        mez.rotation.y = ang;
        cantinaGroup.add(mez);

        const bal = buildBalustradeRun(10.2, tex, 0xcab898);
        bal.scale.setScalar(0.82);
        bal.position.set(Math.sin(ang) * 11.0, 3.72, Math.cos(ang) * 11.0);
        bal.rotation.y = ang;
        cantinaGroup.add(bal);
      }
    }

    // Central Octagonal Bar
    const barCounter = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 2.8, 1.15, 8), woodMetalMat);
    barCounter.position.set(0, 0.58, 0);
    barCounter.castShadow = true;
    barCounter.receiveShadow = true;
    cantinaGroup.add(barCounter);

    const barTop = new THREE.Mesh(
      new THREE.CylinderGeometry(3.25, 3.25, 0.14, 8),
      new THREE.MeshPhongMaterial({ color: 0x3b2a20, shininess: 65, specular: 0x886644 })
    );
    barTop.position.set(0, 1.18, 0);
    cantinaGroup.add(barTop);

    const barGlowStrip = new THREE.Mesh(
      new THREE.CylinderGeometry(3.08, 3.08, 0.08, 8),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b })
    );
    barGlowStrip.position.set(0, 1.04, 0);
    cantinaGroup.add(barGlowStrip);

    // Ornate brass bar foot-rail & tiered illuminated liquor spire behind WA-7
    const footRail = new THREE.Mesh(new THREE.TorusGeometry(3.05, 0.045, 8, 24), brassTrimMat);
    footRail.rotation.x = Math.PI / 2;
    footRail.position.y = 0.24;
    cantinaGroup.add(footRail);

    const spireRack = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.2, 0.2, 8), brassTrimMat);
    spireRack.position.set(0, 1.32, 1.55);
    cantinaGroup.add(spireRack);

    // Glowing Corellian spice bottles clustered on the bar counter & rack
    [
      [-1.85, 1.65, 1.38, 0x38bdf8],
      [-1.62, 1.82, 1.38, 0xf59e0b],
      [1.75, 1.72, 1.38, 0xec4899],
      [1.98, 1.5, 1.38, 0x34d399],
      [-2.1, -0.95, 1.38, 0xfbbf24],
      [-0.45, 1.55, 1.58, 0x38bdf8],
      [0.0, 1.65, 1.58, 0xfbbf24],
      [0.45, 1.55, 1.58, 0xf43f5e],
    ].forEach(([bx, bz, by, col]) => {
      const bottle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.075, 0.28, 8),
        new THREE.MeshPhongMaterial({ color: col, emissive: col, emissiveIntensity: 0.72, shininess: 95 })
      );
      bottle.position.set(bx, by, bz);
      cantinaGroup.add(bottle);
    });

    // Bar stools
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.35;
      if (Math.sin(a) < -0.75) continue;
      const sx = Math.cos(a) * 3.85;
      const sz = Math.sin(a) * 3.85;
      const stoolPole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 0.68, 6), woodMetalMat);
      stoolPole.position.set(sx, 0.34, sz);
      cantinaGroup.add(stoolPole);
      const stoolTop = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.1, 8), boothPadMat);
      stoolTop.position.set(sx, 0.72, sz);
      cantinaGroup.add(stoolTop);
    }
    cantinaCircles.push({ x: 0, z: 0, r: 3.45 });

    // Spinning Ceiling Fan + Hanging Lantern
    const fanHub = new THREE.Group();
    fanHub.position.set(0, 5.75, 0);
    cantinaGroup.add(fanHub);

    const fanCore = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.35, 0.55, 8), woodMetalMat);
    fanHub.add(fanCore);

    const fanBlades = new THREE.Group();
    fanHub.add(fanBlades);
    for (let i = 0; i < 4; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.06, 0.42), woodMetalMat);
      blade.position.set(Math.cos((i * Math.PI) / 2) * 1.9, -0.05, Math.sin((i * Math.PI) / 2) * 1.9);
      blade.rotation.y = -(i * Math.PI) / 2;
      blade.rotation.x = 0.22;
      fanBlades.add(blade);
    }

    // Hanging Lantern over bar + PS2 additive halo & volumetric light beam
    const lanternMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.48, 0.45, 6),
      new THREE.MeshBasicMaterial({ color: 0xffd27d })
    );
    lanternMesh.position.set(0, 3.6, 0);
    cantinaGroup.add(lanternMesh);

    const lanternHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: tex.blasterGlow,
        color: 0xffb347,
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    lanternHalo.scale.setScalar(2.6);
    lanternHalo.position.set(0, 3.55, 0);
    cantinaGroup.add(lanternHalo);

    const barBeam = new THREE.Mesh(
      new THREE.ConeGeometry(3.1, 3.6, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xffb347,
        transparent: true,
        opacity: 0.065,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    barBeam.position.set(0, 1.8, 0);
    cantinaGroup.add(barBeam);

    const barLanternLight = new THREE.PointLight(0xffaa44, 18, 22, 1.5);
    barLanternLight.position.set(0, 3.4, 0);
    cantinaGroup.add(barLanternLight);

    // Floating golden cantina dust motes
    const cantinaMoteCount = 56;
    const cantinaMotePos = new Float32Array(cantinaMoteCount * 3);
    for (let i = 0; i < cantinaMoteCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 1.2 + Math.random() * 11.5;
      cantinaMotePos[i * 3] = Math.cos(a) * r;
      cantinaMotePos[i * 3 + 1] = 0.6 + Math.random() * 4.4;
      cantinaMotePos[i * 3 + 2] = Math.sin(a) * r;
    }
    const cantinaMoteGeo = new THREE.BufferGeometry();
    cantinaMoteGeo.setAttribute('position', new THREE.BufferAttribute(cantinaMotePos, 3));
    const cantinaMotes = new THREE.Points(
      cantinaMoteGeo,
      new THREE.PointsMaterial({
        map: tex.blasterGlow,
        color: 0xffcf78,
        size: 0.24,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    cantinaGroup.add(cantinaMotes);

    // 4 Cantina Booths + Table Lantern PointLights
    const boothCoords: [number, number, number][] = [
      [-8.5, -4.6, 0.4],
      [-8.5, 4.6, -0.4],
      [8.5, 4.6, Math.PI + 0.4],
      [5.5, -9.2, 0],
    ];
    boothCoords.forEach(([bx, bz, rot], idx) => {
      const booth = new THREE.Group();
      booth.position.set(bx, 0, bz);
      booth.rotation.y = rot;
      cantinaGroup.add(booth);

      const table = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.85, 0.85, 8), woodMetalMat);
      table.position.y = 0.43;
      table.castShadow = true;
      booth.add(table);

      const seat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.9, 0.85), boothPadMat);
      seat.position.set(0, 0.45, -1.45);
      seat.castShadow = true;
      booth.add(seat);

      const lamp = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.16, 0.32, 6),
        new THREE.MeshBasicMaterial({ color: 0xffb347 })
      );
      lamp.position.y = 1.02;
      booth.add(lamp);

      const lampHalo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: tex.blasterGlow,
          color: 0xffaa44,
          transparent: true,
          opacity: 0.45,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      lampHalo.scale.setScalar(0.85);
      lampHalo.position.y = 1.08;
      booth.add(lampHalo);

      if (idx < 2) {
        const bLight = new THREE.PointLight(0xff9f40, 9, 12, 1.6);
        bLight.position.set(bx, 1.35, bz);
        cantinaGroup.add(bLight);
      }

      cantinaCircles.push({ x: bx, z: bz, r: 1.4 });
    });

    // Glowing Aurebesh Neon Signs on side walls
    const cyanSign = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 1.4, 0.18),
      new THREE.MeshPhongMaterial({
        map: tex.aurebeshSignCyan,
        emissiveMap: tex.aurebeshSignCyan,
        emissive: 0x38bdf8,
        emissiveIntensity: 1.15,
      })
    );
    cyanSign.position.set(-13.6, 3.6, 0);
    cyanSign.rotation.y = Math.PI / 2;
    cantinaGroup.add(cyanSign);

    const cyanSignLight = new THREE.PointLight(0x38bdf8, 10, 14, 1.6);
    cyanSignLight.position.set(-12.2, 3.5, 0);
    cantinaGroup.add(cyanSignLight);

    const amberSign = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 1.4, 0.18),
      new THREE.MeshPhongMaterial({
        map: tex.aurebeshSignAmber,
        emissiveMap: tex.aurebeshSignAmber,
        emissive: 0xf97316,
        emissiveIntensity: 1.15,
      })
    );
    amberSign.position.set(13.6, 3.6, 0);
    amberSign.rotation.y = -Math.PI / 2;
    cantinaGroup.add(amberSign);

    const amberSignLight = new THREE.PointLight(0xf97316, 10, 14, 1.6);
    amberSignLight.position.set(12.2, 3.5, 0);
    cantinaGroup.add(amberSignLight);

    // Glowing Holo-Console
    const holoGroup = new THREE.Group();
    holoGroup.position.set(NPCS.holo_console.pos[0], 0, NPCS.holo_console.pos[2]);
    holoGroup.rotation.y = NPCS.holo_console.yaw;
    cantinaGroup.add(holoGroup);

    const holoBase = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.85, 1.05, 6), woodMetalMat);
    holoBase.position.y = 0.52;
    holoBase.castShadow = true;
    holoGroup.add(holoBase);

    const holoDeck = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.14, 0.65),
      new THREE.MeshBasicMaterial({ map: tex.holoScreen })
    );
    holoDeck.position.set(0, 1.1, 0.1);
    holoDeck.rotation.x = 0.35;
    holoGroup.add(holoDeck);

    const holoPyramid = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.36, 0),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true })
    );
    holoPyramid.position.set(0, 1.75, 0);
    holoGroup.add(holoPyramid);

    const holoLight = new THREE.PointLight(0x22d3ee, 11, 12, 1.6);
    holoLight.position.set(NPCS.holo_console.pos[0], 1.9, NPCS.holo_console.pos[2]);
    cantinaGroup.add(holoLight);
    cantinaCircles.push({ x: NPCS.holo_console.pos[0], z: NPCS.holo_console.pos[2], r: 1.05 });

    // Cantina NPCs
    const bartenderRig = buildBartenderDroid(tex);
    bartenderRig.group.position.set(...NPCS.bartender_droid.pos);
    cantinaGroup.add(bartenderRig.group);

    const hunterRig = buildHoodedHunter(tex);
    hunterRig.group.position.set(...NPCS.hooded_hunter.pos);
    hunterRig.group.rotation.y = NPCS.hooded_hunter.yaw;
    cantinaGroup.add(hunterRig.group);
    cantinaCircles.push({ x: NPCS.hooded_hunter.pos[0], z: NPCS.hooded_hunter.pos[2], r: 0.65 });

    // Lively Cantina Patrons (FFXII human anatomy + dresses/tunics)
    const cantinaPatronDefs: {
      variant: 'lady_teal' | 'lady_olive' | 'merchant_sand' | 'noble_teal';
      x: number;
      z: number;
      yaw: number;
      patrol: number;
    }[] = [
      { variant: 'lady_teal', x: -4.2, z: 3.4, yaw: 0.65, patrol: 1.1 },
      { variant: 'merchant_sand', x: 4.5, z: 2.2, yaw: -1.1, patrol: 0.8 },
      { variant: 'noble_teal', x: -5.2, z: -5.8, yaw: 0.4, patrol: 0.0 },
    ];
    cantinaPatronDefs.forEach((p, idx) => {
      const c = buildCitizenNPC(tex, p.variant);
      c.group.position.set(p.x, 0, p.z);
      c.group.rotation.y = p.yaw;
      cantinaGroup.add(c.group);
      cantinaCircles.push({ x: p.x, z: p.z, r: 0.55 });
      cantinaCitizens.push({
        ...c,
        homeX: p.x,
        homeZ: p.z,
        patrolRadius: p.patrol,
        angle: idx * 2.1,
        speed: p.patrol > 0 ? 0.45 : 0,
        hasParasol: false,
      });
    });

    // ------------------------------------------------------------------------
    // BUILD ZONE 2: MOS EISLEY MULTI-SECTOR SPACEPORT CITY & OUTER RIM DUNES
    // ------------------------------------------------------------------------
    const spaceCircles: CircleCollider[] = [];
    const spaceBoxes: BoxCollider[] = [];
    const spaceCitizens: CitizenActor[] = [];
    const zoneDroids: Record<ZoneId, AnimatedDroid[]> = {
      cantina: [],
      spaceport: [],
      casino: [],
      mos_espa: [],
      jundland: [],
    };
    const zoneAliens: Record<ZoneId, AnimatedAlien[]> = {
      cantina: [],
      spaceport: [],
      casino: [],
      mos_espa: [],
      jundland: [],
    };

    // Continuous 340x340 displaced Tatooine desert terrain centered at (2, 0, 26)
    const terrainGeo = new THREE.PlaneGeometry(340, 340, 96, 96);
    terrainGeo.rotateX(-Math.PI / 2);
    const tPos = terrainGeo.attributes.position;
    for (let i = 0; i < tPos.count; i++) {
      const vx = tPos.getX(i) + 2;
      const vz = tPos.getZ(i) + 26;
      tPos.setX(i, vx);
      tPos.setZ(i, vz);
      tPos.setY(i, getDesertHeight(vx, vz));
    }
    terrainGeo.computeVertexNormals();
    bakeGroundAO(terrainGeo, 'spaceport');
    const terrainMat = new THREE.MeshPhongMaterial({
      map: tex.desertSand,
      normalMap: tex.desertSandNormal,
      normalScale: new THREE.Vector2(0.78, 0.78),
      color: 0xe0c191,
      shininess: 8,
      specular: 0x6b5034,
      vertexColors: true,
    });
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    spaceportGroup.add(terrainMesh);

    // Unified city foundation slab is built inside buildMosEisleyExpansion() (zero z-fighting)
    const plazaMat = new THREE.MeshPhongMaterial({
      map: tex.cobblestonePaving,
      normalMap: tex.cobblestoneNormal,
      normalScale: new THREE.Vector2(0.92, 0.92),
      specularMap: tex.cobblestoneSpecular,
      shininess: 22,
      specular: 0x7d684c,
      vertexColors: true,
    });

    // SECTOR 1: CENTRAL STARPORT PLAZA — Iconic Dowager Queen Moisture Condenser Spire Monument
    const dowagerSpire = buildDowagerSpire(tex);
    dowagerSpire.position.set(0, 0.04, -3.5);
    spaceportGroup.add(dowagerSpire);
    spaceCircles.push({ x: 0, z: -3.5, r: 3.45 });

    // Street Utility GNK Power Droids ("Gonk" droids) stationed around plaza conduits
    [
      { x: 5.4, z: 1.8, yaw: -0.6 },
      { x: -5.0, z: -14.2, yaw: 0.45 },
      { x: 14.2, z: -14.5, yaw: -1.1 },
    ].forEach((gPos) => {
      const gonk = buildGonkDroid(tex);
      gonk.position.set(gPos.x, 0.05, gPos.z);
      gonk.rotation.y = gPos.yaw;
      spaceportGroup.add(gonk);
      spaceCircles.push({ x: gPos.x, z: gPos.z, r: 0.6 });
    });

    // SECTOR 2: NORTH CITY WALL & TWIN-PYLON DUNE GATE (separating Mos Eisley streets from Dune Sea)
    const northGate = buildMosEisleyGateArch(tex);
    northGate.position.set(0, 0, -24.0);
    spaceportGroup.add(northGate);
    // Flanking gate wall colliders matched 1:1 to buildMosEisleyGateArch (outer walls seamlessly continue at ±20.2)
    spaceBoxes.push({ minX: -20.2, maxX: -3.9, minZ: -25.4, maxZ: -22.6 });
    spaceBoxes.push({ minX: 3.9, maxX: 20.2, minZ: -25.4, maxZ: -22.6 });

    // SECTOR 3: WEST BAZAAR & ROOFTOP ADOBE TERRACE
    const upperTerrace = new THREE.Mesh(
      bakeVerticalAO(new THREE.BoxGeometry(12, 3.8, 36), -1.9, 1.9, 0.54, 1.02),
      wallMat
    );
    upperTerrace.position.set(-24.3, 1.9, -2.0);
    upperTerrace.receiveShadow = true;
    spaceportGroup.add(upperTerrace);

    const terraceDeck = new THREE.Mesh(
      bakeGroundAO(new THREE.BoxGeometry(12, 0.14, 36, 4, 1, 8), 'spaceport'),
      plazaMat
    );
    terraceDeck.position.set(-24.3, 3.81, -2.0);
    terraceDeck.receiveShadow = true;
    spaceportGroup.add(terraceDeck);

    // Sandstone Staircase ascending cleanly onto the West Bazaar Rooftop Terrace (low end at x=-13.5, top step y=3.8 flush at x=-18.3)
    const skyStairs = buildStoneStaircase(4.6, 3.8, 4.8, 11, tex);
    skyStairs.rotation.y = -Math.PI / 2;
    skyStairs.position.set(-15.9, 0.0, 12.0);
    spaceportGroup.add(skyStairs);

    // Complete Adobe Parapets enclosing all walkable terrace edges (leaving ONLY stair landing z = 9.6..14.4 open)
    const terraceBalMain = buildBalustradeRun(29.2, tex, 0xd8be96);
    terraceBalMain.rotation.y = Math.PI / 2;
    terraceBalMain.position.set(-18.55, 3.85, -5.2);
    spaceportGroup.add(terraceBalMain);
    spaceBoxes.push({ minX: -19.0, maxX: -18.1, minZ: -19.8, maxZ: 9.4 });

    // South stair-landing corner cap
    const terraceBalEastCap = buildBalustradeRun(1.6, tex, 0xd8be96);
    terraceBalEastCap.rotation.y = Math.PI / 2;
    terraceBalEastCap.position.set(-18.55, 3.85, 15.2);
    spaceportGroup.add(terraceBalEastCap);

    // North & South terrace end parapets
    const terraceBalNorth = buildBalustradeRun(12.0, tex, 0xd8be96);
    terraceBalNorth.position.set(-24.3, 3.85, -19.75);
    spaceportGroup.add(terraceBalNorth);

    const terraceBalSouth = buildBalustradeRun(12.0, tex, 0xd8be96);
    terraceBalSouth.position.set(-24.3, 3.85, 15.75);
    spaceportGroup.add(terraceBalSouth);

    // Ground-level bazaar lane curb parapet (leaves clean south entry open to the staircase)
    const balWestCurb = buildBalustradeRun(21.0, tex, 0xd2b58b);
    balWestCurb.rotation.y = Math.PI / 2;
    balWestCurb.position.set(-14.2, 0.05, -4.5);
    spaceportGroup.add(balWestCurb);
    spaceBoxes.push({ minX: -14.7, maxX: -13.7, minZ: -15.5, maxZ: 6.4 });

    // Desert Scrub-Vines tucked against shady terrace overhangs
    for (const vz of [-14.5, -2.5]) {
      const vine = buildHangingVines(4.2, 2.2, tex);
      vine.rotation.y = Math.PI / 2;
      vine.position.set(-18.38, 2.65, vz);
      spaceportGroup.add(vine);
    }

    // Overhead Striped Bazaar Sun-Canopy Tarps shading Market Row
    [
      { x: -10.8, y: 4.5, z: -4.6, w: 6.2, l: 7.4, tint: 0xd9b38c },
      { x: -10.8, y: 4.5, z: -14.0, w: 6.2, l: 6.8, tint: 0xc99c72 },
    ].forEach((can) => {
      const canopy = buildStreetCanopy(can.w, can.l, tex, can.tint, can.y);
      canopy.position.set(can.x, can.y, can.z);
      spaceportGroup.add(canopy);
    });

    // 360° Mos Eisley Skyline + Cruising Skyhoppers (dynamic twin-sun day/night sky dome is global)
    const skyline = buildSkylineBackdrop(tex);
    spaceportGroup.add(skyline);

    const skySkiffs: { group: THREE.Group; baseZ: number; baseY: number; speed: number; dir: number }[] = [
      { group: buildSkySkiff(tex), baseZ: -58, baseY: 24, speed: 3.6, dir: 1 },
      { group: buildSkySkiff(tex), baseZ: -84, baseY: 31, speed: 2.8, dir: -1 },
      { group: buildSkySkiff(tex), baseZ: -44, baseY: 28, speed: 4.4, dir: 1 },
    ];
    skySkiffs.forEach((sk, i) => {
      sk.group.position.set(-45 + i * 38, sk.baseY, sk.baseZ);
      sk.group.rotation.y = sk.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      spaceportGroup.add(sk.group);
    });

    // Drifting desert heat-haze dust motes
    const desertMoteCount = 68;
    const desertMotePos = new Float32Array(desertMoteCount * 3);
    for (let i = 0; i < desertMoteCount; i++) {
      desertMotePos[i * 3] = (Math.random() - 0.5) * 78;
      desertMotePos[i * 3 + 1] = 0.7 + Math.random() * 6.5;
      desertMotePos[i * 3 + 2] = -54 + Math.random() * 76;
    }
    const desertMoteGeo = new THREE.BufferGeometry();
    desertMoteGeo.setAttribute('position', new THREE.BufferAttribute(desertMotePos, 3));
    const desertMotes = new THREE.Points(
      desertMoteGeo,
      new THREE.PointsMaterial({
        map: tex.blasterGlow,
        color: 0xffe4a8,
        size: 0.32,
        transparent: true,
        opacity: 0.38,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    spaceportGroup.add(desertMotes);

    // SECTOR 4: CANTINA QUARTER — Domed Chalmun's Cantina Exterior at (0, 0, 20.5)
    const extCantina = new THREE.Group();
    extCantina.position.set(0, 0, 20.5);
    spaceportGroup.add(extCantina);

    const extMain = new THREE.Mesh(
      bakeVerticalAO(new THREE.CylinderGeometry(8.5, 9.4, 6.4, 12), -3.2, 3.2, 0.55, 1.05),
      wallMat
    );
    extMain.position.y = 3.2;
    extMain.castShadow = true;
    extMain.receiveShadow = true;
    extCantina.add(extMain);

    const extDome = new THREE.Mesh(
      bakeVerticalAO(new THREE.SphereGeometry(8.0, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.54), 0, 8.0, 0.75, 1.05),
      wallMat
    );
    extDome.scale.set(1, 0.85, 1);
    extDome.position.y = 6.2;
    extCantina.add(extDome);

    const extArch = new THREE.Mesh(
      bakeVerticalAO(new THREE.BoxGeometry(4.8, 4.6, 2.4), -2.3, 2.3, 0.55, 1.05),
      wallMat
    );
    extArch.position.set(0, 2.3, -7.8);
    extCantina.add(extArch);

    const extDoorDark = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 3.4),
      new THREE.MeshBasicMaterial({ color: 0x160f0a })
    );
    extDoorDark.position.set(0, 1.7, -9.02);
    extDoorDark.rotation.y = Math.PI;
    extCantina.add(extDoorDark);

    for (const sx of [-4.4, 4.4]) {
      const extWin = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.4), stainedWinMat);
      extWin.position.set(sx, 2.3, -7.7);
      extWin.rotation.y = Math.PI;
      extCantina.add(extWin);
    }

    const extSign = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 1.1, 0.2),
      new THREE.MeshPhongMaterial({
        map: tex.aurebeshSignAmber,
        emissiveMap: tex.aurebeshSignAmber,
        emissive: 0xffaa44,
        emissiveIntensity: 1.05,
      })
    );
    extSign.position.set(0, 4.2, -9.08);
    extSign.rotation.y = Math.PI;
    extCantina.add(extSign);

    const extBeaconLight = new THREE.PointLight(0xffcb78, 12, 18, 1.6);
    extBeaconLight.position.set(0, 4.0, 10.6);
    spaceportGroup.add(extBeaconLight);
    spaceCircles.push({ x: 0, z: 20.5, r: 9.2 });

    // Multi-Sector Mos Eisley Domed Mud-Plaster Compounds (shifted west for wide rooftop walkway & clear West Cantina Lane!)
    const arcadeSpecs = [
      { x: -26.0, y: 3.8, z: 8.5, w: 7.8, h: 7.4, d: 10.5, tint: 0xdcc298, domes: 2, banners: true },
      { x: -26.0, y: 3.8, z: -10.5, w: 8.2, h: 8.6, d: 11.5, tint: 0xd2b58b, domes: 2, banners: true },
      { x: -35.8, y: 0.0, z: 10.5, w: 9.5, h: 9.8, d: 12.0, tint: 0xcfae84, domes: 1, banners: false },
      { x: -35.8, y: 0.0, z: -10.0, w: 10.0, h: 10.5, d: 13.0, tint: 0xd6ba92, domes: 2, banners: true },
      { x: -23.8, y: 0.0, z: 22.8, w: 9.6, h: 7.2, d: 8.8, tint: 0xd1b389, domes: 1, banners: false },
    ];
    arcadeSpecs.forEach((b) => {
      const bGroup = buildArcadeBuilding(b.w, b.h, b.d, tex, {
        wallTint: b.tint,
        hasBanners: b.banners,
        domeCount: b.domes,
      });
      bGroup.position.set(b.x, b.y, b.z);
      spaceportGroup.add(bGroup);
      spaceBoxes.push({
        minX: b.x - b.w / 2 - 0.5,
        maxX: b.x + b.w / 2 + 0.5,
        minZ: b.z - b.d / 2 - 0.5,
        maxZ: b.z + b.d / 2 + 0.5,
      });
    });

    // Arid Desert Scrub Palms & Planters
    const treeSpots: [number, number, number, number][] = [
      [-20.6, 3.8, 15.0, 0.95],
      [-20.8, 3.8, -1.8, 1.05],
      [16.8, 0.0, 11.0, 0.96],
      [-17.2, 0.0, 17.6, 0.9],
      [19.2, 0.0, -24.8, 1.05],
    ];
    treeSpots.forEach(([tx, ty, tz, sc]) => {
      const tree = buildFoliageTree(sc, tex);
      tree.position.set(tx, ty, tz);
      spaceportGroup.add(tree);
      if (ty < 1) {
        spaceCircles.push({ x: tx, z: tz, r: 0.75 });
      }
    });

    // Mos Eisley Iron-Pole Street Lanterns lining Central Plaza & Bazaar
    [
      [-5.8, 0, 6.4],
      [5.8, 0, 6.4],
      [-5.8, 0, -9.2],
      [5.8, 0, -9.2],
      [-4.6, 0, -20.8],
      [4.6, 0, -20.8],
      [-19.5, 3.8, 8.6],
      [-19.5, 3.8, -1.2],
    ].forEach(([lx, ly, lz]) => {
      const lamp = buildOrnateStreetlamp(tex);
      lamp.position.set(lx, ly, lz);
      spaceportGroup.add(lamp);
      if (ly < 1) spaceCircles.push({ x: lx, z: lz, r: 0.45 });
    });

    // Bustling Mos Eisley Bazaar Market Stalls with striped canopies & glowing spice jars
    [
      { x: -11.4, z: -13.8, yaw: Math.PI * 0.46, col: 0xa64b2a },
      { x: -11.4, z: -2.2, yaw: Math.PI * 0.52, col: 0xc27d38 },
      { x: -17.6, z: 16.0, yaw: Math.PI * 0.58, col: 0x3b635c },
      { x: 9.8, z: 4.0, yaw: -Math.PI * 0.52, col: 0x9c5530 },
      { x: 8.6, z: 10.0, yaw: -Math.PI * 0.45, col: 0x7a482c },
    ].forEach((s) => {
      const stall = buildMarketStall(tex, s.col);
      stall.position.set(s.x, 0, s.z);
      stall.rotation.y = s.yaw;
      spaceportGroup.add(stall);
      spaceCircles.push({ x: s.x, z: s.z, r: 1.5 });
    });

    // Bustling Mos Eisley Citizens & Merchants
    const plazaCitizenDefs: {
      variant: 'lady_teal' | 'lady_olive' | 'merchant_sand' | 'noble_teal';
      x: number;
      y: number;
      z: number;
      yaw: number;
      patrol: number;
    }[] = [
      { variant: 'lady_teal', x: -3.2, y: 0, z: 4.8, yaw: 2.2, patrol: 1.5 },
      { variant: 'lady_olive', x: -4.8, y: 0, z: 6.2, yaw: 2.5, patrol: 0.0 },
      { variant: 'merchant_sand', x: 5.5, y: 0, z: -2.2, yaw: -1.2, patrol: 1.3 },
      { variant: 'noble_teal', x: -3.6, y: 0, z: -11.4, yaw: 0.7, patrol: 1.3 },
      { variant: 'merchant_sand', x: 7.4, y: 0, z: -14.2, yaw: -0.5, patrol: 1.4 },
      { variant: 'lady_teal', x: -7.5, y: 0, z: -18.5, yaw: 1.1, patrol: 1.2 },
      { variant: 'noble_teal', x: -19.6, y: 3.8, z: 0.5, yaw: Math.PI * 0.5, patrol: 0.0 },
    ];
    plazaCitizenDefs.forEach((p, idx) => {
      const c = buildCitizenNPC(tex, p.variant);
      c.group.position.set(p.x, p.y, p.z);
      c.group.rotation.y = p.yaw;
      spaceportGroup.add(c.group);
      spaceCitizens.push({
        ...c,
        homeX: p.x,
        homeZ: p.z,
        patrolRadius: p.patrol,
        angle: idx * 1.4,
        speed: p.patrol > 0 ? 0.55 : 0,
        hasParasol: p.variant === 'lady_olive',
      });
    });

    // SECTOR 5: EAST DOCKING BAY 7 CIRCULAR PIT & FREIGHTER PAD (center x = 26, z = -10, radius = 13.5)
    const dockingBayRing = buildDockingBayRing(13.5, tex);
    dockingBayRing.position.set(26, 0, -10);
    spaceportGroup.add(dockingBayRing);
    // West Blast Gate Pylon Tower colliders (flanking open blast doorway at z = -13..-7)
    spaceBoxes.push({ minX: 11.4, maxX: 14.4, minZ: -14.5, maxZ: -12.5 });
    spaceBoxes.push({ minX: 11.4, maxX: 14.4, minZ: -7.5, maxZ: -5.5 });

    const padDeck = new THREE.Mesh(
      new THREE.CylinderGeometry(9.2, 9.6, 0.24, 16),
      new THREE.MeshPhongMaterial({
        map: tex.metalPlating,
        normalMap: tex.metalPlatingNormal,
        specularMap: tex.metalPlatingSpecular,
        color: 0x62686e,
        shininess: 38,
      })
    );
    padDeck.position.set(26, 0.12, -10);
    padDeck.receiveShadow = true;
    spaceportGroup.add(padDeck);

    const padRamp = new THREE.Mesh(
      new THREE.BoxGeometry(5.5, 0.24, 5.8),
      new THREE.MeshPhongMaterial({ map: tex.metalPlating, color: 0x565b61, shininess: 32 })
    );
    padRamp.position.set(14.8, 0.04, -10);
    padRamp.rotation.z = 0.045;
    padRamp.receiveShadow = true;
    spaceportGroup.add(padRamp);

    const shuttle = buildShuttleModel(tex);
    shuttle.position.set(26.5, 0.24, -10.2);
    shuttle.rotation.y = -Math.PI * 0.25;
    spaceportGroup.add(shuttle);
    spaceCircles.push({ x: 26.5, z: -10.2, r: 4.3 });

    const shuttleThrusterLight = new THREE.PointLight(0x38bdf8, 16, 20, 1.5);
    shuttleThrusterLight.position.set(29.2, 2.2, -13.2);
    spaceportGroup.add(shuttleThrusterLight);

    // Parked Cargo Landspeeder outside Cantina / Central Plaza
    const speeder = buildSpeederModel(tex);
    speeder.position.set(-8.2, 0, 3.8);
    speeder.rotation.y = Math.PI * 0.72;
    spaceportGroup.add(speeder);
    spaceCircles.push({ x: -8.2, z: 3.8, r: 2.1 });

    const speederLight = new THREE.PointLight(0xfb923c, 9, 11, 1.6);
    speederLight.position.set(-9.5, 1.0, 5.2);
    spaceportGroup.add(speederLight);

    // City Gate Speeder Taxi Stand & Gate Archway slightly inside outer East Spaceport edge
    const spaceportTaxiStand = buildTaxiStand(tex, { withArchway: true, beaconHex: 0x38bdf8 });
    spaceportTaxiStand.position.set(25.5, 0, 10.5);
    spaceportGroup.add(spaceportTaxiStand);
    spaceCircles.push({ x: 26.8, z: 10.7, r: 1.65 });
    spaceCircles.push({ x: 23.9, z: 9.8, r: 0.78 });

    // Dock Mechanic NPC inside Docking Bay 7 Blast Gate
    const mechanicGroup = new THREE.Group();
    const mechRig = buildMechanicModel(tex);
    mechanicGroup.add(mechRig.group);
    mechanicGroup.position.set(...NPCS.dock_mechanic.pos);
    mechanicGroup.rotation.y = NPCS.dock_mechanic.yaw;
    spaceportGroup.add(mechanicGroup);
    spaceCircles.push({ x: NPCS.dock_mechanic.pos[0], z: NPCS.dock_mechanic.pos[2], r: 0.7 });

    // Purple-Banner Droid Outfitter Vendor (Orrik) in open Spaceport Plaza
    const droidVendorGroup = new THREE.Group();
    const droidVendorRig = buildMechanicModel(tex);
    droidVendorGroup.add(droidVendorRig.group);
    droidVendorGroup.position.set(...NPCS.droid_vendor.pos);
    droidVendorGroup.rotation.y = NPCS.droid_vendor.yaw;
    spaceportGroup.add(droidVendorGroup);
    spaceCircles.push({ x: NPCS.droid_vendor.pos[0], z: NPCS.droid_vendor.pos[2], r: 0.75 });

    const droidStall = buildMarketStall(tex, 0x7e22ce);
    droidStall.position.set(-8.8, 0, -8.8);
    droidStall.rotation.y = Math.PI * 0.25;
    spaceportGroup.add(droidStall);
    spaceCircles.push({ x: -8.8, z: -8.8, r: 1.5 });

    const vendorBeacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.28, 3.0, 8, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xa855f7,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    vendorBeacon.position.set(-8.8, 4.75, -8.8);
    spaceportGroup.add(vendorBeacon);

    const vendorCrest = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.36, 0),
      new THREE.MeshBasicMaterial({ color: 0xc084fc })
    );
    vendorCrest.position.set(-8.8, 3.65, -8.8);
    spaceportGroup.add(vendorCrest);

    const vendorPurpleLight = new THREE.PointLight(0xc084fc, 8, 11, 1.6);
    vendorPurpleLight.position.set(-7.1, 3.0, -6.9);
    spaceportGroup.add(vendorPurpleLight);

    const displayDroid = buildCustomCompanionDroid('astromech', 0xe5dff5, 0x7c3aed, tex);
    displayDroid.group.position.set(-5.6, 0, -8.2);
    displayDroid.group.rotation.y = 0.75;
    spaceportGroup.add(displayDroid.group);
    spaceCircles.push({ x: -5.6, z: -8.2, r: 0.55 });

    // SECTOR 6: NORTHERN DUNE SEA, MOISTURE VAPORATORS & TATOOINE MESA CANYON (z < -25)
    const vaporatorVanes: THREE.Group[] = [];
    const vaporatorSpots: [number, number][] = [
      [-14, -30],
      [11, -30],
      [-23, -41],
      [21, -39],
    ];
    vaporatorSpots.forEach(([vx, vz]) => {
      const vy = getDesertHeight(vx, vz);
      const vap = buildVaporator(tex);
      vap.group.position.set(vx, vy, vz);
      spaceportGroup.add(vap.group);
      vaporatorVanes.push(vap.vane);
      spaceCircles.push({ x: vx, z: vz, r: 1.35 });
    });

    // Famous Expanded Mos Eisley City Landmarks (Docking Bay 94 + YT-1300, Casino, Control Tower, Garrison, Sandcrawler, Tosche Garage, Dowager Queen)
    const eisleyExpansion = buildMosEisleyExpansion(
      spaceportGroup,
      tex,
      spaceCircles,
      spaceBoxes,
      spaceCitizens,
      vaporatorVanes
    );

    // Stratified Sandstone Mesa Buttes framing the Raider Canyon
    [
      { x: -32, z: -42, sx: 11, sy: 14, sz: 10 },
      { x: 34, z: -44, sx: 12, sy: 16, sz: 11 },
      { x: -29, z: -64, sx: 14, sy: 18, sz: 12 },
      { x: 31, z: -63, sx: 14, sy: 17, sz: 12 },
    ].forEach((m) => {
      const my = getDesertHeight(m.x, m.z);
      const mesa = buildMesaButte(m.sx, m.sy, m.sz, tex);
      mesa.position.set(m.x, my - 0.6, m.z);
      spaceportGroup.add(mesa);
      spaceCircles.push({ x: m.x, z: m.z, r: Math.min(m.sx, m.sz) * 0.85 });
    });

    // Sandstone Boulders / Dune Cover (normal-mapped sculpted desert strata rocks)
    const boulderMat = new THREE.MeshPhongMaterial({
      map: tex.stoneWallArcade,
      normalMap: tex.stoneWallNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      color: 0xb68b58,
      shininess: 14,
    });
    const boulderSpots: [number, number, number][] = [
      [-6, -34, 1.9],
      [6, -39, 2.2],
      [-12, -48, 2.4],
      [12, -52, 2.1],
      [-2, -58, 1.8],
      [-32, -22, 2.8],
      [42, 4, 3.2],
      [-42, 18, 3.0],
    ];
    boulderSpots.forEach(([bx, bz, br]) => {
      const by = getDesertHeight(bx, bz);
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(br, 0), boulderMat);
      rock.position.set(bx, by + br * 0.45, bz);
      rock.rotation.set(bx * 0.3, bz * 0.5, 0.2);
      rock.scale.set(1.2, 0.82, 1.0);
      rock.castShadow = true;
      rock.receiveShadow = true;
      spaceportGroup.add(rock);
      spaceCircles.push({ x: bx, z: bz, r: br * 0.9 });
    });

    // Destructible / Lootable Cargo Crates in Spaceport & Docking Bay 7
    interface CrateObj {
      id: string;
      mesh: THREE.Mesh;
      x: number;
      z: number;
      hp: number;
      looted: boolean;
      reward: 'credits' | 'bacta';
    }
    const crateMat = new THREE.MeshPhongMaterial({ map: tex.cargoStripe, shininess: 25 });
    const crates: CrateObj[] = [
      { id: 'crate_1', x: 18.2, z: -15.5, hp: 20, looted: false, reward: 'credits' as const },
      { id: 'crate_2', x: 19.6, z: -15.1, hp: 20, looted: false, reward: 'bacta' as const },
      { id: 'crate_3', x: -10.5, z: -13.5, hp: 20, looted: false, reward: 'credits' as const },
      { id: 'crate_4', x: -4.2, z: -32.0, hp: 20, looted: false, reward: 'bacta' as const },
    ].map((c) => {
      const cy = getDesertHeight(c.x, c.z);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.15, 1.15), crateMat.clone());
      mesh.position.set(c.x, cy + 0.58, c.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      spaceportGroup.add(mesh);
      spaceCircles.push({ x: c.x, z: c.z, r: 0.85 });
      return { ...c, mesh };
    });

    // ------------------------------------------------------------------------
    // ENEMIES: SAND RAIDERS + CAPTAIN SKAR (NORTHERN DUNES)
    // ------------------------------------------------------------------------
    interface EnemyActor {
      id: string;
      name: string;
      isCaptain: boolean;
      rig: JointedActorRig;
      homeX: number;
      homeZ: number;
      x: number;
      y: number;
      z: number;
      yaw: number;
      hp: number;
      maxHp: number;
      alive: boolean;
      fireCooldown: number;
      hitFlash: number;
      stridePhase: number;
    }

    const enemies: EnemyActor[] = [
      { id: 'raider_west', name: 'Sand Raider Scout', isCaptain: false, homeX: -9.5, homeZ: -44, hp: 50 },
      { id: 'raider_east', name: 'Sand Raider Gunner', isCaptain: false, homeX: 9.5, homeZ: -46, hp: 50 },
      { id: 'captain_skar', name: 'Raider Captain Skar', isCaptain: true, homeX: 0, homeZ: -54, hp: 110 },
    ].map((e) => {
      const rig = buildRaiderModel(tex, e.isCaptain);
      const ey = getDesertHeight(e.homeX, e.homeZ);
      rig.group.position.set(e.homeX, ey, e.homeZ);
      spaceportGroup.add(rig.group);
      return {
        ...e,
        rig,
        x: e.homeX,
        y: ey,
        z: e.homeZ,
        yaw: 0,
        maxHp: e.hp,
        alive: true,
        fireCooldown: 1.0 + Math.random(),
        hitFlash: 0,
        stridePhase: Math.random() * Math.PI * 2,
      };
    });

    // Static city batching collapses ~2,400+ draw calls / ~1,060 shadow casters into a few dozen merged batches
    // while excluding every animated actor, ship, vane, crate, and interactive prop!
    const cityExclude = new Set<THREE.Object3D>([
      eisleyExpansion.radarDish,
      mechanicGroup,
      desertMotes,
      shuttle,
      speeder,
      spaceportTaxiStand,
      extCantina,
    ]);
    spaceCitizens.forEach((c) => cityExclude.add(c.group));
    Object.values(zoneDroids).forEach((arr) => arr.forEach((d) => cityExclude.add(d.group)));
    Object.values(zoneAliens).forEach((arr) => arr.forEach((a) => cityExclude.add(a.group)));
    enemies.forEach((e) => cityExclude.add(e.rig.group));
    crates.forEach((c) => cityExclude.add(c.mesh));
    vaporatorVanes.forEach((v) => cityExclude.add(v));
    skySkiffs.forEach((sk) => cityExclude.add(sk.group));
    batchStaticGroup(spaceportGroup, cityExclude, 0.65);

    // ------------------------------------------------------------------------
    // PLAYER ACTOR & DYNAMIC BLASTER BOLT + POINTLIGHT POOL
    // ------------------------------------------------------------------------
    let playerRig = buildClassPlayerModel(selectedClassRef.current, tex);
    playerRig.group.visible = !firstPersonRef.current;
    scene.add(playerRig.group);

    // One-time debug verification of character rig visibility, extents & articulated pivots
    const checkGroup = (g: THREE.Group) => {
      g.updateMatrixWorld(true);
      let m = 0;
      let hid = 0;
      g.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          m++;
          if (!o.visible) hid++;
        }
      });
      const sz = new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3());
      return `ok=${hid === 0 && sz.y > 0.8},m=${m},hid=${hid},sz=${sz.x.toFixed(2)}x${sz.y.toFixed(2)}x${sz.z.toFixed(2)}`;
    };
    const pChk = validateCharacterRig('player', playerRig);
    const eChk = enemies[0] ? validateCharacterRig('raider0', enemies[0].rig) : null;
    console.info(
      '[CharacterRigCheck]',
      [
        `player:ok=${pChk.ok},m=${pChk.meshCount},hid=${pChk.hiddenCount},sz=${pChk.size.join('x')},k=${pChk.hasKnees},e=${pChk.hasElbows}`,
        `bartender:${checkGroup(bartenderRig.group)}`,
        `hunter:${checkGroup(hunterRig.group)}`,
        `mechanic:${checkGroup(mechRig.group)}`,
        ...(eChk ? [`raider0:ok=${eChk.ok},m=${eChk.meshCount},hid=${eChk.hiddenCount},sz=${eChk.size.join('x')},k=${eChk.hasKnees},e=${eChk.hasElbows}`] : []),
      ].join(' | ')
    );
    let loggedMoveJoints = false;

    // Sculpted First-Person DL-18 Spacer Blaster Viewmodel (pulled forward past near plane so nothing ever clips!)
    const fpvBlaster = buildFpvBlasterViewmodel(tex);
    const fpvBlasterGroup = fpvBlaster.group;
    fpvBlasterGroup.visible = firstPersonRef.current;
    fpvBlasterGroup.position.set(0.24, -0.20, -0.5);
    fpvBlasterGroup.rotation.set(0.02, 0.05, 0);
    camera.add(fpvBlasterGroup);

    // ------------------------------------------------------------------------
    // POPULATED STAR WARS DROIDS, ALIENS & AMBIENT VOICE EMITTERS (All 5 Zones)
    // Added AFTER static batching so every dome swivel, LED blink & patrol runs smoothly!
    // ------------------------------------------------------------------------
    const zoneVoices: Record<ZoneId, AmbientVoiceEmitter[]> = {
      cantina: [
        { x: NPCS.bartender_droid.pos[0], z: NPCS.bartender_droid.pos[2], kind: 'protocol', radius: 13, minDelay: 5.5, maxDelay: 11, cooldown: 3.2 },
        { x: NPCS.hooded_hunter.pos[0], z: NPCS.hooded_hunter.pos[2], kind: 'huttese', radius: 11, minDelay: 6.5, maxDelay: 13, cooldown: 4.5 },
      ],
      spaceport: [
        { x: -14, z: 10, kind: 'jawa', radius: 18, minDelay: 5.0, maxDelay: 11, cooldown: 3.5 },
        { x: 16, z: -2, kind: 'jawa', radius: 18, minDelay: 6.0, maxDelay: 12, cooldown: 5.0 },
      ],
      casino: [],
      mos_espa: [],
      jundland: [
        { x: -8, z: -32, kind: 'tusken', radius: 32, minDelay: 6.5, maxDelay: 14, cooldown: 4.2 },
        { x: 10, z: -40, kind: 'tusken', radius: 32, minDelay: 7.5, maxDelay: 15, cooldown: 7.0 },
        { x: -11, z: -14, kind: 'jawa', radius: 22, minDelay: 6.0, maxDelay: 12, cooldown: 5.0 },
      ],
    };
    const zoneGroupMap: Record<ZoneId, THREE.Group> = {
      cantina: cantinaGroup,
      spaceport: spaceportGroup,
      casino: casinoGroup,
      mos_espa: mosEspaGroup,
      jundland: jundlandGroup,
    };

    const addDroid = (
      zone: ZoneId,
      kind: Parameters<typeof buildStarWarsDroid>[0],
      x: number,
      z: number,
      yaw: number,
      voice?: AmbientVoiceKind,
      patrol?: { axis: 'x' | 'z'; dist: number; speed: number }
    ) => {
      const d = buildStarWarsDroid(kind, tex);
      const y = zone === 'spaceport' ? getDesertHeight(x, z) : zone === 'jundland' ? getJundlandHeight(x, z) : 0;
      d.baseX = x;
      d.baseZ = z;
      d.baseY = kind === 'hover_probe' ? y + 1.75 : y;
      d.group.position.set(x, y, z);
      d.group.rotation.y = yaw;
      if (patrol) {
        d.patrolAxis = patrol.axis;
        d.patrolDist = patrol.dist;
        d.speed = patrol.speed;
      }
      zoneGroupMap[zone].add(d.group);
      zoneDroids[zone].push(d);
      if (voice) {
        zoneVoices[zone].push({ x, z, kind: voice, radius: 17, minDelay: 4.5, maxDelay: 10.5, cooldown: 2.0 + Math.random() * 5.0 });
      }
    };

    const addAlien = (
      zone: ZoneId,
      species: Parameters<typeof buildAlienNPC>[0],
      x: number,
      z: number,
      yaw: number,
      accentHex?: number
    ) => {
      const a = buildAlienNPC(species, tex, { yaw, accentHex });
      const y = zone === 'spaceport' ? getDesertHeight(x, z) : zone === 'jundland' ? getJundlandHeight(x, z) : 0;
      a.baseX = x;
      a.baseZ = z;
      a.group.position.set(x, y, z);
      zoneGroupMap[zone].add(a.group);
      zoneAliens[zone].push(a);
      zoneVoices[zone].push({ x, z, kind: species, radius: 15, minDelay: 5.0, maxDelay: 11.5, cooldown: 2.2 + Math.random() * 5.5 });
    };

    // Cantina aliens & droids
    addAlien('cantina', 'bith', 4.9, -2.6, -1.3);
    addAlien('cantina', 'rodian', -5.9, 1.8, 1.2);
    addAlien('cantina', 'twilek', 6.1, -4.7, -2.1, 0xb94c4c);
    addAlien('cantina', 'ithorian', -3.6, 6.4, 2.2);
    addDroid('cantina', 'astromech_blue', 3.1, -0.5, -0.8, 'astromech');

    // Mos Eisley Spaceport droids & aliens
    addDroid('spaceport', 'astromech_red', 8.2, 8.6, -0.9, 'astromech');
    addDroid('spaceport', 'astromech_blue', 6.4, -2.8, -1.4, 'astromech');
    addDroid('spaceport', 'protocol_gold', -7.2, 5.2, 1.0, 'protocol');
    addDroid('spaceport', 'mouse', 0, -11.5, Math.PI / 2, undefined, { axis: 'x', dist: 5.5, speed: 2.8 });
    addDroid('spaceport', 'hover_probe', -12.5, -25.0, 0.5, 'astromech');
    addAlien('spaceport', 'rodian', -8.5, 1.5, 0.9);
    addAlien('spaceport', 'twilek', 3.6, 14.5, -1.8, 0x2c8c99);
    addAlien('spaceport', 'trandoshan', -5.4, -21.5, 0.4);

    // Krayt's Luck Casino droids & aliens
    addDroid('casino', 'protocol_silver', 3.5, -5.8, -0.6, 'protocol');
    addAlien('casino', 'twilek', -4.8, 1.2, 1.4, 0x3b8ea5);
    addAlien('casino', 'rodian', 5.0, 2.5, -1.5);
    addAlien('casino', 'bith', 0.2, 5.8, Math.PI);

    // Mos Espa Grand Arena lobby droids & aliens
    addDroid('mos_espa', 'astromech_ochre', 5.5, 76.0, -1.2, 'astromech');
    addDroid('mos_espa', 'mouse', 0, 74.5, Math.PI / 2, undefined, { axis: 'x', dist: 4.5, speed: 2.6 });
    addAlien('mos_espa', 'ithorian', -6.2, 78.5, 0.9);
    addAlien('mos_espa', 'twilek', 4.2, 82.0, -2.2, 0xc77d32);

    // Jundland Wastes probe droid
    addDroid('jundland', 'hover_probe', 8.5, -18.0, -0.6, 'astromech');
    const _vMuzzleTmp = new THREE.Vector3();
    const _vVentTmp = new THREE.Vector3();
    const enemyWeaponFx = new Map<object, { flash: number; recoil: number }>();
    const _cEnergy = new THREE.Color();

    interface BoltProjectile {
      active: boolean;
      fromPlayer: boolean;
      cosmetic: boolean;
      colorHex: number;
      mesh: THREE.Mesh;
      light: THREE.PointLight | null;
      pos: THREE.Vector3;
      vel: THREE.Vector3;
      life: number;
      damage: number;
    }

    const boltGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.95, 6);
    boltGeo.rotateX(Math.PI / 2);
    const enemyBoltMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
    const classBoltMats = new Map<number, THREE.MeshBasicMaterial>();
    const getBoltMaterial = (colorHex: number) => {
      let mat = classBoltMats.get(colorHex);
      if (!mat) {
        mat = new THREE.MeshBasicMaterial({ color: colorHex });
        classBoltMats.set(colorHex, mat);
      }
      return mat;
    };

    const boltPool: BoltProjectile[] = [];
    for (let i = 0; i < 16; i++) {
      const mesh = new THREE.Mesh(boltGeo, getBoltMaterial(0x38bdf8));
      mesh.visible = false;
      scene.add(mesh);
      boltPool.push({
        active: false,
        fromPlayer: true,
        cosmetic: false,
        colorHex: 0x38bdf8,
        mesh,
        light: null,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        damage: 24,
      });
    }

    // Pool of 4 real-time PointLights for blaster bolts casting glow onto walls & sand
    const boltPointLights: THREE.PointLight[] = [];
    for (let i = 0; i < 4; i++) {
      const pl = new THREE.PointLight(0x38bdf8, 0, 10, 1.8);
      scene.add(pl);
      boltPointLights.push(pl);
    }

    interface SparkParticle {
      active: boolean;
      sprite: THREE.Sprite;
      vel: THREE.Vector3;
      life: number;
      maxLife: number;
    }
    const sparkPool: SparkParticle[] = [];
    for (let i = 0; i < 18; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: tex.blasterGlow,
          color: 0xffaa44,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      sp.visible = false;
      scene.add(sp);
      sparkPool.push({ active: false, sprite: sp, vel: new THREE.Vector3(), life: 0, maxLife: 0.25 });
    }

    function spawnSparks(pos: THREE.Vector3, colorHex: number, count = 5) {
      let spawned = 0;
      for (const s of sparkPool) {
        if (!s.active) {
          s.active = true;
          s.life = 0.24;
          s.maxLife = 0.24;
          s.sprite.visible = true;
          s.sprite.position.copy(pos);
          s.sprite.scale.setScalar(0.55);
          (s.sprite.material as THREE.SpriteMaterial).color.setHex(colorHex);
          (s.sprite.material as THREE.SpriteMaterial).opacity = 1;
          s.vel.set((Math.random() - 0.5) * 6, 1.5 + Math.random() * 4, (Math.random() - 0.5) * 6);
          spawned++;
          if (spawned >= count) break;
        }
      }
    }

    function spawnBolt(
      origin: THREE.Vector3,
      dir: THREE.Vector3,
      fromPlayer: boolean,
      damage: number,
      customColorHex?: number,
      cosmetic = false
    ) {
      const slot = boltPool.find((b) => !b.active);
      if (!slot) return;
      const boltColor = customColorHex ?? (fromPlayer ? getClassDef(selectedClassRef.current).boltColorHex : 0xff453a);
      slot.active = true;
      slot.fromPlayer = fromPlayer;
      slot.cosmetic = cosmetic;
      slot.colorHex = boltColor;
      slot.damage = damage;
      slot.life = 1.4;
      slot.pos.copy(origin);
      slot.vel.copy(dir).normalize().multiplyScalar(fromPlayer || cosmetic ? 36 : 22);
      slot.mesh.material = fromPlayer || cosmetic ? getBoltMaterial(boltColor) : enemyBoltMat;
      slot.mesh.position.copy(origin);
      slot.mesh.lookAt(origin.clone().add(dir));
      slot.mesh.visible = true;

      // Assign a pooled PointLight so the bolt casts light onto nearby walls/sand
      const freeLight = boltPointLights.find((pl) => pl.intensity === 0);
      if (freeLight) {
        freeLight.color.setHex(boltColor);
        freeLight.intensity = 14;
        freeLight.position.copy(origin);
        slot.light = freeLight;
      } else {
        slot.light = null;
      }

      spawnSparks(origin, boltColor, 2);
      audio.playBlaster(!fromPlayer && !cosmetic);
    }

    // ------------------------------------------------------------------------
    // MUTABLE GAME STATE
    // ------------------------------------------------------------------------
    const initClassStats = computeClassStats(selectedClassRef.current);
    const game = {
      zone: 'cantina' as ZoneId,
      classId: selectedClassRef.current as ClassId,
      px: ZONES.cantina.spawnPos[0],
      py: 0,
      pz: ZONES.cantina.spawnPos[2],
      playerYaw: ZONES.cantina.spawnYaw,
      camYaw: cameraYawForBodyYaw(ZONES.cantina.spawnYaw),
      camPitch: 0.34,
      fpvPitch: 0,
      camDist: 7.4,
      firstPerson: firstPersonRef.current,
      hp: initClassStats.maxHp,
      maxHp: initClassStats.maxHp,
      energy: initClassStats.maxEnergy,
      maxEnergy: initClassStats.maxEnergy,
      energyRegenBonus: initClassStats.energyRegenBonus,
      credits: 80 + getClassDef(selectedClassRef.current).starterCreditsBonus,
      questStage: 0,
      droidQuestStage: 0,
      companionDroid: null as CompanionDroidConfig | null,
      companionCooldown: 0,
      companionBuffSec: 0,
      forceHudFlush: true,
      snapCamera: true,
      discoveredMosEspa: false,
      dayTime: DEFAULT_DAY_TIME,
      inventory: [
        { id: 'dl18_blaster', qty: 1 },
        { id: 'bacta_vial', qty: 1 },
      ] as InventoryEntry[],
      stridePhase: 0,
      stepTrigger: 0,
      fireCooldown: 0,
      aimTimer: 0,
      gunDrawn: false,
      drawBlend: 0,
      aimBlend: 0,
      recoilKick: 0,
      muzzleFlashTimer: 0,
      holsterIdleTimer: 0,
      ventTimer: 0,
      lookSwayX: 0,
      lookSwayY: 0,
      transitioning: false,
      portalCooldown: 0,
      paused: false,
      modalLocked: false,
      seatedSeatId: null as string | null,
      seatedSlot: null as SeatSlotIndex | null,
      spectatorCamMode: 'stand' as SpectatorCamMode,
      tracksideIdx: 0,
      spectatorFov: 74,
      preSeatFirstPerson: firstPersonRef.current,
      rideAnimTimer: 0,
      toast: null as string | null,
      toastTimer: 0,
      activeDialogueNpcId: null as string | null,
    };

    function showToast(msg: string, dur = 2.6) {
      game.toast = msg;
      game.toastTimer = dur;
    }

    function addInventoryItem(id: string, qty = 1) {
      const existing = game.inventory.find((i) => i.id === id);
      if (existing) existing.qty += qty;
      else game.inventory.push({ id, qty });
    }

    function removeInventoryItem(id: string, qty = 1): boolean {
      const idx = game.inventory.findIndex((i) => i.id === id);
      if (idx === -1 || game.inventory[idx].qty < qty) return false;
      game.inventory[idx].qty -= qty;
      if (game.inventory[idx].qty <= 0) game.inventory.splice(idx, 1);
      return true;
    }

    function hasFreeTaxiPass(): boolean {
      return (
        game.questStage === 1 ||
        game.inventory.some((i) => i.id === 'mos_espa_pass' || i.id === 'bounty_puck')
      );
    }

    function standUpFromSpectatorSeat() {
      if (!game.seatedSeatId) return;
      const seat = MOS_ESPA_SEATS.find((s) => s.id === game.seatedSeatId);
      game.seatedSeatId = null;
      game.seatedSlot = null;
      game.spectatorCamMode = 'stand';
      mpClient.releaseSeat();
      mosEspaData.lobbyInteriorGroup.visible = true;
      if (seat) {
        game.px = seat.standPos[0];
        game.py = seat.standPos[1];
        game.pz = seat.standPos[2];
        game.playerYaw = Math.PI;
        game.camYaw = 0;
        game.fpvPitch = 0;
        camera.position.set(
          seat.standPos[0],
          seat.standPos[1] + (game.preSeatFirstPerson ? 1.52 : 2.3),
          seat.standPos[2] + (game.preSeatFirstPerson ? 0 : 4.2)
        );
      }
      // Restore player's 1st/3rd view preference
      const pref = game.preSeatFirstPerson;
      game.firstPerson = pref;
      firstPersonRef.current = pref;
      setFirstPerson(pref);
      mpClient.sendUpdate(getLocalSyncSnap(), true);
      showToast('Returned to Arena Ground Lobby', 1.8);
    }

    // Collect all practical outdoor PointLights once so they dim in bright noon & blaze warm at night
    const outdoorPracticalLights: { light: THREE.PointLight; baseIntensity: number }[] = [];
    [spaceportGroup, jundlandGroup, mosEspaGroup].forEach((grp) => {
      grp.traverse((obj) => {
        if ((obj as THREE.PointLight).isPointLight) {
          const pl = obj as THREE.PointLight;
          if (pl !== shuttleThrusterLight) {
            outdoorPracticalLights.push({ light: pl, baseIntensity: pl.intensity });
          }
        }
      });
    });

    function applyZoneEnvironment(zoneId: ZoneId) {
      const z = ZONES[zoneId];
      game.zone = zoneId;
      cantinaGroup.visible = zoneId === 'cantina';
      spaceportGroup.visible = zoneId === 'spaceport';
      jundlandGroup.visible = zoneId === 'jundland';
      mosEspaGroup.visible = zoneId === 'mos_espa';
      casinoGroup.visible = zoneId === 'casino';
      mosEspaData.lobbyInteriorGroup.visible = zoneId === 'mos_espa' && !game.seatedSeatId;
      const isIndoor = z.fogType === 'exp2';
      dynamicSky.group.visible = !isIndoor;
      if (isIndoor) {
        game.gunDrawn = false;
        game.aimTimer = 0;
        game.holsterIdleTimer = 0;
      }
      if (isIndoor) {
        scene.background = new THREE.Color(z.skyColor);
        scene.fog = new THREE.FogExp2(z.fogColor, z.fogDensity ?? 0.022);
        hemiLight.color.setHex(0xf7e6ca);
        hemiLight.groundColor.setHex(0x3f342d);
        hemiLight.intensity = 0.88;
        fillLight.color.setHex(0xffd9ad);
        fillLight.intensity = 0.25;
        keySun.color.setHex(0xffedd2);
        keySun.intensity = 0.72;
        keySun.target.position.set(0, 0, 0);
        keySun.position.set(14, 24, 12);
        renderer.toneMappingExposure = 1.06;
      } else {
        computeDayNightState(game.dayTime, dayNight);
        scene.background = dayNight.fogColor.clone();
        const baseNear = z.fogNear ?? 38;
        const baseFar = z.fogFar ?? 162;
        scene.fog = new THREE.Fog(
          dayNight.fogColor.getHex(),
          baseNear * dayNight.fogNearScale,
          baseFar * dayNight.fogFarScale
        );
        hemiLight.color.copy(dayNight.hemiSkyColor);
        hemiLight.groundColor.copy(dayNight.hemiGroundColor);
        hemiLight.intensity = dayNight.hemiIntensity;
        fillLight.color.copy(dayNight.fillColor);
        fillLight.intensity = dayNight.fillIntensity;
        keySun.color.copy(dayNight.sunColor);
        keySun.intensity = dayNight.sunIntensity;
        renderer.toneMappingExposure = dayNight.exposure;
      }
      audio.setZone(zoneId);
      game.forceHudFlush = true;
      game.snapCamera = true;
      if (renderer.shadowMap.enabled) {
        renderer.shadowMap.needsUpdate = true;
      }
    }

    applyZoneEnvironment('cantina');

    function transitionToZone(
      targetZone: ZoneId,
      opts?: {
        spawnPos?: [number, number, number];
        spawnYaw?: number;
        toastMsg?: string;
        delayMs?: number;
      }
    ) {
      if (game.transitioning) return;
      if (game.seatedSeatId) {
        standUpFromSpectatorSeat();
      }
      game.transitioning = true;
      audio.playDoorTransition();
      const startDelay = opts?.delayMs ?? 0;

      window.setTimeout(() => {
        setFadeOpacity(1);

        window.setTimeout(() => {
          // Clear active projectiles
          for (const b of boltPool) {
            b.active = false;
            b.mesh.visible = false;
            if (b.light) {
              b.light.intensity = 0;
              b.light = null;
            }
          }
          applyZoneEnvironment(targetZone);
          if (targetZone === 'mos_espa' && !game.discoveredMosEspa) {
            game.discoveredMosEspa = true;
            audio.playQuestFanfare();
          }

          game.portalCooldown = 2.5;

          if (opts?.spawnPos) {
            game.px = opts.spawnPos[0];
            game.pz = opts.spawnPos[2];
            game.py = getGroundHeight(targetZone, opts.spawnPos[0], opts.spawnPos[2]);
            game.playerYaw = opts.spawnYaw ?? Math.PI;
            game.camYaw = cameraYawForBodyYaw(game.playerYaw);
            game.fpvPitch = 0;
            if (targetZone === 'spaceport' || targetZone === 'jundland') {
              game.camPitch = -0.08;
            }
          } else if (targetZone === 'spaceport') {
            game.px = 0;
            game.pz = 2.8;
            game.py = getGroundHeight('spaceport', 0, 2.8);
            game.playerYaw = Math.PI;
            game.camYaw = cameraYawForBodyYaw(game.playerYaw);
            game.camPitch = -0.08;
            game.fpvPitch = 0;
          } else if (targetZone === 'casino') {
            game.px = 0;
            game.pz = -24.0;
            game.py = 0;
            game.playerYaw = 0;
            game.camYaw = cameraYawForBodyYaw(game.playerYaw);
            game.fpvPitch = 0;
          } else if (targetZone === 'cantina') {
            game.px = 0;
            game.pz = -10.8;
            game.py = 0;
            game.playerYaw = 0;
            game.camYaw = cameraYawForBodyYaw(game.playerYaw);
            game.fpvPitch = 0;
          } else if (targetZone === 'jundland') {
            game.px = ZONES.jundland.spawnPos[0];
            game.pz = ZONES.jundland.spawnPos[2];
            game.py = getGroundHeight('jundland', game.px, game.pz);
            game.playerYaw = ZONES.jundland.spawnYaw;
            game.camYaw = cameraYawForBodyYaw(game.playerYaw);
            game.fpvPitch = 0;
          } else if (targetZone === 'mos_espa') {
            game.px = ZONES.mos_espa.spawnPos[0];
            game.pz = ZONES.mos_espa.spawnPos[2];
            game.py = getGroundHeight('mos_espa', game.px, game.pz);
            game.playerYaw = ZONES.mos_espa.spawnYaw;
            game.camYaw = cameraYawForBodyYaw(game.playerYaw);
            game.fpvPitch = 0;
          } else {
            game.px = 0;
            game.pz = -10.8;
            game.py = 0;
            game.playerYaw = 0;
            game.camYaw = cameraYawForBodyYaw(game.playerYaw);
            game.fpvPitch = 0;
          }

          showToast(opts?.toastMsg ?? `Entered ${ZONES[targetZone].name}`, 2.5);
          setFadeOpacity(0);
          window.setTimeout(() => {
            game.transitioning = false;
            game.rideAnimTimer = 0;
          }, 320);
        }, 340);
      }, startDelay);
    }

    // ------------------------------------------------------------------------
    // COMPANION DROID FOLLOWER (local player + remote teammates)
    // ------------------------------------------------------------------------
    let localCompanionRig: {
      cfg: CompanionDroidConfig;
      group: THREE.Group;
      head: THREE.Group;
      blinkMat: THREE.MeshBasicMaterial;
      x: number;
      y: number;
      z: number;
      yaw: number;
    } | null = null;

    const rebuildLocalCompanion = (cfg: CompanionDroidConfig | null) => {
      if (localCompanionRig) {
        scene.remove(localCompanionRig.group);
        localCompanionRig = null;
      }
      if (!cfg) return;
      const preset = getDroidColorPreset(cfg.colorId);
      const built = buildCustomCompanionDroid(cfg.type, preset.bodyHex, preset.accentHex, tex);
      const rawSx = game.px - Math.cos(game.playerYaw) * 1.15 - Math.sin(game.playerYaw) * 0.65;
      const rawSz = game.pz + Math.sin(game.playerYaw) * 1.15 - Math.cos(game.playerYaw) * 0.65;
      const [sx, sz] = resolveCollisions(game.zone, rawSx, rawSz);
      const sy = getGroundHeight(game.zone, sx, sz);
      built.group.position.set(sx, sy, sz);
      built.group.rotation.y = game.playerYaw;
      scene.add(built.group);
      localCompanionRig = {
        cfg: { ...cfg },
        group: built.group,
        head: built.head,
        blinkMat: built.blinkMat,
        x: sx,
        y: sy,
        z: sz,
        yaw: game.playerYaw,
      };
    };

    // ------------------------------------------------------------------------
    // MULTIPLAYER REMOTE AVATARS & WEBSOCKET SYNC
    // ------------------------------------------------------------------------
    interface RemoteActorEntry {
      state: RemotePlayerState;
      rig: JointedActorRig;
      nameplate: { sprite: THREE.Sprite; texture: THREE.CanvasTexture; update: (n: string, c: ClassId) => void };
      companion?: {
        key: string;
        group: THREE.Group;
        head: THREE.Group;
        x: number;
        y: number;
        z: number;
      } | null;
      rx: number;
      ry: number;
      rz: number;
      ryaw: number;
      stride: number;
    }

    const remoteActors = new Map<string, RemoteActorEntry>();
    let myPlayerId = '';

    const disposeRemoteActor = (entry: RemoteActorEntry) => {
      scene.remove(entry.rig.group);
      if (entry.companion) scene.remove(entry.companion.group);
      entry.nameplate.texture.dispose();
      (entry.nameplate.sprite.material as THREE.Material).dispose();
    };

    const syncRemoteCompanion = (entry: RemoteActorEntry, cfg: CompanionDroidConfig | null | undefined) => {
      const clean = sanitizeCompanionDroid(cfg);
      const nextKey = clean ? `${clean.type}:${clean.colorId}` : '';
      if ((entry.companion?.key ?? '') === nextKey) return;
      if (entry.companion) {
        scene.remove(entry.companion.group);
        entry.companion = null;
      }
      if (!clean) return;
      const preset = getDroidColorPreset(clean.colorId);
      const built = buildCustomCompanionDroid(clean.type, preset.bodyHex, preset.accentHex, tex);
      const cx = entry.rx - 1.1;
      const cz = entry.rz + 0.6;
      built.group.position.set(cx, entry.ry, cz);
      built.group.visible = entry.state.zone === game.zone;
      scene.add(built.group);
      entry.companion = { key: nextKey, group: built.group, head: built.head, x: cx, y: entry.ry, z: cz };
    };

    const upsertRemoteActor = (remote: RemotePlayerState) => {
      if (!remote.id || remote.id === myPlayerId) return;
      const existing = remoteActors.get(remote.id);
      if (existing) {
        const classChanged = existing.state.classId !== remote.classId;
        const nameChanged = existing.state.name !== remote.name;
        existing.state = { ...remote };
        if (classChanged) {
          scene.remove(existing.rig.group);
          const nextRig = buildClassPlayerModel(remote.classId, tex);
          existing.nameplate.update(remote.name, remote.classId);
          nextRig.group.add(existing.nameplate.sprite);
          nextRig.group.position.set(existing.rx, existing.ry, existing.rz);
          nextRig.group.rotation.y = existing.ryaw;
          nextRig.group.visible = remote.zone === game.zone;
          scene.add(nextRig.group);
          existing.rig = nextRig;
        } else if (nameChanged) {
          existing.nameplate.update(remote.name, remote.classId);
        }
        syncRemoteCompanion(existing, remote.companion);
        return;
      }
      const rig = buildClassPlayerModel(remote.classId, tex);
      const nameplate = buildPlayerNameplate(remote.name, remote.classId);
      rig.group.add(nameplate.sprite);
      rig.group.position.set(remote.x, remote.y, remote.z);
      rig.group.rotation.y = remote.yaw;
      rig.group.visible = remote.zone === game.zone;
      scene.add(rig.group);
      const newEntry: RemoteActorEntry = {
        state: { ...remote },
        rig,
        nameplate,
        companion: null,
        rx: remote.x,
        ry: remote.y,
        rz: remote.z,
        ryaw: remote.yaw,
        stride: 0,
      };
      syncRemoteCompanion(newEntry, remote.companion);
      remoteActors.set(remote.id, newEntry);
    };

    const removeRemoteActor = (id: string) => {
      const existing = remoteActors.get(id);
      if (existing) {
        disposeRemoteActor(existing);
        remoteActors.delete(id);
      }
    };

    const clearRemoteActors = () => {
      remoteActors.forEach((entry) => disposeRemoteActor(entry));
      remoteActors.clear();
    };

    const getLocalSyncSnap = () => ({
      name: playerNameRef.current,
      classId: game.classId,
      zone: game.zone,
      x: game.px,
      y: game.py,
      z: game.pz,
      yaw: game.playerYaw,
      moving: game.stridePhase > 0.01,
      sprinting: Boolean(keys['ShiftLeft'] || keys['ShiftRight']),
      gunDrawn: game.gunDrawn,
      hp: Math.round(game.hp),
      maxHp: Math.round(game.maxHp),
      companion: game.companionDroid,
    });

    const rebuildPlayerRig = (nextClassId: ClassId, silent = false) => {
      const prevClass = game.classId;
      const hasVest = game.inventory.some((i) => i.id === 'beskar_charm');
      const capBonus = Math.max(0, game.energyRegenBonus - getClassDef(prevClass).baseEnergyRegenBonus);
      const stats = computeClassStats(nextClassId, { hasVestBonus: hasVest, capacitorBonus: capBonus });

      game.classId = nextClassId;
      selectedClassRef.current = nextClassId;
      setSelectedClass(nextClassId);
      try {
        localStorage.setItem('outer_rim_class_v1', nextClassId);
      } catch {
        // ignore storage errors
      }

      const prevHpPct = game.maxHp > 0 ? game.hp / game.maxHp : 1;
      game.maxHp = stats.maxHp;
      game.hp = Math.max(1, Math.min(stats.maxHp, Math.round(prevHpPct * stats.maxHp)));
      game.maxEnergy = stats.maxEnergy;
      game.energy = Math.min(stats.maxEnergy, game.energy);
      game.energyRegenBonus = stats.energyRegenBonus;

      const wasVis = playerRig.group.visible;
      scene.remove(playerRig.group);
      playerRig = buildClassPlayerModel(nextClassId, tex);
      playerRig.group.position.set(game.px, game.py, game.pz);
      playerRig.group.rotation.y = game.playerYaw;
      playerRig.group.visible = wasVis;
      scene.add(playerRig.group);

      fpvBlaster.energyBarMat.color.setHex(stats.boltColorHex);
      fpvBlaster.muzzleLight.color.setHex(stats.boltColorHex);

      mpClient.sendUpdate(getLocalSyncSnap(), true);
      if (!silent) {
        audio.playQuestFanfare();
        showToast(`Class: ${getClassDef(nextClassId).name}`, 2.2);
      }
    };

    let serverWorldSynced = false;
    const mpClient = new MultiplayerClient({
      onStatus: (status) => {
        setMpStatus(status);
        if (status === 'offline') {
          podraceCtrl.setLocalSimulationMode(true);
        }
      },
      onModeChange: (mode) => {
        setMpMode(mode);
      },
      onInit: ({ roomCode: activeCode, selfId, hostId, players, dayTime, raceSnapshot }) => {
        myPlayerId = selfId;
        roomCodeRef.current = activeCode;
        setRoomCode(activeCode);
        setMpSelfId(selfId);
        setMpHostId(hostId);
        setMpPlayers(players);
        clearRemoteActors();
        for (const p of players) {
          if (p.id !== selfId) upsertRemoteActor(p);
        }
        if (typeof dayTime === 'number' && Number.isFinite(dayTime)) {
          game.dayTime = ((dayTime % 1) + 1) % 1;
          serverWorldSynced = true;
        }
        if (raceSnapshot) {
          podraceCtrl.applyServerSnapshot(raceSnapshot);
        }
        const roleLabel = mpClient.getMode() === 'host' ? 'Hosting P2P Room' : 'Joined Host';
        setMpFeedback(`${roleLabel} ${activeCode} (${players.length} online)`);
      },
      onPlayerJoined: (player) => {
        setMpPlayers((prev) => {
          const next = prev.filter((p) => p.id !== player.id);
          next.push(player);
          return next;
        });
        upsertRemoteActor(player);
        if (player.id !== myPlayerId) {
          showToast(`${player.name} (${getClassDef(player.classId).shortName}) joined room`, 2.4);
        }
      },
      onPlayerUpdated: (player) => {
        setMpPlayers((prev) => prev.map((p) => (p.id === player.id ? player : p)));
        if (player.id === myPlayerId) {
          setPartyId(player.partyId ?? null);
        }
        upsertRemoteActor(player);
      },
      onPlayerLeft: (playerId, hostId) => {
        setMpHostId(hostId);
        setMpPlayers((prev) => {
          const leaving = prev.find((p) => p.id === playerId);
          if (leaving) showToast(`${leaving.name} left the room`, 1.8);
          return prev.filter((p) => p.id !== playerId);
        });
        removeRemoteActor(playerId);
      },
      onPlayerShot: (shot) => {
        if (shot.zone === game.zone && shot.playerId !== myPlayerId) {
          spawnBolt(
            new THREE.Vector3(shot.origin[0], shot.origin[1], shot.origin[2]),
            new THREE.Vector3(shot.dir[0], shot.dir[1], shot.dir[2]),
            false,
            0,
            shot.colorHex,
            true
          );
        }
      },
      onSeatResult: (res) => {
        if (!res.ok) {
          showToast(res.message || 'That seating section is full (2/2).', 2.4);
          return;
        }
        const seat = MOS_ESPA_SEATS.find((s) => s.id === res.seatId);
        if (!seat || (res.seatSlot !== 0 && res.seatSlot !== 1)) return;
        enterSpectatorSeat(seat, res.seatSlot);
      },
      onRaceSync: (snapshot) => {
        serverWorldSynced = true;
        if (typeof snapshot.dayTime === 'number' && Number.isFinite(snapshot.dayTime)) {
          const delta = ((snapshot.dayTime - game.dayTime + 1.5) % 1) - 0.5;
          if (Math.abs(delta) > 0.002) {
            game.dayTime = snapshot.dayTime;
          } else {
            game.dayTime = (game.dayTime + delta * 0.35 + 1) % 1;
          }
        }
        podraceCtrl.applyServerSnapshot(snapshot);
      },
      onRaceBetResult: (res) => {
        if (!res.ok || !res.bet) {
          showToast(res.message || 'Bet could not be placed.', 2.4);
          return;
        }
        if (game.credits >= res.bet.amount) {
          game.credits -= res.bet.amount;
        }
        podraceCtrl.activeBet = {
          racerId: res.bet.racerId,
          racerName: res.bet.racerName,
          amount: res.bet.amount,
          odds: res.bet.odds,
        };
        audio.playQuestFanfare();
        showToast(`Ticket Placed: ${res.bet.amount} Cr on ${res.bet.racerName} (${res.bet.odds}x)`, 2.6);
      },
      onRaceBetSettled: (settlement) => {
        if (settlement.payout > 0) {
          game.credits += settlement.payout;
          audio.playQuestFanfare();
        } else {
          audio.playBlip(260);
        }
        podraceCtrl.activeBet = null;
        podraceCtrl.lastSettlement = settlement.message;
        showToast(settlement.message, 3.8);
      },
      onPartyInvited: (fromId, fromName) => {
        setPendingPartyInvite({ fromId, fromName });
        showToast(`Party invite from ${fromName}! Open Menu → Multiplayer`, 4.0);
        audio.playBlip(680);
      },
      onPartyUpdated: (nextPartyId, memberIds) => {
        setPartyId(nextPartyId);
        if (nextPartyId) {
          setPendingPartyInvite(null);
          setMpFeedback(`Party active (${memberIds.length} members) — missions shared!`);
          showToast(`Party synced (${memberIds.length} members) — Missions shared!`, 2.6);
          audio.playQuestFanfare();
        } else {
          setMpFeedback('Left party.');
          showToast('Left party', 1.8);
        }
        game.forceHudFlush = true;
      },
      onPartyMissionCredit: ({ questKey, stage, byName, rewardCredits }) => {
        const appliedReward =
          rewardCredits > 0 ? computeDroidCreditReward(rewardCredits, game.companionDroid) : 0;
        if (questKey === 'bounty') {
          if (stage > game.questStage) {
            game.questStage = stage;
            if (stage === 1 && !game.inventory.some((i) => i.id === 'bounty_puck')) {
              addInventoryItem('bounty_puck', 1);
            } else if (stage === 2 && !game.inventory.some((i) => i.id === 'krayt_core')) {
              addInventoryItem('krayt_core', 1);
            } else if (stage === 3) {
              removeInventoryItem('krayt_core', 1);
              removeInventoryItem('bounty_puck', 1);
              if (!game.inventory.some((i) => i.id === 'beskar_charm')) {
                addInventoryItem('beskar_charm', 1);
                game.maxHp += 25;
                game.hp = game.maxHp;
              }
            }
            if (appliedReward > 0) game.credits += appliedReward;
            audio.playQuestFanfare();
            showToast(
              `Party credit from ${byName}: Bounty updated${appliedReward > 0 ? ` (+${appliedReward} Cr)` : ''}!`,
              3.4
            );
          }
        } else if (questKey === 'droid') {
          if (stage > game.droidQuestStage) {
            game.droidQuestStage = stage;
            if (stage === 2 && !game.inventory.some((i) => i.id === 'droid_shipment')) {
              addInventoryItem('droid_shipment', 1);
            } else if (stage === 3) {
              removeInventoryItem('droid_shipment', 1);
            }
            if (appliedReward > 0) game.credits += appliedReward;
            audio.playQuestFanfare();
            showToast(
              `Party credit from ${byName}: Droid quest updated${appliedReward > 0 ? ` (+${appliedReward} Cr)` : ''}!`,
              3.4
            );
          }
        }
      },
      onPartyError: (msg) => {
        setMpFeedback(msg);
        showToast(msg, 2.4);
      },
      onError: (msg) => {
        setMpFeedback(msg);
        showToast(msg, 2.4);
      },
    });
    mpClient.joinRoom(
      roomCodeRef.current,
      {
        name: playerNameRef.current,
        classId: game.classId,
        zone: game.zone,
        x: game.px,
        y: game.py,
        z: game.pz,
        yaw: game.playerYaw,
        moving: false,
        sprinting: false,
        gunDrawn: false,
        hp: game.hp,
        maxHp: game.maxHp,
        companion: game.companionDroid,
      },
      { preferHost: !initialInviteRoomRef.current }
    );

    engineBridgeRef.current.setPlayerClass = (classId, silent = false) => {
      rebuildPlayerRig(classId, silent);
    };

    engineBridgeRef.current.setPlayerDisplayName = (rawName) => {
      const cleaned = sanitizeDisplayName(rawName);
      playerNameRef.current = cleaned;
      setPlayerName(cleaned);
      try {
        localStorage.setItem('outer_rim_player_name_v1', cleaned);
      } catch {
        // ignore storage errors
      }
      mpClient.sendUpdate(getLocalSyncSnap(), true);
    };

    engineBridgeRef.current.joinRoom = (rawCode) => {
      const norm = normalizeRoomCode(rawCode);
      if (!isValidRoomCode(norm)) {
        setMpFeedback('Room code must be 4-8 letters or numbers.');
        return;
      }
      roomCodeRef.current = norm;
      setRoomCode(norm);
      setMpFeedback(`Connecting to host for room ${norm}...`);
      mpClient.joinRoom(norm, getLocalSyncSnap(), { preferHost: false });
    };

    engineBridgeRef.current.createNewRoom = () => {
      const fresh = generateRoomCode();
      roomCodeRef.current = fresh;
      setRoomCode(fresh);
      setPartyId(null);
      setPendingPartyInvite(null);
      setMpFeedback(`Hosting new P2P room ${fresh}...`);
      mpClient.hostRoom(fresh, getLocalSyncSnap());
    };

    engineBridgeRef.current.hostCurrentRoom = () => {
      setMpFeedback(`Hosting room ${roomCodeRef.current} as P2P server...`);
      mpClient.hostRoom(roomCodeRef.current, getLocalSyncSnap());
    };

    engineBridgeRef.current.inviteToParty = (targetId) => {
      mpClient.inviteToParty(targetId);
      setMpFeedback('Party invite sent.');
      showToast('Party invite sent!', 2.0);
    };

    engineBridgeRef.current.respondPartyInvite = (fromId, accept) => {
      mpClient.respondPartyInvite(fromId, accept);
      setPendingPartyInvite(null);
    };

    engineBridgeRef.current.leaveParty = () => {
      mpClient.leaveParty();
      setPartyId(null);
    };

    engineBridgeRef.current.selectCompanionDroid = (cfg) => {
      const clean = sanitizeCompanionDroid(cfg);
      if (!clean) return;
      const firstUnlock = !game.companionDroid;
      game.companionDroid = clean;
      game.companionCooldown = 0;
      rebuildLocalCompanion(clean);
      if (game.droidQuestStage === 2) {
        game.droidQuestStage = 3;
        removeInventoryItem('droid_shipment', 1);
        const crBonus = computeDroidCreditReward(120, clean);
        game.credits += crBonus;
        mpClient.sendPartyMissionProgress('droid', 3, 120);
        showToast(
          `${DROID_TYPES[clean.type].name} online! (+${crBonus} Cr · Press [2] for ${DROID_TYPES[clean.type].activeLabel})`,
          3.8
        );
      } else {
        showToast(
          firstUnlock
            ? `${DROID_TYPES[clean.type].name} deployed! Press [2] to activate perk.`
            : `${DROID_TYPES[clean.type].name} repainted (${getDroidColorPreset(clean.colorId).name})`,
          2.6
        );
      }
      audio.playDroidBeep(1.0, clean.type === 'astromech');
      setDroidPickerOpen(false);
      mpClient.sendUpdate(getLocalSyncSnap(), true);
    };

    engineBridgeRef.current.useCompanionPerk = () => {
      if (!game.companionDroid) return;
      if (game.companionCooldown > 0) {
        showToast(`Companion recharging (${Math.ceil(game.companionCooldown)}s)`, 1.5);
        return;
      }
      const def = DROID_TYPES[game.companionDroid.type];
      game.companionCooldown = def.cooldownSec;
      if (def.activeHealHp > 0) {
        game.hp = Math.min(game.maxHp, game.hp + def.activeHealHp);
      }
      if (def.activeRestoreEnergy > 0) {
        game.energy = Math.min(game.maxEnergy, game.energy + def.activeRestoreEnergy);
      }
      if (def.activeBuffSec > 0) {
        game.companionBuffSec = def.activeBuffSec;
      }
      const sparkPos = localCompanionRig
        ? localCompanionRig.group.position.clone().add(new THREE.Vector3(0, 0.9, 0))
        : new THREE.Vector3(game.px, game.py + 1.0, game.pz);
      spawnSparks(sparkPos, game.companionDroid.type === 'astromech' ? 0x38bdf8 : 0xfbbf24, 10);
      audio.playDroidBeep(1.1, game.companionDroid.type === 'astromech');
      showToast(
        game.companionDroid.type === 'astromech'
          ? `Repair Pulse! +${def.activeHealHp} HP · +${def.activeRestoreEnergy} EN`
          : `Tactical Surge! +30% DMG & +15% SPD (${def.activeBuffSec}s)`,
        2.6
      );
    };

    // ------------------------------------------------------------------------
    // SAVE / LOAD / BACTA / TAXI / PODRACE / DIALOGUE ACTIONS
    // ------------------------------------------------------------------------
    const buildSavePayload = (): GameSaveState => ({
      zone: game.zone,
      playerPos: [game.px, game.py, game.pz],
      playerYaw: game.playerYaw,
      classId: game.classId,
      playerName: playerNameRef.current,
      hp: Math.round(game.hp),
      maxHp: game.maxHp,
      energy: Math.round(game.energy),
      maxEnergy: game.maxEnergy,
      energyRegenBonus: game.energyRegenBonus,
      credits: game.credits,
      questStage: game.questStage,
      droidQuestStage: game.droidQuestStage,
      companionDroid: game.companionDroid,
      discoveredMosEspa: game.discoveredMosEspa,
      dayTime: game.dayTime,
      inventory: game.inventory.map((i) => ({ ...i })),
      defeatedEnemies: [
        ...enemies.filter((e) => !e.alive).map((e) => e.id),
        ...jundlandData.enemies.filter((e) => !e.alive).map((e) => e.id),
      ],
      lootedCrates: [
        ...crates.filter((c) => c.looted).map((c) => c.id),
        ...jundlandData.crates.filter((c) => c.looted).map((c) => c.id),
      ],
      savedAt: new Date().toLocaleTimeString(),
    });

    const applySavePayload = (save: GameSaveState) => {
      if (game.seatedSeatId) standUpFromSpectatorSeat();
      const targetZone: ZoneId = ZONES[save.zone] ? save.zone : 'cantina';
      applyZoneEnvironment(targetZone);
      if (save.playerName) {
        const clean = sanitizeDisplayName(save.playerName);
        playerNameRef.current = clean;
        setPlayerName(clean);
      }
      if (save.classId && isValidClassId(save.classId) && save.classId !== game.classId) {
        rebuildPlayerRig(save.classId, true);
      }
      // Migrate legacy upper-terrace Mos Espa saves cleanly onto the ground-floor arena lobby
      if (targetZone === 'mos_espa' && (save.playerPos[1] > 1.5 || save.playerPos[2] < 41.2)) {
        game.px = 0;
        game.py = 0;
        game.pz = 53.5;
        game.playerYaw = Math.PI;
        game.camYaw = cameraYawForBodyYaw(game.playerYaw);
      } else {
        game.px = save.playerPos[0];
        game.py = save.playerPos[1];
        game.pz = save.playerPos[2];
        game.playerYaw = save.playerYaw;
        game.camYaw = cameraYawForBodyYaw(save.playerYaw);
      }
      game.hp = save.hp;
      game.maxHp = save.maxHp;
      game.energy = save.energy;
      game.maxEnergy = save.maxEnergy;
      game.energyRegenBonus = save.energyRegenBonus ?? 0;
      game.credits = save.credits;
      game.questStage = save.questStage;
      game.droidQuestStage = typeof save.droidQuestStage === 'number' ? save.droidQuestStage : 0;
      game.companionDroid = sanitizeCompanionDroid(save.companionDroid);
      game.companionCooldown = 0;
      game.companionBuffSec = 0;
      rebuildLocalCompanion(game.companionDroid);
      game.discoveredMosEspa = Boolean(save.discoveredMosEspa);
      if (typeof save.dayTime === 'number' && Number.isFinite(save.dayTime)) {
        game.dayTime = ((save.dayTime % 1) + 1) % 1;
      }
      game.inventory = save.inventory.map((i) => ({ ...i }));
      game.forceHudFlush = true;
      game.snapCamera = true;

      enemies.forEach((e) => {
        const dead = save.defeatedEnemies.includes(e.id);
        e.alive = !dead;
        e.hp = dead ? 0 : e.maxHp;
        e.x = e.homeX;
        e.z = e.homeZ;
        e.y = getDesertHeight(e.homeX, e.homeZ);
        e.rig.group.visible = e.alive;
      });
      jundlandData.enemies.forEach((e) => {
        const dead = save.defeatedEnemies.includes(e.id);
        e.alive = !dead;
        e.hp = dead ? 0 : e.maxHp;
        e.x = e.homeX;
        e.z = e.homeZ;
        e.y = getJundlandHeight(e.homeX, e.homeZ);
        e.rig.group.visible = e.alive;
      });

      crates.forEach((c) => {
        const looted = save.lootedCrates.includes(c.id);
        c.looted = looted;
        c.hp = looted ? 0 : 20;
        c.mesh.visible = !looted;
      });
      jundlandData.crates.forEach((c) => {
        const looted = save.lootedCrates.includes(c.id);
        c.looted = looted;
        c.hp = looted ? 0 : 20;
        c.mesh.visible = !looted;
      });
    };

    engineBridgeRef.current.saveGame = () => {
      try {
        const payload = buildSavePayload();
        localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
        setHasSaveFile(true);
        setSaveFeedback(`Saved at ${payload.savedAt}`);
        showToast('Progress Saved to Datapad', 2.0);
      } catch {
        setSaveFeedback('Save unavailable in private mode');
      }
    };

    engineBridgeRef.current.loadGame = () => {
      try {
        const raw = localStorage.getItem(SAVE_KEY);
        if (!raw) {
          setSaveFeedback('No saved datapad found');
          return;
        }
        const parsed = JSON.parse(raw) as GameSaveState;
        applySavePayload(parsed);
        setPaused(false);
        setDialogue(null);
        setTaxiModalOpen(false);
        setBettingModalOpen(false);
        setTicketModalOpen(false);
        setSaveFeedback(`Loaded save from ${parsed.savedAt}`);
        showToast('Datapad Save Loaded', 2.2);
      } catch {
        setSaveFeedback('Failed to parse save data');
      }
    };

    engineBridgeRef.current.resetGame = () => {
      const clsDef = getClassDef(selectedClassRef.current);
      applySavePayload({
        zone: 'cantina',
        playerPos: [...ZONES.cantina.spawnPos],
        playerYaw: ZONES.cantina.spawnYaw,
        classId: clsDef.id,
        hp: clsDef.baseMaxHp,
        maxHp: clsDef.baseMaxHp,
        energy: clsDef.baseMaxEnergy,
        maxEnergy: clsDef.baseMaxEnergy,
        energyRegenBonus: clsDef.baseEnergyRegenBonus,
        credits: 80 + clsDef.starterCreditsBonus,
        questStage: 0,
        droidQuestStage: 0,
        companionDroid: null,
        discoveredMosEspa: false,
        inventory: [
          { id: 'dl18_blaster', qty: 1 },
          { id: 'bacta_vial', qty: 1 },
        ],
        defeatedEnemies: [],
        lootedCrates: [],
        savedAt: '',
      });
      setPaused(false);
      setDialogue(null);
      setTaxiModalOpen(false);
      setBettingModalOpen(false);
      setTicketModalOpen(false);
      showToast(`New Run: ${clsDef.name}`, 2.0);
    };

    engineBridgeRef.current.useBacta = () => {
      if (game.hp >= game.maxHp) {
        showToast('HP Already Full', 1.5);
        return;
      }
      if (removeInventoryItem('bacta_vial', 1)) {
        game.hp = Math.min(game.maxHp, game.hp + 45);
        audio.playQuestFanfare();
        showToast('Used Bacta Stim (+45 HP)', 2.0);
      } else {
        showToast('No Bacta Stims Remaining', 1.6);
      }
    };

    engineBridgeRef.current.setPausedFlag = (p: boolean) => {
      game.paused = p;
    };

    engineBridgeRef.current.setModalLockFlag = (m: boolean) => {
      game.modalLocked = m;
    };

    engineBridgeRef.current.setFirstPersonFlag = (fp: boolean) => {
      if (game.seatedSeatId) {
        // Store as preference while seated in first-person spectator cam
        game.preSeatFirstPerson = fp;
        return;
      }
      game.firstPerson = fp;
      if (fp) {
        game.fpvPitch = 0;
        showToast('First-Person View · 78° FOV', 1.8);
      } else {
        showToast('Third-Person View · 54° FOV', 1.8);
      }
    };

    engineBridgeRef.current.takeTaxiTo = (dest) => {
      if (game.transitioning) return;
      if (dest === game.zone) {
        setTaxiModalOpen(false);
        return;
      }
      if (dest === 'mos_espa' && !game.discoveredMosEspa) {
        showToast('Discover Mos Espa via Jundland Wastes Gate first', 2.6);
        return;
      }
      const fare = hasFreeTaxiPass() ? 0 : computeTaxiFare(15, game.companionDroid);
      if (game.credits < fare) {
        showToast(`Insufficient Credits (Need ${fare} Cr)`, 2.0);
        return;
      }
      game.credits -= fare;
      setTaxiModalOpen(false);
      game.rideAnimTimer = 0.55;
      audio.playQuestFanfare();

      const spawnMap: Record<'spaceport' | 'jundland' | 'mos_espa', { pos: [number, number, number]; yaw: number }> = {
        spaceport: { pos: [21.8, 0, 10.5], yaw: -Math.PI * 0.5 },
        jundland: { pos: [0, 0, 38.0], yaw: Math.PI },
        mos_espa: { pos: [7.5, 0, 75.5], yaw: Math.PI * 0.85 },
      };
      const target = spawnMap[dest];
      transitionToZone(dest, {
        spawnPos: target.pos,
        spawnYaw: target.yaw,
        delayMs: 420,
        toastMsg:
          fare === 0
            ? `Speeder Taxi to ${ZONES[dest].name} (Free Marker)`
            : `Speeder Taxi to ${ZONES[dest].name} (-${fare} Cr)`,
      });
    };

    engineBridgeRef.current.placePodBet = (racerId, amount) => {
      podraceCtrl.initDopplerAudio();
      announcer.unlock();
      if (podraceCtrl.status !== 'OPEN') {
        showToast('Betting Window Closed — Wait for Next Heat', 2.0);
        return;
      }
      if (podraceCtrl.activeBet) {
        showToast(`Ticket Locked on ${podraceCtrl.activeBet.racerName}`, 2.0);
        return;
      }
      const racer = podraceCtrl.racers.find((r) => r.spec.id === racerId);
      if (!racer) return;
      const stake = Math.min(game.credits, Math.max(1, Math.round(amount)));
      if (stake <= 0 || game.credits < stake) {
        showToast('Insufficient Credits for Wager', 1.8);
        return;
      }
      if (mpClient.placeRaceBet(racer.spec.id, stake)) {
        return;
      }
      podraceCtrl.setLocalSimulationMode(true);
      game.credits -= stake;
      podraceCtrl.activeBet = {
        racerId: racer.spec.id,
        racerName: racer.spec.name,
        amount: stake,
        odds: racer.odds,
      };
      audio.playQuestFanfare();
      showToast(`Ticket Placed: ${stake} Cr on ${racer.spec.name} (${racer.odds}x)`, 2.6);
    };

    engineBridgeRef.current.startPodraceNow = () => {
      podraceCtrl.initDopplerAudio();
      announcer.unlock();
      if (podraceCtrl.status !== 'OPEN') return;
      if (mpClient.startRace()) {
        audio.playQuestFanfare();
        setBettingModalOpen(false);
        showToast('Podrace Heat Launched!', 2.2);
        return;
      }
      podraceCtrl.setLocalSimulationMode(true);
      podraceCtrl.startRaceNow();
      audio.playQuestFanfare();
      setBettingModalOpen(false);
      showToast('Podrace Heat Launched!', 2.2);
    };

    function enterSpectatorSeat(seat: SeatAnchorDef, slot: SeatSlotIndex) {
      if (game.transitioning) return;
      if (game.credits < seat.price) {
        mpClient.releaseSeat();
        showToast(`Need ${seat.price} CR for ${seat.label}`, 2.0);
        return;
      }
      const slotTf = getSeatSlotTransform(seat, slot);
      podraceCtrl.initDopplerAudio();
      game.credits -= seat.price;
      setTicketModalOpen(false);
      setBettingModalOpen(false);
      setTaxiModalOpen(false);
      game.transitioning = true;
      audio.playQuestFanfare();
      setFadeOpacity(1);

      window.setTimeout(() => {
        game.preSeatFirstPerson = game.firstPerson;
        game.seatedSeatId = seat.id;
        game.seatedSlot = slot;
        game.spectatorCamMode = 'stand';
        game.spectatorFov = 74;
        game.px = slotTf.x;
        game.py = slotTf.y;
        game.pz = slotTf.z;
        game.playerYaw = slotTf.playerYaw;
        game.camYaw = seat.lookYaw;
        game.fpvPitch = seat.lookPitch;
        mosEspaData.lobbyInteriorGroup.visible = false;
        camera.position.set(slotTf.x, slotTf.y + SEAT_EYE_HEIGHT, slotTf.z);
        mpClient.sendUpdate(getLocalSyncSnap(), true);
        setFadeOpacity(0);
        showToast(`Seat ${slot + 1}/2 · ${seat.label} (-${seat.price} CR) · Look down for monitor`, 3.0);
        window.setTimeout(() => {
          game.transitioning = false;
        }, 260);
      }, 240);
    }

    engineBridgeRef.current.buySeatTicket = (seatId) => {
      if (game.transitioning) return;
      announcer.unlock();
      const seat = MOS_ESPA_SEATS.find((s) => s.id === seatId);
      if (!seat) return;
      if (game.credits < seat.price) {
        showToast(`Need ${seat.price} CR for ${seat.label}`, 2.0);
        return;
      }
      // If connected to a multiplayer room, claim atomically on the server so 2 players never overlap
      if (mpClient.claimSeat(seat.id)) {
        return;
      }
      // Offline/local fallback
      const localSlot = pickAvailableSeatSlot([]);
      if (localSlot === null) return;
      enterSpectatorSeat(seat, localSlot);
    };

    engineBridgeRef.current.lookAtPodium = () => {
      if (!game.seatedSeatId) return;
      const seat = MOS_ESPA_SEATS.find((s) => s.id === game.seatedSeatId);
      game.spectatorCamMode = 'stand';
      game.camYaw = seat?.lookYaw ?? 0;
      game.fpvPitch = -0.74;
      showToast('Personal Race Monitor', 1.4);
    };

    engineBridgeRef.current.setSpectatorCamMode = (mode) => {
      if (!game.seatedSeatId) return;
      game.spectatorCamMode = mode;
      podraceCtrl.initDopplerAudio();
      if (mode === 'stand') showToast('Stand Cam (First-Person)', 1.5);
      else if (mode === 'trackside') showToast(`Trackside Pan Cam #${game.tracksideIdx + 1}`, 1.5);
      else showToast('Follow Pod Cam', 1.5);
    };

    engineBridgeRef.current.cycleTracksideCam = () => {
      game.tracksideIdx = (game.tracksideIdx + 1) % podraceCtrl.tracksideCamAnchors.length;
      game.spectatorCamMode = 'trackside';
      showToast(`Trackside Pan Cam #${game.tracksideIdx + 1}`, 1.4);
    };

    engineBridgeRef.current.applyCreditsDelta = (delta: number) => {
      game.credits = Math.max(0, game.credits + delta);
      setHud((prev) => ({ ...prev, credits: game.credits }));
    };

    engineBridgeRef.current.adjustSpectatorZoom = (deltaFov) => {
      game.spectatorFov = THREE.MathUtils.clamp(game.spectatorFov + deltaFov, 42, 84);
    };

    engineBridgeRef.current.standUpSeat = () => {
      standUpFromSpectatorSeat();
    };

    engineBridgeRef.current.triggerAction = (action, nextNode) => {
      const npcId = game.activeDialogueNpcId;
      const npc = npcId ? NPCS[npcId] : null;
      if (action === 'close') {
        game.activeDialogueNpcId = null;
        setDialogue(null);
        return;
      }
      if (action === 'accept_bounty') {
        if (game.questStage === 0) {
          game.questStage = 1;
          addInventoryItem('bounty_puck', 1);
          mpClient.sendPartyMissionProgress('bounty', 1, 0);
          audio.playQuestFanfare();
          showToast('Bounty Assigned: Captain Skar', 2.8);
        }
      } else if (action === 'complete_bounty') {
        if (game.questStage === 2) {
          removeInventoryItem('krayt_core', 1);
          removeInventoryItem('bounty_puck', 1);
          addInventoryItem('beskar_charm', 1);
          game.questStage = 3;
          const reward = computeDroidCreditReward(350, game.companionDroid);
          game.credits += reward;
          game.maxHp += 25;
          game.hp = game.maxHp;
          mpClient.sendPartyMissionProgress('bounty', 3, 350);
          audio.playQuestFanfare();
          showToast(`Contract Complete! +${reward} Cr & +25 Max HP`, 3.4);
        }
      } else if (action === 'accept_droid_quest') {
        if (game.droidQuestStage === 0) {
          game.droidQuestStage = 1;
          mpClient.sendPartyMissionProgress('droid', 1, 0);
          audio.playQuestFanfare();
          showToast('Contract: Recover Droid Shipment in Jundland Wastes!', 3.0);
        }
      } else if (action === 'open_droid_picker') {
        game.activeDialogueNpcId = null;
        setDialogue(null);
        setDroidPickerOpen(true);
        return;
      } else if (action === 'buy_bacta') {
        if (game.credits >= 35) {
          game.credits -= 35;
          addInventoryItem('bacta_vial', 1);
          audio.playBlip(660);
          showToast('Purchased Bacta Stim (-35 Cr)', 2.0);
        } else {
          showToast('Insufficient Credits (Need 35 Cr)', 1.8);
        }
        return;
      } else if (action === 'upgrade_blaster') {
        if (game.energyRegenBonus >= 14) {
          showToast('Capacitor Already Tuned', 1.8);
          return;
        }
        if (game.credits >= 75) {
          game.credits -= 75;
          game.energyRegenBonus = 14;
          audio.playQuestFanfare();
          showToast('Blaster Capacitor Upgraded (+Regen)', 2.4);
        } else {
          showToast('Insufficient Credits (Need 75 Cr)', 1.8);
        }
        return;
      } else if (action === 'accept_courier') {
        if (!game.inventory.some((i) => i.id === 'mos_espa_pass')) {
          addInventoryItem('mos_espa_pass', 1);
          audio.playQuestFanfare();
          showToast('Mos Espa Courier Marker Acquired (Free Taxi)', 2.6);
        } else {
          showToast('Courier Marker Already Active', 1.8);
        }
      }

      if (npc && nextNode && npc.nodes[nextNode]) {
        const node = npc.nodes[nextNode];
        setDialogue({
          npcId: npc.id,
          speaker: npc.name,
          title: npc.title,
          nodeId: nextNode,
          fullText: node.text,
          shownText: '',
          choices: node.choices,
        });
      }
    };

    // ------------------------------------------------------------------------
    // INPUT LISTENERS (WASD/ARROWS, Q/E OR MOUSE DRAG ORBIT, SHIFT, SPACE, F/CLICK, TAB)
    // ------------------------------------------------------------------------
    const keys: Record<string, boolean> = {};
    let orbitPointerId: number | null = null;
    let pointerDownPos = { x: 0, y: 0 };
    let lastPointerPos = { x: 0, y: 0 };
    let draggedDistance = 0;

    // Helper: fire player blaster toward camera aim or locked hostile
    let currentLockTarget: {
      kind: 'npc' | 'door' | 'enemy' | 'crate' | 'taxi' | 'bookie' | 'seat' | 'ticket' | 'sabacc' | 'slot_machine' | 'droid_shipment';
      id: string;
      pos: THREE.Vector3;
      label: string;
      prompt: string;
    } | null = null;

    const toggleHolster = () => {
      if (game.paused || game.transitioning || game.seatedSeatId) return;
      game.gunDrawn = !game.gunDrawn;
      game.holsterIdleTimer = game.gunDrawn ? (ZONES[game.zone].fogType === 'exp2' ? 5.5 : 10.5) : 0;
      if (!game.gunDrawn) game.aimTimer = 0;
      audio.playHolster(game.gunDrawn);
      showToast(game.gunDrawn ? 'DL-18 Blaster Drawn' : 'DL-18 Holstered', 1.1);
    };

    const triggerBlasterVent = () => {
      if (game.paused || game.transitioning || game.seatedSeatId || game.ventTimer > 0) return;
      if (!game.gunDrawn) {
        game.gunDrawn = true;
        game.drawBlend = Math.max(game.drawBlend, 0.35);
      }
      game.ventTimer = 0.55;
      game.holsterIdleTimer = ZONES[game.zone].fogType === 'exp2' ? 5.0 : 9.5;
      game.energy = Math.min(game.maxEnergy, game.energy + 34 + game.energyRegenBonus);
      audio.playVentCool();
      // Emit bright coolant steam puffs from the blaster radiator vents
      const origins = game.firstPerson ? fpvBlaster.ventOrigins : (playerRig.ventOrigins ?? [playerRig.muzzlePoint]);
      for (const vo of origins) {
        vo.getWorldPosition(_vVentTmp);
        spawnSparks(_vVentTmp, 0xbae6fd, 4);
      }
      showToast('Cooling Vents Flushed (+Energy)', 1.1);
    };

    const firePlayerBlaster = () => {
      if (game.paused || game.transitioning || game.seatedSeatId || game.fireCooldown > 0 || game.ventTimer > 0.18) return;
      const clsDef = getClassDef(game.classId);
      if (!game.gunDrawn) {
        game.gunDrawn = true;
        game.drawBlend = Math.max(game.drawBlend, 0.35);
        audio.playHolster(true);
      }
      if (game.energy < clsDef.energyCostPerShot) {
        audio.playBlip(210);
        showToast('Low Energy — Press [R] to Vent', 1.3);
        return;
      }
      game.energy -= clsDef.energyCostPerShot;
      game.fireCooldown = clsDef.fireCooldown;
      game.aimTimer = 0.65;
      game.holsterIdleTimer = ZONES[game.zone].fogType === 'exp2' ? 4.8 : 9.5;
      game.recoilKick = 1.0;
      game.muzzleFlashTimer = 0.068;

      // Spin muzzle flash star randomly each shot for crisp Star Wars punch
      const flashRot = Math.random() * Math.PI * 2;
      fpvBlaster.muzzleFlash.rotation.z = flashRot;
      if (playerRig.muzzleFlash) playerRig.muzzleFlash.rotation.z = flashRot;

      // Update player yaw toward aim first so exact barrel tip world coords match
      let shootDir: THREE.Vector3;
      let muzzleOrigin: THREE.Vector3;
      if (currentLockTarget && (currentLockTarget.kind === 'enemy' || currentLockTarget.kind === 'crate')) {
        const targetSpot = currentLockTarget.pos.clone().add(new THREE.Vector3(0, 1.0, 0));
        const origin = new THREE.Vector3(game.px, game.py + (game.firstPerson ? 1.48 : 1.24), game.pz);
        shootDir = targetSpot.sub(origin).normalize();
        game.playerYaw = Math.atan2(shootDir.x, shootDir.z);
        playerRig.group.rotation.y = game.playerYaw;
        playerRig.group.updateMatrixWorld(true);
        if (game.firstPerson) {
          fpvBlaster.muzzlePoint.getWorldPosition(_vMuzzleTmp);
          muzzleOrigin = _vMuzzleTmp.clone();
        } else {
          playerRig.muzzlePoint.getWorldPosition(_vMuzzleTmp);
          muzzleOrigin = _vMuzzleTmp.clone();
        }
        shootDir = targetSpot.copy(currentLockTarget.pos).add(new THREE.Vector3(0, 1.0, 0)).sub(muzzleOrigin).normalize();
      } else if (game.firstPerson) {
        game.playerYaw = game.camYaw + Math.PI;
        const cosP = Math.cos(game.fpvPitch);
        const lookDir = new THREE.Vector3(
          -Math.sin(game.camYaw) * cosP,
          Math.sin(game.fpvPitch),
          -Math.cos(game.camYaw) * cosP
        ).normalize();
        const aimPoint = camera.position.clone().addScaledVector(lookDir, 28);
        camera.updateMatrixWorld(true);
        fpvBlaster.muzzlePoint.getWorldPosition(_vMuzzleTmp);
        muzzleOrigin = _vMuzzleTmp.clone();
        shootDir = aimPoint.sub(muzzleOrigin).normalize();
      } else {
        game.playerYaw = game.camYaw + Math.PI;
        playerRig.group.rotation.y = game.playerYaw;
        playerRig.group.updateMatrixWorld(true);
        playerRig.muzzlePoint.getWorldPosition(_vMuzzleTmp);
        muzzleOrigin = _vMuzzleTmp.clone();
        shootDir = new THREE.Vector3(Math.sin(game.playerYaw), -0.015, Math.cos(game.playerYaw)).normalize();
      }
      const droidPerkDamage = computeDroidPerks(game.companionDroid, game.companionBuffSec).damageMult;
      spawnBolt(
        muzzleOrigin,
        shootDir,
        true,
        Math.round(clsDef.blasterDamage * droidPerkDamage),
        clsDef.boltColorHex,
        false
      );
      mpClient.sendShot(
        game.zone,
        [muzzleOrigin.x, muzzleOrigin.y, muzzleOrigin.z],
        [shootDir.x, shootDir.y, shootDir.z],
        clsDef.boltColorHex
      );
    };

    const handleInteract = () => {
      if (game.paused || game.transitioning) return;
      if (game.seatedSeatId) {
        standUpFromSpectatorSeat();
        return;
      }
      if (!currentLockTarget) return;

      if (currentLockTarget.kind === 'taxi') {
        audio.playBlip(540);
        setBettingModalOpen(false);
        setTicketModalOpen(false);
        setTaxiModalOpen(true);
        return;
      }

      if (currentLockTarget.kind === 'bookie') {
        podraceCtrl.initDopplerAudio();
        announcer.unlock();
        audio.playBlip(480);
        setTaxiModalOpen(false);
        setTicketModalOpen(false);
        setBettingModalOpen(true);
        return;
      }

      if (currentLockTarget.kind === 'ticket') {
        podraceCtrl.initDopplerAudio();
        announcer.unlock();
        audio.playBlip(600);
        setTaxiModalOpen(false);
        setBettingModalOpen(false);
        setSabaccModalOpen(false);
        setTicketModalOpen(true);
        return;
      }

      if (currentLockTarget.kind === 'sabacc') {
        audio.playBlip(640);
        setActiveSabaccTableId(currentLockTarget.id);
        setTaxiModalOpen(false);
        setBettingModalOpen(false);
        setTicketModalOpen(false);
        setSabaccModalOpen(true);
        return;
      }

      if (currentLockTarget.kind === 'door') {
        if (currentLockTarget.id === 'cantina_exit') {
          transitionToZone('spaceport', { spawnPos: [0, 0, 2.8], spawnYaw: Math.PI });
        }
        else if (currentLockTarget.id === 'cantina_enter') {
          transitionToZone('cantina', { spawnPos: [0, 0, -10.8], spawnYaw: 0 });
        }
        else if (currentLockTarget.id === 'casino_enter') {
          transitionToZone('casino', { spawnPos: [0, 0, -24.0], spawnYaw: 0 });
        }
        else if (currentLockTarget.id === 'casino_exit') {
          transitionToZone('spaceport', { spawnPos: [16.2, 0, 10.8], spawnYaw: Math.PI + 0.62 });
        }
        else if (currentLockTarget.id === 'jundland_mos_espa_gate') transitionToZone('mos_espa');
        else if (currentLockTarget.id === 'mos_espa_wastes_gate') {
          transitionToZone('jundland', {
            spawnPos: [0, 0, -59.5],
            spawnYaw: 0,
          });
        }
        return;
      }

      if (currentLockTarget.kind === 'slot_machine') {
        const sm = casinoData.slotMachines.find((s) => s.id === currentLockTarget?.id);
        if (!sm || sm.reelsSpinning) return;
        if (game.credits < sm.cost) {
          showToast(`Need ${sm.cost} CR to spin Czerka slots!`);
          audio.playBlip(210);
          return;
        }
        game.credits -= sm.cost;
        setHud((prev) => ({ ...prev, credits: game.credits }));
        audio.playBlip(720);
        sm.reelsSpinning = true;
        sm.spinTimer = 1.8;
        sm.payoutPending = true;
        sm.leverPivot.rotation.x = 0.85;
        sm.reelSpeeds = [26 + Math.random() * 8, 30 + Math.random() * 8, 34 + Math.random() * 8];
        const r1 = Math.floor(Math.random() * 8);
        const r2 = Math.floor(Math.random() * 8);
        const r3 = Math.floor(Math.random() * 8);
        sm.resultIndices = [r1, r2, r3];
        showToast(`Pulled slot lever (-${sm.cost} CR)... Reels spinning!`, 1.5);
        return;
      }

      if (currentLockTarget.kind === 'droid_shipment') {
        if (game.droidQuestStage < 2) {
          game.droidQuestStage = 2;
          addInventoryItem('droid_shipment', 1);
          spawnSparks(jundlandData.shipmentBeacon.position.clone().add(new THREE.Vector3(0, 1.0, 0)), 0xc084fc, 12);
          mpClient.sendPartyMissionProgress('droid', 2, 0);
          audio.playQuestFanfare();
          showToast('Droid Shipment Recovered! Return to Orrik (purple icon) in Mos Eisley.', 3.4);
        }
        return;
      }

      if (currentLockTarget.kind === 'crate') {
        const zoneCrates = game.zone === 'jundland' ? jundlandData.crates : crates;
        const c = zoneCrates.find((cr) => cr.id === currentLockTarget?.id);
        if (c && !c.looted) {
          c.looted = true;
          c.mesh.visible = false;
          spawnSparks(c.mesh.position.clone().add(new THREE.Vector3(0, 0.5, 0)), 0xfbbf24, 6);
          if (c.reward === 'bacta') {
            addInventoryItem('bacta_vial', 1);
            showToast('Looted Bacta Stim Vial', 2.0);
          } else {
            const cr = computeDroidCreditReward(30, game.companionDroid);
            game.credits += cr;
            showToast(`Looted +${cr} Credits`, 2.0);
          }
          audio.playQuestFanfare();
        }
        return;
      }

      if (currentLockTarget.kind === 'npc') {
        const npc = NPCS[currentLockTarget.id];
        if (!npc) return;
        game.activeDialogueNpcId = npc.id;
        let nodeId = 'start';
        if (npc.id === 'bartender_droid') {
          if (game.questStage === 0) nodeId = 'start_0';
          else if (game.questStage === 1) nodeId = 'in_progress';
          else if (game.questStage === 2) nodeId = 'turn_in';
          else nodeId = 'done';
        } else if (npc.id === 'droid_vendor') {
          if (game.droidQuestStage === 0) nodeId = 'start_0';
          else if (game.droidQuestStage === 1) nodeId = 'in_progress';
          else if (game.droidQuestStage === 2) nodeId = 'turn_in';
          else nodeId = 'done';
        }
        const node = npc.nodes[nodeId];
        if (npc.id === 'bartender_droid') {
          audio.playDroidBeep(0.8, true);
        } else if (npc.id === 'hooded_hunter') {
          audio.playAlienChatter('huttese', 0.72);
        } else {
          audio.playBlip(npc.voicePitch);
        }
        setDialogue({
          npcId: npc.id,
          speaker: npc.name,
          title: npc.title,
          nodeId,
          fullText: node.text,
          shownText: '',
          choices: node.choices,
        });
      }
    };

    engineBridgeRef.current.interact = () => handleInteract();
    engineBridgeRef.current.fire = () => firePlayerBlaster();

    const onKeyDown = (e: KeyboardEvent) => {
      const targetEl = e.target as HTMLElement | null;
      const isTyping =
        targetEl instanceof HTMLInputElement ||
        targetEl instanceof HTMLTextAreaElement ||
        targetEl?.isContentEditable;
      if (isTyping && e.code !== 'Escape') return;
      audio.init();
      announcer.unlock();
      const code = e.code;
      if (code === 'Tab') {
        e.preventDefault();
        setDialogue((d) => {
          if (d) {
            game.activeDialogueNpcId = null;
            return null;
          }
          setTaxiModalOpen(false);
          setBettingModalOpen(false);
          setTicketModalOpen(false);
          setSabaccModalOpen(false);
          setPaused((p) => !p);
          return null;
        });
        return;
      }
      if (code === 'Escape') {
        if (game.seatedSeatId) {
          standUpFromSpectatorSeat();
          return;
        }
        if (game.modalLocked) {
          setTaxiModalOpen(false);
          setBettingModalOpen(false);
          setTicketModalOpen(false);
          setSabaccModalOpen(false);
          return;
        }
        setDialogue(null);
        game.activeDialogueNpcId = null;
        setPaused((p) => !p);
        return;
      }
      if (game.modalLocked) return;
      if (code === 'Digit1') {
        engineBridgeRef.current.useBacta?.();
        return;
      }
      if (code === 'Digit2') {
        engineBridgeRef.current.useCompanionPerk?.();
        return;
      }
      if (code === 'Space') {
        e.preventDefault();
        if (!keys[code]) handleInteract();
      } else if (code === 'KeyE') {
        // E interacts when directly locked onto a friendly NPC/door/crate/taxi/bookie/seat & stationary, otherwise orbits
        if (!keys[code] && currentLockTarget && currentLockTarget.kind !== 'enemy' && !keys['KeyW'] && !keys['KeyA'] && !keys['KeyS'] && !keys['KeyD']) {
          handleInteract();
        }
      } else if (code === 'KeyF') {
        firePlayerBlaster();
      } else if (code === 'KeyH') {
        if (!keys[code]) toggleHolster();
      } else if (code === 'KeyR') {
        if (!keys[code]) triggerBlasterVent();
      } else if (code === 'KeyV') {
        if (!keys[code]) {
          if (game.seatedSeatId) {
            const nextMode: SpectatorCamMode =
              game.spectatorCamMode === 'stand'
                ? 'trackside'
                : game.spectatorCamMode === 'trackside'
                ? 'follow'
                : 'stand';
            engineBridgeRef.current.setSpectatorCamMode?.(nextMode);
          } else {
            toggleFirstPersonRef.current();
          }
        }
      }
      keys[code] = true;
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keys[e.code] = false;
    };

    const onPointerDown = (e: PointerEvent) => {
      audio.init();
      announcer.unlock();
      if (e.pointerId === stickPointerIdRef.current) return;
      if (orbitPointerId !== null) return;
      orbitPointerId = e.pointerId;
      draggedDistance = 0;
      pointerDownPos = { x: e.clientX, y: e.clientY };
      lastPointerPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerId !== orbitPointerId || game.paused) return;
      const rawDx = e.clientX - lastPointerPos.x;
      const rawDy = e.clientY - lastPointerPos.y;
      const { dx, dy } = mapRotatedPointerDelta(rawDx, rawDy, cssRotatedRef.current);
      draggedDistance += Math.hypot(rawDx, rawDy);
      lastPointerPos = { x: e.clientX, y: e.clientY };
      if (game.seatedSeatId) {
        const seat = MOS_ESPA_SEATS.find((s) => s.id === game.seatedSeatId);
        const baseYaw = seat?.lookYaw ?? 0;
        game.camYaw = THREE.MathUtils.clamp(game.camYaw - dx * 0.007, baseYaw - 1.75, baseYaw + 1.75);
        game.fpvPitch = THREE.MathUtils.clamp(game.fpvPitch - dy * 0.0055, -1.12, 0.42);
        return;
      }
      game.camYaw -= dx * 0.008;
      game.lookSwayX = THREE.MathUtils.clamp(game.lookSwayX + dx * 0.0022, -0.06, 0.06);
      game.lookSwayY = THREE.MathUtils.clamp(game.lookSwayY + dy * 0.0018, -0.045, 0.045);
      if (game.firstPerson) {
        game.fpvPitch = THREE.MathUtils.clamp(game.fpvPitch - dy * 0.0055, -0.68, 0.68);
      } else {
        game.camPitch = THREE.MathUtils.clamp(game.camPitch + dy * 0.006, 0.08, 0.72);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerId !== orbitPointerId) return;
      orbitPointerId = null;
      const totalMove = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (totalMove < 8 && draggedDistance < 9 && !game.modalLocked && (e.button === 0 || e.pointerType === 'touch')) {
        firePlayerBlaster();
      }
    };

    const onPointerCancel = (e: PointerEvent) => {
      if (e.pointerId === orbitPointerId) orbitPointerId = null;
    };

    const onWheel = (e: WheelEvent) => {
      if (game.seatedSeatId) {
        e.preventDefault();
        game.spectatorFov = THREE.MathUtils.clamp(game.spectatorFov + Math.sign(e.deltaY) * 4, 42, 84);
      }
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    const canvasEl = renderer.domElement;
    canvasEl.style.touchAction = 'none';
    canvasEl.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    canvasEl.addEventListener('wheel', onWheel, { passive: false });
    canvasEl.addEventListener('contextmenu', onContextMenu);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth || 640;
      const h = container.clientHeight || window.innerHeight || 480;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    };
    window.addEventListener('resize', onResize);
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    // ------------------------------------------------------------------------
    // COLLISION RESOLUTION
    // ------------------------------------------------------------------------
    function applyColliderList(
      nx: number,
      nz: number,
      playerRadius: number,
      circles: CircleCollider[],
      boxes: BoxCollider[]
    ): [number, number] {
      let rx = nx;
      let rz = nz;
      for (const c of circles) {
        const dx = rx - c.x;
        const dz = rz - c.z;
        const d = Math.hypot(dx, dz);
        const minD = c.r + playerRadius;
        if (d < minD && d > 0.0001) {
          rx = c.x + (dx / d) * minD;
          rz = c.z + (dz / d) * minD;
        }
      }
      for (const b of boxes) {
        const cx = THREE.MathUtils.clamp(rx, b.minX, b.maxX);
        const cz = THREE.MathUtils.clamp(rz, b.minZ, b.maxZ);
        const dx = rx - cx;
        const dz = rz - cz;
        const d = Math.hypot(dx, dz);
        if (d < playerRadius && d > 0.0001) {
          rx = cx + (dx / d) * playerRadius;
          rz = cz + (dz / d) * playerRadius;
        }
      }
      return [rx, rz];
    }

    function resolveCollisions(zone: ZoneId, x: number, z: number): [number, number] {
      let nx = x;
      let nz = z;
      const playerRadius = 0.52;

      if (zone === 'cantina') {
        const maxR = 13.1;
        const dist = Math.hypot(nx, nz);
        const inDoorPortal = Math.abs(nx) < 1.35 && nz < -11.5;
        if (dist > maxR && !inDoorPortal) {
          nx = (nx / dist) * maxR;
          nz = (nz / dist) * maxR;
        }
        [nx, nz] = applyColliderList(nx, nz, playerRadius, cantinaCircles, cantinaBoxes);
      } else if (zone === 'casino') {
        const maxR = 14.4;
        const dist = Math.hypot(nx, nz);
        const inDoorPortal = Math.abs(nx) < 1.5 && nz < -12.5;
        if (dist > maxR && !inDoorPortal) {
          nx = (nx / dist) * maxR;
          nz = (nz / dist) * maxR;
        }
        [nx, nz] = applyColliderList(nx, nz, playerRadius, casinoData.circles, casinoData.boxes);
      } else if (zone === 'jundland') {
        const trailCx = Math.sin(nz * 0.055) * 4.2;
        nx = THREE.MathUtils.clamp(nx, trailCx - 16.5, trailCx + 16.5);
        nz = THREE.MathUtils.clamp(nz, -65.5, 44.5);
        [nx, nz] = applyColliderList(nx, nz, playerRadius, jundlandData.circles, jundlandData.boxes);
        for (const e of jundlandData.enemies) {
          if (!e.alive) continue;
          const dx = nx - e.x;
          const dz = nz - e.z;
          const d = Math.hypot(dx, dz);
          if (d < 0.95 && d > 0.0001) {
            nx = e.x + (dx / d) * 0.95;
            nz = e.z + (dz / d) * 0.95;
          }
        }
      } else if (zone === 'mos_espa') {
        // Ground-floor Mos Espa City Plaza (z = 57..90) + Ground-floor Arena Lobby (z = 41.2..57)
        nx = THREE.MathUtils.clamp(nx, -24.5, 24.5);
        const inReturnGate = Math.abs(nx) < 3.6;
        nz = THREE.MathUtils.clamp(nz, 41.3, inReturnGate ? 90.2 : 88.8);
        [nx, nz] = applyColliderList(nx, nz, playerRadius, mosEspaData.circles, mosEspaData.boxes);
      } else {
        nx = THREE.MathUtils.clamp(nx, -87.2, 89.2);
        nz = THREE.MathUtils.clamp(nz, -70, 102.8);

        // Block walking through the sheer walls under the West Bazaar Rooftop Terrace from ground level
        if (game.py < 2.2) {
          const inStairOpening = nz >= 9.6 && nz <= 14.4;
          if (!inStairOpening && nx > -30.8 && nx < -17.8 && nz > -20.5 && nz < 16.5) {
            const dEast = Math.abs(nx - -17.8);
            const dWest = Math.abs(nx - -30.8);
            const dNorth = Math.abs(nz - -20.5);
            const dSouth = Math.abs(nz - 16.5);
            const m = Math.min(dEast, dWest, dNorth, dSouth);
            if (m === dEast) nx = -17.8;
            else if (m === dWest) nx = -30.8;
            else if (m === dNorth) nz = -20.5;
            else nz = 16.5;
          }
        }

        const bayDx = nx - 26;
        const bayDz = nz + 10;
        const bayDist = Math.hypot(bayDx, bayDz);
        const inWestGate = nx < 16.5 && Math.abs(bayDz) < 3.1;
        if (!inWestGate && bayDist > 12.1 && bayDist < 14.9 && bayDist > 0.0001) {
          const pushRadius = bayDist < 13.5 ? 12.1 : 14.9;
          nx = 26 + (bayDx / bayDist) * pushRadius;
          nz = -10 + (bayDz / bayDist) * pushRadius;
        }

        [nx, nz] = applyColliderList(nx, nz, playerRadius, spaceCircles, spaceBoxes);
        for (const e of enemies) {
          if (!e.alive) continue;
          const dx = nx - e.x;
          const dz = nz - e.z;
          const d = Math.hypot(dx, dz);
          const minD = 0.95;
          if (d < minD && d > 0.0001) {
            nx = e.x + (dx / d) * minD;
            nz = e.z + (dz / d) * minD;
          }
        }
      }
      return [nx, nz];
    }

    // Reusable temp vectors for GC-free loop
    const _vForward = new THREE.Vector3();
    const _vRight = new THREE.Vector3();
    const _vProj = new THREE.Vector3();
    const _vCamTarget = new THREE.Vector3();
    const _vDesiredCam = new THREE.Vector3();

    // ------------------------------------------------------------------------
    // MAIN SIMULATION & 640x480 RENDER LOOP
    // ------------------------------------------------------------------------
    const startPerfMs = performance.now();
    let lastPerfMs = startPerfMs;
    let frameCounter = 0;
    let frameId = 0;
    let disposed = false;
    let hudAccumulator = 0;
    let broadcastAccumulator = 0.05;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    // Advance 45-minute Tatooine day/night cycle & update dynamic lighting/sky/shadows
    const _vFollowOffset = new THREE.Vector3(0, 2.2, 0);
    const texelWorldSize = (shadowHalfExtent * 2) / shadowMapSize;
    const gamepadEdge = createGamepadEdgeState();

    function tick() {
      if (disposed) return;
      const nowMs = performance.now();
      const rawFrameMs = Math.max(0.1, nowMs - lastPerfMs);
      lastPerfMs = nowMs;
      const dt = Math.min(rawFrameMs / 1000, 0.05);
      const elapsed = (nowMs - startPerfMs) / 1000;
      frameCounter += 1;

      const gp: XboxGamepadInput = pollXboxGamepad(gamepadEdge, nowMs);
      if (gp.connected !== gamepadConnectedRef.current) {
        gamepadConnectedRef.current = gp.connected;
        setGamepadConnected(gp.connected);
        if (gp.connected) {
          showToast('Xbox / Retroid Controller Active', 2.2);
        }
      }
      if (gp.connected) {
        const anyGpAction =
          gp.justPressedA ||
          gp.justPressedB ||
          gp.justPressedX ||
          gp.justPressedY ||
          gp.justFired ||
          gp.justPressedStart ||
          gp.justPressedLT ||
          gp.justPressedLB ||
          gp.justPressedRB;
        if (anyGpAction) {
          audio.init();
          announcer.unlock();
        }
        const overlayActive =
          !startedRef.current ||
          pausedStateRef.current ||
          hasDialogueRef.current ||
          game.modalLocked;
        if (overlayActive) {
          if (gp.dpadDir) {
            moveFocusInActiveOverlay(gp.dpadDir);
          }
          if (gp.justPressedStart) {
            if (!startedRef.current) {
              setStarted(true);
            } else {
              setDialogue(null);
              game.activeDialogueNpcId = null;
              setTaxiModalOpen(false);
              setBettingModalOpen(false);
              setTicketModalOpen(false);
              setSabaccModalOpen(false);
              setDroidPickerOpen(false);
              setPaused((p) => !p);
            }
          } else if (pausedStateRef.current && (gp.justPressedLB || gp.justPressedRB)) {
            const tabs: ('gear' | 'class' | 'multiplayer')[] = ['gear', 'class', 'multiplayer'];
            const curIdx = tabs.indexOf(menuTabRef.current);
            const dir = gp.justPressedRB ? 1 : -1;
            setMenuTab(tabs[(curIdx + dir + tabs.length) % tabs.length]);
          } else if (gp.justPressedA) {
            const activeEl = document.activeElement as HTMLElement | null;
            const inOverlay = activeEl?.closest('[role="dialog"], [data-gamepad-overlay="true"]');
            if (inOverlay && activeEl && typeof activeEl.click === 'function') {
              activeEl.click();
            } else if (!startedRef.current) {
              setStarted(true);
            } else if (hasDialogueRef.current) {
              const dlgBtn = document.querySelector<HTMLButtonElement>(
                '[role="dialog"][aria-label="Conversation"] .modal-scroll button'
              );
              dlgBtn?.click();
            }
          } else if (gp.justPressedB && startedRef.current) {
            if (hasDialogueRef.current) {
              engineBridgeRef.current.triggerAction?.('close');
            } else if (game.modalLocked) {
              setTaxiModalOpen(false);
              setBettingModalOpen(false);
              setTicketModalOpen(false);
              setSabaccModalOpen(false);
              setDroidPickerOpen(false);
            } else if (pausedStateRef.current) {
              setPaused(false);
            }
          }
        } else {
          if (gp.justPressedStart) {
            setPaused(true);
          } else if (gp.justPressedSelect) {
            setRadarOpen((r) => !r);
          } else if (gp.justPressedA) {
            handleInteract();
          } else if (gp.justPressedB) {
            if (game.seatedSeatId) standUpFromSpectatorSeat();
            else toggleHolster();
          } else if (gp.justPressedX) {
            if (game.aimTimer > 0 && game.energy < game.maxEnergy * 0.65) {
              triggerBlasterVent();
            } else {
              engineBridgeRef.current.useBacta?.();
            }
          } else if (gp.justPressedY) {
            if (game.seatedSeatId) {
              engineBridgeRef.current.lookAtPodium?.();
            } else {
              engineBridgeRef.current.useCompanionPerk?.();
            }
          } else if (gp.justPressedLT) {
            if (game.seatedSeatId) {
              const nextMode: SpectatorCamMode =
                game.spectatorCamMode === 'stand'
                  ? 'trackside'
                  : game.spectatorCamMode === 'trackside'
                  ? 'follow'
                  : 'stand';
              engineBridgeRef.current.setSpectatorCamMode?.(nextMode);
            } else {
              toggleFirstPersonRef.current();
            }
          } else if (gp.justPressedRB && game.seatedSeatId) {
            engineBridgeRef.current.cycleTracksideCam?.();
          } else if (gp.justPressedR3 && game.seatedSeatId) {
            engineBridgeRef.current.lookAtPodium?.();
          }
          if (gp.justFired || (gp.fireHeld && game.fireCooldown <= 0)) {
            firePlayerBlaster();
          }
        }
      }

      if (!game.paused && !isSoftwareGl) {
        if (recordPerfSample(perfGovernor, rawFrameMs, elapsed)) {
          perfCfg = getPerfConfig(perfGovernor.tier);
          applyRendererPixelRatio(perfCfg.pixelRatioCap);
          desertMotes.visible = perfCfg.ambientParticlesEnabled;
        }
      }

      // Advance 45-minute (2700s) Tatooine day/night cycle smoothly (reconciled to server host when online)
      if (!game.paused || (serverWorldSynced && mpClient.isConnected())) {
        game.dayTime = (game.dayTime + dt / DAY_NIGHT_DURATION_SEC) % 1;
      }
      computeDayNightState(game.dayTime, dayNight);
      const isOutdoorZone = ZONES[game.zone].fogType !== 'exp2';
      if (isOutdoorZone) {
        dynamicSky.group.visible = true;
        hemiLight.color.copy(dayNight.hemiSkyColor);
        hemiLight.groundColor.copy(dayNight.hemiGroundColor);
        hemiLight.intensity = dayNight.hemiIntensity;
        fillLight.color.copy(dayNight.fillColor);
        fillLight.intensity = dayNight.fillIntensity;
        keySun.color.copy(dayNight.sunColor);
        keySun.intensity = dayNight.sunIntensity;
        renderer.toneMappingExposure = dayNight.exposure;
        if (scene.background instanceof THREE.Color) {
          scene.background.copy(dayNight.fogColor);
        }
        if (scene.fog instanceof THREE.Fog) {
          const zDef = ZONES[game.zone];
          scene.fog.color.copy(dayNight.fogColor);
          scene.fog.near = (zDef.fogNear ?? 38) * dayNight.fogNearScale;
          scene.fog.far = (zDef.fogFar ?? 162) * dayNight.fogFarScale;
        }
        // Texel-snapped shadow camera tracking player eliminates shadow crawling/shimmering
        const snapX = Math.round(game.px / texelWorldSize) * texelWorldSize;
        const snapZ = Math.round(game.pz / texelWorldSize) * texelWorldSize;
        keySun.target.position.set(snapX, 0, snapZ);
        keySun.position.set(
          snapX + dayNight.keyLightDir.x * 72,
          Math.max(12, dayNight.keyLightDir.y * 72),
          snapZ + dayNight.keyLightDir.z * 72
        );
        // Modulate outdoor practical lights (subtle by day, rich & glowing at dusk/night)
        const pBoost = dayNight.practicalBoost;
        for (let i = 0; i < outdoorPracticalLights.length; i++) {
          const entry = outdoorPracticalLights[i];
          entry.light.intensity = entry.baseIntensity * pBoost;
        }
      }

      // Ambient animations & NPC head tracking
      fanBlades.rotation.y += dt * 3.4;
      holoPyramid.rotation.y += dt * 1.4;
      holoPyramid.position.y = 1.75 + Math.sin(elapsed * 2.5) * 0.08;
      vaporatorVanes.forEach((v, idx) => {
        v.rotation.y += dt * (1.8 + idx * 0.25);
      });
      barLanternLight.intensity = 17 + Math.sin(elapsed * 7.2) * 1.4;
      lanternHalo.scale.setScalar(2.5 + Math.sin(elapsed * 6.5) * 0.18);
      shuttleThrusterLight.intensity = (14 + Math.sin(elapsed * 12) * 2.0) * (isOutdoorZone ? Math.max(0.45, dayNight.practicalBoost) : 1);

      if (game.zone === 'cantina') {
        const cArr = cantinaMoteGeo.attributes.position.array as Float32Array;
        for (let i = 0; i < cantinaMoteCount; i++) {
          cArr[i * 3 + 1] += dt * 0.18;
          cArr[i * 3] += Math.sin(elapsed * 0.8 + i) * dt * 0.08;
          if (cArr[i * 3 + 1] > 5.0) cArr[i * 3 + 1] = 0.6;
        }
        cantinaMoteGeo.attributes.position.needsUpdate = true;

        const lookHead = (headObj: THREE.Group, npcX: number, npcZ: number, baseYaw: number, idleRate: number) => {
          const dx = game.px - npcX;
          const dz = game.pz - npcZ;
          const dist = Math.hypot(dx, dz);
          let targetY = Math.sin(elapsed * idleRate) * 0.32;
          if (dist < 6.5) {
            let rel = Math.atan2(dx, dz) - baseYaw;
            while (rel > Math.PI) rel -= Math.PI * 2;
            while (rel < -Math.PI) rel += Math.PI * 2;
            targetY = THREE.MathUtils.clamp(rel, -0.75, 0.75);
          }
          headObj.rotation.y += (targetY - headObj.rotation.y) * Math.min(1, dt * 5);
        };
        lookHead(bartenderRig.head, NPCS.bartender_droid.pos[0], NPCS.bartender_droid.pos[2], NPCS.bartender_droid.yaw, 0.9);
        lookHead(hunterRig.head, NPCS.hooded_hunter.pos[0], NPCS.hooded_hunter.pos[2], NPCS.hooded_hunter.yaw, 0.55);
        hunterRig.head.rotation.x = Math.sin(elapsed * 1.4) * 0.04;

        const animateCitizenStride = (c: CitizenActor, amp: number) => {
          const ph = c.angle * 5.2;
          c.leftLeg.rotation.x = -Math.sin(ph) * amp;
          c.rightLeg.rotation.x = Math.sin(ph) * amp;
          // Right-hand rule: +rx bends shin backward toward -Z; -rx bends elbow forward toward +Z
          if (c.leftShin) c.leftShin.rotation.x = Math.max(0, -Math.sin(ph - 0.8)) * (amp * 1.65);
          if (c.rightShin) c.rightShin.rotation.x = Math.max(0, Math.sin(ph - 0.8)) * (amp * 1.65);
          c.leftArm.rotation.x = Math.sin(ph) * (amp * 0.72);
          if (c.leftForearm) c.leftForearm.rotation.x = -0.32 - Math.max(0, -Math.sin(ph)) * 0.24;
          if (!c.hasParasol) {
            c.rightArm.rotation.x = -Math.sin(ph) * (amp * 0.72);
            if (c.rightForearm) c.rightForearm.rotation.x = -0.32 - Math.max(0, Math.sin(ph)) * 0.24;
          }
          if (c.torso) {
            c.torso.position.y = 0.88 + Math.abs(Math.cos(ph)) * 0.032;
            c.torso.rotation.y = Math.sin(ph) * 0.08;
            c.torso.rotation.z = Math.sin(ph) * 0.03;
            c.torso.rotation.x = 0.05;
          }
          if (c.coatTail) {
            c.coatTail.rotation.x = 0.14 + Math.sin(ph * 2 - 0.5) * 0.06;
          }
        };

        for (const c of cantinaCitizens) {
          if (c.speed > 0 && c.patrolRadius > 0) {
            c.angle += dt * c.speed;
            const nx = c.homeX + Math.cos(c.angle) * c.patrolRadius;
            const nz = c.homeZ + Math.sin(c.angle) * c.patrolRadius;
            const yaw = Math.atan2(-Math.sin(c.angle), Math.cos(c.angle));
            c.group.position.set(nx, 0, nz);
            c.group.rotation.y = yaw;
            animateCitizenStride(c, 0.42);
          } else {
            c.head.rotation.y = Math.sin(elapsed * 0.7 + c.homeX) * 0.28;
            if (c.torso) c.torso.position.y = 0.88 + Math.sin(elapsed * 2.1 + c.homeX) * 0.012;
          }
        }
      } else if (game.zone === 'spaceport') {
        if (perfCfg.ambientParticlesEnabled) {
          const dArr = desertMoteGeo.attributes.position.array as Float32Array;
          for (let i = 0; i < desertMoteCount; i++) {
            dArr[i * 3] += dt * (0.45 + (i % 3) * 0.15);
            dArr[i * 3 + 1] += Math.sin(elapsed * 1.1 + i) * dt * 0.12;
            if (dArr[i * 3] > 34) dArr[i * 3] = -34;
          }
          desertMoteGeo.attributes.position.needsUpdate = true;
        }

        const mdx = game.px - NPCS.dock_mechanic.pos[0];
        const mdz = game.pz - NPCS.dock_mechanic.pos[2];
        const mDist = Math.hypot(mdx, mdz);
        let mTargetY = Math.sin(elapsed * 0.8) * 0.28;
        if (mDist < 6.5) {
          let rel = Math.atan2(mdx, mdz) - NPCS.dock_mechanic.yaw;
          while (rel > Math.PI) rel -= Math.PI * 2;
          while (rel < -Math.PI) rel += Math.PI * 2;
          mTargetY = THREE.MathUtils.clamp(rel, -0.75, 0.75);
        }
        mechRig.head.rotation.y += (mTargetY - mechRig.head.rotation.y) * Math.min(1, dt * 5);

        for (const sk of skySkiffs) {
          sk.group.position.x += dt * sk.speed * sk.dir;
          sk.group.position.y = sk.baseY + Math.sin(elapsed * 0.9 + sk.baseZ) * 0.55;
          if (sk.dir > 0 && sk.group.position.x > 85) sk.group.position.x = -85;
          if (sk.dir < 0 && sk.group.position.x < -85) sk.group.position.x = 85;
        }

        const animateOutdoorCitizen = (c: CitizenActor, amp: number, idleRate: number) => {
          if (c.speed > 0 && c.patrolRadius > 0) {
            c.angle += dt * c.speed;
            const nx = c.homeX + Math.cos(c.angle) * c.patrolRadius;
            const nz = c.homeZ + Math.sin(c.angle) * c.patrolRadius;
            const yaw = Math.atan2(-Math.sin(c.angle), Math.cos(c.angle));
            c.group.position.set(nx, 0, nz);
            c.group.rotation.y = yaw;
            const ph = c.angle * 5.2;
            c.leftLeg.rotation.x = -Math.sin(ph) * amp;
            c.rightLeg.rotation.x = Math.sin(ph) * amp;
            if (c.leftShin) c.leftShin.rotation.x = Math.max(0, -Math.sin(ph - 0.8)) * (amp * 1.65);
            if (c.rightShin) c.rightShin.rotation.x = Math.max(0, Math.sin(ph - 0.8)) * (amp * 1.65);
            c.leftArm.rotation.x = Math.sin(ph) * (amp * 0.72);
            if (c.leftForearm) c.leftForearm.rotation.x = -0.32 - Math.max(0, -Math.sin(ph)) * 0.24;
            if (!c.hasParasol) {
              c.rightArm.rotation.x = -Math.sin(ph) * (amp * 0.72);
              if (c.rightForearm) c.rightForearm.rotation.x = -0.32 - Math.max(0, Math.sin(ph)) * 0.24;
            }
            if (c.torso) {
              c.torso.position.y = 0.88 + Math.abs(Math.cos(ph)) * 0.032;
              c.torso.rotation.y = Math.sin(ph) * 0.08;
              c.torso.rotation.z = Math.sin(ph) * 0.03;
              c.torso.rotation.x = 0.05;
            }
            if (c.coatTail) {
              c.coatTail.rotation.x = 0.14 + Math.sin(ph * 2 - 0.5) * 0.06;
            }
          } else {
            c.head.rotation.y = Math.sin(elapsed * idleRate + c.homeX) * 0.26;
            if (c.torso) c.torso.position.y = 0.88 + Math.sin(elapsed * 2.1 + c.homeX) * 0.012;
          }
        };

        for (const c of spaceCitizens) {
          animateOutdoorCitizen(c, 0.44, 0.7);
        }
      } else if (game.zone === 'jundland') {
        jundlandData.vaporatorVanes.forEach((v, idx) => {
          v.rotation.y += dt * (1.7 + idx * 0.3);
        });
        for (const sk of jundlandData.skySkiffs) {
          sk.group.position.x += dt * sk.speed * sk.dir;
          sk.group.position.y = sk.baseY + Math.sin(elapsed * 1.1 + sk.baseZ) * 0.45;
          if (sk.dir > 0 && sk.group.position.x > 75) sk.group.position.x = -75;
          if (sk.dir < 0 && sk.group.position.x < -75) sk.group.position.x = 75;
        }
        eisleyExpansion.radarDish.rotation.y += dt * 0.55;
      } else if (game.zone === 'casino') {
        for (const hr of casinoData.holoRings) {
          hr.rotation.z += dt * 1.1;
          hr.position.y = 1.68 + Math.sin(elapsed * 2.2) * 0.08;
        }
        for (const sm of casinoData.slotMachines) {
          if (sm.leverPivot.rotation.x > 0.01) {
            sm.leverPivot.rotation.x = THREE.MathUtils.lerp(sm.leverPivot.rotation.x, 0, dt * 5);
          }
          if (sm.reelsSpinning) {
            sm.spinTimer -= dt;
            for (let i = 0; i < 3; i++) {
              sm.reelAngles[i] += dt * sm.reelSpeeds[i];
              sm.reels[i].rotation.x = sm.reelAngles[i];
            }
            if (sm.spinTimer <= 0) {
              sm.reelsSpinning = false;
              const slice = (Math.PI * 2) / 8;
              for (let i = 0; i < 3; i++) {
                sm.reels[i].rotation.x = sm.resultIndices[i] * slice;
              }
              const [r1, r2, r3] = sm.resultIndices;
              let payout = 0;
              let msg = '';
              if (r1 === r2 && r2 === r3) {
                payout = sm.cost * 25;
                msg = `JACKPOT! 3x Matching Symbols! Won ${payout} CR!`;
                audio.playQuestFanfare();
                sm.jackpotLight.intensity = 25;
                spawnSparks(sm.pos.clone().add(new THREE.Vector3(0, 0.6, 0.4)), 0xfbbf24, 12);
              } else if (r1 === r2 || r2 === r3 || r1 === r3) {
                payout = Math.floor(sm.cost * 3.5);
                msg = `Match! Won ${payout} CR!`;
                audio.playBlip(980);
                sm.jackpotLight.intensity = 10;
                spawnSparks(sm.pos.clone().add(new THREE.Vector3(0, 0.6, 0.4)), 0x38bdf8, 6);
              } else if (r1 === 6 || r2 === 6 || r3 === 6) {
                payout = Math.floor(sm.cost * 2.0);
                msg = `Sylop Wild Bonus! Won ${payout} CR!`;
                audio.playBlip(780);
              } else {
                msg = 'No match. Better luck next spin!';
                audio.playBlip(210);
              }
              if (payout > 0) {
                game.credits += payout;
                setHud((prev) => ({ ...prev, credits: game.credits }));
              }
              showToast(msg, 2.8);
            }
          } else if (sm.jackpotLight.intensity > 0.05) {
            sm.jackpotLight.intensity = THREE.MathUtils.lerp(sm.jackpotLight.intensity, 0, dt * 2.5);
          }
        }
        for (const c of casinoData.citizens) {
          if (c.speed > 0 && c.patrolRadius > 0) {
            c.angle += dt * c.speed;
            const nx = c.homeX + Math.cos(c.angle) * c.patrolRadius;
            const nz = c.homeZ + Math.sin(c.angle) * c.patrolRadius;
            c.group.position.set(nx, 0, nz);
            c.group.rotation.y = Math.atan2(-Math.sin(c.angle), Math.cos(c.angle));
            const ph = c.angle * 5.0;
            c.leftLeg.rotation.x = -Math.sin(ph) * 0.38;
            c.rightLeg.rotation.x = Math.sin(ph) * 0.38;
            if (c.leftShin) c.leftShin.rotation.x = Math.max(0, -Math.sin(ph - 0.8)) * 0.65;
            if (c.rightShin) c.rightShin.rotation.x = Math.max(0, Math.sin(ph - 0.8)) * 0.65;
            c.leftArm.rotation.x = Math.sin(ph) * 0.28;
            if (c.leftForearm) c.leftForearm.rotation.x = -0.3;
            if (!c.hasParasol) {
              c.rightArm.rotation.x = -Math.sin(ph) * 0.28;
              if (c.rightForearm) c.rightForearm.rotation.x = -0.3;
            }
            if (c.torso) {
              c.torso.position.y = 0.88 + Math.abs(Math.cos(ph)) * 0.028;
              c.torso.rotation.y = Math.sin(ph) * 0.07;
            }
            if (c.coatTail) c.coatTail.rotation.x = 0.12 + Math.sin(ph * 2) * 0.05;
          } else {
            c.head.rotation.y = Math.sin(elapsed * 0.9 + c.homeX) * 0.25;
            if (c.torso) c.torso.position.y = 0.88 + Math.sin(elapsed * 2.1 + c.homeX) * 0.012;
          }
        }
      } else if (game.zone === 'mos_espa') {
        for (const c of mosEspaData.citizens) {
          if (c.speed > 0 && c.patrolRadius > 0) {
            c.angle += dt * c.speed;
            const nx = c.homeX + Math.cos(c.angle) * c.patrolRadius;
            const nz = c.homeZ + Math.sin(c.angle) * c.patrolRadius;
            const yaw = Math.atan2(-Math.sin(c.angle), Math.cos(c.angle));
            c.group.position.set(nx, 0, nz);
            c.group.rotation.y = yaw;
            const ph = c.angle * 5.0;
            c.leftLeg.rotation.x = -Math.sin(ph) * 0.4;
            c.rightLeg.rotation.x = Math.sin(ph) * 0.4;
            if (c.leftShin) c.leftShin.rotation.x = Math.max(0, -Math.sin(ph - 0.8)) * 0.68;
            if (c.rightShin) c.rightShin.rotation.x = Math.max(0, Math.sin(ph - 0.8)) * 0.68;
            c.leftArm.rotation.x = Math.sin(ph) * 0.3;
            if (c.leftForearm) c.leftForearm.rotation.x = -0.3;
            if (!c.hasParasol) {
              c.rightArm.rotation.x = -Math.sin(ph) * 0.3;
              if (c.rightForearm) c.rightForearm.rotation.x = -0.3;
            }
            if (c.torso) {
              c.torso.position.y = 0.88 + Math.abs(Math.cos(ph)) * 0.03;
              c.torso.rotation.y = Math.sin(ph) * 0.07;
            }
            if (c.coatTail) c.coatTail.rotation.x = 0.12 + Math.sin(ph * 2) * 0.05;
          } else {
            c.head.rotation.y = Math.sin(elapsed * 0.8 + c.homeX) * 0.25;
            if (c.torso) c.torso.position.y = 0.88 + Math.sin(elapsed * 2.1 + c.homeX) * 0.012;
          }
        }
      }

      // Animate Star Wars Droids, Aliens & Proximity Ambient Voices for active zone
      for (const d of zoneDroids[game.zone]) {
        d.phase += dt;
        if (d.kind === 'astromech_blue' || d.kind === 'astromech_red' || d.kind === 'astromech_ochre') {
          if (d.head) d.head.rotation.y = Math.sin(elapsed * 0.85 + d.phase) * 0.85;
          if (d.blinkMat) {
            const on = Math.sin(elapsed * 4.5 + d.phase) > 0;
            d.blinkMat.color.setHex(on ? (d.kind === 'astromech_red' ? 0xfbbf24 : 0xef4444) : 0x3b0d0d);
          }
        } else if (d.kind === 'protocol_gold' || d.kind === 'protocol_silver') {
          if (d.head) d.head.rotation.y = Math.sin(elapsed * 0.65 + d.phase) * 0.42;
        } else if (d.kind === 'hover_probe') {
          if (d.head) {
            d.head.position.y = d.baseY + Math.sin(elapsed * 2.2 + d.phase) * 0.22;
            d.head.rotation.y += dt * 0.9;
          }
        } else if (d.kind === 'mouse' && d.patrolDist && d.speed) {
          const offset = Math.sin(elapsed * (d.speed / d.patrolDist) + d.phase) * d.patrolDist;
          const dir = Math.cos(elapsed * (d.speed / d.patrolDist) + d.phase) >= 0 ? 1 : -1;
          d.group.position.x = d.baseX + (d.patrolAxis === 'x' ? offset : 0);
          d.group.position.z = d.baseZ + (d.patrolAxis === 'z' ? offset : 0);
          d.group.rotation.y = d.patrolAxis === 'x' ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : dir > 0 ? 0 : Math.PI;
        }
      }
      for (const a of zoneAliens[game.zone]) {
        a.head.rotation.y = Math.sin(elapsed * 0.72 + a.phase) * 0.34;
        if (a.lekku) {
          a.lekku.rotation.z = Math.sin(elapsed * 1.4 + a.phase) * 0.05;
        }
      }
      if (!game.paused && !mutedRef.current) {
        for (const v of zoneVoices[game.zone]) {
          v.cooldown -= dt;
          if (v.cooldown <= 0) {
            v.cooldown = v.minDelay + Math.random() * (v.maxDelay - v.minDelay);
            const dist = Math.hypot(game.px - v.x, game.pz - v.z);
            if (dist < v.radius) {
              const falloff = Math.max(0.12, 1 - dist / v.radius);
              audio.playAlienChatter(v.kind, falloff * 0.65);
            }
          }
        }
      }

      // Podrace simulation, night stadium lighting, audio & robotic English announcer in Mos Espa
      if (!game.paused && game.zone === 'mos_espa') {
        podraceCtrl.update(
          dt,
          elapsed,
          true,
          camera.position,
          mutedRef.current,
          Boolean(game.seatedSeatId),
          (msg, payout, won) => {
            game.credits += payout;
            if (won) audio.playQuestFanfare();
            else audio.playBlip(260);
            showToast(msg, 3.8);
          },
          dayNight.nightFactor
        );
        announcer.update(podraceCtrl.getHudSnapshot(), {
          inMosEspa: true,
          muted: mutedRef.current,
          paused: game.paused,
        });
      } else {
        podraceCtrl.muteAudio();
        if (game.zone !== 'mos_espa' || game.paused || mutedRef.current) {
          if (frameCounter % 15 === 0) announcer.stop();
        }
      }

      if (!game.paused && !game.transitioning) {
        // Cooldowns, weapon draw/holster/recoil/vent & energy regen
        game.fireCooldown = Math.max(0, game.fireCooldown - dt);
        game.aimTimer = Math.max(0, game.aimTimer - dt);
        game.muzzleFlashTimer = Math.max(0, game.muzzleFlashTimer - dt);
        game.ventTimer = Math.max(0, game.ventTimer - dt);
        game.recoilKick *= Math.exp(-15 * dt);
        game.lookSwayX *= Math.exp(-9 * dt);
        game.lookSwayY *= Math.exp(-9 * dt);
        if (game.gunDrawn && game.aimTimer <= 0 && game.holsterIdleTimer > 0) {
          game.holsterIdleTimer -= dt;
          if (game.holsterIdleTimer <= 0) {
            game.gunDrawn = false;
            audio.playHolster(false);
          }
        }
        const drawTarget = game.gunDrawn ? 1 : 0;
        game.drawBlend += (drawTarget - game.drawBlend) * (1 - Math.exp(-14 * dt));
        const aimTarget = game.aimTimer > 0 && game.gunDrawn ? 1 : 0;
        game.aimBlend += (aimTarget - game.aimBlend) * (1 - Math.exp(-18 * dt));
        game.companionCooldown = Math.max(0, game.companionCooldown - dt);
        game.companionBuffSec = Math.max(0, game.companionBuffSec - dt);
        const droidPerksNow = computeDroidPerks(game.companionDroid, game.companionBuffSec);
        game.energy = Math.min(
          game.maxEnergy,
          game.energy + (15 + game.energyRegenBonus) * droidPerksNow.energyRegenMult * dt
        );

        // Diegetic energy glow on both 3rd-person and 1st-person blaster power cells
        const eRatio = THREE.MathUtils.clamp(game.energy / game.maxEnergy, 0, 1);
        const clsBoltHex = getClassDef(game.classId).boltColorHex;
        if (eRatio > 0.35) {
          _cEnergy.setHex(clsBoltHex);
        } else if (eRatio > 0.14) {
          _cEnergy.setHex(0xfbbf24);
        } else {
          const pulse = Math.sin(elapsed * 18) > 0;
          _cEnergy.setHex(pulse ? 0xff453a : 0x7f1d1d);
        }
        fpvBlaster.energyBarMat.color.copy(_cEnergy);
        if (playerRig.energyBarMat) playerRig.energyBarMat.color.copy(_cEnergy);

        // Swap sculpted DL-18 cleanly between right hip holster and right hand
        const showInHand = game.drawBlend > 0.18;
        if (playerRig.handWeapon) playerRig.handWeapon.visible = showInHand;
        if (playerRig.holsterWeapon) playerRig.holsterWeapon.visible = !showInHand;
        const flashOn = game.muzzleFlashTimer > 0;
        const flashScale = 0.8 + Math.random() * 0.55;
        fpvBlaster.muzzleFlash.visible = flashOn && game.firstPerson && !game.seatedSeatId;
        fpvBlaster.muzzleFlash.scale.setScalar(flashScale);
        fpvBlaster.muzzleLight.intensity = flashOn && game.firstPerson && !game.seatedSeatId ? 18 : 0;
        if (playerRig.muzzleFlash) {
          playerRig.muzzleFlash.visible = flashOn && !game.firstPerson && !game.seatedSeatId;
          playerRig.muzzleFlash.scale.setScalar(flashScale);
        }

        if (game.toastTimer > 0) {
          game.toastTimer -= dt;
          if (game.toastTimer <= 0) game.toast = null;
        }
        if (game.rideAnimTimer > 0) {
          game.rideAnimTimer = Math.max(0, game.rideAnimTimer - dt);
        }

        // Camera orbit Q / E & Right-Stick Xbox / Retroid Pocket look
        if (game.seatedSeatId) {
          const seat = MOS_ESPA_SEATS.find((s) => s.id === game.seatedSeatId);
          const baseYaw = seat?.lookYaw ?? 0;
          if (keys['KeyQ'] || keys['ArrowLeft']) game.camYaw = Math.min(baseYaw + 1.75, game.camYaw + dt * 1.75);
          if (keys['KeyE'] || keys['ArrowRight']) game.camYaw = Math.max(baseYaw - 1.75, game.camYaw - dt * 1.75);
          if (keys['KeyS'] || keys['ArrowDown']) game.fpvPitch = Math.max(-1.12, game.fpvPitch - dt * 1.35);
          if (keys['KeyW'] || keys['ArrowUp']) game.fpvPitch = Math.min(0.42, game.fpvPitch + dt * 1.35);
          if (gp.connected && (Math.abs(gp.lookX) > 0 || Math.abs(gp.lookY) > 0)) {
            game.camYaw = THREE.MathUtils.clamp(game.camYaw - gp.lookX * dt * 2.1, baseYaw - 1.75, baseYaw + 1.75);
            game.fpvPitch = THREE.MathUtils.clamp(game.fpvPitch - gp.lookY * dt * 1.45, -1.12, 0.42);
          }
        } else {
          if (keys['KeyQ']) game.camYaw += dt * 2.2;
          if (keys['KeyE']) game.camYaw -= dt * 2.2;
          if (gp.connected && (Math.abs(gp.lookX) > 0 || Math.abs(gp.lookY) > 0)) {
            game.camYaw -= gp.lookX * dt * 2.6;
            if (game.firstPerson) {
              game.fpvPitch = THREE.MathUtils.clamp(game.fpvPitch - gp.lookY * dt * 1.7, -0.68, 0.68);
            } else {
              game.camPitch = THREE.MathUtils.clamp(game.camPitch + gp.lookY * dt * 1.5, 0.08, 0.72);
            }
          }
        }

        // Player Movement (Locked while seated in stands or while Taxi/Betting modal is focused)
        let moveF = 0;
        let moveS = 0;
        if (!game.seatedSeatId && !game.modalLocked) {
          if (keys['KeyW'] || keys['ArrowUp']) moveF += 1;
          if (keys['KeyS'] || keys['ArrowDown']) moveF -= 1;
          if (keys['KeyA'] || keys['ArrowLeft']) moveS -= 1;
          if (keys['KeyD'] || keys['ArrowRight']) moveS += 1;

          const touchVec = touchAnalogRef.current;
          const touchMag = Math.hypot(touchVec.x, touchVec.y);
          if (touchMag > 0.12) {
            moveS += touchVec.x;
            moveF -= touchVec.y;
          }
          if (gp.connected && (Math.abs(gp.moveX) > 0 || Math.abs(gp.moveY) > 0)) {
            moveS += gp.moveX;
            moveF += gp.moveY;
          }
        }

        const inputMag = Math.hypot(moveF, moveS);
        const isMoving = inputMag > 0.08;
        const touchMag = Math.hypot(touchAnalogRef.current.x, touchAnalogRef.current.y);
        const gpMag = gp.connected ? Math.hypot(gp.moveX, gp.moveY) : 0;
        const analogSprint =
          !game.seatedSeatId &&
          !game.modalLocked &&
          (touchMag > 0.85 || gp.sprintHeld);
        const sprinting = Boolean(keys['ShiftLeft'] || keys['ShiftRight'] || analogSprint);
        const activeStickMag = Math.max(touchMag, gpMag);
        const speedScale = activeStickMag > 0.12 && !keys['KeyW'] && !keys['KeyS'] && !keys['KeyA'] && !keys['KeyD']
          ? Math.min(1, activeStickMag)
          : 1;
        const droidSpeedMult = computeDroidPerks(game.companionDroid, game.companionBuffSec).speedMult;
        const speed = (sprinting ? 9.4 : 6.0) * getClassDef(game.classId).speedMultiplier * droidSpeedMult * speedScale;

        if (isMoving) {
          _vForward.set(-Math.sin(game.camYaw), 0, -Math.cos(game.camYaw));
          _vRight.set(Math.cos(game.camYaw), 0, -Math.sin(game.camYaw));
          const vx = _vForward.x * moveF + _vRight.x * moveS;
          const vz = _vForward.z * moveF + _vRight.z * moveS;
          const len = Math.hypot(vx, vz) || 1;
          const nx = game.px + (vx / len) * speed * dt;
          const nz = game.pz + (vz / len) * speed * dt;

          const [rx, rz] = resolveCollisions(game.zone, nx, nz);
          game.px = rx;
          game.pz = rz;

          const targetYaw = Math.atan2(vx, vz);
          let diff = targetYaw - game.playerYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          game.playerYaw += diff * Math.min(1, dt * 14);

          game.stridePhase += dt * (sprinting ? 14.5 : 9.8) * speedScale;
          if (Math.sin(game.stridePhase) * game.stepTrigger <= 0) {
            audio.playFootstep(ZONES[game.zone].ambientStepType);
          }
          game.stepTrigger = Math.sin(game.stridePhase) || 0.01;
        } else {
          game.stridePhase = 0;
        }

        game.py = getGroundHeight(game.zone, game.px, game.pz);

        if (game.portalCooldown > 0) {
          game.portalCooldown -= dt;
        }

        // Seamless portal triggers (Cantina <-> Spaceport, Casino <-> Spaceport, Jundland North Gate <-> Mos Espa)
        if (game.portalCooldown <= 0) {
          if (game.zone === 'cantina' && Math.abs(game.px) < 1.65 && game.pz <= -12.65) {
            transitionToZone('spaceport', { spawnPos: [0, 0, 2.8], spawnYaw: Math.PI });
          } else if (game.zone === 'casino' && Math.abs(game.px) < 2.5 && game.pz <= -27.5) {
            transitionToZone('spaceport', { spawnPos: [16.2, 0, 10.8], spawnYaw: Math.PI + 0.62 });
          } else if (game.zone === 'spaceport' && Math.abs(game.px) < 1.55 && game.pz >= 11.2 && game.pz <= 13.0) {
            transitionToZone('cantina', { spawnPos: [0, 0, -10.8], spawnYaw: 0 });
          } else if (game.zone === 'jundland' && Math.abs(game.px) < 3.6 && game.pz <= -63.2) {
            transitionToZone('mos_espa');
          } else if (game.zone === 'mos_espa' && Math.abs(game.px) < 3.6 && game.pz >= 88.8) {
            transitionToZone('jundland', { spawnPos: [0, 0, -59.5], spawnYaw: 0 });
          }
        }

        // Animate PS2 2-Bone Articulated Player Joints, Weight Shift & Cloth Lag
        playerRig.group.position.set(game.px, game.py, game.pz);
        playerRig.group.rotation.y = game.playerYaw;
        const ph = game.stridePhase;
        const strideAmp = sprinting ? 0.72 : 0.56;
        const kneeMax = sprinting ? 1.02 : 0.88;
        const idleBreath = Math.sin(elapsed * 2.4) * 0.014;
        playerRig.leftLeg.rotation.x = isMoving ? -Math.sin(ph) * strideAmp : 0;
        playerRig.rightLeg.rotation.x = isMoving ? Math.sin(ph) * strideAmp : 0;
        // Right-hand rule: +rx bends shin backward toward -Z; -rx bends elbow forward toward +Z
        if (playerRig.leftShin) {
          playerRig.leftShin.rotation.x = isMoving ? Math.max(0, -Math.sin(ph - 0.8)) * kneeMax : 0.04;
        }
        if (playerRig.rightShin) {
          playerRig.rightShin.rotation.x = isMoving ? Math.max(0, Math.sin(ph - 0.8)) * kneeMax : 0.04;
        }
        const dB = game.drawBlend;
        const aB = game.aimBlend;
        const rk = game.recoilKick;
        const strideLeftArm = isMoving ? Math.sin(ph) * 0.62 : Math.sin(elapsed * 1.8) * 0.04;
        const strideLeftFore = isMoving ? -0.48 - Math.max(0, -Math.sin(ph)) * 0.28 : -0.22;
        const strideRightArm = isMoving ? -Math.sin(ph) * 0.62 : -Math.sin(elapsed * 1.8) * 0.04;
        const strideRightFore = isMoving ? -0.52 - Math.max(0, Math.sin(ph)) * 0.28 : -0.26;

        // Tactical low-ready when drawn vs full level aim (with recoil kickback!) vs free swing when holstered
        const rArmReady = sprinting ? -0.42 : -0.28;
        const rForeReady = sprinting ? -0.92 : -0.78;
        const rArmAim = -Math.PI * 0.5 - rk * 0.28;
        const rForeAim = -0.06 - rk * 0.24;
        const rArmTarget = THREE.MathUtils.lerp(rArmReady, rArmAim, aB);
        const rForeTarget = THREE.MathUtils.lerp(rForeReady, rForeAim, aB);
        playerRig.rightArm.rotation.x = THREE.MathUtils.lerp(strideRightArm, rArmTarget, dB);
        playerRig.rightArm.rotation.y = THREE.MathUtils.lerp(0, -0.08, aB);
        playerRig.rightArm.rotation.z = THREE.MathUtils.lerp(0, 0.08, dB);
        if (playerRig.rightForearm) {
          playerRig.rightForearm.rotation.x = THREE.MathUtils.lerp(strideRightFore, rForeTarget, dB);
        }
        // Two-handed tactical brace: left arm sweeps inward & forward under wrist while aiming!
        playerRig.leftArm.rotation.x = THREE.MathUtils.lerp(strideLeftArm, -Math.PI * 0.43 - rk * 0.14, aB);
        playerRig.leftArm.rotation.y = THREE.MathUtils.lerp(0, 0.52, aB);
        playerRig.leftArm.rotation.z = THREE.MathUtils.lerp(0, -0.18, aB);
        if (playerRig.leftForearm) {
          playerRig.leftForearm.rotation.x = THREE.MathUtils.lerp(strideLeftFore, -0.34, aB);
        }
        // Subtle gun slide blowback on recoil
        if (playerRig.gunSlide) {
          playerRig.gunSlide.position.z = -rk * 0.045;
        }
        if (playerRig.coatTail) {
          playerRig.coatTail.rotation.x = isMoving
            ? (sprinting ? 0.48 : 0.28) + Math.sin(ph * 2 - 0.6) * 0.1
            : 0.04 + Math.sin(elapsed * 2.1) * 0.03;
        }
        playerRig.torso.position.y =
          0.88 + (isMoving ? Math.abs(Math.cos(ph)) * (sprinting ? 0.068 : 0.046) : idleBreath);
        playerRig.torso.rotation.x = (isMoving ? (sprinting ? 0.2 : 0.09) : 0) - rk * 0.08;
        playerRig.torso.rotation.y =
          (isMoving ? Math.sin(ph) * 0.11 : Math.sin(elapsed * 1.1) * 0.015) + aB * -0.14;
        playerRig.torso.rotation.z = isMoving ? Math.sin(ph) * 0.042 : 0;

        if (isMoving && !loggedMoveJoints && playerRig.leftShin && playerRig.leftForearm) {
          const kVal = Math.max(Math.abs(playerRig.leftShin.rotation.x), Math.abs(playerRig.rightShin?.rotation.x ?? 0));
          const eVal = Math.max(Math.abs(playerRig.leftForearm.rotation.x), Math.abs(playerRig.rightForearm?.rotation.x ?? 0));
          if (kVal > 0.15 && eVal > 0.2) {
            loggedMoveJoints = true;
            console.info(`[CharacterRigCheck] stride active: knee=${kVal.toFixed(2)}rad, elbow=${eVal.toFixed(2)}rad`);
          }
        }

        // --------------------------------------------------------------------
        // ENEMY AI (SPACEPORT DUNES & JUNDLAND WASTES)
        // --------------------------------------------------------------------
        if (game.zone === 'spaceport' || game.zone === 'jundland') {
          const activeEnemies = game.zone === 'spaceport' ? enemies : jundlandData.enemies;
          for (const e of activeEnemies) {
            if (!e.alive) continue;
            let fx = enemyWeaponFx.get(e);
            if (!fx) {
              fx = { flash: 0, recoil: 0 };
              enemyWeaponFx.set(e, fx);
            }
            fx.flash = Math.max(0, fx.flash - dt);
            fx.recoil *= Math.exp(-14 * dt);

            const dx = game.px - e.x;
            const dz = game.pz - e.z;
            const dist = Math.hypot(dx, dz);

            if (e.hitFlash > 0) e.hitFlash -= dt;

            if (dist < 26) {
              const targetYaw = Math.atan2(dx, dz);
              e.yaw = targetYaw;
              e.rig.group.rotation.y = e.yaw;

              if (dist > 10.5) {
                const moveSpeed = 'isCaptain' in e && e.isCaptain ? 3.5 : 3.0;
                e.x += (dx / dist) * moveSpeed * dt;
                e.z += (dz / dist) * moveSpeed * dt;
                e.stridePhase += dt * 7.5;
              } else {
                const strafe = Math.sin(elapsed * 1.4 + e.homeX) * 2.1 * dt;
                e.x += (-dz / dist) * strafe;
                e.z += (dx / dist) * strafe;
                e.stridePhase += dt * 5.0;
              }
              e.y = game.zone === 'spaceport' ? getDesertHeight(e.x, e.z) : getJundlandHeight(e.x, e.z);
              e.rig.group.position.set(e.x, e.y, e.z);
              const ePh = e.stridePhase;
              const erk = fx.recoil;
              e.rig.leftLeg.rotation.x = -Math.sin(ePh) * 0.52;
              e.rig.rightLeg.rotation.x = Math.sin(ePh) * 0.52;
              if (e.rig.leftShin) e.rig.leftShin.rotation.x = Math.max(0, -Math.sin(ePh - 0.8)) * 0.82;
              if (e.rig.rightShin) e.rig.rightShin.rotation.x = Math.max(0, Math.sin(ePh - 0.8)) * 0.82;
              // Rifle/carbine aimed level downrange with left support arm & recoil kick!
              e.rig.rightArm.rotation.x = -Math.PI * 0.48 - erk * 0.24;
              e.rig.rightArm.rotation.y = -0.06;
              if (e.rig.rightForearm) e.rig.rightForearm.rotation.x = -0.06 - erk * 0.18;
              e.rig.leftArm.rotation.x = -Math.PI * 0.44 - erk * 0.12;
              e.rig.leftArm.rotation.y = 0.5;
              if (e.rig.leftForearm) e.rig.leftForearm.rotation.x = -0.32;
              if (e.rig.gunSlide) e.rig.gunSlide.position.z = -erk * 0.04;
              if (e.rig.muzzleFlash) {
                e.rig.muzzleFlash.visible = fx.flash > 0;
                if (fx.flash > 0) e.rig.muzzleFlash.scale.setScalar(0.85 + Math.random() * 0.5);
              }
              e.rig.torso.position.y = 0.88 + Math.abs(Math.cos(ePh)) * 0.04;
              e.rig.torso.rotation.x = 0.06 - erk * 0.07;
              e.rig.torso.rotation.y = Math.sin(ePh) * 0.06 - 0.12;
              e.rig.torso.rotation.z = Math.sin(ePh) * 0.028;
              if (e.rig.coatTail) {
                e.rig.coatTail.rotation.x = 0.24 + Math.sin(ePh * 2 - 0.5) * 0.09;
              }

              e.fireCooldown -= dt;
              if (e.fireCooldown <= 0 && dist < 24) {
                const isCap = 'isCaptain' in e && e.isCaptain;
                e.fireCooldown = isCap ? 1.15 : 1.8;
                fx.flash = 0.07;
                fx.recoil = 1.0;
                if (e.rig.muzzleFlash) e.rig.muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
                e.rig.group.updateMatrixWorld(true);
                e.rig.muzzlePoint.getWorldPosition(_vMuzzleTmp);
                const aimTarget = new THREE.Vector3(game.px, game.py + 1.1, game.pz);
                const shotDir = aimTarget.sub(_vMuzzleTmp).normalize();
                spawnBolt(_vMuzzleTmp.clone(), shotDir, false, isCap ? 16 : 10);
              }
            } else {
              e.rig.leftLeg.rotation.x = 0;
              e.rig.rightLeg.rotation.x = 0;
              e.rig.leftArm.rotation.x = 0;
              e.rig.leftArm.rotation.y = 0;
              if (e.rig.leftForearm) e.rig.leftForearm.rotation.x = -0.2;
              // Idle low-ready patrol carry
              e.rig.rightArm.rotation.x = -0.24;
              e.rig.rightArm.rotation.y = 0;
              if (e.rig.rightForearm) e.rig.rightForearm.rotation.x = -0.78;
              if (e.rig.muzzleFlash) e.rig.muzzleFlash.visible = false;
              if (e.rig.gunSlide) e.rig.gunSlide.position.z = 0;
              if (e.rig.leftShin) e.rig.leftShin.rotation.x = 0.04;
              if (e.rig.rightShin) e.rig.rightShin.rotation.x = 0.04;
              e.rig.torso.position.y = 0.88 + Math.sin(elapsed * 2.1 + e.homeX) * 0.012;
              e.rig.torso.rotation.set(0, 0, 0);
              if (e.rig.coatTail) e.rig.coatTail.rotation.x = Math.sin(elapsed * 2 + e.homeX) * 0.04;
            }
          }
        }

        // --------------------------------------------------------------------
        // UPDATE BLASTER BOLTS & COLLISIONS
        // --------------------------------------------------------------------
        for (const b of boltPool) {
          if (!b.active) continue;
          b.life -= dt;
          b.pos.addScaledVector(b.vel, dt);
          b.mesh.position.copy(b.pos);
          if (b.light) {
            b.light.position.copy(b.pos);
          }

          let hit = false;
          const groundY = getGroundHeight(game.zone, b.pos.x, b.pos.z);
          if (b.pos.y <= groundY + 0.1 || b.life <= 0) {
            hit = true;
            spawnSparks(b.pos, b.fromPlayer ? 0x38bdf8 : 0xff453a, 4);
          }

          if (!hit && game.zone === 'cantina' && Math.hypot(b.pos.x, b.pos.z) > 13.7) {
            hit = true;
            spawnSparks(b.pos, 0x38bdf8, 4);
          }

          // Player bolt vs Enemies & Crates in Spaceport & Jundland Wastes
          if (!hit && b.fromPlayer && (game.zone === 'spaceport' || game.zone === 'jundland')) {
            const activeEnemies = game.zone === 'spaceport' ? enemies : jundlandData.enemies;
            const activeCrates = game.zone === 'spaceport' ? crates : jundlandData.crates;
            for (const e of activeEnemies) {
              if (!e.alive) continue;
              const dist = Math.hypot(b.pos.x - e.x, b.pos.z - e.z);
              if (dist < 0.95 && b.pos.y >= e.y && b.pos.y <= e.y + 2.1) {
                hit = true;
                e.hp -= b.damage;
                e.hitFlash = 0.15;
                audio.playHit();
                spawnSparks(b.pos, 0xfbbf24, 6);
                if (e.hp <= 0) {
                  e.alive = false;
                  e.rig.group.visible = false;
                  const isCap = 'isCaptain' in e && e.isCaptain;
                  const crReward = computeDroidCreditReward(isCap ? 65 : 25, game.companionDroid);
                  game.credits += crReward;
                  if (isCap) {
                    if (game.questStage === 1) {
                      game.questStage = 2;
                      mpClient.sendPartyMissionProgress('bounty', 2, 0);
                    }
                    addInventoryItem('krayt_core', 1);
                    audio.playQuestFanfare();
                    showToast('Captain Skar Defeated! Recovered Hyperdrive Coil', 3.4);
                  } else if ('dropReward' in e && e.dropReward === 'bacta') {
                    addInventoryItem('bacta_vial', 1);
                    audio.playQuestFanfare();
                    showToast(`${e.name} Defeated (+${crReward} Cr & Bacta Stim)`, 2.4);
                  } else {
                    showToast(`${e.name} Defeated (+${crReward} Cr)`, 2.0);
                  }
                }
                break;
              }
            }
            if (!hit) {
              for (const c of activeCrates) {
                if (c.looted) continue;
                if (Math.hypot(b.pos.x - c.x, b.pos.z - c.z) < 0.95) {
                  hit = true;
                  c.hp -= b.damage;
                  spawnSparks(b.pos, 0xfbbf24, 5);
                  if (c.hp <= 0) {
                    c.looted = true;
                    c.mesh.visible = false;
                    if (c.reward === 'bacta') {
                      addInventoryItem('bacta_vial', 1);
                      showToast('Crate Broken: Found Bacta Stim!', 2.0);
                    } else {
                      const cr = computeDroidCreditReward(30, game.companionDroid);
                      game.credits += cr;
                      showToast(`Crate Broken: +${cr} Credits!`, 2.0);
                    }
                  }
                  break;
                }
              }
            }
          }

          // Enemy bolt vs Player (skip cosmetic bolts fired by other players)
          if (!hit && !b.fromPlayer && !b.cosmetic) {
            const pDist = Math.hypot(b.pos.x - game.px, b.pos.z - game.pz);
            if (pDist < 0.65 && b.pos.y >= game.py && b.pos.y <= game.py + 1.9) {
              hit = true;
              game.hp = Math.max(0, game.hp - b.damage);
              audio.playHit();
              spawnSparks(b.pos, 0xff453a, 6);
              if (game.hp <= 0) {
                showToast("Knocked Out — Revived at Chalmun's Cantina", 3.2);
                game.hp = Math.round(game.maxHp * 0.75);
                transitionToZone('cantina');
              }
            }
          }

          if (hit) {
            b.active = false;
            b.mesh.visible = false;
            if (b.light) {
              b.light.intensity = 0;
              b.light = null;
            }
          }
        }
      }

      // Update spark particles
      for (const s of sparkPool) {
        if (!s.active) continue;
        s.life -= dt;
        if (s.life <= 0) {
          s.active = false;
          s.sprite.visible = false;
        } else {
          s.sprite.position.addScaledVector(s.vel, dt);
          s.vel.y -= 9.5 * dt;
          const alpha = s.life / s.maxLife;
          (s.sprite.material as THREE.SpriteMaterial).opacity = alpha;
          s.sprite.scale.setScalar(0.25 + alpha * 0.45);
        }
      }

      // ----------------------------------------------------------------------
      // CAMERA CONTROLLER (Spectator Stands/Cams, Taxi Departure, 1st/3rd View)
      // ----------------------------------------------------------------------
      const seatedSeat: SeatAnchorDef | undefined = game.seatedSeatId
        ? MOS_ESPA_SEATS.find((s) => s.id === game.seatedSeatId)
        : undefined;

      const activeFollowPod =
        podraceCtrl.racers.find((r) => r.spec.id === podraceCtrl.activeBet?.racerId && !r.dnf) ??
        podraceCtrl.racers.find((r) => r.rank === 1) ??
        podraceCtrl.racers[0];

      const targetFov = seatedSeat
        ? game.spectatorCamMode === 'follow'
          ? 76 + (activeFollowPod?.boostTimer ? 8 : 0)
          : game.spectatorFov
        : game.firstPerson
        ? 78
        : 54;
      const fovLerp = 1 - Math.exp(-12 * dt);
      if (Math.abs(targetFov - camera.fov) > 0.05) {
        camera.fov += (targetFov - camera.fov) * fovLerp;
        camera.updateProjectionMatrix();
      } else if (camera.fov !== targetFov) {
        camera.fov = targetFov;
        camera.updateProjectionMatrix();
      }

      // Smoothly interpolate & animate connected remote players in the same zone
      remoteActors.forEach((entry) => {
        const sameZone = entry.state.zone === game.zone;
        entry.rig.group.visible = sameZone;
        if (!sameZone) return;
        const k = 1 - Math.exp(-12 * dt);
        entry.rx += (entry.state.x - entry.rx) * k;
        entry.ry += (entry.state.y - entry.ry) * k;
        entry.rz += (entry.state.z - entry.rz) * k;
        let yawDiff = entry.state.yaw - entry.ryaw;
        while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
        while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
        entry.ryaw += yawDiff * k;
        entry.rig.group.position.set(entry.rx, entry.ry, entry.rz);
        entry.rig.group.rotation.y = entry.ryaw;

        const r = entry.rig;
        const isRemoteSeated = Boolean(entry.state.seatId && game.zone === 'mos_espa');
        if (isRemoteSeated) {
          const remoteSeat = MOS_ESPA_SEATS.find((s) => s.id === entry.state.seatId);
          const remoteSlot: SeatSlotIndex = entry.state.seatSlot === 1 ? 1 : 0;
          if (remoteSeat) {
            const slotTf = getSeatSlotTransform(remoteSeat, remoteSlot);
            entry.rx = slotTf.x;
            entry.ry = slotTf.y;
            entry.rz = slotTf.z;
            entry.ryaw = slotTf.playerYaw;
          }
          // Grounded seated posture atop bucket seat cushion facing the track
          entry.rig.group.position.set(entry.rx, entry.ry - 0.14, entry.rz);
          entry.rig.group.rotation.y = entry.ryaw;
          entry.stride = 0;
          r.blobShadow.visible = false;
          r.leftLeg.rotation.x = -Math.PI * 0.46;
          r.rightLeg.rotation.x = -Math.PI * 0.46;
          if (r.leftShin) r.leftShin.rotation.x = Math.PI * 0.46;
          if (r.rightShin) r.rightShin.rotation.x = Math.PI * 0.46;
          r.leftArm.rotation.x = -0.58 + Math.sin(elapsed * 1.4) * 0.02;
          r.rightArm.rotation.x = -0.58 + Math.sin(elapsed * 1.4 + 0.8) * 0.02;
          entry.nameplate.sprite.position.y = 1.92;
        } else {
          r.blobShadow.visible = true;
          entry.nameplate.sprite.position.y = 2.15;
          if (entry.state.moving) {
            entry.stride += dt * (entry.state.sprinting ? 14 : 9.6);
            const ph = entry.stride;
            const amp = entry.state.sprinting ? 0.68 : 0.52;
            r.leftLeg.rotation.x = -Math.sin(ph) * amp;
            r.rightLeg.rotation.x = Math.sin(ph) * amp;
            if (r.leftShin) r.leftShin.rotation.x = Math.max(0, -Math.sin(ph - 0.8)) * 0.85;
            if (r.rightShin) r.rightShin.rotation.x = Math.max(0, Math.sin(ph - 0.8)) * 0.85;
            r.leftArm.rotation.x = Math.sin(ph) * 0.54;
            r.rightArm.rotation.x = entry.state.gunDrawn ? -0.42 : -Math.sin(ph) * 0.54;
          } else {
            entry.stride = 0;
            r.leftLeg.rotation.x *= 0.85;
            r.rightLeg.rotation.x *= 0.85;
            if (r.leftShin) r.leftShin.rotation.x = 0.04;
            if (r.rightShin) r.rightShin.rotation.x = 0.04;
            r.leftArm.rotation.x = Math.sin(elapsed * 1.8) * 0.04;
            r.rightArm.rotation.x = entry.state.gunDrawn ? -0.42 : -Math.sin(elapsed * 1.8) * 0.04;
          }
        }
        if (r.handWeapon) r.handWeapon.visible = !isRemoteSeated && entry.state.gunDrawn;
        if (r.holsterWeapon) r.holsterWeapon.visible = !isRemoteSeated && !entry.state.gunDrawn;

        if (entry.companion) {
          entry.companion.group.visible = sameZone && !isRemoteSeated;
          if (sameZone && !isRemoteSeated) {
            const tx = entry.rx - Math.cos(entry.ryaw) * 1.15 - Math.sin(entry.ryaw) * 0.6;
            const tz = entry.rz + Math.sin(entry.ryaw) * 1.15 - Math.cos(entry.ryaw) * 0.6;
            const kc = 1 - Math.exp(-5.5 * dt);
            entry.companion.x += (tx - entry.companion.x) * kc;
            entry.companion.z += (tz - entry.companion.z) * kc;
            entry.companion.y = getGroundHeight(game.zone, entry.companion.x, entry.companion.z);
            entry.companion.group.position.set(entry.companion.x, entry.companion.y, entry.companion.z);
            entry.companion.group.rotation.y = entry.ryaw;
            entry.companion.head.rotation.y = Math.sin(elapsed * 2.1 + entry.rx) * 0.28;
          }
        }
      });

      // Animate & follow local player's custom companion droid across all zones
      if (localCompanionRig) {
        const compVis = !seatedSeat;
        localCompanionRig.group.visible = compVis;
        if (compVis) {
          const rawTx = game.px - Math.cos(game.playerYaw) * 1.2 - Math.sin(game.playerYaw) * 0.65;
          const rawTz = game.pz + Math.sin(game.playerYaw) * 1.2 - Math.cos(game.playerYaw) * 0.65;
          const [targetX, targetZ] = resolveCollisions(game.zone, rawTx, rawTz);
          const distToTarget = Math.hypot(targetX - localCompanionRig.x, targetZ - localCompanionRig.z);
          if (distToTarget > 12) {
            localCompanionRig.x = targetX;
            localCompanionRig.z = targetZ;
          } else {
            const kf = 1 - Math.exp(-6.2 * dt);
            const [cx, cz] = resolveCollisions(
              game.zone,
              localCompanionRig.x + (targetX - localCompanionRig.x) * kf,
              localCompanionRig.z + (targetZ - localCompanionRig.z) * kf
            );
            localCompanionRig.x = cx;
            localCompanionRig.z = cz;
          }
          localCompanionRig.y = getGroundHeight(game.zone, localCompanionRig.x, localCompanionRig.z);
          const bob = localCompanionRig.cfg.type === 'astromech' ? Math.sin(elapsed * 5.2) * 0.015 : 0;
          localCompanionRig.group.position.set(localCompanionRig.x, localCompanionRig.y + bob, localCompanionRig.z);
          localCompanionRig.group.rotation.y = Math.atan2(
            game.px - localCompanionRig.x,
            game.pz - localCompanionRig.z
          );
          localCompanionRig.head.rotation.y = Math.sin(elapsed * 2.4) * 0.35;
        }
      }

      // Pulse Jundland Wastes droid shipment crate while quest needs it
      jundlandData.shipmentBeacon.visible = game.droidQuestStage < 2;

      playerRig.group.visible = !game.firstPerson && !seatedSeat;
      fpvBlasterGroup.visible = game.firstPerson && !seatedSeat;

      if (seatedSeat) {
        if (game.spectatorCamMode === 'stand') {
          const slotTf = getSeatSlotTransform(seatedSeat, game.seatedSlot ?? 0);
          const eyeY = slotTf.y + SEAT_EYE_HEIGHT;
          _vDesiredCam.set(slotTf.x, eyeY, slotTf.z);
          camera.position.lerp(_vDesiredCam, 1 - Math.exp(-12 * dt));
          const cosP = Math.cos(game.fpvPitch);
          _vCamTarget.set(
            slotTf.x - Math.sin(game.camYaw) * cosP * 16,
            eyeY + Math.sin(game.fpvPitch) * 16,
            slotTf.z - Math.cos(game.camYaw) * cosP * 16
          );
          camera.lookAt(_vCamTarget);
        } else if (game.spectatorCamMode === 'trackside') {
          const anchor =
            podraceCtrl.tracksideCamAnchors[game.tracksideIdx] ?? podraceCtrl.tracksideCamAnchors[0];
          const kTrack = 1 - Math.exp(-8 * dt);
          camera.position.lerp(anchor, kTrack);
          const trackLeader = podraceCtrl.racers.find((r) => r.rank === 1) ?? activeFollowPod;
          if (trackLeader) {
            _vCamTarget.lerp(trackLeader.pos, kTrack);
          }
          camera.lookAt(_vCamTarget);
        } else if (activeFollowPod) {
          _vDesiredCam
            .copy(activeFollowPod.pos)
            .addScaledVector(activeFollowPod.tangent, -6.2)
            .add(_vFollowOffset);
          camera.position.lerp(_vDesiredCam, 1 - Math.exp(-11 * dt));
          _vCamTarget.copy(activeFollowPod.pos).addScaledVector(activeFollowPod.tangent, 8);
          camera.lookAt(_vCamTarget);
        }
      } else if (game.rideAnimTimer > 0) {
        // Brief speeder taxi departure pan-up effect
        _vDesiredCam.set(game.px + 4.5, game.py + 5.2, game.pz + 5.5);
        camera.position.lerp(_vDesiredCam, 1 - Math.exp(-5 * dt));
        _vCamTarget.set(game.px, game.py + 1.4, game.pz);
        camera.lookAt(_vCamTarget);
      } else if (game.firstPerson) {
        const isWalkingFpv = game.stridePhase > 0;
        const eyeBob = isWalkingFpv
          ? Math.sin(game.stridePhase * 2) * 0.032
          : Math.sin(elapsed * 2.2) * 0.007;
        const eyeY = game.py + 1.64 + eyeBob;
        camera.position.set(game.px, eyeY, game.pz);

        const cosP = Math.cos(game.fpvPitch);
        _vCamTarget.set(
          game.px - Math.sin(game.camYaw) * cosP * 10,
          eyeY + Math.sin(game.fpvPitch) * 10,
          game.pz - Math.cos(game.camYaw) * cosP * 10
        );
        camera.lookAt(_vCamTarget);

        const rk = game.recoilKick;
        const dDrop = (1 - game.drawBlend) * 0.34;
        const vAmt = Math.sin(THREE.MathUtils.clamp(game.ventTimer / 0.55, 0, 1) * Math.PI);
        const sprintTilt = isWalkingFpv && (keys['ShiftLeft'] || keys['ShiftRight']) ? 1 : 0;
        const swayX = (isWalkingFpv ? Math.cos(game.stridePhase) * 0.015 : Math.sin(elapsed * 1.4) * 0.003) + game.lookSwayX;
        const swayY = (isWalkingFpv ? Math.abs(Math.sin(game.stridePhase)) * -0.018 : Math.sin(elapsed * 2.1) * 0.003) - game.lookSwayY;
        fpvBlasterGroup.position.set(
          0.24 + swayX - sprintTilt * 0.045 - vAmt * 0.03,
          -0.2 + swayY + rk * 0.032 - dDrop - sprintTilt * 0.02 + vAmt * 0.02,
          -0.5 + rk * 0.092
        );
        fpvBlasterGroup.rotation.set(
          0.02 + rk * 0.24 - dDrop * 1.9 - sprintTilt * 0.14 + vAmt * 0.16,
          0.06 + sprintTilt * 0.26 + vAmt * 0.36 - game.lookSwayX * 1.2,
          rk * 0.08 * (Math.sin(elapsed * 42) >= 0 ? 1 : -1) - sprintTilt * 0.28 + vAmt * 0.38
        );
        fpvBlaster.gunSlide.position.z = -rk * 0.032;
        // Left support hand rises cleanly to brace during fire/aim or coolant flush
        const brace = Math.max(game.aimBlend * 0.9, vAmt);
        fpvBlaster.leftHand.position.set(
          THREE.MathUtils.lerp(-0.18, -0.055, brace),
          THREE.MathUtils.lerp(-0.28, -0.095, brace),
          THREE.MathUtils.lerp(0.05, -0.045, brace)
        );
        fpvBlaster.leftHand.rotation.set(0, THREE.MathUtils.lerp(0.2, -0.1, brace), THREE.MathUtils.lerp(0.2, 0.06, brace));
        fpvBlasterGroup.visible = game.firstPerson && !seatedSeat && game.drawBlend > 0.03;
      } else {
        _vCamTarget.set(game.px, game.py + 1.45, game.pz);
        const horizDist = Math.cos(game.camPitch) * game.camDist;
        const vertDist = Math.sin(game.camPitch) * game.camDist;
        _vDesiredCam.set(
          game.px + Math.sin(game.camYaw) * horizDist,
          game.py + 1.55 + vertDist,
          game.pz + Math.cos(game.camYaw) * horizDist
        );

        if (game.zone === 'cantina') {
          const camR = Math.hypot(_vDesiredCam.x, _vDesiredCam.z);
          if (camR > 10.6) {
            _vDesiredCam.x = (_vDesiredCam.x / camR) * 10.6;
            _vDesiredCam.z = (_vDesiredCam.z / camR) * 10.6;
          }
          _vDesiredCam.y = Math.min(_vDesiredCam.y, 5.2);
        } else {
          const terrainCamY = getGroundHeight(game.zone, _vDesiredCam.x, _vDesiredCam.z) + 0.9;
          if (_vDesiredCam.y < terrainCamY) _vDesiredCam.y = terrainCamY;
          if (
            game.zone === 'spaceport' &&
            Math.abs(_vDesiredCam.x) < 4.6 &&
            _vDesiredCam.z > 10.4 &&
            _vDesiredCam.z < 14.5
          ) {
            _vDesiredCam.z = 10.4;
          } else if (game.zone === 'mos_espa') {
            _vDesiredCam.z = THREE.MathUtils.clamp(_vDesiredCam.z, 42.2, 86.2);
            _vDesiredCam.x = THREE.MathUtils.clamp(_vDesiredCam.x, -23.5, 23.5);
          }
        }

        if (game.snapCamera) {
          camera.position.copy(_vDesiredCam);
          game.snapCamera = false;
        } else {
          camera.position.lerp(_vDesiredCam, 1 - Math.exp(-11 * dt));
        }
        camera.lookAt(_vCamTarget);
      }

      // Apply subtle high-frequency turbine vibration when pods blast past the stands
      if (game.zone === 'mos_espa' && podraceCtrl.cameraShake > 0.004 && !game.paused) {
        const s = podraceCtrl.cameraShake;
        camera.position.x += Math.sin(elapsed * 58) * s * 0.42;
        camera.position.y += Math.cos(elapsed * 73) * s * 0.34;
      }

      // ----------------------------------------------------------------------
      // TARGET LOCK-ON RETICLE & HUD SNAPSHOT (adaptive cadence per player)
      // ----------------------------------------------------------------------
      hudAccumulator += dt;
      if (game.forceHudFlush || hudAccumulator >= perfCfg.hudIntervalSec) {
        hudAccumulator = 0;
        game.forceHudFlush = false;

        let bestTarget: typeof currentLockTarget = null;
        let bestScore = Infinity;

        if (!game.seatedSeatId) {
          // Friendly NPCs
          Object.values(NPCS).forEach((npc) => {
            if (npc.zone !== game.zone) return;
            const d = Math.hypot(npc.pos[0] - game.px, npc.pos[2] - game.pz);
            if (d <= npc.interactRadius && d < bestScore) {
              bestScore = d;
              bestTarget = {
                kind: 'npc',
                id: npc.id,
                pos: new THREE.Vector3(npc.pos[0], game.py + 1.65, npc.pos[2]),
                label: npc.name,
                prompt: '[SPACE] Talk / Inspect',
              };
            }
          });

          // Zone Doors & Interactables per Zone
          if (game.zone === 'cantina') {
            const dDoor = Math.hypot(0 - game.px, -13.0 - game.pz);
            if (dDoor < 4.2 && dDoor < bestScore) {
              bestScore = dDoor;
              bestTarget = {
                kind: 'door',
                id: 'cantina_exit',
                pos: new THREE.Vector3(0, 1.8, -13.6),
                label: 'Spaceport Exit',
                prompt: '[SPACE] Exit to Spaceport',
              };
            }
          } else if (game.zone === 'spaceport') {
            const dDoor = Math.hypot(0 - game.px, 11.5 - game.pz);
            if (game.pz <= 14.5 && dDoor < 3.8 && dDoor < bestScore) {
              bestScore = dDoor;
              bestTarget = {
                kind: 'door',
                id: 'cantina_enter',
                pos: new THREE.Vector3(0, 1.8, 12.4),
                label: "Chalmun's Cantina",
                prompt: '[SPACE] Enter Cantina',
              };
            }

            // Spaceport City Gate Speeder Taxi Stand
            const dTaxi = Math.hypot(24.0 - game.px, 10.5 - game.pz);
            if (dTaxi < 4.3 && dTaxi < bestScore) {
              bestScore = dTaxi;
              bestTarget = {
                kind: 'taxi',
                id: 'spaceport_taxi',
                pos: new THREE.Vector3(24.0, 1.7, 10.0),
                label: 'City Gate Speeder Taxi',
                prompt: '[SPACE / USE] Dispatch Board',
              };
            }

            // Krayt's Luck Casino Entrance Door
            const dCasino = Math.hypot(
              eisleyExpansion.casinoPortalPos.x - game.px,
              eisleyExpansion.casinoPortalPos.z - game.pz
            );
            if (dCasino < 4.8 && dCasino < bestScore) {
              bestScore = dCasino;
              bestTarget = {
                kind: 'door',
                id: 'casino_enter',
                pos: eisleyExpansion.casinoPortalPos.clone(),
                label: "Krayt's Luck Casino",
                prompt: '[SPACE / USE] Enter Casino',
              };
            }
          } else if (game.zone === 'casino') {
            const dExit = Math.hypot(0 - game.px, -28.0 - game.pz);
            if (dExit < 5.2 && dExit < bestScore) {
              bestScore = dExit;
              bestTarget = {
                kind: 'door',
                id: 'casino_exit',
                pos: new THREE.Vector3(0, 1.8, -28.2),
                label: 'Spaceport Exit',
                prompt: '[SPACE / USE] Exit to Mos Eisley',
              };
            }
            for (const sm of casinoData.slotMachines) {
              const dSlot = Math.hypot(sm.pos.x - game.px, sm.pos.z - game.pz);
              if (dSlot < 3.2 && dSlot < bestScore) {
                bestScore = dSlot;
                bestTarget = {
                  kind: 'slot_machine',
                  id: sm.id,
                  pos: sm.pos.clone().add(new THREE.Vector3(0, 1.6, 0)),
                  label: `Czerka Slot Machine (${sm.cost} CR)`,
                  prompt: `[SPACE / USE] Spin Slots (${sm.cost} CR)`,
                };
              }
            }
            for (const tp of casinoData.tablePositions) {
              const dtbl = Math.hypot(tp.x - game.px, tp.z - game.pz);
              if (dtbl < 4.8 && dtbl < bestScore) {
                bestScore = dtbl;
                bestTarget = {
                  kind: 'sabacc',
                  id: tp.id,
                  pos: new THREE.Vector3(tp.x, 1.65, tp.z),
                  label: tp.label,
                  prompt: '[SPACE / USE] Play Sabacc',
                };
              }
            }
          } else if (game.zone === 'jundland') {
            // South Outpost Taxi Stand
            const dSouthTaxi = Math.hypot(-6.5 - game.px, 40.5 - game.pz);
            if (dSouthTaxi < 4.6 && dSouthTaxi < bestScore) {
              bestScore = dSouthTaxi;
              bestTarget = {
                kind: 'taxi',
                id: 'jundland_south_taxi',
                pos: new THREE.Vector3(-6.5, getJundlandHeight(-6.5, 40.5) + 1.8, 40.5),
                label: 'Wastes Outpost Taxi',
                prompt: '[SPACE / USE] Dispatch Board',
              };
            }

            // North Desert Skipper near Mos Espa Gate
            const dNorthTaxi = Math.hypot(8.2 - game.px, -57.5 - game.pz);
            if (dNorthTaxi < 4.6 && dNorthTaxi < bestScore) {
              bestScore = dNorthTaxi;
              bestTarget = {
                kind: 'taxi',
                id: 'jundland_north_taxi',
                pos: new THREE.Vector3(8.2, getJundlandHeight(8.2, -57.5) + 1.8, -57.5),
                label: 'Desert Skipper Shuttle',
                prompt: '[SPACE / USE] Dispatch Board',
              };
            }

            // North Mos Espa Canyon Gate
            const dGate = Math.hypot(0 - game.px, -63.8 - game.pz);
            if (dGate < 4.8 && dGate < bestScore) {
              bestScore = dGate;
              bestTarget = {
                kind: 'door',
                id: 'jundland_mos_espa_gate',
                pos: new THREE.Vector3(0, getJundlandHeight(0, -64) + 2.1, -64.0),
                label: 'Mos Espa Canyon Gate',
                prompt: '[SPACE / USE] Enter Mos Espa Arena',
              };
            }

            // Smuggled Droid Shipment Crate (available whenever quest stage < 2)
            if (game.droidQuestStage < 2) {
              const dShip = Math.hypot(DROID_SHIPMENT_POS.x - game.px, DROID_SHIPMENT_POS.z - game.pz);
              if (dShip < 4.5 && dShip < bestScore) {
                bestScore = dShip;
                bestTarget = {
                  kind: 'droid_shipment',
                  id: 'droid_shipment',
                  pos: new THREE.Vector3(
                    DROID_SHIPMENT_POS.x,
                    getJundlandHeight(DROID_SHIPMENT_POS.x, DROID_SHIPMENT_POS.z) + 1.4,
                    DROID_SHIPMENT_POS.z
                  ),
                  label: 'Stolen Droid Shipment',
                  prompt: '[SPACE / USE] Recover Shipment',
                };
              }
            }
          } else if (game.zone === 'mos_espa') {
            // Ground-Floor Podrace Bookie & Betting Terminal
            const dBookie = Math.hypot(-4.6 - game.px, 49.5 - game.pz);
            if (dBookie < 4.5 && dBookie < bestScore) {
              bestScore = dBookie;
              bestTarget = {
                kind: 'bookie',
                id: 'podrace_bookie',
                pos: new THREE.Vector3(-4.6, 1.8, 49.5),
                label: 'Podrace Bookie Terminal',
                prompt: '[SPACE / USE] Open Betting Slip',
              };
            }

            // Single Ground-Floor Arena Seat Ticket Vendor Booth
            const dTicket = Math.hypot(4.6 - game.px, 49.5 - game.pz);
            if (dTicket < 4.6 && dTicket < bestScore) {
              bestScore = dTicket;
              bestTarget = {
                kind: 'ticket',
                id: 'arena_ticket_vendor',
                pos: new THREE.Vector3(4.6, 1.8, 49.5),
                label: 'Arena Seat Ticket Vendor',
                prompt: '[SPACE / USE] Buy Grandstand Ticket',
              };
            }

            // Ground-Floor Mos Espa City Speeder Taxi Stand
            const dArenaTaxi = Math.hypot(10.5 - game.px, 75.5 - game.pz);
            if (dArenaTaxi < 4.6 && dArenaTaxi < bestScore) {
              bestScore = dArenaTaxi;
              bestTarget = {
                kind: 'taxi',
                id: 'mos_espa_taxi',
                pos: new THREE.Vector3(10.5, 1.7, 75.5),
                label: 'Mos Espa Speeder Taxi',
                prompt: '[SPACE / USE] Dispatch Board',
              };
            }

            // South City Return Canyon Gate to Jundland Wastes
            const dWastesGate = Math.hypot(0 - game.px, 89.5 - game.pz);
            if (dWastesGate < 4.4 && dWastesGate < bestScore) {
              bestScore = dWastesGate;
              bestTarget = {
                kind: 'door',
                id: 'mos_espa_wastes_gate',
                pos: new THREE.Vector3(0, 2.0, 89.5),
                label: 'Jundland Canyon Gate',
                prompt: '[SPACE / USE] Return to Wastes',
              };
            }
          }

          // Crates & Hostile Enemies (Spaceport & Jundland Wastes)
          if (game.zone === 'spaceport' || game.zone === 'jundland') {
            const activeCrates = game.zone === 'spaceport' ? crates : jundlandData.crates;
            const activeEnemies = game.zone === 'spaceport' ? enemies : jundlandData.enemies;
            for (const c of activeCrates) {
              if (c.looted) continue;
              const dC = Math.hypot(c.x - game.px, c.z - game.pz);
              if (dC < 3.4 && dC < bestScore) {
                bestScore = dC;
                bestTarget = {
                  kind: 'crate',
                  id: c.id,
                  pos: new THREE.Vector3(c.x, c.mesh.position.y + 0.6, c.z),
                  label: 'Supply Crate',
                  prompt: '[SPACE] Open / [Click] Blast',
                };
              }
            }

            for (const e of activeEnemies) {
              if (!e.alive) continue;
              const dE = Math.hypot(e.x - game.px, e.z - game.pz);
              if (dE < 22 && dE * 0.45 < bestScore) {
                bestScore = dE * 0.45;
                bestTarget = {
                  kind: 'enemy',
                  id: e.id,
                  pos: new THREE.Vector3(e.x, e.y + 1.35, e.z),
                  label: `${e.name} (${Math.max(0, Math.round(e.hp))} HP)`,
                  prompt: '[LMB / F] Fire Blaster',
                };
              }
            }
          }
        }

        currentLockTarget = bestTarget;

        let lockReticle = {
          visible: false,
          x: 50,
          y: 50,
          label: '',
          prompt: '',
          isHostile: false,
        };
        if (bestTarget && !game.seatedSeatId) {
          _vProj.copy(bestTarget.pos).project(camera);
          if (_vProj.z < 1) {
            lockReticle = {
              visible: true,
              x: THREE.MathUtils.clamp((_vProj.x * 0.5 + 0.5) * 100, 10, 90),
              y: THREE.MathUtils.clamp((-_vProj.y * 0.5 + 0.5) * 100, 12, 86),
              label: bestTarget.label,
              prompt: bestTarget.prompt,
              isHostile: bestTarget.kind === 'enemy',
            };
          }
        }

        // Compute Quest Marker & Zone Objective Card (preserving WA-7 questStage flow!)
        let qx = 0;
        let qz = 0;
        let questTitle = 'Active Bounty';
        let questText = QUESTS.bounty_coil.stages[game.questStage]?.label ?? '';
        let questSubtext: string | null = null;

        if (game.zone === 'jundland') {
          questTitle = 'Jundland Crossing';
          questText = game.discoveredMosEspa
            ? 'Mos Espa Gate Ahead · Return Taxi Behind'
            : 'Cross the Jundland Wastes to Mos Espa Gate';
          questSubtext =
            game.questStage < 3
              ? `Bounty: ${QUESTS.bounty_coil.stages[game.questStage]?.label}`
              : null;
          qx = 0;
          qz = -64.0;
        } else if (game.zone === 'mos_espa') {
          questTitle = 'Mos Espa Circuit';
          questText = game.seatedSeatId
            ? `Spectating Heat #${podraceCtrl.heatNumber} from the Stands`
            : game.pz > 57
            ? 'Enter the Grand Arena ahead & visit the Seat Ticket Vendor'
            : 'Buy a Seat Ticket or Bet at the Bookie Kiosk';
          questSubtext =
            game.questStage < 3
              ? `Bounty: ${QUESTS.bounty_coil.stages[game.questStage]?.label}`
              : null;
          qx = 4.6;
          qz = 49.5;
        } else if (game.questStage === 0) {
          if (game.zone === 'cantina') {
            qx = NPCS.bartender_droid.pos[0];
            qz = NPCS.bartender_droid.pos[2];
          } else {
            qx = 0;
            qz = 12.4;
          }
        } else if (game.questStage === 1) {
          if (game.zone === 'cantina') {
            qx = 0;
            qz = -13.5;
          } else {
            const skar = enemies.find((e) => e.id === 'captain_skar');
            qx = skar ? skar.x : 0;
            qz = skar ? skar.z : -54;
          }
        } else if (game.questStage === 2) {
          if (game.zone === 'spaceport') {
            qx = 0;
            qz = 12.4;
          } else {
            qx = NPCS.bartender_droid.pos[0];
            qz = NPCS.bartender_droid.pos[2];
          }
        } else {
          qx = game.zone === 'spaceport' ? 25.5 : 0;
          qz = game.zone === 'spaceport' ? 10.5 : -13.5;
        }

        const questDist = Math.round(Math.hypot(qx - game.px, qz - game.pz));

        // Build Radar Blips rotated to camera yaw
        const radarRadius = 40;
        const cosY = Math.cos(-game.camYaw);
        const sinY = Math.sin(-game.camYaw);
        const toRadar = (wx: number, wz: number, clampEdge = false): [number, number, boolean] => {
          const dx = wx - game.px;
          const dz = wz - game.pz;
          const rx = (dx * cosY - dz * sinY) / radarRadius;
          const rz = (dx * sinY + dz * cosY) / radarRadius;
          const mag = Math.hypot(rx, rz);
          if (mag > 0.92 && clampEdge) {
            return [(rx / mag) * 0.9, (rz / mag) * 0.9, true];
          }
          return [rx, rz, false];
        };

        const blips: RadarBlip[] = [];
        Object.values(NPCS).forEach((n) => {
          if (n.zone !== game.zone) return;
          if (n.id === 'droid_vendor') {
            const [rx, rz, clamped] = toRadar(n.pos[0], n.pos[2], true);
            blips.push({ x: rx, z: rz, color: '#a855f7', kind: 'droid_vendor', clamped });
            return;
          }
          const [rx, rz] = toRadar(n.pos[0], n.pos[2]);
          if (Math.hypot(rx, rz) <= 0.95) {
            blips.push({ x: rx, z: rz, color: '#38bdf8', kind: 'npc' });
          }
        });

        if (game.zone === 'spaceport' || game.zone === 'jundland') {
          const activeEnemies = game.zone === 'spaceport' ? enemies : jundlandData.enemies;
          activeEnemies.forEach((e) => {
            if (!e.alive) return;
            const [rx, rz] = toRadar(e.x, e.z);
            if (Math.hypot(rx, rz) <= 0.95) {
              blips.push({ x: rx, z: rz, color: '#ef4444', kind: 'enemy' });
            }
          });
        }

        // Zone-specific Taxi, Gate, Bookie & Seat Radar Icons
        if (game.zone === 'cantina') {
          const [dxDoor, dzDoor] = toRadar(0, -13.5, true);
          blips.push({ x: dxDoor, z: dzDoor, color: '#f59e0b', kind: 'door' });
        } else if (game.zone === 'spaceport') {
          const [dxDoor, dzDoor] = toRadar(0, 12.4, true);
          blips.push({ x: dxDoor, z: dzDoor, color: '#f59e0b', kind: 'door' });
          const [tx, tz, tClamp] = toRadar(24.5, 10.5, true);
          blips.push({ x: tx, z: tz, color: '#2dd4bf', kind: 'taxi', clamped: tClamp });
          const [cx, cz, cClamp] = toRadar(eisleyExpansion.casinoPortalPos.x, eisleyExpansion.casinoPortalPos.z, true);
          blips.push({ x: cx, z: cz, color: '#10b981', kind: 'casino', clamped: cClamp });
          const [b94x, b94z, b94Clamp] = toRadar(66, 4, true);
          blips.push({ x: b94x, z: b94z, color: '#f59e0b', kind: 'landmark', clamped: b94Clamp });
          const [b95x, b95z, b95Clamp] = toRadar(72, 66, true);
          blips.push({ x: b95x, z: b95z, color: '#fb923c', kind: 'landmark', clamped: b95Clamp });
          const [fx, fz, fClamp] = toRadar(0, 66, true);
          blips.push({ x: fx, z: fz, color: '#38bdf8', kind: 'landmark', clamped: fClamp });
        } else if (game.zone === 'casino') {
          const [dxDoor, dzDoor] = toRadar(0, -28.0, true);
          blips.push({ x: dxDoor, z: dzDoor, color: '#f59e0b', kind: 'door' });
          for (const tp of casinoData.tablePositions) {
            const [sx, sz] = toRadar(tp.x, tp.z, true);
            blips.push({ x: sx, z: sz, color: '#10b981', kind: 'sabacc' });
          }
          for (const sm of casinoData.slotMachines) {
            const [sx, sz] = toRadar(sm.pos.x, sm.pos.z, true);
            blips.push({ x: sx, z: sz, color: '#fbbf24', kind: 'sabacc' });
          }
        } else if (game.zone === 'jundland') {
          const [stx, stz] = toRadar(-6.5, 40.5, true);
          blips.push({ x: stx, z: stz, color: '#2dd4bf', kind: 'taxi' });
          const [ntx, ntz] = toRadar(8.2, -57.5, true);
          blips.push({ x: ntx, z: ntz, color: '#2dd4bf', kind: 'taxi' });
          const [gx, gz] = toRadar(0, -64.0, true);
          blips.push({ x: gx, z: gz, color: '#f59e0b', kind: 'door' });
          if (game.droidQuestStage < 2) {
            const [sx, sz, sClamp] = toRadar(DROID_SHIPMENT_POS.x, DROID_SHIPMENT_POS.z, true);
            blips.push({ x: sx, z: sz, color: '#a855f7', kind: 'droid_vendor', clamped: sClamp });
          }
        } else if (game.zone === 'mos_espa') {
          const [bx, bz, bClamp] = toRadar(-4.6, 49.5, true);
          blips.push({ x: bx, z: bz, color: '#38bdf8', kind: 'bookie', clamped: bClamp });
          const [kx, kz, kClamp] = toRadar(4.6, 49.5, true);
          blips.push({ x: kx, z: kz, color: '#c084fc', kind: 'ticket', clamped: kClamp });
          const [tx, tz, tClamp] = toRadar(10.5, 75.5, true);
          blips.push({ x: tx, z: tz, color: '#2dd4bf', kind: 'taxi', clamped: tClamp });
          const [gx, gz, gClamp] = toRadar(0, 89.5, true);
          blips.push({ x: gx, z: gz, color: '#f59e0b', kind: 'door', clamped: gClamp });
        }

        const [qrx, qrz, qClamped] = toRadar(qx, qz, true);
        blips.push({ x: qrx, z: qrz, color: '#fde047', kind: 'quest', clamped: qClamped });

        // Broadcast local state to WebSocket room & draw remote player radar blips
        mpClient.sendUpdate(getLocalSyncSnap());
        remoteActors.forEach((entry) => {
          if (entry.state.zone !== game.zone) return;
          const [prx, prz, pClamped] = toRadar(entry.rx, entry.rz, true);
          blips.push({
            x: prx,
            z: prz,
            color: getClassDef(entry.state.classId).boltColorCss,
            kind: 'player',
            clamped: pClamped,
          });
        });

        const bactaEntry = game.inventory.find((i) => i.id === 'bacta_vial');

        // Project FFXII floating speech badges over nearby friendly NPCs
        const speechBubbles: { id: string; x: number; y: number }[] = [];
        Object.values(NPCS).forEach((npc) => {
          if (npc.zone !== game.zone) return;
          const d = Math.hypot(npc.pos[0] - game.px, npc.pos[2] - game.pz);
          if (d <= 10.5) {
            _vProj.set(npc.pos[0], npc.pos[1] + 2.05, npc.pos[2]).project(camera);
            if (_vProj.z < 1 && Math.abs(_vProj.x) <= 0.95 && Math.abs(_vProj.y) <= 0.95) {
              speechBubbles.push({
                id: npc.id,
                x: (_vProj.x * 0.5 + 0.5) * 100,
                y: (-_vProj.y * 0.5 + 0.5) * 100,
              });
            }
          }
        });

        setHud({
          zone: game.zone,
          zoneName:
            game.zone === 'spaceport'
              ? getMosEisleyDistrict(game.px, game.pz)
              : ZONES[game.zone].name,
          classId: game.classId,
          timeLabel: dayNight.timeLabel,
          phaseLabel: dayNight.phaseLabel,
          hp: Math.round(game.hp),
          maxHp: game.maxHp,
          energy: Math.round(game.energy),
          maxEnergy: game.maxEnergy,
          credits: game.credits,
          questStage: game.questStage,
          questTitle,
          questText,
          questSubtext,
          questDist,
          discoveredMosEspa: game.discoveredMosEspa,
          hasFreeTaxiPass: hasFreeTaxiPass(),
          taxiFare: hasFreeTaxiPass() ? 0 : computeTaxiFare(15, game.companionDroid),
          droidQuestStage: game.droidQuestStage,
          companionDroid: game.companionDroid,
          companionCooldown: Math.ceil(game.companionCooldown),
          companionBuffSec: Math.ceil(game.companionBuffSec),
          bactaCount: bactaEntry?.qty ?? 0,
          inventory: game.inventory.map((i) => ({ ...i })),
          radarBlips: blips,
          lockReticle,
          speechBubbles,
          podrace: game.zone === 'mos_espa' ? podraceCtrl.getHudSnapshot() : null,
          spectator: {
            seated: Boolean(seatedSeat),
            seatLabel: seatedSeat?.label ?? '',
            camMode: game.spectatorCamMode,
            tracksideIdx: game.tracksideIdx,
            followName: activeFollowPod?.spec.name ?? '',
          },
          toast: game.toast,
        });
      }

      // 0. Render Live Broadcast Camera at 60fps for seated spectators (adaptive in plaza)
      const renderBroadcastNow = shouldRenderPodraceBroadcast({
        zone: game.zone,
        isSeated: Boolean(seatedSeat),
        spectatorCamMode: game.spectatorCamMode,
        playerZ: game.pz,
      });
      const effectiveBroadcastInterval = getEffectiveBroadcastIntervalSec(perfCfg, {
        isSeated: Boolean(seatedSeat),
        spectatorCamMode: game.spectatorCamMode,
        isSoftwareGl,
      });
      if (renderBroadcastNow) {
        broadcastAccumulator += dt;
        if (broadcastAccumulator >= effectiveBroadcastInterval) {
          const stepDt = Math.min(0.1, Math.max(dt, broadcastAccumulator));
          broadcastAccumulator = 0;
          try {
            podraceCtrl.updateBroadcastCamera(broadcastCam, stepDt, elapsed);
            if (isOutdoorZone) dynamicSky.update(dayNight, broadcastCam.position, elapsed);
            podraceCtrl.setScreensVisible(false);
            // Reuse the main shadow map for the PiP feed instead of re-rasterizing shadows twice
            renderer.shadowMap.needsUpdate = false;
            renderer.setRenderTarget(broadcastRt);
            renderer.render(scene, broadcastCam);
          } catch {
            // Keep main camera feed rendering even if PiP target hits driver limits
          } finally {
            podraceCtrl.setScreensVisible(true);
            renderer.setRenderTarget(null);
          }
        }
      } else {
        broadcastAccumulator = effectiveBroadcastInterval;
      }

      // 1. Center dynamic sky dome on main camera & update shadows on adaptive per-player cadence
      if (isOutdoorZone) {
        dynamicSky.update(dayNight, camera.position, elapsed);
        if (renderer.shadowMap.enabled && frameCounter % perfCfg.shadowMapInterval === 0) {
          renderer.shadowMap.needsUpdate = true;
        }
      }
      if (!contextLost) {
        renderer.setRenderTarget(null);
        renderer.render(scene, camera);
      }

      if (isSoftwareGl) afterDraw(safeTick);
      else frameId = requestAnimationFrame(safeTick);
    }

    let consecutiveTickErrors = 0;
    const safeTick = () => {
      if (disposed) return;
      try {
        tick();
        consecutiveTickErrors = 0;
      } catch (err) {
        consecutiveTickErrors += 1;
        console.error('[OuterRim] Frame error:', err);
        if (consecutiveTickErrors < 30 && !disposed) {
          frameId = requestAnimationFrame(safeTick);
        }
      }
    };
    safeTick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      renderer.domElement.removeEventListener('webglcontextlost', onWebGlContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onWebGlContextRestored);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      canvasEl.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      canvasEl.removeEventListener('wheel', onWheel);
      canvasEl.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('resize', onResize);
      resizeObserver.disconnect();

      mpClient.dispose();
      clearRemoteActors();
      announcer.dispose();
      audio.dispose();
      podraceCtrl.disposeAudio();
      dynamicSky.dispose();
      broadcastRt.dispose();
      disposeCharacterTextureCache();
      Object.values(tex).forEach((t) => t.dispose());
      renderer.dispose();
    };
  }, []);

  const handleStartGame = () => {
    audioRef.current?.init();
    announcerRef.current?.unlock();
    setStarted(true);
  };

  return (
    <div
      ref={viewportRef}
      className="fixed inset-0 w-full h-full bg-[#090604] overflow-hidden"
    >
      {/* Dreamcast / PS2 Scaled Viewport */}
      <div
        className="absolute inset-0 w-full h-full bg-black overflow-hidden border-0"
        style={
          {
            '--safe-top': 'max(0.5rem, env(safe-area-inset-top, 0px))',
            '--safe-right': 'max(0.5rem, env(safe-area-inset-right, 0px))',
            '--safe-bottom': 'max(0.5rem, env(safe-area-inset-bottom, 0px))',
            '--safe-left': 'max(0.5rem, env(safe-area-inset-left, 0px))',
          } as React.CSSProperties
        }
      >
        {/* Three.js Canvas Mount */}
        <div ref={mountRef} className="absolute inset-0 w-full h-full cursor-crosshair touch-none overflow-hidden" />

        {/* Subtle CRT Scanline Sheen */}
        <div className="crt-scanlines absolute inset-0 z-10 opacity-35" />

        {/* Zone Transition Fade Wipe */}
        <div
          className="absolute inset-0 z-40 bg-black pointer-events-none transition-opacity duration-300"
          style={{ opacity: fadeOpacity }}
        />

        {/* ================================================================ */}
        {/* HUD LAYER (Compact Collapsible Pop-Up Buttons, Zero Clutter)     */}
        {/* ================================================================ */}
        {started && (
          <div className="absolute inset-0 z-20 pointer-events-none">
            {/* Top-Left: Collapsible Vitals / Credits / Bacta Pop-Up Button */}
            <div
              className="absolute flex flex-col items-start gap-1 pointer-events-auto"
              style={{
                top: 'var(--safe-top, 0.5rem)',
                left: 'var(--safe-left, 0.5rem)',
              }}
              onPointerDown={(e) => e.stopPropagation()}
            >
              <button
                onClick={() => setVitalsOpen((v) => !v)}
                className="bg-[#130d09]/88 hover:bg-[#1e140e] border border-amber-700/65 px-2 sm:px-2.5 py-1 text-left text-amber-50 cursor-pointer shadow-md min-w-[112px] sm:min-w-[144px]"
              >
                <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[11px] font-hud-mono">
                  <span
                    className={`font-bold ${
                      hud.hp > 50 ? 'text-emerald-300' : hud.hp > 25 ? 'text-amber-300' : 'text-red-400'
                    }`}
                  >
                    HP {hud.hp}
                  </span>
                  <span className="text-amber-400 font-bold">{hud.credits} CR</span>
                  <span className="text-amber-300/80 text-[9px]">{vitalsOpen ? '▲' : '▾'}</span>
                </div>
                <div className="mt-1 h-1 bg-black/70 overflow-hidden flex gap-0.5">
                  <div
                    className={`h-full transition-all duration-150 ${
                      hud.hp > 50 ? 'bg-emerald-500' : hud.hp > 25 ? 'bg-amber-500' : 'bg-red-500'
                    }`}
                    style={{ width: `${Math.max(0, (hud.hp / hud.maxHp) * 65)}%` }}
                  />
                  <div
                    className="h-full bg-cyan-400 transition-all duration-75"
                    style={{ width: `${Math.max(0, (hud.energy / hud.maxEnergy) * 35)}%` }}
                  />
                </div>
              </button>

              {vitalsOpen && (
                <div className="w-48 sm:w-56 bg-[#130d09]/95 border border-amber-700/75 px-2.5 py-2 text-amber-50 shadow-xl">
                  <div className="flex items-center justify-between text-[10px] sm:text-[11px] uppercase tracking-wider text-amber-300/90 mb-1">
                    <span className="font-bold truncate">{hud.zoneName}</span>
                    <span className="font-hud-mono text-amber-400 shrink-0 ml-1">{hud.credits} CR</span>
                  </div>
                  <div className="flex items-center justify-between text-[9px] font-hud-mono text-amber-200/75 mb-1.5">
                    <span>{hud.phaseLabel}</span>
                    <span>{hud.timeLabel}</span>
                  </div>

                  {/* HP Bar */}
                  <div className="mb-1.5">
                    <div className="flex justify-between text-[9px] sm:text-[10px] font-hud-mono text-amber-100/80 mb-0.5">
                      <span>VITALS</span>
                      <span>
                        {hud.hp}/{hud.maxHp}
                      </span>
                    </div>
                    <div className="h-1.5 sm:h-2 bg-black/70 border border-amber-900/60 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-150 ${
                          hud.hp > 50 ? 'bg-emerald-500' : hud.hp > 25 ? 'bg-amber-500' : 'bg-red-500'
                        }`}
                        style={{ width: `${Math.max(0, (hud.hp / hud.maxHp) * 100)}%` }}
                      />
                    </div>
                  </div>

                  {/* Blaster Energy */}
                  <div className="mb-1.5">
                    <div className="flex justify-between text-[9px] sm:text-[10px] font-hud-mono text-cyan-200/80 mb-0.5">
                      <span>BLASTER CELL</span>
                      <span>
                        {hud.energy}/{hud.maxEnergy}
                      </span>
                    </div>
                    <div className="h-1.5 bg-black/70 border border-cyan-900/60 overflow-hidden">
                      <div
                        className="h-full bg-cyan-400 transition-all duration-75"
                        style={{ width: `${Math.max(0, (hud.energy / hud.maxEnergy) * 100)}%` }}
                      />
                    </div>
                  </div>

                  {/* Bacta Quick Use */}
                  <div className="flex items-center justify-between text-[9px] sm:text-[10px] font-hud-mono text-amber-200/85 pt-1 border-t border-amber-800/40">
                    <span>[1] Bacta Stim (x{hud.bactaCount})</span>
                    <button
                      onClick={() => engineBridgeRef.current.useBacta?.()}
                      disabled={hud.bactaCount <= 0}
                      className="px-1.5 py-0.5 bg-emerald-800/85 hover:bg-emerald-700 disabled:opacity-40 text-emerald-100 font-bold cursor-pointer"
                    >
                      Use
                    </button>
                  </div>

                  {/* Companion Droid Active Perk */}
                  {hud.companionDroid && (
                    <div className="flex items-center justify-between text-[9px] sm:text-[10px] font-hud-mono text-purple-200 pt-1 mt-1 border-t border-purple-800/50">
                      <span className="truncate pr-1">
                        [2] {DROID_TYPES[hud.companionDroid.type].activeLabel}
                        {hud.companionCooldown > 0 ? ` (${hud.companionCooldown}s)` : ''}
                      </span>
                      <button
                        onClick={() => engineBridgeRef.current.useCompanionPerk?.()}
                        disabled={hud.companionCooldown > 0}
                        className="px-1.5 py-0.5 bg-purple-700 hover:bg-purple-600 disabled:opacity-40 text-white font-bold cursor-pointer shrink-0"
                      >
                        {hud.companionBuffSec > 0 ? `${hud.companionBuffSec}s` : 'Use'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Top-Center: Collapsible Active Bounty / Objective Pop-Up Button */}
            <div
              className="absolute left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 pointer-events-auto"
              style={{ top: 'var(--safe-top, 0.5rem)' }}
              onPointerDown={(e) => e.stopPropagation()}
            >
              <button
                onClick={() => setQuestOpen((q) => !q)}
                className="bg-[#130d09]/88 hover:bg-[#1e140e] border border-amber-700/60 px-2 sm:px-2.5 py-1 text-[10px] sm:text-[11px] font-hud-mono text-amber-200 flex items-center gap-1 sm:gap-1.5 shadow-md cursor-pointer whitespace-nowrap"
              >
                <span className="text-amber-400 font-bold"><span className="sm:hidden">Obj</span><span className="hidden sm:inline">Objective</span></span>
                <span className="text-amber-100/85">{hud.questDist}m</span>
                <span className="text-amber-300/80 text-[9px]">{questOpen ? '▲' : '▾'}</span>
              </button>

              {questOpen && (
                <div className="bg-[#130d09]/95 border border-amber-700/70 px-3 py-1.5 text-center w-56 sm:w-72 shadow-xl">
                  <div className="text-[9px] sm:text-[10px] uppercase tracking-widest text-amber-400/90 font-bold">
                    {hud.questTitle}
                  </div>
                  <div className="text-[11px] sm:text-xs text-amber-50">{hud.questText}</div>
                  {hud.questSubtext && (
                    <div className="text-[9px] font-hud-mono text-amber-200/75 mt-0.5">
                      {hud.questSubtext}
                    </div>
                  )}
                  <div className="text-[9px] sm:text-[10px] font-hud-mono text-amber-300/80 mt-0.5">
                    Marker: {hud.questDist}m
                  </div>
                </div>
              )}
            </div>

            {/* Top-Right: Collapsible Tactical Radar & Podrace Standings Pop-Up Buttons */}
            <div
              className="absolute flex flex-col items-end gap-1.5 pointer-events-auto"
              style={{
                top: 'var(--safe-top, 0.5rem)',
                right: 'var(--safe-right, 0.5rem)',
              }}
              onPointerDown={(e) => e.stopPropagation()}
            >
              {!radarOpen ? (
                <button
                  onClick={() => setRadarOpen(true)}
                  className="bg-[#120c08]/88 hover:bg-[#1e140e] border border-amber-700/65 px-2.5 py-1 text-[10px] sm:text-[11px] font-hud-mono text-amber-200 flex items-center gap-1.5 shadow-md cursor-pointer"
                >
                  <span className="w-2 h-2 rounded-full bg-amber-400" />
                  <span>Radar</span>
                  <span className="text-[9px] text-amber-300/80">▾</span>
                </button>
              ) : (
                <div className="relative w-24 h-24 sm:w-28 sm:h-28 bg-[#120c08]/92 border border-amber-700/75 rounded-full flex items-center justify-center shadow-xl">
                  <button
                    onClick={() => setRadarOpen(false)}
                    title="Collapse Radar"
                    className="absolute -top-1 -right-1 z-10 w-5 h-5 rounded-full bg-[#1c120c] hover:bg-amber-900 border border-amber-600/80 text-[10px] font-hud-mono text-amber-200 flex items-center justify-center cursor-pointer"
                  >
                    ×
                  </button>
                  <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-full border border-amber-600/35 overflow-hidden">
                    <div className="absolute inset-x-0 top-1/2 h-px bg-amber-600/20" />
                    <div className="absolute inset-y-0 left-1/2 w-px bg-amber-600/20" />
                    <div className="absolute inset-3 rounded-full border border-amber-600/20" />
                    <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-0 h-0 border-l-[5px] border-l-transparent border-r-[5px] border-r-transparent border-b-[9px] border-b-amber-100" />
                    {hud.radarBlips.map((b, i) => (
                      <div
                        key={i}
                        className={`absolute -translate-x-1/2 -translate-y-1/2 ${
                          b.kind === 'quest'
                            ? 'w-2.5 h-2.5 rotate-45 border border-black'
                            : b.kind === 'droid_vendor'
                            ? 'w-2.5 h-2.5 rotate-45 border border-white shadow-[0_0_6px_#c084fc]'
                            : b.kind === 'player'
                            ? 'w-2.5 h-2.5 rounded-full border-2 border-white shadow'
                            : b.kind === 'door'
                            ? 'w-2 h-2 rotate-45'
                            : b.kind === 'taxi' || b.kind === 'bookie' || b.kind === 'ticket' || b.kind === 'casino' || b.kind === 'sabacc' || b.kind === 'landmark'
                            ? 'w-2 h-2 rounded-sm border border-black/80'
                            : b.kind === 'seat'
                            ? 'w-1.5 h-1.5 rounded-full'
                            : 'w-2 h-2 rounded-full'
                        }`}
                        style={{
                          left: `${50 + b.x * 46}%`,
                          top: `${50 + b.z * 46}%`,
                          backgroundColor: b.color,
                        }}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Mos Espa Live Podrace Standings Pop-Up Button */}
              {hud.zone === 'mos_espa' && hud.podrace && !dialogue && !paused && (
                <>
                  <button
                    onClick={() => setStandingsOpen((s) => !s)}
                    className="bg-[#120c08]/90 hover:bg-[#1e140e] border border-amber-700/70 px-2.5 py-1 text-[10px] font-hud-mono text-amber-100 flex items-center gap-1.5 shadow-md cursor-pointer"
                  >
                    <span className="font-bold text-amber-300">H#{hud.podrace.heatNumber}</span>
                    <span
                      className={`px-1 py-0.5 font-bold text-[9px] ${
                        hud.podrace.status === 'OPEN'
                          ? 'bg-emerald-900/80 text-emerald-300'
                          : hud.podrace.status === 'LIVE'
                          ? 'bg-amber-700/80 text-amber-100'
                          : 'bg-sky-900/80 text-sky-200'
                      }`}
                    >
                      {hud.podrace.status === 'OPEN'
                        ? hud.podrace.waitingForSeat
                          ? 'SEAT TO START'
                          : `OPEN ${Math.max(0, Math.ceil(hud.podrace.countdown))}s`
                        : hud.podrace.status === 'LIVE'
                        ? 'LIVE'
                        : `NEXT ${Math.max(0, Math.ceil(hud.podrace.countdown))}s`}
                    </span>
                    <span className="text-[9px] text-amber-300/80">{standingsOpen ? '▲' : '▾'}</span>
                  </button>

                  {standingsOpen && (
                    <div className="w-48 sm:w-56 bg-[#120c08]/95 border border-amber-700/75 px-2.5 py-2 text-amber-50 shadow-xl">
                      <div className="flex items-center justify-between text-[9px] sm:text-[10px] font-hud-mono border-b border-amber-800/50 pb-1 mb-1">
                        <span className="font-bold text-amber-300">
                          HEAT #{hud.podrace.heatNumber} STANDINGS
                        </span>
                        <span className="text-amber-200/80">{hud.podrace.status}</span>
                      </div>

                      <div className="space-y-0.5">
                        {hud.podrace.standings.map((r) => (
                          <div
                            key={r.id}
                            className="flex items-center justify-between text-[9px] sm:text-[10px] font-hud-mono"
                          >
                            <div className="flex items-center gap-1 min-w-0">
                              <span className="text-amber-400/90 w-3">{r.rank}.</span>
                              <span
                                className="w-1.5 h-1.5 rounded-full shrink-0"
                                style={{ backgroundColor: r.accentColor }}
                              />
                              <span
                                className={`truncate ${
                                  hud.podrace?.activeBet?.racerId === r.id
                                    ? 'text-sky-300 font-bold'
                                    : r.dnf
                                    ? 'text-red-300/70 line-through'
                                    : 'text-amber-100'
                                }`}
                              >
                                {r.name}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0 ml-1">
                              {hud.podrace?.status === 'OPEN' ? (
                                <span className="text-amber-300">{r.odds.toFixed(1)}x</span>
                              ) : (
                                <span className="text-amber-200/80">
                                  {r.dnf
                                    ? 'DNF'
                                    : r.finished
                                    ? 'FIN'
                                    : `L${r.lap}/${hud.podrace?.totalLaps ?? 3}`}
                                </span>
                              )}
                              <span className="text-amber-400/80 w-9 text-right">{r.gapText}</span>
                            </div>
                          </div>
                        ))}
                      </div>

                      {hud.podrace.activeBet && (
                        <div className="mt-1 pt-1 border-t border-amber-800/50 text-[9px] font-hud-mono text-sky-300 truncate">
                          Ticket: {hud.podrace.activeBet.amount} CR · {hud.podrace.activeBet.racerName} (
                          {hud.podrace.activeBet.odds.toFixed(1)}x)
                        </div>
                      )}
                      {!hud.podrace.activeBet && hud.podrace.lastSettlement && (
                        <div className="mt-1 pt-1 border-t border-amber-800/50 text-[9px] font-hud-mono text-amber-300 truncate">
                          {hud.podrace.lastSettlement}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* FFXII Projected Speech Bubble Icons above nearby NPCs */}
            {!dialogue &&
              !paused &&
              hud.speechBubbles.map((b) => (
                <div
                  key={b.id}
                  className="absolute -translate-x-1/2 -translate-y-full pointer-events-none"
                  style={{ left: `${b.x}%`, top: `${b.y}%` }}
                >
                  <div className="w-6 h-5 bg-[#e6dfd3]/95 border border-[#4a3e2e] rounded-full flex items-center justify-center shadow-md">
                    <span className="text-[10px] font-bold text-[#2b241c] leading-none">•••</span>
                  </div>
                </div>
              ))}

            {/* 3D Projected Lock-On Reticle */}
            {hud.lockReticle.visible && !dialogue && !paused && (
              <div
                className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                style={{ left: `${hud.lockReticle.x}%`, top: `${hud.lockReticle.y}%` }}
              >
                <div
                  className={`w-9 h-9 border-2 mx-auto mb-1 ${
                    hud.lockReticle.isHostile ? 'border-red-500' : 'border-amber-400'
                  }`}
                />
                <div className="bg-[#120c08]/90 border border-amber-700/60 px-2 py-0.5 text-center whitespace-nowrap">
                  <div
                    className={`text-[11px] font-bold ${
                      hud.lockReticle.isHostile ? 'text-red-300' : 'text-amber-200'
                    }`}
                  >
                    {hud.lockReticle.label}
                  </div>
                  <div className="text-[10px] font-hud-mono text-amber-400">
                    {hud.lockReticle.prompt}
                  </div>
                </div>
              </div>
            )}

            {/* First-Person Precision Aim Crosshair */}
            {firstPerson && !dialogue && !paused && (
              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none flex items-center justify-center">
                <div className="w-5 h-5 relative opacity-75">
                  <div className="absolute left-1/2 top-0 -translate-x-1/2 w-px h-1.5 bg-cyan-300" />
                  <div className="absolute left-1/2 bottom-0 -translate-x-1/2 w-px h-1.5 bg-cyan-300" />
                  <div className="absolute top-1/2 left-0 -translate-y-1/2 h-px w-1.5 bg-cyan-300" />
                  <div className="absolute top-1/2 right-0 -translate-y-1/2 h-px w-1.5 bg-cyan-300" />
                  <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-1 h-1 rounded-full bg-amber-300" />
                </div>
              </div>
            )}

            {/* Mos Espa Live Podrace Announcer Callout */}
            {hud.zone === 'mos_espa' && hud.podrace?.callout && !dialogue && !paused && (
              <div
                className={`absolute left-1/2 -translate-x-1/2 bg-[#1c1008]/95 border border-sky-400/75 px-3 py-1 text-[10px] sm:text-xs font-bold tracking-wide text-sky-200 whitespace-nowrap ${
                  questOpen ? 'top-[86px] sm:top-[94px]' : 'top-11 sm:top-12'
                }`}
              >
                {hud.podrace.callout}
              </div>
            )}

            {/* Toast Notification Banner */}
            {hud.toast && (
              <div className="absolute top-20 left-1/2 -translate-x-1/2 bg-[#1a110b]/95 border border-amber-500/70 px-4 py-1.5 text-xs font-bold tracking-wide text-amber-200 whitespace-nowrap">
                {hud.toast}
              </div>
            )}

            {/* Bottom-Left: Collapsible Location Plaque & Controls Pop-Up Button */}
            {!dialogue && !paused && !touchEnabled && (
              <div
                className="absolute flex flex-col items-start gap-1 pointer-events-auto"
                style={{
                  bottom: 'var(--safe-bottom, 0.5rem)',
                  left: 'var(--safe-left, 0.5rem)',
                }}
                onPointerDown={(e) => e.stopPropagation()}
              >
                {controlsOpen && (
                  <div className="bg-[#14100d]/95 border border-amber-700/70 px-3 py-2 text-amber-50 shadow-xl max-w-[270px]">
                    <div className="text-[9px] uppercase tracking-widest text-amber-400 leading-none mb-0.5">
                      {ZONES[hud.zone].subtitle.split('·')[0].trim()}
                    </div>
                    <div className="text-xs font-bold text-amber-50 mb-1.5">{hud.zoneName}</div>
                    <div className="text-[10px] font-hud-mono text-amber-200/85 leading-relaxed">
                      WASD Move · Shift Sprint · Drag / Q / E Look · V View · Space Use · Click / F Fire · H Holster · R Cool · 1 Bacta
                    </div>
                  </div>
                )}
                <button
                  onClick={() => setControlsOpen((c) => !c)}
                  className="bg-[#14100d]/88 hover:bg-[#1e140e] border border-amber-700/65 px-2.5 py-1 text-[10px] sm:text-[11px] font-hud-mono text-amber-200 flex items-center gap-1.5 shadow-md cursor-pointer"
                >
                  <span className="font-bold text-amber-300 truncate max-w-[115px]">{hud.zoneName}</span>
                  <span className="text-sky-200/80">{hud.timeLabel}</span>
                  <span className="text-amber-200/75">· ?</span>
                  <span className="text-[9px] text-amber-300/80">{controlsOpen ? '▾' : '▲'}</span>
                </button>
              </div>
            )}

            {/* Non-blocking Portrait Orientation Prompt for Mobile Phones (hidden once fullscreen is active) */}
            {isPortrait && isTouchDevice && !isFullViewport && !dialogue && !paused && (
              <div className="absolute bottom-36 left-1/2 -translate-x-1/2 z-30 pointer-events-auto">
                <button
                  onClick={() => void toggleFullscreenHorizontal()}
                  className="px-3.5 py-1.5 bg-amber-600/95 hover:bg-amber-500 border border-amber-200/80 text-[11px] font-bold text-white shadow-lg cursor-pointer whitespace-nowrap"
                >
                  Full-Screen Horizontal
                </button>
              </div>
            )}

            {/* Toggleable Touch Controls Overlay (Analog Stick + Action Pad) */}
            {touchEnabled && !dialogue && !paused && (
              <>
                {/* Left Virtual Analog Stick */}
                <div
                  className="absolute w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-[#140e0a]/60 border-2 border-amber-500/55 flex items-center justify-center touch-none pointer-events-auto select-none"
                  style={{
                    bottom: 'calc(0.5rem + var(--safe-bottom, 0.5rem))',
                    left: 'calc(0.5rem + var(--safe-left, 0.5rem))',
                  }}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    audioRef.current?.init();
                    announcerRef.current?.unlock();
                    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
                    stickPointerIdRef.current = e.pointerId;
                    const rect = e.currentTarget.getBoundingClientRect();
                    stickCenterRef.current = {
                      x: rect.left + rect.width / 2,
                      y: rect.top + rect.height / 2,
                    };
                    const maxR = 38;
                    const mapped = mapRotatedStickVector(
                      e.clientX - stickCenterRef.current.x,
                      e.clientY - stickCenterRef.current.y,
                      isCssRotatedLandscape
                    );
                    let dx = mapped.x;
                    let dy = mapped.y;
                    const dist = Math.hypot(dx, dy);
                    if (dist > maxR) {
                      dx = (dx / dist) * maxR;
                      dy = (dy / dist) * maxR;
                    }
                    touchAnalogRef.current = { x: dx / maxR, y: dy / maxR };
                    setTouchKnob({ x: dx, y: dy, active: true });
                  }}
                  onPointerMove={(e) => {
                    if (stickPointerIdRef.current !== e.pointerId) return;
                    e.stopPropagation();
                    const maxR = 38;
                    const mapped = mapRotatedStickVector(
                      e.clientX - stickCenterRef.current.x,
                      e.clientY - stickCenterRef.current.y,
                      isCssRotatedLandscape
                    );
                    let dx = mapped.x;
                    let dy = mapped.y;
                    const dist = Math.hypot(dx, dy);
                    if (dist > maxR) {
                      dx = (dx / dist) * maxR;
                      dy = (dy / dist) * maxR;
                    }
                    touchAnalogRef.current = { x: dx / maxR, y: dy / maxR };
                    setTouchKnob({ x: dx, y: dy, active: true });
                  }}
                  onPointerUp={(e) => {
                    if (stickPointerIdRef.current !== e.pointerId) return;
                    e.stopPropagation();
                    stickPointerIdRef.current = null;
                    touchAnalogRef.current = { x: 0, y: 0 };
                    setTouchKnob({ x: 0, y: 0, active: false });
                  }}
                  onPointerCancel={() => {
                    stickPointerIdRef.current = null;
                    touchAnalogRef.current = { x: 0, y: 0 };
                    setTouchKnob({ x: 0, y: 0, active: false });
                  }}
                >
                  <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full border border-amber-400/25 pointer-events-none" />
                  <div
                    className={`absolute w-10 h-10 sm:w-11 sm:h-11 rounded-full border-2 pointer-events-none transition-transform duration-75 ${
                      touchKnob.active
                        ? 'bg-amber-400/80 border-amber-100 scale-105'
                        : 'bg-amber-700/65 border-amber-300/70'
                    }`}
                    style={{
                      transform: `translate(${touchKnob.x}px, ${touchKnob.y}px)`,
                    }}
                  />
                </div>

                {/* Right Touch Action Cluster */}
                <div
                  className="absolute flex items-end gap-2 sm:gap-2.5 touch-none pointer-events-auto select-none"
                  style={{
                    bottom: 'calc(2.35rem + var(--safe-bottom, 0.5rem))',
                    right: 'calc(0.25rem + var(--safe-right, 0.5rem))',
                  }}
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <button
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      audioRef.current?.init();
                      announcerRef.current?.unlock();
                      engineBridgeRef.current.useBacta?.();
                    }}
                    className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-emerald-950/80 active:bg-emerald-700 border border-emerald-400/60 text-[10px] font-hud-mono font-bold text-emerald-100 flex flex-col items-center justify-center cursor-pointer"
                  >
                    <span>HEAL</span>
                    <span className="text-emerald-300">x{hud.bactaCount}</span>
                  </button>
                  <button
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      audioRef.current?.init();
                      announcerRef.current?.unlock();
                      engineBridgeRef.current.interact?.();
                    }}
                    className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full border-2 text-[10px] sm:text-[11px] font-bold flex items-center justify-center cursor-pointer ${
                      hud.lockReticle.visible && !hud.lockReticle.isHostile
                        ? 'bg-amber-500/90 border-amber-100 text-black'
                        : 'bg-[#1a130e]/80 active:bg-amber-700 border-amber-500/60 text-amber-100'
                    }`}
                  >
                    USE
                  </button>
                  <button
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      audioRef.current?.init();
                      announcerRef.current?.unlock();
                      engineBridgeRef.current.fire?.();
                    }}
                    className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-cyan-950/85 active:bg-cyan-600 border-2 border-cyan-400/75 text-[11px] sm:text-xs font-bold tracking-wide text-cyan-100 flex items-center justify-center cursor-pointer"
                  >
                    FIRE
                  </button>
                </div>
              </>
            )}

            {/* Spectator Stand Camera Collapsible Pop-Up Button + Stand Up */}
            {hud.spectator.seated && !dialogue && !paused && !taxiModalOpen && !bettingModalOpen && !ticketModalOpen && (
              <div
                className={`absolute left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5 pointer-events-auto ${
                  isCssRotatedLandscape ? 'bottom-2.5' : 'bottom-12 md:bottom-3'
                }`}
                onPointerDown={(e) => e.stopPropagation()}
              >
                {spectatorBarOpen && (
                  <div className="bg-[#130c08]/95 border border-amber-600/80 px-2.5 py-1.5 flex flex-wrap items-center justify-center gap-1.5 max-w-[92vw] shadow-xl">
                    <span className="text-[10px] font-hud-mono font-bold text-amber-300 px-1">
                      {hud.spectator.seatLabel}
                      {hud.spectator.camMode === 'follow' && hud.spectator.followName
                        ? ` · ${hud.spectator.followName}`
                        : ''}
                    </span>
                    <button
                      onClick={() => engineBridgeRef.current.setSpectatorCamMode?.('stand')}
                      className={`px-2 py-0.5 border text-[10px] font-hud-mono cursor-pointer ${
                        hud.spectator.camMode === 'stand'
                          ? 'bg-amber-600 border-amber-200 text-white font-bold'
                          : 'bg-[#1c130d] border-amber-700/60 text-amber-200 hover:bg-amber-900/50'
                      }`}
                    >
                      Stand Cam
                    </button>
                    <button
                      onClick={() => engineBridgeRef.current.setSpectatorCamMode?.('trackside')}
                      className={`px-2 py-0.5 border text-[10px] font-hud-mono cursor-pointer ${
                        hud.spectator.camMode === 'trackside'
                          ? 'bg-amber-600 border-amber-200 text-white font-bold'
                          : 'bg-[#1c130d] border-amber-700/60 text-amber-200 hover:bg-amber-900/50'
                      }`}
                    >
                      Trackside Pan
                    </button>
                    {hud.spectator.camMode === 'trackside' && (
                      <button
                        onClick={() => engineBridgeRef.current.cycleTracksideCam?.()}
                        className="px-2 py-0.5 bg-sky-900/75 hover:bg-sky-800 border border-sky-400/70 text-[10px] font-hud-mono text-sky-100 cursor-pointer"
                      >
                        Cam #{hud.spectator.tracksideIdx + 1}
                      </button>
                    )}
                    <button
                      onClick={() => engineBridgeRef.current.setSpectatorCamMode?.('follow')}
                      className={`px-2 py-0.5 border text-[10px] font-hud-mono cursor-pointer ${
                        hud.spectator.camMode === 'follow'
                          ? 'bg-amber-600 border-amber-200 text-white font-bold'
                          : 'bg-[#1c130d] border-amber-700/60 text-amber-200 hover:bg-amber-900/50'
                      }`}
                    >
                      Follow Pod
                    </button>
                    <button
                      onClick={() => engineBridgeRef.current.adjustSpectatorZoom?.(-6)}
                      className="px-1.5 py-0.5 bg-[#1c130d] hover:bg-amber-900/50 border border-amber-700/60 text-[10px] font-hud-mono text-amber-200 cursor-pointer"
                    >
                      Zoom+
                    </button>
                    <button
                      onClick={() => engineBridgeRef.current.adjustSpectatorZoom?.(6)}
                      className="px-1.5 py-0.5 bg-[#1c130d] hover:bg-amber-900/50 border border-amber-700/60 text-[10px] font-hud-mono text-amber-200 cursor-pointer"
                    >
                      Zoom-
                    </button>
                  </div>
                )}

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => engineBridgeRef.current.lookAtPodium?.()}
                    className="px-2.5 py-1 bg-sky-950/90 hover:bg-sky-800/90 border border-sky-400/75 text-[10px] font-hud-mono font-bold text-sky-100 cursor-pointer shadow-md whitespace-nowrap"
                  >
                    Monitor
                  </button>
                  <button
                    onClick={() => setSpectatorBarOpen((s) => !s)}
                    className="px-2.5 py-1 bg-[#130c08]/90 hover:bg-[#1e140e] border border-amber-600/80 text-[10px] font-hud-mono text-amber-200 cursor-pointer shadow-md whitespace-nowrap"
                  >
                    Cam: {hud.spectator.camMode === 'stand' ? 'Stand' : hud.spectator.camMode === 'trackside' ? 'Track' : 'Follow'}{' '}
                    {spectatorBarOpen ? '▾' : '▲'}
                  </button>
                  <button
                    onClick={() => engineBridgeRef.current.standUpSeat?.()}
                    className="px-2.5 py-1 bg-red-950/85 hover:bg-red-800/85 border border-red-500/70 text-[10px] font-hud-mono font-bold text-red-100 cursor-pointer shadow-md whitespace-nowrap"
                  >
                    Stand Up [Space]
                  </button>
                </div>
              </div>
            )}

            {/* Bottom-Right: Compact View + Collapsible Quick Options Pop-Up + Menu */}
            <div
              className="absolute flex flex-col items-end gap-1.5 pointer-events-auto"
              style={{
                bottom: 'var(--safe-bottom, 0.5rem)',
                right: 'var(--safe-right, 0.5rem)',
              }}
              onPointerDown={(e) => e.stopPropagation()}
            >
              {quickBarOpen && (
                <div className="bg-[#140d09]/95 border border-amber-700/75 p-1.5 flex flex-col gap-1 min-w-[162px] shadow-xl">
                  {!isFullViewport ? (
                    <button
                      onClick={() => void toggleFullscreenHorizontal()}
                      className="w-full text-left px-2 py-1 border text-[10px] sm:text-[11px] font-hud-mono cursor-pointer bg-[#1a110b] border-amber-700/60 text-amber-200 hover:bg-amber-900/50"
                    >
                      Full-Screen Horizontal
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        setQuickBarOpen(false);
                        void toggleFullscreenHorizontal();
                      }}
                      className="w-full text-left px-2 py-1 border text-[10px] sm:text-[11px] font-hud-mono cursor-pointer bg-[#2a150f] border-red-500/70 text-red-200 hover:bg-red-900/60"
                    >
                      Exit Full-Screen
                    </button>
                  )}
                  <button
                    onClick={toggleTouchControls}
                    className={`w-full text-left px-2 py-1 border text-[10px] sm:text-[11px] font-hud-mono cursor-pointer ${
                      touchEnabled
                        ? 'bg-amber-700/80 border-amber-400 text-amber-50'
                        : 'bg-[#1a110b] border-amber-700/60 text-amber-200 hover:bg-amber-900/50'
                    }`}
                  >
                    {touchEnabled ? 'Touch: On' : 'Touch: Off'}
                  </button>
                  <button
                    onClick={toggleMute}
                    className="w-full text-left px-2 py-1 bg-[#1a110b] border border-amber-700/60 text-[10px] sm:text-[11px] font-hud-mono text-amber-200 hover:bg-amber-900/50 cursor-pointer"
                  >
                    {muted ? 'Audio: Off' : 'Audio: On'}
                  </button>
                </div>
              )}

              <div className="flex items-center gap-1.5">
                <button
                  onClick={toggleFirstPerson}
                  className={`px-2 py-1 border text-[10px] sm:text-[11px] font-hud-mono cursor-pointer ${
                    firstPerson
                      ? 'bg-cyan-800/85 border-cyan-400 text-cyan-50'
                      : 'bg-[#160f0a]/90 border-amber-700/60 text-amber-200 hover:bg-amber-900/50'
                  }`}
                >
                  {firstPerson ? '1st View' : '3rd View'}
                </button>
                <button
                  onClick={() => setQuickBarOpen((q) => !q)}
                  className={`px-2 py-1 border text-[10px] sm:text-[11px] font-hud-mono cursor-pointer ${
                    quickBarOpen
                      ? 'bg-amber-700/80 border-amber-400 text-amber-50'
                      : 'bg-[#160f0a]/90 border-amber-700/60 text-amber-200 hover:bg-amber-900/50'
                  }`}
                >
                  Options {quickBarOpen ? '▾' : '▲'}
                </button>
                <button
                  onClick={() => setPaused((p) => !p)}
                  className="px-2.5 py-1 bg-[#160f0a]/90 border border-amber-600/70 text-[10px] sm:text-[11px] font-hud-mono text-amber-100 hover:bg-amber-800/60 cursor-pointer flex items-center gap-1.5"
                >
                  <span>Menu</span>
                  <span className="text-cyan-300 font-bold">
                    {mpPlayers.length > 1 ? `· ${mpPlayers.length}` : ''}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* SPEEDER TAXI DISPATCH TERMINAL MODAL (TOUCH-SCROLL & SAFE AREA)  */}
        {/* ================================================================ */}
        {started && taxiModalOpen && !dialogue && !paused && (
          <div
            className="absolute inset-0 z-30 flex items-center justify-center bg-black/65 safe-modal-inset"
            role="dialog"
            aria-modal="true"
            aria-label="Speeder Taxi Boarding Gate"
            onPointerDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onClick={(e) => {
              if (e.target === e.currentTarget) setTaxiModalOpen(false);
            }}
          >
            <div
              className="w-full max-w-[440px] max-h-full overflow-hidden flex flex-col bg-[#140d09]/96 border-2 border-teal-500/80 text-amber-50 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="shrink-0 flex items-center justify-between gap-2 border-b border-amber-800/60 px-3 sm:px-4 py-2.5 bg-[#100a06]">
                <div>
                  <div className="text-[10px] font-hud-mono uppercase tracking-wider text-teal-300">
                    Outer Rim Transit Dispatch
                  </div>
                  <h2 className="text-sm sm:text-base font-bold text-amber-100">
                    Speeder Taxi Boarding Gate
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setTaxiModalOpen(false)}
                  className="min-h-[38px] px-3.5 py-1 bg-[#241710] hover:bg-amber-900/60 border border-amber-700/60 text-xs font-hud-mono text-amber-200 cursor-pointer shrink-0"
                >
                  Close
                </button>
              </div>

              <div className="modal-scroll flex-1 min-h-0 p-3 sm:p-4" {...modalScrollTouch}>
                <div className="flex items-center justify-between text-[11px] font-hud-mono bg-[#1d130d] border border-amber-800/50 px-2.5 py-1.5 mb-2.5">
                  <span>Balance: {hud.credits} CR</span>
                  <span className={hud.taxiFare === 0 ? 'text-emerald-300 font-bold' : 'text-amber-300'}>
                    {hud.hasFreeTaxiPass
                      ? 'Fare: FREE (Courier Marker)'
                      : hud.taxiFare < 15
                      ? `Fare: ${hud.taxiFare} CR (Protocol Droid 50% Off)`
                      : 'Standard Fare: 15 CR'}
                  </span>
                </div>

                <div className="space-y-2">
                  {(
                    [
                      {
                        id: 'spaceport' as const,
                        title: 'Mos Eisley Spaceport',
                        desc: 'East Gate Taxi Plaza · Shops, Docking Bay 7 & Cantina',
                        locked: false,
                      },
                      {
                        id: 'jundland' as const,
                        title: 'Jundland Wastes Outpost',
                        desc: 'Canyon Trailhead · Moisture Farms & Raider Crossing',
                        locked: false,
                      },
                      {
                        id: 'mos_espa' as const,
                        title: 'Mos Espa Grand Arena',
                        desc: 'Podrace Circuit, Bookie Kiosk & VIP Spectator Stands',
                        locked: !hud.discoveredMosEspa,
                      },
                    ]
                  ).map((dest) => {
                    const isCurrent = hud.zone === dest.id;
                    const fare = hud.hasFreeTaxiPass ? 0 : 15;
                    const disabled = isCurrent || dest.locked || hud.credits < fare;
                    return (
                      <button
                        key={dest.id}
                        disabled={disabled}
                        onClick={() => engineBridgeRef.current.takeTaxiTo?.(dest.id)}
                        className="w-full text-left px-3 py-2 bg-[#1f140d] hover:bg-teal-950/70 disabled:opacity-45 border border-amber-700/60 hover:border-teal-400/70 flex items-center justify-between gap-2 cursor-pointer disabled:cursor-not-allowed transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-amber-100">{dest.title}</div>
                          <div className="text-[10px] text-amber-200/75 truncate">
                            {dest.locked
                              ? 'Locked — Reach Mos Espa via Jundland Wastes Gate once'
                              : dest.desc}
                          </div>
                        </div>
                        <span className="shrink-0 text-[10px] font-hud-mono font-bold px-2 py-0.5 bg-[#120b07] border border-amber-700/60 text-teal-300">
                          {isCurrent ? 'HERE' : dest.locked ? 'LOCKED' : fare === 0 ? 'FREE' : '15 CR'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* PODRACE BOOKIE & BETTING SLIP MODAL (TOUCH-SCROLL & SAFE AREA)   */}
        {/* ================================================================ */}
        {started && bettingModalOpen && !dialogue && !paused && (
          <div
            className="absolute inset-0 z-30 flex items-center justify-center bg-black/65 safe-modal-inset"
            role="dialog"
            aria-modal="true"
            aria-label="Podrace Wager Terminal"
            onPointerDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onClick={(e) => {
              if (e.target === e.currentTarget) setBettingModalOpen(false);
            }}
          >
            <div
              className="w-full max-w-[520px] max-h-full overflow-hidden flex flex-col bg-[#140d09]/96 border-2 border-sky-500/80 text-amber-50 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="shrink-0 flex items-center justify-between gap-2 border-b border-amber-800/60 px-3 sm:px-4 py-2.5 bg-[#100a06]">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-hud-mono uppercase tracking-wider text-sky-300">
                      Bookie · Heat #{hud.podrace?.heatNumber ?? 1}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 text-[9px] font-hud-mono font-bold ${
                        hud.podrace?.status === 'OPEN'
                          ? 'bg-emerald-900/85 text-emerald-300'
                          : hud.podrace?.status === 'LIVE'
                          ? 'bg-amber-700/85 text-amber-100'
                          : 'bg-sky-900/85 text-sky-200'
                      }`}
                    >
                      {hud.podrace?.status === 'OPEN'
                        ? hud.podrace.waitingForSeat
                          ? 'WAITING FOR SEAT'
                          : `OPEN (${Math.max(0, Math.ceil(hud.podrace.countdown))}s)`
                        : hud.podrace?.status === 'LIVE'
                        ? 'LIVE'
                        : `FIN (${Math.max(0, Math.ceil(hud.podrace?.countdown ?? 0))}s)`}
                    </span>
                  </div>
                  <h2 className="text-sm sm:text-base font-bold text-amber-100 truncate">
                    Podrace Wager Terminal
                  </h2>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-hud-mono font-bold text-amber-300">
                    {hud.credits} CR
                  </span>
                  <button
                    type="button"
                    onClick={() => setBettingModalOpen(false)}
                    className="min-h-[38px] px-3.5 py-1 bg-[#241710] hover:bg-amber-900/60 border border-amber-700/60 text-xs font-hud-mono text-amber-200 cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>

              <div className="modal-scroll flex-1 min-h-0 p-3 sm:p-4" {...modalScrollTouch}>
                {hud.podrace?.lastSettlement && (
                  <div className="mb-2 px-2.5 py-1 bg-amber-950/75 border border-amber-500/60 text-[11px] font-hud-mono text-amber-200">
                    {hud.podrace.lastSettlement}
                  </div>
                )}

                {hud.podrace?.activeBet && (
                  <div className="mb-2 px-2.5 py-1.5 bg-sky-950/80 border border-sky-400/70 text-[11px] font-hud-mono text-sky-200 flex items-center justify-between">
                    <span>
                      Active Ticket: {hud.podrace.activeBet.amount} CR on{' '}
                      <strong>{hud.podrace.activeBet.racerName}</strong>
                    </span>
                    <span>
                      Est. {Math.round(hud.podrace.activeBet.amount * hud.podrace.activeBet.odds)} CR
                    </span>
                  </div>
                )}

                {/* Racer Roster Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 mb-2.5">
                  {(hud.podrace?.standings ?? []).map((r) => {
                    const selected = selectedRacerId === r.id;
                    return (
                      <button
                        key={r.id}
                        onClick={() => setSelectedRacerId(r.id)}
                        className={`text-left px-2.5 py-1.5 border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-sky-950/75 border-sky-400 text-amber-50'
                            : 'bg-[#1d130d] hover:bg-[#281a12] border-amber-800/60 text-amber-100'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: r.accentColor }}
                            />
                            <span className="text-[11px] font-bold truncate">{r.name}</span>
                          </div>
                          <span className="text-[11px] font-hud-mono font-bold text-amber-300 shrink-0">
                            {r.odds.toFixed(1)}x
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[9px] font-hud-mono text-amber-200/75 mt-0.5">
                          <span className="truncate">{r.craftType}</span>
                          <span className="shrink-0 ml-1">
                            {r.condition} · {'★'.repeat(r.formScore)}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Stake Presets & Action Controls */}
                {(() => {
                  const standingsList = hud.podrace?.standings ?? [];
                  const chosen =
                    standingsList.find((r) => r.id === selectedRacerId) ?? standingsList[0];
                  const effectiveWager = Math.min(hud.credits, Math.max(1, wagerAmount));
                  const canBet =
                    hud.podrace?.status === 'OPEN' &&
                    !hud.podrace?.activeBet &&
                    hud.credits > 0 &&
                    Boolean(chosen);
                  const estPayout = chosen ? Math.round(effectiveWager * chosen.odds) : 0;

                  return (
                    <div className="border-t border-amber-800/60 pt-2 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex flex-wrap items-center gap-1">
                          {[10, 25, 50].map((amt) => (
                            <button
                              key={amt}
                              onClick={() => setWagerAmount(amt)}
                              className={`px-2 py-1 border text-[10px] font-hud-mono cursor-pointer ${
                                wagerAmount === amt
                                  ? 'bg-amber-600 border-amber-200 text-white font-bold'
                                  : 'bg-[#1f140d] border-amber-700/60 text-amber-200 hover:bg-amber-900/50'
                              }`}
                            >
                              {amt} CR
                            </button>
                          ))}
                          <button
                            onClick={() => setWagerAmount(Math.max(1, hud.credits))}
                            className="px-2 py-1 bg-amber-900/70 hover:bg-amber-800 border border-amber-500/70 text-[10px] font-hud-mono font-bold text-amber-100 cursor-pointer"
                          >
                            ALL-IN
                          </button>
                          <button
                            onClick={() => setWagerAmount((w) => Math.max(5, w - 10))}
                            className="px-2 py-1 bg-[#1f140d] border border-amber-700/60 text-[10px] font-hud-mono text-amber-200 cursor-pointer"
                          >
                            -10
                          </button>
                          <button
                            onClick={() =>
                              setWagerAmount((w) => Math.min(Math.max(10, hud.credits), w + 10))
                            }
                            className="px-2 py-1 bg-[#1f140d] border border-amber-700/60 text-[10px] font-hud-mono text-amber-200 cursor-pointer"
                          >
                            +10
                          </button>
                        </div>
                        <div className="text-[10px] font-hud-mono text-sky-300">
                          Stake {effectiveWager} CR → Win {estPayout} CR
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                          disabled={!canBet}
                          onClick={() => {
                            if (chosen) {
                              engineBridgeRef.current.placePodBet?.(chosen.id, effectiveWager);
                            }
                          }}
                          className="min-h-[36px] px-3.5 py-1.5 bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-xs font-bold text-white cursor-pointer disabled:cursor-not-allowed"
                        >
                          {hud.podrace?.activeBet ? 'Ticket Placed' : `Place ${effectiveWager} CR Bet`}
                        </button>

                        {hud.podrace?.status === 'OPEN' && (
                          <button
                            onClick={() => engineBridgeRef.current.startPodraceNow?.()}
                            className="min-h-[36px] px-3 py-1.5 bg-amber-700 hover:bg-amber-600 border border-amber-400/70 text-xs font-bold text-amber-50 cursor-pointer"
                          >
                            Start Heat Now
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* SINGLE ARENA SEAT TICKET VENDOR MODAL (TOUCH-SCROLL & SAFE AREA) */}
        {/* ================================================================ */}
        {started && ticketModalOpen && !dialogue && !paused && (
          <div
            className="absolute inset-0 z-30 flex items-center justify-center bg-black/65 safe-modal-inset"
            role="dialog"
            aria-modal="true"
            aria-label="Arena Seat Ticket Vendor"
            onPointerDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onClick={(e) => {
              if (e.target === e.currentTarget) setTicketModalOpen(false);
            }}
          >
            <div
              className="w-full max-w-[520px] max-h-full overflow-hidden flex flex-col bg-[#140d09]/96 border-2 border-amber-500/85 text-amber-50 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="shrink-0 flex items-center justify-between gap-2 border-b border-amber-800/60 px-3 sm:px-4 py-2.5 bg-[#100a06]">
                <div>
                  <div className="text-[10px] font-hud-mono uppercase tracking-wider text-amber-400">
                    Mos Espa Grand Arena Box Office
                  </div>
                  <h2 className="text-sm sm:text-base font-bold text-amber-100">
                    Select Seating Tier &amp; Teleport
                  </h2>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-hud-mono font-bold text-amber-300">
                    {hud.credits} CR
                  </span>
                  <button
                    type="button"
                    onClick={() => setTicketModalOpen(false)}
                    className="min-h-[38px] px-3.5 py-1 bg-[#241710] hover:bg-amber-900/60 border border-amber-700/60 text-xs font-hud-mono text-amber-200 cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>

              <div className="modal-scroll flex-1 min-h-0 p-3 sm:p-4" {...modalScrollTouch}>
                <div className="space-y-1.5">
                  {MOS_ESPA_SEATS.map((seat) => {
                    const occupants = mpPlayers.filter((p) => p.seatId === seat.id);
                    const isSelfHere = occupants.some((p) => p.id === mpSelfId);
                    const otherCount = occupants.filter((p) => p.id !== mpSelfId).length;
                    const isFull = !isSelfHere && otherCount >= SEAT_CAPACITY_PER_SECTION;
                    const canAfford = hud.credits >= seat.price;
                    return (
                      <button
                        key={seat.id}
                        disabled={!canAfford || isFull}
                        onClick={() => engineBridgeRef.current.buySeatTicket?.(seat.id)}
                        className="w-full text-left px-3 py-2 bg-[#1e130c] hover:bg-amber-950/75 disabled:opacity-45 border border-amber-700/60 hover:border-amber-400/80 flex items-center justify-between gap-2.5 cursor-pointer disabled:cursor-not-allowed transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] font-hud-mono font-bold text-amber-400">
                              {seat.tier}
                            </span>
                            <span className="text-[9px] font-hud-mono px-1.5 py-0.5 bg-[#120b07] border border-amber-800/60 text-sky-300">
                              {seat.elevationLabel}
                            </span>
                            <span
                              className={`text-[9px] font-hud-mono px-1.5 py-0.5 border ${
                                isFull
                                  ? 'bg-red-950/80 border-red-600/70 text-red-200'
                                  : occupants.length > 0
                                  ? 'bg-emerald-950/80 border-emerald-500/70 text-emerald-200'
                                  : 'bg-[#120b07] border-amber-800/60 text-amber-200/80'
                              }`}
                            >
                              {occupants.length}/{SEAT_CAPACITY_PER_SECTION} Seats
                              {occupants.length > 0
                                ? ` · ${occupants.map((p) => (p.id === mpSelfId ? 'You' : p.name)).join(', ')}`
                                : ''}
                            </span>
                          </div>
                          <div className="text-xs font-bold text-amber-50 mt-0.5">{seat.label}</div>
                          <div className="text-[10px] text-amber-200/75 truncate">{seat.viewDesc}</div>
                        </div>
                        <span className="shrink-0 text-[11px] font-hud-mono font-bold px-2.5 py-1 bg-amber-700/85 border border-amber-400/70 text-amber-50">
                          {isFull ? 'Full (2/2)' : `${seat.price} CR · Sit`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* KRAYT'S LUCK CASINO — SABACC CARD TABLE MODAL                    */}
        {/* ================================================================ */}
        {started && sabaccModalOpen && !dialogue && !paused && (
          <SabaccGame
            tableId={activeSabaccTableId}
            credits={hud.credits}
            muted={muted}
            isCssRotatedLandscape={isCssRotatedLandscape}
            onCreditsDelta={(delta) => engineBridgeRef.current.applyCreditsDelta?.(delta)}
            onLeave={() => setSabaccModalOpen(false)}
          />
        )}

        {/* ================================================================ */}
        {/* NPC DIALOGUE PANEL (SCROLLABLE & TOUCH-FRIENDLY EXIT)            */}
        {/* ================================================================ */}
        {dialogue && (
          <div
            className="absolute inset-0 z-30 flex items-end justify-center bg-black/35 safe-modal-inset"
            role="dialog"
            aria-modal="true"
            aria-label="Conversation"
            onPointerDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                engineBridgeRef.current.triggerAction?.('close');
              }
            }}
          >
            <div
              className="w-full max-w-[580px] max-h-[90%] overflow-hidden flex flex-col bg-[#140d09]/96 border-2 border-amber-600/85 text-amber-50 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="shrink-0 flex items-center justify-between gap-2 border-b border-amber-800/60 px-3 sm:px-4 py-2 bg-[#100a06]">
                <div className="min-w-0">
                  <span className="text-sm font-bold text-amber-300">{dialogue.speaker}</span>
                  <span className="text-[10px] font-hud-mono text-amber-400/75 ml-2 hidden sm:inline">
                    {dialogue.title}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => engineBridgeRef.current.triggerAction?.('close')}
                  className="min-h-[38px] px-3.5 py-1 bg-[#241710] hover:bg-amber-900/60 border border-amber-700/60 text-xs font-hud-mono text-amber-200 cursor-pointer shrink-0"
                >
                  Close
                </button>
              </div>
              <div className="modal-scroll flex-1 min-h-0 p-3 sm:p-4" {...modalScrollTouch}>
                <p className="text-xs leading-relaxed text-amber-100 min-h-[36px] mb-3">
                  {dialogue.shownText}
                </p>
                <div className="flex flex-wrap gap-2">
                  {dialogue.choices.map((c, idx) => (
                    <button
                      key={idx}
                      onClick={() => engineBridgeRef.current.triggerAction?.(c.action, c.nextNode)}
                      className="min-h-[36px] px-3 py-1.5 bg-amber-900/50 hover:bg-amber-700/70 border border-amber-500/60 text-xs text-amber-100 font-medium cursor-pointer transition-colors"
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* PAUSE / INVENTORY / CLASS / MULTIPLAYER MENU (TAB)               */}
        {/* ================================================================ */}
        {paused && (
          <MenuModal
            menuTab={menuTab}
            onTabChange={setMenuTab}
            zoneName={hud.zoneName}
            credits={hud.credits}
            inventory={hud.inventory}
            itemsCatalog={ITEMS}
            hasSaveFile={hasSaveFile}
            saveFeedback={saveFeedback}
            selectedClass={selectedClass}
            playerName={playerName}
            roomCode={roomCode}
            mpStatus={mpStatus}
            mpSelfId={mpSelfId}
            mpHostId={mpHostId}
            mpMode={mpMode}
            mpPlayers={mpPlayers}
            mpFeedback={mpFeedback}
            partyId={partyId}
            pendingPartyInvite={pendingPartyInvite}
            zoneNames={Object.fromEntries(Object.values(ZONES).map((z) => [z.id, z.name]))}
            onClose={() => setPaused(false)}
            onUseBacta={() => engineBridgeRef.current.useBacta?.()}
            onSaveGame={() => engineBridgeRef.current.saveGame?.()}
            onLoadGame={() => engineBridgeRef.current.loadGame?.()}
            onResetGame={() => engineBridgeRef.current.resetGame?.()}
            isFullViewport={isFullViewport}
            isCssRotatedLandscape={isCssRotatedLandscape}
            onExitFullscreen={() => void toggleFullscreenHorizontal()}
            onSelectClass={(cid) => engineBridgeRef.current.setPlayerClass?.(cid)}
            onUpdateName={(name) => engineBridgeRef.current.setPlayerDisplayName?.(name)}
            onJoinRoom={(code) => engineBridgeRef.current.joinRoom?.(code)}
            onCreateNewRoom={() => engineBridgeRef.current.createNewRoom?.()}
            onHostRoom={() => engineBridgeRef.current.hostCurrentRoom?.()}
            onInviteToParty={(targetId) => engineBridgeRef.current.inviteToParty?.(targetId)}
            onRespondPartyInvite={(fromId, accept) => engineBridgeRef.current.respondPartyInvite?.(fromId, accept)}
            onLeaveParty={() => engineBridgeRef.current.leaveParty?.()}
          />
        )}

        {/* Companion Droid Picker / Customizer Modal */}
        <DroidPickerModal
          open={droidPickerOpen}
          currentCompanion={hud.companionDroid}
          isCssRotatedLandscape={isCssRotatedLandscape}
          onConfirm={(cfg) => engineBridgeRef.current.selectCompanionDroid?.(cfg)}
          onClose={() => setDroidPickerOpen(false)}
        />

        {/* Incoming Party Invite Toast (visible even when menu is closed) */}
        {started && !paused && pendingPartyInvite && (
          <div className="absolute top-14 left-1/2 -translate-x-1/2 z-40 bg-[#251532]/95 border-2 border-purple-400 px-3 py-2 flex items-center gap-2.5 text-xs text-purple-100 shadow-2xl">
            <span>
              Party invite from <strong className="text-white">{pendingPartyInvite.fromName}</strong>
            </span>
            <button
              type="button"
              onClick={() => engineBridgeRef.current.respondPartyInvite?.(pendingPartyInvite.fromId, true)}
              className="px-2 py-0.5 bg-purple-600 hover:bg-purple-500 text-white font-bold cursor-pointer"
            >
              Accept
            </button>
            <button
              type="button"
              onClick={() => engineBridgeRef.current.respondPartyInvite?.(pendingPartyInvite.fromId, false)}
              className="px-2 py-0.5 bg-[#1b110c] hover:bg-amber-900/60 border border-amber-700/60 text-amber-100 cursor-pointer"
            >
              Decline
            </button>
          </div>
        )}

        {/* ================================================================ */}
        {/* TITLE / PRESS START OVERLAY                                      */}
        {/* ================================================================ */}
        {!started && (
          <div
            className="overflow-y-auto safe-modal-inset absolute inset-0 z-30 bg-[#0d0805]/86 flex flex-col items-center p-2.5 sm:p-6 text-center"
            data-gamepad-overlay="true"
            onPointerDown={(e) => e.stopPropagation()}
            {...modalScrollTouch}
          >
            <div className="m-auto w-full max-w-[620px] flex flex-col items-center py-2">
              <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-amber-100 mb-1">
                Mos Eisley Bounty
              </h1>
              <p className="text-xs sm:text-sm text-amber-200/80 max-w-md mb-3 sm:mb-4 leading-relaxed">
                Choose your Outer Rim class, explore Mos Eisley solo or with friends by room code, and hunt Captain Skar.
              </p>

              {/* Compact Class Picker */}
              <div className="w-full max-w-[620px] grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3.5 sm:mb-4">
                {CLASS_ORDER.map((cid) => {
                  const cls = PLAYER_CLASSES[cid];
                  const active = cid === selectedClass;
                  return (
                    <button
                      key={cid}
                      type="button"
                      onClick={() => engineBridgeRef.current.setPlayerClass?.(cid, true)}
                      className={`p-2 border text-left transition-colors cursor-pointer ${
                        active
                          ? `${cls.badgeBgCss} shadow-md`
                          : 'bg-[#1a110b]/90 border-amber-800/60 hover:border-amber-500/70'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className={`text-[11px] font-bold truncate ${active ? 'text-white' : 'text-amber-100'}`}>
                          {cls.shortName}
                        </span>
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: cls.boltColorCss }}
                          aria-hidden="true"
                        />
                      </div>
                      <div className={`text-[9px] font-hud-mono truncate mt-0.5 ${cls.accentCss}`}>
                        {cls.tagline}
                      </div>
                      <div className="text-[9px] font-hud-mono text-amber-200/75 mt-1">
                        HP {cls.baseMaxHp} · DMG {cls.blasterDamage}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
                <button
                  type="button"
                  data-start="true"
                  onClick={handleStartGame}
                  className="min-h-[40px] px-5 sm:px-6 py-2 sm:py-2.5 bg-amber-600 hover:bg-amber-500 text-xs sm:text-sm font-bold text-white tracking-wide cursor-pointer transition-colors"
                >
                  Enter Cantina
                </button>
                {!isFullViewport && (
                  <button
                    type="button"
                    onClick={() => {
                      void toggleFullscreenHorizontal();
                      handleStartGame();
                    }}
                    className="min-h-[40px] px-4 py-2 sm:py-2.5 bg-amber-900/70 hover:bg-amber-800/80 border border-amber-500/70 text-xs sm:text-sm font-bold text-amber-100 cursor-pointer transition-colors"
                  >
                    Full-Screen Horizontal
                  </button>
                )}
                {hasSaveFile && (
                  <button
                    type="button"
                    onClick={() => {
                      handleStartGame();
                      engineBridgeRef.current.loadGame?.();
                    }}
                    className="min-h-[40px] px-4 sm:px-5 py-2 sm:py-2.5 bg-[#231710] hover:bg-amber-900/60 border border-amber-600/70 text-xs sm:text-sm font-bold text-amber-200 cursor-pointer transition-colors"
                  >
                    Continue Saved Run
                  </button>
                )}
              </div>

              {/* Optional Join Room Bar */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (isValidRoomCode(joinCodeInput)) {
                    engineBridgeRef.current.joinRoom?.(joinCodeInput);
                    handleStartGame();
                  }
                }}
                className="mt-3 flex flex-wrap items-center justify-center gap-2"
              >
                <span className="text-[10px] font-hud-mono uppercase tracking-wider text-cyan-300/90">
                  Room: <strong className="tracking-[0.14em]">{roomCode}</strong>
                </span>
                <input
                  type="text"
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(normalizeRoomCode(e.target.value))}
                  placeholder="Join code..."
                  maxLength={8}
                  aria-label="Join friend room code"
                  className="w-36 bg-[#160f0a] border border-amber-700/70 px-2.5 py-1 text-[11px] font-hud-mono uppercase tracking-wider text-amber-100 placeholder:text-amber-500/50 focus:outline-none focus:border-cyan-400"
                />
                <button
                  type="submit"
                  disabled={!isValidRoomCode(joinCodeInput)}
                  className="min-h-[34px] px-2.5 py-1 bg-cyan-800 hover:bg-cyan-700 disabled:opacity-40 border border-cyan-500/60 text-[11px] font-bold text-white cursor-pointer disabled:cursor-not-allowed"
                >
                  Join &amp; Play
                </button>
              </form>

              <div className="mt-3 sm:mt-4 text-[10px] sm:text-[11px] font-hud-mono text-amber-300/75 px-2">
                {gamepadConnected
                  ? 'Xbox / Retroid Gamepad: L-Stick Move · R-Stick Look · A Use · B Back · X Heal · Y Droid · RT Fire · LT View · Start Menu'
                  : 'WASD Move · Q/E or Drag Look · V View · Space Use · Click/F Fire · Tab Menu & Room Code'}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
