import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AccountStore, RateLimiter, TOKEN_TTL_MS } from '../../../server/src/accounts';

const quiet = () => {};

describe('계정(§J-2)', () => {
  it('가입·로그인·토큰 확인·로그아웃', async () => {
    const s = new AccountStore(null, Date.now, quiet);
    const a = await s.signup('Tester1', 'secret1', '테스터');
    expect(s.verify(a.token)).toBe('tester1');
    await expect(s.login('tester1', 'wrong!!')).rejects.toMatchObject({ code: 'bad_credentials' });
    const b = await s.login('TESTER1', 'secret1');
    expect(s.verify(b.token)).toBe('tester1');
    s.logout(a.token);
    expect(s.verify(a.token)).toBeNull();
    expect(s.verify(b.token)).toBe('tester1');
    expect(s.nickname('tester1')).toBe('테스터');
  });

  it('규칙: 아이디·닉네임 중복(대소문자 무시), 형식, 비밀번호 길이', async () => {
    const s = new AccountStore(null, Date.now, quiet);
    await s.signup('alpha', 'secret1', 'Alpha');
    await expect(s.signup('ALPHA', 'secret1', 'other')).rejects.toMatchObject({ code: 'username_taken' });
    await expect(s.signup('beta', 'secret1', 'alpha')).rejects.toMatchObject({ code: 'nickname_taken' });
    await expect(s.signup('ab', 'secret1', 'okname')).rejects.toMatchObject({ code: 'invalid_username' });
    await expect(s.signup('gamma', '123', 'okname')).rejects.toMatchObject({ code: 'weak_password' });
    await expect(s.signup('gamma', 'secret1', 'x')).rejects.toMatchObject({ code: 'invalid_nickname' });
  });

  it('토큰은 30일 뒤 만료된다', async () => {
    let t = 1_000_000;
    const s = new AccountStore(null, () => t, quiet);
    const a = await s.signup('alpha', 'secret1', 'Alpha');
    t += TOKEN_TTL_MS + 1;
    expect(s.verify(a.token)).toBeNull();
  });

  it('친구: 닉네임으로 추가하면 서로 친구, 삭제도 양쪽', async () => {
    const s = new AccountStore(null, Date.now, quiet);
    await s.signup('alpha', 'secret1', 'Alpha');
    await s.signup('beta', 'secret1', 'Beta');
    expect(s.addFriend('alpha', 'beta')).toBe('beta');
    expect(s.areFriends('beta', 'alpha')).toBe(true);
    expect(() => s.addFriend('alpha', 'Beta')).toThrow('already_friends');
    expect(() => s.addFriend('alpha', 'alpha')).toThrow('self');
    expect(() => s.addFriend('alpha', 'nobody')).toThrow('not_found');
    s.removeFriend('beta', 'alpha');
    expect(s.friends('alpha')).toEqual([]);
  });

  it('전적: 빈 전적에서 시작해 경기를 더하고 파일에 남는다(§J-5)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'cs-acc-'));
    const s = new AccountStore(dir, Date.now, quiet);
    await s.signup('alpha', 'secret1', 'Alpha');
    expect(s.recordOf('alpha').matches).toBe(0);
    s.addMatch('alpha', { at: 1, mode: 'bomb', map: 'saltyard', result: 'win', kills: 5, deaths: 2, assists: 1, headKills: 2, mvp: true });
    const again = new AccountStore(dir, Date.now, quiet);
    expect(again.recordOf('alpha')).toMatchObject({ matches: 1, wins: 1, kills: 5, mvps: 1 });
    expect(again.recordOf('alpha').recent[0]!.map).toBe('saltyard');
  });

  it('파일에 저장하고 다시 읽는다(토큰은 해시만)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'cs-acc-'));
    const s = new AccountStore(dir, Date.now, quiet);
    const a = await s.signup('alpha', 'secret1', 'Alpha');
    await s.signup('beta', 'secret1', 'Beta');
    s.addFriend('alpha', 'beta');
    const raw = readFileSync(join(dir, 'accounts.json'), 'utf8');
    expect(raw).not.toContain(a.token);
    expect(raw).not.toContain('secret1');
    const again = new AccountStore(dir, Date.now, quiet);
    expect(again.verify(a.token)).toBe('alpha');
    expect(again.friends('beta')).toEqual(['alpha']);
    expect(again.findByNickname('ALPHA')).toBe('alpha');
  });

  it('로그인 실패 5번이면 10분 막힌다', () => {
    let t = 0;
    const r = new RateLimiter(5, 600_000, 10, () => t);
    for (let i = 0; i < 5; i++) r.loginFailed('1.2.3.4');
    expect(r.loginBlocked('1.2.3.4')).toBe(true);
    expect(r.loginBlocked('5.6.7.8')).toBe(false);
    t += 600_001;
    expect(r.loginBlocked('1.2.3.4')).toBe(false);
  });
});

describe('프로필 사진 저장(§J-7)', () => {
  it('파일로 저장하고 다시 읽는다. 지우면 버전 0', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'cs-av-'));
    let t = 1000;
    const a = new AccountStore(dir, () => t, () => {});
    await a.signup('avatar_user', 'secret1', '사진맨');
    const key = 'avatar_user';
    expect(a.avatarVersion(key)).toBe(0);
    expect(a.avatar(key)).toBeNull();
    const v = a.setAvatar(key, 'data:image/jpeg;base64,/9j/4AAQ');
    expect(v).toBeGreaterThan(0);
    t = 2000;
    const b = new AccountStore(dir, () => t, () => {});
    expect(b.avatarVersion(key)).toBe(v);
    expect(b.avatar(key)).toBe('data:image/jpeg;base64,/9j/4AAQ');
    expect(b.setAvatar(key, null)).toBe(0);
    expect(b.avatar(key)).toBeNull();
  });
});
