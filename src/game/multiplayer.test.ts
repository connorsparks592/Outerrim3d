import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CLASS_ORDER,
  PLAYER_CLASSES,
  computeClassStats,
  getClassDef,
  isValidClassId,
} from './classes';
import {
  EMPTY_ROOM_TTL_MS,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  RoomRegistry,
  SERVER_HOST_ID,
  generateRoomCode,
  isValidRoomCode,
  normalizeRoomCode,
  routeHostClientMessage,
  sanitizeDisplayName,
  type ServerMessage,
} from './multiplayerProtocol';
import {
  applyRadialDeadzone,
  createGamepadEdgeState,
  pollXboxGamepad,
} from './gamepad';
import { ServerRoomSimulation } from './serverRaceSim';
import { createAnnouncerTracker, deriveRaceAnnouncements } from './raceAnnouncer';

test('all playable classes exist with valid stats', () => {
  assert.equal(CLASS_ORDER.length, 4);
  for (const id of CLASS_ORDER) {
    assert.equal(isValidClassId(id), true);
    const def = PLAYER_CLASSES[id];
    assert.ok(def.baseMaxHp >= 80);
    assert.ok(def.blasterDamage >= 15);
    assert.ok(def.fireCooldown >= 0.1 && def.fireCooldown <= 0.5);
    assert.ok(def.speedMultiplier >= 0.8 && def.speedMultiplier <= 1.3);
  }
  assert.equal(getClassDef('unknown_class').id, 'bounty_hunter');
});

test('computeClassStats applies vest and capacitor bonuses cleanly', () => {
  const base = computeClassStats('heavy_trooper');
  const buffed = computeClassStats('heavy_trooper', { hasVestBonus: true, capacitorBonus: 10 });
  assert.equal(buffed.maxHp, base.maxHp + 25);
  assert.equal(buffed.energyRegenBonus, base.energyRegenBonus + 10);
});

test('generateRoomCode returns unambiguous uppercase code of expected length', () => {
  const code = generateRoomCode();
  assert.equal(code.length, ROOM_CODE_LENGTH);
  assert.equal(isValidRoomCode(code), true);
  for (const ch of code) {
    assert.ok(ROOM_CODE_ALPHABET.includes(ch), `Unexpected char ${ch}`);
  }
});

test('normalizeRoomCode and sanitizeDisplayName clean user inputs', () => {
  assert.equal(normalizeRoomCode(' mk-49tx '), 'MK49TX');
  assert.equal(isValidRoomCode('a1'), false);
  assert.equal(isValidRoomCode('mk49tx'), true);
  assert.equal(sanitizeDisplayName('  '), 'Spacer');
  assert.equal(sanitizeDisplayName('Boba\u0007FettExtraLongName'), 'BobaFettExtraLon');
});

