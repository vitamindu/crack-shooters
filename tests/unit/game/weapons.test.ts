import { describe, expect, it } from 'vitest';
import type { UltWeaponId } from '../../../src/data/weapons';
import { WEAPONS, WEAPON_GROUPS, WEAPON_ORDER, damageAt, recoilOffset } from '../../../src/data/weapons';
import { SHOP_ITEMS, WEAPON_PRICE } from '../../../src/data/economy';
import { createPlayer } from '../../../src/game/player';
import {
  createLoadout, currentSpread, currentWeapon, emptyCombatInput, giveWeapon, scopeZoom, stepWeapons,
  type CombatInput, type Loadout, type WeaponAction,
} from '../../../src/game/weapons';
import { DT } from './helpers';

const player = () => createPlayer({ pos: [0, 0, 0], yaw: 0 });

function run(l: Loadout, seconds: number, input: Partial<CombatInput> = {}, p = player()): WeaponAction[] {
  const out: WeaponAction[] = [];
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) out.push(...stepWeapons(l, p, { ...emptyCombatInput(), ...input }, DT));
  return out;
}
const fires = (a: WeaponAction[]) => a.filter((x) => x.type === 'fire').length;

describe('1.0.0 사격 조정 (O-4·O-5)', () => {
  it('롱샷: 쏘는 간격도, 조준이 거의 제자리로 오는 시간도 1.25초(v1.0.3)', () => {
    const l = createLoadout('longshot', 'spark', false);
    run(l, 1);
    run(l, DT, { fire: true });
    expect(currentWeapon(l).kickPitch).toBeGreaterThan(0.08);
    run(l, 0.9);
    expect(currentWeapon(l).kickPitch).toBeGreaterThan(0.08);
    run(l, 0.3);
    expect(fires(run(l, DT, { fire: true }))).toBe(0);
    run(l, 0.05);
    expect(currentWeapon(l).kickPitch).toBeLessThan(0.006);
    expect(fires(run(l, DT, { fire: true }))).toBe(1);
  });

  it('저격총은 한 발 쏘면 줌이 풀리고, 그 탄은 줌한 정확도로 나간다. 소총 줌은 그대로(v1.5.0)', () => {
    for (const id of ['longshot', 'falcon', 'viper'] as const) {
      const l = createLoadout(id, 'spark', false);
      run(l, 1);
      run(l, DT, { scope: true });
      expect(l.scopeLevel).toBe(1);
      const shot = run(l, DT, { fire: true }).find((a) => a.type === 'fire')!;
      expect(shot.type === 'fire' && shot.spread).toBeCloseTo(WEAPONS[id].scopedSpread, 5);
      expect(l.scopeLevel).toBe(id === 'viper' ? 1 : 0);
    }
  });

  it('랜서 연사 10발째: 위로 2.7도 아래, 퍼짐은 처음의 3배 아래', () => {
    const [up] = recoilOffset(WEAPONS.lancer.recoil, 10);
    expect(up).toBeLessThan(2.7);
    expect(WEAPONS.lancer.spread + 10 * WEAPONS.lancer.spreadPerShot).toBeLessThan(WEAPONS.lancer.spread * 3);
  });
});

