/**
 * 채팅 기억(§J-6): 친구 개인 채팅 기록(한 쌍에 최근 CHAT_HISTORY개)과 안 읽은 수, 도배 막기.
 * 메모리에만 둔다. 서버를 다시 켜면 사라진다(디스크·비용을 늘리지 않는다).
 */
import { CHAT_HISTORY, CHAT_RATE } from '../../src/net/protocol';

export interface DmEntry {
  /** 보낸 사람 계정 키 */
  from: string;
  text: string;
  at: number;
}

const pair = (a: string, b: string): string => (a < b ? `${a}\n${b}` : `${b}\n${a}`);

export class ChatStore {
  private readonly dms = new Map<string, DmEntry[]>();
  /** 받는 사람 → (보낸 사람 → 안 읽은 수) */
  private readonly unreadOf = new Map<string, Map<string, number>>();
  private readonly sent = new Map<string, number[]>();

  constructor(private readonly now: () => number = Date.now) {}

  /** 지금 보내도 되는가(되면 보낸 것으로 센다) */
  allow(key: string): boolean {
    const t = this.now();
    const list = (this.sent.get(key) ?? []).filter((x) => t - x < CHAT_RATE.windowMs);
    if (list.length >= CHAT_RATE.count) {
      this.sent.set(key, list);
      return false;
    }
    list.push(t);
    this.sent.set(key, list);
    return true;
  }

  addDm(from: string, to: string, text: string, at = this.now()): DmEntry {
    const k = pair(from, to);
    const list = this.dms.get(k) ?? [];
    const e: DmEntry = { from, text, at };
    list.push(e);
    if (list.length > CHAT_HISTORY) list.splice(0, list.length - CHAT_HISTORY);
    this.dms.set(k, list);
    let u = this.unreadOf.get(to);
    if (!u) this.unreadOf.set(to, (u = new Map()));
    u.set(from, Math.min(CHAT_HISTORY, (u.get(from) ?? 0) + 1));
    return e;
  }

  history(a: string, b: string): readonly DmEntry[] {
    return this.dms.get(pair(a, b)) ?? [];
  }

  /** key가 other의 메시지를 읽었다. 바뀌었으면 true */
  read(key: string, other: string): boolean {
    const u = this.unreadOf.get(key);
    if (!u || !u.has(other)) return false;
    u.delete(other);
    if (u.size === 0) this.unreadOf.delete(key);
    return true;
  }

  unread(key: string, other: string): number {
    return this.unreadOf.get(key)?.get(other) ?? 0;
  }

  /** 친구를 끊으면 기록도 지운다 */
  forget(a: string, b: string): void {
    this.dms.delete(pair(a, b));
    this.read(a, b);
    this.read(b, a);
  }

  /** 오래 안 보낸 사람의 도배 기록 정리 */
  sweep(): void {
    const t = this.now();
    for (const [k, list] of this.sent) if (list.every((x) => t - x >= CHAT_RATE.windowMs)) this.sent.delete(k);
  }
}
