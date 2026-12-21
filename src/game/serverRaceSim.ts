export type ServerRaceStatus = 'OPEN' | 'LIVE' | 'FINISHED';
export type ServerRacerCondition = 'PEAK' | 'STEADY' | 'TUNED' | 'VOLATILE';

export interface ServerRacerSpec {
  id: string;
  name: string;
  craftType: string;
  baseSpeed: number;
  boostChance: number;
  stallChance: number;
  dnfRisk: number;
  baseOdds: number;
}

export const SERVER_PODRACER_SPECS: ServerRacerSpec[] = [
  {
    id: 'twin_sun',
    name: 'Korr "Twin-Sun"',
    craftType: 'Twin-Engine Desert Racer',
    baseSpeed: 0.0222,
    boostChance: 0.34,
    stallChance: 0.06,
    dnfRisk: 0.03,
    baseOdds: 2.4,
  },
  {
    id: 'crimson_dart',
    name: 'Sola "Crimson Dart"',
    craftType: 'Fragile Speed Prototype',
    baseSpeed: 0.0235,
    boostChance: 0.42,
    stallChance: 0.14,
    dnfRisk: 0.1,
    baseOdds: 1.9,
  },
  {
    id: 'titan_brute',
    name: 'Bork "Titan" Crag',
    craftType: 'Heavy Twin-Block Brute',
    baseSpeed: 0.0214,
    boostChance: 0.24,
    stallChance: 0.02,
    dnfRisk: 0.01,
    baseOdds: 3.1,
  },
  {
    id: 'dune_viper',
    name: 'Nia Dune-Viper',
    craftType: 'Copper Canyon Interceptor',
    baseSpeed: 0.0221,
    boostChance: 0.32,
    stallChance: 0.08,
    dnfRisk: 0.05,
    baseOdds: 3.5,
  },
  {
    id: 'scrap_rig',
    name: "Teemto's Scrap Rig",
    craftType: 'Welded Salvage Pod',
    baseSpeed: 0.0211,
    boostChance: 0.48,
    stallChance: 0.16,
    dnfRisk: 0.08,
    baseOdds: 4.4,
  },
];

export const SERVER_DAY_NIGHT_DURATION_SEC = 45 * 60;
export const SERVER_DEFAULT_DAY_TIME = 17.3 / 24;
export const SERVER_TOTAL_LAPS = 3;
const TRACK_METERS_APPROX = 1950;
const GRID_OFFSETS_METERS = [8.5, 10.5, 19.0, 21.0, 29.5];
const GRID_LANES = [-2.5, 2.5, -2.5, 2.5, 0.0];

export interface ServerRacerRuntime {
  spec: ServerRacerSpec;
  /** Progress normalized so 0.0 = Finish Line, <0 = Behind Start Gantry, 3.0 = 3 Laps Done */
  relProgress: number;
  lap: number;
  speed: number;
  laneOffset: number;
  targetLaneOffset: number;
  boostTimer: number;
  stallTimer: number;
  dnf: boolean;
  finished: boolean;
  parked: boolean;
  finishTime: number;
  gridRelT: number;
  gridLane: number;
  rank: number;
  odds: number;
  condition: ServerRacerCondition;
  formScore: number;
}

export interface ServerRacerSyncDTO {
  id: string;
  relProgress: number;
  lap: number;
  speed: number;
  laneOffset: number;
  targetLaneOffset: number;
  boostTimer: number;
  stallTimer: number;
  dnf: boolean;
  finished: boolean;
  parked: boolean;
  finishTime: number;
  rank: number;
  odds: number;
  condition: ServerRacerCondition;
  formScore: number;
}

export interface ServerRaceSnapshotDTO {
  dayTime: number;
  heatNumber: number;
  status: ServerRaceStatus;
  waitingForSeat: boolean;
  countdown: number;
  elapsed: number;
  totalLaps: number;
  callout: string | null;
  racers: ServerRacerSyncDTO[];
}

