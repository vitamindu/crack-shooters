import { describe, expect, it } from 'vitest';
import { ChatStore } from '../../../server/src/chat';
import { CHAT_HISTORY, CHAT_MAX, CHAT_RATE, cleanChat } from '../../../src/net/protocol';

describe('채팅 글 다듬기(§J-6)', () => {
  it('제어 문자·줄바꿈은 공백 하나로, 앞뒤 공백은 지운다', () => {
    expect(cleanChat('  a\n\tb\u200b c ')).toBe('a b c');
    expect(cleanChat('ㅎㅇ')).toBe('ㅎㅇ');
  });
  it('비었거나 길거나 문자열이 아니면 null', () => {
    expect(cleanChat('   ')).toBeNull();
    expect(cleanChat(42)).toBeNull();
    expect(cleanChat('가'.repeat(CHAT_MAX))).toBe('가'.repeat(CHAT_MAX));
    expect(cleanChat('가'.repeat(CHAT_MAX + 1))).toBeNull();
  });
});

describe('ChatStore', () => {
  it('도배 막기: 정해진 시간에 정해진 줄까지', () => {
    let t = 0;
    const c = new ChatStore(() => t);
    for (let i = 0; i < CHAT_RATE.count; i++) expect(c.allow('a')).toBe(true);
    expect(c.allow('a')).toBe(false);
    expect(c.allow('b')).toBe(true);
    t += CHAT_RATE.windowMs;
    expect(c.allow('a')).toBe(true);
  });

  it('개인 채팅 기록은 한 쌍에 최근 것만, 안 읽은 수는 받는 사람에게', () => {
    const c = new ChatStore(() => 0);
    for (let i = 0; i < CHAT_HISTORY + 5; i++) c.addDm('a', 'b', `m${i}`);
    c.addDm('b', 'a', 'reply');
    const h = c.history('b', 'a');
    expect(h).toHaveLength(CHAT_HISTORY);
    expect(h.at(-1)).toMatchObject({ from: 'b', text: 'reply' });
    expect(c.unread('b', 'a')).toBe(CHAT_HISTORY);
    expect(c.unread('a', 'b')).toBe(1);
    expect(c.read('b', 'a')).toBe(true);
    expect(c.read('b', 'a')).toBe(false);
    expect(c.unread('b', 'a')).toBe(0);
    c.forget('a', 'b');
    expect(c.history('a', 'b')).toHaveLength(0);
    expect(c.unread('a', 'b')).toBe(0);
  });
});