test('RoomRegistry isolates rooms, updates players, and keeps authoritative SERVER host', () => {
  const reg = new RoomRegistry();
  const aJoin = reg.joinRoom('p1', 'ab12cd', {
    name: 'Alice',
    classId: 'smuggler',
    zone: 'cantina',
    x: 1,
    y: 0,
    z: 2,
    yaw: 0.5,
    hp: 90,
    maxHp: 90,
  });
  assert.equal(aJoin.ok, true);
  if (!aJoin.ok) return;
  assert.equal(aJoin.hostId, SERVER_HOST_ID);
  assert.equal(aJoin.snapshot.length, 1);

  const bJoin = reg.joinRoom('p2', 'AB12CD', {
    name: 'Bob',
    classId: 'heavy_trooper',
    zone: 'cantina',
    x: -2,
    y: 0,
    z: 4,
    yaw: 1.2,
    hp: 145,
    maxHp: 145,
  });
  assert.equal(bJoin.ok, true);
  if (!bJoin.ok) return;
  assert.equal(bJoin.snapshot.length, 2);
  assert.equal(bJoin.hostId, SERVER_HOST_ID);

  const otherJoin = reg.joinRoom('p3', 'ZZ99YY', { name: 'Eve', classId: 'shadow_scout' });
  assert.equal(otherJoin.ok, true);
  assert.equal(reg.getRoomPlayers('AB12CD').length, 2);
  assert.equal(reg.getRoomPlayers('ZZ99YY').length, 1);

  const upd = reg.updatePlayer('p2', { x: 10, z: -5, moving: true, zone: 'spaceport' });
  assert.ok(upd);
  assert.equal(upd.player.x, 10);
  assert.equal(upd.player.zone, 'spaceport');
  assert.equal(upd.player.moving, true);

  const shot = reg.recordShot('p2', 'spaceport', [10, 1.2, -5], [0, 0, 2]);
  assert.ok(shot);
  assert.equal(shot.shot.dir[2], 1);

  const left = reg.leaveRoom('p1');
  assert.ok(left);
  assert.equal(left.hostId, SERVER_HOST_ID);
  assert.equal(reg.getRoomPlayers('AB12CD').length, 1);

  // Switching p2 into ZZ99YY retains empty room briefly for reconnects, then prunes after TTL
  const switched = reg.joinRoom('p2', 'ZZ99YY', { name: 'Bob' });
  assert.equal(switched.ok, true);
  if (switched.ok) {
    assert.equal(switched.leftRoom?.roomCode, 'AB12CD');
  }
  assert.equal(reg.getRoomInfo('AB12CD').exists, true);
  const pruned = reg.pruneExpiredRooms(Date.now() + EMPTY_ROOM_TTL_MS + 100);
  assert.ok(pruned.includes('AB12CD'));
  assert.equal(reg.getRoomInfo('AB12CD').exists, false);
  assert.equal(reg.getRoomPlayers('ZZ99YY').length, 2);
});

import {
  MOS_ESPA_SEATS,
  SEAT_SLOT_SPACING,
  getPodiumWorldTransform,
  getSeatSlotTransform,
  mapRotatedPointerDelta,
  mapRotatedStickVector,
} from './seats';
import {
  cameraYawForBodyYaw,
  createPerfGovernor,
  getEffectiveBroadcastIntervalSec,
  getPerfConfig,
  recordPerfSample,
  selectInitialPerfTier,
  shouldRenderPodraceBroadcast,
} from './perfOptimizer';

test('dual seat slots sit side-by-side without overlapping and podiums face viewers', () => {
  for (const seat of MOS_ESPA_SEATS) {
    const s0 = getSeatSlotTransform(seat, 0);
    const s1 = getSeatSlotTransform(seat, 1);
    const dist = Math.hypot(s1.x - s0.x, s1.z - s0.z);
    assert.ok(Math.abs(dist - SEAT_SLOT_SPACING) < 1e-4, `Expected ${SEAT_SLOT_SPACING}m spacing for ${seat.id}`);
    assert.equal(s0.y, seat.y);
    assert.equal(s1.y, seat.y);

    const p0 = getPodiumWorldTransform(seat, 0);
    const p1 = getPodiumWorldTransform(seat, 1);
    const podDist = Math.hypot(p1.x - p0.x, p1.z - p0.z);
    assert.ok(Math.abs(podDist - SEAT_SLOT_SPACING) < 1e-4, `Podium spacing mismatch for ${seat.id}`);
    assert.ok(p0.screenTiltX < -0.5 && p0.screenTiltX > -1.3, `Expected upward screen tilt for ${seat.id}`);
  }
});

test('rotated horizontal landscape maps screen deltas back cleanly', () => {
  assert.deepEqual(mapRotatedPointerDelta(10, -4, false), { dx: 10, dy: -4 });
  assert.deepEqual(mapRotatedPointerDelta(10, -4, true), { dx: -4, dy: -10 });
  assert.deepEqual(mapRotatedStickVector(0, -1, true), { x: -1, y: -0 });
});

