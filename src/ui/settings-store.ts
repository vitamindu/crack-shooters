/**
 * 설정 저장(§F-2 F2-1): 이 기기의 localStorage에만. 읽을 때 범위를 벗어난 값·모르는 값은 기본값으로 고친다.
 * 바꾸면 듣는 쪽(조작·HUD·그래픽·소리)에 바로 알린다.
 */
import { BUTTONS, type ButtonId } from '../data/controls';
import {
  CROSSHAIR_COLORS, DEFAULT_CROSSHAIR, ENEMY_OUTLINE_COLORS, DEFAULT_SETTINGS, RANGE,
  type ButtonPlace, type CrosshairSettings, type GraphicsQuality, type Settings,
} from '../data/settings';
import { DESIGN_HEIGHT, DESIGN_WIDTH } from '../config';

const STORE_KEY = 'cs.settings.v1';

const num = (v: unknown, r: { min: number; max: number }, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(r.min, Math.min(r.max, v)) : fallback;
const bool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);

function crosshairFrom(v: unknown): CrosshairSettings {
  const c = (v && typeof v === 'object' ? v : {}) as Partial<CrosshairSettings>;
  const d = DEFAULT_CROSSHAIR;
  return {
    color: CROSSHAIR_COLORS.some((x) => x.id === c.color) ? c.color! : d.color,
    length: Math.round(num(c.length, RANGE.length, d.length)),
    thickness: Math.round(num(c.thickness, RANGE.thickness, d.thickness)),
    gap: Math.round(num(c.gap, RANGE.gap, d.gap)),
    dot: bool(c.dot, d.dot),
    outline: bool(c.outline, d.outline),
    opacity: num(c.opacity, RANGE.opacity, d.opacity),
    dynamic: bool(c.dynamic, d.dynamic),
  };
}

/** 버튼이 화면 밖으로 나가지 않게 중심을 자른다 */
export function clampPlace(id: ButtonId, p: ButtonPlace): ButtonPlace {
  const scale = num(p.scale, RANGE.buttonScale, 1);
  const r = BUTTONS[id].r * scale;
  return {
    x: Math.max(r, Math.min(DESIGN_WIDTH - r, p.x)),
    y: Math.max(r, Math.min(DESIGN_HEIGHT - r, p.y)),
    scale,
  };
}

function buttonsFrom(v: unknown): Settings['buttons'] {
  const out: Settings['buttons'] = {};
  if (!v || typeof v !== 'object') return out;
  for (const id of Object.keys(BUTTONS) as ButtonId[]) {
    const p = (v as Record<string, Partial<ButtonPlace>>)[id];
    if (!p || typeof p.x !== 'number' || typeof p.y !== 'number' || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    out[id] = clampPlace(id, { x: p.x, y: p.y, scale: typeof p.scale === 'number' ? p.scale : 1 });
  }
  return out;
}

/** 저장된 값(무엇이든)을 올바른 설정으로 */
export function sanitize(raw: unknown): Settings {
  const v = (raw && typeof raw === 'object' ? raw : {}) as Partial<Settings>;
  const d = DEFAULT_SETTINGS;
  const graphics: GraphicsQuality = v.graphics === 'high' || v.graphics === 'low' || v.graphics === 'auto' ? v.graphics : d.graphics;
  return {
    input: v.input === 'touch' || v.input === 'pc' ? v.input : d.input,
    mouseSens: num(v.mouseSens, RANGE.mouseSens, d.mouseSens),
    sensX: num(v.sensX, RANGE.sens, d.sensX),
    sensY: num(v.sensY, RANGE.sens, d.sensY),
    scopeSens: num(v.scopeSens, RANGE.scopeSens, d.scopeSens),
    gyro: bool(v.gyro, d.gyro),
    gyroSens: num(v.gyroSens, RANGE.gyroSens, d.gyroSens),
    aimAssist: bool(v.aimAssist, d.aimAssist),
    crosshair: crosshairFrom(v.crosshair),
    graphics,
    enemyOutline: ENEMY_OUTLINE_COLORS.some((x) => x.id === v.enemyOutline) ? v.enemyOutline! : d.enemyOutline,
    showFps: bool(v.showFps, d.showFps),
    volume: Math.round(num(v.volume, RANGE.volume, d.volume)),
    buttons: buttonsFrom(v.buttons),
  };
}

export class SettingsStore {
  private current: Settings;
  private listeners: ((s: Settings) => void)[] = [];

  constructor(private readonly storage: Pick<Storage, 'getItem' | 'setItem'> | null = typeof localStorage === 'undefined' ? null : localStorage) {
    let raw: unknown = null;
    try {
      const text = this.storage?.getItem(STORE_KEY);
      raw = text ? JSON.parse(text) : null;
    } catch {
      raw = null;
    }
    this.current = sanitize(raw);
  }

  get value(): Settings {
    return this.current;
  }

  /** 일부만 바꾼다(조준선은 안쪽까지 합친다) */
  set(patch: Partial<Omit<Settings, 'crosshair'>> & { crosshair?: Partial<CrosshairSettings> }): void {
    const next = { ...this.current, ...patch, crosshair: { ...this.current.crosshair, ...(patch.crosshair ?? {}) } };
    this.current = sanitize(next);
    try {
      this.storage?.setItem(STORE_KEY, JSON.stringify(this.current));
    } catch {
      // 저장 공간이 없어도 이번 실행에는 적용한다
    }
    for (const f of this.listeners) f(this.current);
  }

  /** 듣기 시작하면서 지금 값을 한 번 알려 준다 */
  subscribe(f: (s: Settings) => void): void {
    this.listeners.push(f);
    f(this.current);
  }
}
