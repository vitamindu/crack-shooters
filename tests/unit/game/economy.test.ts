import { describe, expect, it } from 'vitest';
import { DROPS, ECONOMY, SHOP_ITEMS } from '../../../src/data/economy';
import { BOMB_MODE } from '../../../src/data/match';
import { TWINROOF_MAP } from '../../../src/data/maps/twinroof';
import { lossReward, teamPlan } from '../../../src/game/economy';
import {
  NO_ITEM_INPUT, createMatch, matchWorlds, startRound, stepMatch, type MatchEvent, type MatchInput, type MatchOptions, type MatchState,
} from '../../../src/game/match';
import { damagePlayer, emptyInput } from '../../../src/game/player';
import { emptyCombatInput, giveWeapon } from '../../../src/game/weapons';
import { decodeInput, encodeInput, type NetInput } from '../../../src/net/protocol';
import { DT } from './helpers';

const MAP = TWINROOF_MAP;
const WORLDS = matchWorlds(MAP);
const STILL: Partial<MatchOptions> = { teamSize: 1, ai: false };

function input(st: MatchState, over: Partial<MatchInput> = {}): MatchInput {
  return { ...emptyInput(), ...emptyCombatInput(), ...NO_ITEM_INPUT, bombHeld: false, yaw: st.player.yaw, pitch: st.player.pitch, ...over };
}

function run(st: MatchState, seconds: number, over: Partial<MatchInput> = {}): MatchEvent[] {
  const out: MatchEvent[] = [];
  const n = Math.max(1, Math.round(seconds / DT));
  for (let i = 0; i < n; i++) out.push(...stepMatch(MAP, WORLDS, st, input(st, over), DT));
  return out;
}

/** 한 틱만(한 번짜리 입력) */
function once(st: MatchState, over: Partial<MatchInput>): MatchEvent[] {
  return stepMatch(MAP, WORLDS, st, input(st, over), DT);
}

function teleport(st: MatchState, x: number, y: number, z: number): void {
  Object.assign(st.player, { x, y, z, vx: 0, vy: 0, vz: 0, peakY: y, grounded: true });
}

/** 상대(봇 하나)를 내가 죽인 것으로 */
function killEnemy(st: MatchState): void {
  const b = st.bots.find((x) => x.team === 'them')!;
  damagePlayer(b.p, 999, 'shot');
  b.killedBy = { by: 0, weapon: 'lancer', head: false };
}

