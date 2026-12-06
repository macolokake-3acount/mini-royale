export type InputMode = 'keyboard' | 'touch' | 'gamepad';
export type InputPreference = 'auto' | InputMode;
export type GamepadLayout = 'switch' | 'xbox';

export type PadButton =
  | 'b'
  | 'a'
  | 'y'
  | 'x'
  | 'l'
  | 'r'
  | 'zl'
  | 'zr'
  | 'minus'
  | 'plus'
  | 'l3'
  | 'r3'
  | 'dUp'
  | 'dDown'
  | 'dLeft'
  | 'dRight';

const ALL_BUTTONS: PadButton[] = [
  'b',
  'a',
  'y',
  'x',
  'l',
  'r',
  'zl',
  'zr',
  'minus',
  'plus',
  'l3',
  'r3',
  'dUp',
  'dDown',
  'dLeft',
  'dRight',
];

function applyDeadzone(val: number, dz = 0.16): number {
  if (Math.abs(val) <= dz) return 0;
  const sign = Math.sign(val);
  return (sign * (Math.abs(val) - dz)) / (1 - dz);
}

function isNintendoRawPad(gp: Gamepad): boolean {
  if (gp.mapping === 'standard') return false;
  return /nintendo|pro controller|joy-con|057e/i.test(gp.id || '');
}

function readStandardRawState(gp: Gamepad, layout: GamepadLayout): Record<PadButton, boolean> {
  const btn = (idx: number) => {
    const b = gp.buttons[idx];
    return Boolean(b && (b.pressed || b.value > 0.35));
  };

  // Standard Gamepad API indices:
  // 0: Bottom, 1: Right, 2: Left, 3: Top
  // Switch Pro labels: Bottom=B, Right=A, Left=Y, Top=X
  // Xbox labels (if user selects label-matching override): Bottom=A, Right=B, Left=X, Top=Y
  const bBtn = layout === 'switch' ? btn(0) : btn(1);
  const aBtn = layout === 'switch' ? btn(1) : btn(0);
  const yBtn = layout === 'switch' ? btn(2) : btn(3);
  const xBtn = layout === 'switch' ? btn(3) : btn(2);

  return {
    b: bBtn,
    a: aBtn,
    y: yBtn,
    x: xBtn,
    l: btn(4),
    r: btn(5),
    zl: btn(6),
    zr: btn(7),
    minus: btn(8),
    plus: btn(9),
    l3: btn(10),
    r3: btn(11),
    dUp: btn(12),
    dDown: btn(13),
    dLeft: btn(14),
    dRight: btn(15),
  };
}

function readNintendoRawFallback(gp: Gamepad, layout: GamepadLayout): Record<PadButton, boolean> {
  const btn = (idx: number) => Boolean(gp.buttons[idx]?.pressed || (gp.buttons[idx]?.value ?? 0) > 0.35);
  // Raw Switch Pro HID mapping fallback: 0=Y, 1=B, 2=A, 3=X, 4=L, 5=R, 6=ZL, 7=ZR, 8=-, 9=+, 10=L3, 11=R3
  const bRaw = btn(1);
  const aRaw = btn(2);
  const yRaw = btn(0);
  const xRaw = btn(3);

  // Hat switch on axes[9] in raw HID (-1 up, -0.43 right, +0.14 down, +0.71 left)
  let dUp = btn(12);
  let dDown = btn(13);
  let dLeft = btn(14);
  let dRight = btn(15);
  const hat = gp.axes[9];
  if (typeof hat === 'number' && Math.abs(hat) <= 1.05 && gp.buttons.length <= 14) {
    if (hat < -0.75) dUp = true;
    else if (hat >= -0.75 && hat < -0.15) {
      if (hat < -0.5) dUp = true;
      dRight = true;
    } else if (hat >= -0.15 && hat < 0.45) {
      if (hat < 0.0) dRight = true;
      dDown = true;
    } else if (hat >= 0.45 && hat < 0.95) {
      if (hat < 0.6) dDown = true;
      dLeft = true;
    } else if (hat >= 0.95) {
      dLeft = true;
      dUp = true;
    }
  }

  return {
    b: layout === 'switch' ? bRaw : aRaw,
    a: layout === 'switch' ? aRaw : bRaw,
    y: layout === 'switch' ? yRaw : xRaw,
    x: layout === 'switch' ? xRaw : yRaw,
    l: btn(4),
    r: btn(5),
    zl: btn(6),
    zr: btn(7),
    minus: btn(8),
    plus: btn(9),
    l3: btn(10),
    r3: btn(11),
    dUp,
    dDown,
    dLeft,
    dRight,
  };
}

