import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import {
  type SabaccCard,
  type SabaccSuit,
  sumHand,
} from '../game/casino';
import { Sabacc3DScene } from './Sabacc3DScene';
import { useModalTouchScroll } from './modalTouchScroll';

export interface SabaccTableConfig {
  id: string;
  label: string;
  opponentName: string;
  opponentTitle: string;
  opponentAccent: string;
  minStake: number;
  presets: number[];
  baseSabaccPot: number;
  isHighRoller: boolean;
}

export const SABACC_TABLES: Record<string, SabaccTableConfig> = {
  sabacc_center: {
    id: 'sabacc_center',
    label: 'High-Stakes Table',
    opponentName: 'Baron Korrath',
    opponentTitle: 'High-Roller Syndicate Noble',
    opponentAccent: '#fbbf24',
    minStake: 25,
    presets: [25, 50, 100, 250],
    baseSabaccPot: 250,
    isHighRoller: true,
  },
  sabacc_west: {
    id: 'sabacc_west',
    label: 'Smuggler Table',
    opponentName: 'Lana Vex',
    opponentTitle: 'Corellian Freighter Pilot',
    opponentAccent: '#38bdf8',
    minStake: 10,
    presets: [10, 25, 50, 100],
    baseSabaccPot: 120,
    isHighRoller: false,
  },
  sabacc_east: {
    id: 'sabacc_east',
    label: 'Droid Table',
    opponentName: 'BOBB-9',
    opponentTitle: 'Odds-Analysis Protocol Droid',
    opponentAccent: '#34d399',
    minStake: 10,
    presets: [10, 25, 50, 100],
    baseSabaccPot: 120,
    isHighRoller: false,
  },
};

const QUIPS = {
  deal: [
    'Cards are hot tonight, spacer.',
    'May the Chance Cubes favor the bold.',
    'Credits on the felt. Let us see your nerve.',
  ],
  playerDraw: [
    'Chasing zero, are we?',
    'Bold pull from the deck.',
    'Careful — one high card ruins a clean hand.',
  ],
  playerStand: [
    'Confident hand? We will see soon enough.',
    'Standing pat. Interesting gamble.',
    'Let us see if that holds through the Shift.',
  ],
  shift: [
    'SABACC SHIFT! Fate rewrites the table!',
    'Chance Cubes roll doubles — brace your hand!',
    'The deck refuses to sit still!',
  ],
  playerWin: [
    'Curse these dunes... well played.',
    'Sharp instincts. Take your credits.',
    'You stole that pot clean out from under me.',
  ],
  dealerWin: [
    'House takes the pot. Another hand?',
    'Read you like a holo-chart, friend.',
    'Better luck when the cubes fall your way.',
  ],
  pureSabacc: [
    'PURE SABACC! Unbelievable draw!',
    'Zero! Sweep the whole pot, legend!',
  ],
};

function pickQuip(list: string[]): string {
  return list[Math.floor(Math.random() * list.length)];
}

let nextCardId = 1000;
function buildShuffledDeck(): SabaccCard[] {
  const deck: SabaccCard[] = [];
  const posSuits: SabaccSuit[] = ['Sand', 'Flask', 'Saber'];
  const negSuits: SabaccSuit[] = ['Stave', 'Coin'];
  for (let v = 1; v <= 10; v++) {
    for (let s = 0; s < 3; s++) {
      deck.push({ id: nextCardId++, value: v, suit: posSuits[s], label: `+${v}` });
    }
  }
  for (let v = -1; v >= -10; v--) {
    for (let s = 0; s < 3; s++) {
      deck.push({ id: nextCardId++, value: v, suit: negSuits[s % 2], label: `${v}` });
    }
  }
  deck.push({ id: nextCardId++, value: 0, suit: 'Sylop', label: '0' });
  deck.push({ id: nextCardId++, value: 0, suit: 'Sylop', label: '0' });
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function SuitEmblem({ suit, className = 'w-5 h-5' }: { suit: SabaccSuit; className?: string }) {
  switch (suit) {
    case 'Sand':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="currentColor">
          <path d="M12 2L21 12L12 22L3 12L12 2Z" />
          <path d="M12 7L16.5 12L12 17L7.5 12L12 7Z" fill="rgba(0,0,0,0.4)" />
        </svg>
      );
    case 'Flask':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="currentColor">
          <path d="M9 2H15V4H14V8.5L19.5 19.5C20 20.5 19.3 22 18 22H6C4.7 22 4 20.5 4.5 19.5L10 8.5V4H9V2Z" />
        </svg>
      );
    case 'Saber':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="currentColor">
          <path d="M12 2L14.2 9.8L22 12L14.2 14.2L12 22L9.8 14.2L2 12L9.8 9.8L12 2Z" />
        </svg>
      );
    case 'Stave':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="currentColor">
          <rect x="9" y="2" width="6" height="20" rx="2" />
          <rect x="6" y="6" width="12" height="2.5" rx="1" />
          <rect x="6" y="15.5" width="12" height="2.5" rx="1" />
        </svg>
      );
    case 'Coin':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="currentColor">
          <circle cx="12" cy="12" r="9.5" />
          <circle cx="12" cy="12" r="5" fill="rgba(0,0,0,0.45)" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" className={className} fill="currentColor">
          <path d="M12 2L15 8L22 9L17 14L18 21L12 17.5L6 21L7 14L2 9L9 8L12 2Z" />
          <circle cx="12" cy="12" r="3.2" fill="rgba(0,0,0,0.45)" />
        </svg>
      );
  }
}

