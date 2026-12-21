/** 맵 데이터 형식과 충돌 월드. 맵은 박스 조립(docs/00-spec.md G2). */

export type Vec3 = readonly [number, number, number];

export interface Aabb {
  readonly min: Vec3;
  readonly max: Vec3;
  /** 얇은 벽: 총알이 관통한다(docs/00-spec.md E1-14) */
  readonly thin?: boolean;
}

/** 렌더용 재질 키(색은 렌더가 정한다) */
export type MaterialKey =
  | 'floor' | 'wall' | 'crate' | 'concrete' | 'trim' | 'metal' | 'plank' | 'brick' | 'asphalt' | 'roof'
  /** 컨테이너(골판 철판, 세 가지 색) */
  | 'cargoRed' | 'cargoTeal' | 'cargoOchre'
  /** SHADE 도심 테마(아스팔트 보도, 코랄 고층 빌딩, 세이지 철판 상가, 화이트 모던 타워) */
  | 'shadeRoad' | 'shadeCoral' | 'shadeSage' | 'shadeTower'
  /** 물·불·사원 테마(TIDEWORKS·CINDERFORGE·SUNSHRINE). water·lava는 바닥 장식(밟아도 효과 없음) */
  | 'water' | 'tideFloor' | 'tideWall' | 'tank'
  | 'lava' | 'forgeFloor' | 'forgeWall' | 'iron'
  | 'templeGround' | 'templeStone' | 'templeMoss' | 'gold';

export interface MapBox extends Aabb {
  readonly mat: MaterialKey;
}

/** 사다리·로프: 이 부피 안에서 오르내린다. normal은 벽에서 바깥(타는 사람 쪽) 방향(x, z) */
export interface Ladder extends Aabb {
  readonly normal: readonly [number, number];
  /** 외형 구분(생략 시 'ladder'). 물리 판정은 동일하다 */
  readonly style?: 'ladder' | 'rope';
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
  /** 연습용 표적(없으면 빈 배열) */
  readonly dummies: readonly DummySpawn[];
  /** 경기(폭파·데스매치)용 배치. 없으면 연습 전용 맵 */
  readonly match?: MatchLayout;
}

export type Side = 'attack' | 'defend';

/** 폭파 지점 이름. 맵마다 2~3개(§G-1-2 G2-6) */
export type SiteId = 'A' | 'B' | 'C';

export interface BombSite {
  readonly id: SiteId;
  /** 이 부피 안(발 위치)에서 설치할 수 있다 */
  readonly zone: Aabb;
  /** 봇이 설치하러 가는 자리(이 근처 웨이포인트) */
  readonly plant: Vec3;
}

export interface MatchLayout {
  readonly spawns: Readonly<Record<Side, readonly Spawn[]>>;
  /** 구매 단계에만 있는 스폰 장벽 */
  readonly barriers: Readonly<Record<Side, readonly MapBox[]>>;
  readonly sites: readonly BombSite[];
  /** 봇 길찾기 그래프(K2). 사다리는 넣지 않는다 */
  readonly nav: NavGraph;
  /** 공격 봇이 지점으로 갈 때 거쳐 가는 노드(지점별 길) */
  readonly lanes: Readonly<Partial<Record<SiteId, string>>>;
  /** 공격 봇 절반이 거쳐 가는 중앙 노드 */
  readonly mid: string;
}

/** 웨이포인트. hold가 있으면 지키는 자리(그 방향을 본다) */
export interface NavNode {
  readonly id: string;
  readonly pos: Vec3;
  readonly hold?: { readonly area: SiteId | 'mid'; readonly yaw: number };
}

export interface NavGraph {
  readonly nodes: readonly NavNode[];
  /** 양방향 연결(노드 id 쌍) */
  readonly links: readonly (readonly [string, string])[];
}

export interface World {
  readonly boxes: readonly Aabb[];
  readonly ladders: readonly Ladder[];
}

export function worldFromMap(map: MapData): World {
  return { boxes: map.boxes, ladders: map.ladders };
}

/** 맵 작성용: 두 꼭짓점으로 박스를 만든다 */
export function box(
  x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, mat: MaterialKey, thin = false,
): MapBox {
  return {
    min: [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)],
    max: [Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)],
    mat,
    ...(thin ? { thin: true } : {}),
  };
}

/** 표적(허수아비) 배치 */
export interface DummySpawn {
  readonly pos: Vec3;
  readonly yaw: number;
  readonly crouched?: boolean;
  /** 좌우로 움직이는 허수아비: 축과 범위(월드 좌표) */
  readonly move?: { readonly axis: 'x' | 'z'; readonly min: number; readonly max: number };
}
