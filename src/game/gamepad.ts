export interface XboxGamepadInput {
  connected: boolean;
  name: string;
  moveX: number; // -1 left .. +1 right
  moveY: number; // -1 down/back .. +1 up/forward
  lookX: number; // -1 left .. +1 right
  lookY: number; // -1 down .. +1 up
  sprintHeld: boolean;
  fireHeld: boolean;
  justFired: boolean;
  justPressedA: boolean;
  justPressedB: boolean;
  justPressedX: boolean;
  justPressedY: boolean;
  justPressedLB: boolean;
  justPressedRB: boolean;
  justPressedLT: boolean;
  justPressedStart: boolean;
  justPressedSelect: boolean;
  justPressedR3: boolean;
  dpadDir: 'up' | 'down' | 'left' | 'right' | null;
}

export interface GamepadEdgeState {
  prevButtons: boolean[];
  prevDpadAtMs: number;
}

export function createGamepadEdgeState(): GamepadEdgeState {
  return {
    prevButtons: new Array(18).fill(false),
    prevDpadAtMs: 0,
  };
}

/**
 * Applies a smooth radial deadzone to a 2D analog stick vector so tiny stick
 * drift is eliminated while retaining fine slow-walk precision near center.
 */
export function applyRadialDeadzone(
  rawX: number,
  rawY: number,
  deadzone = 0.16
): { x: number; y: number } {
  const x = Number.isFinite(rawX) ? rawX : 0;
  const y = Number.isFinite(rawY) ? rawY : 0;
  const mag = Math.hypot(x, y);
  if (mag <= deadzone) return { x: 0, y: 0 };
  const clamped = Math.min(1, mag);
  const scaled = (clamped - deadzone) / Math.max(0.001, 1 - deadzone);
  const factor = scaled / mag;
  return {
    x: x * factor,
    y: y * factor,
  };
}

function readButtonPressed(gp: Gamepad, idx: number, threshold = 0.4): boolean {
  const b = gp.buttons[idx];
  if (!b) return false;
  return b.pressed || b.value >= threshold;
}

const EMPTY_INPUT: XboxGamepadInput = {
  connected: false,
  name: '',
  moveX: 0,
  moveY: 0,
  lookX: 0,
  lookY: 0,
  sprintHeld: false,
  fireHeld: false,
  justFired: false,
  justPressedA: false,
  justPressedB: false,
  justPressedX: false,
  justPressedY: false,
  justPressedLB: false,
  justPressedRB: false,
  justPressedLT: false,
  justPressedStart: false,
  justPressedSelect: false,
  justPressedR3: false,
  dpadDir: null,
};

let gamepadPolicyBlocked = false;

/**
 * Polls the first active standard-mapped Xbox / Retroid Pocket 5 controller
 * using W3C Gamepad API without heap churn.
 */
export function pollXboxGamepad(
  edge: GamepadEdgeState,
  nowMs = performance.now(),
  pads?: readonly (Gamepad | null)[] | null
): XboxGamepadInput {
  let list: readonly (Gamepad | null)[] | null = pads ?? null;
  if (!list && !gamepadPolicyBlocked) {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function') {
        list = navigator.getGamepads();
      }
    } catch {
      gamepadPolicyBlocked = true;
      list = null;
    }
  }

  let active: Gamepad | null = null;
  if (list) {
    for (let i = 0; i < list.length; i++) {
      const candidate = list[i];
      if (candidate && candidate.connected) {
        active = candidate;
        break;
      }
    }
  }

  if (!active) {
    for (let i = 0; i < edge.prevButtons.length; i++) edge.prevButtons[i] = false;
    return EMPTY_INPUT;
  }

  const left = applyRadialDeadzone(active.axes[0] ?? 0, active.axes[1] ?? 0, 0.16);
  const right = applyRadialDeadzone(active.axes[2] ?? 0, active.axes[3] ?? 0, 0.18);

  const cur: boolean[] = [];
  for (let i = 0; i < 16; i++) {
    cur[i] = readButtonPressed(active, i, i === 6 || i === 7 ? 0.35 : 0.45);
  }

  const rising = (idx: number) => Boolean(cur[idx] && !edge.prevButtons[idx]);

  // Support both D-pad buttons (12..15) and left-stick edge flick inside menus
  let dpadDir: XboxGamepadInput['dpadDir'] = null;
  if (rising(12)) dpadDir = 'up';
  else if (rising(13)) dpadDir = 'down';
  else if (rising(14)) dpadDir = 'left';
  else if (rising(15)) dpadDir = 'right';
  else if (nowMs - edge.prevDpadAtMs > 210) {
    if (left.y < -0.72) {
      dpadDir = 'up';
      edge.prevDpadAtMs = nowMs;
    } else if (left.y > 0.72) {
      dpadDir = 'down';
      edge.prevDpadAtMs = nowMs;
    } else if (left.x < -0.72) {
      dpadDir = 'left';
      edge.prevDpadAtMs = nowMs;
    } else if (left.x > 0.72) {
      dpadDir = 'right';
      edge.prevDpadAtMs = nowMs;
    }
  }

  const justFired = rising(7);
  const justPressedA = rising(0);
  const justPressedB = rising(1);
  const justPressedX = rising(2);
  const justPressedY = rising(3);
  const justPressedLB = rising(4);
  const justPressedRB = rising(5);
  const justPressedLT = rising(6);
  const justPressedStart = rising(9);
  const justPressedSelect = rising(8);
  const justPressedR3 = rising(11);

  for (let i = 0; i < 16; i++) {
    edge.prevButtons[i] = cur[i];
  }

  const moveMag = Math.hypot(left.x, left.y);

  return {
    connected: true,
    name: active.id || 'Xbox Controller',
    moveX: left.x,
    moveY: -left.y, // Gamepad Y axis up is -1; convert to +1 forward
    lookX: right.x,
    lookY: right.y,
    sprintHeld: Boolean(cur[10] || cur[5] || moveMag > 0.86),
    fireHeld: Boolean(cur[7]),
    justFired,
    justPressedA,
    justPressedB,
    justPressedX,
    justPressedY,
    justPressedLB,
    justPressedRB,
    justPressedLT,
    justPressedStart,
    justPressedSelect,
    justPressedR3,
    dpadDir,
  };
}

/**
 * Moves focus between visible interactive elements inside an open dialog/title overlay
 * when the player taps D-pad / analog stick on Retroid Pocket 5 or Xbox controllers.
 */
export function moveFocusInActiveOverlay(dir: 'up' | 'down' | 'left' | 'right') {
  if (typeof document === 'undefined') return;
  const dialog =
    document.querySelector<HTMLElement>('[role="dialog"]') ??
    document.querySelector<HTMLElement>('[data-gamepad-overlay="true"]');
  if (!dialog) return;

  const candidates = Array.from(
    dialog.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), a[href]'
    )
  ).filter((el) => {
    const style = window.getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden' && el.offsetParent !== null;
  });
  if (candidates.length === 0) return;

  const activeEl = document.activeElement as HTMLElement | null;
  const idx = activeEl ? candidates.indexOf(activeEl) : -1;
  const step = dir === 'down' || dir === 'right' ? 1 : -1;
  const nextIdx =
    idx === -1
      ? step > 0
        ? 0
        : candidates.length - 1
      : (idx + step + candidates.length) % candidates.length;
  const target = candidates[nextIdx];
  target.focus({ preventScroll: false });
  target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
