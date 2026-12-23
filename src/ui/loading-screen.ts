/**
 * 경기 전 로딩 화면(F2-13): 맵·모드 이름, 진행 막대, 도움말 한 줄.
 * 무엇을 준비하는지는 모른다. 준비 순서는 main.ts의 prepareMatch가 정한다.
 */
import { setText } from './dom';

export const LOADING_TIPS: readonly string[] = [
  '저격총과 지정사수 소총은 멀리서 쏴도 피해가 줄지 않는다.',
  '팀 데스매치에서는 다시 태어나고 3초 동안 무적이다. 먼저 공격하면 바로 풀린다.',
  '소총도 줌을 하고 쏘면 탄이 덜 퍼진다.',
  '설정에서 버튼의 위치와 크기를 손에 맞게 바꿀 수 있다.',
  '적 테두리 색은 설정의 그래픽 탭에서 바꿀 수 있다.',
];

export class LoadingScreen {
  readonly root = document.createElement('div');
  private readonly title = document.createElement('div');
  private readonly sub = document.createElement('div');
  private readonly bar = document.createElement('div');
  private readonly step = document.createElement('span');
  private readonly percent = document.createElement('span');
  private readonly tip = document.createElement('div');
  private tipIndex = Math.floor(Math.random() * LOADING_TIPS.length);

  constructor(parent: HTMLElement) {
    this.root.id = 'loading';
    this.root.className = 'hidden';
    const box = document.createElement('div');
    box.className = 'ld-box';
    this.sub.className = 'ld-sub';
    this.title.className = 'ld-title';
    const track = document.createElement('div');
    track.className = 'ld-track';
    this.bar.className = 'ld-bar';
    track.appendChild(this.bar);
    const line = document.createElement('div');
    line.className = 'ld-line';
    this.percent.className = 'ld-percent';
    line.append(this.step, this.percent);
    this.tip.className = 'ld-tip';
    box.append(this.sub, this.title, track, line, this.tip);
    this.root.appendChild(box);
    parent.appendChild(this.root);
  }

  show(title: string, sub: string): void {
    setText(this.title, title);
    setText(this.sub, sub);
    this.tipIndex = (this.tipIndex + 1) % LOADING_TIPS.length;
    setText(this.tip, LOADING_TIPS[this.tipIndex]!);
    this.progress(0, '맵을 준비하는 중');
    this.root.classList.remove('hidden');
  }

  /** ratio 0~1 */
  progress(ratio: number, step: string): void {
    const r = Math.max(0, Math.min(1, ratio));
    this.bar.style.transform = `scaleX(${r.toFixed(3)})`;
    setText(this.step, step);
    setText(this.percent, `${Math.round(r * 100)}%`);
  }

  hide(): void {
    this.root.classList.add('hidden');
  }
}
