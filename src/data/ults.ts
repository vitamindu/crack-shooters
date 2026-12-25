/** 궁극기 수치(docs/00-spec.md §P-1). 바꾸면 문서도 같이 고친다. */

export type UltId = 'undying' | 'blades' | 'opus' | 'rift' | 'rocket' | 'scan';

export const ULT = {
  /** 데스매치: 상대에게 준 피해가 이만큼이면 100%. 저절로 차지 않는다 */
  tdmDamage: 750,
  /** 폭파: 킬·죽음·설치·해체마다 1점, 이만큼이면 100% */
  points: 6,
  /** AGENT H: time초 안에 죽거나 시간이 다 되면 표식에서 rebirth초에 걸쳐 되살아난다 */
  undying: { time: 15, rebirth: 1.1 },
  /** GANGDU: 떼면 하나, hold초 누르고 있으면 남은 것 전부(burst도로 퍼져서) */
  blades: { hold: 0.22, burst: 3.2 },
  /** LEE: 처치한 자리의 둔화 장판. slow는 이동 속도 배율 */
  opus: { radius: 3.5, time: 5, slow: 0.5 },
  /** MR. PIG: 폭 2×half, 길이 range를 한꺼번에 덮는 파동(show초 동안 보인다). after는 승부가 난 뒤 돌아오기까지(초) */
  rift: { half: 2, height: 3, range: 36, show: 0.5, time: 15, barrier: 2, after: 1.2, settle: 0.4 },
  /** DR. WOO: full(m) 안은 피해 그대로, 바깥으로 갈수록 edge까지 준다. self는 자기가 맞을 때 배율 */
  rocket: { time: 10, speed: 32, gravity: 5, damage: 150, full: 3, radius: 5, edge: 60, self: 0.5 },
  /** MUSEONG: reach(m) 안의 시체 표식을 cone도 안으로 조준. first초 뒤, 다시 again초 뒤 적 위치를 show초 동안 보여 준다 */
  scan: { reach: 12, cone: 8, corpse: 10, first: 2, again: 4, show: 2.5 },
} as const;