test('RoomRegistry enforces 2 seats per section and frees slots on release or zone exit', () => {
  const reg = new RoomRegistry();
  reg.joinRoom('p1', 'RACE01', { name: 'Han', zone: 'mos_espa' });
  reg.joinRoom('p2', 'RACE01', { name: 'Luke', zone: 'mos_espa' });
  reg.joinRoom('p3', 'RACE01', { name: 'Chewie', zone: 'mos_espa' });
  reg.joinRoom('other', 'RACE99', { name: 'Lando', zone: 'mos_espa' });

  const c1 = reg.claimSeat('p1', 'seat_vip_box');
  assert.equal(c1.ok, true);
  if (c1.ok) assert.equal(c1.seatSlot, 0);

  // Re-claiming same section is idempotent
  const c1Again = reg.claimSeat('p1', 'seat_vip_box');
  assert.equal(c1Again.ok, true);
  if (c1Again.ok) assert.equal(c1Again.seatSlot, 0);

  const c2 = reg.claimSeat('p2', 'seat_vip_box');
  assert.equal(c2.ok, true);
  if (c2.ok) assert.equal(c2.seatSlot, 1);

  // 3rd player in same room cannot take the full section
  const c3 = reg.claimSeat('p3', 'seat_vip_box');
  assert.equal(c3.ok, false);

  // Different room code is completely isolated
  const cOther = reg.claimSeat('other', 'seat_vip_box');
  assert.equal(cOther.ok, true);
  if (cOther.ok) assert.equal(cOther.seatSlot, 0);

  // Releasing slot 0 opens it for p3
  const rel = reg.releaseSeat('p1');
  assert.ok(rel);
  assert.equal(rel.player.seatId, null);
  const c3Retry = reg.claimSeat('p3', 'seat_vip_box');
  assert.equal(c3Retry.ok, true);
  if (c3Retry.ok) assert.equal(c3Retry.seatSlot, 0);

  // Leaving mos_espa clears seat automatically
  const exit = reg.updatePlayer('p2', { zone: 'cantina' });
  assert.ok(exit);
  assert.equal(exit.player.seatId, null);
  assert.equal(exit.player.seatSlot, null);
});

test('perfOptimizer picks device tier and adapts smoothly on frame drops', () => {
  assert.equal(selectInitialPerfTier({ isTouchDevice: true, hardwareConcurrency: 4 }), 'performance');
  assert.equal(selectInitialPerfTier({ isTouchDevice: true, hardwareConcurrency: 8 }), 'balanced');
  assert.equal(selectInitialPerfTier({ isTouchDevice: false, hardwareConcurrency: 8 }), 'high');

  const gov = createPerfGovernor('high');
  let changed = false;
  for (let i = 0; i < 60; i++) {
    if (recordPerfSample(gov, 34, 3 + i * 0.05)) changed = true;
  }
  assert.equal(changed, true);
  assert.equal(gov.tier, 'balanced');
  assert.ok(getPerfConfig('balanced').pixelRatioCap < getPerfConfig('high').pixelRatioCap);

  // Recover back to high only after sustained fast frames
  let recovered = false;
  for (let i = 0; i < 140; i++) {
    if (recordPerfSample(gov, 10, 10 + i * 0.05)) recovered = true;
  }
  assert.equal(recovered, true);
  assert.equal(gov.tier, 'high');
});

test('shouldRenderPodraceBroadcast skips lobby, off-zone, and non-stand spectator cams', () => {
  assert.equal(
    shouldRenderPodraceBroadcast({ zone: 'cantina', isSeated: false, spectatorCamMode: 'stand', playerZ: 0 }),
    false
  );
  assert.equal(
    shouldRenderPodraceBroadcast({ zone: 'mos_espa', isSeated: false, spectatorCamMode: 'stand', playerZ: 54 }),
    false
  );
  assert.equal(
    shouldRenderPodraceBroadcast({ zone: 'mos_espa', isSeated: true, spectatorCamMode: 'follow', playerZ: 36.9 }),
    false
  );
  assert.equal(
    shouldRenderPodraceBroadcast({ zone: 'mos_espa', isSeated: true, spectatorCamMode: 'stand', playerZ: 36.9 }),
    true
  );
});

