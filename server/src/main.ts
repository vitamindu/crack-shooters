/**
 * 서버 실행 진입점. 개발: `npm run server`, 배포: `npm run server:build && npm run server:start`.
 *
 * 환경 변수
 *   PORT             포트(기본 8787). GET /health 와 WebSocket이 같은 포트
 *   HOST             바인드 주소(기본 0.0.0.0)
 *   ALLOWED_ORIGINS  허용할 게임 페이지 주소(쉼표 구분). localhost는 언제나 허용
 *   DATA_DIR         계정 파일 폴더(기본: /data가 있으면 /data, 없으면 ./.data). :memory: 면 저장 안 함
 */
import { defaultDataDir } from './accounts';
import { startServer } from './app';

const port = Number(process.env.PORT ?? 8787);
const host = process.env.HOST ?? '0.0.0.0';
const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? 'https://vitamindu.github.io')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

// DATA_DIR=:memory: 이면 파일에 저장하지 않는다(E2E 테스트)
const dataDir = process.env.DATA_DIR === ':memory:' ? null : defaultDataDir();
const server = await startServer({ port, host, allowedOrigins, dataDir });
console.log(`[server] listening on ${host}:${server.port} (ws + GET /health), ${server.accounts.size} account(s)`);

let closing = false;
const shutdown = (sig: string): void => {
  if (closing) return;
  closing = true;
  console.log(`[server] ${sig}: closing`);
  const force = setTimeout(() => process.exit(1), 5000);
  force.unref();
  void server.close().then(() => process.exit(0));
};
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
