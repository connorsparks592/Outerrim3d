import { DEFAULT_CLASS_ID, getClassDef, isValidClassId, type ClassId } from './classes.ts';
import { sanitizeCompanionDroid, type CompanionDroidConfig } from './droids.ts';
import {
  SEAT_CAPACITY_PER_SECTION,
  isValidSeatId,
  pickAvailableSeatSlot,
  type SeatSlotIndex,
} from './seats.ts';
import {
  ServerRoomSimulation,
  type ServerActiveBet,
  type ServerBetSettlement,
  type ServerRaceSnapshotDTO,
} from './serverRaceSim.ts';

export type SyncZoneId = 'cantina' | 'spaceport' | 'jundland' | 'mos_espa' | 'casino';
export type PartyQuestKey = 'bounty' | 'droid';

const VALID_ZONES = new Set<SyncZoneId>(['cantina', 'spaceport', 'jundland', 'mos_espa', 'casino']);

export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 6;
export const MAX_PLAYERS_PER_ROOM = 12;
export const SERVER_HOST_ID = 'SERVER';
export const EMPTY_ROOM_TTL_MS = 120_000;

export function isValidZoneId(zone: unknown): zone is SyncZoneId {
  return typeof zone === 'string' && VALID_ZONES.has(zone as SyncZoneId);
}

export function generateRoomCode(rng: () => number = Math.random): string {
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    const idx = Math.floor(rng() * ROOM_CODE_ALPHABET.length) % ROOM_CODE_ALPHABET.length;
    code += ROOM_CODE_ALPHABET[idx];
  }
  return code;
}

export function normalizeRoomCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
}

export function isValidRoomCode(raw: string): boolean {
  const norm = normalizeRoomCode(raw);
  return norm.length >= 4 && norm.length <= 8;
}

export function sanitizeDisplayName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Spacer';
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 16);
  return cleaned.length > 0 ? cleaned : 'Spacer';
}