export class InputManager {
  mode: InputMode = 'keyboard';
  preference: InputPreference = 'auto';
  layout: GamepadLayout = 'switch';
  connectedPadName = '';
  lx = 0;
  ly = 0;
  rx = 0;
  ry = 0;
  sprintLatched = false;

  private prevDown: Record<PadButton, boolean> = Object.fromEntries(ALL_BUTTONS.map((b) => [b, false])) as Record<PadButton, boolean>;
  private currDown: Record<PadButton, boolean> = Object.fromEntries(ALL_BUTTONS.map((b) => [b, false])) as Record<PadButton, boolean>;
  private holdMs: Record<PadButton, number> = Object.fromEntries(ALL_BUTTONS.map((b) => [b, 0])) as Record<PadButton, number>;
  private holdFired: Record<PadButton, boolean> = Object.fromEntries(ALL_BUTTONS.map((b) => [b, false])) as Record<PadButton, boolean>;
  private releasedHoldConsumed: Record<PadButton, boolean> = Object.fromEntries(ALL_BUTTONS.map((b) => [b, false])) as Record<PadButton, boolean>;

  private lastTouchTime = 0;
  private onModeChange?: (mode: InputMode) => void;
  private cleanups: Array<() => void> = [];

  constructor(onModeChange?: (mode: InputMode) => void) {
    this.onModeChange = onModeChange;
    try {
      const savedPref = localStorage.getItem('mr_input_pref') as InputPreference | null;
      if (savedPref === 'auto' || savedPref === 'keyboard' || savedPref === 'touch' || savedPref === 'gamepad') {
        this.preference = savedPref;
      }
      const savedLayout = localStorage.getItem('mr_pad_layout') as GamepadLayout | null;
      if (savedLayout === 'switch' || savedLayout === 'xbox') {
        this.layout = savedLayout;
      }
    } catch {
      // ignore storage restrictions
    }

    this.mode = this.detectInitialMode();
    this.syncBodyClasses();
    this.bindEvents();
  }

  private detectInitialMode(): InputMode {
    if (this.preference !== 'auto') return this.preference;
    const pads = this.getActiveGamepads();
    if (pads.length > 0) {
      this.connectedPadName = pads[0].id || 'Mando';
      return 'gamepad';
    }
    const hasTouch =
      typeof window !== 'undefined' &&
      (('ontouchstart' in window) || navigator.maxTouchPoints > 0) &&
      (window.matchMedia?.('(pointer: coarse)')?.matches || window.innerWidth <= 1024);
    return hasTouch ? 'touch' : 'keyboard';
  }

  private getActiveGamepads(): Gamepad[] {
    try {
      const list = navigator.getGamepads ? Array.from(navigator.getGamepads()) : [];
      return list.filter((g): g is Gamepad => Boolean(g && g.connected));
    } catch {
      return [];
    }
  }

  private setMode(next: InputMode) {
    if (this.preference !== 'auto') next = this.preference;
    if (this.mode === next) return;
    this.mode = next;
    this.syncBodyClasses();
    this.onModeChange?.(next);
  }

  setPreference(pref: InputPreference) {
    this.preference = pref;
    try {
      localStorage.setItem('mr_input_pref', pref);
    } catch {
      // ignore
    }
    const target = pref === 'auto' ? this.detectInitialMode() : pref;
    if (this.mode !== target) {
      this.mode = target;
      this.syncBodyClasses();
      this.onModeChange?.(target);
    } else {
      this.syncBodyClasses();
    }
  }

  setLayout(layout: GamepadLayout) {
    this.layout = layout;
    try {
      localStorage.setItem('mr_pad_layout', layout);
    } catch {
      // ignore
    }
  }

  syncBodyClasses() {
    if (typeof document === 'undefined') return;
    document.body.classList.remove('input-keyboard', 'input-touch', 'input-gamepad');
    document.body.classList.add(`input-${this.mode}`);
  }

