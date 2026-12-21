import { describe, expect, it } from 'vitest';
import { MatchRoom } from '../../../server/src/room';
import { LAG_COMP, bodyAt, recordFrame, rewindTime, type LagFrame } from '../../../src/game/lag';
import { encodeInput, type NetInput, type ServerMsg, type Snapshot } from '../../../src/net/protocol';

function idle(over: Partial<NetInput> = {}): NetInput {
  return {
    moveX: 0, moveY: 0, yaw: 0, pitch: 0, jump: false, crouch: false, fire: false, reload: false, switchWeapon: false,
    selectSlot: null, scope: false, throwHeld: false, selectThrow: null, bombHeld: false, pick: null,
    buy: null, sell: null, drop: false, dropBomb: false, pickup: false, ...over,
  };
}

/** 1대1: a가 바로 앞 4m의 b를 보고 있다 */
function duel() {
  const inbox = new Map<string, ServerMsg[]>();
  const r = new MatchRoom('tdm', [{ key: 'a0', name: '우리', team: 'us' }, { key: 'b0', name: '상대', team: 'them' }], 7, (key, msg) => {
    inbox.set(key, [...(inbox.get(key) ?? []), msg]);
  });
  r.start();
  const [a, b] = r.st.bots;
  r.st.phase = 'live';
  r.st.phaseLeft = 100;
  b!.p.x = a!.p.x;
  b!.p.y = a!.p.y;
  b!.p.z = a!.p.z - 4;
  const hits = () => (inbox.get('a0') ?? []).flatMap((m) => (m.t === 'snap' ? (m.s as Snapshot).events : [])).filter((e) => e.type === 'hit');
  const pitch = Math.atan2(1.2 - 1.62, 4);
  return { r, a: a!, b: b!, hits, pitch };
}

describe('랙 보상 기록 (§J-4)', () => {
  it('두 기록 사이는 사이값, 오래된 기록은 지운다', () => {
    const h: LagFrame[] = [];
    const body = { x: 0, y: 0, z: 0, yaw: 0, crouched: false, alive: true };
    recordFrame(h, 1, [{ id: 3, p: body }]);
    recordFrame(h, 1.1, [{ id: 3, p: { ...body, x: 1 } }]);
    expect(bodyAt(h, 3, 1.05)!.x).toBeCloseTo(0.5);
    expect(bodyAt(h, 3, 0.5)!.x).toBe(0);
    expect(bodyAt(h, 9, 1.05)).toBeNull();
    recordFrame(h, 2, [{ id: 3, p: body }]);
    expect(h.map((f) => f.t)).toEqual([2]);
  });

  it('되돌리는 시각은 최대 200ms', () => {
    expect(rewindTime(10, 9.9)).toBeCloseTo(9.9);
    expect(rewindTime(10, 9)).toBeCloseTo(10 - LAG_COMP.max);
    expect(rewindTime(10, 11)).toBe(10);
    expect(rewindTime(10, undefined)).toBe(10);
  });
});

describe('서버 랙 보상 판정 (§J-4)', () => {
  it('내 화면(0.1초 전)에서 앞에 있던 상대를 쏘면, 그 사이 옆으로 비켜났어도 맞는다', () => {
    const { r, b, hits, pitch } = duel();
    for (let i = 0; i < 3; i++) r.step();
    const seen = r.st.time;
    b.p.x += 2;
    for (let i = 0; i < 6; i++) r.step();
    r.input('a0', [encodeInput(1, idle({ fire: true, pitch, viewTime: seen }))]);
    r.step();
    r.step();
    expect(hits().some((e) => e.type === 'hit' && e.targetId === 2)).toBe(true);
    // 피해는 지금 몸에(데스매치 방어구 50이 먼저 받는다)
    expect(b.p.health + b.p.armor).toBeLessThan(150);
  });

  it('본 시각을 안 보내면 지금 위치로 판정한다(빗나감)', () => {
    const { r, b, hits, pitch } = duel();
    for (let i = 0; i < 3; i++) r.step();
    b.p.x += 2;
    for (let i = 0; i < 6; i++) r.step();
    r.input('a0', [encodeInput(1, idle({ fire: true, pitch }))]);
    r.step();
    r.step();
    expect(hits()).toEqual([]);
  });

  it('200ms보다 오래 전 화면이면 200ms까지만 되돌린다(이미 비켜난 뒤면 빗나감)', () => {
    const { r, b, hits, pitch } = duel();
    for (let i = 0; i < 3; i++) r.step();
    const seen = r.st.time;
    b.p.x += 2;
    for (let i = 0; i < 20; i++) r.step();
    r.input('a0', [encodeInput(1, idle({ fire: true, pitch, viewTime: seen }))]);
    r.step();
    r.step();
    expect(hits()).toEqual([]);
  });
});
