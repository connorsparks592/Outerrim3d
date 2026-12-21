export type SeatSlotIndex = 0 | 1;

export const SEAT_CAPACITY_PER_SECTION = 2;
export const SEAT_SLOT_SPACING = 1.65;
export const SEAT_EYE_HEIGHT = 1.56;
export const PODIUM_FORWARD_OFFSET = 0.56;
export const PODIUM_SCREEN_HEIGHT = 0.94;

export interface SeatAnchorDef {
  id: string;
  label: string;
  tier: string;
  subtitle: string;
  price: number;
  elevationLabel: string;
  viewDesc: string;
  x: number;
  y: number;
  z: number;
  lookYaw: number;
  lookPitch: number;
  standPos: [number, number, number];
}

export const MOS_ESPA_SEATS: SeatAnchorDef[] = [
  {
    id: 'seat_top_rim',
    label: 'Sky-Rim Crest Box',
    tier: 'Tier 1 · Top of Arena',
    subtitle: 'Highest Rim Crest Panorama',
    price: 45,
    elevationLabel: '18.2m Sky Rim',
    viewDesc: 'Dual box with personal race monitors & high-rim canyon panorama',
    x: -34.5,
    y: 18.2,
    z: 41.8,
    lookYaw: -0.35,
    lookPitch: -0.22,
    standPos: [0, 0, 53.5],
  },
  {
    id: 'seat_vip_box',
    label: 'Hutt VIP Sky-Box',
    tier: 'Tier 2 · Upper Canopy',
    subtitle: 'Shaded Sovereign Box',
    price: 30,
    elevationLabel: '9.8m Canopy Box',
    viewDesc: 'Dual shaded VIP loge overlooking Finish Gantry & Jumbotrons',
    x: 5.5,
    y: 9.8,
    z: 36.9,
    lookYaw: 0.1,
    lookPitch: -0.18,
    standPos: [0, 0, 53.5],
  },
  {
    id: 'seat_east_apex',
    label: 'East Wing · Turn 1 Apex',
    tier: 'Tier 3 · Upper Wing',
    subtitle: 'High Wing Bleacher Deck',
    price: 22,
    elevationLabel: '13.2m Wing',
    viewDesc: 'Dual wing deck watching pods rocket into Mushroom Mesa',
    x: 35.0,
    y: 13.2,
    z: 40.2,
    lookYaw: 0.34,
    lookPitch: -0.2,
    standPos: [0, 0, 53.5],
  },
  {
    id: 'seat_mid_finish',
    label: 'Center Stand · Finish Line',
    tier: 'Tier 4 · Mid Grandstand',
    subtitle: 'Center Grandstand Bleacher',
    price: 15,
    elevationLabel: '9.0m Mid Tier',
    viewDesc: 'Dual finish-line booth with live monitor beside the Start Gantry',
    x: -7.2,
    y: 9.0,
    z: 36.9,
    lookYaw: -0.08,
    lookPitch: -0.18,
    standPos: [0, 0, 53.5],
  },
  {
    id: 'seat_west_mid',
    label: 'West Stand · Final Corner',
    tier: 'Tier 5 · Lower-Mid',
    subtitle: 'West Grandstand Bleacher',
    price: 10,
    elevationLabel: '9.0m West Tier',
    viewDesc: 'Dual booth overlooking the final canyon exit onto the straight',
    x: -15.5,
    y: 9.0,
    z: 36.9,
    lookYaw: -0.22,
    lookPitch: -0.18,
    standPos: [0, 0, 53.5],
  },
  {
    id: 'seat_front_row',
    label: 'Front Row · Trackside Pit Rail',
    tier: 'Tier 6 · Front Row',
    subtitle: 'Dirt-Edge Pit Rail Box',
    price: 5,
    elevationLabel: '1.5m Trackside',
    viewDesc: 'Dual trackside seats inches off the straightaway with monitors',
    x: 6.0,
    y: 1.5,
    z: 23.8,
    lookYaw: 0.25,
    lookPitch: -0.06,
    standPos: [0, 0, 53.5],
  },
];