test('cameraYawForBodyYaw aligns camera look direction with character facing direction', () => {
  // Camera forward Z is -Math.cos(camYaw); body forward Z is +Math.cos(playerYaw).
  // Body faces -Z (North, away from Chalmun's door at +Z) when playerYaw = Math.PI -> camFwdZ = -1
  assert.equal(Math.round(-Math.cos(cameraYawForBodyYaw(Math.PI))), -1);
  // Body faces +Z (South, away from Cantina interior exit at -Z) when playerYaw = 0 -> camFwdZ = +1
  assert.equal(Math.round(-Math.cos(cameraYawForBodyYaw(0))), 1);
});

import {
  DROID_COLORS,
  DROID_TYPES,
  computeDroidCreditReward,
  computeDroidPerks,
  computeTaxiFare,
  getDroidColorPreset,
  sanitizeCompanionDroid,
} from './droids';

test('companion droids expose 8 distinct colors and meaningful active/passive perks', () => {
  assert.ok(DROID_COLORS.length >= 8);
  const uniqueIds = new Set(DROID_COLORS.map((c) => c.id));
  assert.equal(uniqueIds.size, DROID_COLORS.length);
  assert.equal(getDroidColorPreset('violet').id, 'violet');
  assert.equal(getDroidColorPreset('missing').id, DROID_COLORS[0].id);

  assert.equal(sanitizeCompanionDroid({ type: 'invalid', colorId: 'cobalt' }), null);
  assert.deepEqual(sanitizeCompanionDroid({ type: 'protocol', colorId: 'emerald' }), {
    type: 'protocol',
    colorId: 'emerald',
  });

  const astroPerks = computeDroidPerks({ type: 'astromech', colorId: 'cobalt' }, 0);
  assert.ok(astroPerks.energyRegenMult > 1.2);
  assert.equal(DROID_TYPES.astromech.activeHealHp > 0, true);

  const protoBase = computeDroidPerks({ type: 'protocol', colorId: 'gold' }, 0);
  const protoBuff = computeDroidPerks({ type: 'protocol', colorId: 'gold' }, 5);
  assert.ok(protoBase.creditBonusMult > 1.2);
  assert.ok(protoBuff.damageMult > 1.2 && protoBuff.speedMult > 1.1);
  assert.equal(computeDroidCreditReward(100, { type: 'protocol', colorId: 'gold' }), 125);
  assert.equal(computeTaxiFare(15, { type: 'protocol', colorId: 'gold' }), 8);
  assert.equal(computeTaxiFare(15, null), 15);
});

test('RoomRegistry manages party invites, shared mission credit, companion sync, and auto-disband', () => {
  const reg = new RoomRegistry();
  reg.joinRoom('p1', 'PARTY1', {
    name: 'Din',
    classId: 'bounty_hunter',
    companion: { type: 'astromech', colorId: 'cobalt' },
  });
  reg.joinRoom('p2', 'PARTY1', { name: 'Grogu', classId: 'shadow_scout' });
  reg.joinRoom('p3', 'PARTY1', { name: 'Cara', classId: 'heavy_trooper' });
  reg.joinRoom('outsider', 'OTHER9', { name: 'Greef' });

  // Cannot invite across rooms or invite self
  assert.equal(reg.inviteToParty('p1', 'p1').ok, false);
  assert.equal(reg.inviteToParty('p1', 'outsider').ok, false);

  const inv = reg.inviteToParty('p1', 'p2');
  assert.equal(inv.ok, true);
  if (inv.ok) assert.equal(inv.fromName, 'Din');

  const declined = reg.respondPartyInvite('p2', 'p1', false);
  assert.equal(declined.ok, true);
  if (declined.ok) assert.equal(declined.accepted, false);

  const accepted = reg.respondPartyInvite('p2', 'p1', true);
  assert.equal(accepted.ok, true);
  if (!accepted.ok) return;
  assert.equal(accepted.accepted, true);
  assert.equal(accepted.memberIds.length, 2);

  // Shared mission credit targets ONLY other party members (not p3 who isn't in party)
  const credit = reg.getPartyCreditTargets('p1', 'droid', 2, 120);
  assert.ok(credit);
  assert.deepEqual(credit.targetIds, ['p2']);
  assert.equal(credit.stage, 2);
  assert.equal(credit.rewardCredits, 120);

  // Companion updates sanitize & persist
  const upd = reg.updatePlayer('p2', { companion: { type: 'protocol', colorId: 'violet' } });
  assert.ok(upd);
  assert.deepEqual(upd.player.companion, { type: 'protocol', colorId: 'violet' });

  // Leaving room disbands a 2-player party cleanly
  const left = reg.leaveRoom('p1');
  assert.ok(left);
  assert.equal(left.partyUpdates?.remainingMemberIds.length, 0);
  const p2After = reg.getRoomPlayers('PARTY1').find((p) => p.id === 'p2');
  assert.equal(p2After?.partyId, null);
});

