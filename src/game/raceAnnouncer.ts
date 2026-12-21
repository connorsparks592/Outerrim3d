export type RaceAnnouncementPriority = 'low' | 'normal' | 'high';

export interface RaceAnnouncementEvent {
  key: string;
  text: string;
  priority: RaceAnnouncementPriority;
  chimeKind: 'countdown' | 'start' | 'lead' | 'alert' | 'finish';
}

export interface AnnouncerRaceState {
  heatNumber: number;
  status: 'OPEN' | 'LIVE' | 'FINISHED';
  waitingForSeat: boolean;
  countdown: number;
  totalLaps: number;
  callout: string | null;
  standings: {
    id: string;
    name: string;
    rank: number;
    lap: number;
    dnf: boolean;
    finished: boolean;
  }[];
}

export interface AnnouncerTracker {
  heatNumber: number;
  status: 'OPEN' | 'LIVE' | 'FINISHED';
  waitingForSeat: boolean;
  lastCountdownInt: number;
  leaderId: string;
  finalLapSpoken: boolean;
  finishSpoken: boolean;
  dnfSpokenIds: Set<string>;
  lastCallout: string;
  lastLeadAtMs: number;
  lastAlertAtMs: number;
}

export function createAnnouncerTracker(): AnnouncerTracker {
  return {
    heatNumber: 0,
    status: 'OPEN',
    waitingForSeat: true,
    lastCountdownInt: 0,
    leaderId: '',
    finalLapSpoken: false,
    finishSpoken: false,
    dnfSpokenIds: new Set<string>(),
    lastCallout: '',
    lastLeadAtMs: 0,
    lastAlertAtMs: 0,
  };
}