export interface SeatSlotTransform {
  x: number;
  y: number;
  z: number;
  lookYaw: number;
  lookPitch: number;
  /** World yaw for playerRig (+Z forward) to face the track along lookYaw */
  playerYaw: number;
  slotIndex: SeatSlotIndex;
}

export interface PodiumWorldTransform {
  x: number;
  y: number;
  z: number;
  /** Yaw rotating podium front (+Z local screen normal) toward spectator eye */
  yaw: number;
  /** Height of the screen center relative to deck y=0 */
  screenLocalY: number;
  /** Negative X pitch angle so screen normal tilts upward toward spectator eye */
  screenTiltX: number;
  slotIndex: SeatSlotIndex;
}

/**
 * Returns the exact side-by-side world coordinates for slot 0 (left) or slot 1 (right)
 * perpendicular to the seat's look direction so two seated players never overlap.
 */
export function getSeatSlotTransform(
  seat: SeatAnchorDef,
  slotIndex: SeatSlotIndex = 0
): SeatSlotTransform {
  // Camera forward vector is (-sin(lookYaw), 0, -cos(lookYaw)).
  // Right vector = forward x up = (cos(lookYaw), 0, -sin(lookYaw)).
  const rightX = Math.cos(seat.lookYaw);
  const rightZ = -Math.sin(seat.lookYaw);
  const lateralOffset = (slotIndex === 0 ? -0.5 : 0.5) * SEAT_SLOT_SPACING;
  return {
    x: seat.x + rightX * lateralOffset,
    y: seat.y,
    z: seat.z + rightZ * lateralOffset,
    lookYaw: seat.lookYaw,
    lookPitch: seat.lookPitch,
    playerYaw: seat.lookYaw + Math.PI,
    slotIndex,
  };
}

/**
 * Returns the exact deck-mounted world transform for a seat slot's personal race monitor podium.
 * Screen sits forward of the spectator's knees and tilts straight back toward their eye position.
 */
export function getPodiumWorldTransform(
  seat: SeatAnchorDef,
  slotIndex: SeatSlotIndex = 0,
  forwardOffset = PODIUM_FORWARD_OFFSET
): PodiumWorldTransform {
  const slot = getSeatSlotTransform(seat, slotIndex);
  const fwdX = -Math.sin(seat.lookYaw);
  const fwdZ = -Math.cos(seat.lookYaw);
  const dy = SEAT_EYE_HEIGHT - PODIUM_SCREEN_HEIGHT;
  // Tilting a +Z-facing plane by negative X rotation angles its normal upward toward +Y.
  const screenTiltX = -Math.atan2(dy, forwardOffset);
  return {
    x: slot.x + fwdX * forwardOffset,
    y: seat.y,
    z: slot.z + fwdZ * forwardOffset,
    yaw: seat.lookYaw,
    screenLocalY: PODIUM_SCREEN_HEIGHT,
    screenTiltX,
    slotIndex,
  };
}

export function pickAvailableSeatSlot(
  occupiedSlots: Iterable<SeatSlotIndex>
): SeatSlotIndex | null {
  const taken = new Set<SeatSlotIndex>(occupiedSlots);
  if (!taken.has(0)) return 0;
  if (!taken.has(1)) return 1;
  return null;
}

export function isValidSeatId(seatId: unknown): seatId is string {
  return typeof seatId === 'string' && MOS_ESPA_SEATS.some((s) => s.id === seatId);
}

/**
 * Maps physical screen pointer movement deltas into game-local coordinates
 * when the viewport is CSS-rotated 90deg clockwise into horizontal landscape on phones.
 */
export function mapRotatedPointerDelta(
  dx: number,
  dy: number,
  cssRotatedLandscape: boolean
): { dx: number; dy: number } {
  if (!cssRotatedLandscape) return { dx, dy };
  return { dx: dy, dy: -dx };
}

/**
 * Maps physical screen virtual-stick offset into game-local coordinates
 * when the viewport is CSS-rotated 90deg clockwise into horizontal landscape on phones.
 */
export function mapRotatedStickVector(
  rawX: number,
  rawY: number,
  cssRotatedLandscape: boolean
): { x: number; y: number } {
  if (!cssRotatedLandscape) return { x: rawX, y: rawY };
  return { x: rawY, y: -rawX };
}
