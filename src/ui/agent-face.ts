/**
 * 경기 안에서 쓰는 요원 초상화 칸(§P P-6). 우리 팀은 오른쪽, 상대 팀은 왼쪽을 본다(좌우반전).
 * 경기 밖(친구·로비·전적)은 프로필 사진(avatars.ts)을 그대로 쓴다.
 */
import type { AgentId } from '../data/agents';
import type { Team } from '../game/score';
import { renderAgentPhoto } from '../render/agent-photo';

export function agentFace(agent: AgentId, team: Team, cls: string, parent?: HTMLElement): HTMLDivElement {
  const d = document.createElement('div');
  d.className = `agent-face ${cls}${team === 'them' ? ' flip' : ''}`;
  d.dataset.agent = agent;
  d.style.backgroundImage = `url("${renderAgentPhoto(agent, 'face')}")`;
  parent?.appendChild(d);
  return d;
}
