export type PerfTier = 'high' | 'balanced' | 'performance' | 'eco';

export interface PerfConfig {
  tier: PerfTier;
  pixelRatioCap: number;
  shadowMapInterval: number;
  broadcastIntervalSec: number;
  hudIntervalSec: number;
  ambientParticlesEnabled: boolean;
}

export const PERF_CONFIGS: Record<PerfTier, PerfConfig> = {
  high: {
    tier: 'high',
    pixelRatioCap: 1.5,
    shadowMapInterval: 1,
    broadcastIntervalSec: 0,
    hudIntervalSec: 0.13,
    ambientParticlesEnabled: true,
  },
  balanced: {
    tier: 'balanced',
    pixelRatioCap: 1.25,
    shadowMapInterval: 2,
    broadcastIntervalSec: 0.012,
    hudIntervalSec: 0.17,
    ambientParticlesEnabled: true,
  },
  performance: {
    tier: 'performance',
    pixelRatioCap: 1.0,
    shadowMapInterval: 3,
    broadcastIntervalSec: 0.022,
    hudIntervalSec: 0.22,
    ambientParticlesEnabled: true,
  },
  eco: {
    tier: 'eco',
    pixelRatioCap: 0.85,
    shadowMapInterval: 4,
    broadcastIntervalSec: 0.036,
    hudIntervalSec: 0.28,
    ambientParticlesEnabled: false,
  },
};

const TIER_ORDER: PerfTier[] = ['high', 'balanced', 'performance', 'eco'];

export interface PerfGovernor {
  tier: PerfTier;
  emaFrameMs: number;
  sampleCount: number;
  stableGoodSamples: number;
  stableSlowSamples: number;
  lastChangeElapsed: number;
}

/**
 * Picks an initial per-player quality tier based on device hints so
 * phones and lower-core laptops start smooth right on frame 1.
 */
export function selectInitialPerfTier(opts: {
  isSoftwareGl?: boolean;
  isTouchDevice?: boolean;
  hardwareConcurrency?: number;
}): PerfTier {
  if (opts.isSoftwareGl) return 'performance';
  const cores = opts.hardwareConcurrency ?? 8;
  if (opts.isTouchDevice) {
    return cores <= 4 ? 'performance' : 'balanced';
  }
  if (cores <= 4) return 'balanced';
  return 'high';
}

export function createPerfGovernor(initialTier: PerfTier = 'high'): PerfGovernor {
  return {
    tier: initialTier,
    emaFrameMs: 16.7,
    sampleCount: 0,
    stableGoodSamples: 0,
    stableSlowSamples: 0,
    lastChangeElapsed: 0,
  };
}

/**
 * Feeds one raw frame duration (in ms) and adapts the player's local quality tier
 * with hysteresis so resolution/shadows stay steady and never strobe.
 * Returns `true` if the tier changed.
 */
export function recordPerfSample(
  gov: PerfGovernor,
  rawFrameMs: number,
  elapsedSec: number
): boolean {
  if (!Number.isFinite(rawFrameMs) || rawFrameMs <= 0) return false;
  // Clamp huge pause/tab-switch spikes so switching tabs never tanks quality.
  const clampedMs = Math.min(rawFrameMs, 120);
  gov.sampleCount += 1;
  const alpha = gov.sampleCount <= 10 ? 0.25 : 0.08;
  gov.emaFrameMs = gov.emaFrameMs + (clampedMs - gov.emaFrameMs) * alpha;

  // Give the scene a brief warmup before adapting.
  if (gov.sampleCount < 24 || elapsedSec - gov.lastChangeElapsed < 2.0) {
    return false;
  }

  const idx = TIER_ORDER.indexOf(gov.tier);

  // Drop a tier if average frame time stays above ~24ms (<~41 FPS).
  if (gov.emaFrameMs > 24.5 && idx < TIER_ORDER.length - 1) {
    gov.stableSlowSamples += 1;
    gov.stableGoodSamples = 0;
    if (gov.stableSlowSamples >= 18) {
      gov.tier = TIER_ORDER[idx + 1];
      gov.stableSlowSamples = 0;
      gov.lastChangeElapsed = elapsedSec;
      return true;
    }
    return false;
  }

  // Climb back up gently only when comfortably locked near 60 FPS (<15.5ms).
  if (gov.emaFrameMs < 15.5 && idx > 0) {
    gov.stableGoodSamples += 1;
    gov.stableSlowSamples = 0;
    if (gov.stableGoodSamples >= 90) {
      gov.tier = TIER_ORDER[idx - 1];
      gov.stableGoodSamples = 0;
      gov.lastChangeElapsed = elapsedSec;
      return true;
    }
    return false;
  }

  gov.stableSlowSamples = Math.max(0, gov.stableSlowSamples - 1);
  gov.stableGoodSamples = Math.max(0, gov.stableGoodSamples - 1);
  return false;
}

export function getPerfConfig(tier: PerfTier): PerfConfig {
  return PERF_CONFIGS[tier];
}

/**
 * Only render the secondary offscreen podrace broadcast camera when the player
 * can actually see arena jumbotrons or personal seat podium monitors.
 */
export function shouldRenderPodraceBroadcast(opts: {
  zone: string;
  isSeated: boolean;
  spectatorCamMode: 'stand' | 'trackside' | 'follow';
  playerZ: number;
}): boolean {
  if (opts.zone !== 'mos_espa') return false;
  if (opts.isSeated) {
    return opts.spectatorCamMode === 'stand';
  }
  // Inside the enclosed ground-floor lobby under the stands, no screen is visible.
  return opts.playerZ <= 42.5;
}

/**
 * Seated spectators looking directly at personal monitors get full 60fps broadcast
 * refresh on real GPUs, while walking around the plaza uses the adaptive tier cadence.
 */
export function getEffectiveBroadcastIntervalSec(
  perfCfg: PerfConfig,
  opts: { isSeated: boolean; spectatorCamMode: 'stand' | 'trackside' | 'follow'; isSoftwareGl?: boolean }
): number {
  if (opts.isSoftwareGl) return perfCfg.broadcastIntervalSec;
  if (opts.isSeated && opts.spectatorCamMode === 'stand') {
    return 0;
  }
  return perfCfg.broadcastIntervalSec;
}

/**
 * Golden rule matching Three.js camera forward (-sin(camYaw), -cos(camYaw))
 * with character body forward (+sin(playerYaw), +cos(playerYaw)).
 */
export function cameraYawForBodyYaw(bodyYaw: number): number {
  return bodyYaw + Math.PI;
}