describe('피해 공식 (E1-2)', () => {
  it('부위 배율: 머리 ×4, 몸 ×1, 다리 ×0.75 (0m)', () => {
    expect(damageAt(WEAPONS.buzz, 0, 'head')).toBe(96);
    expect(damageAt(WEAPONS.buzz, 0, 'body')).toBe(24);
    expect(damageAt(WEAPONS.buzz, 0, 'leg')).toBe(18);
  });
  it('바이퍼는 거리 상관없이 머리 160·몸 38, 롱샷 몸 150 (v0.10.5~6)', () => {
    for (const d of [0, 20, 60]) {
      expect(damageAt(WEAPONS.viper, d, 'head')).toBe(160);
      expect(damageAt(WEAPONS.viper, d, 'body')).toBe(38);
    }
    expect(damageAt(WEAPONS.longshot, 0, 'body')).toBe(150);
  });
  it('랜서는 거리 계단: 머리 156(15m까지) → 140(30m까지) → 126, 몸 39 → 35 → 32 (v0.10.6)', () => {
    expect(damageAt(WEAPONS.lancer, 0, 'head')).toBe(156);
    expect(damageAt(WEAPONS.lancer, 15, 'head')).toBe(156);
    expect(damageAt(WEAPONS.lancer, 15.1, 'head')).toBe(140);
    expect(damageAt(WEAPONS.lancer, 30, 'head')).toBe(140);
    expect(damageAt(WEAPONS.lancer, 45, 'head')).toBe(126);
    expect(damageAt(WEAPONS.lancer, 10, 'body')).toBe(39);
    expect(damageAt(WEAPONS.lancer, 20, 'body')).toBe(35);
    expect(damageAt(WEAPONS.lancer, 40, 'body')).toBe(32);
    expect(damageAt(WEAPONS.lancer, 10, 'leg')).toBe(29);
  });
  it('거리 감소: 10m당 배율', () => {
    expect(damageAt(WEAPONS.buzz, 10, 'body')).toBe(Math.round(24 * 0.88));
    expect(damageAt(WEAPONS.breacher, 10, 'body')).toBe(12);
  });
  it('칼은 부위 상관없이 50', () => {
    expect(damageAt(WEAPONS.knife, 1, 'head')).toBe(50);
  });
  it('롱샷은 몸 한 방(방어구 없음)', () => {
    expect(damageAt(WEAPONS.longshot, 30, 'body')).toBeGreaterThanOrEqual(100);
    // v0.10.7: 저격총(롱샷·팔콘)은 거리 감쇠 없음
    expect(damageAt(WEAPONS.longshot, 80, 'body')).toBe(damageAt(WEAPONS.longshot, 0, 'body'));
    expect(damageAt(WEAPONS.falcon, 80, 'head')).toBe(damageAt(WEAPONS.falcon, 0, 'head'));
  });
});

describe('연사와 탄창 (E1-5, E1-9)', () => {
  it('자동 무기는 누르고 있으면 분당 발수대로 쏜다', () => {
    const l = createLoadout('lancer', 'spark', true);
    const a = run(l, 1, { fire: true });
    expect(fires(a)).toBeGreaterThanOrEqual(10);
    expect(fires(a)).toBeLessThanOrEqual(11);
  });

  it('반자동은 누르고 있어도 한 발, 다시 눌러야 다음 발', () => {
    const l = createLoadout(null, 'spark', true);
    expect(fires(run(l, 1, { fire: true }))).toBe(1);
    run(l, 0.1);
    expect(fires(run(l, 0.2, { fire: true }))).toBe(1);
  });

  it('탄창이 비면 자동 재장전, 남은 탄은 여분으로 간다', () => {
    const l = createLoadout('lancer', 'spark', true);
    const a = run(l, 6, { fire: true });
    expect(a.some((x) => x.type === 'reloadStart')).toBe(true);
    expect(a.some((x) => x.type === 'reloadEnd')).toBe(true);
    const w = currentWeapon(l);
    expect(w.mag + w.reserve).toBeLessThan(120);
  });

  it('재장전 시간이 지나야 탄이 찬다, 남은 탄은 버리지 않는다', () => {
    const l = createLoadout('lancer', 'spark', true);
    run(l, 0.5, { fire: true }); // 몇 발
    const w = currentWeapon(l);
    const total = w.mag + w.reserve;
    run(l, DT, { reload: true });
    run(l, WEAPONS.lancer.reloadTime - 0.1);
    expect(w.reloading).toBe(true);
    run(l, 0.2);
    expect(w.mag).toBe(30);
    expect(w.mag + w.reserve).toBe(total);
  });

  it('샷건은 한 발씩 넣고, 쏘면 재장전을 멈춘다', () => {
    const l = createLoadout('breacher', 'spark', true);
    run(l, 0.05, { fire: true });
    run(l, 1);
    run(l, 3 * 0.5 - DT, { reload: true });
    const w = currentWeapon(l);
    expect(w.mag).toBe(8);
    run(l, 1);
    for (let i = 0; i < 3; i++) {
      run(l, 0.05, { fire: true });
      run(l, 0.9);
    }
    run(l, DT, { reload: true });
    run(l, 0.55);
    expect(w.mag).toBe(6);
    const a = run(l, 0.05, { fire: true });
    expect(fires(a)).toBe(1);
    expect(w.reloading).toBe(false);
  });

  it('무기를 꺼내는 동안은 못 쏜다', () => {
    const l = createLoadout('lancer', 'spark', true);
    run(l, DT, { switchWeapon: true });
    expect(currentWeapon(l).id).toBe('spark');
    expect(fires(run(l, WEAPONS.spark.equipTime - 0.05, { fire: true }))).toBe(0);
  });

  it('무기 교체 순서: 주무기 → 보조무기 → 칼 → 주무기', () => {
    const l = createLoadout('lancer', 'spark', true);
    const ids = [];
    for (let i = 0; i < 3; i++) {
      run(l, DT, { switchWeapon: true });
      ids.push(currentWeapon(l).id);
      run(l, 1);
    }
    expect(ids).toEqual(['spark', 'knife', 'lancer']);
  });
});

