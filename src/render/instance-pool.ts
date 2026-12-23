/**
 * 같은 모양의 작은 조각(예광·불꽃·피·불티)을 한 번에 그리는 풀. 조각마다 따로 그리면 교전 때 그리기 호출이 수십 번 늘어 끊긴다.
 * 조각은 장면에 넣지 않은 Object3D로 다루고, flush에서 보이는 것만 모아 보낸다.
 */
import * as THREE from 'three';

export class Piece extends THREE.Object3D {
  readonly color = new THREE.Color();
  opacity = 1;
  /** 카메라를 보는 조각(BillboardPool)이 화면에서 도는 각도 */
  spin = 0;
}

/** 풀의 겉모습. map·order는 불꽃·연기처럼 그림을 붙이는 조각용 */
export interface PieceLook {
  blending?: THREE.Blending;
  map?: THREE.Texture;
  order?: number;
}

/** 조각마다 다른 투명도(three의 인스턴스 색에는 투명도가 없다) */
function perPieceOpacity(mat: THREE.MeshBasicMaterial): THREE.MeshBasicMaterial {
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float pieceOpacity;\nvarying float vPieceOpacity;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPieceOpacity = pieceOpacity;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vPieceOpacity;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vPieceOpacity;');
  };
  mat.customProgramCacheKey = () => 'piece-opacity';
  return mat;
}

export class InstancePool {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  readonly items: Piece[] = [];
  private readonly opacity: THREE.InstancedBufferAttribute;
  private next = 0;

  constructor(group: THREE.Group, n: number, geo: THREE.BufferGeometry, private readonly color: number, look: PieceLook = {}) {
    const g = geo.clone();
    this.opacity = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
    this.opacity.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('pieceOpacity', this.opacity);
    this.mesh = new THREE.InstancedMesh(g, perPieceOpacity(new THREE.MeshBasicMaterial({
      transparent: true, depthWrite: false, blending: look.blending ?? THREE.AdditiveBlending, map: look.map ?? null,
    })), n);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // 색 칸을 처음부터 만들어 둔다: 나중에 생기면 셰이더를 다시 만든다
    this.mesh.setColorAt(0, new THREE.Color(color));
    this.mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = look.order ?? 0;
    group.add(this.mesh);
    for (let i = 0; i < n; i++) {
      const p = new Piece();
      p.visible = false;
      this.items.push(p);
    }
  }

  take(): Piece {
    const p = this.items[this.next]!;
    this.next = (this.next + 1) % this.items.length;
    p.visible = true;
    p.scale.setScalar(1);
    p.rotation.set(0, 0, 0);
    p.color.setHex(this.color);
    p.opacity = 1;
    return p;
  }

  /** 그리는 차례 */
  protected order(): readonly Piece[] {
    return this.items;
  }

  /** 보이는 조각만 앞에서부터 채워 보낸다 */
  flush(): void {
    let n = 0;
    for (const p of this.order()) {
      if (!p.visible) continue;
      p.updateMatrix();
      this.mesh.setMatrixAt(n, p.matrix);
      this.mesh.setColorAt(n, p.color);
      this.opacity.setX(n, p.opacity);
      n++;
    }
    this.mesh.count = n;
    if (n === 0) return;
    for (const a of [this.mesh.instanceMatrix, this.mesh.instanceColor!, this.opacity]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * a.itemSize);
      a.needsUpdate = true;
    }
  }
}

const forward = new THREE.Vector3();
const turn = new THREE.Quaternion();
const Z_AXIS = new THREE.Vector3(0, 0, 1);

/** 늘 카메라를 보는 조각(불꽃·연기). 겹쳐 비치므로 먼 것부터 그린다 */
export class BillboardPool extends InstancePool {
  private readonly shown: Piece[] = [];
  private readonly depth = new Map<Piece, number>();

  /** 카메라를 보게 돌리고 먼 순서로 세운다. flush 전에 부른다 */
  face(camera: THREE.Camera): void {
    this.shown.length = 0;
    forward.set(0, 0, -1).applyQuaternion(camera.quaternion);
    for (const p of this.items) {
      if (!p.visible) continue;
      p.quaternion.copy(camera.quaternion).multiply(turn.setFromAxisAngle(Z_AXIS, p.spin));
      this.depth.set(p, p.position.dot(forward));
      this.shown.push(p);
    }
    this.shown.sort((a, b) => this.depth.get(b)! - this.depth.get(a)!);
  }

  protected override order(): readonly Piece[] {
    return this.shown;
  }
}
