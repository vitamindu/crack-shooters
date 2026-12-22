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

/** 밀리콘 처치음 울림의 바닥 음(1~5킬): E2 → G2 → A2 → B2 → D3 */
const MILICON_ROOTS = [82.41, 98.0, 110.0, 123.47, 146.83] as const;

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

  /** 서서히 커졌다 사라지는 잡음(기계가 움직이는 '츠즉') */
  private noiseSwell(dest: AudioNode, t: number, rise: number, fall: number, gain: number, f0: number, f1: number, q: number): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + rise + fall);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + rise);
    g.gain.exponentialRampToValueAtTime(0.0001, t + rise + fall);
    src.connect(f).connect(g).connect(dest);
    src.start(t, (t * 7) % 0.4);
    src.stop(t + rise + fall + 0.02);
  }

  /** 밀리콘 충격: 금속 '딱' + 뚝 떨어지는 묵직한 '쿵'. 작은 스피커에서도 들리게 중음을 섞는다 */
  private miliconImpact(dest: AudioNode, t: number, power: number, bright: number): void {
    this.noiseBurst(dest, t, 0.06, 0.8 * power, 'highpass', 3600 * bright, 0.9);
    this.noiseBurst(dest, t, 0.16, 1.35 * power, 'bandpass', 1500 * bright, 0.9);
    this.tone(dest, t, 0.22, 0.55 * power, 215, 46, 'sine');
    this.tone(dest, t, 0.09, 0.2 * power, 420, 130, 'triangle');
    // 화음이 안 맞는 짧은 배음 = 쇠 부딪는 소리
    this.tone(dest, t, 0.12, 0.11 * power, 1730 * bright, 1690 * bright, 'triangle');
    this.tone(dest, t, 0.08, 0.08 * power, 2890 * bright, 2840 * bright, 'sine');
  }

  /** 밀리콘 울림: 바닥 음 + 배음이 천천히 출렁이며 남는다 */
  private miliconDrone(dest: AudioNode, t: number, dur: number, gain: number, root: number, bright: number): void {
    const ctx = this.ctx!;
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.0001, t);
    bus.gain.exponentialRampToValueAtTime(gain, t + 0.2);
    bus.gain.setValueAtTime(gain, t + dur * 0.35);
    bus.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    // 출렁임(초당 4.5번쯤)
    const trem = ctx.createGain();
    trem.gain.value = 0.8;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 4.5;
    const depth = ctx.createGain();
    depth.gain.value = 0.2;
    lfo.connect(depth).connect(trem.gain);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 1.2;
    lp.frequency.setValueAtTime(2600 * bright, t);
    lp.frequency.exponentialRampToValueAtTime(420, t + dur);
    trem.connect(lp).connect(bus).connect(dest);
    // [배수, 파형, 음량, 디튠]
    const voices: readonly (readonly [number, OscillatorType, number, number])[] = [
      [1, 'sine', 0.5, 0], [2, 'sawtooth', 0.16, -8], [2, 'sawtooth', 0.16, 8], [3, 'triangle', 0.14, 3], [8, 'triangle', 0.1, -4], [12, 'sine', 0.05, 5],
    ];
    const oscs = [lfo];
    for (const [mul, type, vol, detune] of voices) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = root * mul;
      o.detune.value = detune;
      const g = ctx.createGain();
      g.gain.value = vol;
      o.connect(g).connect(trem);
      oscs.push(o);
    }
    for (const o of oscs) {
      o.start(t);
      o.stop(t + dur + 0.03);
    }
  }

  /** 여러 겹이 한꺼번에 울려도 찢어지지 않게 전체를 낮춘다 */
  private miliconBus(gain: number): AudioNode {
    const g = this.ctx!.createGain();
    g.gain.value = gain;
    g.connect(this.master!);
    return g;
  }

  /** 밀리콘 처치음: 충격 → 기계 잡음 → 킬마다 높아지는 낮은 울림 */
  private miliconKill(t: number, streak: number, head: boolean): void {
    const dest = this.miliconBus(0.75);
    const idx = Math.min(MILICON_ROOTS.length - 1, streak - 1);
    const bright = 1 + idx * 0.06 + (head ? 0.08 : 0);
    this.miliconImpact(dest, t, 1, bright);
    this.noiseSwell(dest, t + 0.07, 0.09, 0.3, 1.5, 2000 * bright, 2900 * bright, 1.3);
    // 노리쇠가 걸리는 듯한 짧은 '찰칵'
    this.noiseBurst(dest, t + 0.24, 0.05, 1.3, 'bandpass', 3300 * bright, 4);
    this.miliconDrone(dest, t + 0.03, 1.15 + idx * 0.08, 0.3, MILICON_ROOTS[idx]!, bright);
  }

  /**
   * 밀리콘 에이스: 마지막 킬의 처치음 위에 이어진다.
   * 짧은 충격 두 번 → 빨아들이는 잡음 → 가장 큰 충격과 긴 울림(한 옥타브 아래로 내려앉음)
   */
  private miliconAce(t: number): void {
    const dest = this.miliconBus(0.6);
    this.miliconImpact(dest, t + 0.34, 0.7, 1.1);
    this.miliconImpact(dest, t + 0.48, 0.8, 1.2);
    this.noiseSwell(dest, t + 0.52, 0.34, 0.06, 1.1, 900, 4200, 1.3);
    const fin = t + 0.9;
    this.miliconImpact(dest, fin, 1.15, 1);
    this.tone(dest, fin, 0.9, 0.34, 110, 36, 'sine');
    this.noiseSwell(dest, fin + 0.08, 0.05, 0.5, 1.2, 2600, 1500, 1.3);
    this.miliconDrone(dest, fin + 0.02, 2.1, 0.32, 73.42, 1.25);
    this.miliconDrone(dest, fin + 0.05, 1.9, 0.15, 110.0, 1.1);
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
