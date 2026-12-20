/**
 * 클라이언트 채팅 보관(§J-6): 친구별 개인 채팅, 로비 채팅, 경기 채팅. DOM 없음.
 */
import type { ChatMsg } from './protocol';

/** 칸마다 기억하는 줄 수 */
export const CHAT_KEEP = 50;

const push = (list: ChatMsg[], m: ChatMsg): void => {
  list.push(m);
  if (list.length > CHAT_KEEP) list.splice(0, list.length - CHAT_KEEP);
};

export class ChatBook {
  private readonly dms = new Map<string, ChatMsg[]>();
  readonly lobby: ChatMsg[] = [];
  readonly game: ChatMsg[] = [];

  /** 받은 한 줄을 넣는다. 개인 채팅이면 상대 닉네임을 돌려준다 */
  add(m: ChatMsg, me: string): string | null {
    if (m.ch === 'dm') {
      const other = m.from === me ? m.to ?? '' : m.from;
      if (!other) return null;
      const list = this.dms.get(other) ?? [];
      // 기록을 받는 사이에 같은 줄이 실시간으로 와 있을 수 있다
      if (!list.some((x) => x.at === m.at && x.from === m.from && x.text === m.text)) push(list, m);
      this.dms.set(other, list);
      return other;
    }
    push(m.ch === 'lobby' ? this.lobby : this.game, m);
    return null;
  }

  dm(nickname: string): readonly ChatMsg[] {
    return this.dms.get(nickname) ?? [];
  }

  /** 서버 기록으로 바꾼다(기록 뒤에 실시간으로 온 줄은 남긴다) */
  setDm(nickname: string, history: readonly ChatMsg[]): void {
    const last = history.at(-1)?.at ?? -Infinity;
    const later = (this.dms.get(nickname) ?? []).filter((m) => m.at > last);
    this.dms.set(nickname, [...history, ...later].slice(-CHAT_KEEP));
  }

  clearLobby(): void {
    this.lobby.length = 0;
  }

  clearGame(): void {
    this.game.length = 0;
  }

  clear(): void {
    this.dms.clear();
    this.clearLobby();
    this.clearGame();
  }
}

/** 경기 채팅 앞머리: [팀]·[전체], 죽었으면 (사망) */
export function chatPrefix(m: ChatMsg): string {
  const ch = m.ch === 'team' ? '[팀] ' : m.ch === 'all' ? '[전체] ' : '';
  return `${m.dead ? '(사망) ' : ''}${ch}`;
}
