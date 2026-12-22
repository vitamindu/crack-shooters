/**
 * 경기 기록(§J-5): 선수마다 킬·데스·어시스트·준 피해·머리 킬·설치·해체, 점수와 MVP.
 * 순수 데이터와 함수만 둔다(엔진·서버·화면 공용).
 */
import { STATS } from '../data/match';
import type { Team } from './score';

export interface FighterStats {
  id: number;
  name: string;
  team: Team;
  kills: number;
  deaths: number;
  assists: number;
  damage: number;
  headKills: number;
  plants: number;
  defuses: number;
  /** 경기 중 나갔다 */
  left: boolean;
}

/** 무기 하나로 낸 킬과 준 피해(전적 상세 O-10) */
export interface WeaponTally {
  kills: number;
  damage: number;
}

export interface StatsBook {
  byId: Record<number, FighterStats>;
  /** 선수 id → 무기(또는 'grenade') → 킬·피해. 경기 중에는 보내지 않고 전적에만 쓴다 */
  weapons: Record<number, Record<string, WeaponTally>>;
  /** 피해자 id → (때린 사람 id → 이번 목숨에 준 피해). 어시스트 계산용 */
  life: Record<number, Record<number, number>>;
  /** 바뀔 때마다 늘어난다(온라인 전송용) */
  version: number;
}

export function emptyBook(): StatsBook {
  return { byId: {}, weapons: {}, life: {}, version: 0 };
}

function tally(book: StatsBook, id: number, weapon: string): WeaponTally {
  return ((book.weapons[id] ??= {})[weapon] ??= { kills: 0, damage: 0 });
}

export function addFighter(book: StatsBook, id: number, name: string, team: Team): void {
  book.byId[id] ??= { id, name, team, kills: 0, deaths: 0, assists: 0, damage: 0, headKills: 0, plants: 0, defuses: 0, left: false };
  book.version++;
}

/** 상대에게 준 피해(체력+방어구가 실제로 깎인 양) */
export function noteDamage(book: StatsBook, attacker: number, victim: number, amount: number, weapon?: string): void {
  const a = book.byId[attacker];
  if (!a || amount <= 0) return;
  a.damage += amount;
  if (weapon) tally(book, attacker, weapon).damage += amount;
  const life = (book.life[victim] ??= {});
  life[attacker] = (life[attacker] ?? 0) + amount;
  book.version++;
}

/** 죽음: 킬·데스·어시스트. killer가 null이면 낙하·자폭 등 */
export function noteDeath(book: StatsBook, victim: number, killer: number | null, head: boolean, left = false, weapon?: string): void {
  const v = book.byId[victim];
  if (v) {
    if (left) v.left = true;
    else v.deaths++;
  }
  const k = killer !== null ? book.byId[killer] : undefined;
  if (k && v && k.team !== v.team) {
    k.kills++;
    if (head) k.headKills++;
    if (weapon) tally(book, k.id, weapon).kills++;
  }
  for (const id of Object.keys(book.life[victim] ?? {}).map(Number)) {
    const a = book.byId[id];
    if (!a || id === killer || (v && a.team === v.team)) continue;
    a.assists++;
  }
  delete book.life[victim];
  book.version++;
}

export function notePlant(book: StatsBook, id: number): void {
  const s = book.byId[id];
  if (s) s.plants++;
  book.version++;
}

export function noteDefuse(book: StatsBook, id: number): void {
  const s = book.byId[id];
  if (s) s.defuses++;
  book.version++;
}

/** 새 목숨(라운드 시작·부활): 어시스트 기록을 비운다 */
export function clearLives(book: StatsBook): void {
  book.life = {};
}

export function statsScore(s: FighterStats): number {
  return s.kills * STATS.killScore + s.assists * STATS.assistScore + Math.round(s.damage) * STATS.damageScore
    + s.plants * STATS.plantScore + s.defuses * STATS.defuseScore;
}

/** 점수 높은 순(같으면 킬 많은 순, 그다음 id) */
export function ranked(list: readonly FighterStats[]): FighterStats[] {
  return [...list].sort((a, b) => statsScore(b) - statsScore(a) || b.kills - a.kills || a.id - b.id);
}

/** MVP: 이긴 팀(무승부면 전체)에서 점수가 가장 높은 사람. 나간 사람은 제외 */
export function mvpOf(list: readonly FighterStats[], winner: Team | 'draw' | null): number | null {
  const pool = list.filter((s) => !s.left && (winner === null || winner === 'draw' || s.team === winner));
  return ranked(pool)[0]?.id ?? null;
}
