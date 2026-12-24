/** 요원 사진(§P): 게임과 같은 캐릭터 모델을 스튜디오 조명으로 찍어 PNG Data URL로 만든다. 한 번 찍으면 다시 쓴다 */
import * as THREE from 'three';
import type { AgentId } from '../data/agents';
import { HITBOX } from '../data/hitbox';
import { buildOperator, disposeOperator } from './models/operator';
import { ensureStudio } from './weapon-thumbnail';

export type AgentShot = 'body' | 'face';

const cache = new Map<string, string>();
const SHOTS: Record<AgentShot, { w: number; h: number; y: number; dist: number; fov: number; turn: number }> = {
  /** 머리부터 허리까지 */
  body: { w: 900, h: 900, y: 1.335, dist: 3.4, fov: 16.5, turn: 0.34 },
  face: { w: 240, h: 240, y: HITBOX.head.center[1] + 0.01, dist: 1.9, fov: 13, turn: 0.3 },
};

export function renderAgentPhoto(agent: AgentId, shot: AgentShot): string {
  const key = `${agent}:${shot}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const studio = ensureStudio();
  if (!studio) return '';
  const s = SHOTS[shot];
  const { renderer, scene } = studio;
  renderer.setSize(s.w, s.h, false);
  const rig = buildOperator('us', agent);
  // 앞(-z)이 카메라(+z)를 보게 돌리고 살짝 비스듬히
  rig.root.rotation.y = Math.PI + s.turn;
  // 총을 내려 들어 얼굴과 가슴이 보이게
  rig.arms.rotation.x = -0.32;
  scene.add(rig.root);
  const cam = new THREE.PerspectiveCamera(s.fov, s.w / s.h, 0.1, 20);
  cam.position.set(0, s.y + 0.05, s.dist);
  cam.lookAt(0, s.y, 0);
  renderer.render(scene, cam);
  const url = renderer.domElement.toDataURL('image/png');
  scene.remove(rig.root);
  disposeOperator(rig);
  cache.set(key, url);
  return url;
}