describe('돈과 구매(§E-2)', () => {
  it('시작 800, 구매 단계에만 산다. 안 쓴 것은 전액 되판다', () => {
    const st = createMatch(MAP, 'bomb', 'attack', 1, STILL);
    expect(st.wallet.money).toBe(ECONOMY.startMoney);
    expect(st.loadout.throwables).toEqual({ grenade: 0, smoke: 0, flash: 0 });
    once(st, { buy: 'hammer' });
    expect(st.loadout.secondary?.id).toBe('hammer');
    expect(st.wallet.money).toBe(100);
    // 돈이 모자라면 못 산다
    once(st, { buy: 'flash' });
    expect(st.loadout.throwables.flash).toBe(0);
    once(st, { sell: 'hammer' });
    expect(st.loadout.secondary?.id).toBe('spark');
    expect(st.wallet.money).toBe(800);
    once(st, { buy: 'light' });
    once(st, { buy: 'flash' });
    once(st, { buy: 'flash' });
    once(st, { buy: 'flash' });
    expect(st.player.armor).toBe(25);
    expect(st.loadout.throwables.flash).toBe(2);
    expect(st.wallet.money).toBe(0);
    // 구매 단계가 끝나면 못 산다
    st.wallet.money = 5000;
    run(st, BOMB_MODE.buyTime);
    expect(st.phase).toBe('live');
    once(st, { buy: 'lancer' });
    expect(st.loadout.primary).toBeNull();
  });

  it('쏜 무기는 되팔 수 없고, 같은 칸을 바꿔 사면 안 쓴 무기는 돌려받는다', () => {
    const st = createMatch(MAP, 'bomb', 'attack', 1, STILL);
    st.wallet.money = 9000;
    once(st, { buy: 'buzz' });
    once(st, { buy: 'lancer' });
    expect(st.loadout.primary?.id).toBe('lancer');
    expect(st.wallet.money).toBe(9000 - 2900);
    expect(st.drops).toHaveLength(0);
    st.loadout.primary!.mag -= 1;
    once(st, { sell: 'lancer' });
    expect(st.loadout.primary?.id).toBe('lancer');
    // 쏜 무기를 바꿔 사면 원래 무기는 발밑에 떨어진다
    once(st, { buy: 'viper' });
    expect(st.loadout.primary?.id).toBe('viper');
    expect(st.drops.map((d) => d.weapon.id)).toEqual(['lancer']);
  });

  it('방어구가 피해를 먼저 받는다(낙하 제외). 무거운 조끼는 가벼운 조끼 위에 살 수 있다', () => {
    const st = createMatch(MAP, 'bomb', 'attack', 1, STILL);
    st.wallet.money = 2000;
    once(st, { buy: 'light' });
    once(st, { buy: 'light' });
    expect(st.wallet.money).toBe(1600);
    once(st, { buy: 'heavy' });
    expect(st.player.armor).toBe(50);
    damagePlayer(st.player, 30, 'shot');
    expect(st.player.armor).toBe(20);
    expect(st.player.health).toBe(100);
    damagePlayer(st.player, 30, 'shot');
    expect(st.player.armor).toBe(0);
    expect(st.player.health).toBe(90);
    st.player.armor = 10;
    damagePlayer(st.player, 5, 'fall');
    expect(st.player.armor).toBe(10);
    expect(st.player.health).toBe(85);
  });

  it('라운드 보상: 이기면 3000 + 킬 200, 지면 1900부터 연패마다 500(최대 2900), 최대 9000', () => {
    expect([0, 1, 2, 3].map(lossReward)).toEqual([1900, 2400, 2900, 2900]);
    const st = createMatch(MAP, 'bomb', 'attack', 1, STILL);
    run(st, BOMB_MODE.buyTime + 0.05);
    const enemy = st.bots[0]!;
    const before = enemy.wallet.money;
    killEnemy(st);
    const ev = run(st, 0.1);
    expect(ev.some((e) => e.type === 'roundEnd' && e.winner === 'us')).toBe(true);
    expect(st.wallet.money).toBe(800 + ECONOMY.killReward + ECONOMY.winReward);
    expect(enemy.wallet.money).toBe(before + 1900);
    expect(st.lossStreak.them).toBe(1);
    st.wallet.money = 8900;
    run(st, BOMB_MODE.endTime + 0.1);
    expect(st.round).toBe(2);
    run(st, BOMB_MODE.buyTime + 0.05);
    killEnemy(st);
    run(st, 0.1);
    expect(st.wallet.money).toBe(ECONOMY.maxMoney);
    expect(st.lossStreak.them).toBe(2);
  });

  it('폭탄을 설치하면 공격팀 전원 +300', () => {
    const st = createMatch(MAP, 'bomb', 'attack', 1, STILL);
    run(st, BOMB_MODE.buyTime + 0.05);
    teleport(st, -26, 0, -11);
    const money = st.wallet.money;
    run(st, BOMB_MODE.plantTime + 0.1, { bombHeld: true });
    expect(st.bomb.status).toBe('planted');
    expect(st.wallet.money).toBe(money + ECONOMY.plantReward);
  });

  it('진영 교대 때 돈·무기·방어구가 처음으로, 연장은 라운드마다 5000', () => {
    const st = createMatch(MAP, 'bomb', 'attack', 1, STILL);
    st.wallet.money = 7000;
    giveWeapon(st.loadout, 'lancer');
    st.player.armor = 50;
    st.lossStreak.us = 3;
    startRound(MAP, st, BOMB_MODE.halfRounds + 1);
    expect(st.wallet.money).toBe(ECONOMY.startMoney);
    expect(st.loadout.primary).toBeNull();
    expect(st.player.armor).toBe(0);
    expect(st.lossStreak.us).toBe(0);
    startRound(MAP, st, BOMB_MODE.regulationRounds + 1);
    expect(st.wallet.money).toBe(ECONOMY.overtimeMoney);
    st.wallet.money = 100;
    startRound(MAP, st, BOMB_MODE.regulationRounds + 2);
    expect(st.wallet.money).toBe(ECONOMY.overtimeMoney);
  });

  it('살아남으면 무기·방어구·안 쓴 투척물을 가진다', () => {
    const st = createMatch(MAP, 'bomb', 'attack', 1, STILL);
    st.wallet.money = 5000;
    once(st, { buy: 'lancer' });
    once(st, { buy: 'heavy' });
    once(st, { buy: 'smoke' });
    st.player.armor = 30;
    startRound(MAP, st, 2);
    expect(st.loadout.primary?.id).toBe('lancer');
    expect(st.player.armor).toBe(30);
    expect(st.loadout.throwables.smoke).toBe(1);
    expect(st.wallet.buys).toHaveLength(0);
  });
});

