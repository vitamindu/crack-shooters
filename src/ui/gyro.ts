/**
 * 자이로 시점(§F-2 F2-5): 기기를 돌린 각속도(devicemotion.rotationRate, 도/초)를 시점 회전으로 바꾼다.
 * 기기 뒤쪽 카메라가 보는 방향처럼 움직인다: 왼쪽으로 돌리면 왼쪽, 윗부분을 뒤로 젖히면 위.
 * 화면이 돌아가 있으면(screen.orientation.angle) 그만큼 축을 돌려서 쓴다.
 */
const DEG = Math.PI / 180;

export class Gyro {
  private yawAcc = 0;
  private pitchAcc = 0;
  private lastT = 0;
  private on = false;

  constructor() {
    window.addEventListener('devicemotion', this.onMotion);
  }

  setEnabled(on: boolean): void {
    this.on = on;
    this.yawAcc = 0;
    this.pitchAcc = 0;
    this.lastT = 0;
  }

  /** 지난번 이후 쌓인 회전(라디안)을 꺼낸다 */
  take(): { yaw: number; pitch: number } {
    const out = { yaw: this.yawAcc, pitch: this.pitchAcc };
    this.yawAcc = 0;
    this.pitchAcc = 0;
    return out;
  }

  private onMotion = (e: DeviceMotionEvent): void => {
    if (!this.on) return;
    const r = e.rotationRate;
    const now = e.timeStamp / 1000;
    const dt = this.lastT > 0 ? Math.min(0.1, now - this.lastT) : 0;
    this.lastT = now;
    if (!r || dt <= 0) return;
    // 기기 축(x 오른쪽, y 위) 기준 회전 속도를 화면 축으로 돌린다
    const a = ((screen.orientation?.angle ?? 0) * Math.PI) / 180;
    const bx = r.beta ?? 0;
    const by = r.gamma ?? 0;
    const sx = Math.cos(a) * bx + Math.sin(a) * by;
    const sy = -Math.sin(a) * bx + Math.cos(a) * by;
    this.pitchAcc += sx * DEG * dt;
    this.yawAcc += sy * DEG * dt;
  };
}
