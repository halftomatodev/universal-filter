// 셰이더가 아닌, 2D 캔버스(CPU)로 그리는 효과. (예: 게임보이 필터 2)
// effects/<id>/effect.ts 가 CanvasEffectDef 를 내보내면 그 효과는 이 길로 그린다.
// FxRenderer와 같은 모양(upload, draw)이라 갤러리와 작업실이 똑같이 부를 수 있다.
import type { ComponentType } from 'react';
import type { Effect, Param, Values } from './effects';
import type { Source } from './renderer';

export type CanvasParam = Omit<Param, 'uniform' | 'help'>;

export interface Processed {
  image: HTMLCanvasElement; // 효과를 건 작은 결과 (예: 160×144)
  // 원본을 결과 틀에 맞춘 방법. cover = 틀을 꽉 채우고 넘치는 쪽을 자름, contain = 전체가 보이게 줄임
  fit: 'cover' | 'contain';
  grid: boolean; // 확대해 그릴 때 픽셀 격자선
}

export interface ExtrasProps {
  values: Values;
  setValues(v: Values): void;
  source: Source;
  name: string;
}

export interface CanvasEffectDef {
  groups: { label: string; params: CanvasParam[] }[];
  process(src: Source, values: Values): Processed | null;
  // 값 하나가 바뀐 뒤 다른 값을 맞춤 (예: 팔레트를 고르면 색 칸들이 그 팔레트 색으로 바뀜)
  adjust?(next: Values, key: string): Values;
  // 매개변수 아래에 붙는 버튼들 (팔레트 저장, 크기별 PNG 저장 등)
  Extras?: ComponentType<ExtrasProps>;
}

export class CanvasFx {
  ctx: CanvasRenderingContext2D;
  src: Source | null = null;

  constructor(public canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('이 브라우저에서는 캔버스를 쓸 수 없어요');
    this.ctx = ctx;
  }

  upload(src: Source) {
    this.src = src;
  }

  // 작은 결과를 원본과 같은 자리에 크게 다시 그린다. 그래야 전후 비교 선 양쪽이 맞는다
  draw(e: Effect, values: Values, _time: number, size: [number, number]) {
    const src = this.src;
    if (!src || !e.canvas) return;
    if (src instanceof HTMLVideoElement && src.readyState < 2) return;
    const out = e.canvas.process(src, values);
    if (!out) return;
    const { image, fit, grid } = out;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const ctx = this.ctx;
    // process가 원본을 틀에 넣을 때 쓴 배율의 거꾸로
    const s = (fit === 'cover' ? Math.max : Math.min)(image.width / size[0], image.height / size[1]);
    const k = W / size[0] / s;
    const fw = image.width * k;
    const fh = image.height * k;
    const x = (W - fw) / 2;
    const y = (H - fh) / 2;
    ctx.imageSmoothingEnabled = false;
    if (fit === 'cover') {
      // 틀 밖으로 잘려 나가는 부분은 어둡게 보여 줌
      ctx.drawImage(src, 0, 0, W, H);
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      ctx.fillRect(0, 0, W, H);
    } else ctx.clearRect(0, 0, W, H);
    ctx.drawImage(image, x, y, fw, fh);
    const cell = fw / image.width;
    if (grid && cell >= 3) {
      ctx.fillStyle = 'rgba(0,0,0,.28)';
      for (let i = 1; i < image.width; i++) ctx.fillRect(Math.round(x + i * cell), y, 1, fh);
      for (let j = 1; j < image.height; j++) ctx.fillRect(x, Math.round(y + j * cell), fw, 1);
    }
  }

  dispose() {}
}

let shared: CanvasFx | null = null;
export function sharedCanvasFx(): CanvasFx {
  shared ??= new CanvasFx(document.createElement('canvas'));
  return shared;
}