function SabaccCardView({
  card,
  faceDown = false,
  selectable = false,
  highlighted = false,
  delayMs = 0,
  onClick,
}: {
  card?: SabaccCard;
  faceDown?: boolean;
  selectable?: boolean;
  highlighted?: boolean;
  delayMs?: number;
  onClick?: () => void;
}) {
  if (faceDown || !card) {
    return (
      <div
        className="relative w-16 h-24 sm:w-[74px] sm:h-[108px] rounded-md border-2 border-emerald-500/55 bg-gradient-to-br from-[#0e261f] via-[#091713] to-[#132f25] shadow-lg flex flex-col items-center justify-center shrink-0 transition-transform duration-300"
        style={{ animationDelay: `${delayMs}ms` }}
      >
        <div className="absolute inset-1.5 rounded border border-amber-400/25 flex items-center justify-center">
          <div className="w-7 h-7 rotate-45 border border-emerald-400/50 flex items-center justify-center">
            <div className="w-3 h-3 bg-emerald-400/40" />
          </div>
        </div>
        <span className="text-[7px] font-hud-mono tracking-[0.2em] text-emerald-300/60 mt-14">
          SABACC
        </span>
      </div>
    );
  }

  const isSylop = card.value === 0;
  const isPos = card.value > 0;
  const palette = isSylop
    ? 'from-[#064e3b] via-[#0f3f33] to-[#1f291c] border-emerald-300 text-emerald-100 shadow-emerald-500/35'
    : isPos
    ? 'from-[#3a2008] via-[#261406] to-[#1b0e05] border-amber-400 text-amber-200 shadow-amber-500/25'
    : 'from-[#082638] via-[#091b2a] to-[#08121b] border-sky-400 text-sky-200 shadow-sky-500/25';

  const Tag = selectable ? 'button' : 'div';
  return (
    <Tag
      onClick={selectable ? onClick : undefined}
      className={`relative w-16 h-24 sm:w-[74px] sm:h-[108px] rounded-md border-2 bg-gradient-to-b shadow-xl flex flex-col justify-between p-1.5 shrink-0 select-none transition-all duration-200 ${palette} ${
        selectable
          ? 'cursor-pointer hover:-translate-y-2.5 hover:scale-105 ring-2 ring-amber-300/90 animate-pulse'
          : 'hover:-translate-y-1'
      } ${highlighted ? 'ring-2 ring-white scale-105' : ''}`}
      style={{ animationDelay: `${delayMs}ms` }}
    >
      <div className="flex items-start justify-between leading-none">
        <span className="text-xs sm:text-sm font-hud-mono font-black tracking-tighter">
          {card.label}
        </span>
        <SuitEmblem suit={card.suit} className="w-3.5 h-3.5 opacity-90" />
      </div>

      <div className="flex flex-col items-center justify-center my-auto">
        <SuitEmblem suit={card.suit} className="w-6 h-6 sm:w-7 sm:h-7 drop-shadow" />
        <span className="text-[8px] font-hud-mono uppercase tracking-wider opacity-85 mt-0.5">
          {isSylop ? 'SYLOP' : card.suit}
        </span>
      </div>

      <div className="flex items-end justify-between leading-none rotate-180">
        <span className="text-[11px] font-hud-mono font-bold opacity-85">{card.label}</span>
        <SuitEmblem suit={card.suit} className="w-3 h-3 opacity-75" />
      </div>
    </Tag>
  );
}

interface SabaccGameProps {
  tableId: string;
  credits: number;
  muted: boolean;
  isCssRotatedLandscape?: boolean;
  onCreditsDelta: (delta: number) => void;
  onLeave: () => void;
}

type Phase = 'BETTING' | 'PLAYING' | 'RESULT';