test('getEffectiveBroadcastIntervalSec delivers 60fps seat monitors on real GPUs', () => {
  const perfCfg = getPerfConfig('performance');
  assert.equal(
    getEffectiveBroadcastIntervalSec(perfCfg, {
      isSeated: true,
      spectatorCamMode: 'stand',
      isSoftwareGl: false,
    }),
    0
  );
  assert.equal(
    getEffectiveBroadcastIntervalSec(perfCfg, {
      isSeated: false,
      spectatorCamMode: 'stand',
      isSoftwareGl: false,
    }),
    perfCfg.broadcastIntervalSec
  );
  assert.equal(
    getEffectiveBroadcastIntervalSec(perfCfg, {
      isSeated: true,
      spectatorCamMode: 'stand',
      isSoftwareGl: true,
    }),
    perfCfg.broadcastIntervalSec
  );
});

test('ServerRoomSimulation drives authoritative podraces, wagers, and settlements on server', () => {
  const sim = new ServerRoomSimulation();
  const initialDayTime = sim.dayTime;
  const betRes = sim.placeBet('p1', 'twin_sun', 50);
  assert.equal(betRes.ok, true);
  assert.equal(sim.placeBet('p1', 'crimson_dart', 25).ok, false);

  assert.equal(sim.startRaceNow(), true);
  assert.equal(sim.status, 'LIVE');

  let settled = [] as ReturnType<ServerRoomSimulation['step']>;
  for (let i = 0; i < 4000; i++) {
    const res = sim.step(0.1, true);
    if (res.length > 0) {
      settled = res;
      break;
    }
  }
  assert.equal(settled.length, 1);
  assert.equal(settled[0].playerId, 'p1');
  assert.ok(sim.dayTime !== initialDayTime);
  assert.equal(sim.status, 'FINISHED');
});

test('deriveRaceAnnouncements emits countdown, start, lead change, and checkered flag lines', () => {
  const tracker = createAnnouncerTracker();
  const baseStandings = [
    { id: 'a', name: 'Korr', rank: 1, lap: 1, dnf: false, finished: false },
    { id: 'b', name: 'Sola', rank: 2, lap: 1, dnf: false, finished: false },
  ];

  // Spectator sits -> OPEN countdown triggered
  const openEvents = deriveRaceAnnouncements(
    { heatNumber: 1, status: 'OPEN', waitingForSeat: false, countdown: 6, totalLaps: 3, callout: null, standings: baseStandings },
    tracker,
    1000
  );
  assert.ok(openEvents.some((e) => e.chimeKind === 'countdown'));

  // Race starts
  const startEvents = deriveRaceAnnouncements(
    { heatNumber: 1, status: 'LIVE', waitingForSeat: false, countdown: 0, totalLaps: 3, callout: null, standings: baseStandings },
    tracker,
    2000
  );
  assert.ok(startEvents.some((e) => e.chimeKind === 'start'));

  // Final lap lead change
  const finalEvents = deriveRaceAnnouncements(
    {
      heatNumber: 1,
      status: 'LIVE',
      waitingForSeat: false,
      countdown: 0,
      totalLaps: 3,
      callout: null,
      standings: [
        { id: 'b', name: 'Sola', rank: 1, lap: 3, dnf: false, finished: false },
        { id: 'a', name: 'Korr', rank: 2, lap: 2, dnf: false, finished: false },
      ],
    },
    tracker,
    8000
  );
  assert.ok(finalEvents.some((e) => /Final lap/i.test(e.text)));

  // Checkered flag finish
  const finishEvents = deriveRaceAnnouncements(
    {
      heatNumber: 1,
      status: 'FINISHED',
      waitingForSeat: false,
      countdown: 10,
      totalLaps: 3,
      callout: null,
      standings: [
        { id: 'b', name: 'Sola', rank: 1, lap: 3, dnf: false, finished: true },
        { id: 'a', name: 'Korr', rank: 2, lap: 3, dnf: false, finished: true },
      ],
    },
    tracker,
    12000
  );
  assert.ok(finishEvents.some((e) => e.chimeKind === 'finish' && /Sola/.test(e.text)));
});

