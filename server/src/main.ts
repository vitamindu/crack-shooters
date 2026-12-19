/**
 * 서버 자리(5단계에서 구현). 지금은 src/game/ 공유 코드가 서버 tsconfig로도
 * 타입 검사되는지 확인하는 용도만 한다. 배포 설정(fly.toml)은 아직 없다.
 */
import { createRng } from '../../src/game/rng';

const rng = createRng(1);
console.log(`[server] placeholder, rng check ${rng.int(100)}`);
