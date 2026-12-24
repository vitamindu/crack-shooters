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

/** 요원 선택 창에 나오는 순서. 처음에는 맨 앞이 골라져 있다 */
export const AGENT_ORDER: readonly AgentId[] = ['h', 'soldier'];

export function isAgentId(v: unknown): v is AgentId {
  return typeof v === 'string' && (AGENT_ORDER as readonly string[]).includes(v);
}

/** 온라인에서 요원을 고르는 시간(초). 모두 확정하면 바로 시작한다 */
export const AGENT_PICK_TIME = 20;
