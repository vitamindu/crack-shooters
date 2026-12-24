/**
 * MUSEONG의 와이어 트랩(§P P-11): 양쪽 벽의 장치와 그 사이의 줄. 우리 팀 것은 늘 보이고, 상대 것은 가까이에서만 흐리게 보인다.
 * 걸리면 줄이 그 사람 몸까지 당겨진다. 장치는 맞는 상자(game/trap.ts TRAP_DEVICE)와 크기가 같다.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Vec3 } from '../game/map';
import type { Team } from '../game/score';
import { TRAP_DEVICE, type Wire } from '../game/trap';

const R = TRAP_DEVICE;
/** 원점이 벽, +z가 줄이 나가는 쪽 */
const SHELL_GEO = mergeGeometries([
  new THREE.CylinderGeometry(R, R * 1.1, 0.05, 6).rotateX(Math.PI / 2).translate(0, 0, 0.0),
  new THREE.CylinderGeometry(R * 0.55, R * 0.8, 0.09, 6).rotateX(Math.PI / 2).translate(0, 0, 0.06),
  ...[0, 1, 2].map((i) => new THREE.BoxGeometry(0.035, 0.07, 0.1).translate(0, R * 0.8, 0.04).rotateZ((i * Math.PI * 2) / 3)),
])!;
const LAMP_GEO = mergeGeometries([
  new THREE.SphereGeometry(0.038, 8, 6).translate(0, 0, 0.11),
  new THREE.TorusGeometry(R * 0.72, 0.009, 5, 18).translate(0, 0, 0.032),
])!;
/** 길이 1, +z로 뻗는 줄 */
const WIRE_GEO = new THREE.CylinderGeometry(0.009, 0.009, 1, 5, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);

const COLOR = { us: 0x4aa8ff, them: 0xff4a4a, caught: 0xffb020, off: 0x8a929c } as const;

const shellMat = (): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: 0.5, metalness: 0.4, flatShading: true, transparent: true });
const lampMat = (): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color: COLOR.us, transparent: true, depthWrite: false });

/** 손에 든 트랩 장치(1인칭). 원점은 바닥 */
export function buildHeldTrap(): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(SHELL_GEO, shellMat()), new THREE.Mesh(LAMP_GEO, lampMat()));
  return g;
}

export interface ShownTrap extends Wire {
  team: Team;
  /** 꺼져 있다(작동한 뒤 다시 켜지는 중) */
  off: boolean;
  /** 걸린 사람의 몸(줄이 여기까지 당겨진다) */
  victim: Vec3 | null;
  /** 0~1. 상대 것은 멀수록 작고, 0이면 그리지 않는다 */
  alpha: number;
}

/** 한 번에 그리는 트랩 수(두 팀 5명이 2개씩) */
const MAX = 20;

interface Entry {
  group: THREE.Group;
  devices: THREE.Group[];
  wires: THREE.Mesh[];
  shell: THREE.MeshStandardMaterial;
  lamp: THREE.MeshBasicMaterial;
}

export class TrapsView {
  readonly group = new THREE.Group();
  private readonly pool: Entry[] = [];
  private readonly ghost: Entry;
  private t = 0;

  constructor() {
    for (let i = 0; i <= MAX; i++) this.pool.push(this.make());
    this.ghost = this.pool.pop()!;
  }

  private make(): Entry {
    const [shell, lamp] = [shellMat(), lampMat()];
    const group = new THREE.Group();
    const devices = [0, 1].map(() => {
      const d = new THREE.Group();
      d.add(new THREE.Mesh(SHELL_GEO, shell), new THREE.Mesh(LAMP_GEO, lamp));
      return d;
    });
    const wires = [0, 1].map(() => new THREE.Mesh(WIRE_GEO, lamp));
    group.add(...devices, ...wires);
    group.visible = false;
    this.group.add(group);
    return { group, devices, wires, shell, lamp };
  }

  private place(e: Entry, w: Wire, mid: Vec3 | null, color: number, alpha: number, wire: number): void {
    e.group.visible = true;
    e.lamp.color.setHex(color);
    e.lamp.opacity = alpha;
    e.shell.opacity = alpha;
    const ends = [w.a, w.b] as const;
    ends.forEach((p, i) => {
      const other = ends[1 - i]!;
      e.devices[i]!.position.set(...p);
      e.devices[i]!.lookAt(...other);
      const line = e.wires[i]!;
      // 줄이 곧으면 하나로 그린다
      line.visible = wire > 0 && (mid !== null || i === 0);
      const to = mid ?? other;
      line.position.set(...p);
      line.lookAt(...to);
      line.scale.set(wire, wire, Math.hypot(to[0] - p[0], to[1] - p[1], to[2] - p[2]));
    });
  }

  /** 놓일 자리(없으면 숨긴다) */
  preview(w: Wire | null): void {
    if (w) this.place(this.ghost, w, null, 0x6fd0ff, 0.5 + 0.15 * Math.sin(this.t * 5), 1.6);
    else this.ghost.group.visible = false;
  }

  update(traps: readonly ShownTrap[], dt: number): void {
    this.t += dt;
    this.pool.forEach((e, i) => {
      const t = traps[i];
      if (!t || t.alpha <= 0) {
        e.group.visible = false;
        return;
      }
      const color = t.victim ? COLOR.caught : t.off ? COLOR.off : COLOR[t.team];
      this.place(e, t, t.victim, color, t.alpha, t.victim ? 1.8 : t.off ? 0 : 1);
    });
  }
}
