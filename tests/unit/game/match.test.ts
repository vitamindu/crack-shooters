import { describe, expect, it } from 'vitest';
import { BOMB_MODE, TDM } from '../../../src/data/match';
import { WEAPONS } from '../../../src/data/weapons';
import { TWINROOF_MAP } from '../../../src/data/maps/twinroof';
import { damageDummy } from '../../../src/game/dummies';
import { damagePlayer, emptyInput } from '../../../src/game/player';
import {
  createMatch, matchWorlds, stepMatch, type MatchEvent, type MatchInput, type MatchState,
} from '../../../src/game/match';
import { emptyCombatInput, giveWeapon } from '../../../src/game/weapons';
import { DT } from './helpers';

const MAP = TWINROOF_MAP;
const WORLDS = matchWorlds(MAP);

function run(st: MatchState, seconds: number, input: Partial<MatchInput> = {}): MatchEvent[] {
  const out: MatchEvent[] = [];
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) {
    out.push(...stepMatch(MAP, WORLDS, st, {
      ...emptyInput(), ...emptyCombatInput(), bombHeld: false, yaw: st.player.yaw, pitch: st.player.pitch, ...input,
    }, DT));
  }
  return out;
}

function teleport(st: MatchState, x: number, y: number, z: number): void {
  Object.assign(st.player, { x, y, z, vx: 0, vy: 0, vz: 0, peakY: y, grounded: true });
}

function toLive(st: MatchState): void {
  run(st, BOMB_MODE.buyTime + 0.05);
  expect(st.phase).toBe('live');
}

const has = (ev: MatchEvent[], type: MatchEvent['type']) => ev.some((e) => e.type === type);

describe('구매 단계 (D2-5)', () => {
  it('장벽이 막고 사격이 안 되며, 끝나면 지나갈 수 있다', () => {
    const st = createMatch(MAP, 'bomb', 'attack');
    expect(st.phase).toBe('buy');
    const ev = run(st, 3, { moveY: 1, fire: true });
    expect(st.player.z).toBeGreaterThan(18.2);
    expect(has(ev, 'shot')).toBe(false);
    const ev2 = run(st, 8, { moveY: 1 });
    expect(has(ev2, 'live')).toBe(true);
    expect(st.player.z).toBeLessThan(17);
  });
});

describe('수비 스폰 장벽', () => {
  it('구매 단계에는 수비 스폰을 벗어나지 못한다', () => {
    for (const yaw of [Math.PI / 2, -Math.PI / 2]) {
      const st = createMatch(MAP, 'bomb', 'defend');
      run(st, 4, { moveY: 1, yaw });
      expect(Math.abs(st.player.x)).toBeLessThan(8);
    }
  });
});

