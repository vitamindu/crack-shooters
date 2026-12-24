import type { UltId } from './ults';
/** 캐릭터(§P). 체력·속도·히트박스는 모두 같고, 작은 능력 하나와 겉모습만 다르다 */
/** soldier는 봇과 연습장의 헬멧 쓴 모습. 고를 수는 없다 */
export type AgentId = 'soldier' | 'h' | 'gangdu' | 'lee' | 'pig' | 'woo' | 'museong';

/** 체력 자동 재생: 마지막 피해 뒤 delay초가 지나면 interval초마다 1씩. 방어구는 회복하지 않는다 */
export interface Regen {
  delay: number;
  interval: number;
}

/** 대쉬: 라운드(데스매치는 부활)마다 한 번. time초 동안 speed(m/s)로 미끄러지고, 쓴 뒤 kills킬을 하면 다시 쓸 수 있다 */
export interface Dash {
  time: number;
  speed: number;
  kills: number;
}

/**
 * 앵커: 손에 들고 reach(m) 안에 하나를 세워 두고, range(m) 안에서 버튼을 누르면 그 자리로 순간이동한다. 앵커는 남는다.
 * 상대만 부술 수 있다(내구도 hp). arm·cooldown·broken은 설치한 뒤, 이동한 뒤, 부서진 뒤 다시 쓰기까지(초).
 */
export interface AnchorSkill {
  reach: number;
  range: number;
  hp: number;
  arm: number;
  cooldown: number;
  broken: number;
  /** 버튼을 누르고 손가락을 튕겨 이동하기까지(초) */
  snap: number;
  /** 이동한 직후 총을 못 쏘는 시간(초) */
  settle: number;
}

/** 보호막: 라운드(부활)마다 한 번. time초 안에 받는 상대 공격 한 번을 막고 사라진다(낙하·설치 폭탄은 못 막는다) */
export interface ShieldSkill {
  time: number;
  /** 쓴 뒤 이만큼 킬하면 다시 쓸 수 있다 */
  kills: number;
}

/** 화염병: 라운드(부활)마다 한 번. 바닥에 닿으면 radius(m) 불길이 duration초 동안 tick초마다 상대를 damage만큼 태우고, 던진 사람은 heal만큼 회복한다 */
export interface MolotovSkill {
  /** 던진 뒤 이만큼 킬하면 다시 쓸 수 있다 */
  kills: number;
  radius: number;
  duration: number;
  tick: number;
  damage: number;
  heal: number;
  /** 불 속에 있는 상대의 이동 속도 배율 */
  slow: number;
  /** 던지거나 도로 넣은 뒤 총을 못 쏘는 시간(초) */
  settle: number;
}

/**
 * 와이어 트랩: 목숨마다 count개. reach(m) 안의 벽에서 맞은편 벽까지 span(m)을 넘지 않게 친다. 킬로 돌아오지 않는다.
 * 상대가 닿으면 hold초 동안 leash(m) 안에 묶이고 점프 높이가 jump배가 된다. 그 안에 장치를 못 부수면 concuss초 동안 뇌진탕(이동 move배, 연사 fire배).
 */
export interface TrapSkill {
  count: number;
  reach: number;
  span: number;
  /** 줄 높이는 조준한 곳 그대로. 바닥에서 이 범위(m) 안 */
  low: number;
  high: number;
  hold: number;
  leash: number;
  jump: number;
  concuss: number;
  move: number;
  fire: number;
  /** 작동한 뒤 다시 켜지기까지(초) */
  rearm: number;
  /** 상대에게는 이 거리(m) 안에서만 흐리게 보인다 */
  near: number;
  /** 치거나 도로 넣은 뒤 총을 못 쏘는 시간(초) */
  settle: number;
}

export interface AgentDef {
  id: AgentId;
  name: string;
  /** 능력 설명(화면용) */
  skill: string;
  regen: Regen | null;
  dash: Dash | null;
  anchor: AnchorSkill | null;
  shield?: ShieldSkill;
  molotov?: MolotovSkill;
  trap?: TrapSkill;
  /** 궁극기(§P-1) */
  ult?: { id: UltId; name: string; text: string };
}

