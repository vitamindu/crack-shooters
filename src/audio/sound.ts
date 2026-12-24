/**
 * WebAudio 합성음(L1). 파일 없이 노이즈·사인파로 만든다. 월드 소리는 3D 위치(L2).
 * 첫 터치 뒤에 받은 AudioContext로만 소리를 낸다(브라우저 정책).
 */
import type { SkinKillSound, SkinSoundPreset } from '../data/skins';
import type { FireMode, WeaponId } from '../data/weapons';
import { createRng } from '../game/rng';
import { FOLEY, renderFoley, type FoleyKind } from './foley';
import { PRIME_FOLEY_GAIN, renderPrimeAce, renderPrimeFoley, renderPrimeKill } from './prime';
import { renderImpact, type ImpactKind } from './impacts';
import { renderBladeThrow } from './blades';
import { GUN_VOICES, GUNSHOT_RATE, renderGunshot, type GunId } from './gunshot';

type Pos = readonly [number, number, number];

type Points = readonly (readonly [number, number])[];

/** 설치·해체 소리가 줄지 않고 들리는 거리(m). 발소리·총 만지는 소리(2m)보다 멀리 들려야 막으러 갈 수 있다 */
const BOMB_REACH = 7;

/** 처치음·에이스음 한 벌. 틀(타격 → 금속 잡음 → 베이스)은 같고 음색만 다르다 */
interface KillTheme {
  /** 1~5킬 베이스 음과 에이스 마지막 음(Hz) */
  notes: readonly [number, number, number, number, number];
  aceNote: number;
  /** 에이스 타격 간격(초) */
  step: number;
  /** 전체 음량, 눌러 단단하게 하는 정도 */
  level: number;
  drive: number;
  /** '쿵' 시작·끝 주파수와 세기 */
  thump: readonly [number, number, number];
  /** '딱' 주파수·세기 */
  crack: readonly [number, number];
  /** 타격 뒤 잡음: 주파수·Q·세기·모양 */
  grit: readonly [number, number, number, Points];
  /** 가운데 잡음: 주파수·세기·모양 */
  body: readonly [number, number, Points];
  bass: {
    gain: number;
    /** 처치음·에이스 마지막 길이(초) */
    dur: number;
    aceDur: number;
    /** 저역 통과: 처음 → 0.14초 뒤 → 끝, Q */
    filter: readonly [number, number, number, number];
    /** [파형, 배수, 음량] */
    voices: readonly (readonly [OscillatorType, number, number])[];
  };
  /** 타격 뒤에 얹는 짧은 음들: [지난 시간, 베이스 음의 배수, 음량, 길이] */
  plucks: readonly (readonly [number, number, number, number])[];
}

/** 프라임만은 통째로 구운 소리를 쓴다(prime.ts) */
const KILL_THEMES: Record<Exclude<SkinKillSound, 'prime'>, KillTheme> = {
  // 기본 지급: 군더더기 없는 표준 장비. 짧고 마른 타격, 탄피 같은 '팅' 한 번
  default: {
    notes: [98.0, 110.0, 123.47, 130.81, 146.83], aceNote: 196.0, step: 0.3, level: 0.46, drive: 1.5,
    thump: [185, 58, 1], crack: [4200, 0.95],
    grit: [1900, 1.2, 0.5, [[0, 0.9], [0.05, 0.6], [0.12, 0.7], [0.2, 0.25], [0.42, 0.03], [0.6, 0]]],
    body: [700, 0.4, [[0, 0.9], [0.08, 0.7], [0.2, 0.3], [0.45, 0]]],
    bass: {
      gain: 0.42, dur: 0.75, aceDur: 1.2, filter: [1500, 520, 320, 1.2],
      voices: [['triangle', 1, 0.9], ['sawtooth', 1, 0.35], ['sine', 2, 0.18]],
    },
    plucks: [[0.13, 16, 0.07, 0.16]],
  },
  // 네온 펑크: 전자 킥과 '삐' 하는 디지털 잡음, 튕기는 신스 베이스 + 위로 톡톡 오르는 두 음
  neon: {
    notes: [92.5, 110.0, 123.47, 138.59, 164.81], aceNote: 220.0, step: 0.3, level: 0.36, drive: 2.2,
    thump: [320, 50, 1], crack: [7200, 0.6],
    grit: [4300, 2.4, 1.3, [[0, 0.8], [0.04, 0.25], [0.1, 0.9], [0.13, 0.2], [0.2, 0.8], [0.24, 0.15], [0.6, 0.04], [0.9, 0]]],
    body: [1300, 0.32, [[0, 0.8], [0.1, 0.7], [0.25, 0.4], [0.6, 0]]],
    bass: {
      gain: 0.46, dur: 1, aceDur: 1.5, filter: [4200, 900, 480, 5],
      voices: [['square', 1, 0.55], ['sawtooth', 1, 0.4], ['sine', 1, 0.45]],
    },
    plucks: [[0.1, 4, 0.13, 0.12], [0.2, 6, 0.13, 0.22]],
  },
  // 밀리콘: 무겁고 거친 금속 타격 + 낮고 단단한 베이스(사용자가 3차로 확정)
  milicon: {
    notes: [82.41, 87.31, 98.0, 103.83, 110.0], aceNote: 146.83, step: 0.35, level: 0.38, drive: 1.8,
    thump: [215, 52, 1], crack: [5200, 0.62],
    grit: [2500, 1.1, 0.8, [[0, 0.7], [0.05, 0.55], [0.13, 1], [0.26, 0.95], [0.34, 0.36], [0.62, 0.15], [1, 0.045], [1.5, 0.004]]],
    body: [850, 0.42, [[0, 0.7], [0.1, 0.8], [0.28, 0.8], [0.5, 0.35], [0.9, 0.1], [1.4, 0.005]]],
    bass: {
      gain: 0.5, dur: 1.15, aceDur: 1.6, filter: [2400, 620, 380, 2.5],
      voices: [['sawtooth', 1, 0.75], ['sine', 1, 0.6], ['square', 2, 0.12]],
    },
    plucks: [],
  },
};