describe('폭탄 (D2-7)', () => {
  it('지점 안에서 3초 누르면 설치, 40초 뒤 폭발 → 공격 승리', () => {
    const st = createMatch(MAP, 'bomb', 'attack');
    toLive(st);
    teleport(st, -26, 0, -11);
    run(st, 2.9, { bombHeld: true });
    expect(st.bomb.status).toBe('carried');
    run(st, 0.05);
    expect(st.bomb.plantProgress).toBe(0);
    // 설치 중에는 움직이지 않는다
    run(st, 2, { bombHeld: true, moveY: 1 });
    expect(Math.hypot(st.player.x + 26, st.player.z + 11)).toBeLessThan(0.01);
    run(st, 0.05);
    const ev = run(st, 3.05, { bombHeld: true });
    expect(has(ev, 'planted')).toBe(true);
    expect(st.phase).toBe('planted');
    expect(st.bomb.site).toBe('A');
    teleport(st, 0, 0, 20); // 폭발에서 멀리
    const ev2 = run(st, BOMB_MODE.bombTimer + 0.1);
    expect(has(ev2, 'bombExplode')).toBe(true);
    expect(ev2.find((e) => e.type === 'roundEnd')).toMatchObject({ winner: 'us', reason: 'bomb' });
    expect(st.score).toEqual({ us: 1, them: 0 });
  });

  it('지점 밖에서는 설치되지 않는다', () => {
    const st = createMatch(MAP, 'bomb', 'attack');
    toLive(st);
    run(st, 4, { bombHeld: true });
    expect(st.bomb.status).toBe('carried');
  });

  it('폭발은 가까운 대상을 죽이고 벽 뒤는 지킨다', () => {
    const st = createMatch(MAP, 'bomb', 'attack');
    toLive(st);
    teleport(st, -26, 0, -11);
    run(st, 3.05, { bombHeld: true });
    expect(st.phase).toBe('planted');
    run(st, BOMB_MODE.bombTimer + 0.1);
    expect(st.player.alive).toBe(false); // 폭탄 옆
  });

  it('수비: 20초에 임시 설치, 5초 해체 → 수비 승리. 떼면 처음부터', () => {
    const st = createMatch(MAP, 'bomb', 'defend');
    toLive(st);
    const ev = run(st, BOMB_MODE.soloAutoPlantAt + 0.05);
    expect(has(ev, 'planted')).toBe(true);
    const [bx, by, bz] = st.bomb.pos;
    teleport(st, bx + 0.5, by, bz);
    run(st, 4.5, { bombHeld: true });
    expect(st.bomb.status).toBe('planted');
    run(st, 0.05);
    expect(st.bomb.defuseProgress).toBe(0);
    const ev2 = run(st, 5.05, { bombHeld: true });
    expect(has(ev2, 'defused')).toBe(true);
    expect(ev2.find((e) => e.type === 'roundEnd')).toMatchObject({ winner: 'us', reason: 'defuse' });
  });

  it('설치 후에는 공격팀이 전멸해도 해체해야 이긴다', () => {
    const st = createMatch(MAP, 'bomb', 'defend');
    toLive(st);
    run(st, BOMB_MODE.soloAutoPlantAt + 0.05);
    for (const d of st.dummies) damageDummy(d, 1000);
    run(st, 1);
    expect(st.phase).toBe('planted');
    const ev = run(st, BOMB_MODE.bombTimer);
    expect(ev.find((e) => e.type === 'roundEnd')).toMatchObject({ winner: 'them', reason: 'bomb' });
  });

  it('같은 시드면 같은 지점에 설치된다(결정성)', () => {
    const sites = [1, 1, 7].map((seed) => {
      const st = createMatch(MAP, 'bomb', 'defend', seed);
      run(st, BOMB_MODE.buyTime + BOMB_MODE.soloAutoPlantAt + 0.1);
      return st.bomb.site;
    });
    expect(sites[0]).toBe(sites[1]);
  });
});

describe('라운드 승패 (D2-12)', () => {
  it('공격: 적 전멸 → 승리', () => {
    const st = createMatch(MAP, 'bomb', 'attack');
    toLive(st);
    for (const d of st.dummies) damageDummy(d, 1000);
    const ev = run(st, 0.05);
    expect(ev.find((e) => e.type === 'roundEnd')).toMatchObject({ winner: 'us', reason: 'elimination' });
  });

  it('공격: 시간 초과 → 패배', () => {
    const st = createMatch(MAP, 'bomb', 'attack');
    toLive(st);
    const ev = run(st, BOMB_MODE.roundTime + 0.1);
    expect(ev.find((e) => e.type === 'roundEnd')).toMatchObject({ winner: 'them', reason: 'time' });
  });

  it('수비: 내가 죽으면 패배', () => {
    const st = createMatch(MAP, 'bomb', 'defend');
    toLive(st);
    damagePlayer(st.player, 1000, 'fall');
    const ev = run(st, 0.05);
    expect(ev.find((e) => e.type === 'roundEnd')).toMatchObject({ winner: 'them', reason: 'elimination' });
  });

  it('공격: 죽으면 폭탄이 그 자리에 떨어진다', () => {
    const st = createMatch(MAP, 'bomb', 'attack');
    toLive(st);
    damagePlayer(st.player, 1000, 'fall');
    const ev = run(st, 0.05);
    expect(has(ev, 'bombDrop')).toBe(true);
    expect(st.bomb.status).toBe('dropped');
  });
});

