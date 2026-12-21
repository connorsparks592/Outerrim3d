export type ClassId = 'bounty_hunter' | 'smuggler' | 'heavy_trooper' | 'shadow_scout';

export interface PlayerClassDef {
  id: ClassId;
  name: string;
  shortName: string;
  tagline: string;
  description: string;
  weaponLabel: string;
  baseMaxHp: number;
  baseMaxEnergy: number;
  blasterDamage: number;
  fireCooldown: number;
  energyCostPerShot: number;
  speedMultiplier: number;
  baseEnergyRegenBonus: number;
  boltColorHex: number;
  boltColorCss: string;
  accentCss: string;
  badgeBgCss: string;
  starterCreditsBonus: number;
}

export const CLASS_ORDER: ClassId[] = [
  'bounty_hunter',
  'smuggler',
  'heavy_trooper',
  'shadow_scout',
];

export const PLAYER_CLASSES: Record<ClassId, PlayerClassDef> = {
  bounty_hunter: {
    id: 'bounty_hunter',
    name: 'Mandalorian Hunter',
    shortName: 'Hunter',
    tagline: 'Balanced · Beskar Armor',
    description: 'Armored tracker with steady blaster output, T-visor helm, and balanced vitality.',
    weaponLabel: 'DL-18 Spacer Blaster',
    baseMaxHp: 110,
    baseMaxEnergy: 100,
    blasterDamage: 26,
    fireCooldown: 0.21,
    energyCostPerShot: 10,
    speedMultiplier: 1.0,
    baseEnergyRegenBonus: 2,
    boltColorHex: 0x38bdf8,
    boltColorCss: '#38bdf8',
    accentCss: 'text-sky-300',
    badgeBgCss: 'bg-sky-950/80 border-sky-500/70',
    starterCreditsBonus: 0,
  },
  smuggler: {
    id: 'smuggler',
    name: 'Corellian Smuggler',
    shortName: 'Smuggler',
    tagline: 'Fast · Rapid Fire',
    description: 'Swift scoundrel built for mobility, rapid bolt fire, and fast capacitor recharge.',
    weaponLabel: 'Quick-Draw DL-18',
    baseMaxHp: 90,
    baseMaxEnergy: 120,
    blasterDamage: 21,
    fireCooldown: 0.15,
    energyCostPerShot: 8,
    speedMultiplier: 1.16,
    baseEnergyRegenBonus: 6,
    boltColorHex: 0xfbbf24,
    boltColorCss: '#fbbf24',
    accentCss: 'text-amber-300',
    badgeBgCss: 'bg-amber-950/80 border-amber-500/70',
    starterCreditsBonus: 25,
  },
  heavy_trooper: {
    id: 'heavy_trooper',
    name: 'Heavy Trooper',
    shortName: 'Trooper',
    tagline: 'Tank · High Damage',
    description: 'Reinforced Outer Rim enforcer sporting siege plating and a heavy plasma carbine.',
    weaponLabel: 'Heavy Siege Carbine',
    baseMaxHp: 145,
    baseMaxEnergy: 95,
    blasterDamage: 36,
    fireCooldown: 0.29,
    energyCostPerShot: 13,
    speedMultiplier: 0.9,
    baseEnergyRegenBonus: 0,
    boltColorHex: 0xfb923c,
    boltColorCss: '#fb923c',
    accentCss: 'text-orange-300',
    badgeBgCss: 'bg-orange-950/80 border-orange-500/70',
    starterCreditsBonus: 0,
  },
  shadow_scout: {
    id: 'shadow_scout',
    name: 'Shadow Scout',
    shortName: 'Scout',
    tagline: 'Agile · Marksman',
    description: 'Cloaked dune recon specialist armed with a tuned long-barrel emerald carbine.',
    weaponLabel: 'Tuned Recon Carbine',
    baseMaxHp: 95,
    baseMaxEnergy: 110,
    blasterDamage: 32,
    fireCooldown: 0.23,
    energyCostPerShot: 10,
    speedMultiplier: 1.08,
    baseEnergyRegenBonus: 4,
    boltColorHex: 0x34d399,
    boltColorCss: '#34d399',
    accentCss: 'text-emerald-300',
    badgeBgCss: 'bg-emerald-950/80 border-emerald-500/70',
    starterCreditsBonus: 10,
  },
};

export const DEFAULT_CLASS_ID: ClassId = 'bounty_hunter';

export function isValidClassId(value: unknown): value is ClassId {
  return typeof value === 'string' && value in PLAYER_CLASSES;
}

export function getClassDef(id: unknown): PlayerClassDef {
  return isValidClassId(id) ? PLAYER_CLASSES[id] : PLAYER_CLASSES[DEFAULT_CLASS_ID];
}

export interface ComputedClassStats {
  maxHp: number;
  maxEnergy: number;
  energyRegenBonus: number;
  blasterDamage: number;
  fireCooldown: number;
  energyCostPerShot: number;
  speedMultiplier: number;
  boltColorHex: number;
}

/**
 * Combines base class attributes with earned gear/upgrade bonuses
 * (e.g., Durasteel Vest +25 HP, Blaster Capacitor tune +regen).
 */
export function computeClassStats(
  classId: ClassId,
  opts?: { hasVestBonus?: boolean; capacitorBonus?: number }
): ComputedClassStats {
  const def = getClassDef(classId);
  const vestBonus = opts?.hasVestBonus ? 25 : 0;
  const capBonus = Math.max(0, Math.min(14, opts?.capacitorBonus ?? 0));
  return {
    maxHp: def.baseMaxHp + vestBonus,
    maxEnergy: def.baseMaxEnergy,
    energyRegenBonus: def.baseEnergyRegenBonus + capBonus,
    blasterDamage: def.blasterDamage,
    fireCooldown: def.fireCooldown,
    energyCostPerShot: def.energyCostPerShot,
    speedMultiplier: def.speedMultiplier,
    boltColorHex: def.boltColorHex,
  };
}
