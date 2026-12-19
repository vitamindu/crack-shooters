import { SIM } from '../../../src/data/movement';
import { box, type Ladder, type MapBox, type World } from '../../../src/game/map';
import { createPlayer, emptyInput, stepPlayer, type PlayerEvent, type PlayerInput, type PlayerState } from '../../../src/game/player';

export const DT = 1 / SIM.tickRate;

export const FLOOR = box(-50, -1, -50, 50, 0, 50, 'floor');

export function world(boxes: MapBox[], ladders: Ladder[] = []): World {
  return { boxes: [FLOOR, ...boxes], ladders };
}

export function player(x = 0, y = 0, z = 0, yaw = 0): PlayerState {
  return createPlayer({ pos: [x, y, z], yaw });
}

/** seconds 동안 같은 입력으로 진행. jump는 첫 틱에만 넣는다 */
export function run(
  w: World, s: PlayerState, seconds: number, input: Partial<PlayerInput> = {},
): PlayerEvent[] {
  const events: PlayerEvent[] = [];
  const ticks = Math.round(seconds / DT);
  for (let i = 0; i < ticks; i++) {
    const inp = { ...emptyInput(), yaw: s.yaw, ...input };
    if (i > 0) inp.jump = false;
    events.push(...stepPlayer(w, s, inp, DT));
  }
  return events;
}
