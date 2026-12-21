import * as THREE from 'three';
import type { TextureLibrary } from './textures';
import { getClassDef, type ClassId } from './classes';
import {
  createStarWarsCharacter,
  validateCharacterRig,
  type StarWarsCharacterConfig,
  type CharacterArchetype,
  type VisorStyle,
  type WeaponAttachment,
} from './characterFactory';

export {
  createStarWarsCharacter,
  validateCharacterRig,
  type StarWarsCharacterConfig,
  type CharacterArchetype,
  type VisorStyle,
  type WeaponAttachment,
};

export interface JointedActorRig {
  group: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftForearm?: THREE.Group;
  rightForearm?: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftShin?: THREE.Group;
  rightShin?: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  coatTail?: THREE.Group;
  blobShadow: THREE.Mesh;
  muzzlePoint: THREE.Object3D;
  handWeapon?: THREE.Group;
  holsterWeapon?: THREE.Group;
  gunSlide?: THREE.Group;
  muzzleFlash?: THREE.Group;
  energyBarMat?: THREE.MeshBasicMaterial;
  ventOrigins?: THREE.Object3D[];
}

export interface CitizenActor {
  group: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftForearm?: THREE.Group;
  rightForearm?: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftShin?: THREE.Group;
  rightShin?: THREE.Group;
  torso?: THREE.Group;
  coatTail?: THREE.Group;
  homeX: number;
  homeZ: number;
  patrolRadius: number;
  angle: number;
  speed: number;
  hasParasol: boolean;
}

export function makeBlobShadow(tex: THREE.CanvasTexture, radius = 0.56): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    opacity: 0.76,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.028;
  return mesh;
}

/**
 * Hero Player Model: Sculpted Outer Rim Armored Bounty Hunter / Smuggler
 * with Mandalore T-visor helmet, antenna rangefinder, mini jetpack, draped desert scarf,
 * swaying waist kama, dual hip holsters, beveled shoulder armor flanges, and DL-18 blaster.
 */
export function buildScoundrelModel(tex: TextureLibrary): JointedActorRig {
  return buildClassPlayerModel('bounty_hunter', tex);
}

/**
 * Builds a distinct sculpted 3D character rig for each playable Outer Rim class.
 */
export function buildClassPlayerModel(classId: ClassId, tex: TextureLibrary): JointedActorRig {
  if (classId === 'smuggler') {
    return createStarWarsCharacter(
      {
        archetype: 'mechanic',
        primaryColor: 0x7c5333,     // Corellian flight leather
        secondaryColor: 0x3b2c22,   // Dark boots & harness
        accentColor: 0xd9a84c,      // Brass buckles
        clothColor: 0x2c4b5c,       // Spacer vest / scarf
        skinTone: 0xd8a37c,
        hairColor: 0x453020,
        eyeColor: 0x3b6e84,
        visorColor: 0xfbbf24,
        hasPoncho: true,
        hasScarf: true,
        hasSpacerHat: true,
        hasGoggles: true,
        hasHolsters: true,
        hasBandolier: true,
        stubble: true,
        weathered: true,
        weapon: 'dl18_blaster',
      },
      tex
    );
  }
  if (classId === 'heavy_trooper') {
    return createStarWarsCharacter(
      {
        archetype: 'raider_captain',
        primaryColor: 0x9a4822,     // Heavy burnt-ochre siege armor
        secondaryColor: 0x2a2e35,   // Dark durasteel undersuit
        accentColor: 0xe6b450,      // Squad leader gold trim
        clothColor: 0x473429,       // Heavy kama
        visorColor: 0xfb923c,
        visorStyle: 't_visor',
        rimTint: 0x3b1f10,
        hasCrest: true,
        hasBandolier: true,
        hasKama: true,
        hasJetpack: true,
        shoulderDecal: true,
        scale: 1.07,
        weapon: 'carbine',
      },
      tex
    );
  }
  if (classId === 'shadow_scout') {
    return createStarWarsCharacter(
      {
        archetype: 'hooded_hunter',
        primaryColor: 0x27403c,     // Deep teal-slate scout armor
        secondaryColor: 0x1c2126,   // Shadow gear
        accentColor: 0x5eead4,      // Emerald-cyan telemetry trim
        clothColor: 0x1f2b29,       // Dune stealth cloak
        visorColor: 0x34d399,
        visorStyle: 'slit',
        rimTint: 0x0f2622,
        hasHood: true,
        hasCloak: true,
        hasKama: true,
        hasBandolier: true,
        shoulderDecal: true,
        scale: 0.99,
        weapon: 'carbine',
      },
      tex
    );
  }
  // Default: Mandalorian Bounty Hunter
  return createStarWarsCharacter(
    {
      archetype: 'bounty_hunter',
      primaryColor: 0x3b4d5c,     // Weathered Beskar steel-slate
      secondaryColor: 0x3b2a20,   // Dark leather under-gear
      accentColor: 0xc99642,      // Burnished brass/gold trim
      clothColor: 0x7c2d23,       // Sun-faded crimson kama & scarf
      visorColor: 0x0b1520,
      visorStyle: 't_visor',
      rimTint: 0x2a241a,
      hasRangefinder: true,
      hasJetpack: true,
      hasScarf: true,
      hasKama: true,
      hasHolsters: true,
      hasBandolier: true,
      shoulderDecal: true,
      weapon: 'dl18_blaster',
    },
    tex
  );
}