test('applyRadialDeadzone and pollXboxGamepad handle deadzone, sticks, and rising-edge buttons', () => {
  assert.deepEqual(applyRadialDeadzone(0.08, -0.09, 0.16), { x: 0, y: 0 });
  const full = applyRadialDeadzone(1, 0, 0.16);
  assert.ok(Math.abs(full.x - 1) < 1e-6);
  assert.equal(full.y, 0);

  const edge = createGamepadEdgeState();
  const makePad = (
    axes: [number, number, number, number],
    pressedIndices: number[]
  ): Gamepad => {
    const buttons = Array.from({ length: 16 }, (_, idx) => {
      const pressed = pressedIndices.includes(idx);
      return { pressed, touched: pressed, value: pressed ? 1 : 0 };
    });
    return {
      id: 'Retroid Pocket 5 Controller (Xbox)',
      index: 0,
      connected: true,
      mapping: 'standard',
      axes,
      buttons,
      timestamp: 100,
      hapticActuators: [],
      vibrationActuator: null as unknown as GamepadHapticActuator,
    };
  };

  // Frame 1: push forward (axis[1] = -1), look right (axis[2] = 0.8), press A(0), Start(9), RT(7)
  const frame1 = pollXboxGamepad(edge, 1000, [makePad([0, -1, 0.8, 0], [0, 7, 9])]);
  assert.equal(frame1.connected, true);
  assert.ok(frame1.moveY > 0.99);
  assert.ok(frame1.lookX > 0.7);
  assert.equal(frame1.justPressedA, true);
  assert.equal(frame1.justPressedStart, true);
  assert.equal(frame1.justFired, true);
  assert.equal(frame1.fireHeld, true);

  // Frame 2: holding RT & A should clear rising edges while keeping fireHeld true
  const frame2 = pollXboxGamepad(edge, 1016, [makePad([0, -1, 0.8, 0], [0, 7])]);
  assert.equal(frame2.justPressedA, false);
  assert.equal(frame2.justFired, false);
  assert.equal(frame2.fireHeld, true);
  assert.equal(frame2.justPressedB, false);

  // Restricted iframe permissions-policy guard: SecurityError on navigator.getGamepads must never throw
  const origDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  try {
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        getGamepads() {
          throw new DOMException('Access to the feature "gamepad" is disallowed by permissions policy.', 'SecurityError');
        },
      },
    });
    const blocked = pollXboxGamepad(edge, 1032);
    assert.equal(blocked.connected, false);
    assert.equal(blocked.justPressedA, false);
  } finally {
    if (origDescriptor) Object.defineProperty(globalThis, 'navigator', origDescriptor);
  }
});

