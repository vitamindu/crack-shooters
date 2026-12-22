import { describe, expect, it } from 'vitest';
import { matchMapById } from '../../../src/data/maps/index';
import { worldFromMap } from '../../../src/game/map';
import { EnemySpotter, SPOTTING, type Watcher } from '../../../src/game/spotting';
import { createPlayer } from '../../../src/game/player';
import { createSmoke } from '../../../src/game/throwables';

const world = worldFromMap(matchMapById('twinroof'));
const at = (x: number, z: number) => createPlayer({ pos: [x, 0, z], yaw: 0 });
/** 북쪽(-z)을 본다 */
const me = (over: Partial<Watcher> = {}): Watcher => ({ p: at(0, 15), yaw: 0, fovDeg: 100, blind: false, ...over });

describe('지도에 적 찍기 (D2-16)', () => {
  it('보이는 적은 따라가며 찍히고, 놓치면 마지막 자리에 남았다가 사라진다', () => {
    const s = new EnemySpotter();
    const foe = { id: 7, p: at(0, 5) };
    expect(s.update(0, world, [], [me()], [foe])).toEqual([{ id: 7, x: 0, z: 5, seen: true }]);
    foe.p.z = 6;
    expect(s.update(0.02, world, [], [me()], [foe])[0]).toMatchObject({ z: 6, seen: true });
    // 등을 돌리면 그 자리에 '?'. 적이 움직여도 표시는 안 움직인다
    const away = me({ yaw: Math.PI });
    expect(s.update(0.2, world, [], [away], [foe])[0]).toMatchObject({ z: 6, seen: false });
    foe.p.z = 2;
    expect(s.update(5, world, [], [away], [foe])[0]).toMatchObject({ z: 6, seen: false });
    expect(s.update(SPOTTING.memory + 1, world, [], [away], [foe])).toEqual([]);
  });

  it('한 번도 못 본 적, 연막 너머, 눈먼 사람이 보는 적은 안 찍힌다', () => {
    const foe = { id: 7, p: at(0, 5) };
    expect(new EnemySpotter().update(0, world, [], [me({ yaw: Math.PI })], [foe])).toEqual([]);
    expect(new EnemySpotter().update(0, world, [createSmoke(1, 0, 1, 10)], [me()], [foe])).toEqual([]);
    expect(new EnemySpotter().update(0, world, [], [me({ blind: true })], [foe])).toEqual([]);
  });

  it('아군이 보면 찍히고, 죽은 아군은 못 본다. 적이 죽으면 표시도 지운다', () => {
    const s = new EnemySpotter();
    const foe = { id: 7, p: at(0, 5) };
    const ally = me();
    const back = me({ yaw: Math.PI });
    expect(s.update(0, world, [], [back, ally], [foe])).toHaveLength(1);
    ally.p.alive = false;
    expect(s.update(1, world, [], [back, ally], [foe])[0]?.seen).toBe(false);
    foe.p.alive = false;
    expect(s.update(1.2, world, [], [back, ally], [foe])).toEqual([]);
  });
});
