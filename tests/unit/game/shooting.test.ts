import { describe, expect, it } from 'vitest';
import { THROW } from '../../../src/data/throwables';
import { createDummy, rayHitbox } from '../../../src/game/dummies';
import { box, type MapData } from '../../../src/game/map';
import { createPractice, resolveFire, stepPractice, traceRay, type GameEvent, type PracticeInput } from '../../../src/game/practice';
import { WEAPONS, damageAt, type WeaponId } from '../../../src/data/weapons';
import { createRng } from '../../../src/game/rng';
import { grenadeDamage, flashDuration, launch, moveProjectile } from '../../../src/game/throwables';
import { emptyCombatInput, giveWeapon } from '../../../src/game/weapons';
import { emptyInput } from '../../../src/game/player';
import { DT, FLOOR } from './helpers';

/** 허수아비가 -Z 10m에 서 있는 작은 맵 */
function rangeMap(extra: MapData['boxes'] = [], dummies: MapData['dummies'] = [{ pos: [0, 0, -10], yaw: 0 }]): MapData {
  return { id: 't', name: 't', boxes: [FLOOR, ...extra], ladders: [], spawns: [{ pos: [0, 0, 0], yaw: 0 }], dummies };
}

function step(map: MapData, st: ReturnType<typeof createPractice>, seconds: number, input: Partial<PracticeInput> = {}): GameEvent[] {
  const world = { boxes: map.boxes, ladders: map.ladders };
  const out: GameEvent[] = [];
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) out.push(...stepPractice(world, st, { ...emptyInput(), ...emptyCombatInput(), yaw: st.player.yaw, pitch: st.player.pitch, ...input }, DT));
  return out;
}

/** 눈높이에서 허수아비 머리·몸·다리를 겨누는 pitch */
function pitchTo(height: number, dist: number): number {
  return Math.atan2(height - 1.62, dist);
}

describe('히트박스 (E1-10)', () => {
  it('머리·몸·다리를 구분한다', () => {
    const at = (y: number) => rayHitbox(0, 0, -10, 0, false, 0, y, 0, 0, 0, -1, 100)?.zone;
    expect(at(1.58)).toBe('head');
    expect(at(1.2)).toBe('body');
    expect(at(0.5)).toBe('leg');
    expect(at(1.9)).toBeUndefined();
  });

  it('앉으면 머리 높이가 낮아진다', () => {
    expect(rayHitbox(0, 0, -10, 0, true, 0, 1.58, 0, 0, 0, -1, 100)).toBeNull();
    expect(rayHitbox(0, 0, -10, 0, true, 0, 1.58 * (1.3 / 1.8), 0, 0, 0, -1, 100)?.zone).toBe('head');
  });
});

