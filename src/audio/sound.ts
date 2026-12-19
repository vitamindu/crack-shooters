/**
 * WebAudio 합성음(L1). 파일 없이 노이즈·사인파로 만든다. 월드 소리는 3D 위치(L2).
 * 첫 터치 뒤에 받은 AudioContext로만 소리를 낸다(브라우저 정책).
 */
import type { WeaponClass } from '../data/weapons';
import { createRng } from '../game/rng';

type Pos = readonly [number, number, number];

interface ShotVoice {
  /** 노이즈 저역 통과 주파수, 길이(초), 쿵 소리 시작 주파수, 음량 */
  lp: number;
  dur: number;
  thump: number;
  gain: number;
}

const SHOT: Record<Exclude<WeaponClass, 'knife'>, ShotVoice> = {
  pistol: { lp: 3200, dur: 0.12, thump: 170, gain: 0.55 },
  rifle: { lp: 2600, dur: 0.18, thump: 115, gain: 0.7 },
  smg: { lp: 3600, dur: 0.09, thump: 150, gain: 0.5 },
  sniper: { lp: 2000, dur: 0.5, thump: 70, gain: 0.95 },
  shotgun: { lp: 1800, dur: 0.32, thump: 85, gain: 0.85 },
};

/** 동시에 울리는 남의 총소리 최대 수 */
const MAX_WORLD_SHOTS = 10;

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  /** 전체 크기 0~1(설정 F2-10) */
  private volume = 0.6;

  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master) this.master.gain.value = this.volume;
  }

  attach(ctx: AudioContext): void {
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(ctx.destination);
    const len = ctx.sampleRate;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    const rng = createRng(4242);
    for (let i = 0; i < len; i++) data[i] = rng.next() * 2 - 1;
    this.noise = buf;
  }

  get ready(): boolean {
    return this.ctx !== null && this.ctx.state === 'running';
  }

  /** 듣는 위치·방향(카메라) */
  setListener(x: number, y: number, z: number, yaw: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const l = ctx.listener;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    if (l.positionX) {
      l.positionX.value = x;
      l.positionY.value = y;
      l.positionZ.value = z;
      l.forwardX.value = fx;
      l.forwardY.value = 0;
      l.forwardZ.value = fz;
      l.upX.value = 0;
      l.upY.value = 1;
      l.upZ.value = 0;
    } else {
      l.setPosition(x, y, z);
      l.setOrientation(fx, 0, fz, 0, 1, 0);
    }
  }

  /** 지금 울리는 남의 총소리 수(교전 중 소리 노드가 끝없이 늘지 않게 묶는다) */
  private worldShots = 0;

  /**
   * pos가 없으면 내 소리(위치 없음). 위치 소리는 life초 뒤 패너를 떼어 낸다
   * (떼지 않으면 교전 중 초당 수십 개씩 쌓여 오디오 처리가 점점 무거워진다).
   */
  private out(pos: Pos | null, life = 0.5): AudioNode | null {
    const ctx = this.ctx;
    if (!ctx || !this.master) return null;
    if (!pos) return this.master;
    const p = ctx.createPanner();
    p.panningModel = 'equalpower';
    p.distanceModel = 'inverse';
    p.refDistance = 2;
    p.rolloffFactor = 1.2;
    p.positionX.value = pos[0];
    p.positionY.value = pos[1];
    p.positionZ.value = pos[2];
    p.connect(this.master);
    setTimeout(() => p.disconnect(), (life + 0.15) * 1000);
    return p;
  }

  private noiseBurst(dest: AudioNode, t: number, dur: number, gain: number, type: BiquadFilterType, freq: number, q = 0.7): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.8 + ((t * 997) % 0.4);
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(dest);
    src.start(t, (t * 13) % 0.5);
    src.stop(t + dur + 0.02);
  }

  private tone(dest: AudioNode, t: number, dur: number, gain: number, f0: number, f1: number, type: OscillatorType = 'sine'): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  shot(cls: WeaponClass, pos: Pos | null): void {
    if (!this.ready || cls === 'knife') return;
    const v = SHOT[cls];
    if (pos) {
      if (this.worldShots >= MAX_WORLD_SHOTS) return;
      this.worldShots++;
      setTimeout(() => this.worldShots--, v.dur * 1000);
    }
    const d = this.out(pos, v.dur);
    if (!d) return;
    const t = this.ctx!.currentTime;
    this.noiseBurst(d, t, v.dur, v.gain, 'lowpass', v.lp);
    this.noiseBurst(d, t, 0.03, v.gain * 0.6, 'highpass', 4000);
    this.tone(d, t, v.dur * 0.8, v.gain * 0.9, v.thump, v.thump * 0.4);
  }

  swing(): void {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    this.noiseBurst(this.master!, t, 0.15, 0.25, 'bandpass', 2500, 2);
  }

  click(freq = 1800, gain = 0.25): void {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    this.tone(this.master!, t, 0.04, gain, freq, freq * 0.7, 'square');
  }

  empty(): void {
    this.click(900, 0.2);
  }

  reloadStart(): void {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    this.noiseBurst(this.master!, t, 0.08, 0.25, 'bandpass', 1500, 3);
  }

  reloadEnd(): void {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    this.tone(this.master!, t, 0.05, 0.25, 1200, 600, 'square');
    this.noiseBurst(this.master!, t + 0.05, 0.06, 0.25, 'bandpass', 2200, 4);
  }

  hit(head: boolean, killed: boolean): void {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    // 머리: 높고 맑은 '팅'(배음 하나 더), 몸: 짧은 '틱'
    if (head) {
      this.tone(this.master!, t, 0.2, 0.3, 2600, 2300, 'triangle');
      this.tone(this.master!, t, 0.12, 0.12, 5200, 4600, 'sine');
    } else this.tone(this.master!, t, 0.06, 0.25, 900, 700, 'square');
    // 처치(§H1-3): 낮은 '쿵' + 내려가는 음. 머리 처치는 올라가는 두 음
    if (killed) {
      this.tone(this.master!, t + 0.04, 0.16, 0.35, 160, 70, 'sine');
      if (head) {
        this.tone(this.master!, t + 0.07, 0.12, 0.22, 1300, 1300, 'triangle');
        this.tone(this.master!, t + 0.16, 0.22, 0.22, 1950, 1950, 'triangle');
      } else this.tone(this.master!, t + 0.06, 0.25, 0.25, 600, 300, 'triangle');
    }
  }

  footstep(pos: Pos | null, gain = 0.18): void {
    if (!this.ready) return;
    const d = this.out(pos);
    if (!d) return;
    const t = this.ctx!.currentTime;
    this.noiseBurst(d, t, 0.07, gain, 'lowpass', 700);
  }

  land(strength: number): void {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    const g = Math.min(0.6, 0.15 + strength * 0.05);
    this.noiseBurst(this.master!, t, 0.12, g, 'lowpass', 500);
    this.tone(this.master!, t, 0.12, g, 120, 60);
  }

  bounce(pos: Pos): void {
    if (!this.ready) return;
    const d = this.out(pos);
    if (!d) return;
    this.tone(d, this.ctx!.currentTime, 0.06, 0.3, 700, 400, 'square');
  }

  throwWhoosh(): void {
    if (!this.ready) return;
    this.noiseBurst(this.master!, this.ctx!.currentTime, 0.2, 0.2, 'bandpass', 900, 1.5);
  }

  explode(pos: Pos): void {
    if (!this.ready) return;
    const d = this.out(pos, 1.1);
    if (!d) return;
    const t = this.ctx!.currentTime;
    this.noiseBurst(d, t, 1.1, 1.2, 'lowpass', 900);
    this.tone(d, t, 0.8, 1.0, 90, 30);
  }

  flashbang(pos: Pos): void {
    if (!this.ready) return;
    const d = this.out(pos);
    if (!d) return;
    const t = this.ctx!.currentTime;
    this.noiseBurst(d, t, 0.25, 0.9, 'highpass', 2500);
  }

  smoke(pos: Pos): void {
    if (!this.ready) return;
    const d = this.out(pos, 1.5);
    if (!d) return;
    this.noiseBurst(d, this.ctx!.currentTime, 1.5, 0.35, 'highpass', 3000);
  }

  /** 섬광 뒤 귀 울림 */
  ring(duration: number): void {
    if (!this.ready || duration <= 0) return;
    this.tone(this.master!, this.ctx!.currentTime, duration, 0.12, 3800, 3600);
  }

  /** 폭탄 삐 소리(설치된 폭탄 위치) */
  bombBeep(pos: Pos, urgent: boolean): void {
    if (!this.ready) return;
    const d = this.out(pos);
    if (!d) return;
    this.tone(d, this.ctx!.currentTime, 0.09, 0.35, urgent ? 2600 : 2000, urgent ? 2600 : 2000, 'square');
  }

  /** 설치·해체 진행 중 짧은 딸깍 */
  bombTick(): void {
    if (!this.ready) return;
    this.tone(this.master!, this.ctx!.currentTime, 0.04, 0.12, 1200, 1100, 'square');
  }

  planted(): void {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    this.tone(this.master!, t, 0.18, 0.3, 880, 880, 'square');
    this.tone(this.master!, t + 0.2, 0.25, 0.3, 660, 660, 'square');
  }

  defused(): void {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    this.tone(this.master!, t, 0.12, 0.3, 660, 660, 'triangle');
    this.tone(this.master!, t + 0.14, 0.3, 0.3, 990, 990, 'triangle');
  }

  /** 라운드 결과: 이기면 오르는 화음, 지면 내려가는 음 */
  roundEnd(win: boolean): void {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    const notes = win ? [523, 659, 784] : [523, 415, 330];
    notes.forEach((f, i) => this.tone(this.master!, t + i * 0.16, 0.35, 0.25, f, f, 'triangle'));
  }

  roundStart(): void {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    this.tone(this.master!, t, 0.25, 0.25, 440, 440, 'triangle');
  }
}