/**
 * Crisp floating 3D sprite nameplate for remote multiplayer players.
 */
export function buildPlayerNameplate(
  name: string,
  classId: ClassId
): { sprite: THREE.Sprite; texture: THREE.CanvasTexture; update: (nextName: string, nextClass: ClassId) => void } {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;

  const draw = (n: string, cid: ClassId) => {
    if (!ctx) return;
    const cls = getClassDef(cid);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(18, 12, 8, 0.84)';
    ctx.strokeStyle = cls.boltColorCss;
    ctx.lineWidth = 3;
    ctx.fillRect(10, 8, 236, 48);
    ctx.strokeRect(10, 8, 236, 48);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fffbeb';
    ctx.font = 'bold 21px "Trebuchet MS", sans-serif';
    ctx.fillText(n.slice(0, 14), 128, 26);

    ctx.fillStyle = cls.boltColorCss;
    ctx.font = 'bold 12px "Consolas", monospace';
    ctx.fillText(cls.shortName.toUpperCase(), 128, 45);
    texture.needsUpdate = true;
  };

  draw(name, classId);
  const mat = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.02, 0.26, 1);
  sprite.position.set(0, 2.15, 0);
  return { sprite, texture, update: draw };
}

/**
 * Bustling Mos Eisley / Cantina / Mos Espa Citizens, Bookie, Ticket Vendor & Spectators
 */
export function buildCitizenNPC(
  tex: TextureLibrary,
  variant: 'lady_teal' | 'lady_olive' | 'merchant_sand' | 'noble_teal'
): {
  group: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftForearm?: THREE.Group;
  rightForearm?: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftShin?: THREE.Group;
  rightShin?: THREE.Group;
  torso?: THREE.Group;
  coatTail?: THREE.Group;
} {
  const pickCfg = (): StarWarsCharacterConfig => {
    if (variant === 'lady_teal') {
      return {
        archetype: 'citizen_lady',
        primaryColor: 0x266c78,
        secondaryColor: 0x4d3a2d,
        accentColor: 0xd8b164,
        clothColor: 0x266c78,
        skinTone: 0xe2ba96,
        hairColor: 0x6e4e34,
        eyeColor: 0x2c6e78,
        feminine: true,
        hasScarf: true,
        scale: 0.96,
      };
    }
    if (variant === 'lady_olive') {
      return {
        archetype: 'citizen_lady',
        primaryColor: 0x5c6642,
        secondaryColor: 0x4f392c,
        accentColor: 0xc99c52,
        clothColor: 0x5c6642,
        skinTone: 0xdcae8a,
        hairColor: 0x573c28,
        eyeColor: 0x5c422c,
        feminine: true,
        hasParasol: true,
        weapon: 'parasol',
      };
    }
    if (variant === 'noble_teal') {
      return {
        archetype: 'citizen_merchant',
        primaryColor: 0x1e5c6b,
        secondaryColor: 0x3b2c24,
        accentColor: 0xd8ae58,
        clothColor: 0x23444f,
        skinTone: 0xdab08c,
        hairColor: 0x3a2a20,
        eyeColor: 0x2e5b6e,
        hasPoncho: true,
        hasKama: true,
        hasScarf: true,
        weathered: true,
        stubble: true,
      };
    }
    return {
      archetype: 'citizen_merchant',
      primaryColor: 0xa68356,
      secondaryColor: 0x4a3828,
      accentColor: 0xc99a54,
      clothColor: 0x8f6b42,
      skinTone: 0xd6a680,
      hairColor: 0x6b5236,
      eyeColor: 0x4a3b2c,
      hasPoncho: true,
      hasBandolier: true,
      stubble: true,
      weathered: true,
    };
  };
  const r = createStarWarsCharacter(pickCfg(), tex);
  return {
    group: r.group,
    head: r.head,
    leftArm: r.leftArm,
    rightArm: r.rightArm,
    leftForearm: r.leftForearm,
    rightForearm: r.rightForearm,
    leftLeg: r.leftLeg,
    rightLeg: r.rightLeg,
    leftShin: r.leftShin,
    rightShin: r.rightShin,
    torso: r.torso,
    coatTail: r.coatTail,
  };
}

