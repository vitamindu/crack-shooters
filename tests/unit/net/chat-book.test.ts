import { describe, expect, it } from 'vitest';
import { CHAT_KEEP, ChatBook, chatPrefix } from '../../../src/net/chat-book';
import type { ChatMsg } from '../../../src/net/protocol';

const dm = (from: string, to: string, text: string, at: number): ChatMsg => ({ ch: 'dm', from, to, text, at });

describe('ChatBook(§J-6)', () => {
  it('개인 채팅은 상대별로, 내가 보낸 것도 상대 칸에', () => {
    const b = new ChatBook();
    expect(b.add(dm('나', '친구', '안녕', 1), '나')).toBe('친구');
    expect(b.add(dm('친구', '나', '응', 2), '나')).toBe('친구');
    expect(b.dm('친구').map((m) => m.text)).toEqual(['안녕', '응']);
    expect(b.dm('남')).toHaveLength(0);
  });

  it('서버 기록으로 바꿔도 그 뒤에 온 줄은 남고, 같은 줄은 두 번 넣지 않는다', () => {
    const b = new ChatBook();
    b.add(dm('친구', '나', '새 글', 10), '나');
    b.setDm('친구', [dm('나', '친구', '옛 글', 5)]);
    expect(b.dm('친구').map((m) => m.text)).toEqual(['옛 글', '새 글']);
    b.add(dm('친구', '나', '새 글', 10), '나');
    expect(b.dm('친구')).toHaveLength(2);
  });

  it('로비·경기 칸은 따로, 최근 CHAT_KEEP줄만', () => {
    const b = new ChatBook();
    for (let i = 0; i < CHAT_KEEP + 3; i++) b.add({ ch: 'lobby', from: 'a', text: String(i), at: i }, 'a');
    b.add({ ch: 'team', from: 'a', text: 't', at: 0, ally: true }, 'a');
    expect(b.lobby).toHaveLength(CHAT_KEEP);
    expect(b.lobby[0]!.text).toBe('3');
    expect(b.game).toHaveLength(1);
    b.clearGame();
    expect(b.game).toHaveLength(0);
    expect(b.lobby).toHaveLength(CHAT_KEEP);
  });

  it('경기 채팅 앞머리', () => {
    expect(chatPrefix({ ch: 'team', from: 'a', text: '', at: 0 })).toBe('[팀] ');
    expect(chatPrefix({ ch: 'all', from: 'a', text: '', at: 0, dead: true })).toBe('(사망) [전체] ');
  });
});
