/** 맵 데이터 형식과 충돌 월드. 맵은 박스 조립(docs/00-spec.md G2). */

export type Vec3 = readonly [number, number, number];

export interface Aabb {
  readonly min: Vec3;
  readonly max: Vec3;
}

/** 렌더용 재질 키(색은 렌더가 정한다) */
export type MaterialKey = 'floor' | 'wall' | 'crate' | 'concrete' | 'trim' | 'metal';

export interface MapBox extends Aabb {
  readonly mat: MaterialKey;
}

/** 사다리: 이 부피 안에서 사다리를 탄다. normal은 벽에서 바깥(타는 사람 쪽) 방향(x, z) */
export interface Ladder extends Aabb {
  readonly normal: readonly [number, number];
}

export interface Spawn {
  readonly pos: Vec3;
  readonly yaw: number;
}

export interface MapData {
  readonly id: string;
  readonly name: string;
  readonly boxes: readonly MapBox[];
  readonly ladders: readonly Ladder[];
  readonly spawns: readonly Spawn[];
}

export interface World {
  readonly boxes: readonly Aabb[];
  readonly ladders: readonly Ladder[];
}

export function worldFromMap(map: MapData): World {
  return { boxes: map.boxes, ladders: map.ladders };
}

/** 맵 작성용: 두 꼭짓점으로 박스를 만든다 */
export function box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, mat: MaterialKey): MapBox {
  return {
    min: [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)],
    max: [Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)],
    mat,
  };
}