export interface ServerActiveBet {
  playerId: string;
  racerId: string;
  racerName: string;
  amount: number;
  odds: number;
}

export interface ServerBetSettlement {
  playerId: string;
  heatNumber: number;
  winnerId: string;
  winnerName: string;
  racerId: string;
  racerName: string;
  amount: number;
  payout: number;
  won: boolean;
  message: string;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Pure server-authoritative room world simulation:
 * drives shared Tatooine day/night time, Mos Espa Podrace heats, bets, and payouts
 * independently of any player's browser tab.
 */
export class ServerRoomSimulation {
  public dayTime = SERVER_DEFAULT_DAY_TIME;
  public heatNumber = 1;
  public status: ServerRaceStatus = 'OPEN';
  public waitingForSeat = true;
  public countdown = 5.0;
  public elapsed = 0;
  public totalLaps = SERVER_TOTAL_LAPS;
  public callout: string | null = 'HEAT #1 — TAKE A SEAT TO START';
  private calloutTimer = 4.5;
  private lastLeaderId = SERVER_PODRACER_SPECS[0].id;
  private finalLapAnnounced = false;
  private hadSeatedLastTick = false;
  private activeBets = new Map<string, ServerActiveBet>();
  public racers: ServerRacerRuntime[] = [];

  constructor() {
    this.racers = SERVER_PODRACER_SPECS.map((spec, idx) => {
      const gridRelT = -(GRID_OFFSETS_METERS[idx % GRID_OFFSETS_METERS.length] / TRACK_METERS_APPROX);
      const gridLane = GRID_LANES[idx % GRID_LANES.length];
      return {
        spec,
        relProgress: gridRelT,
        lap: 1,
        speed: 0,
        laneOffset: gridLane,
        targetLaneOffset: gridLane,
        boostTimer: 0,
        stallTimer: 0,
        dnf: false,
        finished: false,
        parked: true,
        finishTime: 0,
        gridRelT,
        gridLane,
        rank: idx + 1,
        odds: spec.baseOdds,
        condition: 'STEADY',
        formScore: 3,
      };
    });
    this.prepareNextHeat(true);
  }

  public prepareNextHeat(initial = false) {
    this.status = 'OPEN';
    this.waitingForSeat = true;
    this.countdown = 5.0;
    this.elapsed = 0;
    this.finalLapAnnounced = false;
    this.hadSeatedLastTick = false;
    if (!initial) this.heatNumber += 1;
    this.callout = `HEAT #${this.heatNumber} — TAKE A SEAT TO START`;
    this.calloutTimer = 4.5;

    const conditions: ServerRacerCondition[] = ['PEAK', 'STEADY', 'TUNED', 'VOLATILE'];
    this.racers.forEach((r, idx) => {
      const cond = conditions[Math.floor(Math.random() * conditions.length)];
      const variance = 0.88 + Math.random() * 0.26;
      r.condition = cond;
      r.odds = Number(clamp(r.spec.baseOdds * variance, 1.5, 6.5).toFixed(1));
      r.formScore = cond === 'PEAK' ? 5 : cond === 'TUNED' ? 4 : cond === 'STEADY' ? 3 : 2;
      r.relProgress = r.gridRelT;
      r.lap = 1;
      r.speed = 0;
      r.laneOffset = r.gridLane;
      r.targetLaneOffset = r.gridLane;
      r.boostTimer = 0;
      r.stallTimer = 0;
      r.dnf = false;
      r.finished = false;
      r.parked = true;
      r.finishTime = 0;
      r.rank = idx + 1;
    });
    this.lastLeaderId = this.racers[0].spec.id;
  }

  public startRaceNow(): boolean {
    if (this.status !== 'OPEN') return false;
    this.status = 'LIVE';
    this.elapsed = 0;
    this.finalLapAnnounced = false;
    for (const r of this.racers) {
      r.parked = false;
      r.speed = r.spec.baseSpeed * 0.28;
    }
    this.callout = `HEAT #${this.heatNumber} UNDERWAY — ENGINES FULL BURN!`;
    this.calloutTimer = 3.2;
    return true;
  }