describe('반동과 퍼짐 (E1-6, E1-7)', () => {
  it('첫 발은 조준점으로, 연사하면 위로 올라간다', () => {
    const l = createLoadout('lancer', 'spark', true);
    const a = run(l, 0.6, { fire: true }).filter((x) => x.type === 'fire');
    expect(a[0]).toMatchObject({ pitch: 0, yaw: 0 });
    const last = a[a.length - 1]!;
    if (last.type !== 'fire') throw new Error();
    expect(last.pitch).toBeGreaterThan(0.03);
  });

  it('쏘기를 멈추면 약 0.3초에 반동이 거의 회복된다', () => {
    const l = createLoadout('lancer', 'spark', true);
    run(l, 0.8, { fire: true });
    const w = currentWeapon(l);
    const kick = w.kickPitch;
    run(l, 0.4);
    expect(w.kickPitch).toBeLessThan(kick * 0.1);
  });

  it('패턴은 고정: 같은 발 번호면 같은 반동', () => {
    expect(recoilOffset(WEAPONS.viper.recoil, 12)).toEqual(recoilOffset(WEAPONS.viper.recoil, 12));
    expect(recoilOffset(WEAPONS.viper.recoil, 0)).toEqual([0, 0]);
  });

  it('달리기·공중은 서 있을 때보다 많이 퍼진다', () => {
    const l = createLoadout('lancer', 'spark', true);
    const p = player();
    const still = currentSpread(l, p);
    p.vx = 5.5;
    const running = currentSpread(l, p);
    p.grounded = false;
    const air = currentSpread(l, p);
    p.grounded = true;
    p.vx = 0;
    p.crouched = true;
    const crouch = currentSpread(l, p);
    expect(running).toBeGreaterThan(still * 3);
    expect(air).toBeGreaterThan(running);
    expect(crouch).toBeLessThan(still);
  });

  it('소총은 1단 줌, 줌 중에는 덜 퍼진다', () => {
    const l = createLoadout('lancer', 'spark', true);
    const p = player();
    const hip = currentSpread(l, p);
    run(l, DT, { scope: true });
    expect(scopeZoom(l)).toBe(1.25);
    expect(currentSpread(l, p)).toBeLessThan(hip);
    run(l, DT);
    run(l, DT, { scope: true });
    expect(scopeZoom(l)).toBeNull();
  });

  it('권총·SMG·샷건은 줌이 없다', () => {
    const l = createLoadout('buzz', 'spark', true);
    run(l, DT, { scope: true });
    expect(scopeZoom(l)).toBeNull();
  });

  it('저격은 스코프 2단, 스코프 중에는 거의 안 퍼진다', () => {
    const l = createLoadout('longshot', 'spark', true);
    const p = player();
    const hip = currentSpread(l, p);
    run(l, DT, { scope: true });
    expect(scopeZoom(l)).toBe(2.5);
    expect(currentSpread(l, p)).toBeLessThan(hip / 50);
    run(l, DT);
    run(l, DT, { scope: true });
    expect(scopeZoom(l)).toBe(6);
    run(l, DT);
    run(l, DT, { scope: true });
    expect(scopeZoom(l)).toBeNull();
  });
});