  private bindEvents() {
    const add = (target: EventTarget, ev: string, fn: EventListenerOrEventListenerObject, opt?: AddEventListenerOptions | boolean) => {
      target.addEventListener(ev, fn, opt);
      this.cleanups.push(() => target.removeEventListener(ev, fn, opt));
    };

    add(
      window,
      'touchstart',
      () => {
        this.lastTouchTime = performance.now();
        if (this.preference === 'auto') this.setMode('touch');
      },
      { passive: true, capture: true },
    );

    add(
      window,
      'touchend',
      () => {
        this.lastTouchTime = performance.now();
      },
      { passive: true, capture: true },
    );

    add(
      window,
      'pointerdown',
      (ev) => {
        const pe = ev as PointerEvent;
        if (pe.pointerType === 'touch') {
          this.lastTouchTime = performance.now();
          if (this.preference === 'auto') this.setMode('touch');
        } else if (pe.pointerType === 'mouse' && performance.now() - this.lastTouchTime > 650) {
          if (this.preference === 'auto') this.setMode('keyboard');
        }
      },
      { passive: true, capture: true },
    );

    add(
      window,
      'keydown',
      () => {
        if (this.preference === 'auto') this.setMode('keyboard');
      },
      { passive: true, capture: true },
    );

    add(
      window,
      'mousemove',
      (ev) => {
        const me = ev as MouseEvent;
        if (performance.now() - this.lastTouchTime < 650) return;
        if (Math.abs(me.movementX) + Math.abs(me.movementY) > 2 && this.preference === 'auto') {
          this.setMode('keyboard');
        }
      },
      { passive: true },
    );

    add(window, 'gamepadconnected', (ev) => {
      const ge = ev as GamepadEvent;
      this.connectedPadName = ge.gamepad?.id || 'Mando';
      if (this.preference === 'auto') this.setMode('gamepad');
    });

    add(window, 'gamepaddisconnected', () => {
      const remaining = this.getActiveGamepads();
      if (remaining.length === 0) {
        this.connectedPadName = '';
        if (this.preference === 'auto') {
          const coarse = window.matchMedia?.('(pointer: coarse)')?.matches;
          this.setMode(coarse ? 'touch' : 'keyboard');
        }
      } else {
        this.connectedPadName = remaining[0].id || 'Mando';
      }
    });
  }

  poll(dt: number) {
    const dtMs = Math.max(0, dt * 1000);
    for (const b of ALL_BUTTONS) {
      this.prevDown[b] = this.currDown[b];
      this.releasedHoldConsumed[b] = false;
    }

    const pads = this.getActiveGamepads();
    if (pads.length === 0) {
      this.lx = 0;
      this.ly = 0;
      this.rx = 0;
      this.ry = 0;
      for (const b of ALL_BUTTONS) {
        this.currDown[b] = false;
        this.holdMs[b] = 0;
        this.holdFired[b] = false;
      }
      return;
    }

    const gp = pads[0];
    this.connectedPadName = gp.id || 'Mando';
    const rawLx = applyDeadzone(gp.axes[0] ?? 0, 0.16);
    const rawLy = applyDeadzone(gp.axes[1] ?? 0, 0.16);
    const rawRx = applyDeadzone(gp.axes[2] ?? 0, 0.15);
    const rawRy = applyDeadzone(gp.axes[3] ?? 0, 0.15);

    const nextState = isNintendoRawPad(gp)
      ? readNintendoRawFallback(gp, this.layout)
      : readStandardRawState(gp, this.layout);

    const anyStick = Math.abs(rawLx) > 0.12 || Math.abs(rawLy) > 0.12 || Math.abs(rawRx) > 0.12 || Math.abs(rawRy) > 0.12;
    const anyBtn = ALL_BUTTONS.some((b) => nextState[b]);

    if ((anyStick || anyBtn) && this.preference === 'auto' && this.mode !== 'gamepad') {
      this.setMode('gamepad');
    }

    this.lx = rawLx;
    this.ly = rawLy;
    this.rx = rawRx;
    this.ry = rawRy;

    for (const b of ALL_BUTTONS) {
      const down = nextState[b];
      if (!down && this.prevDown[b] && this.holdFired[b]) {
        this.releasedHoldConsumed[b] = true;
      }
      this.currDown[b] = down;
      if (down) {
        this.holdMs[b] += dtMs;
      } else {
        this.holdMs[b] = 0;
        this.holdFired[b] = false;
      }
    }

    if (Math.hypot(this.lx, this.ly) < 0.18) {
      this.sprintLatched = false;
    } else if (this.justPressed('l3')) {
      this.sprintLatched = !this.sprintLatched;
    }
  }

  isDown(b: PadButton): boolean {
    return this.currDown[b];
  }

  justPressed(b: PadButton): boolean {
    return this.currDown[b] && !this.prevDown[b];
  }

  justReleased(b: PadButton): boolean {
    return !this.currDown[b] && this.prevDown[b];
  }

  justReleasedTap(b: PadButton): boolean {
    return this.justReleased(b) && !this.releasedHoldConsumed[b] && !this.holdFired[b];
  }

  consumeHold(b: PadButton) {
    this.holdFired[b] = true;
  }

  heldPastOnce(b: PadButton, thresholdMs: number): boolean {
    if (this.currDown[b] && !this.holdFired[b] && this.holdMs[b] >= thresholdMs) {
      this.holdFired[b] = true;
      return true;
    }
    return false;
  }

  dispose() {
    this.cleanups.forEach((fn) => fn());
    this.cleanups = [];
  }
}
