import { describe, expect, it } from 'vitest';
import { LobbyStore } from '../../../server/src/lobby';
import { INVITE_TTL_MS } from '../../../src/net/protocol';

describe('로비(§J-2)', () => {
  it('혼자 로비 → 친구 초대·수락하면 같은 로비, 적은 팀으로 들어간다', () => {
    const s = new LobbyStore();
    const a = s.ensure('a');
    expect(a.members).toEqual([{ key: 'a', team: 'A' }]);
    s.ensure('b');
    s.invite('a', 'b', true, true);
    expect(s.invitesFor('b').map((i) => i.from)).toEqual(['a']);
    s.accept('b', 'a');
    expect(s.get('b')!.id).toBe(a.id);
    expect(a.members).toEqual([{ key: 'a', team: 'A' }, { key: 'b', team: 'B' }]);
    expect(s.invitesFor('b')).toEqual([]);
  });

  it('친구·접속 중이 아니면 초대할 수 없다', () => {
    const s = new LobbyStore();
    expect(() => s.invite('a', 'b', false, true)).toThrow('not_friends');
    expect(() => s.invite('a', 'b', true, false)).toThrow('offline');
    expect(() => s.invite('a', 'a', true, true)).toThrow('self');
  });

  it('초대는 2분 뒤 사라진다', () => {
    let t = 0;
    const s = new LobbyStore(() => t);
    s.invite('a', 'b', true, true);
    t += INVITE_TTL_MS + 1;
    expect(s.invitesFor('b')).toEqual([]);
    expect(() => s.accept('b', 'a')).toThrow('expired');
  });

  it('최대 10명', () => {
    const s = new LobbyStore();
    for (let i = 1; i < 10; i++) {
      s.invite('h', `p${i}`, true, true);
      s.accept(`p${i}`, 'h');
    }
    expect(s.get('h')!.members).toHaveLength(10);
    expect(() => s.invite('h', 'p10', true, true)).toThrow('lobby_full');
  });

  it('방장만 팀·모드·섞기, 양 팀이 같아야 시작', () => {
    const s = new LobbyStore();
    for (const k of ['b', 'c', 'd']) {
      s.invite('a', k, true, true);
      s.accept(k, 'a');
    }
    expect(() => s.setMode('b', 'tdm')).toThrow('not_host');
    s.setMode('a', 'tdm');
    expect(s.get('a')!.mode).toBe('tdm');
    // 데스매치 전용 맵을 고른 채 폭파로 바꾸면 기본 맵으로 돌아간다
    s.setMap('a', 'tideworks');
    s.setMode('a', 'bomb');
    expect(s.get('a')!.map).toBe('twinroof');
    s.setMode('a', 'tdm');
    s.setTeam('a', 'b', 'A');
    expect(() => s.startable('a')).toThrow('teams_uneven');
    s.shuffle('a', () => 0.5);
    const l = s.startable('a');
    expect(l.members.filter((m) => m.team === 'A')).toHaveLength(2);
    s.setInMatch(l.id, true);
    expect(() => s.setTeam('a', 'b', 'B')).toThrow('in_match');
  });

  it('방장이 나가면 다음 사람이 방장, 다 나가면 없어진다', () => {
    const s = new LobbyStore();
    s.invite('a', 'b', true, true);
    s.accept('b', 'a');
    const id = s.get('a')!.id;
    s.disconnect('a');
    expect(s.byId(id)!.host).toBe('b');
    s.leave('b');
    expect(s.byId(id)).toBeNull();
  });
});
