/**
 * 타이틀·로비 화면 배경용 3D 시네마틱 카메라.
 * TWINROOF 전장 상공을 천천히 선회하며 A/B 지점과 중앙 수직 구조를 비춘다.
 */
import type { CameraPose } from './scene';

const ORBIT_RADIUS_X = 25;
const ORBIT_RADIUS_Z = 20;
const BASE_HEIGHT = 15.5;
const HEIGHT_SWAY = 2.2;
const TARGET_Y = 2.2;
/** 1바퀴 약 64초 */
const ANGULAR_SPEED = (Math.PI * 2) / 64;
const LOBBY_FOV = 58;

export interface LobbyCameraFrame {
  pose: CameraPose;
  fov: number;
}

/** 시각(초)에 따른 로비 배경 카메라 위치와 시선 각도를 계산한다 */
export function lobbyCameraPose(timeSec: number): LobbyCameraFrame {
  const angle = 0.55 + timeSec * ANGULAR_SPEED;
  const x = Math.cos(angle) * ORBIT_RADIUS_X;
  const z = Math.sin(angle) * ORBIT_RADIUS_Z;
  const y = BASE_HEIGHT + Math.sin(angle * 2) * HEIGHT_SWAY;

  // 시선 중심을 약간 이동해 단조롭지 않게 비춘다
  const tx = Math.sin(angle * 0.5) * 4;
  const tz = Math.cos(angle * 0.5) * 3;
  const dx = tx - x;
  const dy = TARGET_Y - y;
  const dz = tz - z;
  const horiz = Math.hypot(dx, dz);

  return {
    pose: {
      x,
      y,
      z,
      yaw: Math.atan2(-dx, -dz),
      pitch: Math.atan2(dy, Math.max(0.001, horiz)),
    },
    fov: LOBBY_FOV,
  };
}