function clampFinite(val: unknown, fallback: number, min: number, max: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

export interface RemotePlayerState {
  id: string;
  name: string;
  classId: ClassId;
  zone: SyncZoneId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  moving: boolean;
  sprinting: boolean;
  gunDrawn: boolean;
  hp: number;
  maxHp: number;
  seatId?: string | null;
  seatSlot?: SeatSlotIndex | null;
  partyId?: string | null;
  companion?: CompanionDroidConfig | null;
  updatedAt: number;
}

export interface ShotEventPayload {
  playerId: string;
  zone: SyncZoneId;
  origin: [number, number, number];
  dir: [number, number, number];
  colorHex: number;
}

export type ClientMessage =
  | {
      type: 'room:join';
      roomCode: string;
      player: {
        name: string;
        classId: ClassId;
        zone: SyncZoneId;
        x: number;
        y: number;
        z: number;
        yaw: number;
        hp: number;
        maxHp: number;
      };
    }
  | {
      type: 'player:update';
      state: {
        name?: string;
        classId?: ClassId;
        zone?: SyncZoneId;
        x?: number;
        y?: number;
        z?: number;
        yaw?: number;
        moving?: boolean;
        sprinting?: boolean;
        gunDrawn?: boolean;
        hp?: number;
        maxHp?: number;
        companion?: CompanionDroidConfig | null;
      };
    }
  | {
      type: 'seat:claim';
      seatId: string;
    }
  | {
      type: 'seat:release';
    }
  | {
      type: 'party:invite';
      targetId: string;
    }
  | {
      type: 'party:respond';
      fromId: string;
      accept: boolean;
    }
  | {
      type: 'party:leave';
    }
  | {
      type: 'party:missionProgress';
      questKey: PartyQuestKey;
      stage: number;
      rewardCredits?: number;
    }
  | {
      type: 'player:shot';
      zone: SyncZoneId;
      origin: [number, number, number];
      dir: [number, number, number];
      colorHex?: number;
    }
  | {
      type: 'race:bet';
      racerId: string;
      amount: number;
    }
  | {
      type: 'race:start';
    }
  | { type: 'room:leave' }
  | { type: 'ping'; ts: number };

export type ServerMessage =
  | {
      type: 'room:init';
      roomCode: string;
      selfId: string;
      players: RemotePlayerState[];
      hostId: string;
      dayTime: number;
      raceSnapshot: ServerRaceSnapshotDTO;
    }
  | {
      type: 'player:joined';
      roomCode: string;
      player: RemotePlayerState;
    }
  | {
      type: 'player:updated';
      roomCode: string;
      player: RemotePlayerState;
    }
  | {
      type: 'player:left';
      roomCode: string;
      playerId: string;
      hostId: string;
    }
  | {
      type: 'player:shot';
      roomCode: string;
      shot: ShotEventPayload;
    }
  | {
      type: 'seat:result';
      ok: boolean;
      seatId: string;
      seatSlot?: SeatSlotIndex;
      message?: string;
    }
  | {
      type: 'race:sync';
      roomCode: string;
      snapshot: ServerRaceSnapshotDTO;
    }
  | {
      type: 'race:betResult';
      ok: boolean;
      bet?: Omit<ServerActiveBet, 'playerId'>;
      message?: string;
    }
  | {
      type: 'race:betSettled';
      settlement: ServerBetSettlement;
    }
  | {
      type: 'party:invited';
      fromId: string;
      fromName: string;
    }
  | {
      type: 'party:updated';
      partyId: string | null;
      memberIds: string[];
    }
  | {
      type: 'party:missionCredit';
      questKey: PartyQuestKey;
      stage: number;
      byName: string;
      rewardCredits: number;
    }
  | {
      type: 'party:error';
      message: string;
    }
  | {
      type: 'room:error';
      message: string;
    }
  | { type: 'pong'; ts: number };

interface RoomRecord {
  code: string;
  hostId: string;
  players: Map<string, RemotePlayerState>;
  createdAt: number;
  emptyAt: number | null;
  sim: ServerRoomSimulation;
}

/**
 * Pure room-isolated multiplayer state registry (source of truth for server.ts).
 */
export class RoomRegistry {
  private rooms = new Map<string, RoomRecord>();
  private playerToRoom = new Map<string, string>();

  public joinRoom(
    playerId: string,
    rawRoomCode: string,
    initial: Partial<Omit<RemotePlayerState, 'id' | 'updatedAt'>>,
    now = Date.now()
  ):
    | {
        ok: true;
        roomCode: string;
        hostId: string;
        dayTime: number;
        raceSnapshot: ServerRaceSnapshotDTO;
        player: RemotePlayerState;
        snapshot: RemotePlayerState[];
        leftRoom?: { roomCode: string; hostId: string };
      }
    | { ok: false; message: string } {
    const roomCode = normalizeRoomCode(rawRoomCode);
    if (!isValidRoomCode(roomCode)) {
      return { ok: false, message: 'Room code must be 4-8 letters or numbers.' };
    }

    // Leave any previous room first (idempotent room switching)
    let leftRoom: { roomCode: string; hostId: string } | undefined;
    const prevCode = this.playerToRoom.get(playerId);
    if (prevCode && prevCode !== roomCode) {
      const removed = this.leaveRoom(playerId, now);
      if (removed) {
        leftRoom = { roomCode: removed.roomCode, hostId: removed.hostId };
      }
    }

    let room = this.rooms.get(roomCode);
    if (!room) {
      room = {
        code: roomCode,
        hostId: SERVER_HOST_ID,
        players: new Map(),
        createdAt: now,
        emptyAt: null,
        sim: new ServerRoomSimulation(),
      };
      this.rooms.set(roomCode, room);
    } else if (!room.players.has(playerId) && room.players.size >= MAX_PLAYERS_PER_ROOM) {
      return { ok: false, message: `Room ${roomCode} is full (${MAX_PLAYERS_PER_ROOM} players max).` };
    }

    const classId: ClassId = isValidClassId(initial.classId) ? initial.classId : DEFAULT_CLASS_ID;
    const cls = getClassDef(classId);
    const maxHp = Math.round(clampFinite(initial.maxHp, cls.baseMaxHp, 1, 500));
    const player: RemotePlayerState = {
      id: playerId,
      name: sanitizeDisplayName(initial.name),
      classId,
      zone: isValidZoneId(initial.zone) ? initial.zone : 'cantina',
      x: clampFinite(initial.x, 0, -600, 600),
      y: clampFinite(initial.y, 0, -50, 200),
      z: clampFinite(initial.z, 5.5, -600, 600),
      yaw: clampFinite(initial.yaw, Math.PI, -Math.PI * 4, Math.PI * 4),
      moving: Boolean(initial.moving),
      sprinting: Boolean(initial.sprinting),
      gunDrawn: Boolean(initial.gunDrawn),
      hp: Math.round(clampFinite(initial.hp, maxHp, 0, maxHp)),
      maxHp,
      seatId: null,
      seatSlot: null,
      partyId: null,
      companion: sanitizeCompanionDroid(initial.companion),
      updatedAt: now,
    };

    room.players.set(playerId, player);
    room.emptyAt = null;
    room.hostId = SERVER_HOST_ID;
    this.playerToRoom.set(playerId, roomCode);

    const raceSnapshot = room.sim.getSnapshot();
    return {
      ok: true,
      roomCode,
      hostId: SERVER_HOST_ID,
      dayTime: raceSnapshot.dayTime,
      raceSnapshot,
      player: { ...player },
      snapshot: Array.from(room.players.values(), (p) => ({ ...p })),
      leftRoom,
    };
  }

  public updatePlayer(
    playerId: string,
    patch: Partial<Omit<RemotePlayerState, 'id' | 'updatedAt'>>,
    now = Date.now()
  ): { roomCode: string; player: RemotePlayerState } | null {
    const roomCode = this.playerToRoom.get(playerId);
    if (!roomCode) return null;
    const room = this.rooms.get(roomCode);
    if (!room) return null;
    const current = room.players.get(playerId);
    if (!current) return null;

    if (patch.name !== undefined) current.name = sanitizeDisplayName(patch.name);
    if (patch.classId !== undefined && isValidClassId(patch.classId)) current.classId = patch.classId;
    if (patch.zone !== undefined && isValidZoneId(patch.zone)) {
      current.zone = patch.zone;
      if (patch.zone !== 'mos_espa') {
        current.seatId = null;
        current.seatSlot = null;
      }
    }
    if (patch.x !== undefined) current.x = clampFinite(patch.x, current.x, -600, 600);
    if (patch.y !== undefined) current.y = clampFinite(patch.y, current.y, -50, 200);
    if (patch.z !== undefined) current.z = clampFinite(patch.z, current.z, -600, 600);
    if (patch.yaw !== undefined) current.yaw = clampFinite(patch.yaw, current.yaw, -Math.PI * 4, Math.PI * 4);
    if (patch.moving !== undefined) current.moving = Boolean(patch.moving);
    if (patch.sprinting !== undefined) current.sprinting = Boolean(patch.sprinting);
    if (patch.gunDrawn !== undefined) current.gunDrawn = Boolean(patch.gunDrawn);
    if (patch.maxHp !== undefined) current.maxHp = Math.round(clampFinite(patch.maxHp, current.maxHp, 1, 500));
    if (patch.hp !== undefined) current.hp = Math.round(clampFinite(patch.hp, current.hp, 0, current.maxHp));
    if (patch.companion !== undefined) current.companion = sanitizeCompanionDroid(patch.companion);
    current.updatedAt = now;

    return { roomCode, player: { ...current } };
  }

  public claimSeat(
    playerId: string,
    rawSeatId: string,
    now = Date.now()
  ):
    | { ok: true; roomCode: string; seatId: string; seatSlot: SeatSlotIndex; player: RemotePlayerState }
    | { ok: false; seatId: string; message: string } {
    const seatId = typeof rawSeatId === 'string' ? rawSeatId : '';
    if (!isValidSeatId(seatId)) {
      return { ok: false, seatId, message: 'Invalid seating section.' };
    }
    const roomCode = this.playerToRoom.get(playerId);
    if (!roomCode) {
      return { ok: false, seatId, message: 'Not connected to a multiplayer room.' };
    }
    const room = this.rooms.get(roomCode);
    const current = room?.players.get(playerId);
    if (!room || !current) {
      return { ok: false, seatId, message: 'Player not found in room.' };
    }

    // Re-claiming the section already held by this player is idempotent
    if (current.seatId === seatId && (current.seatSlot === 0 || current.seatSlot === 1)) {
      current.updatedAt = now;
      return { ok: true, roomCode, seatId, seatSlot: current.seatSlot, player: { ...current } };
    }

    const occupied: SeatSlotIndex[] = [];
    room.players.forEach((other, otherId) => {
      if (otherId === playerId) return;
      if (other.seatId === seatId && (other.seatSlot === 0 || other.seatSlot === 1)) {
        occupied.push(other.seatSlot);
      }
    });

    const slot = pickAvailableSeatSlot(occupied);
    if (slot === null) {
      return {
        ok: false,
        seatId,
        message: `That section is full (${SEAT_CAPACITY_PER_SECTION}/${SEAT_CAPACITY_PER_SECTION} seats taken).`,
      };
    }

    current.zone = 'mos_espa';
    current.seatId = seatId;
    current.seatSlot = slot;
    current.updatedAt = now;
    return { ok: true, roomCode, seatId, seatSlot: slot, player: { ...current } };
  }

  public releaseSeat(
    playerId: string,
    now = Date.now()
  ): { roomCode: string; player: RemotePlayerState } | null {
    const roomCode = this.playerToRoom.get(playerId);
    if (!roomCode) return null;
    const room = this.rooms.get(roomCode);
    const current = room?.players.get(playerId);
    if (!room || !current) return null;
    if (!current.seatId && current.seatSlot == null) return null;
    current.seatId = null;
    current.seatSlot = null;
    current.updatedAt = now;
    return { roomCode, player: { ...current } };
  }

  public recordShot(
    playerId: string,
    zone: unknown,
    origin: unknown,
    dir: unknown,
    colorHex?: unknown
  ): { roomCode: string; shot: ShotEventPayload } | null {
    const roomCode = this.playerToRoom.get(playerId);
    if (!roomCode) return null;
    const room = this.rooms.get(roomCode);
    const player = room?.players.get(playerId);
    if (!room || !player) return null;
    if (!Array.isArray(origin) || origin.length !== 3 || !Array.isArray(dir) || dir.length !== 3) {
      return null;
    }
    const validZone = isValidZoneId(zone) ? zone : player.zone;
    const cls = getClassDef(player.classId);
    const col = typeof colorHex === 'number' && Number.isFinite(colorHex) ? Math.floor(colorHex) & 0xffffff : cls.boltColorHex;
    const ox = clampFinite(origin[0], player.x, -600, 600);
    const oy = clampFinite(origin[1], player.y + 1.2, -50, 200);
    const oz = clampFinite(origin[2], player.z, -600, 600);
    const dx = clampFinite(dir[0], 0, -10, 10);
    const dy = clampFinite(dir[1], 0, -10, 10);
    const dz = clampFinite(dir[2], 1, -10, 10);
    const mag = Math.hypot(dx, dy, dz) || 1;
    return {
      roomCode,
      shot: {
        playerId,
        zone: validZone,
        origin: [ox, oy, oz],
        dir: [dx / mag, dy / mag, dz / mag],
        colorHex: col,
      },
    };
  }

  public inviteToParty(
    fromId: string,
    targetId: string
  ):
    | { ok: true; roomCode: string; fromId: string; fromName: string; targetId: string }
    | { ok: false; message: string } {
    if (fromId === targetId) {
      return { ok: false, message: 'You cannot invite yourself to a party.' };
    }
    const roomCode = this.playerToRoom.get(fromId);
    if (!roomCode || roomCode !== this.playerToRoom.get(targetId)) {
      return { ok: false, message: 'That player is not in your room.' };
    }
    const room = this.rooms.get(roomCode);
    const sender = room?.players.get(fromId);
    const target = room?.players.get(targetId);
    if (!room || !sender || !target) {
      return { ok: false, message: 'Player not found in room.' };
    }
    if (sender.partyId && target.partyId && sender.partyId === target.partyId) {
      return { ok: false, message: `${target.name} is already in your party.` };
    }
    return { ok: true, roomCode, fromId, fromName: sender.name, targetId };
  }

  public respondPartyInvite(
    responderId: string,
    fromId: string,
    accept: boolean,
    now = Date.now()
  ):
    | {
        ok: true;
        roomCode: string;
        accepted: boolean;
        partyId: string | null;
        memberIds: string[];
        updatedPlayers: RemotePlayerState[];
      }
    | { ok: false; message: string } {
    const roomCode = this.playerToRoom.get(responderId);
    if (!roomCode || roomCode !== this.playerToRoom.get(fromId)) {
      return { ok: false, message: 'Inviting player is no longer in your room.' };
    }
    const room = this.rooms.get(roomCode);
    const sender = room?.players.get(fromId);
    const responder = room?.players.get(responderId);
    if (!room || !sender || !responder) {
      return { ok: false, message: 'Player not found in room.' };
    }
    if (!accept) {
      return { ok: true, roomCode, accepted: false, partyId: null, memberIds: [], updatedPlayers: [] };
    }
    const partyId = sender.partyId ?? responder.partyId ?? `pty_${roomCode}_${fromId}`;
    const updatedPlayers: RemotePlayerState[] = [];
    // Merge any existing party mates cleanly into partyId
    const oldPartyIds = new Set<string>();
    if (sender.partyId && sender.partyId !== partyId) oldPartyIds.add(sender.partyId);
    if (responder.partyId && responder.partyId !== partyId) oldPartyIds.add(responder.partyId);
    room.players.forEach((p) => {
      if (p.id === sender.id || p.id === responder.id || (p.partyId && oldPartyIds.has(p.partyId))) {
        p.partyId = partyId;
        p.updatedAt = now;
        updatedPlayers.push({ ...p });
      }
    });
    const memberIds = Array.from(room.players.values())
      .filter((p) => p.partyId === partyId)
      .map((p) => p.id);
    return { ok: true, roomCode, accepted: true, partyId, memberIds, updatedPlayers };
  }

  public leaveParty(
    playerId: string,
    now = Date.now()
  ): {
    roomCode: string;
    oldPartyId: string;
    remainingMemberIds: string[];
    updatedPlayers: RemotePlayerState[];
  } | null {
    const roomCode = this.playerToRoom.get(playerId);
    if (!roomCode) return null;
    const room = this.rooms.get(roomCode);
    const player = room?.players.get(playerId);
    if (!room || !player || !player.partyId) return null;
    const oldPartyId = player.partyId;
    player.partyId = null;
    player.updatedAt = now;
    const updatedPlayers: RemotePlayerState[] = [{ ...player }];
    const survivors = Array.from(room.players.values()).filter((p) => p.partyId === oldPartyId);
    // Disband single-person leftover party automatically
    if (survivors.length === 1) {
      survivors[0].partyId = null;
      survivors[0].updatedAt = now;
      updatedPlayers.push({ ...survivors[0] });
      return { roomCode, oldPartyId, remainingMemberIds: [], updatedPlayers };
    }
    return {
      roomCode,
      oldPartyId,
      remainingMemberIds: survivors.map((p) => p.id),
      updatedPlayers,
    };
  }

  public getPartyCreditTargets(
    playerId: string,
    questKey: unknown,
    stage: unknown,
    rewardCredits?: unknown
  ): {
    roomCode: string;
    byName: string;
    questKey: PartyQuestKey;
    stage: number;
    rewardCredits: number;
    targetIds: string[];
  } | null {
    if (questKey !== 'bounty' && questKey !== 'droid') return null;
    const roomCode = this.playerToRoom.get(playerId);
    if (!roomCode) return null;
    const room = this.rooms.get(roomCode);
    const sender = room?.players.get(playerId);
    if (!room || !sender || !sender.partyId) return null;
    const targetIds: string[] = [];
    room.players.forEach((p, id) => {
      if (id !== playerId && p.partyId === sender.partyId) {
        targetIds.push(id);
      }
    });
    if (targetIds.length === 0) return null;
    return {
      roomCode,
      byName: sender.name,
      questKey,
      stage: Math.max(0, Math.min(3, Math.round(clampFinite(stage, 0, 0, 3)))),
      rewardCredits: Math.max(0, Math.min(1000, Math.round(clampFinite(rewardCredits, 0, 0, 1000)))),
      targetIds,
    };
  }

  public placeRaceBet(
    playerId: string,
    racerId: string,
    amount: number
  ):
    | { ok: true; roomCode: string; bet: Omit<ServerActiveBet, 'playerId'> }
    | { ok: false; message: string } {
    const roomCode = this.playerToRoom.get(playerId);
    if (!roomCode) return { ok: false, message: 'Not connected to a multiplayer room.' };
    const room = this.rooms.get(roomCode);
    if (!room) return { ok: false, message: 'Room not found.' };
    const res = room.sim.placeBet(playerId, racerId, amount);
    if (!res.ok) return res;
    return {
      ok: true,
      roomCode,
      bet: {
        racerId: res.bet.racerId,
        racerName: res.bet.racerName,
        amount: res.bet.amount,
        odds: res.bet.odds,
      },
    };
  }

  public startRace(playerId: string): { ok: boolean; roomCode: string; snapshot: ServerRaceSnapshotDTO } | null {
    const roomCode = this.playerToRoom.get(playerId);
    if (!roomCode) return null;
    const room = this.rooms.get(roomCode);
    if (!room) return null;
    const ok = room.sim.startRaceNow();
    return { ok, roomCode, snapshot: room.sim.getSnapshot() };
  }

  public stepRooms(
    dtSec: number
  ): { roomCode: string; snapshot: ServerRaceSnapshotDTO; settlements: ServerBetSettlement[] }[] {
    const updates: {
      roomCode: string;
      snapshot: ServerRaceSnapshotDTO;
      settlements: ServerBetSettlement[];
    }[] = [];
    this.rooms.forEach((room) => {
      let hasSeatedSpectator = false;
      room.players.forEach((p) => {
        if (p.zone === 'mos_espa' && Boolean(p.seatId)) {
          hasSeatedSpectator = true;
        }
      });
      const settlements = room.sim.step(dtSec, hasSeatedSpectator);
      if (room.players.size > 0 || settlements.length > 0) {
        updates.push({
          roomCode: room.code,
          snapshot: room.sim.getSnapshot(),
          settlements,
        });
      }
    });
    return updates;
  }

  public pruneExpiredRooms(now = Date.now(), ttlMs = EMPTY_ROOM_TTL_MS): string[] {
    const removed: string[] = [];
    this.rooms.forEach((room, code) => {
      if (room.players.size === 0 && room.emptyAt !== null && now - room.emptyAt >= ttlMs) {
        this.rooms.delete(code);
        removed.push(code);
      }
    });
    return removed;
  }

  public leaveRoom(playerId: string, now = Date.now()): {
    roomCode: string;
    hostId: string;
    partyUpdates?: { remainingMemberIds: string[]; updatedPlayers: RemotePlayerState[] };
  } | null {
    const roomCode = this.playerToRoom.get(playerId);
    if (!roomCode) return null;
    const partyLeave = this.leaveParty(playerId, now);
    this.playerToRoom.delete(playerId);
    const room = this.rooms.get(roomCode);
    if (!room) return null;
    room.players.delete(playerId);
    if (room.players.size === 0) {
      room.emptyAt = now;
      return { roomCode, hostId: SERVER_HOST_ID };
    }
    room.hostId = SERVER_HOST_ID;
    return {
      roomCode,
      hostId: SERVER_HOST_ID,
      partyUpdates: partyLeave
        ? {
            remainingMemberIds: partyLeave.remainingMemberIds,
            updatedPlayers: partyLeave.updatedPlayers.filter((p) => p.id !== playerId),
          }
        : undefined,
    };
  }

  public getPlayerRoomCode(playerId: string): string | null {
    return this.playerToRoom.get(playerId) ?? null;
  }

  public getRoomPlayers(rawRoomCode: string): RemotePlayerState[] {
    const room = this.rooms.get(normalizeRoomCode(rawRoomCode));
    if (!room) return [];
    return Array.from(room.players.values(), (p) => ({ ...p }));
  }

  public getRoomCount(): number {
    return this.rooms.size;
  }

  public getRoomInfo(rawRoomCode: string): { code: string; exists: boolean; playerCount: number; hostId: string } {
    const code = normalizeRoomCode(rawRoomCode);
    const room = this.rooms.get(code);
    return {
      code,
      exists: Boolean(room),
      playerCount: room ? room.players.size : 0,
      hostId: SERVER_HOST_ID,
    };
  }
}

/**
 * Pure authoritative message router shared by the browser Host-as-Server and server tests.
 * Routes one ClientMessage against RoomRegistry and dispatches exact ServerMessages.
 */
export function routeHostClientMessage(
  registry: RoomRegistry,
  playerId: string,
  msg: ClientMessage,
  sendToPlayer: (targetId: string, payload: ServerMessage) => void,
  broadcastToRoom: (roomCode: string, payload: ServerMessage, excludePlayerId?: string) => void,
  now = Date.now()
) {
  if (!msg || typeof msg.type !== 'string') return;

  if (msg.type === 'ping') {
    sendToPlayer(playerId, { type: 'pong', ts: msg.ts });
    return;
  }

  if (msg.type === 'room:join') {
    const joined = registry.joinRoom(playerId, msg.roomCode, msg.player ?? {}, now);
    if (!joined.ok) {
      sendToPlayer(playerId, { type: 'room:error', message: joined.message });
      return;
    }
    if (joined.leftRoom) {
      broadcastToRoom(
        joined.leftRoom.roomCode,
        {
          type: 'player:left',
          roomCode: joined.leftRoom.roomCode,
          playerId,
          hostId: joined.leftRoom.hostId,
        },
        playerId
      );
    }
    sendToPlayer(playerId, {
      type: 'room:init',
      roomCode: joined.roomCode,
      selfId: playerId,
      hostId: joined.hostId,
      players: joined.snapshot,
      dayTime: joined.dayTime,
      raceSnapshot: joined.raceSnapshot,
    });
    broadcastToRoom(
      joined.roomCode,
      {
        type: 'player:joined',
        roomCode: joined.roomCode,
        player: joined.player,
      },
      playerId
    );
    return;
  }

  if (msg.type === 'player:update') {
    const updated = registry.updatePlayer(playerId, msg.state ?? {}, now);
    if (updated) {
      broadcastToRoom(
        updated.roomCode,
        {
          type: 'player:updated',
          roomCode: updated.roomCode,
          player: updated.player,
        },
        playerId
      );
    }
    return;
  }

  if (msg.type === 'player:shot') {
    const recorded = registry.recordShot(playerId, msg.zone, msg.origin, msg.dir, msg.colorHex);
    if (recorded) {
      broadcastToRoom(
        recorded.roomCode,
        {
          type: 'player:shot',
          roomCode: recorded.roomCode,
          shot: recorded.shot,
        },
        playerId
      );
    }
    return;
  }

  if (msg.type === 'seat:claim') {
    const res = registry.claimSeat(playerId, msg.seatId, now);
    if (!res.ok) {
      sendToPlayer(playerId, {
        type: 'seat:result',
        ok: false,
        seatId: res.seatId,
        message: res.message,
      });
      return;
    }
    sendToPlayer(playerId, {
      type: 'seat:result',
      ok: true,
      seatId: res.seatId,
      seatSlot: res.seatSlot,
    });
    broadcastToRoom(
      res.roomCode,
      {
        type: 'player:updated',
        roomCode: res.roomCode,
        player: res.player,
      },
      playerId
    );
    return;
  }

  if (msg.type === 'seat:release') {
    const res = registry.releaseSeat(playerId, now);
    if (res) {
      broadcastToRoom(
        res.roomCode,
        {
          type: 'player:updated',
          roomCode: res.roomCode,
          player: res.player,
        },
        playerId
      );
    }
    return;
  }

  if (msg.type === 'party:invite') {
    const res = registry.inviteToParty(playerId, msg.targetId);
    if (!res.ok) {
      sendToPlayer(playerId, { type: 'party:error', message: res.message });
      return;
    }
    sendToPlayer(res.targetId, {
      type: 'party:invited',
      fromId: res.fromId,
      fromName: res.fromName,
    });
    return;
  }

  if (msg.type === 'party:respond') {
    const res = registry.respondPartyInvite(playerId, msg.fromId, Boolean(msg.accept), now);
    if (!res.ok) {
      sendToPlayer(playerId, { type: 'party:error', message: res.message });
      return;
    }
    if (!res.accepted) return;
    for (const mId of res.memberIds) {
      sendToPlayer(mId, {
        type: 'party:updated',
        partyId: res.partyId,
        memberIds: res.memberIds,
      });
    }
    for (const updatedPlayer of res.updatedPlayers) {
      broadcastToRoom(res.roomCode, {
        type: 'player:updated',
        roomCode: res.roomCode,
        player: updatedPlayer,
      });
    }
    return;
  }

  if (msg.type === 'party:leave') {
    const res = registry.leaveParty(playerId, now);
    if (!res) return;
    sendToPlayer(playerId, { type: 'party:updated', partyId: null, memberIds: [] });
    if (res.remainingMemberIds.length === 0) {
      for (const up of res.updatedPlayers) {
        if (up.id !== playerId) {
          sendToPlayer(up.id, { type: 'party:updated', partyId: null, memberIds: [] });
        }
      }
    } else {
      for (const mId of res.remainingMemberIds) {
        sendToPlayer(mId, {
          type: 'party:updated',
          partyId: res.oldPartyId,
          memberIds: res.remainingMemberIds,
        });
      }
    }
    for (const up of res.updatedPlayers) {
      broadcastToRoom(res.roomCode, {
        type: 'player:updated',
        roomCode: res.roomCode,
        player: up,
      });
    }
    return;
  }

  if (msg.type === 'party:missionProgress') {
    const res = registry.getPartyCreditTargets(playerId, msg.questKey, msg.stage, msg.rewardCredits);
    if (!res) return;
    for (const tid of res.targetIds) {
      sendToPlayer(tid, {
        type: 'party:missionCredit',
        questKey: res.questKey,
        stage: res.stage,
        byName: res.byName,
        rewardCredits: res.rewardCredits,
      });
    }
    return;
  }

  if (msg.type === 'race:bet') {
    const res = registry.placeRaceBet(playerId, msg.racerId, msg.amount);
    sendToPlayer(playerId, {
      type: 'race:betResult',
      ok: res.ok,
      bet: res.ok ? res.bet : undefined,
      message: res.ok ? undefined : res.message,
    });
    return;
  }

  if (msg.type === 'race:start') {
    const started = registry.startRace(playerId);
    if (started && started.ok) {
      broadcastToRoom(started.roomCode, {
        type: 'race:sync',
        roomCode: started.roomCode,
        snapshot: started.snapshot,
      });
    }
    return;
  }

  if (msg.type === 'room:leave') {
    const left = registry.leaveRoom(playerId, now);
    if (left) {
      broadcastToRoom(left.roomCode, {
        type: 'player:left',
        roomCode: left.roomCode,
        playerId,
        hostId: left.hostId,
      });
      if (left.partyUpdates) {
        if (left.partyUpdates.remainingMemberIds.length === 0) {
          for (const up of left.partyUpdates.updatedPlayers) {
            sendToPlayer(up.id, { type: 'party:updated', partyId: null, memberIds: [] });
          }
        }
        for (const up of left.partyUpdates.updatedPlayers) {
          broadcastToRoom(left.roomCode, {
            type: 'player:updated',
            roomCode: left.roomCode,
            player: up,
          });
        }
      }
    }
  }
}
