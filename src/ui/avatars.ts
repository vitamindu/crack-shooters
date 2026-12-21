/**
 * 프로필 사진(§J-7).
 * - AvatarBook: 닉네임 → (버전, 사진) 캐시. 상태 메시지로 받은 버전이 바뀌면 서버에서 다시 받는다.
 * - avatarEl: 동그란 사진 칸. 사진이 없으면 닉네임 첫 글자. 받아 오면 같은 닉네임 칸을 모두 채운다.
 * - makeAvatar: 고른 그림 파일의 가운데를 정사각형으로 잘라 128px JPEG data URL로 만든다.
 */
import { AVATAR, type AvatarInfo } from '../net/protocol';

const keyOf = (nick: string): string => nick.toLowerCase();

interface Entry {
  av: number;
  url: string | null;
}

export class AvatarBook {
  private readonly cache = new Map<string, Entry>();
  /** 알고 있는 가장 새 버전(상태 메시지에서) */
  private readonly known = new Map<string, number>();
  private readonly loading = new Map<string, Promise<void>>();

  constructor(private readonly fetcher: (nickname: string) => Promise<AvatarInfo | null>) {}

  /** 상태 메시지에서 본 버전을 적어 둔다 */
  note(nickname: string, av: number): void {
    this.known.set(keyOf(nickname), av);
  }

  /** 지금 보여 줄 사진(없으면 null). 받아야 하면 받기 시작하고, 다 받으면 화면의 같은 칸을 채운다 */
  url(nickname: string): string | null {
    const k = keyOf(nickname);
    const want = this.known.get(k);
    const have = this.cache.get(k);
    if (want === 0) return null;
    if (have && (want === undefined || have.av === want)) return have.url;
    void this.load(nickname);
    return have?.url ?? null;
  }

  /** 내 사진을 바꾼 직후: 받지 않고 바로 캐시에 넣는다 */
  setLocal(nickname: string, url: string | null): void {
    const k = keyOf(nickname);
    const av = url ? (this.known.get(k) ?? 0) + 1 : 0;
    this.known.set(k, av);
    this.cache.set(k, { av, url });
    refresh(nickname, url);
  }

  /** 테스트용: 받아 둔 것이 있는가 */
  has(nickname: string): boolean {
    return this.cache.has(keyOf(nickname));
  }

  load(nickname: string): Promise<void> {
    const k = keyOf(nickname);
    let p = this.loading.get(k);
    if (p) return p;
    p = this.fetcher(nickname).then((info) => {
      this.loading.delete(k);
      if (!info) return;
      this.cache.set(k, { av: info.av, url: info.data });
      // 받는 사이에 더 새 버전을 알게 됐으면 그 버전은 다음에 받는다
      if (!this.known.has(k) || (this.known.get(k) ?? 0) < info.av) this.known.set(k, info.av);
      refresh(nickname, info.data);
    }, () => {
      this.loading.delete(k);
    });
    this.loading.set(k, p);
    return p;
  }
}

function paint(el: HTMLElement, nickname: string, url: string | null): void {
  el.classList.toggle('has-img', !!url);
  el.style.backgroundImage = url ? `url("${url}")` : '';
  el.textContent = url ? '' : nickname.slice(0, 1).toUpperCase();
}

/** 화면에 있는 같은 닉네임 사진 칸을 모두 다시 칠한다 */
function refresh(nickname: string, url: string | null): void {
  if (typeof document === 'undefined') return;
  const k = keyOf(nickname);
  for (const el of document.querySelectorAll<HTMLElement>('[data-av-nick]')) {
    if (el.dataset.avNick === k) paint(el, nickname, url);
  }
}

/** 사진 칸을 만든다(cls로 크기를 정한다) */
export function avatarEl(book: AvatarBook | null, nickname: string, cls = '', parent?: HTMLElement): HTMLDivElement {
  const el = document.createElement('div');
  el.className = `avatar${cls ? ` ${cls}` : ''}`;
  el.dataset.avNick = keyOf(nickname);
  paint(el, nickname, book ? book.url(nickname) : null);
  parent?.append(el);
  return el;
}

/** 이미 있는 사진 칸을 다른 닉네임으로 바꿔 칠한다 */
export function bindAvatar(el: HTMLElement, book: AvatarBook | null, nickname: string): void {
  el.dataset.avNick = keyOf(nickname);
  paint(el, nickname, book ? book.url(nickname) : null);
}

/** 정사각형으로 자를 영역(가운데) */
export function centerSquare(w: number, h: number): { sx: number; sy: number; size: number } {
  const size = Math.min(w, h);
  return { sx: Math.floor((w - size) / 2), sy: Math.floor((h - size) / 2), size };
}

/** 그림 파일 → 128px JPEG data URL(상한을 넘으면 화질을 낮춘다). 못 읽으면 null */
export async function makeAvatar(file: Blob): Promise<string | null> {
  let src: CanvasImageSource & { width: number; height: number };
  try {
    src = await createImageBitmap(file);
  } catch {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = AVATAR.size;
  canvas.height = AVATAR.size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const { sx, sy, size } = centerSquare(src.width, src.height);
  ctx.fillStyle = '#1b2230';
  ctx.fillRect(0, 0, AVATAR.size, AVATAR.size);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, sx, sy, size, size, 0, 0, AVATAR.size, AVATAR.size);
  for (const q of [0.85, 0.75, 0.65, 0.55, 0.45, 0.35, 0.25]) {
    const url = canvas.toDataURL('image/jpeg', q);
    if (url.startsWith(AVATAR.prefix) && url.length <= AVATAR.maxChars) return url;
  }
  return null;
}

/** 그림 파일 고르기 창을 연다(태블릿: 사진첩·카메라) */
export function pickImage(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.style.display = 'none';
    input.addEventListener('change', () => {
      resolve(input.files?.[0] ?? null);
      input.remove();
    });
    input.addEventListener('cancel', () => {
      resolve(null);
      input.remove();
    });
    document.body.append(input);
    input.click();
  });
}
