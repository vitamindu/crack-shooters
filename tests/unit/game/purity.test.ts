import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// src/game/은 서버와 공유하므로 DOM·Three.js·비결정 난수를 쓰면 안 된다(AGENTS.md 규칙 4).
const GAME_DIR = join(import.meta.dirname, '../../../src/game');

function listTs(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return listTs(p);
    return p.endsWith('.ts') ? [p] : [];
  });
}

const FORBIDDEN: Array<[RegExp, string]> = [
  [/from\s+['"]three['"]/, 'three import'],
  [/from\s+['"]\.\.\/(render|ui|net)\//, 'render/ui/net import'],
  [/\bMath\.random\s*\(/, 'Math.random'],
  [/\b(document|window|navigator|localStorage)\./, 'DOM 전역'],
  [/\b(Date\.now|performance\.now)\s*\(/, '실시간 시계'],
];

describe('src/game 순수성', () => {
  const files = listTs(GAME_DIR);
  it('파일이 있다', () => expect(files.length).toBeGreaterThan(0));
  for (const file of files) {
    it(file.slice(file.indexOf('src/game')), () => {
      const src = readFileSync(file, 'utf8');
      for (const [re, label] of FORBIDDEN) expect(re.test(src), label).toBe(false);
    });
  }
});