/**
 * WA-7 Bartender / Protocol Droid with recessed glowing amber photoreceptor & serving tray
 */
export function buildBartenderDroid(tex: TextureLibrary): { group: THREE.Group; head: THREE.Group } {
  const r = createStarWarsCharacter(
    {
      archetype: 'protocol_droid',
      primaryColor: 0xb6824c,
      secondaryColor: 0x2b3038,
      accentColor: 0xe0b65e,
      visorColor: 0xfbbf24,
      visorStyle: 'photoreceptor',
      rimTint: 0x3a2812,
      weapon: 'tray',
    },
    tex
  );
  return { group: r.group, head: r.head };
}

/**
 * Shadowy Hooded Bounty Hunter in Chalmun's Cantina
 */
export function buildHoodedHunter(tex: TextureLibrary): { group: THREE.Group; head: THREE.Group } {
  const r = createStarWarsCharacter(
    {
      archetype: 'hooded_hunter',
      primaryColor: 0x3d424d,
      secondaryColor: 0x2c242e,
      accentColor: 0xc99c4a,
      clothColor: 0x2c242e,
      visorColor: 0xf43f5e,
      visorStyle: 'slit',
      rimTint: 0x261a24,
      hasHood: true,
      hasCloak: true,
      hasBandolier: true,
      hasKama: true,
      shoulderDecal: true,
      weapon: 'carbine',
    },
    tex
  );
  return { group: r.group, head: r.head };
}

/**
 * Jek "Sparks" — Grizzled Spaceport Mechanic in a leather flight jacket & brass welding goggles
 */
export function buildMechanicModel(tex: TextureLibrary): { group: THREE.Group; head: THREE.Group } {
  const r = createStarWarsCharacter(
    {
      archetype: 'mechanic',
      primaryColor: 0x6b4730,
      secondaryColor: 0x453528,
      accentColor: 0xd4a448,
      clothColor: 0x3b424b,
      skinTone: 0xd89e74,
      hairColor: 0x3b2c22,
      eyeColor: 0x423528,
      visorColor: 0x38bdf8,
      hasGoggles: true,
      hasBandolier: true,
      hasHolsters: true,
      stubble: true,
      scar: true,
      weathered: true,
      weapon: 'wrench',
    },
    tex
  );
  return { group: r.group, head: r.head };
}

/**
 * Jundland Raiders & Raider Captain Skar
 */
export function buildRaiderModel(tex: TextureLibrary, isCaptain: boolean): JointedActorRig {
  return createStarWarsCharacter(
    {
      archetype: isCaptain ? 'raider_captain' : 'raider',
      primaryColor: isCaptain ? 0x8b241d : 0x7a6244,
      secondaryColor: 0x3b2e26,
      accentColor: isCaptain ? 0xd9a84c : 0x9c825e,
      clothColor: isCaptain ? 0x6b1a14 : 0x68533a,
      visorColor: 0xff453a,
      visorStyle: 'goggles',
      rimTint: isCaptain ? 0x3b1210 : 0x2a2016,
      hasCloak: isCaptain,
      hasKama: true,
      hasCrest: isCaptain,
      hasBandolier: true,
      hasScarf: true,
      shoulderDecal: true,
      scale: isCaptain ? 1.14 : 1.0,
      weapon: 'carbine',
    },
    tex
  );
}