describe('투척물 입력 (E1-15)', () => {
  it('누르는 동안 조준, 떼면 던진다', () => {
    const l = createLoadout('lancer', 'spark', true);
    expect(run(l, 0.3, { throwHeld: true }).some((x) => x.type === 'throwRelease')).toBe(false);
    expect(run(l, DT).some((x) => x.type === 'throwRelease')).toBe(true);
  });

  it('경기 모드는 개수가 줄고, 다 쓰면 못 던진다', () => {
    const l = createLoadout('lancer', 'spark', false);
    run(l, 0.1, { throwHeld: true });
    run(l, 1);
    expect(l.throwables.grenade).toBe(0);
    run(l, 0.1, { throwHeld: true });
    expect(run(l, DT).some((x) => x.type === 'throwRelease')).toBe(false);
  });

  it('아래 칸: 무기를 바로 고른다(없는 칸은 무시)', () => {
    const l = createLoadout('lancer', 'spark', true);
    expect(run(l, DT, { selectSlot: 'melee' }).some((x) => x.type === 'switch')).toBe(true);
    expect(l.current).toBe('melee');
    run(l, DT, { selectSlot: 'secondary' });
    expect(l.current).toBe('secondary');
    const empty = createLoadout(null, 'spark', true);
    run(empty, DT, { selectSlot: 'primary' });
    expect(empty.current).toBe('secondary');
  });

  it('투척물을 들면 발사가 던지기가 되고, 던지면 총으로 돌아온다', () => {
    const l = createLoadout('lancer', 'spark', false);
    run(l, DT, { selectThrow: 'smoke' });
    expect(l).toMatchObject({ throwReady: true, throwType: 'smoke' });
    const held = run(l, 0.3, { fire: true });
    expect(fires(held)).toBe(0);
    expect(l.throwArmed).toBe(true);
    const rel = run(l, DT);
    expect(rel.some((x) => x.type === 'throwRelease' && x.kind === 'smoke')).toBe(true);
    expect(l.throwReady).toBe(false);
    expect(l.throwables.smoke).toBe(0);
    // 다 쓴 투척물은 들 수 없다
    run(l, DT, { selectThrow: 'smoke' });
    expect(l.throwReady).toBe(false);
    // 다시 쏘면 총이 나간다
    run(l, 1);
    expect(fires(run(l, 0.2, { fire: true }))).toBeGreaterThan(0);
  });

  it('같은 투척물을 다시 고르거나 무기 칸을 누르면 내려놓는다', () => {
    const l = createLoadout('lancer', 'spark', true);
    run(l, DT, { selectThrow: 'grenade' });
    run(l, DT, { selectThrow: 'grenade' });
    expect(l.throwReady).toBe(false);
    run(l, DT, { selectThrow: 'flash' });
    run(l, DT, { selectSlot: 'primary' });
    expect(l.throwReady).toBe(false);
    expect(l.current).toBe('primary');
  });

  it('지급하면 탄이 가득 찬다', () => {
    const l = createLoadout('lancer', 'spark', true);
    run(l, 1, { fire: true });
    giveWeapon(l, 'viper');
    expect(currentWeapon(l)).toMatchObject({ id: 'viper', mag: 25, reserve: 75 });
  });
});