function cleanRacerSpeechName(name: string): string {
  return name.replace(/["']/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Pure state-transition detector that turns podrace telemetry into crisp
 * English robot-announcer callouts without duplicate spam.
 */
export function deriveRaceAnnouncements(
  state: AnnouncerRaceState,
  tracker: AnnouncerTracker,
  nowMs: number
): RaceAnnouncementEvent[] {
  const events: RaceAnnouncementEvent[] = [];
  const sorted = [...state.standings].sort((a, b) => a.rank - b.rank);
  const leader = sorted.find((r) => !r.dnf) ?? sorted[0];

  // Reset per-heat tracking when a new heat begins
  if (state.heatNumber !== tracker.heatNumber) {
    tracker.heatNumber = state.heatNumber;
    tracker.lastCountdownInt = 0;
    tracker.finalLapSpoken = false;
    tracker.finishSpoken = false;
    tracker.dnfSpokenIds.clear();
    tracker.leaderId = leader?.id ?? '';
    tracker.lastCallout = '';
  }

  // Countdown transitions once a spectator is seated in OPEN state
  if (state.status === 'OPEN') {
    if (tracker.waitingForSeat && !state.waitingForSeat) {
      tracker.lastCountdownInt = Math.ceil(state.countdown);
      events.push({
        key: `open_${state.heatNumber}`,
        text: `Attention spectators. Heat ${state.heatNumber} engines online. Starting in ${Math.max(1, tracker.lastCountdownInt)} seconds.`,
        priority: 'high',
        chimeKind: 'countdown',
      });
    } else if (!state.waitingForSeat) {
      const cInt = Math.max(0, Math.ceil(state.countdown));
      if (cInt >= 1 && cInt <= 3 && cInt !== tracker.lastCountdownInt) {
        tracker.lastCountdownInt = cInt;
        events.push({
          key: `cd_${state.heatNumber}_${cInt}`,
          text: `${cInt}.`,
          priority: 'high',
          chimeKind: 'countdown',
        });
      }
    }
    tracker.waitingForSeat = state.waitingForSeat;
  }

  // Green flag transition OPEN -> LIVE
  if (tracker.status !== 'LIVE' && state.status === 'LIVE') {
    tracker.leaderId = leader?.id ?? '';
    events.push({
      key: `start_${state.heatNumber}`,
      text: `Power couplings engaged! Heat ${state.heatNumber} is underway!`,
      priority: 'high',
      chimeKind: 'start',
    });
  }

  if (state.status === 'LIVE') {
    // Announce DNF coolant blowouts immediately
    for (const r of sorted) {
      if (r.dnf && !tracker.dnfSpokenIds.has(r.id)) {
        tracker.dnfSpokenIds.add(r.id);
        if (nowMs - tracker.lastAlertAtMs > 2600) {
          tracker.lastAlertAtMs = nowMs;
          events.push({
            key: `dnf_${state.heatNumber}_${r.id}`,
            text: `Warning! ${cleanRacerSpeechName(r.name)} blows a coolant line and is out of the race!`,
            priority: 'high',
            chimeKind: 'alert',
          });
        }
      }
    }

    // Final lap milestone
    if (!tracker.finalLapSpoken && leader && leader.lap >= state.totalLaps) {
      tracker.finalLapSpoken = true;
      tracker.leaderId = leader.id;
      events.push({
        key: `finallap_${state.heatNumber}`,
        text: `Final lap! ${cleanRacerSpeechName(leader.name)} leads the Boonta Eve circuit!`,
        priority: 'high',
        chimeKind: 'lead',
      });
    } else if (
      leader &&
      leader.id !== tracker.leaderId &&
      !leader.finished &&
      nowMs - tracker.lastLeadAtMs > 4200
    ) {
      tracker.leaderId = leader.id;
      tracker.lastLeadAtMs = nowMs;
      events.push({
        key: `lead_${state.heatNumber}_${leader.id}`,
        text: `Lead change! ${cleanRacerSpeechName(leader.name)} takes position one!`,
        priority: 'normal',
        chimeKind: 'lead',
      });
    }

    // Tusken sniper callout
    if (
      state.callout &&
      state.callout !== tracker.lastCallout &&
      state.callout.includes('TUSKEN') &&
      nowMs - tracker.lastAlertAtMs > 7000
    ) {
      tracker.lastCallout = state.callout;
      tracker.lastAlertAtMs = nowMs;
      events.push({
        key: `tusken_${state.heatNumber}_${Math.floor(nowMs / 1000)}`,
        text: `Hazard alert! Tusken Raiders firing at Canyon Dune Turn!`,
        priority: 'normal',
        chimeKind: 'alert',
      });
    }
  }

  // Finish flag transition
  if (state.status === 'FINISHED' && !tracker.finishSpoken) {
    tracker.finishSpoken = true;
    const winner = sorted[0];
    if (winner) {
      events.push({
        key: `finish_${state.heatNumber}_${winner.id}`,
        text: `Checkered flag! ${cleanRacerSpeechName(winner.name)} wins Heat ${state.heatNumber}!`,
        priority: 'high',
        chimeKind: 'finish',
      });
    }
  }

  tracker.status = state.status;
  return events;
}

/**
 * Robotic English PA Announcer powered by Web Speech API (robotic pitch/cadence)
 * + synthesized dual-tone stadium PA chime / telemetry carrier via Web Audio.
 */
export class PodraceAnnouncer {
  private tracker = createAnnouncerTracker();
  private audioCtx: AudioContext | null = null;
  private cachedVoice: SpeechSynthesisVoice | null = null;
  private unlocked = false;
  private lastSpokenAt = 0;

  public unlock() {
    this.unlocked = true;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.getVoices();
        this.pickVoice();
      } catch {
        // ignore speech synthesis restrictions
      }
    }
  }

  private pickVoice(): SpeechSynthesisVoice | null {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    if (this.cachedVoice) return this.cachedVoice;
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return null;

    const enVoices = voices.filter((v) => /^en([-_]|$)/i.test(v.lang));
    const pool = enVoices.length > 0 ? enVoices : voices;
    const preferredPatterns = [
      /fred|zarvox|trinoids|albert|robot|synth|google us english|microsoft david|microsoft mark|daniel|alex|samantha/i,
    ];
    for (const pat of preferredPatterns) {
      const hit = pool.find((v) => pat.test(v.name));
      if (hit) {
        this.cachedVoice = hit;
        return hit;
      }
    }
    this.cachedVoice = pool[0] ?? null;
    return this.cachedVoice;
  }

  private ensureAudioCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.audioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.audioCtx = new Ctx();
    }
    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  /**
   * Plays a crisp 2-tone robotic stadium PA chime + modulated telemetry chirp
   * so every race callout sounds like a Mos Espa droid broadcast unit.
   */
  public playPaChime(kind: RaceAnnouncementEvent['chimeKind']) {
    if (!this.unlocked) return;
    const ctx = this.ensureAudioCtx();
    if (!ctx) return;
    try {
      const t = ctx.currentTime;
      const notes =
        kind === 'start'
          ? [660, 880, 1320]
          : kind === 'finish'
          ? [587, 784, 988, 1174]
          : kind === 'alert'
          ? [920, 620, 920]
          : kind === 'lead'
          ? [740, 1046]
          : [840];

      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const bp = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = kind === 'alert' ? 'square' : 'triangle';
        osc.frequency.setValueAtTime(freq, t + i * 0.065);
        bp.type = 'bandpass';
        bp.frequency.value = 1450;
        bp.Q.value = 1.8;
        g.gain.setValueAtTime(0.055, t + i * 0.065);
        g.gain.exponentialRampToValueAtTime(0.0008, t + i * 0.065 + 0.085);
        osc.connect(bp);
        bp.connect(g);
        g.connect(ctx.destination);
        osc.start(t + i * 0.065);
        osc.stop(t + i * 0.065 + 0.095);
      });
    } catch {
      // ignore audio context errors
    }
  }

  public speak(text: string, priority: RaceAnnouncementPriority, chimeKind: RaceAnnouncementEvent['chimeKind']) {
    if (!this.unlocked) return;
    const now = performance.now();
    if (priority === 'low' && now - this.lastSpokenAt < 2500) return;

    this.playPaChime(chimeKind);

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const synth = window.speechSynthesis;
      if (synth.paused) synth.resume();
      if (priority === 'high') {
        synth.cancel();
      } else if (synth.speaking || synth.pending) {
        return;
      }

      const utter = new SpeechSynthesisUtterance(text);
      const voice = this.pickVoice();
      if (voice) utter.voice = voice;
      utter.lang = 'en-US';
      // Tuned lower & crisp for mechanical droid announcer timbre
      utter.pitch = 0.72;
      utter.rate = 1.08;
      utter.volume = 0.88;
      this.lastSpokenAt = now;
      synth.speak(utter);
    } catch {
      // ignore speech synthesis failures
    }
  }

  public update(state: AnnouncerRaceState | null, opts: { inMosEspa: boolean; muted: boolean; paused: boolean }) {
    if (!opts.inMosEspa || opts.muted || opts.paused || !state) {
      return;
    }
    const events = deriveRaceAnnouncements(state, this.tracker, Date.now());
    if (events.length === 0) return;
    // Speak highest-priority event from this tick cleanly
    const best =
      events.find((e) => e.priority === 'high') ??
      events[events.length - 1];
    this.speak(best.text, best.priority, best.chimeKind);
  }

  public stop() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  public dispose() {
    this.stop();
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }
}
