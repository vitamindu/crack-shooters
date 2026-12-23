import { expect, type Page } from '@playwright/test';
import { PROTOCOL_VERSION as PROTOCOL_V } from '../../src/net/protocol';

/**
 * E2E 계정(테스트 서버는 계정을 메모리에만 둔다). 동시에 도는 작업마다 따로 쓴다:
 * 같은 계정이면 서버가 '다른 기기에서 접속'으로 보고 먼저 있던 쪽 연결을 끊는다
 */
const WORKER = process.env.TEST_PARALLEL_INDEX ?? '0';
const USER = `e2euser${WORKER}`;
const PASS = 'secret1';
const NICK = `테스터${WORKER}`;
const SERVER = 'ws://localhost:8787';

let token: Promise<string> | null = null;

/** 서버에 직접 붙어 공용 계정의 로그인 토큰을 받는다(없으면 가입). 화면으로 가입하면 느려서 */
function fetchToken(): Promise<string> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(SERVER);
    const timer = setTimeout(() => {
      ws.close();
      reject(new Error('테스트 서버 로그인 시간 초과'));
    }, 15_000);
    const send = (m: object): void => ws.send(JSON.stringify(m));
    ws.onopen = () => {
      send({ t: 'hello', v: PROTOCOL_V });
      send({ t: 'login', rid: 1, username: USER, password: PASS });
    };
    ws.onmessage = (e) => {
      const m = JSON.parse(String(e.data)) as { t: string; rid?: number; ok?: boolean; token?: string };
      if (m.t !== 'res' || !m.rid) return;
      if (m.ok && m.token) {
        clearTimeout(timer);
        ws.close();
        resolve(m.token);
      } else if (m.rid === 1) send({ t: 'signup', rid: 2, username: USER, password: PASS, nickname: NICK });
      // 다른 작업(worker)이 가입하는 중이면 끝날 때까지(비밀번호 계산) 기다렸다 로그인한다
      else if (m.rid === 2) setTimeout(() => send({ t: 'login', rid: 3, username: USER, password: PASS }), 1000);
      else {
        clearTimeout(timer);
        ws.close();
        reject(new Error('테스트 계정을 만들지 못했다'));
      }
    };
  });
}

/** 첫 화면을 누르고 (저장된 로그인으로) 메뉴까지 들어간다 */
export async function enter(page: Page): Promise<void> {
  const t = await (token ??= fetchToken());
  await page.evaluate((v) => {
    if (!localStorage.getItem('cs.token')) localStorage.setItem('cs.token', v);
  }, t);
  if (await page.locator('#boot').isVisible()) await page.locator('#boot').tap();
  await expect(page.locator('#menu')).toBeVisible({ timeout: 20_000 });
}

/** 공용 계정이 서버에 있게 한다 */
export async function ensureAccount(): Promise<void> {
  await (token ??= fetchToken());
}

/** 화면의 로그인 창으로 공용 계정에 로그인한다(새 토큰) */
export async function loginByForm(page: Page): Promise<void> {
  await ensureAccount();
  await expect(page.locator('#online .on-login')).toBeVisible({ timeout: 20_000 });
  await page.locator('#online input[name="username"]').fill(USER);
  await page.locator('#online input[name="password"]').fill(PASS);
  await page.locator('#online .on-login .on-primary').tap();
  await expect(page.locator('#menu')).toBeVisible({ timeout: 20_000 });
}

/** 공용 계정 닉네임 */
export const E2E_NICK = NICK;