describe('봇 구매(E2-13)', () => {
  it('팀 평균 돈으로 방식을 정한다', () => {
    expect(teamPlan(800, 1, true)).toBe('pistol');
    expect(teamPlan(5000, 4, false)).toBe('full');
    expect(teamPlan(2500, 4, false)).toBe('force');
    expect(teamPlan(1200, 4, false)).toBe('eco');
  });

  it('첫 라운드는 가벼운 조끼나 권총(호넷·스캐터·해머), 돈이 많으면 소총 + 무거운 조끼', () => {
    const st = createMatch(MAP, 'bomb', 'attack', 3, { teamSize: 5, ai: false });
    const enemies = st.bots.filter((b) => b.team === 'them');
    let pistols = 0;
    for (const b of enemies) {
      expect(b.loadout.primary).toBeNull();
      expect(b.wallet.money).toBeGreaterThanOrEqual(0);
      const sec = b.loadout.secondary!.id;
      expect(['spark', 'hornet', 'scatter', 'hammer']).toContain(sec);
      if (sec !== 'spark') pistols++;
      else expect(b.p.armor).toBe(25);
    }
    expect(pistols).toBeGreaterThan(0);
    for (const b of st.bots) b.wallet.money = 6000;
    startRound(MAP, st, 2);
    for (const b of st.bots) {
      expect(['lancer', 'viper']).toContain(b.loadout.primary?.id);
      expect(b.p.armor).toBe(50);
    }
  });
});