  public placeBet(
    playerId: string,
    racerId: string,
    amountRaw: number
  ): { ok: true; bet: ServerActiveBet } | { ok: false; message: string } {
    if (this.status !== 'OPEN') {
      return { ok: false, message: 'Betting window closed — wait for the next heat.' };
    }
    if (this.activeBets.has(playerId)) {
      const existing = this.activeBets.get(playerId)!;
      return { ok: false, message: `Ticket already locked on ${existing.racerName}.` };
    }
    const racer = this.racers.find((r) => r.spec.id === racerId);
    if (!racer) {
      return { ok: false, message: 'Invalid podracer selection.' };
    }
    const amount = Math.floor(clamp(Number(amountRaw) || 0, 1, 50000));
    if (amount <= 0) {
      return { ok: false, message: 'Invalid bet amount.' };
    }
    const bet: ServerActiveBet = {
      playerId,
      racerId: racer.spec.id,
      racerName: racer.spec.name,
      amount,
      odds: racer.odds,
    };
    this.activeBets.set(playerId, bet);
    return { ok: true, bet };
  }

  public getPlayerBet(playerId: string): ServerActiveBet | null {
    return this.activeBets.get(playerId) ?? null;
  }

  public step(dtSec: number, hasSeatedSpectator: boolean): ServerBetSettlement[] {
    const dt = clamp(dtSec, 0, 0.25);
    const settlements: ServerBetSettlement[] = [];

    // Shared Tatooine planetary clock advances smoothly for all players in the room
    this.dayTime = (this.dayTime + dt / SERVER_DAY_NIGHT_DURATION_SEC) % 1;

    if (this.calloutTimer > 0) {
      this.calloutTimer -= dt;
      if (this.calloutTimer <= 0) this.callout = null;
    }

    if (this.status === 'OPEN') {
      if (!hasSeatedSpectator) {
        this.waitingForSeat = true;
        this.countdown = 5.0;
      } else {
        if (this.waitingForSeat || !this.hadSeatedLastTick) {
          this.waitingForSeat = false;
          this.countdown = 5.0;
          this.callout = `HEAT #${this.heatNumber} — ENGINES HOT! STARTING IN 5s!`;
          this.calloutTimer = 3.4;
        }
        this.countdown -= dt;
        if (this.countdown <= 0) {
          this.startRaceNow();
        }
      }
      this.hadSeatedLastTick = hasSeatedSpectator;
      return settlements;
    }

    if (this.status === 'LIVE') {
      this.elapsed += dt;
      const raceTarget = this.totalLaps;

      for (const r of this.racers) {
        if (r.dnf) {
          r.speed = 0;
          continue;
        }
        if (r.finished) {
          if (!r.parked) {
            const parkTarget = this.totalLaps + 1 + r.gridRelT;
            const rem = parkTarget - r.relProgress;
            if (rem <= 0.0008) {
              r.relProgress = parkTarget;
              r.speed = 0;
              r.laneOffset = r.gridLane;
              r.parked = true;
            } else {
              const desiredSpeed = rem < 0.05 ? clamp(rem * 0.85, 0.006, 0.042) : 0.042;
              r.speed += (desiredSpeed - r.speed) * Math.min(1, dt * 4.5);
              r.relProgress = Math.min(parkTarget, r.relProgress + r.speed * dt);
              const laneTarget = rem < 0.16 ? r.gridLane : r.targetLaneOffset;
              r.laneOffset += (laneTarget - r.laneOffset) * Math.min(1, dt * 3.0);
            }
          }
          continue;
        }

        if (r.boostTimer > 0) r.boostTimer -= dt;
        if (r.stallTimer > 0) r.stallTimer -= dt;

        if (Math.random() < dt * 0.65) {
          r.targetLaneOffset = clamp((Math.random() - 0.5) * 8.6, -4.3, 4.3);
        }
        r.laneOffset += (r.targetLaneOffset - r.laneOffset) * Math.min(1, dt * 2.2);

        if (r.boostTimer <= 0 && r.stallTimer <= 0 && Math.random() < dt * r.spec.boostChance * 0.85) {
          r.boostTimer = 1.6 + Math.random() * 1.8;
        }
        if (r.stallTimer <= 0 && Math.random() < dt * r.spec.stallChance * 0.22) {
          r.stallTimer = 1.0 + Math.random() * 0.9;
          if (!this.callout) {
            this.callout = `${r.spec.name} SUFFERING TURBINE SPUTTER!`;
            this.calloutTimer = 2.4;
          }
        }
        if (
          r.relProgress > 0.78 &&
          r.relProgress < raceTarget - 0.4 &&
          Math.random() < dt * r.spec.dnfRisk * 0.025
        ) {
          r.dnf = true;
          r.speed = 0;
          this.callout = `${r.spec.name} BLOWS A COOLANT LINE — DNF!`;
          this.calloutTimer = 3.4;
        }

        const tNorm = ((r.relProgress % 1) + 1) % 1;
        const straightBonus = tNorm < 0.1 || tNorm > 0.9 ? 1.18 : 0.98;
        const condMult =
          r.condition === 'PEAK'
            ? 1.04
            : r.condition === 'TUNED'
            ? 1.015
            : r.condition === 'VOLATILE'
            ? 0.97 + Math.sin(this.elapsed * 2.8 + r.laneOffset) * 0.07
            : 1.0;
        const boostMult = r.boostTimer > 0 ? 1.28 : r.stallTimer > 0 ? 0.54 : 1.0;
        const weaveNoise = 0.96 + Math.sin(this.elapsed * 1.4 + r.spec.baseOdds * 3) * 0.05;

        const targetSpeed = r.spec.baseSpeed * straightBonus * condMult * boostMult * weaveNoise;
        r.speed += (targetSpeed - r.speed) * Math.min(1, dt * 3.4);
        r.relProgress += r.speed * dt;
        r.lap = Math.max(1, Math.min(this.totalLaps, Math.floor(r.relProgress) + 1));

        if (r.relProgress >= raceTarget) {
          r.finished = true;
          r.finishTime = this.elapsed;
          r.boostTimer = 0;
          r.stallTimer = 0;
        }
      }

      const sorted = [...this.racers].sort((a, b) => {
        if (a.finished && b.finished) return a.finishTime - b.finishTime;
        if (a.finished !== b.finished) return a.finished ? -1 : 1;
        if (a.dnf !== b.dnf) return a.dnf ? 1 : -1;
        return b.relProgress - a.relProgress;
      });
      sorted.forEach((r, idx) => {
        r.rank = idx + 1;
      });

      const leader = sorted[0];
      if (leader && leader.spec.id !== this.lastLeaderId && !leader.finished) {
        this.lastLeaderId = leader.spec.id;
        this.callout = `LEAD CHANGE — ${leader.spec.name.toUpperCase()} TAKES P1!`;
        this.calloutTimer = 2.6;
      }
      if (!this.finalLapAnnounced && leader && leader.lap === this.totalLaps) {
        this.finalLapAnnounced = true;
        this.callout = `FINAL LAP — ${leader.spec.name.toUpperCase()} ON POINT!`;
        this.calloutTimer = 3.2;
      }

      const activeFinished = sorted.every((r) => r.finished || r.dnf);
      const leaderDoneTimeout = Boolean(leader?.finished && this.elapsed - leader.finishTime > 12.0);
      if (activeFinished || leaderDoneTimeout) {
        sorted.forEach((r) => {
          if (!r.finished && !r.dnf) {
            r.finished = true;
            r.finishTime = this.elapsed + (raceTarget - r.relProgress) * 44;
          }
        });
        this.status = 'FINISHED';
        this.countdown = 26.0;

        const winner = sorted[0];
        const runnerUp = sorted[1];
        const closeGap =
          winner && runnerUp && runnerUp.finished
            ? Math.abs(runnerUp.finishTime - winner.finishTime) < 1.2
            : false;
        this.callout = closeGap
          ? `PHOTO FINISH! ${winner.spec.name.toUpperCase()} WINS — COOLDOWN LAP!`
          : `${winner.spec.name.toUpperCase()} WINS HEAT #${this.heatNumber} — COOLDOWN LAP!`;
        this.calloutTimer = 6.0;

        if (winner) {
          this.activeBets.forEach((bet) => {
            const won = winner.spec.id === bet.racerId;
            const payout = won ? Math.round(bet.amount * bet.odds) : 0;
            const message = won
              ? `PAYOUT! ${bet.racerName} won (+${payout} CR)`
              : `Settled: ${winner.spec.name} took 1st (-${bet.amount} CR)`;
            settlements.push({
              playerId: bet.playerId,
              heatNumber: this.heatNumber,
              winnerId: winner.spec.id,
              winnerName: winner.spec.name,
              racerId: bet.racerId,
              racerName: bet.racerName,
              amount: bet.amount,
              payout,
              won,
              message,
            });
          });
          this.activeBets.clear();
        }
      }
    } else if (this.status === 'FINISHED') {
      this.countdown -= dt;
      let allParked = true;
      for (const r of this.racers) {
        if (!r.dnf && !r.parked) {
          allParked = false;
          const parkTarget = this.totalLaps + 1 + r.gridRelT;
          const rem = parkTarget - r.relProgress;
          if (rem <= 0.0008) {
            r.relProgress = parkTarget;
            r.speed = 0;
            r.laneOffset = r.gridLane;
            r.parked = true;
          } else {
            const desiredSpeed = rem < 0.05 ? clamp(rem * 0.85, 0.006, 0.042) : 0.042;
            r.speed += (desiredSpeed - r.speed) * Math.min(1, dt * 4.5);
            r.relProgress = Math.min(parkTarget, r.relProgress + r.speed * dt);
            const laneTarget = rem < 0.16 ? r.gridLane : r.targetLaneOffset;
            r.laneOffset += (laneTarget - r.laneOffset) * Math.min(1, dt * 3.0);
          }
        }
      }
      if (allParked && this.countdown > 2.2) {
        this.countdown = 2.2;
        this.callout = `PODS PARKED ON GRID — PREPARING NEXT HEAT`;
        this.calloutTimer = 2.2;
      }
      if (this.countdown <= 0 && (allParked || this.countdown <= -4.0)) {
        this.prepareNextHeat(false);
      }
    }

    this.hadSeatedLastTick = hasSeatedSpectator;
    return settlements;
  }

  public getSnapshot(): ServerRaceSnapshotDTO {
    return {
      dayTime: Number(this.dayTime.toFixed(6)),
      heatNumber: this.heatNumber,
      status: this.status,
      waitingForSeat: this.waitingForSeat,
      countdown: Number(this.countdown.toFixed(2)),
      elapsed: Number(this.elapsed.toFixed(2)),
      totalLaps: this.totalLaps,
      callout: this.callout,
      racers: this.racers.map((r) => ({
        id: r.spec.id,
        relProgress: Number(r.relProgress.toFixed(5)),
        lap: r.lap,
        speed: Number(r.speed.toFixed(5)),
        laneOffset: Number(r.laneOffset.toFixed(3)),
        targetLaneOffset: Number(r.targetLaneOffset.toFixed(3)),
        boostTimer: Number(r.boostTimer.toFixed(2)),
        stallTimer: Number(r.stallTimer.toFixed(2)),
        dnf: r.dnf,
        finished: r.finished,
        parked: r.parked,
        finishTime: Number(r.finishTime.toFixed(2)),
        rank: r.rank,
        odds: r.odds,
        condition: r.condition,
        formScore: r.formScore,
      })),
    };
  }
}