describe('사격 판정', () => {
  it('랜서 첫 발 머리 → 한 방(132 이상)', () => {
    const map = rangeMap();
    const st = createPractice(map);
    st.player.pitch = pitchTo(1.58, 10);
    const ev = step(map, st, 1, { fire: true, pitch: st.player.pitch });
    const hit = ev.find((e) => e.type === 'hit');
    expect(hit).toMatchObject({ zone: 'head', killed: true });
    expect(st.dummies[0]!.alive).toBe(false);
  });

  it('두꺼운 벽 뒤 허수아비는 맞지 않는다', () => {
    const map = rangeMap([box(-2, 0, -5.2, 2, 3, -5, 'wall')]);
    const st = createPractice(map);
    st.player.pitch = pitchTo(1.2, 10);
    const ev = step(map, st, 0.05, { fire: true, pitch: st.player.pitch });
    expect(ev.some((e) => e.type === 'hit')).toBe(false);
  });

  it('얇은 벽 관통 피해: 소총·저격 80%, 나머지 50% (E1-14)', () => {
    const map = rangeMap([box(-2, 0, -5.1, 2, 3, -5, 'plank', true)], []);
    const world = { boxes: map.boxes, ladders: [] };
    const d = createDummy(1, { pos: [0, 0, -10], yaw: 0 });
    for (const [weapon, mul] of [['lancer', 0.8], ['viper', 0.8], ['falcon', 0.8], ['longshot', 0.8], ['spark', 0.5], ['buzz', 0.5]] as const) {
      const { hits, pellets } = resolveFire(world, createRng(1), [d], 0, 1.3, 0, { weapon, yaw: 0, pitch: 0, spread: 0 });
      expect(hits[0]).toMatchObject({ penetrated: true, damage: Math.round(damageAt(WEAPONS[weapon], -hits[0]!.point[2], hits[0]!.zone) * mul) });
      expect(pellets[0]!.holes.length).toBe(1);
    }
  });

  it('샷건은 산탄 9발 피해를 합쳐 한 번에 알린다', () => {
    const map = rangeMap([], [{ pos: [0, 0, -3], yaw: 0 }]);
    const st = createPractice(map);
    giveWeapon(st.loadout, 'breacher');
    step(map, st, 1);
    st.player.pitch = pitchTo(1.2, 3);
    const ev = step(map, st, 0.05, { fire: true, pitch: st.player.pitch });
    const shot = ev.find((e) => e.type === 'shot');
    if (shot?.type !== 'shot') throw new Error();
    expect(shot.pellets.length).toBe(9);
    expect(ev.filter((e) => e.type === 'hit').length).toBe(1);
  });

  it('칼은 2.4m 안에서만 맞는다', () => {
    const near = rangeMap([], [{ pos: [0, 0, -2.0], yaw: 0 }]);
    const st = createPractice(near);
    giveWeapon(st.loadout, 'knife');
    step(near, st, 0.5);
    st.player.pitch = pitchTo(1.2, 2.0);
    const ev = step(near, st, 0.05, { fire: true, pitch: st.player.pitch });
    expect(ev.find((e) => e.type === 'hit')).toMatchObject({ damage: 50 });

    const far = rangeMap([], [{ pos: [0, 0, -3], yaw: 0 }]);
    const st2 = createPractice(far);
    giveWeapon(st2.loadout, 'knife');
    step(far, st2, 0.5);
    expect(step(far, st2, 0.05, { fire: true }).some((e) => e.type === 'hit')).toBe(false);
  });

  it('칼은 조준선이 조금 빗나가도(원뿔 안) 맞고, 크게 빗나가면 안 맞는다', () => {
    const map = rangeMap([], [{ pos: [0, 0, -1.5], yaw: 0 }]);
    const st = createPractice(map);
    giveWeapon(st.loadout, 'knife');
    step(map, st, 0.5);
    // 몸통 옆 0.35m(몸 반폭 0.24 바깥)를 겨눈다 → 가운데 줄은 빗나가고 둘레 줄이 맞는다
    const yawOff = Math.atan2(0.35, 1.5);
    const ev = step(map, st, 0.05, { fire: true, yaw: yawOff, pitch: pitchTo(1.2, 1.5) });
    expect(ev.some((e) => e.type === 'hit')).toBe(true);

    const st2 = createPractice(map);
    giveWeapon(st2.loadout, 'knife');
    step(map, st2, 0.5);
    const ev2 = step(map, st2, 0.05, { fire: true, yaw: Math.atan2(1.2, 1.5), pitch: pitchTo(1.2, 1.5) });
    expect(ev2.some((e) => e.type === 'hit')).toBe(false);
  });

  it('칼은 벽 너머 대상을 맞히지 않는다', () => {
    const map = rangeMap([box(-2, 0, -1.05, 2, 3, -1.0, 'plank', true)], [{ pos: [0, 0, -1.6], yaw: 0 }]);
    const st = createPractice(map);
    giveWeapon(st.loadout, 'knife');
    step(map, st, 0.5);
    const ev = step(map, st, 0.05, { fire: true, pitch: pitchTo(1.2, 1.6) });
    expect(ev.some((e) => e.type === 'hit')).toBe(false);
  });

  it('같은 시드·입력이면 같은 탄착(결정성)', () => {
    const map = rangeMap();
    const sim = () => {
      const st = createPractice(map, 7);
      st.player.gait = 'run';
      const ev = step(map, st, 1.5, { fire: true, moveX: 1 });
      return ev.filter((e) => e.type === 'shot').map((e) => (e.type === 'shot' ? e.pellets[0]!.end : null));
    };
    expect(sim()).toEqual(sim());
  });

  it('허수아비는 죽고 3초 뒤 부활한다 (E1-11)', () => {
    const map = rangeMap();
    const st = createPractice(map);
    st.player.pitch = pitchTo(1.58, 10);
    step(map, st, 0.05, { fire: true, pitch: st.player.pitch });
    expect(st.dummies[0]!.alive).toBe(false);
    const ev = step(map, st, 3.1);
    expect(ev.some((e) => e.type === 'dummyRespawn')).toBe(true);
    expect(st.dummies[0]).toMatchObject({ alive: true, health: 100 });
  });

  it('움직이는 허수아비는 범위 안에서 왕복한다', () => {
    const d = createDummy(0, { pos: [0, 0, 0], yaw: 0, move: { axis: 'x', min: -2, max: 2 } });
    const map = rangeMap([], [d.spawn]);
    const st = createPractice(map);
    let minX = 0;
    let maxX = 0;
    for (let i = 0; i < 600; i++) {
      step(map, st, DT);
      minX = Math.min(minX, st.dummies[0]!.x);
      maxX = Math.max(maxX, st.dummies[0]!.x);
    }
    expect(minX).toBeCloseTo(-2, 5);
    expect(maxX).toBeCloseTo(2, 5);
  });

  it('traceRay: 허공이면 사거리 끝까지', () => {
    const map = rangeMap([], []);
    const tr = traceRay({ boxes: map.boxes, ladders: [] }, [], 0, 1.6, 0, 0, 0, -1, 50);
    expect(tr.t).toBe(50);
    expect(tr.target).toBeNull();
  });

  it('resolveFire: 몸에 맞은 탄에는 부위를 적고, 허공 탄에는 적지 않는다(§H1-1 피격 입자)', () => {
    const map = rangeMap([], []);
    const world = { boxes: map.boxes, ladders: [] };
    const d = createDummy(1, { pos: [0, 0, -6], yaw: 0 });
    const hit = resolveFire(world, createRng(1), [d], 0, 1.3, 0, { weapon: 'lancer', yaw: 0, pitch: 0, spread: 0 });
    expect(hit.hits.length).toBe(1);
    expect(hit.pellets[0]!.flesh).toEqual([{ point: hit.hits[0]!.point, zone: hit.hits[0]!.zone }]);
    const miss = resolveFire(world, createRng(1), [d], 0, 1.3, 0, { weapon: 'lancer', yaw: Math.PI, pitch: 0, spread: 0 });
    expect(miss.hits.length).toBe(0);
    expect(miss.pellets[0]!.flesh).toBeUndefined();
  });

  it('총알은 사람을 관통한다: 소총·저격 80%, 나머지 50%, 지날 때마다 곱한다 (E1-14)', () => {
    const map = rangeMap([], []);
    const world = { boxes: map.boxes, ladders: [] };
    const line = [-9, -3, -6].map((z, i) => createDummy(i, { pos: [0, 0, z], yaw: 0 }));
    const fire = (weapon: WeaponId) => resolveFire(world, createRng(1), line, 0, 1.3, 0, { weapon, yaw: 0, pitch: 0, spread: 0 }).hits;
    for (const [weapon, mul] of [['viper', 0.8], ['lancer', 0.8], ['falcon', 0.8], ['longshot', 0.8], ['spark', 0.5], ['buzz', 0.5], ['hammer', 0.5]] as const) {
      const hits = fire(weapon);
      expect(hits.map((h) => h.body.id)).toEqual([1, 2, 0]); // 가까운 순서
      expect(hits.map((h) => h.penetrated)).toEqual([false, true, true]);
      hits.forEach((h, i) => {
        const base = damageAt(WEAPONS[weapon], -h.point[2], h.zone);
        expect(Math.abs(h.damage - base * mul ** i)).toBeLessThanOrEqual(0.5);
      });
    }
  });

  it('산탄은 맞은 알이 모두 관통일 때만 관통으로 친다', () => {
    const map = rangeMap([], []);
    const world = { boxes: map.boxes, ladders: [] };
    const front = createDummy(1, { pos: [0, 0, -3], yaw: 0 });
    const beside = createDummy(2, { pos: [0.35, 0, -4], yaw: 0 });
    const { hits } = resolveFire(world, createRng(3), [front, beside], 0, 1.3, 0, { weapon: 'scatter', yaw: 0, pitch: 0, spread: 8 });
    expect(hits.find((h) => h.body === front)!.penetrated).toBe(false);
    expect(hits.find((h) => h.body === beside)!.penetrated).toBe(false);
  });
});