describe('떨어진 무기 줍기·버리기(§E-2-1)', () => {
  it('버리면 앞에 놓이고 1초 동안은 다시 줍지 않다가, 칸이 비어 있으면 저절로 줍는다', () => {
    const st = createMatch(MAP, 'bomb', 'attack', 1, STILL);
    giveWeapon(st.loadout, 'lancer');
    const ev = once(st, { drop: true });
    expect(ev.some((e) => e.type === 'weaponDrop' && e.weapon === 'lancer')).toBe(true);
    expect(st.loadout.primary).toBeNull();
    expect(st.loadout.current).toBe('secondary');
    const d = st.drops[0]!;
    expect(Math.hypot(d.pos[0] - st.player.x, d.pos[2] - st.player.z)).toBeCloseTo(DROPS.ahead, 1);
    // 버린 자리는 줍는 거리 밖이다. 그 위로 가도 1초 동안은 줍지 않는다
    run(st, 1.2);
    expect(st.loadout.primary).toBeNull();
    const t0 = st.drops[0]!;
    t0.lockLeft = 1;
    teleport(st, d.pos[0], d.pos[1], d.pos[2]);
    run(st, 0.5);
    expect(st.loadout.primary).toBeNull();
    const ev2 = run(st, 0.6);
    expect(ev2.some((e) => e.type === 'pickup' && e.id === 0)).toBe(true);
    expect(st.loadout.primary?.id).toBe('lancer');
    expect(st.drops).toHaveLength(0);
  });

  it('칼은 버리지 않는다. 칸이 차 있으면 "줍기"로 바꿔 들고 내 무기를 떨어뜨린다', () => {
    const st = createMatch(MAP, 'bomb', 'attack', 1, STILL);
    once(st, { selectSlot: 'melee' });
    run(st, 0.5);
    once(st, { drop: true });
    expect(st.drops).toHaveLength(0);
    giveWeapon(st.loadout, 'buzz');
    st.drops.push({ id: 99, weapon: { ...st.loadout.primary!, id: 'viper' }, pos: [st.player.x, st.player.y, st.player.z], owner: null, lockLeft: 0, life: Infinity });
    run(st, 0.2);
    expect(st.loadout.primary?.id).toBe('buzz');
    once(st, { pickup: true });
    expect(st.loadout.primary?.id).toBe('viper');
    expect(st.drops.map((d) => d.weapon.id)).toEqual(['buzz']);
  });

  it('폭파: 죽으면 주무기가 발밑에 떨어지고 다음 라운드는 기본 무기. 상대 봇은 더 비싼 무기를 줍는다', () => {
    const st = createMatch(MAP, 'bomb', 'attack', 1, STILL);
    run(st, BOMB_MODE.buyTime + 0.05);
    const enemy = st.bots[0]!;
    giveWeapon(st.loadout, 'viper');
    damagePlayer(st.player, 999, 'shot');
    run(st, 0.05);
    expect(st.drops.map((d) => d.weapon.id)).toEqual(['viper']);
    // 상대 봇이 그 자리에 가면 저절로 바꿔 든다(스파크뿐이면 주무기 칸이 비었다)
    Object.assign(enemy.p, { x: st.player.x, y: st.player.y, z: st.player.z });
    run(st, 0.05);
    expect(enemy.loadout.primary?.id).toBe('viper');
  });

  it('데스매치: 죽어도 무기를 떨어뜨리지 않고 버리기도 안 된다. 부활하면 같은 무기', () => {
    const st = createMatch(MAP, 'tdm', 'attack', 1, STILL);
    giveWeapon(st.loadout, 'lancer');
    once(st, { drop: true });
    expect(st.drops).toHaveLength(0);
    expect(st.loadout.primary?.id).toBe('lancer');
    damagePlayer(st.player, 999, 'shot');
    run(st, 0.05);
    expect(st.drops).toHaveLength(0);
    run(st, 5);
    expect(st.player.alive).toBe(true);
    expect(st.loadout.primary?.id).toBe('lancer');
  });

  it('폭탄 버리기: 앞에 떨어뜨리고 1초 동안은 다시 줍지 않는다', () => {
    const st = createMatch(MAP, 'bomb', 'attack', 1, STILL);
    expect(st.bomb.carrier).toBe(0);
    once(st, { dropBomb: true });
    expect(st.bomb.status).toBe('dropped');
    const [bx, by, bz] = st.bomb.pos;
    teleport(st, bx, by, bz);
    run(st, 0.5);
    expect(st.bomb.status).toBe('dropped');
    run(st, 0.6);
    expect(st.bomb.status).toBe('carried');
    expect(st.bomb.carrier).toBe(0);
  });
});

describe('네트워크 입력(구매·버리기)', () => {
  it('사기·되팔기·버리기·줍기가 왕복한다', () => {
    const base: NetInput = {
      ...emptyInput(), ...emptyCombatInput(), ...NO_ITEM_INPUT, bombHeld: false, pick: null,
    };
    for (const item of SHOP_ITEMS) {
      expect(decodeInput(encodeInput(1, { ...base, buy: item }))!.input.buy).toBe(item);
      expect(decodeInput(encodeInput(1, { ...base, sell: item }))!.input.sell).toBe(item);
    }
    const d = decodeInput(encodeInput(2, { ...base, drop: true, dropBomb: true, pickup: true }))!.input;
    expect([d.drop, d.dropBomb, d.pickup, d.buy, d.sell]).toEqual([true, true, true, null, null]);
    expect(decodeInput([1, 0, 0, 0, 0, 0, -1, -1, -1, 999, -1])!.input.buy).toBeNull();
  });
});
