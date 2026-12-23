import { describe, expect, it } from 'vitest';
import { BOMB_MODE, TDM } from '../../../src/data/match';
import { WEAPONS } from '../../../src/data/weapons';
import { TWINROOF_MAP } from '../../../src/data/maps/twinroof';
import { damagePlayer, emptyInput } from '../../../src/game/player';
import {
  NO_ITEM_INPUT, aliveCount, createMatch, matchWorlds, stepMatch, teamCount, type MatchEvent, type MatchInput, type MatchOptions, type MatchState,
} from '../../../src/game/match';
import { createLoadout, emptyCombatInput, giveWeapon } from '../../../src/game/weapons';
import { DT } from './helpers';

const MAP = TWINROOF_MAP;
const WORLDS = matchWorlds(MAP);
/** 규칙 테스트: 봇은 가만히 서 있다 */
const STILL: Partial<MatchOptions> = { teamSize: 1, ai: false };

function run(st: MatchState, seconds: number, input: Partial<MatchInput> = {}, each?: () => void): MatchEvent[] {
  const out: MatchEvent[] = [];
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) {
    out.push(...stepMatch(MAP, WORLDS, st, {
      ...emptyInput(), ...emptyCombatInput(), ...NO_ITEM_INPUT, bombHeld: false, yaw: st.player.yaw, pitch: st.player.pitch, ...input,
    }, DT));
    each?.();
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

function plantAt(st: MatchState, x: number, z: number): void {
  st.bomb.status = 'planted';
  st.bomb.carrier = null;
  st.bomb.pos = [x, 0, z];
  st.bomb.site = x < 0 ? 'A' : 'B';
  st.bomb.timer = BOMB_MODE.bombTimer;
  st.phase = 'planted';
  st.phaseLeft = BOMB_MODE.bombTimer;
}

function killTeam(st: MatchState, team: 'us' | 'them'): void {
  for (const b of st.bots) if (b.team === team) damagePlayer(b.p, 1000, 'fall');
}

const has = (ev: MatchEvent[], type: MatchEvent['type']) => ev.some((e) => e.type === type);

describe('팀 구성 (K-1)', () => {
  it.each([1, 3, 5])('%d대%d: 우리 팀 빈자리는 봇, 상대는 전원 봇', (n) => {
    const st = createMatch(MAP, 'bomb', 'attack', 1, { teamSize: n });
    expect(teamCount(st, 'us')).toBe(n);
    expect(teamCount(st, 'them')).toBe(n);
    expect(new Set(st.bots.map((b) => b.id)).size).toBe(st.bots.length);
    expect(st.bots.every((b) => b.p.alive)).toBe(true);
  });

  it('공격이면 내가 폭탄을 들고, 수비면 상대 봇 하나가 든다', () => {
    const a = createMatch(MAP, 'bomb', 'attack', 1, { teamSize: 3 });
    expect(a.bomb).toMatchObject({ status: 'carried', carrier: 0 });
    const d = createMatch(MAP, 'bomb', 'defend', 1, { teamSize: 3 });
    expect(d.bots.find((b) => b.id === d.bomb.carrier)?.team).toBe('them');
  });
});

describe('구매 단계 (D2-5)', () => {
  it('장벽이 막고 사격이 안 되며, 끝나면 지나갈 수 있다', () => {
    const st = createMatch(MAP, 'bomb', 'attack', 1, STILL);
    expect(st.phase).toBe('buy');
    const ev = run(st, 3, { moveY: 1, fire: true });
    expect(st.player.z).toBeGreaterThan(18.2);
    expect(has(ev, 'shot')).toBe(false);
    const ev2 = run(st, BOMB_MODE.buyTime - 3 + 1, { moveY: 1 });
    expect(has(ev2, 'live')).toBe(true);
    expect(st.player.z).toBeLessThan(17);
  });

  it('구매 단계에는 수비 스폰을 벗어나지 못한다', () => {
    for (const yaw of [Math.PI / 2, -Math.PI / 2]) {
      const st = createMatch(MAP, 'bomb', 'defend', 1, STILL);
      run(st, 4, { moveY: 1, yaw });
      expect(Math.abs(st.player.x)).toBeLessThan(8);
    }
  });
});

describe('폭탄 (D2-7)', () => {
  it('지점 안에서 3초 누르면 설치, 40초 뒤 폭발 → 공격 승리', () => {
    const st = createMatch(MAP, 'bomb', 'attack', 1, STILL);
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
    expect(ev.find((e) => e.type === 'planted')).toMatchObject({ site: 'A', by: 0 });
    expect(st.phase).toBe('planted');
    teleport(st, 0, 0, 20); // 폭발에서 멀리
    const ev2 = run(st, BOMB_MODE.bombTimer + 0.1);
    expect(has(ev2, 'bombExplode')).toBe(true);
    expect(ev2.find((e) => e.type === 'roundEnd')).toMatchObject({ winner: 'us', reason: 'bomb' });
    expect(st.score).toEqual({ us: 1, them: 0 });
  });

  it('지점 밖에서는 설치되지 않는다', () => {
    const st = createMatch(MAP, 'bomb', 'attack', 1, STILL);
    toLive(st);
    run(st, 4, { bombHeld: true });
    expect(st.bomb.status).toBe('carried');
  });

  it('폭발은 가까운 대상을 죽인다', () => {
    const st = createMatch(MAP, 'bomb', 'attack', 1, STILL);
    toLive(st);
    teleport(st, -26, 0, -11);
    run(st, 3.05, { bombHeld: true });
    expect(st.phase).toBe('planted');
    run(st, BOMB_MODE.bombTimer + 0.1);
    expect(st.player.alive).toBe(false); // 폭탄 옆
  });

  it('수비: 5초 해체 → 수비 승리. 떼면 처음부터', () => {
    const st = createMatch(MAP, 'bomb', 'defend', 1, STILL);
    toLive(st);
    plantAt(st, -26, -11);
    teleport(st, -25.5, 0, -11);
    run(st, 4.5, { bombHeld: true });
    expect(st.bomb.status).toBe('planted');
    run(st, 0.05);
    expect(st.bomb.defuseProgress).toBe(0);
    const ev2 = run(st, 5.05, { bombHeld: true });
    expect(ev2.find((e) => e.type === 'defused')).toMatchObject({ by: 0 });
    expect(ev2.find((e) => e.type === 'roundEnd')).toMatchObject({ winner: 'us', reason: 'defuse' });
  });

  it('설치 후에는 공격팀이 전멸해도 해체해야 이긴다', () => {
    const st = createMatch(MAP, 'bomb', 'defend', 1, STILL);
    toLive(st);
    plantAt(st, -26, -11);
    killTeam(st, 'them');
    run(st, 1);
    expect(st.phase).toBe('planted');
    const ev = run(st, BOMB_MODE.bombTimer);
    expect(ev.find((e) => e.type === 'roundEnd')).toMatchObject({ winner: 'them', reason: 'bomb' });
  });

  it('공격: 죽으면 폭탄이 그 자리에 떨어지고, 살아 있는 아군이 밟으면 줍는다', () => {
    const st = createMatch(MAP, 'bomb', 'attack', 1, { teamSize: 3, ai: false });
    toLive(st);
    damagePlayer(st.player, 1000, 'fall');
    const ev = run(st, 0.05);
    expect(has(ev, 'bombDrop')).toBe(true);
    expect(st.bomb.status).toBe('dropped');
    const ally = st.bots.find((b) => b.team === 'us')!;
    Object.assign(ally.p, { x: st.bomb.pos[0] + 0.5, z: st.bomb.pos[2] });
    const ev2 = run(st, 0.05);
    expect(ev2.find((e) => e.type === 'bombPickup')).toMatchObject({ id: ally.id });
    expect(st.bomb.carrier).toBe(ally.id);
  });
});

describe('라운드 승패 (D2-12)', () => {
  it('공격: 적 전멸 → 승리', () => {
    const st = createMatch(MAP, 'bomb', 'attack', 1, STILL);
    toLive(st);
    killTeam(st, 'them');
    const ev = run(st, 0.05);
    expect(ev.find((e) => e.type === 'roundEnd')).toMatchObject({ winner: 'us', reason: 'elimination' });
  });

  it('공격: 시간 초과 → 패배', () => {
    const st = createMatch(MAP, 'bomb', 'attack', 1, STILL);
    toLive(st);
    const ev = run(st, BOMB_MODE.roundTime + 0.1);
    expect(ev.find((e) => e.type === 'roundEnd')).toMatchObject({ winner: 'them', reason: 'time' });
  });

  it('수비: 혼자면 내가 죽을 때 패배', () => {
    const st = createMatch(MAP, 'bomb', 'defend', 1, STILL);
    toLive(st);
    damagePlayer(st.player, 1000, 'fall');
    const ev = run(st, 0.05);
    expect(ev.find((e) => e.type === 'roundEnd')).toMatchObject({ winner: 'them', reason: 'elimination' });
  });

  it('3대3: 내가 죽어도 아군 봇이 살아 있으면 계속, 모두 죽으면 패배', () => {
    const st = createMatch(MAP, 'bomb', 'defend', 1, { teamSize: 3, ai: false });
    toLive(st);
    damagePlayer(st.player, 1000, 'fall');
    expect(has(run(st, 0.1), 'roundEnd')).toBe(false);
    expect(aliveCount(st, 'us')).toBe(2);
    killTeam(st, 'us');
    const ev = run(st, 0.05);
    expect(ev.find((e) => e.type === 'roundEnd')).toMatchObject({ winner: 'them', reason: 'elimination' });
  });

  it('킬피드에 죽인 쪽·죽은 쪽 팀이 나온다', () => {
    const st = createMatch(MAP, 'bomb', 'attack', 1, STILL);
    toLive(st);
    killTeam(st, 'them');
    const ev = run(st, 0.05);
    const k = ev.find((e) => e.type === 'kill');
    expect(k).toMatchObject({ entry: { victimTeam: 'them', killerTeam: null, weapon: 'fall' } });
  });
});

describe('사격과 팀 (K-1)', () => {
  function faceBot(st: MatchState, team: 'us' | 'them') {
    const b = st.bots.find((x) => x.team === team)!;
    Object.assign(b.p, { x: 0, y: 0, z: 10, vx: 0, vz: 0, yaw: 0 });
    teleport(st, 0, 0, 15);
    giveWeapon(st.loadout, 'lancer');
    return b;
  }
  // 눈(1.62) → 상대 가슴(1.17), 5m
  const pitch = Math.atan2(1.17 - 1.62, 5);

  it('상대 봇을 쏘면 피해·킬, 킬피드에 내 이름', () => {
    const st = createMatch(MAP, 'tdm', 'attack', 1, { teamSize: 2, ai: false });
    const b = faceBot(st, 'them');
    run(st, 0.7);
    const ev = run(st, 2, { fire: true, yaw: 0, pitch });
    expect(ev.some((e) => e.type === 'hit' && e.targetId === b.id)).toBe(true);
    expect(ev.find((e) => e.type === 'kill')).toMatchObject({ entry: { killer: '나', killerTeam: 'us', victimTeam: 'them' } });
    expect(st.score.us).toBe(1);
  });

  it('같은 팀 봇은 총에 맞지 않는다', () => {
    const st = createMatch(MAP, 'tdm', 'attack', 1, { teamSize: 2, ai: false });
    const b = faceBot(st, 'us');
    run(st, 0.7);
    const ev = run(st, 2, { fire: true, yaw: 0, pitch });
    expect(has(ev, 'hit')).toBe(false);
    expect(b.p.health).toBe(100);
  });
});

describe('라운드 사이 (D2-10, D2-11)', () => {
  it('결과 5초 뒤 다음 라운드: 체력 100, 살아남으면 무기 유지, 봇도 다시 산다', () => {
    const st = createMatch(MAP, 'bomb', 'attack', 1, STILL);
    giveWeapon(st.loadout, 'lancer');
    toLive(st);
    st.player.health = 30;
    st.loadout.primary!.mag = 3;
    killTeam(st, 'them');
    run(st, 0.05);
    const ev = run(st, BOMB_MODE.endTime + 0.05);
    expect(ev.find((e) => e.type === 'roundStart')).toMatchObject({ round: 2, side: 'attack' });
    expect(st.player.health).toBe(100);
    expect(st.loadout.primary?.id).toBe('lancer');
    expect(st.loadout.primary?.mag).toBe(WEAPONS.lancer.magSize);
    expect(st.bots.every((b) => b.p.alive)).toBe(true);
  });

  it('죽으면 다음 라운드는 기본 무기', () => {
    const st = createMatch(MAP, 'bomb', 'attack', 1, STILL);
    giveWeapon(st.loadout, 'lancer');
    toLive(st);
    damagePlayer(st.player, 1000, 'fall');
    run(st, BOMB_MODE.endTime + 0.1);
    expect(st.round).toBe(2);
    expect(st.loadout.primary).toBeNull();
    expect(st.loadout.secondary?.id).toBe('spark');
  });

  it('6라운드 뒤 진영 교대, 7패면 경기 끝', () => {
    const st = createMatch(MAP, 'bomb', 'attack', 1, STILL);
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
  it('상대 봇이 죽으면 우리 +1, 3초 뒤 부활하고 무적·방어구 50', () => {
    const st = createMatch(MAP, 'tdm', 'attack', 1, STILL);
    expect(st.phase).toBe('live');
    killTeam(st, 'them');
    run(st, 0.05);
    expect(st.score.us).toBe(1);
    const ev = run(st, TDM.respawnDelay);
    expect(has(ev, 'botRespawn')).toBe(true);
    const b = st.bots[0]!;
    expect(b.p.alive).toBe(true);
    expect(b.p.invulnerable).toBeGreaterThan(2.5);
    expect(b.p.armor).toBe(TDM.armor);
  });

  it('내가 죽으면 상대 +1, 3초 뒤 부활하고 3초 무적', () => {
    const st = createMatch(MAP, 'tdm', 'attack', 1, STILL);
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

  it('투척물을 못 쓴다: 나·봇 모두 0개, 부활해도 0개, 던지기를 눌러도 아무것도 안 나간다(v0.10.2)', () => {
    const st = createMatch(MAP, 'tdm', 'attack', 1, STILL);
    const none = { grenade: 0, smoke: 0, flash: 0 };
    expect(st.loadout.throwables).toEqual(none);
    expect(st.bots.every((b) => JSON.stringify(b.loadout.throwables) === JSON.stringify(none))).toBe(true);
    run(st, 0.5, { selectThrow: 'grenade', throwHeld: true });
    run(st, 0.2);
    expect(st.projectiles).toHaveLength(0);
    damagePlayer(st.player, 1000, 'fall');
    killTeam(st, 'them');
    run(st, TDM.respawnDelay + 0.1);
    expect(st.player.alive).toBe(true);
    expect(st.loadout.throwables).toEqual(none);
    expect(st.bots.every((b) => JSON.stringify(b.loadout.throwables) === JSON.stringify(none))).toBe(true);
  });

  it('시작부터 방어구 50(시작은 무적 없음)', () => {
    const st = createMatch(MAP, 'tdm', 'attack', 1, STILL);
    expect(st.player.armor).toBe(TDM.armor);
    expect(st.player.invulnerable).toBe(0);
    expect(st.bots.every((b) => b.p.armor === TDM.armor)).toBe(true);
  });

  it('부활 무적은 쏴도 안 풀린다(v0.10.7)', () => {
    const st = createMatch(MAP, 'tdm', 'attack', 1, STILL);
    damagePlayer(st.player, 1000, 'fall');
    run(st, 0.05);
    run(st, TDM.respawnDelay);
    expect(st.player.invulnerable).toBeGreaterThan(2.5);
    run(st, 0.05, { fire: true });
    expect(st.player.invulnerable).toBeGreaterThan(2.4);
  });

  it('킬하면 내 총의 탄창과 예비탄이 모두 가득 차고, 죽은 자리에 힐팩: 밟으면 체력 100 + 방어구 50', () => {
    const st = createMatch(MAP, 'tdm', 'attack', 1, STILL);
    const w = st.loadout.secondary!;
    Object.assign(w, { mag: 1, reserve: 0, reloading: true, reloadLeft: 1 });
    const b = st.bots[0]!;
    damagePlayer(b.p, 999, 'shot');
    b.killedBy = { by: 0, weapon: 'spark', head: false };
    run(st, 0.05);
    expect(w).toMatchObject({ mag: WEAPONS.spark.magSize, reserve: WEAPONS.spark.reserve, reloading: false });
    expect(st.heals).toHaveLength(1);
    const h = st.heals[0]!;
    // 체력과 방어구가 모두 가득이면 안 먹는다
    Object.assign(st.player, { x: h.pos[0], y: h.pos[1], z: h.pos[2], vx: 0, vy: 0, vz: 0, peakY: h.pos[1], grounded: true });
    run(st, 0.05);
    expect(st.heals).toHaveLength(1);
    Object.assign(st.player, { health: 30, armor: 0 });
    const ev = run(st, 0.05);
    expect(ev.some((e) => e.type === 'heal' && e.id === 0)).toBe(true);
    expect(st.player).toMatchObject({ health: 100, armor: TDM.armor });
    expect(st.heals).toHaveLength(0);
  });

  it('내가 머리를 맞으면 피해 이벤트에 머리 표시가 붙는다(화면 흔들림)', () => {
    const shoot = (pitch: number) => {
      const st = createMatch(MAP, 'tdm', 'attack', 1, { ...STILL, teamSize: 1 });
      run(st, 0.05);
      const b = st.bots.find((x) => x.team === 'them')!;
      b.remote = true;
      b.loadout = createLoadout('lancer', 'spark', true);
      Object.assign(st.player, { x: 0, y: 0, z: 12, vx: 0, vy: 0, vz: 0, invulnerable: 0 });
      Object.assign(b.p, { x: 0, y: 0, z: 15, vx: 0, vy: 0, vz: 0, yaw: 0, pitch, invulnerable: 0 });
      const still: MatchInput = { ...emptyInput(), ...emptyCombatInput(), ...NO_ITEM_INPUT, bombHeld: false };
      const out: MatchEvent[] = [];
      for (let i = 0; i < 36; i++) out.push(...stepMatch(MAP, WORLDS, st, still, DT, new Map([[b.id, { ...still, pitch, fire: true }]])));
      return out.find((e) => e.type === 'playerHurt');
    };
    expect(shoot(0)).toMatchObject({ head: true });
    expect(shoot(-0.2)).not.toHaveProperty('head');
  });

  it('체력은 가득이고 방어구만 닳았어도 힐팩을 먹는다', () => {
    const st = createMatch(MAP, 'tdm', 'attack', 1, STILL);
    st.heals.push({ id: 999, pos: [st.player.x, st.player.y, st.player.z], left: 5 });
    st.player.armor = 10;
    run(st, 0.05);
    expect(st.player.armor).toBe(TDM.armor);
    expect(st.heals).toHaveLength(0);
  });

  it('한 발로 앞사람과 뒷사람을 맞히면 뒷사람 킬에만 관통 표시가 붙는다', () => {
    const st = createMatch(MAP, 'tdm', 'attack', 1, { ...STILL, teamSize: 2 });
    run(st, 0.05);
    st.loadout = createLoadout('lancer', 'spark', true);
    const foes = st.bots.filter((b) => b.team === 'them').slice(0, 2);
    Object.assign(st.player, { x: 0, y: 0, z: 15, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: -0.03, invulnerable: 0 });
    foes.forEach((b, i) => {
      b.remote = true;
      Object.assign(b.p, { x: 0, y: 0, z: 12 - i * 2, vx: 0, vy: 0, vz: 0, health: 25, armor: 0, invulnerable: 0 });
    });
    const kills = run(st, 0.5, { fire: true }).flatMap((e) => (e.type === 'kill' ? [e] : []));
    expect(kills.map((k) => k.victimId).sort()).toEqual(foes.map((b) => b.id).sort());
    expect(kills.find((k) => k.victimId === foes[0]!.id)!.entry.pen).toBeUndefined();
    expect(kills.find((k) => k.victimId === foes[1]!.id)!.entry.pen).toBe(true);
  });

  it('힐팩은 시간이 지나면 사라진다', () => {
    const st = createMatch(MAP, 'tdm', 'attack', 1, STILL);
    const b = st.bots[0]!;
    damagePlayer(b.p, 999, 'shot');
    b.killedBy = { by: 0, weapon: 'spark', head: false };
    run(st, 0.05);
    expect(st.heals).toHaveLength(1);
    run(st, TDM.healLife);
    expect(st.heals).toHaveLength(0);
  });

  it('목표 킬에 닿으면 경기 끝', () => {
    const st = createMatch(MAP, 'tdm', 'attack', 1, STILL);
    st.score.us = TDM.killTarget;
    const ev = run(st, 0.05);
    expect(ev.find((e) => e.type === 'matchEnd')).toMatchObject({ winner: 'us' });
    expect(st.phase).toBe('over');
  });
});