export const AGENTS: Readonly<Record<AgentId, AgentDef>> = {
  soldier: { id: 'soldier', name: '봇', skill: '능력 없음', regen: null, dash: null, anchor: null },
  h: {
    id: 'h', name: 'AGENT H',
    skill: '10초 동안 피해를 받지 않으면 체력이 0.3초에 1씩 회복된다(방어구 제외)',
    regen: { delay: 10, interval: 0.3 },
    dash: null,
    anchor: null,
    ult: { id: 'undying', name: '불사의 표식', text: '그 자리에 생명의 표식을 남기고 15초 동안 불사가 된다. 죽거나 시간이 다 되면 체력이 가득 찬 채 표식에서 되살아난다' },
  },
  gangdu: {
    id: 'gangdu', name: 'GANGDU',
    skill: '라운드마다 한 번 미는 방향으로 빠르게 대쉬한다. 대쉬 중에는 다른 행동을 할 수 없고, 쓴 뒤 2킬을 하면 다시 쓸 수 있다',
    regen: null,
    dash: { time: 0.3, speed: 25, kills: 2 },
    anchor: null,
    ult: { id: 'blades', name: '칼바람', text: '던지는 칼날 5개를 든다. 톡 치면 하나, 꾹 누르면 남은 것을 한꺼번에 던지고, 적을 처치하면 다시 5개가 된다' },
  },
  lee: {
    id: 'lee', name: 'LEE',
    skill: '앵커를 들고 자리를 골라 설치한다. 15m 안에 있으면 손가락을 튕겨 그 자리로 순간이동한다(20초마다). 앵커는 상대에게 한 대만 맞아도 부서진다',
    regen: null,
    dash: null,
    anchor: { reach: 4, range: 15, hp: 1, arm: 1, cooldown: 20, broken: 20, snap: 0.15, settle: 0.3 },
    ult: { id: 'opus', name: '명품', text: '롱샷만큼 강한 5발짜리 저격총을 꺼낸다. 이 총으로 처치한 자리에는 상대를 느리게 하는 장판이 남는다' },
  },
  pig: {
    id: 'pig', name: 'MR. PIG',
    skill: '라운드마다 한 번 보호막을 두른다. 10초 안에 받는 상대 공격 한 번을 완전히 막아 준다(낙하·설치 폭탄 제외). 2킬하면 다시 쓸 수 있다',
    regen: null, dash: null, anchor: null,
    shield: { time: 10, kills: 2 },
    ult: { id: 'rift', name: '결투장', text: '벽을 뚫고 나아가는 파동을 쏜다. 처음 맞은 적과 다른 차원에서 능력 없이 1대1로 싸운다. 15초 안에 승부가 안 나면 둘 다 죽는다' },
  },
  woo: {
    id: 'woo', name: 'DR. WOO',
    skill: '라운드마다 한 번 화염병을 꺼내 던진다. 불길은 5초 동안 상대를 태우고 느리게 하며, 던진 자신은 그 안에서 체력을 회복한다(방어구 제외). 2킬하면 다시 쓸 수 있다',
    regen: null, dash: null, anchor: null,
    molotov: { kills: 2, radius: 1.8, duration: 5, tick: 0.25, damage: 5, heal: 3, slow: 0.6, settle: 0.3 },
    ult: { id: 'rocket', name: '물감포', text: '10초 동안 물감포를 들고 포탄 한 발을 쏜다. 맞으면 방어구를 입어도 한 방이다' },
  },
  museong: {
    id: 'museong', name: 'MUSEONG',
    skill: '벽과 벽 사이에 와이어 트랩을 친다(2개). 걸린 상대는 줄에 묶여 벽 너머로도 보이고, 1.5초 안에 벽의 장치를 못 부수면 뇌진탕에 걸린다. 줄 높이는 조준한 곳에 맞춰지고, 상대는 점프하거나 숙여서 피할 수 있다',
    regen: null, dash: null, anchor: null,
    trap: { count: 2, reach: 4, span: 10, low: 0.15, high: 2.5, hold: 1.5, leash: 1, jump: 0.3, concuss: 3, move: 0.3, fire: 0.2, rearm: 5, near: 4, settle: 0.3 },
    ult: { id: 'scan', name: '업로드', text: '가까운 적 시체 표식을 조준하고 쓴다. 2초 뒤와 다시 4초 뒤에 모든 적의 위치가 드러난다' },
  },
};

/** 요원 선택 창에 나오는 순서. 처음에는 맨 앞이 골라져 있다 */
export const AGENT_ORDER: readonly AgentId[] = ['h', 'gangdu', 'lee', 'pig', 'woo', 'museong'];

export function isAgentId(v: unknown): v is AgentId {
  return typeof v === 'string' && (AGENT_ORDER as readonly string[]).includes(v);
}

/** 온라인에서 요원을 고르는 시간(초). 모두 확정하면 바로 시작한다 */
export const AGENT_PICK_TIME = 20;