describe('라운드 사이 (D2-10, D2-11)', () => {
  it('결과 5초 뒤 다음 라운드: 체력 100, 살아남으면 무기 유지', () => {
    const st = createMatch(MAP, 'bomb', 'attack');
    giveWeapon(st.loadout, 'lancer');
    toLive(st);
    st.player.health = 30;
    st.loadout.primary!.mag = 3;
    for (const d of st.dummies) damageDummy(d, 1000);
    run(st, 0.05);
    const ev = run(st, BOMB_MODE.endTime + 0.05);
    expect(ev.find((e) => e.type === 'roundStart')).toMatchObject({ round: 2, side: 'attack' });
    expect(st.player.health).toBe(100);
    expect(st.loadout.primary?.id).toBe('lancer');
    expect(st.loadout.primary?.mag).toBe(WEAPONS.lancer.magSize);
    expect(st.dummies.every((d) => d.alive)).toBe(true);
  });

  it('죽으면 다음 라운드는 기본 무기', () => {
    const st = createMatch(MAP, 'bomb', 'attack');
    giveWeapon(st.loadout, 'lancer');
    toLive(st);
    damagePlayer(st.player, 1000, 'fall');
    run(st, BOMB_MODE.endTime + 0.1);
    expect(st.round).toBe(2);
    expect(st.loadout.primary).toBeNull();
    expect(st.loadout.secondary?.id).toBe('spark');
  });

  it('6라운드 뒤 진영 교대, 7패면 경기 끝', () => {
    const st = createMatch(MAP, 'bomb', 'attack');
    const ends: MatchEvent[] = [];
    for (let r = 0; r < 7; r++) {
      if (r === 6) expect(st.side).toBe('defend');
      toLive(st);
      damagePlayer(st.player, 1000, 'fall');
      ends.push(...run(st, BOMB_MODE.endTime + 0.1));
    }
    expect(st.score).toEqual({ us: 0, them: 7 });
    expect(st.phase).toBe('over');
    expect(ends.find((e) => e.type === 'matchEnd')).toMatchObject({ winner: 'them' });
  });
});

describe('팀 데스매치 (D2-13)', () => {
  it('적을 쓰러뜨리면 킬, 적은 3초 뒤 부활', () => {
    const st = createMatch(MAP, 'tdm', 'attack');
    expect(st.phase).toBe('live');
    const target = st.dummies[3]!;
    teleport(st, target.x, 0, target.z + 5);
    giveWeapon(st.loadout, 'lancer');
    run(st, 0.6);
    const pitch = Math.atan2(1.58 - 1.62, 5);
    const ev = run(st, 2, { fire: true, yaw: 0, pitch });
    expect(has(ev, 'kill')).toBe(true);
    expect(st.score.us).toBe(1);
    run(st, TDM.enemyRespawnDelay + 0.1);
    expect(target.alive).toBe(true);
  });

  it('죽으면 상대 +1, 3초 뒤 부활하고 2초 무적', () => {
    const st = createMatch(MAP, 'tdm', 'attack');
    damagePlayer(st.player, 1000, 'fall');
    run(st, 0.05);
    expect(st.score.them).toBe(1);
    const ev = run(st, TDM.respawnDelay);
    expect(has(ev, 'respawn')).toBe(true);
    expect(st.player.alive).toBe(true);
    expect(damagePlayer(st.player, 1000, 'grenade')).toEqual([]);
    expect(st.player.health).toBe(100);
    run(st, TDM.invulnerable + 0.1);
    expect(st.player.invulnerable).toBe(0);
  });

  it('목표 킬에 닿으면 경기 끝', () => {
    const st = createMatch(MAP, 'tdm', 'attack');
    st.score.us = TDM.killTarget;
    const ev = run(st, 0.05);
    expect(ev.find((e) => e.type === 'matchEnd')).toMatchObject({ winner: 'us' });
    expect(st.phase).toBe('over');
  });
});
