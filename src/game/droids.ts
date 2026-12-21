export type DroidCompanionType = 'astromech' | 'protocol';

export interface DroidTypeDef {
  id: DroidCompanionType;
  name: string;
  modelCode: string;
  roleTitle: string;
  passiveLabel: string;
  passiveDesc: string;
  activeLabel: string;
  activeDesc: string;
  cooldownSec: number;
  energyRegenMult: number;
  creditBonusMult: number;
  taxiDiscountMult: number;
  activeHealHp: number;
  activeRestoreEnergy: number;
  activeDamageMult: number;
  activeSpeedMult: number;
  activeBuffSec: number;
  accentCss: string;
}

export interface DroidColorPreset {
  id: string;
  name: string;
  bodyHex: number;
  accentHex: number;
  swatchCss: string;
  accentCss: string;
}

export interface CompanionDroidConfig {
  type: DroidCompanionType;
  colorId: string;
}

export const DROID_TYPES: Record<DroidCompanionType, DroidTypeDef> = {
  astromech: {
    id: 'astromech',
    name: 'Astromech Unit',
    modelCode: 'R2-SERIES',
    roleTitle: 'Field Support & Repair',
    passiveLabel: '+35% Energy Regen',
    passiveDesc: 'Continuously stabilizes your blaster power cell for faster recharge.',
    activeLabel: 'Repair Pulse',
    activeDesc: 'Restores +24 HP and +45 Energy with a quick field surge.',
    cooldownSec: 18,
    energyRegenMult: 1.35,
    creditBonusMult: 1.0,
    taxiDiscountMult: 1.0,
    activeHealHp: 24,
    activeRestoreEnergy: 45,
    activeDamageMult: 1.0,
    activeSpeedMult: 1.0,
    activeBuffSec: 0,
    accentCss: 'text-sky-300',
  },
  protocol: {
    id: 'protocol',
    name: 'Protocol Unit',
    modelCode: '3PO-SERIES',
    roleTitle: 'Brokerage & Tactical Uplink',
    passiveLabel: '+25% Credits · 50% Taxi',
    passiveDesc: 'Negotiates higher payouts on loot, bounties, and races plus half-price speeder taxis.',
    activeLabel: 'Tactical Surge',
    activeDesc: 'Boosts blaster damage +30% and movement speed +15% for 10s.',
    cooldownSec: 20,
    energyRegenMult: 1.0,
    creditBonusMult: 1.25,
    taxiDiscountMult: 0.5,
    activeHealHp: 0,
    activeRestoreEnergy: 15,
    activeDamageMult: 1.3,
    activeSpeedMult: 1.15,
    activeBuffSec: 10,
    accentCss: 'text-amber-300',
  },
};

export const DROID_TYPE_ORDER: DroidCompanionType[] = ['astromech', 'protocol'];

export const DROID_COLORS: DroidColorPreset[] = [
  {
    id: 'cobalt',
    name: 'Cobalt Blue',
    bodyHex: 0xe2e8f0,
    accentHex: 0x2563eb,
    swatchCss: '#2563eb',
    accentCss: '#60a5fa',
  },
  {
    id: 'crimson',
    name: 'Rebel Crimson',
    bodyHex: 0xf1f5f9,
    accentHex: 0xc81e1e,
    swatchCss: '#c81e1e',
    accentCss: '#f87171',
  },
  {
    id: 'gold',
    name: 'Sunburst Gold',
    bodyHex: 0xe5b94c,
    accentHex: 0x92400e,
    swatchCss: '#e5b94c',
    accentCss: '#fde68a',
  },
  {
    id: 'silver',
    name: 'Chrome Silver',
    bodyHex: 0xcbd5e1,
    accentHex: 0x475569,
    swatchCss: '#cbd5e1',
    accentCss: '#e2e8f0',
  },
  {
    id: 'emerald',
    name: 'Emerald Jade',
    bodyHex: 0xdbe6df,
    accentHex: 0x059669,
    swatchCss: '#059669',
    accentCss: '#34d399',
  },
  {
    id: 'violet',
    name: 'Royal Violet',
    bodyHex: 0xe5dff5,
    accentHex: 0x7c3aed,
    swatchCss: '#7c3aed',
    accentCss: '#c4b5fd',
  },
  {
    id: 'ochre',
    name: 'Dune Ochre',
    bodyHex: 0xebd7bc,
    accentHex: 0xd97706,
    swatchCss: '#d97706',
    accentCss: '#fbbf24',
  },
  {
    id: 'obsidian',
    name: 'Imperial Obsidian',
    bodyHex: 0x2b313c,
    accentHex: 0x38bdf8,
    swatchCss: '#2b313c',
    accentCss: '#38bdf8',
  },
];

export const DEFAULT_DROID_COLOR_ID = 'cobalt';

export function isValidDroidType(v: unknown): v is DroidCompanionType {
  return v === 'astromech' || v === 'protocol';
}

export function getDroidColorPreset(colorId: unknown): DroidColorPreset {
  if (typeof colorId === 'string') {
    const found = DROID_COLORS.find((c) => c.id === colorId);
    if (found) return found;
  }
  return DROID_COLORS[0];
}

export function sanitizeCompanionDroid(raw: unknown): CompanionDroidConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as { type?: unknown; colorId?: unknown };
  if (!isValidDroidType(obj.type)) return null;
  const color = getDroidColorPreset(obj.colorId);
  return { type: obj.type, colorId: color.id };
}

export function computeDroidCreditReward(
  baseCredits: number,
  companion: CompanionDroidConfig | null
): number {
  if (!companion) return Math.round(baseCredits);
  const mult = DROID_TYPES[companion.type].creditBonusMult;
  return Math.round(baseCredits * mult);
}

export function computeTaxiFare(
  baseFare: number,
  companion: CompanionDroidConfig | null
): number {
  if (!companion) return Math.round(baseFare);
  const mult = DROID_TYPES[companion.type].taxiDiscountMult;
  return Math.max(0, Math.round(baseFare * mult));
}

export function computeDroidPerks(
  companion: CompanionDroidConfig | null,
  buffRemainingSec: number
): {
  energyRegenMult: number;
  damageMult: number;
  speedMult: number;
  creditBonusMult: number;
  taxiDiscountMult: number;
} {
  if (!companion) {
    return {
      energyRegenMult: 1,
      damageMult: 1,
      speedMult: 1,
      creditBonusMult: 1,
      taxiDiscountMult: 1,
    };
  }
  const def = DROID_TYPES[companion.type];
  const buffActive = buffRemainingSec > 0;
  return {
    energyRegenMult: def.energyRegenMult,
    damageMult: buffActive ? def.activeDamageMult : 1,
    speedMult: buffActive ? def.activeSpeedMult : 1,
    creditBonusMult: def.creditBonusMult,
    taxiDiscountMult: def.taxiDiscountMult,
  };
}
