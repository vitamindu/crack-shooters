import { describe, expect, it } from 'vitest';
import { AVATAR, isAvatarData, type AvatarInfo } from '../../../src/net/protocol';
import { AvatarBook, centerSquare } from '../../../src/ui/avatars';

describe('프로필 사진(§J-7)', () => {
  it('가운데 정사각형으로 자른다', () => {
    expect(centerSquare(400, 300)).toEqual({ sx: 50, sy: 0, size: 300 });
    expect(centerSquare(300, 500)).toEqual({ sx: 0, sy: 100, size: 300 });
  });

  it('data URL 모양 검사: JPEG 머리말, base64, 길이 상한', () => {
    expect(isAvatarData(`${AVATAR.prefix}/9j/4AAQ`)).toBe(true);
    expect(isAvatarData('data:image/png;base64,AAAA')).toBe(false);
    expect(isAvatarData(`${AVATAR.prefix}<script>`)).toBe(false);
    expect(isAvatarData(AVATAR.prefix + 'A'.repeat(AVATAR.maxChars))).toBe(false);
    expect(isAvatarData(null)).toBe(false);
  });

  it('버전이 같으면 다시 받지 않고, 바뀌면 받는다. 버전 0이면 사진 없음', async () => {
    const calls: string[] = [];
    let av = 5;
    const book = new AvatarBook(async (nickname): Promise<AvatarInfo> => {
      calls.push(nickname);
      return { nickname, av, data: `${AVATAR.prefix}v${av}` };
    });
    book.note('친구', 5);
    expect(book.url('친구')).toBeNull();
    expect(book.url('친구')).toBeNull();
    await book.load('친구');
    expect(calls).toEqual(['친구']);
    expect(book.url('친구')).toBe(`${AVATAR.prefix}v5`);
    av = 6;
    book.note('친구', 6);
    expect(book.url('친구')).toBe(`${AVATAR.prefix}v5`);
    await book.load('친구');
    expect(book.url('친구')).toBe(`${AVATAR.prefix}v6`);
    expect(calls).toHaveLength(2);
    book.note('친구', 0);
    expect(book.url('친구')).toBeNull();
    expect(calls).toHaveLength(2);
  });
});
