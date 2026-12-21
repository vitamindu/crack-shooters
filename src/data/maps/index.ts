/** 경기 맵 목록(§G-1-2 G2-5). 메뉴·로비의 맵 선택과 서버 방이 이 목록을 쓴다 */
import type { MapData } from '../../game/map';
import type { MatchMode } from '../../game/match';
import { CINDERFORGE_MAP } from './cinderforge';
import { DUNEGATE_MAP } from './dunegate';
import { SALTYARD_MAP } from './saltyard';
import { SHADE_MAP } from './shade';
import { SUNSHRINE_MAP } from './sunshrine';
import { TIDEWORKS_MAP } from './tideworks';
import { TWINROOF_MAP } from './twinroof';

export const MATCH_MAPS: readonly MapData[] = [
  TWINROOF_MAP, SALTYARD_MAP, SHADE_MAP, DUNEGATE_MAP, SUNSHRINE_MAP, TIDEWORKS_MAP, CINDERFORGE_MAP,
];
export type MatchMapId = 'twinroof' | 'saltyard' | 'shade' | 'dunegate' | 'sunshrine' | 'tideworks' | 'cinderforge';
export const DEFAULT_MAP_ID: MatchMapId = 'twinroof';

export function isMatchMapId(v: unknown): v is MatchMapId {
  return typeof v === 'string' && MATCH_MAPS.some((m) => m.id === v);
}

/** id로 경기 맵(없으면 기본 맵) */
export function matchMapById(id: string | undefined): MapData {
  return MATCH_MAPS.find((m) => m.id === id) ?? MATCH_MAPS[0]!;
}

const BOTH: readonly MatchMode[] = ['bomb', 'tdm'];
const TDM_ONLY: readonly MatchMode[] = ['tdm'];

/** 메뉴·로비에 보일 이름과 설명, 할 수 있는 모드(데스매치 전용 맵은 폭파 지점이 없다) */
export const MAP_INFO: Readonly<Record<MatchMapId, { name: string; sub: string; modes: readonly MatchMode[] }>> = {
  twinroof: { name: 'TWINROOF', sub: '지점 2개 · 옥상·골목', modes: BOTH },
  saltyard: { name: 'SALTYARD', sub: '지점 3개 · 컨테이너 야드', modes: BOTH },
  shade: { name: 'SHADE', sub: '지점 2개 · 도심·수직 타워', modes: BOTH },
  dunegate: { name: 'DUNEGATE', sub: '지점 2개 · 사막·더블 도어', modes: BOTH },
  sunshrine: { name: 'SUNSHRINE', sub: '지점 2개 · 고대 사원·큰 맵', modes: BOTH },
  tideworks: { name: 'TIDEWORKS', sub: '데스매치 전용 · 수로·다리', modes: TDM_ONLY },
  cinderforge: { name: 'CINDERFORGE', sub: '데스매치 전용 · 용광로·고가 통로', modes: TDM_ONLY },
};

/** 이 맵에서 이 모드를 할 수 있나 */
export function mapAllowsMode(id: string, mode: MatchMode): boolean {
  return isMatchMapId(id) && MAP_INFO[id].modes.includes(mode);
}

/** 모드에 맞는 맵 id. 안 맞으면 기본 맵(모든 모드 가능) */
export function mapForMode(id: string, mode: MatchMode): MatchMapId {
  return mapAllowsMode(id, mode) ? (id as MatchMapId) : DEFAULT_MAP_ID;
}
