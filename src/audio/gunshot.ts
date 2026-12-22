/**
 * 총성 만들기(L1). 실제 총소리의 층을 샘플 단위로 겹쳐 버퍼 하나로 미리 구워 둔다:
 * 파열음(딱) → 폭압(쾅) → 저음(쿵) → 노리쇠(철컥) → 주변에 부딪혀 돌아오는 소리(콰아).
 * 재생은 버퍼 하나라서 교전이 몰려도 가볍다. WebAudio에 기대지 않는 순수 함수라 테스트할 수 있다.
 */
import type { SkinSoundPreset } from '../data/skins';
import type { WeaponId } from '../data/weapons';
import { createRng } from '../game/rng';

export type GunId = Exclude<WeaponId, 'knife'>;

export interface GunVoice {
  /** 파열음 세기 */
  crack: number;
  /** 폭압: 세기, 사그라지는 시간(초), 저역 통과 시작·끝(Hz) */
  blast: number;
  blastTime: number;
  bright: number;
  dark: number;
  /** 저음: 세기, 시작·끝(Hz), 사그라지는 시간 */
  boom: number;
  boomHz: readonly [number, number];
  boomTime: number;
  /** 노리쇠·슬라이드 소리: 세기(0이면 없음), 때 */
  action: number;
  actionAt: number;
  /** 돌아오는 소리: 세기, 사그라지는 시간 */
  tail: number;
  tailTime: number;
  /** 눌러 찌그러뜨리는 정도(클수록 크고 거칠게 들림) */
  drive: number;
  length: number;
  /** 재생 음량 */
  gain: number;
}

export const GUN_VOICES: Record<GunId, GunVoice> = {
  // 권총: 짧고 날카롭다
  spark: { crack: 1, blast: 0.9, blastTime: 0.026, bright: 7500, dark: 900, boom: 0.55, boomHz: [210, 85], boomTime: 0.026, action: 0.16, actionAt: 0.045, tail: 0.13, tailTime: 0.13, drive: 3, length: 0.6, gain: 0.42 },
  // 큰 권총: 손을 치는 묵직함
  hammer: { crack: 1.1, blast: 1.1, blastTime: 0.048, bright: 6000, dark: 480, boom: 1, boomHz: [165, 50], boomTime: 0.056, action: 0.1, actionAt: 0.07, tail: 0.24, tailTime: 0.22, drive: 4, length: 0.95, gain: 0.58 },
  hornet: { crack: 0.95, blast: 0.8, blastTime: 0.021, bright: 8500, dark: 1100, boom: 0.45, boomHz: [230, 95], boomTime: 0.021, action: 0.18, actionAt: 0.036, tail: 0.1, tailTime: 0.11, drive: 3, length: 0.5, gain: 0.38 },
  // 소총: 귀를 때리는 파열 + 가슴을 치는 폭압
  lancer: { crack: 1.25, blast: 1, blastTime: 0.036, bright: 7800, dark: 620, boom: 0.85, boomHz: [175, 58], boomTime: 0.041, action: 0.13, actionAt: 0.05, tail: 0.21, tailTime: 0.2, drive: 4, length: 0.85, gain: 0.49 },
  viper: { crack: 1.15, blast: 1.15, blastTime: 0.043, bright: 6300, dark: 480, boom: 1, boomHz: [155, 50], boomTime: 0.05, action: 0.14, actionAt: 0.055, tail: 0.23, tailTime: 0.22, drive: 4.3, length: 0.9, gain: 0.51 },
  // 기관단총: 가볍고 빠르게 끊긴다
  buzz: { crack: 0.9, blast: 0.85, blastTime: 0.021, bright: 7200, dark: 850, boom: 0.6, boomHz: [205, 80], boomTime: 0.024, action: 0.18, actionAt: 0.034, tail: 0.11, tailTime: 0.12, drive: 3.2, length: 0.5, gain: 0.41 },
  blitz: { crack: 0.95, blast: 0.95, blastTime: 0.027, bright: 6400, dark: 680, boom: 0.7, boomHz: [185, 68], boomTime: 0.032, action: 0.16, actionAt: 0.04, tail: 0.14, tailTime: 0.15, drive: 3.5, length: 0.6, gain: 0.44 },
  // 저격총: 가장 크고 길게 돌아온다
  longshot: { crack: 1.5, blast: 1.3, blastTime: 0.085, bright: 7000, dark: 300, boom: 1.35, boomHz: [130, 34], boomTime: 0.112, action: 0, actionAt: 0, tail: 0.42, tailTime: 0.5, drive: 5.5, length: 2, gain: 0.7 },
  falcon: { crack: 1.45, blast: 1.1, blastTime: 0.055, bright: 7800, dark: 420, boom: 1, boomHz: [155, 46], boomTime: 0.068, action: 0, actionAt: 0, tail: 0.32, tailTime: 0.36, drive: 4.6, length: 1.5, gain: 0.61 },
  // 샷건: 파열보다 넓은 폭압
  breacher: { crack: 0.85, blast: 1.45, blastTime: 0.08, bright: 4600, dark: 330, boom: 1.3, boomHz: [140, 40], boomTime: 0.086, action: 0, actionAt: 0, tail: 0.32, tailTime: 0.33, drive: 5, length: 1.35, gain: 0.66 },
  scatter: { crack: 0.95, blast: 1.25, blastTime: 0.055, bright: 5400, dark: 440, boom: 1.05, boomHz: [160, 50], boomTime: 0.06, action: 0.1, actionAt: 0.08, tail: 0.24, tailTime: 0.23, drive: 4.5, length: 1, gain: 0.58 },
};

