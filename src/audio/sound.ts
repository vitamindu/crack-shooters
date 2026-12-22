/**
 * WebAudio 합성음(L1). 파일 없이 노이즈·사인파로 만든다. 월드 소리는 3D 위치(L2).
 * 첫 터치 뒤에 받은 AudioContext로만 소리를 낸다(브라우저 정책).
 */
import type { SkinKillSound } from '../data/skins';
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

/** 밀리콘 베이스 음(1~5킬): E2부터 조금씩 오른다 */
const MILICON_NOTES = [82.41, 87.31, 98.0, 103.83, 110.0] as const;
/** 밀리콘 에이스 마지막 음: 5킬 음에서 4도 위(D3) */
const MILICON_ACE = 146.83;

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

  shot(cls: WeaponClass, pos: Pos | null, preset: 'default' | 'funky_cyber' = 'default'): void {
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
    if (preset === 'funky_cyber') {
      this.funkyCyberShot(d, t, v.gain);
      return;
    }
    this.noiseBurst(d, t, v.dur, v.gain, 'lowpass', v.lp);
    this.noiseBurst(d, t, 0.03, v.gain * 0.6, 'highpass', 4000);
    this.tone(d, t, v.dur * 0.8, v.gain * 0.9, v.thump, v.thump * 0.4);
  }

  /** 펑키한 사이버틱 총성: 펀치 서브 킥 + 오토와(wah) 공명 신스 펄스 + 디지털 하이 어택 */
  private funkyCyberShot(dest: AudioNode, t: number, gain: number): void {
    const ctx = this.ctx!;
    // 연사할 때 그루비한 리듬감이 살도록 미세 피치 지터(±2.5%)
    const jitter = 0.975 + ((t * 137) % 0.05);

    // 1) 묵직한 펀치 서브 킥
    this.tone(dest, t, 0.095, gain * 0.85, 210 * jitter, 48, 'sine');

    // 2) 펑키 오토와(wah) 공명 신스 펄스 (sawtooth → 공명 bandpass 스윕)
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340 * jitter, t);
    osc.frequency.exponentialRampToValueAtTime(145 * jitter, t + 0.11);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 4.6;
    bp.frequency.setValueAtTime(2400 * jitter, t);
    bp.frequency.exponentialRampToValueAtTime(520 * jitter, t + 0.085);

    const g = ctx.createGain();
    g.gain.setValueAtTime(gain * 0.72, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    osc.connect(bp).connect(g).connect(dest);
    osc.start(t);
    osc.stop(t + 0.13);

    // 3) 사이버 옥타브 칩 하모닉 + 크리스프 디지털 크랙
    this.tone(dest, t, 0.055, gain * 0.34, 880 * jitter, 320 * jitter, 'triangle');
    this.noiseBurst(dest, t, 0.028, gain * 0.48, 'highpass', 4800, 1.2);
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

  /** 힐팩 먹음: 밝게 오르는 두 음 */
  heal(): void {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    this.tone(this.master!, t, 0.1, 0.25, 660, 880, 'triangle');
    this.tone(this.master!, t + 0.09, 0.18, 0.25, 990, 1320, 'triangle');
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

  /**
   * 피격·처치음:
   * - 일반 피격: 머리 맑은 '팅', 몸 짧은 '틱'
   * - 처치(killed): 1~4킬마다 음정이 단계별로 상승하는 신스-브라스 킬 스팅 (5킬 에이스는 ace()가 피날레 담당)
   */
  hit(head: boolean, killed: boolean, streak = 1, killSound: SkinKillSound = 'default'): void {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    // 머리: 높고 맑은 '팅'(배음 하나 더), 몸: 짧은 '틱'
    if (head) {
      this.tone(this.master!, t, 0.18, 0.3, 2600, 2300, 'triangle');
      this.tone(this.master!, t, 0.11, 0.12, 5200, 4600, 'sine');
    } else {
      this.tone(this.master!, t, 0.06, 0.24, 900, 700, 'square');
    }
    if (killed) {
      if (killSound === 'milicon') this.miliconKill(t + 0.015, Math.max(1, streak), head);
      else this.playKillSting(t + 0.025, Math.max(1, streak), head);
    }
  }

  /** 1~5킬 단계별 피치 상승 킬 사운드 (오리지널 전술 신스-벨 + 서브 임팩트) */
  private playKillSting(t: number, streak: number, head: boolean): void {
    const ctx = this.ctx!;
    const dest = this.master!;
    // 킬 수가 올라갈수록 긴장감 있게 상승하는 단조 계단 (C4 → D4 → Eb4 → F4 → G4)
    const roots = [261.63, 293.66, 311.13, 349.23, 392.0];
    const idx = Math.min(roots.length - 1, streak - 1);
    const root = roots[idx]!;
    const fifth = root * 1.498;
    const oct = root * 2;
    const dur = 0.42 + idx * 0.05;

    // 1) 묵직한 저음 킬 임팩트
    this.tone(dest, t, 0.2, 0.46, 145 + idx * 10, 48, 'sine');
    this.noiseBurst(dest, t, 0.045, 0.24, 'bandpass', 1800 + idx * 280, 1.8);

    // 2) 두꺼운 디튠 신스 브라스-벨 바디 (로우패스 스윕)
    for (const detune of [-7, 7]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(root, t);
      osc.detune.value = detune;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.Q.value = 2.4;
      lp.frequency.setValueAtTime(2200 + idx * 350, t);
      lp.frequency.exponentialRampToValueAtTime(520 + idx * 80, t + dur);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.16, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc.connect(lp).connect(g).connect(dest);
      osc.start(t);
      osc.stop(t + dur + 0.03);
    }

    // 3) 맑은 5도 + 옥타브 메탈릭 벨 하모닉 (헤드샷이면 더 선명하게)
    this.tone(dest, t + 0.01, dur * 0.85, 0.16, fifth, fifth * 0.995, 'triangle');
    this.tone(dest, t + 0.015, dur * 0.95, head ? 0.2 : 0.13, oct, oct * 1.005, 'sine');
    if (streak >= 3) {
      // 3킬 이상부터는 하이 옥타브 스파클 레이어 추가
      this.tone(dest, t + 0.03, dur * 0.8, 0.09, oct * 1.5, oct * 1.5, 'sine');
    }
  }

  /** 음량을 [지난 시간, 값] 점들로 잇는다. 첫 점은 바로, 나머지는 지수 곡선 */
  private shape(g: AudioParam, t: number, pts: readonly (readonly [number, number])[]): void {
    pts.forEach(([dt, v], i) => {
      if (i === 0) g.setValueAtTime(Math.max(0.0001, v), t + dt);
      else g.exponentialRampToValueAtTime(Math.max(0.0001, v), t + dt);
    });
  }

  /** 모양을 정한 잡음 한 겹 */
  private noiseLayer(dest: AudioNode, t: number, freq: number, q: number, gain: number, pts: readonly (readonly [number, number])[]): void {
    const ctx = this.ctx!;
    const end = pts[pts.length - 1]![0];
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    this.shape(g.gain, t, pts.map(([dt, v]) => [dt, v * gain] as const));
    src.connect(f).connect(g).connect(dest);
    src.start(t, (t * 7 + freq * 0.001) % 0.9);
    src.stop(t + end + 0.02);
  }

  /** 밀리콘 소리가 모이는 곳: 살짝 눌러 단단하게 만들고, 겹쳐도 찢어지지 않게 한다 */
  private miliconBus(gain: number): AudioNode {
    const ctx = this.ctx!;
    const drive = ctx.createWaveShaper();
    const curve = new Float32Array(1025);
    for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh((i / 512 - 1) * 1.8);
    drive.curve = curve;
    const g = ctx.createGain();
    g.gain.value = gain;
    drive.connect(g).connect(this.master!);
    return drive;
  }

  /** 밀리콘 타격: 딱 → 쿵(빠르게 떨어져 바로 멎음), 그동안 금속 잡음이 빈틈없이 찬다 */
  private miliconImpact(dest: AudioNode, t: number, power: number, bright: number, grit: number): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(215, t);
    o.frequency.setValueAtTime(205, t + 0.03);
    o.frequency.exponentialRampToValueAtTime(52, t + 0.075);
    const g = ctx.createGain();
    this.shape(g.gain, t, [[0, 0.5 * power], [0.02, 0.62 * power], [0.1, 0.6 * power], [0.2, 0.1 * power], [0.27, 0]]);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + 0.3);
    // 첫 '딱'
    this.noiseLayer(dest, t, 5200 * bright, 0.6, 0.62 * power, [[0, 1], [0.012, 0.8], [0.04, 0.3], [0.09, 0]]);
    // 쇳덩이가 갈리는 몸통
    this.noiseLayer(dest, t, 2500 * bright, 1.1, 0.8 * grit, [[0, 0.7], [0.05, 0.55], [0.13, 1], [0.26, 0.95], [0.34, 0.36], [0.62, 0.15], [1, 0.045], [1.5, 0.004]]);
    this.noiseLayer(dest, t, 850 * bright, 0.9, 0.42 * grit, [[0, 0.7], [0.1, 0.8], [0.28, 0.8], [0.5, 0.35], [0.9, 0.1], [1.4, 0.005]]);
    this.noiseLayer(dest, t, 260, 0.9, 0.5 * power, [[0, 1], [0.05, 0.7], [0.3, 0.35], [0.7, 0]]);
  }

  /**
   * 밀리콘 베이스: 톱니파 하나를 저역 통과로 '둥' 하고 빠르게 닫아 낮고 단단하게.
   * 음높이는 끝까지 고정, 겹친 음을 어긋나게 하지 않는다(흐물거림·오르간 느낌 방지).
   */
  private miliconBass(dest: AudioNode, t: number, note: number, gain: number, dur: number): void {
    const ctx = this.ctx!;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 2.5;
    lp.frequency.setValueAtTime(2400, t);
    lp.frequency.exponentialRampToValueAtTime(620, t + 0.14);
    lp.frequency.exponentialRampToValueAtTime(380, t + dur);
    const g = ctx.createGain();
    this.shape(g.gain, t, [[0, 0], [0.006, gain], [0.14, gain * 0.62], [dur * 0.5, gain * 0.3], [dur * 0.85, gain * 0.07], [dur, 0.001]]);
    lp.connect(g).connect(dest);
    for (const [type, mul, vol] of [['sawtooth', 1, 0.75], ['sine', 1, 0.6], ['square', 2, 0.12]] as const) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = note * mul;
      const v = ctx.createGain();
      v.gain.value = vol;
      o.connect(v).connect(lp);
      o.start(t);
      o.stop(t + dur + 0.02);
    }
  }

  /** 밀리콘 처치음: 단단한 타격 + 킬마다 조금씩 오르는 베이스 */
  private miliconKill(t: number, streak: number, head: boolean): void {
    const idx = Math.min(MILICON_NOTES.length - 1, streak - 1);
    const dest = this.miliconBus(0.38);
    const bright = 1 + idx * 0.04 + (head ? 0.08 : 0);
    this.miliconImpact(dest, t, 1, bright, 1);
    this.miliconBass(dest, t + 0.05, MILICON_NOTES[idx]!, 0.5, 1.15);
  }

  /**
   * 밀리콘 에이스: 5킬 처치음에 이어 같은 간격으로 두드리다가,
   * 마지막 타격에서 음이 위로 뛰어 단단하게 버티며 끝난다(내려가는 음 없음).
   */
  private miliconAce(t: number): void {
    const dest = this.miliconBus(0.38);
    const step = 0.35;
    this.miliconImpact(dest, t + step, 0.75, 1.1, 0.55);
    this.miliconImpact(dest, t + step * 2, 0.85, 1.2, 0.65);
    const fin = t + step * 3;
    // 마지막 타격 직전에 조여 드는 잡음
    this.noiseLayer(dest, fin - 0.2, 4200, 1.2, 0.8, [[0, 0.05], [0.19, 1], [0.21, 0]]);
    this.miliconImpact(dest, fin, 1.1, 1.15, 1);
    this.miliconBass(dest, fin + 0.03, MILICON_ACE, 0.6, 1.6);
  }

  /** 5킬 에이스 전용 사운드: 리드미컬 더블 퍼커션 → 시네마틱 베이스 드롭 + 웅장한 화음 스웰 */
  ace(killSound: SkinKillSound = 'default'): void {
    if (!this.ready) return;
    if (killSound === 'milicon') {
      this.miliconAce(this.ctx!.currentTime);
      return;
    }
    const ctx = this.ctx!;
    const dest = this.master!;
    const t = ctx.currentTime;

    // 1) 리드미컬 2연타 퍼커시브 히트 (t+0.12, t+0.25)
    for (const [offset, f0] of [[0.12, 196.0], [0.25, 233.08]] as const) {
      const hitT = t + offset;
      this.tone(dest, hitT, 0.14, 0.42, 165, 55, 'sine');
      this.noiseBurst(dest, hitT, 0.05, 0.28, 'bandpass', 2400, 2.0);
      this.tone(dest, hitT, 0.18, 0.22, f0 * 2, f0 * 1.98, 'triangle');
    }

    // 2) 에이스 피날레 대폭발 (t+0.39): 웅장한 서브 베이스 드롭 + 파워 화음 스웰 (C3 + G3 + C4 + E4 + G4 + C5)
    const fin = t + 0.39;
    this.tone(dest, fin, 1.55, 0.56, 130.81, 41.2, 'sine');
    this.noiseBurst(dest, fin, 0.16, 0.34, 'lowpass', 1900, 0.9);
    this.noiseBurst(dest, fin, 0.08, 0.26, 'highpass', 3600, 1.0);

    const chord = [130.81, 196.0, 261.63, 329.63, 392.0, 523.25];
    for (let i = 0; i < chord.length; i++) {
      const freq = chord[i]!;
      const osc = ctx.createOscillator();
      osc.type = i < 3 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, fin);
      osc.detune.value = (i % 2 === 0 ? -6 : 6);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.Q.value = 1.6;
      lp.frequency.setValueAtTime(3600, fin);
      lp.frequency.exponentialRampToValueAtTime(680, fin + 1.6);

      const g = ctx.createGain();
      const peak = i < 2 ? 0.14 : 0.11;
      g.gain.setValueAtTime(0.001, fin);
      g.gain.linearRampToValueAtTime(peak, fin + 0.045);
      g.gain.exponentialRampToValueAtTime(0.0001, fin + 1.65);

      osc.connect(lp).connect(g).connect(dest);
      osc.start(fin);
      osc.stop(fin + 1.7);
    }

    // 3) 반짝이는 하이 벨 잔향(에이스 피날레 테일)
    this.tone(dest, fin + 0.04, 1.35, 0.14, 1046.5, 1046.5, 'sine');
    this.tone(dest, fin + 0.12, 1.25, 0.09, 1567.98, 1567.98, 'sine');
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

  /** 경기 최종 종료 시네마틱 사운드(승리/패배/무승부, 슬로우 모션 엔딩용) */
  matchEnd(outcome: 'win' | 'lose' | 'draw'): void {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    const m = this.master!;
    // 1. 시네마틱 서브 베이스 임팩트 드롭
    this.tone(m, t, 1.05, 0.36, outcome === 'win' ? 115 : 92, outcome === 'win' ? 42 : 34, 'sine');
    this.noiseBurst(m, t, 0.45, 0.14, 'lowpass', 900);
    // 2. 결과별 메인 코드
    if (outcome === 'win') {
      const arp = [523.25, 659.25, 783.99, 1046.5];
      arp.forEach((f, i) => this.tone(m, t + 0.08 + i * 0.11, 0.85, 0.2, f, f * 1.003, 'triangle'));
      // 잔향 하이 쉬머
      this.tone(m, t + 0.42, 1.1, 0.12, 1318.5, 1318.5, 'sine');
    } else if (outcome === 'lose') {
      const desc = [392.0, 349.23, 311.13, 261.63];
      desc.forEach((f, i) => this.tone(m, t + 0.08 + i * 0.16, 0.78, 0.2, f, f * 0.985, 'sawtooth'));
    } else {
      const neutral = [440, 587.33, 659.25];
      neutral.forEach((f, i) => this.tone(m, t + 0.1 + i * 0.14, 0.7, 0.16, f, f, 'triangle'));
    }
  }

  roundStart(): void {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    this.tone(this.master!, t, 0.25, 0.25, 440, 440, 'triangle');
  }
}
