/** 캐릭터(§P). 체력·속도·히트박스는 모두 같고, 작은 능력 하나와 겉모습만 다르다 */
export type AgentId = 'soldier' | 'h';

/** 체력 자동 재생: 마지막 피해 뒤 delay초가 지나면 interval초마다 1씩. 방어구는 회복하지 않는다 */
export interface Regen {
  delay: number;
  interval: number;
}

export interface AgentDef {
  id: AgentId;
  name: string;
  /** 능력 설명(화면용) */
  skill: string;
  regen: Regen | null;
}

export const AGENTS: Readonly<Record<AgentId, AgentDef>> = {
  soldier: { id: 'soldier', name: '대원', skill: '능력 없음', regen: null },
  h: {
    id: 'h', name: 'AGENT H',
    skill: '10초 동안 피해를 받지 않으면 체력이 0.3초에 1씩 회복된다(방어구 제외)',
    regen: { delay: 10, interval: 0.3 },
  },
};
