/** 온라인 연결 상태 알림(§J-1): 내 연결이 끊겼을 때의 안내와, 재접속을 기다리는 다른 사람 */
import type { AwayInfo } from '../net/protocol';

function div(parent: HTMLElement, cls: string): HTMLDivElement {
  const d = document.createElement('div');
  d.className = cls;
  parent.appendChild(d);
  return d;
}

/** 이만큼(초) 서버 소식이 없으면 끊긴 것으로 보고 새로 잇는다 */
const SILENT_LIMIT = 2.5;
/** 다시 잇는 중에 이만큼(초) 지나도 소식이 없으면 처음부터 다시 잇는다 */
const RETRY_EVERY = 5;

export class NetLost {
  private readonly root: HTMLDivElement;
  private readonly count: HTMLDivElement;
  private readonly others: HTMLDivElement;
  private away: { name: string; left: number }[] = [];
  private text = '';
  private silent = 0;
  private retry = 0;
  /** 끊긴 뒤 남은 시간(초). null이면 이어져 있다 */
  private left: number | null = null;

  constructor(hud: HTMLElement, private readonly rejoin: number) {
    this.root = div(document.body, 'net-lost hidden');
    div(this.root, 'nl-title').textContent = '연결이 끊겼습니다';
    this.count = div(this.root, 'nl-count');
    this.others = div(hud, 'net-away hidden');
  }

  get lost(): boolean {
    return this.left !== null;
  }

  /** 서버 소식이 왔다 */
  heard(): void {
    this.silent = 0;
  }

  /** 끊겼다(이미 끊긴 상태면 남은 시간을 그대로 센다) */
  begin(): void {
    if (this.left !== null) return;
    this.left = this.rejoin;
    this.retry = 0;
    this.root.classList.remove('hidden');
  }

  /** 다시 이어졌거나 경기가 끝났다 */
  end(): void {
    this.left = null;
    this.silent = 0;
    this.root.classList.add('hidden');
  }

  setAway(list: readonly AwayInfo[]): void {
    this.away = list.map((a) => ({ ...a }));
  }

  /** 매 프레임. 'reconnect'면 새로 이어야 하고, 'expired'면 자리가 없어졌다 */
  update(dt: number): 'reconnect' | 'expired' | null {
    this.away = this.away.filter((a) => (a.left -= dt) > 0);
    const text = this.away.map((a) => `${a.name} 재접속 기다리는 중 ${Math.ceil(a.left)}초`).join('\n');
    if (text !== this.text) {
      this.text = text;
      this.others.textContent = text;
      this.others.classList.toggle('hidden', text === '');
    }
    if (this.left === null) {
      this.silent += dt;
      return this.silent >= SILENT_LIMIT ? 'reconnect' : null;
    }
    this.left -= dt;
    if (this.left <= 0) return 'expired';
    const now = `다시 잇는 중… ${Math.ceil(this.left)}초 안에 돌아오면 이어서 합니다`;
    if (this.count.textContent !== now) this.count.textContent = now;
    this.retry += dt;
    if (this.retry < RETRY_EVERY) return null;
    this.retry = 0;
    return 'reconnect';
  }
}
