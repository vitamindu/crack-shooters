/** 경기 맵 목록(§G-1-2 G2-5). 메뉴·로비의 맵 선택과 서버 방이 이 목록을 쓴다 */
import type { MapData } from '../../game/map';
import { DUNEGATE_MAP } from './dunegate';
import { SALTYARD_MAP } from './saltyard';
import { SHADE_MAP } from './shade';
import { TWINROOF_MAP } from './twinroof';

export const MATCH_MAPS: readonly MapData[] = [TWINROOF_MAP, SALTYARD_MAP, SHADE_MAP, DUNEGATE_MAP];
export type MatchMapId = 'twinroof' | 'saltyard' | 'shade' | 'dunegate';
export const DEFAULT_MAP_ID: MatchMapId = 'twinroof';

export function isMatchMapId(v: unknown): v is MatchMapId {
  return typeof v === 'string' && MATCH_MAPS.some((m) => m.id === v);
}

/** id로 경기 맵(없으면 기본 맵) */
export function matchMapById(id: string | undefined): MapData {
  return MATCH_MAPS.find((m) => m.id === id) ?? MATCH_MAPS[0]!;
}

/** 메뉴·로비에 보일 이름과 설명 */
export const MAP_INFO: Readonly<Record<MatchMapId, { name: string; sub: string }>> = {
  twinroof: { name: 'TWINROOF', sub: '지점 2개 · 옥상·골목' },
  saltyard: { name: 'SALTYARD', sub: '지점 3개 · 컨테이너 야드' },
  shade: { name: 'SHADE', sub: '지점 2개 · 도심·수직 타워' },
  dunegate: { name: 'DUNEGATE', sub: '지점 2개 · 사막·더블 도어' },
};