/** 벽·바닥에 부딪혀 먼저 돌아오는 소리: [늦는 시간(초), 세기] */
const ECHOES: readonly (readonly [number, number])[] = [[0.013, 0.32], [0.029, 0.24], [0.047, 0.19], [0.076, 0.14], [0.113, 0.1]];

const NEON_ECHOES: readonly (readonly [number, number])[] = [[0.075, 0.42], [0.15, 0.2], [0.225, 0.09]];

/** 굽는 표본 수(초당). 16kHz까지면 충분해서 계산과 메모리를 아낀다 */
export const GUNSHOT_RATE = 32000;

/** 한 발을 굽는다. 같은 인자면 늘 같은 소리 */
export function renderGunshot(voice: GunVoice, preset: SkinSoundPreset, rate: number, seed: number): Float32Array<ArrayBuffer> {
  // 스킨 총성은 덧입히지 않고 몸통을 갈아 끼운다(기본과 확실히 다르게, 사용자 요청)
  const neon = preset === 'funky_cyber';
  const heavy = preset === 'milicon';
  const prime = preset === 'prime';
  let v = voice;
  if (heavy) {
    // 밀리콘: 고음을 덜고 한참 낮고 무겁게
    v = { ...voice, crack: voice.crack * 0.55, blast: voice.blast * 0.8, blastTime: voice.blastTime * 1.1, bright: voice.bright * 0.42, dark: voice.dark * 0.6, boom: voice.boom * 1.7, boomHz: [voice.boomHz[0] * 0.7, voice.boomHz[1] * 0.75], boomTime: voice.boomTime * 1.3, action: 0.42, actionAt: Math.max(0.062, voice.actionAt), drive: voice.drive * 1.3 };
  } else if (neon) {
    // 네온: 화약 소리는 첫 타격만 남기고 몸통은 신스가 맡는다
    v = { ...voice, crack: voice.crack * 0.7, blast: voice.blast * 0.35, blastTime: voice.blastTime * 0.4, boom: voice.boom * 1.1, boomTime: voice.boomTime * 0.8, action: 0, tail: voice.tail * 0.25 };
  }
  if (prime) {
    // 프라임: 지저분한 잡음을 걷어 낸 쫀쫀한 한 방. 노리쇠는 정밀한 기계처럼 또렷하게
    v = { ...voice, crack: voice.crack * 0.8, blast: voice.blast * 0.85, blastTime: voice.blastTime * 0.6, bright: voice.bright * 1.15, boom: voice.boom * 0.9, boomHz: [voice.boomHz[0] * 0.9, 55], boomTime: voice.boomTime * 0.9, action: 0.3, actionAt: 0.06, tail: voice.tail * 0.35, tailTime: voice.tailTime * 0.6 };
  }
  const rng = createRng(seed);
  const n = Math.floor(v.length * rate);
  const dry = new Float32Array(n);
  const wave = (2 * Math.PI) / rate;
  const jitter = rng.range(0.97, 1.03);
  /** 샘플마다 곱하면 tau초에 1/e로 줄어드는 값(샘플마다 exp를 부르지 않게) */
  const fall = (tau: number): number => Math.exp(-1 / (tau * rate));
  const [kCrack, kBlast, kBoom, kPitch, kRing, kZap, kZapHz] = [0.0045, v.blastTime, v.boomTime, 0.022, 0.085, prime ? 0.032 : 0.06, 0.02].map(fall) as [number, number, number, number, number, number, number];
  let [eCrack, eBlast, eBoom, ePitch, eRing, eZap, eZapHz] = [1, 1, 1, 1, 1, 1, 1];
  /** 네온·프라임 신스: 톱니·사각파 위상, 공명 필터 상태 */
  let [saw, pulse, band, lowBand] = [0, 0, 0, 0];
  let [lp1, lp2, hp, rumble, boomPhase, k, open] = [0, 0, 0, 0, 0, 0, 0];
  const dryEnd = Math.min(n, Math.floor(0.45 * rate));
  for (let i = 0; i < dryEnd; i++) {
    const t = i / rate;
    const w = rng.next() * 2 - 1;
    // 파열음: 순식간에 튀어 오르는 넓은 잡음
    hp += (w - hp) * 0.35;
    const crack = (w - hp) * v.crack * eCrack * 1.5;
    // 폭압: 밝게 시작해 빠르게 어두워진다
    if (i % 16 === 0) {
      const cut = v.dark + (v.bright - v.dark) * Math.exp(-t / (v.blastTime * 0.75));
      k = 1 - Math.exp(-wave * cut);
      open = 1.6 + 1.6 * Math.sqrt(v.bright / cut);
    }
    lp1 += (w - lp1) * k;
    lp2 += (lp1 - lp2) * k;
    const blast = lp2 * v.blast * eBlast * open;
    // 저음: 빠르게 떨어지는 압력파. 북소리가 되지 않게 잡음을 많이 섞는다
    boomPhase += wave * (v.boomHz[1] + (v.boomHz[0] - v.boomHz[1]) * ePitch) * jitter;
    rumble += (w - rumble) * 0.03;
    const boom = (Math.sin(boomPhase) * 0.6 + rumble * 3.4) * v.boom * Math.min(1, t / 0.0015) * eBoom;
    let x = Math.tanh((crack + blast + boom) * v.drive * 0.55);
    // 노리쇠: 짧은 쇳소리 두 번(총성에 묻히지 않게 찌그러뜨린 뒤에 얹는다)
    if (v.action > 0 && t > v.actionAt && t < v.actionAt + 0.058) {
      const second = t > v.actionAt + 0.028;
      const u = t - v.actionAt - (second ? 0.028 : 0);
      x += v.action * (second ? 0.7 : 1) * Math.exp(-u / 0.005) * (w * 0.6 + Math.sin(u * 2 * Math.PI * 3100) * 0.5 + Math.sin(u * 2 * Math.PI * 4730) * 0.35);
    }
    if (heavy) {
      // 두꺼운 쇠가 얻어맞아 울리는 소리(배음이 서로 안 맞아야 쇠로 들린다) + 으르렁거리는 바닥
      const u = 2 * Math.PI * t;
      const ring = Math.sin(u * 186) + 0.85 * Math.sin(u * 431) + 0.75 * Math.sin(u * 743) + 0.5 * eRing * Math.sin(u * 1217) + 0.4 * eRing * Math.sin(u * 1931);
      const growl = Math.tanh(Math.sin(u * 62) * 4);
      x = x * 0.75 + eRing * Math.min(1, t / 0.002) * (ring * 0.34 + growl * 0.4);
    } else if (neon) {
      // 톱니 + 사각파를 공명 필터로 '쫙' 닫는다. 음은 순식간에 떨어진 뒤 그대로 버틴다
      const note = 123.5 + 900 * eZapHz;
      saw = (saw + note / rate) % 1;
      pulse = (pulse + (note * 2.997) / rate) % 1;
      const raw = saw * 2 - 1 + (pulse < 0.3 ? 0.7 : -0.7);
      const f = 2 * Math.sin((Math.PI * (480 + 4200 * eZapHz + 900 * eZap)) / rate);
      lowBand += f * band;
      band += f * (raw - lowBand - 0.32 * band);
      x = x * 0.7 + Math.tanh((band * 0.9 + lowBand * 0.6) * 1.6) * eZap * Math.min(1, t / 0.0015);
    } else if (prime) {
      // 쫀득한 몸통: 음이 순식간에 감겨 내려와 끝에서 살짝 되튀고, 빽빽하게 버티다 딱 끊긴다(사용자 요청)
      const bounce = Math.exp(-(((t - 0.05) / 0.011) ** 2));
      saw = (saw + (138 + 760 * eZapHz * eZapHz + 70 * bounce) / rate) % 1;
      const u = 2 * Math.PI * saw;
      const chew = Math.tanh((Math.sin(u) + 0.55 * Math.sin(2 * u) + 0.4 * Math.sin(3 * u)) * 2.2);
      const f = 2 * Math.sin((Math.PI * (420 + 2600 * eZapHz + 500 * bounce)) / rate);
      lowBand += f * band;
      band += f * (chew - lowBand - 0.45 * band);
      const hold = 1 / (1 + (t / 0.072) ** 7);
      const glass = Math.sin(2 * Math.PI * 2640 * t) + 0.6 * Math.sin(2 * Math.PI * 3960 * t);
      x = x * 0.62 + Math.min(1, t / 0.0015) * (Math.tanh((lowBand + band * 0.7) * 1.5) * hold * 0.8 + eZap * glass * 0.12);
    }
    dry[i] = x;
    eCrack *= kCrack;
    eBlast *= kBlast;
    eBoom *= kBoom;
    ePitch *= kPitch;
    eRing *= kRing;
    eZap *= kZap;
    eZapHz *= kZapHz;
  }
  // 돌아오는 소리: 이른 반사 + 어두워지며 사라지는 잔향
  const out = new Float32Array(n);
  // 네온은 잔향 대신 딱딱 끊어지는 디지털 메아리
  const lags = (neon ? NEON_ECHOES : ECHOES).map(([d, a]) => [Math.floor(d * rate), a] as const);
  // 반사음이 첫 파열음을 덮으면 뭉개지므로 상한을 둔다
  const echoGain = neon ? 1 : Math.min(0.9, v.tail * 4.5);
  const kTail = fall(v.tailTime);
  let eTail = 1;
  let [e1, r1, r2, low, peak, kr] = [0, 0, 0, 0, 0, 0];
  const fade = Math.floor(rate * 0.04);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    let echo = 0;
    for (const [lag, a] of lags) if (i >= lag) echo += dry[i - lag]! * a;
    e1 += (echo - e1) * 0.3;
    if (i % 16 === 0) kr = 1 - Math.exp(-wave * (750 + 3200 * Math.exp(-t / (v.tailTime * 0.8))));
    r1 += (rng.next() * 2 - 1 - r1) * kr;
    r2 += (r1 - r2) * kr;
    const wash = r2 * v.tail * Math.min(1, t / 0.02) * eTail * 5.5;
    eTail *= kTail;
    let x = dry[i]! + e1 * echoGain + wash;
    // 아주 낮은 울렁임은 뺀다
    low += (x - low) * 0.006;
    x -= low;
    if (i > n - fade) x *= (n - i) / fade;
    out[i] = x;
    peak = Math.max(peak, Math.abs(x));
  }
  if (peak > 0) for (let i = 0; i < n; i++) out[i] = out[i]! * (0.95 / peak);
  return out;
}