/** 맞고 터지고 밟는 소리: 미리 굽는 가짓수(같은 소리가 되풀이되지 않게) */
const IMPACT_VARIANTS: Record<ImpactKind, number> = { body: 3, head: 2, swing: 2, stab: 2, explosion: 1, step: 5 };

/** 발소리 크기 보정: 예전 합성음과 비슷하게(상대 위치를 듣는 거리가 달라지지 않게) */
const STEP_LEVEL = 0.4;

/** 총 만지는 소리의 높낮이: 작은 총은 가볍게, 큰 총은 묵직하게 */
const FOLEY_PITCH: Record<GunId, number> = {
  spark: 1.16, hammer: 1, hornet: 1.18, buzz: 1.1, blitz: 1.06, lancer: 1, viper: 0.95, scatter: 0.98, breacher: 0.88, falcon: 0.94, longshot: 0.84,
  opus: 0.9, blades: 1.3, rocket: 0.8,
};
/** 프라임 처치음 번호에서 에이스음 자리(1~5는 처치음) */
const PRIME_ACE = 6;
/** 같은 총도 매번 조금 다르게: 미리 굽는 가짓수 */
const SHOT_VARIANTS = 2;
/** 동시에 울리는 남의 총소리 최대 수(자리를 차지하는 시간은 SHOT_SLOT초) */
const MAX_WORLD_SHOTS = 10;
const SHOT_SLOT = 0.25;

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
    this.shots.clear();
    this.foleys.clear();
    this.impacts.clear();
    this.primeKills.clear();
    this.lastPrimeKill = null;
    this.lastOwn = null;
    this.bakeShots();
  }

  get ready(): boolean {
    return this.ctx !== null && this.ctx.state === 'running';
  }

  /** 듣는 위치·방향(카메라) */
  setListener(x: number, y: number, z: number, yaw: number): void {
    this.ear = [x, y, z];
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
  /** 구워 둔 총성 */
  private shots = new Map<string, AudioBuffer>();
  private shotCount = 0;
  private foleys = new Map<string, AudioBuffer>();
  private foleyCount = 0;
  private primeKills = new Map<number, AudioBuffer>();
  /** 울리고 있는 프라임 처치음(다음 처치음이 오면 비켜 준다) */
  private lastPrimeKill: GainNode | null = null;
  /** 마지막 내 에이스 소리의 음량(다음 에이스가 끊는다) */
  private lastAce: GainNode | null = null;
  private impacts = new Map<string, AudioBuffer>();
  private impactCount = 0;
  /** 예약해 둔 노리쇠 소리(무기를 바꾸면 멈춘다) */
  private pendingFoley = new Set<AudioBufferSourceNode>();
  private lastOwn: GainNode | null = null;
  /** 듣는 위치(먼 총성을 먹먹하게) */
  private ear: Pos = [0, 0, 0];

  /**
   * pos가 없으면 내 소리(위치 없음). 위치 소리는 life초 뒤 패너를 떼어 낸다
   * (떼지 않으면 교전 중 초당 수십 개씩 쌓여 오디오 처리가 점점 무거워진다).
   */
  private out(pos: Pos | null, life = 0.5, ref = 2): AudioNode | null {
    const ctx = this.ctx;
    if (!ctx || !this.master) return null;
    if (!pos) return this.master;
    const p = ctx.createPanner();
    p.panningModel = 'equalpower';
    p.distanceModel = 'inverse';
    p.refDistance = ref;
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

  private shotBuffer(gun: GunId, preset: SkinSoundPreset, variant: number): AudioBuffer {
    const key = `${gun}:${preset}:${variant}`;
    let buf = this.shots.get(key);
    if (!buf) {
      const ctx = this.ctx!;
      const data = renderGunshot(GUN_VOICES[gun], preset, GUNSHOT_RATE, 7001 + variant * 131);
      buf = ctx.createBuffer(1, data.length, GUNSHOT_RATE);
      buf.copyToChannel(data, 0);
      this.shots.set(key, buf);
    }
    return buf;
  }

  /** 칼바람을 한꺼번에 던지는 소리(개수별) */
  private volleyBuffer(count: number): AudioBuffer {
    const key = `volley:${count}`;
    let buf = this.shots.get(key);
    if (!buf) {
      const data = renderBladeThrow(count, GUNSHOT_RATE, 7300 + count);
      buf = this.ctx!.createBuffer(1, data.length, GUNSHOT_RATE);
      buf.copyToChannel(data, 0);
      this.shots.set(key, buf);
    }
    return buf;
  }

  /** 아직 굽지 않은 소리(경기에 먼저 쓰이는 순서) */
  private bakeJobs: (() => void)[] = [];
  private bakeTotal = 0;

  /** 소리를 하나 미리 굽는다(로딩 화면에서 이어서 부른다). 더 구울 게 있으면 true */
  bakeStep(): boolean {
    this.bakeJobs.shift()?.();
    return this.bakeJobs.length > 0;
  }

  /** 미리 구운 비율 0~1 */
  get bakeProgress(): number {
    return this.bakeTotal === 0 ? 1 : 1 - this.bakeJobs.length / this.bakeTotal;
  }

  /** 첫 발에서 멈칫하지 않게 총성을 틈틈이 하나씩 미리 굽는다(메뉴에 있는 동안) */
  private bakeShots(): void {
    const jobs: (() => void)[] = (Object.keys(FOLEY) as FoleyKind[]).map((k) => () => void this.foleyBuffer(k));
    for (const k of Object.keys(IMPACT_VARIANTS) as ImpactKind[]) {
      for (let i = 0; i < IMPACT_VARIANTS[k]; i++) jobs.push(() => void this.impactBuffer(k, i));
    }
    for (const gun of Object.keys(GUN_VOICES) as GunId[]) {
      for (let i = 0; i < SHOT_VARIANTS; i++) jobs.push(() => void this.shotBuffer(gun, 'default', i));
    }
    for (let n = 2; n <= 5; n++) jobs.push(() => void this.volleyBuffer(n));
    for (let i = 0; i < SHOT_VARIANTS; i++) jobs.push(() => void this.shotBuffer('viper', 'funky_cyber', i), () => void this.shotBuffer('viper', 'prime', i));
    for (const k of Object.keys(FOLEY) as FoleyKind[]) jobs.push(() => void this.foleyBuffer(k, true));
    for (let n = 1; n <= PRIME_ACE; n++) jobs.push(() => void this.primeKillBuffer(n));
    this.bakeJobs = jobs;
    this.bakeTotal = jobs.length;
    const next = (): void => {
      if (this.bakeJobs === jobs && this.bakeStep()) setTimeout(next, 60);
    };
    setTimeout(next, 200);
  }

  /** 총성. count = 한꺼번에 던진 칼날 수(칼바람). pos가 없으면 내 총. 멀리서 쏘면 작을 뿐 아니라 먹먹하게 들린다 */
  shot(weapon: WeaponId, pos: Pos | null, preset: SkinSoundPreset = 'default', count = 1): void {
    if (!this.ready || weapon === 'knife') return;
    const ctx = this.ctx!;
    if (pos) {
      if (this.worldShots >= MAX_WORLD_SHOTS) return;
      this.worldShots++;
      setTimeout(() => this.worldShots--, SHOT_SLOT * 1000);
    }
    const t = ctx.currentTime;
    this.shotCount++;
    const buf = weapon === 'blades' && count > 1 ? this.volleyBuffer(Math.min(5, count)) : this.shotBuffer(weapon, preset, this.shotCount % SHOT_VARIANTS);
    const d = this.out(pos, buf.duration * 1.05);
    if (!d) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = 0.975 + ((this.shotCount * 0.618) % 1) * 0.05;
    const g = ctx.createGain();
    g.gain.value = GUN_VOICES[weapon].gain * (pos ? 1.15 : 1);
    if (pos) {
      src.connect(this.air(pos)).connect(g).connect(d);
    } else {
      // 연사하면 앞 발의 꼬리를 줄여 뭉개지지 않게 한다(마지막 발만 끝까지 울린다)
      if (this.lastOwn) this.lastOwn.gain.setTargetAtTime(this.lastOwn.gain.value * 0.12, t, 0.03);
      this.lastOwn = g;
      src.connect(g).connect(d);
    }
    src.start(t);
  }

  private impactBuffer(kind: ImpactKind, variant: number): AudioBuffer {
    const key = `${kind}:${variant}`;
    let buf = this.impacts.get(key);
    if (!buf) {
      const data = renderImpact(kind, GUNSHOT_RATE, 901 + variant * 77);
      buf = this.ctx!.createBuffer(1, data.length, GUNSHOT_RATE);
      buf.copyToChannel(data, 0);
      this.impacts.set(key, buf);
    }
    return buf;
  }

  /** 먼 소리는 작을 뿐 아니라 먹먹하다: 거리만큼 고음을 깎는 필터 */
  private air(pos: Pos): BiquadFilterNode {
    const f = this.ctx!.createBiquadFilter();
    f.type = 'lowpass';
    const dist = Math.hypot(pos[0] - this.ear[0], pos[1] - this.ear[1], pos[2] - this.ear[2]);
    f.frequency.value = Math.max(1100, 15000 / (1 + dist / 9));
    return f;
  }

  private impact(kind: ImpactKind, pos: Pos | null, gain: number, rate = 1): void {
    if (!this.ready) return;
    const ctx = this.ctx!;
    this.impactCount++;
    const buf = this.impactBuffer(kind, this.impactCount % IMPACT_VARIANTS[kind]);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate * (0.96 + ((this.impactCount * 0.618) % 1) * 0.08);
    const d = this.out(pos, buf.duration / rate / 0.95);
    if (!d) return;
    const g = ctx.createGain();
    g.gain.value = gain;
    if (pos) src.connect(this.air(pos)).connect(g).connect(d);
    else src.connect(g).connect(d);
    src.start(ctx.currentTime);
  }

  swing(): void {
    this.impact('swing', null, 0.26);
  }

  /** 대쉬: 낮고 센 바람 소리 */
  dash(pos: Pos | null): void {
    this.impact('swing', pos, pos ? 0.9 : 0.5);
  }

  /** 앵커: 설치·회수(짧은 전자음), 이동(휙 올라가는 소리), 맞음·부서짐 */
  anchor(kind: 'place' | 'recall' | 'teleport' | 'hit' | 'broken', pos: Pos | null): void {
    if (!this.ready) return;
    const o = this.out(pos, 0.6, 4);
    if (!o) return;
    const t = this.ctx!.currentTime;
    if (kind === 'place' || kind === 'recall') {
      const up = kind === 'place';
      this.tone(o, t, 0.12, 0.2, up ? 420 : 700, up ? 560 : 520, 'triangle');
      this.tone(o, t + 0.1, 0.2, 0.2, up ? 700 : 420, up ? 720 : 400, 'triangle');
    } else if (kind === 'teleport') {
      // 손가락 튕기는 딱 소리 + 휙
      this.noiseBurst(o, t, 0.045, 1.1, 'bandpass', 2300, 1.4);
      this.tone(o, t, 0.05, 0.4, 1500, 900, 'triangle');
      this.tone(o, t, 0.28, 0.32, 240, 1500, 'sawtooth');
      this.tone(o, t + 0.05, 0.4, 0.22, 1300, 500, 'sine');
      this.noiseBurst(o, t, 0.35, 0.3, 'bandpass', 1800, 0.8);
    } else {
      const big = kind === 'broken';
      this.tone(o, t, big ? 0.35 : 0.08, big ? 0.35 : 0.2, big ? 900 : 1400, big ? 120 : 1000, 'square');
      if (big) this.noiseBurst(o, t, 0.4, 0.5, 'highpass', 2200);
    }
  }

  /** 트랩: 침(찰칵 + 팽팽해지는 줄), 걸림(줄 튕김 + 경보), 부서짐, 뇌진탕(쿵) */
  trap(kind: 'place' | 'catch' | 'break' | 'concuss', pos: Pos | null): void {
    if (!this.ready) return;
    const o = this.out(pos, 0.7, 5);
    if (!o) return;
    const t = this.ctx!.currentTime;
    if (kind === 'place') {
      this.noiseBurst(o, t, 0.04, 0.6, 'bandpass', 2600, 1.5);
      this.tone(o, t + 0.05, 0.25, 0.18, 260, 640, 'triangle');
    } else if (kind === 'catch') {
      this.tone(o, t, 0.3, 0.4, 520, 170, 'sawtooth');
      this.noiseBurst(o, t, 0.06, 0.8, 'highpass', 2400);
      for (const i of [0, 1, 2]) this.tone(o, t + 0.12 + i * 0.13, 0.08, 0.26, 1250, 1250, 'square');
    } else if (kind === 'break') {
      this.tone(o, t, 0.3, 0.3, 1100, 140, 'square');
      this.noiseBurst(o, t, 0.35, 0.6, 'highpass', 2600);
    } else {
      this.tone(o, t, 0.5, 0.7, 110, 38, 'sine');
      this.noiseBurst(o, t, 0.3, 0.7, 'lowpass', 900);
    }
  }

  /** 뇌진탕의 이명: 높은 삐 소리가 sec초에 걸쳐 잦아든다 */
  tinnitus(sec: number): void {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    this.tone(this.master!, t, sec, 0.16, 4100, 4060, 'sine');
    this.tone(this.master!, t, sec * 0.8, 0.07, 5870, 5850, 'sine');
  }

  /** 궁극기(§P-1) */
  ult(kind: 'ready' | 'mark' | 'down' | 'back' | 'blades' | 'opus' | 'rocket' | 'aim' | 'wave' | 'duel' | 'return' | 'scan' | 'reveal' | 'field' | 'splat', pos: Pos | null): void {
    if (!this.ready) return;
    const o = this.out(pos, 1.6, 7);
    if (!o) return;
    const t = this.ctx!.currentTime;
    const chord = (hz: readonly number[], step: number, dur: number, gain: number, type: OscillatorType = 'sine', bend = 1.01): void => hz.forEach((f, i) => this.tone(o, t + i * step, dur, gain, f, f * bend, type));
    switch (kind) {
      case 'ready':
        chord([523, 784, 1047], 0.08, 0.5, 0.14);
        break;
      case 'mark':
        chord([196, 294, 392, 587], 0.07, 0.9, 0.2);
        this.noiseBurst(o, t, 0.6, 0.25, 'bandpass', 900, 0.8);
        break;
      case 'down':
        // 재처럼 흩어진다
        this.tone(o, t, 0.7, 0.35, 620, 90, 'triangle');
        this.noiseBurst(o, t, 0.8, 0.5, 'highpass', 3200);
        break;
      case 'back':
        // 거꾸로 모여든다
        this.tone(o, t, 0.75, 0.28, 110, 660, 'triangle');
        [392, 587, 784].forEach((f, i) => this.tone(o, t + 0.55 + i * 0.05, 0.8, 0.2, f, f, 'sine'));
        this.noiseBurst(o, t + 0.1, 0.6, 0.25, 'bandpass', 2400, 1.2);
        break;
      case 'blades':
        for (let i = 0; i < 5; i++) this.tone(o, t + i * 0.055, 0.22, 0.12, 1500 + i * 260, 2100 + i * 260, 'triangle');
        this.noiseBurst(o, t, 0.4, 0.4, 'highpass', 4200);
        break;
      case 'opus':
        chord([330, 415, 494, 659], 0.06, 0.8, 0.13, 'triangle');
        this.noiseBurst(o, t + 0.24, 0.05, 0.7, 'bandpass', 2600, 2);
        break;
      case 'rocket':
        this.tone(o, t, 0.35, 0.4, 90, 210, 'sawtooth');
        this.noiseBurst(o, t + 0.25, 0.08, 0.8, 'bandpass', 1500, 1.4);
        break;
      case 'aim':
        this.tone(o, t, 0.5, 0.22, 140, 330, 'sine');
        break;
      case 'wave':
        this.tone(o, t, 1.1, 0.5, 260, 60, 'sawtooth');
        this.noiseBurst(o, t, 0.9, 0.5, 'bandpass', 700, 0.7);
        break;
      case 'duel':
        this.tone(o, t, 1.2, 0.5, 75, 300, 'sine');
        chord([311, 370, 466], 0.1, 1, 0.16, 'triangle', 0.98);
        break;
      case 'return':
        this.tone(o, t, 0.6, 0.35, 300, 80, 'sine');
        this.noiseBurst(o, t, 0.4, 0.4, 'highpass', 2800);
        break;
      case 'scan':
        for (let i = 0; i < 8; i++) this.tone(o, t + i * 0.09, 0.05, 0.12, i % 3 === 0 ? 1320 : 990, 1100, 'square');
        break;
      case 'reveal':
        this.tone(o, t, 0.5, 0.3, 1480, 1470, 'sine');
        this.tone(o, t + 0.12, 0.6, 0.22, 740, 735, 'sine');
        break;
      case 'field':
        this.tone(o, t, 0.6, 0.35, 330, 150, 'triangle');
        this.noiseBurst(o, t, 0.5, 0.3, 'bandpass', 1200, 1);
        break;
      case 'splat':
        this.noiseBurst(o, t, 0.35, 0.9, 'lowpass', 1300);
        this.tone(o, t, 0.3, 0.7, 170, 45, 'sine');
        this.noiseBurst(o, t + 0.12, 0.5, 0.35, 'bandpass', 2600, 1);
        break;
    }
  }

  /** 보호막: 켜기(차오르는 울림), 막음(유리처럼 깨짐) */
  shield(act: 'on' | 'block', pos: Pos | null): void {
    if (!this.ready) return;
    const o = this.out(pos, 0.7, 5);
    if (!o) return;
    const t = this.ctx!.currentTime;
    if (act === 'on') {
      [330, 495, 660].forEach((hz, i) => this.tone(o, t + i * 0.05, 0.45, 0.16, hz, hz * 1.02, 'sine'));
      this.noiseBurst(o, t, 0.35, 0.12, 'bandpass', 1500, 0.8);
    } else {
      this.tone(o, t, 0.12, 0.4, 1900, 700, 'triangle');
      this.noiseBurst(o, t, 0.09, 0.8, 'highpass', 3200);
      this.noiseBurst(o, t + 0.05, 0.35, 0.35, 'bandpass', 5200, 2);
    }
  }

  /** 화염병이 깨지며 불이 번진다 */
  ignite(pos: Pos): void {
    if (!this.ready) return;
    const o = this.out(pos, 1, 6);
    if (!o) return;
    const t = this.ctx!.currentTime;
    this.noiseBurst(o, t, 0.1, 0.9, 'highpass', 3600);
    this.tone(o, t, 0.06, 0.3, 2600, 1500, 'triangle');
    this.noiseBurst(o, t + 0.04, 0.8, 0.9, 'lowpass', 700);
  }

  /** 타는 소리 한 조각(불마다 짧게 되풀이) */
  crackle(pos: Pos): void {
    if (!this.ready) return;
    const o = this.out(pos, 0.45, 4);
    if (!o) return;
    const t = this.ctx!.currentTime;
    this.noiseBurst(o, t, 0.42, 0.35, 'lowpass', 520);
    for (let i = 0; i < 3; i++) this.noiseBurst(o, t + Math.random() * 0.3, 0.02, 0.4, 'highpass', 2200 + Math.random() * 1800);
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
    // 숨이 트이듯 밝게 올라가는 화음 + 옅은 바람
    [392, 523, 659, 784, 1047].forEach((hz, i) => this.tone(this.master!, t + i * 0.055, 0.42, 0.13, hz, hz, 'sine'));
    this.noiseBurst(this.master!, t, 0.4, 0.05, 'bandpass', 2600, 0.8);
  }

  empty(): void {
    this.click(900, 0.2);
  }

  private foleyBuffer(kind: FoleyKind, prime = false): AudioBuffer {
    const key = `${kind}:${prime}`;
    let buf = this.foleys.get(key);
    if (!buf) {
      const data = (prime ? renderPrimeFoley : renderFoley)(kind, GUNSHOT_RATE, 311);
      buf = this.ctx!.createBuffer(1, data.length, GUNSHOT_RATE);
      buf.copyToChannel(data, 0);
      this.foleys.set(key, buf);
    }
    return buf;
  }

  /** 총 만지는 소리(탄창·노리쇠·펌프·탄). 큰 총일수록 낮고 무겁다. delay초 뒤에 낸다 */
  foley(kind: FoleyKind, weapon: WeaponId, delay = 0, preset: SkinSoundPreset = 'default'): void {
    if (!this.ready || weapon === 'knife') return;
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    const prime = preset === 'prime';
    src.buffer = this.foleyBuffer(kind, prime);
    this.foleyCount++;
    src.playbackRate.value = (prime ? 1 : FOLEY_PITCH[weapon]) * (0.98 + ((this.foleyCount * 0.618) % 1) * 0.04);
    const g = ctx.createGain();
    g.gain.value = prime ? PRIME_FOLEY_GAIN[kind] : FOLEY[kind].gain;
    src.connect(g).connect(this.master!);
    src.start(ctx.currentTime + delay);
    if (delay > 0) {
      this.pendingFoley.add(src);
      src.onended = () => this.pendingFoley.delete(src);
    }
  }

  /** 쏜 뒤 손으로 당기는 총(볼트·펌프): 화면의 손동작에 맞춰 철컥 */
  cycleAction(weapon: WeaponId, mode: FireMode): void {
    if (mode === 'bolt') {
      this.foley('boltBack', weapon, 0.27);
      this.foley('boltForward', weapon, 0.43);
    } else if (mode === 'pump') {
      this.foley('boltBack', weapon, 0.12);
      this.foley('boltForward', weapon, 0.28);
    }
  }

  /** 무기를 바꾸면 아직 안 난 노리쇠 소리를 거둔다 */
  cancelFoley(): void {
    for (const src of this.pendingFoley) src.stop();
    this.pendingFoley.clear();
  }

  /**
   * 피격·처치음:
   * - 명중: 머리 '팅'(프라이팬), 몸 '퍽', 칼은 '푹'
   * - 처치(killed): 든 무기 스킨의 처치음. 1~5킬마다 음이 오른다(에이스는 ace()가 이어받는다)
   */
  hit(head: boolean, killed: boolean, streak = 1, killSound: SkinKillSound = 'default', melee = false): void {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    if (melee) this.impact('stab', null, 0.48);
    else if (head) this.impact('head', null, 0.55);
    else this.impact('body', null, 0.38);
    if (killed && killSound === 'prime') {
      this.primeKill(Math.max(1, Math.min(5, streak)), t + 0.015);
    } else if (killed && killSound !== 'prime') {
      this.killSting(KILL_THEMES[killSound], t + 0.015, Math.max(1, streak), head);
    }
  }

  private primeKillBuffer(n: number): AudioBuffer {
    let buf = this.primeKills.get(n);
    if (!buf) {
      const data = n === PRIME_ACE ? renderPrimeAce(GUNSHOT_RATE) : renderPrimeKill(n, GUNSHOT_RATE);
      buf = this.ctx!.createBuffer(1, data.length, GUNSHOT_RATE);
      buf.copyToChannel(data, 0);
      this.primeKills.set(n, buf);
    }
    return buf;
  }

  /** 프라임 처치음(1~5)·에이스음(PRIME_ACE). 앞 소리는 재빨리 줄여 뭉개지지 않게 한다 */
  private primeKill(n: number, t: number): void {
    const ctx = this.ctx!;
    this.lastPrimeKill?.gain.setTargetAtTime(0, t, 0.02);
    const src = ctx.createBufferSource();
    src.buffer = this.primeKillBuffer(n);
    const g = ctx.createGain();
    g.gain.value = n === PRIME_ACE ? 0.5 : 0.46;
    this.lastPrimeKill = g;
    src.connect(g).connect(this.master!);
    src.start(t);
  }

  /** 음량을 [지난 시간, 값] 점들로 잇는다. 첫 점은 바로, 나머지는 지수 곡선 */
  private shape(g: AudioParam, t: number, pts: Points): void {
    pts.forEach(([dt, v], i) => {
      if (i === 0) g.setValueAtTime(Math.max(0.0001, v), t + dt);
      else g.exponentialRampToValueAtTime(Math.max(0.0001, v), t + dt);
    });
  }

  /** 모양을 정한 잡음 한 겹 */
  private noiseLayer(dest: AudioNode, t: number, freq: number, q: number, gain: number, pts: Points): void {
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

  /** 처치음이 모이는 곳: 살짝 눌러 단단하게 만들고, 겹쳐도 찢어지지 않게 한다 */
  private killBus(th: KillTheme): { input: AudioNode; out: GainNode } {
    const ctx = this.ctx!;
    const drive = ctx.createWaveShaper();
    const curve = new Float32Array(1025);
    for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh((i / 512 - 1) * th.drive);
    drive.curve = curve;
    const g = ctx.createGain();
    g.gain.value = th.level;
    drive.connect(g).connect(this.master!);
    return { input: drive, out: g };
  }

  /** 타격: 딱 → 쿵(빠르게 떨어져 바로 멎음), 그동안 잡음이 빈틈없이 찬다 */
  private killImpact(th: KillTheme, dest: AudioNode, t: number, power: number, bright: number, grit: number): void {
    const ctx = this.ctx!;
    const [f0, f1, thump] = th.thump;
    const k = power * thump;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(f0, t);
    o.frequency.setValueAtTime(f0 * 0.953, t + 0.03);
    o.frequency.exponentialRampToValueAtTime(f1, t + 0.075);
    const g = ctx.createGain();
    this.shape(g.gain, t, [[0, 0.5 * k], [0.02, 0.62 * k], [0.1, 0.6 * k], [0.2, 0.1 * k], [0.27, 0]]);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + 0.3);
    this.noiseLayer(dest, t, th.crack[0] * bright, 0.6, th.crack[1] * power, [[0, 1], [0.012, 0.8], [0.04, 0.3], [0.09, 0]]);
    this.noiseLayer(dest, t, th.grit[0] * bright, th.grit[1], th.grit[2] * grit, th.grit[3]);
    this.noiseLayer(dest, t, th.body[0] * bright, 0.9, th.body[1] * grit, th.body[2]);
    this.noiseLayer(dest, t, 260, 0.9, 0.5 * power, [[0, 1], [0.05, 0.7], [0.3, 0.35], [0.7, 0]]);
  }

  /**
   * 베이스: 저역 통과로 '둥' 하고 빠르게 닫아 단단하게.
   * 음높이는 끝까지 고정, 겹친 음을 어긋나게 하지 않는다(흐물거림·오르간 느낌 방지).
   */
  private killBass(th: KillTheme, dest: AudioNode, t: number, note: number, gain: number, dur: number): void {
    const ctx = this.ctx!;
    const [open, mid, end, q] = th.bass.filter;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = q;
    lp.frequency.setValueAtTime(open, t);
    lp.frequency.exponentialRampToValueAtTime(mid, t + 0.14);
    lp.frequency.exponentialRampToValueAtTime(end, t + dur);
    const g = ctx.createGain();
    this.shape(g.gain, t, [[0, 0], [0.006, gain], [0.14, gain * 0.62], [dur * 0.5, gain * 0.3], [dur * 0.85, gain * 0.07], [dur, 0.001]]);
    lp.connect(g).connect(dest);
    for (const [type, mul, vol] of th.bass.voices) {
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

  private killPlucks(th: KillTheme, dest: AudioNode, t: number, note: number): void {
    for (const [dt, mul, gain, dur] of th.plucks) this.tone(dest, t + dt, dur, gain, note * mul, note * mul, 'triangle');
  }

  /** 처치음: 단단한 타격 + 킬마다 조금씩 오르는 베이스 */
  private killSting(th: KillTheme, t: number, streak: number, head: boolean, dest: AudioNode = this.killBus(th).input): void {
    const idx = Math.min(th.notes.length - 1, streak - 1);
    const note = th.notes[idx]!;
    this.killImpact(th, dest, t, 1, 1 + idx * 0.04 + (head ? 0.08 : 0), 1);
    this.killBass(th, dest, t + 0.05, note, th.bass.gain, th.bass.dur);
    this.killPlucks(th, dest, t, note);
  }

  /**
   * 내 에이스(5킬)와 오버킬(6킬부터 매번): 5킬 처치음으로 시작하는 에이스 소리 전체.
   * 앞의 에이스 소리가 아직 나고 있으면 끊고 처음부터 다시 낸다.
   */
  ace(killSound: SkinKillSound = 'default'): void {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    this.lastAce?.gain.setTargetAtTime(0, t, 0.012);
    this.lastAce = null;
    if (killSound === 'prime') {
      this.primeKill(PRIME_ACE, t + 0.015);
      this.lastAce = this.lastPrimeKill;
      return;
    }
    const th = KILL_THEMES[killSound];
    const bus = this.killBus(th);
    this.lastAce = bus.out;
    this.killSting(th, t + 0.015, 5, false, bus.input);
    this.aceTail(th, bus.input, t);
  }

  /** 남이 에이스를 했을 때 */
  otherAce(): void {
    if (!this.ready) return;
    const th = KILL_THEMES.default;
    this.aceTail(th, this.killBus(th).input, this.ctx!.currentTime);
  }

  /**
   * 에이스 뒷부분: 5킬 처치음에 이어 같은 간격으로 두드리다가,
   * 마지막 타격에서 음이 위로 뛰어 단단하게 버티며 끝난다(내려가는 음 없음).
   */
  private aceTail(th: KillTheme, dest: AudioNode, t: number): void {
    this.killImpact(th, dest, t + th.step, 0.75, 1.1, 0.55);
    this.killImpact(th, dest, t + th.step * 2, 0.85, 1.2, 0.65);
    const fin = t + th.step * 3;
    // 마지막 타격 직전에 조여 드는 잡음
    this.noiseLayer(dest, fin - 0.2, th.grit[0] * 1.68, 1.2, th.grit[2], [[0, 0.05], [0.19, 1], [0.21, 0]]);
    this.killImpact(th, dest, fin, 1.1, 1.15, 1);
    this.killBass(th, dest, fin + 0.03, th.aceNote, th.bass.gain * 1.2, th.bass.aceDur);
    this.killPlucks(th, dest, fin, th.aceNote);
  }

  footstep(pos: Pos | null, gain = 0.18): void {
    this.impact('step', pos, gain * STEP_LEVEL);
  }

  /** 착지: 두 발로 무겁게 디딘다. 높이서 떨어질수록 크고 낮다 */
  land(strength: number): void {
    this.impact('step', null, Math.min(0.7, 0.22 + strength * 0.06), Math.max(0.6, 0.85 - strength * 0.03));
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

  /** 폭발. big은 설치 폭탄: 더 크고 낮고 길다 */
  explode(pos: Pos, big = false): void {
    this.impact('explosion', pos, big ? 3.4 : 2.2, big ? 0.72 : 1);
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

  /**
   * 설치·해체 중 소리(H1-7). 눈 감고도 구분되게 재질을 다르게 한다:
   * 설치 = 높은 전자 자판 '삑' 이 점점 올라간다 / 해체 = 낮은 쇠 공구 '철컥-지직' 이 점점 내려간다.
   * pos가 없으면 내가(또는 관전 중인 아군이) 하는 것
   */
  bombWork(kind: 'plant' | 'defuse', start: boolean, progress: number, pos: Pos | null): void {
    if (!this.ready) return;
    const d = this.out(pos, 0.8, BOMB_REACH);
    if (!d) return;
    const t = this.ctx!.currentTime;
    if (kind === 'plant') {
      if (start) {
        // 가방을 내려놓는 쿵 + 걸쇠
        this.tone(d, t, 0.16, 0.8, 170, 60, 'sine');
        this.noiseBurst(d, t, 0.06, 0.7, 'bandpass', 2400, 2);
      }
      const f = 1250 * 2 ** (progress * 0.9);
      this.tone(d, t, 0.11, 0.42, f, f, 'square');
      this.tone(d, t, 0.11, 0.3, f * 1.5, f * 1.5, 'triangle');
      this.noiseBurst(d, t, 0.025, 0.5, 'highpass', 3500);
    } else {
      if (start) {
        // 덮개를 뜯는 소리
        this.noiseBurst(d, t, 0.3, 0.9, 'bandpass', 1300, 1.2);
        this.tone(d, t, 0.28, 0.5, 700, 230, 'sawtooth');
      }
      const f = 430 * 2 ** (-progress * 0.8);
      for (const [at, g] of [[0, 1], [0.09, 0.8]] as const) {
        this.noiseBurst(d, t + at, 0.05, 1.1 * g, 'bandpass', 2100, 3);
        this.tone(d, t + at, 0.1, 0.65 * g, f * 2, f, 'triangle');
      }
      // 전선이 튀는 지직
      this.noiseBurst(d, t + 0.2, 0.14, 0.55, 'highpass', 4200);
    }
  }

  planted(): void {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    // 낮게 잠기는 쿵 위로 경보 두 번
    this.tone(this.master!, t, 0.35, 0.7, 140, 45, 'sine');
    for (const at of [0, 0.42]) {
      this.tone(this.master!, t + at, 0.2, 0.4, 990, 990, 'square');
      this.tone(this.master!, t + at + 0.2, 0.22, 0.4, 740, 740, 'square');
    }
  }

  defused(): void {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    // 전선이 끊기는 탁, 전원이 꺼지며 내려가는 소리, 밝은 확인음
    this.noiseBurst(this.master!, t, 0.05, 1, 'bandpass', 3000, 2);
    this.tone(this.master!, t + 0.03, 0.4, 0.45, 900, 90, 'sawtooth');
    this.tone(this.master!, t + 0.4, 0.2, 0.55, 660, 660, 'triangle');
    this.tone(this.master!, t + 0.55, 0.55, 0.55, 990, 990, 'triangle');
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
