/** 시작 메뉴(D2-4): 연습장 / 폭파(공격·수비) / 팀 데스매치 */
export type MenuChoice = 'practice' | 'bomb-attack' | 'bomb-defend' | 'tdm';

const ITEMS: { id: MenuChoice; title: string; sub: string }[] = [
  { id: 'bomb-attack', title: '폭파 — 공격', sub: 'TWINROOF · 폭탄을 설치하라' },
  { id: 'bomb-defend', title: '폭파 — 수비', sub: 'TWINROOF · 지점을 지키고 해체하라' },
  { id: 'tdm', title: '팀 데스매치', sub: 'TWINROOF · 먼저 50킬' },
  { id: 'practice', title: '연습장', sub: '사격장 · 무기 시험' },
];

export class Menu {
  private root: HTMLDivElement;
  private onPick: (c: MenuChoice) => void = () => undefined;

  constructor(title: string) {
    this.root = document.createElement('div');
    this.root.id = 'menu';
    this.root.className = 'hidden';
    const t = document.createElement('div');
    t.className = 'menu-title';
    t.textContent = title;
    this.root.appendChild(t);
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
        this.onPick(it.id);
      });
      list.appendChild(b);
    }
    this.root.appendChild(list);
    document.body.appendChild(this.root);
  }

  show(onPick: (c: MenuChoice) => void): void {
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
