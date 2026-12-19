/** 시작 메뉴(D2-4, K-1): 인원·난이도를 고르고 연습장 / 폭파(공격·수비) / 팀 데스매치를 누른다 */
import { BOT_SKILL, DIFFICULTY_ORDER, type BotDifficulty } from '../data/bots';
import { TEAM_SIZES } from '../data/match';

export type MenuChoice = 'practice' | 'bomb-attack' | 'bomb-defend' | 'tdm' | 'online';

export interface MenuOptions {
  teamSize: number;
  difficulty: BotDifficulty;
}

const ITEMS: { id: MenuChoice; title: string; sub: string }[] = [
  { id: 'bomb-attack', title: '폭파 — 공격', sub: 'TWINROOF · 폭탄을 설치하라' },
  { id: 'bomb-defend', title: '폭파 — 수비', sub: 'TWINROOF · 지점을 지키고 해체하라' },
  { id: 'tdm', title: '팀 데스매치', sub: 'TWINROOF · 먼저 50킬' },
  { id: 'practice', title: '연습장', sub: '사격장 · 무기 시험' },
  { id: 'online', title: '온라인', sub: '친구와 로비 · 사람끼리 1대1~5대5' },
];

const STORE_KEY = 'cs.menu';

function load(): MenuOptions {
  const fallback: MenuOptions = { teamSize: 5, difficulty: 'normal' };
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return fallback;
    const v = JSON.parse(raw) as Partial<MenuOptions>;
    return {
      teamSize: TEAM_SIZES.includes(v.teamSize ?? 0) ? v.teamSize! : fallback.teamSize,
      difficulty: DIFFICULTY_ORDER.includes(v.difficulty as BotDifficulty) ? (v.difficulty as BotDifficulty) : fallback.difficulty,
    };
  } catch {
    return fallback;
  }
}

export class Menu {
  private root: HTMLDivElement;
  private onPick: (c: MenuChoice, o: MenuOptions) => void = () => undefined;
  readonly options: MenuOptions = load();

  constructor(title: string) {
    this.root = document.createElement('div');
    this.root.id = 'menu';
    this.root.className = 'hidden';
    const t = document.createElement('div');
    t.className = 'menu-title';
    t.textContent = title;
    this.root.appendChild(t);

    const opts = document.createElement('div');
    opts.className = 'menu-opts';
    this.row(opts, '인원', 'size', TEAM_SIZES.map((n) => ({ value: String(n), label: `${n}대${n}` })), String(this.options.teamSize), (v) => {
      this.options.teamSize = Number(v);
    });
    this.row(opts, '난이도', 'difficulty', DIFFICULTY_ORDER.map((d) => ({ value: d, label: BOT_SKILL[d].name })), this.options.difficulty, (v) => {
      this.options.difficulty = v as BotDifficulty;
    });
    this.root.appendChild(opts);

    const list = document.createElement('div');
    list.className = 'menu-list';
    for (const it of ITEMS) {
      const b = document.createElement('div');
      b.className = 'menu-item';
      b.dataset.choice = it.id;
      const a = document.createElement('div');
      a.className = 'mi-title';
      a.textContent = it.title;
      const s = document.createElement('div');
      s.className = 'mi-sub';
      s.textContent = it.sub;
      b.append(a, s);
      b.addEventListener('pointerup', (e) => {
        e.stopPropagation();
        this.hide();
        this.onPick(it.id, { ...this.options });
      });
      list.appendChild(b);
    }
    this.root.appendChild(list);
    document.body.appendChild(this.root);
  }

  private row(parent: HTMLElement, label: string, key: string, items: { value: string; label: string }[], current: string, set: (v: string) => void): void {
    const row = document.createElement('div');
    row.className = 'menu-opt-row';
    const l = document.createElement('div');
    l.className = 'menu-opt-label';
    l.textContent = label;
    row.appendChild(l);
    const chips: HTMLDivElement[] = [];
    for (const it of items) {
      const c = document.createElement('div');
      c.className = 'menu-chip';
      c.dataset[key] = it.value;
      c.textContent = it.label;
      c.classList.toggle('on', it.value === current);
      c.addEventListener('pointerup', (e) => {
        e.stopPropagation();
        set(it.value);
        for (const x of chips) x.classList.toggle('on', x === c);
        try {
          localStorage.setItem(STORE_KEY, JSON.stringify(this.options));
        } catch {
          // 저장이 막힌 브라우저는 이번 실행에서만 기억한다
        }
      });
      chips.push(c);
      row.appendChild(c);
    }
    parent.appendChild(row);
  }

  show(onPick: (c: MenuChoice, o: MenuOptions) => void): void {
    this.onPick = onPick;
    this.root.classList.remove('hidden');
  }

  hide(): void {
    this.root.classList.add('hidden');
  }

  get visible(): boolean {
    return !this.root.classList.contains('hidden');
  }
}
