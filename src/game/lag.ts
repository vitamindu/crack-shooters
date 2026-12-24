/**
 * 랙 보상(§J-4): 매 틱 몸 위치를 짧게 기록해 두고, 사격 판정 때 쏜 사람이 화면에서 보던 시각으로 상대 몸을 되돌린다.
 * 되돌리는 것은 판정용 몸 복사본뿐이다(실제 위치·벽·투척물은 그대로).
 */
import type { Body } from './dummies';

export const LAG_COMP = {
  /** 가장 멀리 되돌리는 시간(초, J4-2) */
  max: 0.25,
  /** 기록을 남기는 시간(초, J4-4) */
  keep: 0.3,
  /** 한 틱에 이만큼(m) 넘게 움직였으면 순간이동 */
  jump: 2,
} as const;

export interface LagFrame {
  t: number;
  bodies: Map<number, Body>;
}

/** 지금 시각의 몸들을 기록하고 오래된 기록을 지운다 */
export function recordFrame(hist: LagFrame[], t: number, fighters: readonly { id: number; p: Body }[]): void {
  const bodies = new Map<number, Body>();
  for (const f of fighters) bodies.set(f.id, { x: f.p.x, y: f.p.y, z: f.p.z, yaw: f.p.yaw, crouched: f.p.crouched, alive: f.p.alive });
  hist.push({ t, bodies });
  while (hist.length > 1 && hist[0]!.t < t - LAG_COMP.keep) hist.shift();
}

/** 되돌릴 시각: 본 시각을 [지금 - max, 지금]으로 자른다 */
export function rewindTime(now: number, viewTime: number | undefined): number {
  if (viewTime === undefined || !Number.isFinite(viewTime)) return now;
  return Math.max(now - LAG_COMP.max, Math.min(now, viewTime));
}

/**
 * id의 몸이 t에 어디 있었나(두 기록 사이면 사이값, 방향·앉기·생존은 앞 기록).
 * 기록이 없으면 null(지금 몸을 쓴다).
 */
export function bodyAt(hist: readonly LagFrame[], id: number, t: number): Body | null {
  if (hist.length === 0) return null;
  let i = hist.length - 1;
  while (i > 0 && hist[i]!.t > t) i--;
  const a = hist[i]!.bodies.get(id);
  if (!a) return null;
  const nb = hist[i + 1];
  const b = nb?.bodies.get(id);
  if (!nb || !b || hist[i]!.t >= t) return { ...a };
  // 순간이동한 틱: 사이를 훑지 않고 옮기기 전 자리
  if (Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) > LAG_COMP.jump) return { ...a };
  const k = (t - hist[i]!.t) / (nb.t - hist[i]!.t);
  return { ...a, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k };
}