export const SabaccGame: React.FC<SabaccGameProps> = ({
  tableId,
  credits,
  muted,
  isCssRotatedLandscape = false,
  onCreditsDelta,
  onLeave,
}) => {
  const cfg = SABACC_TABLES[tableId] ?? SABACC_TABLES.sabacc_west;
  const scrollTouchProps = useModalTouchScroll(isCssRotatedLandscape);

  const [phase, setPhase] = useState<Phase>('BETTING');
  const [round, setRound] = useState(1);
  const maxRounds = 3;
  const [stake, setStake] = useState<number>(cfg.minStake);
  const [activeWager, setActiveWager] = useState<number>(cfg.minStake);
  const [mainPot, setMainPot] = useState(0);
  const [sabaccPot, setSabaccPot] = useState(cfg.baseSabaccPot);
  const [practiceMode, setPracticeMode] = useState(false);

  const [playerHand, setPlayerHand] = useState<SabaccCard[]>([]);
  const [dealerHand, setDealerHand] = useState<SabaccCard[]>([]);
  const [playerStood, setPlayerStood] = useState(false);
  const [dealerStood, setDealerStood] = useState(false);
  const [swapMode, setSwapMode] = useState(false);
  const [selectedCardIdx, setSelectedCardIdx] = useState<number | null>(null);
  const [cubes, setCubes] = useState<[number, number]>([3, 5]);
  const [cubesRolling, setCubesRolling] = useState(false);
  const [shiftBanner, setShiftBanner] = useState<string | null>(null);
  const [shiftedIdx, setShiftedIdx] = useState<number | null>(null);
  const [opponentQuip, setOpponentQuip] = useState<string>(pickQuip(QUIPS.deal));
  const [resultBanner, setResultBanner] = useState<{
    kind: 'win' | 'sabacc' | 'loss' | 'push' | 'fold';
    title: string;
    detail: string;
  } | null>(null);
  const [stats, setStats] = useState({ wins: 0, losses: 0, streak: 0, sabaccs: 0 });

  const deckRef = useRef<SabaccCard[]>([]);
  const audioRef = useRef<AudioContext | null>(null);

  const playSfx = useCallback(
    (kind: 'card' | 'chip' | 'roll' | 'shift' | 'win' | 'sabacc' | 'loss' | 'stand') => {
      if (muted || typeof window === 'undefined') return;
      try {
        if (!audioRef.current) {
          const AC =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          if (!AC) return;
          audioRef.current = new AC();
        }
        const ctx = audioRef.current;
        if (ctx.state === 'suspended') void ctx.resume();
        const t = ctx.currentTime;
        const tone = (f0: number, f1: number, dur: number, type: OscillatorType, vol: number, offset = 0) => {
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.type = type;
          o.frequency.setValueAtTime(f0, t + offset);
          o.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + offset + dur);
          g.gain.setValueAtTime(vol, t + offset);
          g.gain.exponentialRampToValueAtTime(0.0008, t + offset + dur);
          o.connect(g);
          g.connect(ctx.destination);
          o.start(t + offset);
          o.stop(t + offset + dur + 0.02);
        };
        if (kind === 'card') {
          tone(680, 320, 0.055, 'triangle', 0.06);
        } else if (kind === 'chip') {
          tone(1420, 980, 0.05, 'sine', 0.05);
          tone(1820, 1280, 0.06, 'sine', 0.04, 0.04);
        } else if (kind === 'stand') {
          tone(340, 320, 0.09, 'sine', 0.05);
        } else if (kind === 'roll') {
          for (let i = 0; i < 3; i++) tone(480 + i * 90, 260, 0.04, 'square', 0.03, i * 0.055);
        } else if (kind === 'shift') {
          tone(310, 880, 0.24, 'triangle', 0.08);
          tone(620, 1240, 0.28, 'sine', 0.06, 0.08);
        } else if (kind === 'win') {
          tone(440, 440, 0.12, 'triangle', 0.08, 0);
          tone(554, 554, 0.12, 'triangle', 0.08, 0.09);
          tone(659, 659, 0.24, 'triangle', 0.09, 0.18);
        } else if (kind === 'sabacc') {
          tone(523, 523, 0.12, 'triangle', 0.09, 0);
          tone(659, 659, 0.12, 'triangle', 0.09, 0.08);
          tone(784, 784, 0.14, 'triangle', 0.1, 0.16);
          tone(1046, 1046, 0.36, 'triangle', 0.11, 0.24);
        } else if (kind === 'loss') {
          tone(310, 220, 0.16, 'sawtooth', 0.06, 0);
          tone(220, 130, 0.28, 'sawtooth', 0.06, 0.12);
        }
      } catch {
        // ignore audio errors
      }
    },
    [muted]
  );

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        void audioRef.current.close();
        audioRef.current = null;
      }
    };
  }, []);

  const drawFromDeck = useCallback((): SabaccCard => {
    if (deckRef.current.length === 0) deckRef.current = buildShuffledDeck();
    return deckRef.current.pop()!;
  }, []);

  const playerTotal = useMemo(() => sumHand(playerHand), [playerHand]);
  const dealerTotal = useMemo(() => sumHand(dealerHand), [dealerHand]);

  const finishShowdown = useCallback(
    (pHand: SabaccCard[], dHand: SabaccCard[], wagerUsed: number, potUsed: number, isPractice: boolean) => {
      setPhase('RESULT');
      setSwapMode(false);
      const pTot = sumHand(pHand);
      const dTot = sumHand(dHand);
      const pAbs = Math.abs(pTot);
      const dAbs = Math.abs(dTot);

      let winner: 'player' | 'dealer' | 'push' = 'push';
      if (pAbs < dAbs) winner = 'player';
      else if (dAbs < pAbs) winner = 'dealer';
      else if (pHand.length > dHand.length) winner = 'player';
      else if (dHand.length > pHand.length) winner = 'dealer';
      else if (pTot > dTot) winner = 'player';
      else if (dTot > pTot) winner = 'dealer';

      if (winner === 'player') {
        const isPure = pTot === 0;
        const bonus = isPure && !isPractice ? sabaccPot : 0;
        const totalWin = isPractice ? 0 : potUsed + bonus;
        if (!isPractice && totalWin > 0) onCreditsDelta(totalWin);
        if (isPure && !isPractice) setSabaccPot(cfg.baseSabaccPot);
        setStats((s) => ({
          wins: s.wins + 1,
          losses: s.losses,
          streak: s.streak + 1,
          sabaccs: s.sabaccs + (isPure ? 1 : 0),
        }));
        setOpponentQuip(pickQuip(isPure ? QUIPS.pureSabacc : QUIPS.playerWin));
        setResultBanner({
          kind: isPure ? 'sabacc' : 'win',
          title: isPure ? 'PURE SABACC! (0)' : 'YOU WIN THE HAND!',
          detail: isPractice
            ? `Practice win! Your ${pTot} beats ${cfg.opponentName}'s ${dTot}.`
            : isPure
            ? `Won ${potUsed} CR Main Pot + ${bonus} CR Sabacc Pot!`
            : `Won ${totalWin} CR (${pTot} vs ${cfg.opponentName}'s ${dTot}).`,
        });
        playSfx(isPure ? 'sabacc' : 'win');
      } else if (winner === 'push') {
        if (!isPractice) onCreditsDelta(wagerUsed);
        setResultBanner({
          kind: 'push',
          title: 'STANDOFF — PUSH',
          detail: isPractice
            ? `Tied at ${pTot} vs ${dTot}.`
            : `Tied at ${pTot}. Your ${wagerUsed} CR stake is returned.`,
        });
        playSfx('stand');
      } else {
        setStats((s) => ({
          wins: s.wins,
          losses: s.losses + 1,
          streak: 0,
          sabaccs: s.sabaccs,
        }));
        setOpponentQuip(pickQuip(QUIPS.dealerWin));
        setResultBanner({
          kind: 'loss',
          title: `${cfg.opponentName.toUpperCase()} WINS`,
          detail: isPractice
            ? `Practice loss: ${dTot} beats your ${pTot}.`
            : `Lost ${wagerUsed} CR (${dTot} vs your ${pTot}).`,
        });
        playSfx('loss');
      }
    },
    [cfg.baseSabaccPot, cfg.opponentName, onCreditsDelta, playSfx, sabaccPot]
  );

  const runEndOfTurn = useCallback(
    (
      nextPHand: SabaccCard[],
      nextPStood: boolean,
      curDHand: SabaccCard[],
      curDStood: boolean,
      curRound: number
    ) => {
      // Dealer AI
      const dCopy = curDHand.map((c) => ({ ...c }));
      let dNowStood = curDStood;
      if (!dNowStood) {
        const dTot = sumHand(dCopy);
        const absD = Math.abs(dTot);
        if (absD <= 1) {
          dNowStood = true;
        } else if (dCopy.length < 4 && absD >= 4 && Math.random() < 0.65) {
          dCopy.push(drawFromDeck());
        } else {
          let worst = 0;
          let bestAbs = Infinity;
          dCopy.forEach((_, idx) => {
            const rest = dCopy.reduce((acc, c, j) => (j === idx ? acc : acc + c.value), 0);
            if (Math.abs(rest) < bestAbs) {
              bestAbs = Math.abs(rest);
              worst = idx;
            }
          });
          if (bestAbs < absD) dCopy[worst] = drawFromDeck();
          else dNowStood = true;
        }
      }
      setDealerHand(dCopy);
      setDealerStood(dNowStood);

      if (curRound >= maxRounds || (nextPStood && dNowStood)) {
        finishShowdown(nextPHand, dCopy, activeWager, mainPot, practiceMode);
        return;
      }

      // Chance Cubes roll -> dramatic Sabacc Shift on doubles (or 20% chance)
      playSfx('roll');
      setCubesRolling(true);
      const d1 = 1 + Math.floor(Math.random() * 6);
      const d2 = 1 + Math.floor(Math.random() * 6);
      window.setTimeout(() => {
        setCubes([d1, d2]);
        setCubesRolling(false);
        if (d1 === d2 || Math.random() < 0.18) {
          const shiftSlot = Math.floor(Math.random() * nextPHand.length);
          const replaced = nextPHand[shiftSlot];
          const replacement = drawFromDeck();
          const shiftedHand = nextPHand.map((c, i) => (i === shiftSlot ? replacement : c));
          setPlayerHand(shiftedHand);
          setShiftedIdx(shiftSlot);
          setShiftBanner(`SABACC SHIFT (${d1}·${d2}): ${replaced.label} shifted to ${replacement.label}!`);
          setOpponentQuip(pickQuip(QUIPS.shift));
          playSfx('shift');
          window.setTimeout(() => setShiftedIdx(null), 900);
        } else {
          setShiftBanner(null);
        }
        setRound(curRound + 1);
      }, 320);
    },
    [activeWager, drawFromDeck, finishShowdown, mainPot, playSfx, practiceMode]
  );

  const handleDeal = useCallback(
    (forcePractice = false) => {
      const isPractice = forcePractice || credits < 5;
      const clampedBet = isPractice ? 0 : Math.floor(Math.min(credits, Math.max(5, stake)));
      if (!isPractice) {
        onCreditsDelta(-clampedBet);
        setSabaccPot((p) => p + Math.max(5, Math.floor(clampedBet * 0.2)));
      }
      setPracticeMode(isPractice);
      setActiveWager(clampedBet);
      setMainPot(clampedBet * 2);
      deckRef.current = buildShuffledDeck();
      const pStart = [drawFromDeck(), drawFromDeck()];
      const dStart = [drawFromDeck(), drawFromDeck()];
      setPlayerHand(pStart);
      setDealerHand(dStart);
      setRound(1);
      setPlayerStood(false);
      setDealerStood(false);
      setSwapMode(false);
      setShiftBanner(null);
      setResultBanner(null);
      setPhase('PLAYING');
      setOpponentQuip(pickQuip(QUIPS.deal));
      playSfx('chip');
      window.setTimeout(() => playSfx('card'), 90);
    },
    [credits, drawFromDeck, onCreditsDelta, playSfx, stake]
  );

  const handleDraw = useCallback(() => {
    if (phase !== 'PLAYING' || playerStood || cubesRolling || playerHand.length >= 5) return;
    setSwapMode(false);
    const nextHand = [...playerHand, drawFromDeck()];
    setPlayerHand(nextHand);
    setOpponentQuip(pickQuip(QUIPS.playerDraw));
    playSfx('card');
    runEndOfTurn(nextHand, false, dealerHand, dealerStood, round);
  }, [cubesRolling, dealerHand, dealerStood, drawFromDeck, phase, playSfx, playerHand, playerStood, round, runEndOfTurn]);

  const handleSwapCard = useCallback(
    (idx: number) => {
      if (phase !== 'PLAYING' || playerStood || cubesRolling || !swapMode) return;
      setSwapMode(false);
      const nextHand = playerHand.map((c, i) => (i === idx ? drawFromDeck() : c));
      setPlayerHand(nextHand);
      setShiftedIdx(idx);
      window.setTimeout(() => setShiftedIdx(null), 500);
      playSfx('card');
      runEndOfTurn(nextHand, false, dealerHand, dealerStood, round);
    },
    [cubesRolling, dealerHand, dealerStood, drawFromDeck, phase, playSfx, playerHand, playerStood, round, runEndOfTurn, swapMode]
  );

  const handleStand = useCallback(() => {
    if (phase !== 'PLAYING' || cubesRolling) return;
    setSwapMode(false);
    setPlayerStood(true);
    setOpponentQuip(pickQuip(QUIPS.playerStand));
    playSfx('stand');
    runEndOfTurn(playerHand, true, dealerHand, dealerStood, round);
  }, [cubesRolling, dealerHand, dealerStood, phase, playSfx, playerHand, round, runEndOfTurn]);

  const handleFold = useCallback(() => {
    if (phase !== 'PLAYING' || cubesRolling) return;
    setSwapMode(false);
    if (!practiceMode) setSabaccPot((p) => p + Math.floor(activeWager * 0.5));
    setPhase('RESULT');
    setStats((s) => ({ wins: s.wins, losses: s.losses + 1, streak: 0, sabaccs: s.sabaccs }));
    setResultBanner({
      kind: 'fold',
      title: 'HAND FOLDED',
      detail: practiceMode
        ? 'You tossed your practice hand.'
        : `Forfeited ${activeWager} CR. Half enters the Sabacc Pot.`,
    });
    playSfx('loss');
  }, [activeWager, cubesRolling, phase, playSfx, practiceMode]);

  // Instant keyboard shortcuts for AAA tabletop pacing
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'escape') {
        e.preventDefault();
        onLeave();
      } else if (phase === 'PLAYING') {
        if (k === 'd') handleDraw();
        else if (k === 's') handleStand();
        else if (k === 'w' && !playerStood) setSwapMode((m) => !m);
        else if (k === 'f') handleFold();
      } else if (k === 'enter' || k === ' ') {
        e.preventDefault();
        handleDeal(credits < 5);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [credits, handleDeal, handleDraw, handleFold, handleStand, onLeave, phase, playerStood]);

  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center bg-black/65 safe-modal-inset"
      role="dialog"
      aria-modal="true"
      aria-label="Sabacc Table"
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onClick={(e) => {
        if (e.target === e.currentTarget) onLeave();
      }}
    >
      {/* Brushed Brass & Obsidian Octagonal Casino Table Frame */}
      <div
        className="relative w-full max-w-[820px] max-h-full overflow-hidden rounded-2xl border-[3px] border-amber-500/85 bg-gradient-to-b from-[#0b1f18] via-[#091813] to-[#07110e] shadow-[0_0_65px_rgba(16,185,129,0.28)] text-amber-50 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Radial Tabletop Felt Spotlight */}
        <div
          className="pointer-events-none absolute inset-0 rounded-2xl opacity-60"
          style={{
            background:
              'radial-gradient(ellipse at 50% 42%, rgba(16,185,129,0.22) 0%, rgba(6,78,59,0.08) 48%, rgba(0,0,0,0.65) 100%)',
          }}
        />

        {/* Pinned Top Casino Table Header */}
        <div className="relative shrink-0 flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2 border-b border-amber-500/35 bg-black/55 rounded-t-2xl">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full border-2 flex items-center justify-center font-hud-mono font-black text-xs shrink-0 shadow-inner"
              style={{ borderColor: cfg.opponentAccent, color: cfg.opponentAccent, background: '#101815' }}
            >
              {cfg.opponentName.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-hud-mono uppercase tracking-[0.18em] text-emerald-300">
                  Krayt&apos;s Luck · {cfg.label}
                </span>
                {cfg.isHighRoller && (
                  <span className="px-1.5 py-0.5 bg-amber-600/85 text-[8px] font-hud-mono font-bold text-black rounded-sm">
                    HIGH ROLLER
                  </span>
                )}
              </div>
              <div className="text-xs sm:text-sm font-bold text-amber-100 truncate">
                {cfg.opponentName}{' '}
                <span className="text-[10px] font-normal text-amber-200/65 hidden sm:inline">· {cfg.opponentTitle}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <div className="text-right font-hud-mono leading-tight">
              <div className="text-[9px] text-amber-300/75 uppercase">Bankroll</div>
              <div className="text-xs sm:text-sm font-black text-amber-300">{credits} CR</div>
            </div>
            <div className="hidden sm:block text-right font-hud-mono leading-tight border-l border-emerald-800/70 pl-2.5">
              <div className="text-[9px] text-emerald-300/75 uppercase">Record</div>
              <div className="text-[11px] font-bold text-emerald-200">
                {stats.wins}W–{stats.losses}L {stats.streak >= 2 ? `· ${stats.streak}🔥` : ''}
              </div>
            </div>
            <button
              type="button"
              onClick={onLeave}
              className="min-h-[38px] px-3.5 py-1.5 bg-[#1b2722] hover:bg-emerald-900/70 border border-amber-500/60 rounded text-xs font-hud-mono font-bold text-amber-100 cursor-pointer"
            >
              Leave
            </button>
          </div>
        </div>

        {/* Scrollable Green Felt Arena */}
        <div
          className="relative modal-scroll flex-1 min-h-0 px-3 sm:px-6 py-2.5 sm:py-3 flex flex-col gap-2.5"
          {...scrollTouchProps}
        >
          {/* Opponent Dialogue Quip & Chance Cubes + Pots Row */}
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-2">
            {/* Opponent Hand Info */}
            <div className="bg-black/35 border border-emerald-700/45 rounded-lg px-3 py-1.5">
              <div className="text-[9px] font-hud-mono uppercase text-emerald-300/80">
                {cfg.opponentName} {dealerStood && phase === 'PLAYING' ? '· STANDING' : ''}
              </div>
              <div className="text-[11px] italic text-amber-100/90 truncate">&ldquo;{opponentQuip}&rdquo;</div>
            </div>

            {/* Center Pots & Animated Chance Cubes */}
            <div className="flex items-center justify-center gap-3 bg-black/50 border border-amber-500/50 rounded-full px-4 py-1.5 shadow-lg">
              <div className="text-center font-hud-mono">
                <div className="text-[8px] text-amber-300/80 uppercase">Main Pot</div>
                <div className="text-xs sm:text-sm font-black text-amber-300">
                  {practiceMode ? 'FREE' : `${mainPot} CR`}
                </div>
              </div>
              <div className="w-px h-6 bg-amber-500/35" />
              <div className="flex items-center gap-1" title="Chance Cubes (Doubles trigger Sabacc Shift)">
                {cubes.map((v, i) => (
                  <div
                    key={i}
                    className={`w-7 h-7 rounded border-2 border-amber-300/90 bg-gradient-to-br from-amber-200 to-amber-500 text-black font-hud-mono font-black text-xs flex items-center justify-center shadow ${
                      cubesRolling ? 'animate-spin' : ''
                    }`}
                  >
                    {v}
                  </div>
                ))}
              </div>
              <div className="w-px h-6 bg-amber-500/35" />
              <div className="text-center font-hud-mono">
                <div className="text-[8px] text-emerald-300/85 uppercase">Sabacc Pot</div>
                <div className="text-xs sm:text-sm font-black text-emerald-300">{sabaccPot} CR</div>
              </div>
            </div>

            {/* Round Pips */}
            <div className="flex items-center justify-center sm:justify-end gap-1.5 font-hud-mono text-[10px]">
              <span className="text-emerald-200/80 uppercase">Round</span>
              {[1, 2, 3].map((r) => (
                <div
                  key={r}
                  className={`w-6 h-6 rounded-full border flex items-center justify-center font-bold ${
                    phase === 'PLAYING' && r === round
                      ? 'bg-amber-400 border-amber-100 text-black shadow-[0_0_10px_rgba(251,191,36,0.7)]'
                      : r < round || phase === 'RESULT'
                      ? 'bg-emerald-700/80 border-emerald-300 text-emerald-50'
                      : 'bg-black/40 border-emerald-800/70 text-emerald-500'
                  }`}
                >
                  {r}
                </div>
              ))}
            </div>
          </div>

          {/* Shift Alert Banner */}
          {shiftBanner && (
            <div className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-amber-950/90 via-amber-700/75 to-amber-950/90 border border-amber-300 text-center text-[11px] font-hud-mono font-bold text-amber-100 tracking-wide shadow-lg animate-pulse">
              {shiftBanner}
            </div>
          )}

          {/* 3D First Person POV Sabacc Arena */}
          <div className="relative w-full h-[210px] sm:h-[340px] shrink-0 rounded-xl overflow-hidden border-2 border-emerald-500/70 shadow-[0_0_35px_rgba(16,185,129,0.25)] bg-[#070f0b]">
            <Sabacc3DScene
              phase={phase}
              round={round}
              playerHand={playerHand}
              dealerHand={dealerHand}
              swapMode={swapMode}
              selectedCardIdx={selectedCardIdx}
              onSelectCard={(idx) => {
                setSelectedCardIdx(idx);
                if (swapMode && phase === 'PLAYING' && !playerStood) {
                  handleSwapCard(idx);
                }
              }}
              cubes={cubes}
              cubesRolling={cubesRolling}
              lastOutcome={resultBanner?.kind ?? null}
              mainPot={mainPot}
              sabaccPot={sabaccPot}
              stake={activeWager}
              muted={muted}
            />
            <div className="absolute top-2.5 left-3 z-10 flex flex-wrap items-center gap-2 pointer-events-none">
              <div className="px-2.5 py-1 bg-black/85 border border-emerald-400/70 rounded text-[10px] font-hud-mono font-bold text-emerald-300 shadow">
                1ST PERSON POV · 3D FELT TABLE & DEALER
              </div>
              {swapMode && (
                <div className="px-2.5 py-1 bg-amber-500/95 border border-amber-200 rounded text-[10px] font-hud-mono font-bold text-black animate-pulse shadow">
                  CLICK ANY 3D CARD TO SWAP
                </div>
              )}
            </div>
          </div>

          {/* Center Result Overlay Banner (Showdown) */}
          {phase === 'RESULT' && resultBanner && (
            <div
              className={`rounded-xl border-2 px-4 py-2 text-center shadow-xl ${
                resultBanner.kind === 'sabacc'
                  ? 'bg-emerald-950/95 border-amber-300 text-amber-100'
                  : resultBanner.kind === 'win'
                  ? 'bg-emerald-950/90 border-emerald-400 text-emerald-100'
                  : resultBanner.kind === 'push'
                  ? 'bg-sky-950/90 border-sky-400 text-sky-100'
                  : 'bg-red-950/90 border-red-400 text-red-100'
              }`}
            >
              <div className="text-sm sm:text-base font-black tracking-wide">{resultBanner.title}</div>
              <div className="text-[11px] font-hud-mono opacity-90">{resultBanner.detail}</div>
            </div>
          )}

          {/* Player Cards Row */}
          <div className="flex flex-col items-center gap-1.5">
            <div className="flex items-center gap-2.5 text-[10px] font-hud-mono tracking-widest uppercase">
              <span className="text-amber-200">
                {swapMode ? 'SELECT A CARD TO SWAP' : 'YOUR HAND'}
              </span>
              {playerHand.length > 0 && (
                <span
                  className={`px-2 py-0.5 rounded font-black ${
                    playerTotal === 0
                      ? 'bg-emerald-500 text-black'
                      : Math.abs(playerTotal) <= 2
                      ? 'bg-amber-400/90 text-black'
                      : 'bg-black/60 border border-amber-500/50 text-amber-200'
                  }`}
                >
                  TOTAL: {playerTotal > 0 ? `+${playerTotal}` : playerTotal}
                  {playerTotal === 0 ? ' ★ SABACC' : ''}
                </span>
              )}
            </div>
            <div className="flex items-center justify-center flex-wrap gap-2 sm:gap-3 min-h-[100px] sm:min-h-[112px]">
              {playerHand.length > 0 ? (
                playerHand.map((card, i) => (
                  <SabaccCardView
                    key={card.id}
                    card={card}
                    selectable={swapMode && phase === 'PLAYING' && !playerStood}
                    highlighted={shiftedIdx === i}
                    delayMs={i * 60}
                    onClick={() => handleSwapCard(i)}
                  />
                ))
              ) : (
                <div className="text-xs font-hud-mono text-emerald-200/70 italic py-6">
                  Goal: get as close to <strong>0</strong> as possible. Exact <strong>0</strong> sweeps the Sabacc Pot!
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Pinned Bottom Tabletop Controls Deck */}
        <div className="relative shrink-0 px-3 sm:px-4 py-2.5 border-t border-amber-500/35 bg-black/65 rounded-b-2xl">
          {phase === 'PLAYING' ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={handleDraw}
                  disabled={playerStood || cubesRolling || playerHand.length >= 5}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-xs sm:text-sm font-bold text-white shadow cursor-pointer"
                >
                  Draw <span className="text-[10px] opacity-75 ml-1">[D]</span>
                </button>
                <button
                  onClick={() => setSwapMode((m) => !m)}
                  disabled={playerStood || cubesRolling}
                  className={`px-4 py-2 rounded-lg border text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-40 ${
                    swapMode
                      ? 'bg-amber-400 border-amber-100 text-black'
                      : 'bg-amber-800/85 hover:bg-amber-700 border-amber-400/70 text-amber-50'
                  }`}
                >
                  {swapMode ? 'Cancel Swap' : 'Swap'} <span className="text-[10px] opacity-75 ml-1">[W]</span>
                </button>
                <button
                  onClick={handleStand}
                  disabled={cubesRolling}
                  className="px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-600 disabled:opacity-40 text-xs sm:text-sm font-bold text-white shadow cursor-pointer"
                >
                  Stand <span className="text-[10px] opacity-75 ml-1">[S]</span>
                </button>
              </div>
              <button
                onClick={handleFold}
                disabled={cubesRolling}
                className="px-3.5 py-2 rounded-lg bg-red-950/90 hover:bg-red-900 border border-red-500/70 text-xs font-hud-mono font-bold text-red-200 cursor-pointer"
              >
                Fold [F]
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {cfg.presets.map((amt) => (
                  <button
                    key={amt}
                    onClick={() => setStake(amt)}
                    className={`px-2.5 py-1.5 rounded border text-xs font-hud-mono font-bold cursor-pointer ${
                      stake === amt
                        ? 'bg-amber-500 border-amber-100 text-black'
                        : 'bg-[#13221c] hover:bg-emerald-900/60 border-emerald-700/70 text-emerald-100'
                    }`}
                  >
                    {amt} CR
                  </button>
                ))}
                <button
                  onClick={() => setStake(Math.max(cfg.minStake, credits))}
                  disabled={credits < 5}
                  className="px-2.5 py-1.5 rounded bg-amber-900/85 hover:bg-amber-800 border border-amber-400/80 text-xs font-hud-mono font-bold text-amber-100 cursor-pointer disabled:opacity-40"
                >
                  ALL-IN
                </button>
              </div>
              <div className="flex items-center gap-2">
                {credits < 5 && (
                  <button
                    onClick={() => handleDeal(true)}
                    className="px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-600 text-xs sm:text-sm font-bold text-white cursor-pointer"
                  >
                    Free Practice Hand
                  </button>
                )}
                <button
                  disabled={credits < 5}
                  onClick={() => handleDeal(false)}
                  className="px-5 py-2 rounded-lg bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 disabled:opacity-40 text-xs sm:text-sm font-black text-white shadow-lg cursor-pointer disabled:cursor-not-allowed"
                >
                  {phase === 'RESULT' ? 'Deal Again' : 'Deal Sabacc'} (
                  {credits >= 5 ? `${Math.min(credits, Math.max(5, stake))} CR` : '0 CR'})
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