test('routeHostClientMessage runs authoritative Host-as-Server room, party, seat, and race flow', () => {
  const reg = new RoomRegistry();
  const inbox: Record<string, ServerMessage[]> = { p1: [], p2: [] };
  const sendToPlayer = (targetId: string, payload: ServerMessage) => {
    if (!inbox[targetId]) inbox[targetId] = [];
    inbox[targetId].push(payload);
  };
  const broadcastToRoom = (roomCode: string, payload: ServerMessage, excludeId?: string) => {
    for (const p of reg.getRoomPlayers(roomCode)) {
      if (p.id !== excludeId) sendToPlayer(p.id, payload);
    }
  };

  routeHostClientMessage(
    reg,
    'p1',
    {
      type: 'room:join',
      roomCode: 'HOST01',
      player: { name: 'HostLuke', classId: 'bounty_hunter', zone: 'mos_espa', x: 0, y: 0, z: 0, yaw: 0, hp: 120, maxHp: 120 },
    },
    sendToPlayer,
    broadcastToRoom,
    1000
  );
  routeHostClientMessage(
    reg,
    'p2',
    {
      type: 'room:join',
      roomCode: 'HOST01',
      player: { name: 'GuestHan', classId: 'smuggler', zone: 'mos_espa', x: 2, y: 0, z: 2, yaw: 0, hp: 95, maxHp: 95 },
    },
    sendToPlayer,
    broadcastToRoom,
    1010
  );

  assert.ok(inbox.p1.some((m) => m.type === 'room:init' && m.roomCode === 'HOST01'));
  assert.ok(inbox.p1.some((m) => m.type === 'player:joined' && m.player.id === 'p2'));
  assert.ok(inbox.p2.some((m) => m.type === 'room:init' && m.players.length === 2));

  // Movement + shot relay
  routeHostClientMessage(
    reg,
    'p2',
    { type: 'player:update', state: { x: 14, z: -8, moving: true } },
    sendToPlayer,
    broadcastToRoom,
    1020
  );
  assert.ok(inbox.p1.some((m) => m.type === 'player:updated' && m.player.x === 14 && m.player.moving === true));

  routeHostClientMessage(
    reg,
    'p2',
    { type: 'player:shot', zone: 'mos_espa', origin: [14, 1.2, -8], dir: [0, 0, 1], colorHex: 0xff4422 },
    sendToPlayer,
    broadcastToRoom,
    1030
  );
  assert.ok(inbox.p1.some((m) => m.type === 'player:shot' && m.shot.playerId === 'p2'));

  // Shared dual-seat claim
  routeHostClientMessage(reg, 'p1', { type: 'seat:claim', seatId: 'seat_vip_box' }, sendToPlayer, broadcastToRoom, 1040);
  routeHostClientMessage(reg, 'p2', { type: 'seat:claim', seatId: 'seat_vip_box' }, sendToPlayer, broadcastToRoom, 1050);
  assert.ok(inbox.p1.some((m) => m.type === 'seat:result' && m.ok && m.seatSlot === 0));
  assert.ok(inbox.p2.some((m) => m.type === 'seat:result' && m.ok && m.seatSlot === 1));

  // Party invite + mission credit sharing
  routeHostClientMessage(reg, 'p1', { type: 'party:invite', targetId: 'p2' }, sendToPlayer, broadcastToRoom, 1060);
  assert.ok(inbox.p2.some((m) => m.type === 'party:invited' && m.fromId === 'p1'));
  routeHostClientMessage(reg, 'p2', { type: 'party:respond', fromId: 'p1', accept: true }, sendToPlayer, broadcastToRoom, 1070);
  assert.ok(inbox.p1.some((m) => m.type === 'party:updated' && m.memberIds.length === 2));
  routeHostClientMessage(
    reg,
    'p1',
    { type: 'party:missionProgress', questKey: 'droid', stage: 2, rewardCredits: 150 },
    sendToPlayer,
    broadcastToRoom,
    1080
  );
  assert.ok(
    inbox.p2.some(
      (m) => m.type === 'party:missionCredit' && m.questKey === 'droid' && m.stage === 2 && m.rewardCredits === 150
    )
  );

  // Authoritative host podrace wager + start
  routeHostClientMessage(
    reg,
    'p1',
    { type: 'race:bet', racerId: 'twin_sun', amount: 40 },
    sendToPlayer,
    broadcastToRoom,
    1090
  );
  assert.ok(inbox.p1.some((m) => m.type === 'race:betResult' && m.ok && m.bet?.amount === 40));
  routeHostClientMessage(reg, 'p1', { type: 'race:start' }, sendToPlayer, broadcastToRoom, 1100);
  assert.ok(inbox.p2.some((m) => m.type === 'race:sync' && m.snapshot.status === 'LIVE'));
});