describe('새 무기 4종(§E-1, v0.8.5)', () => {
  it('팔콘: 30m에서 머리 한 방, 몸 두 방(조끼 없음)', () => {
    const f = WEAPONS.falcon;
    expect(damageAt(f, 30, 'head')).toBeGreaterThanOrEqual(100);
    expect(damageAt(f, 30, 'body')).toBeLessThan(100);
    expect(damageAt(f, 30, 'body') * 2).toBeGreaterThanOrEqual(100);
    expect(f.scopeZoom).toEqual([2.5]);
  });
  it('스캐터: 3m에서 산탄이 다 맞으면 한 방, 15m면 못 죽인다', () => {
    const s = WEAPONS.scatter;
    expect(s.slot).toBe('secondary');
    expect(damageAt(s, 3, 'body') * s.pellets).toBeGreaterThanOrEqual(100);
    expect(damageAt(s, 15, 'body') * s.pellets).toBeLessThan(100);
  });
  it('호넷은 보조 연사 권총, 블리츠는 줌 있는 주무기 SMG', () => {
    expect(WEAPONS.hornet).toMatchObject({ slot: 'secondary', cls: 'pistol', mode: 'auto' });
    expect(WEAPONS.blitz).toMatchObject({ slot: 'primary', cls: 'smg', mode: 'auto', scopeStyle: 'full' });
    expect(WEAPONS.blitz.scopeZoom.length).toBe(1);
  });
  it('가격과 상점 목록', () => {
    expect([WEAPON_PRICE.scatter, WEAPON_PRICE.hornet, WEAPON_PRICE.falcon, WEAPON_PRICE.blitz]).toEqual([300, 450, 1000, 1700]);
    for (const id of WEAPON_ORDER) expect(SHOP_ITEMS).toContain(id);
  });
});

describe('무기 순서(§E-2 E2-10): 종류별, 그 안은 값싼 것부터', () => {
  it('권총(보조 전부) → 기관단총 → 산탄총 → 소총 → 저격총', () => {
    expect(WEAPON_GROUPS.map((g) => g.name)).toEqual(['권총', '기관단총', '산탄총', '소총', '저격총']);
    for (const id of WEAPON_GROUPS[0]!.items) expect(WEAPONS[id].slot).toBe('secondary');
    for (const g of WEAPON_GROUPS.slice(1)) for (const id of g.items) expect(WEAPONS[id]).toMatchObject({ slot: 'primary', cls: g.id });
  });
  it('줄마다 가격이 오르고, 칼·궁극기 빼고 모든 무기가 한 번씩', () => {
    for (const g of WEAPON_GROUPS) {
      const prices = g.items.map((id) => WEAPON_PRICE[id as Exclude<typeof id, 'knife' | UltWeaponId>]);
      expect(prices).toEqual([...prices].sort((a, b) => a - b));
    }
    const all = (Object.keys(WEAPONS) as (keyof typeof WEAPONS)[]).filter((id) => id !== 'knife' && WEAPONS[id].slot !== 'ult');
    expect([...WEAPON_ORDER].sort()).toEqual(all.sort());
  });
});

describe('0.9.0 맞히기 쉽게', () => {
  it('판정만 몸·다리 4cm, 머리 4cm 넓다(v0.10.3: 2 → 4cm)(모델 크기는 그대로)', async () => {
    const { HITBOX, HIT_SHAPE } = await import('../../../src/data/hitbox');
    expect(HIT_SHAPE.body.max[0] - HITBOX.body.max[0]).toBeCloseTo(0.04, 6);
    expect(HITBOX.body.min[2] - HIT_SHAPE.body.min[2]).toBeCloseTo(0.04, 6);
    expect(HIT_SHAPE.leg.max[1]).toBe(HITBOX.leg.max[1]);
    expect(HIT_SHAPE.head.radius - HITBOX.head.radius).toBeCloseTo(0.04, 6);
  });

  it('재장전이 예전보다 30% 짧다(랜서 2.5 → 1.75초)', () => {
    expect(WEAPONS.lancer.reloadTime).toBe(1.75);
    expect(WEAPONS.longshot.reloadTime).toBe(2.3);
  });
});