describe('투척물 (E1-15)', () => {
  it('바닥에서 튕기고 바닥 아래로 떨어지지 않는다', () => {
    const p = launch(1, 'grenade', 0, 1.6, 0, 0, 0, 0, 0);
    let minY = Infinity;
    let bounces = 0;
    for (let i = 0; i < 300; i++) {
      if (moveProjectile([FLOOR], p, DT)) bounces++;
      minY = Math.min(minY, p.y);
    }
    expect(bounces).toBeGreaterThan(0);
    expect(minY).toBeGreaterThanOrEqual(THROW.radius - 1e-6);
    expect(Math.hypot(p.vx, p.vz)).toBeLessThan(0.5);
  });

  it('벽에 맞으면 되돌아온다', () => {
    const wall = box(-5, 0, -3, 5, 5, -2.8, 'wall');
    const p = launch(1, 'grenade', 0, 1.6, 0, 0, 0, 0, 0);
    for (let i = 0; i < 120; i++) moveProjectile([FLOOR, wall], p, DT);
    expect(p.z).toBeGreaterThan(-2.8);
  });

  it('수류탄 피해: 가까울수록 크고 8m 밖은 0, 벽 뒤는 0', () => {
    expect(grenadeDamage([FLOOR], 0, 0.1, 0, 0, 0.9, 0)).toBeGreaterThan(80);
    expect(grenadeDamage([FLOOR], 0, 0.1, 0, 4, 0.1, 0)).toBe(50);
    expect(grenadeDamage([FLOOR], 0, 0.1, 0, 8.1, 0.9, 0)).toBe(0);
    const wall = box(1, 0, -2, 1.2, 3, 2, 'wall');
    expect(grenadeDamage([FLOOR, wall], 0, 0.1, 0, 2, 0.9, 0)).toBe(0);
  });

  it('수류탄은 3초 뒤 터지고 자기 자신도 다친다', () => {
    const map = rangeMap([], []);
    const st = createPractice(map);
    // 발밑에 굴러온 수류탄
    const g = launch(99, 'grenade', 0.5, 0.1, 0, 0, 0, 0, 0);
    g.vx = g.vy = g.vz = 0;
    st.projectiles.push(g);
    const ev = step(map, st, 3.2);
    const ex = ev.find((e) => e.type === 'explode');
    expect(ex).toBeDefined();
    expect(st.player.health).toBeLessThan(100);
    expect(ev.some((e) => e.type === 'playerHurt')).toBe(true);
  });

  it('연막은 15초 동안 남는다', () => {
    const map = rangeMap([], []);
    const st = createPractice(map);
    st.loadout.throwType = 'smoke';
    step(map, st, 0.1, { throwHeld: true });
    let ev = step(map, st, 2);
    expect(ev.some((e) => e.type === 'smokeStart')).toBe(true);
    ev = step(map, st, 14);
    expect(st.smokes.length).toBe(1);
    ev = step(map, st, 1.5);
    expect(ev.some((e) => e.type === 'smokeEnd')).toBe(true);
  });

  it('섬광: 정면이면 길고, 등지면 짧고, 벽 뒤면 0', () => {
    const front = flashDuration([FLOOR], 0, 1.6, -5, 0, 1.6, 0, 0, 0, -1);
    const back = flashDuration([FLOOR], 0, 1.6, -5, 0, 1.6, 0, 0, 0, 1);
    const wall = box(-3, 0, -3, 3, 4, -2.8, 'wall');
    const hidden = flashDuration([FLOOR, wall], 0, 1.6, -5, 0, 1.6, 0, 0, 0, -1);
    expect(front).toBeGreaterThan(2.5);
    expect(back).toBeLessThan(front / 4);
    expect(hidden).toBe(0);
  });
});
