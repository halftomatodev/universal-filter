// UI 카테고리: 셰이더가 아니라 HTML·CSS·JS로 움직이는 화면 부품.
// 효과 폴더의 ui.tsx가 UiEffectDef를 내보낸다 (슬라이더 목록 + React 부품).
// 부품은 960×540 무대 위에 그린다. 갤러리 카드는 무대를 줄여서 보여 주고(demo: 스스로 되풀이), 작업실은 실제로 누르고 올려 볼 수 있다.
import { useEffect, useLayoutEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import type { CanvasParam } from '../canvasFx';
import type { Values } from '../effects';
import { sourceSize, type Source } from '../source';
import { sampleBackground, sampleImage } from '../sample';

export const STAGE_W = 960;
export const STAGE_H = 540;

export interface UiProps {
  values: Values;
  demo: boolean; // true면 사람이 만지지 않아도 스스로 시연을 되풀이 (갤러리 카드)
  replay: number; // 작업실 '다시 보기'를 누를 때마다 1씩 오름
  scene: Source; // 바탕 그림 (리퀴드 글래스처럼 바탕을 비추는 부품이 씀)
}

export interface UiEffectDef {
  groups: { label: string; params: CanvasParam[] }[];
  Component: ComponentType<UiProps>;
  // true면 무대 뒤에 바탕 그림(샘플 또는 내 그림)을 깐다. 리퀴드 글래스처럼 바탕을 비춰야 하는 부품만.
  // 없으면 민무늬 무대 (UI 부품은 보통 바탕 그림이 필요 없음)
  scene?: boolean;
}

// 바탕 그림: 샘플이면 대사창 없는 배경. 영상이면 프레임마다 다시 그림
export function SceneCanvas({ scene }: { scene: Source }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const ctx = c.getContext('2d')!;
    const src = scene === sampleImage() ? sampleBackground() : scene;
    let raf = 0;
    const draw = () => {
      const [w, h] = sourceSize(src);
      const s = Math.max(STAGE_W / w, STAGE_H / h);
      ctx.drawImage(src, (STAGE_W - w * s) / 2, (STAGE_H - h * s) / 2, w * s, h * s);
      if (src instanceof HTMLVideoElement) raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [scene]);
  return <canvas ref={ref} width={STAGE_W} height={STAGE_H} className="ui-scene" />;
}

// 960×540 무대를 부모 폭에 맞춰 줄여 그린다
export function UiStage({ children, scene, className }: { children: ReactNode; scene: Source | null; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(0.4);
  useLayoutEffect(() => {
    const el = box.current!;
    const fit = () => setK(el.clientWidth / STAGE_W || 0.4);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={box} className={`ui-stage ${scene ? '' : 'plain'} ${className ?? ''}`} style={{ aspectRatio: `${STAGE_W} / ${STAGE_H}` }}>
      <div className="ui-world" style={{ width: STAGE_W, height: STAGE_H, transform: `scale(${k})` }}>
        {scene && <SceneCanvas scene={scene} />}
        {children}
      </div>
    </div>
  );
}

// ── 스프링 ──
// 용수철에 매단 추처럼 움직임: 힘 = -단단함 × (지금 - 목표) - 감쇠 × 속도. 질량이 크면 느리게 반응
export interface SpringCfg {
  stiffness: number;
  damping: number;
  mass?: number;
}

// 목표값이 바뀌면 그 값으로 스프링처럼 따라가는 값
export function useSpring(target: number, cfg: SpringCfg, onRest?: () => void): number {
  const [v, setV] = useState(target);
  const st = useRef({ x: target, vel: 0, raf: 0, last: 0 });
  const cfgRef = useRef(cfg);
  cfgRef.current = cfg;
  const restRef = useRef(onRest);
  restRef.current = onRest;
  useEffect(() => {
    const s = st.current;
    cancelAnimationFrame(s.raf);
    s.last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - s.last) / 1000);
      s.last = now;
      const { stiffness, damping, mass = 1 } = cfgRef.current;
      // 한 프레임을 잘게 나눠 계산 (단단한 스프링도 튀지 않게)
      const n = 8;
      for (let i = 0; i < n; i++) {
        const a = (-stiffness * (s.x - target) - damping * s.vel) / mass;
        s.vel += (a * dt) / n;
        s.x += (s.vel * dt) / n;
      }
      if (Math.abs(s.x - target) < 0.001 && Math.abs(s.vel) < 0.01) {
        s.x = target;
        s.vel = 0;
        setV(target);
        restRef.current?.();
        return;
      }
      setV(s.x);
      s.raf = requestAnimationFrame(step);
    };
    s.raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(s.raf);
  }, [target]);
  return v;
}

// 스프링을 시간 t(초)에서 계산한 값 (0에서 1로). 그래프 그릴 때 씀
export function springAt(t: number, cfg: SpringCfg) {
  const { stiffness: k, damping: c, mass: m = 1 } = cfg;
  let x = 0;
  let v = 0;
  const dt = 1 / 600;
  for (let s = 0; s < t; s += dt) {
    const a = (-k * (x - 1) - c * v) / m;
    v += a * dt;
    x += v * dt;
  }
  return x;
}

// CSS cubic-bezier(x1, y1, x2, y2)의 값 (0~1 시간 → 0~1 진행)
export function bezier(x1: number, y1: number, x2: number, y2: number) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const X = (t: number) => ((ax * t + bx) * t + cx) * t;
  const Y = (t: number) => ((ay * t + by) * t + cy) * t;
  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let lo = 0, hi = 1, t = x;
    for (let i = 0; i < 30; i++) {
      t = (lo + hi) / 2;
      if (X(t) < x) lo = t;
      else hi = t;
    }
    return Y(t);
  };
}

// demo일 때 ms마다 n을 1씩 올림 (시연 되풀이). replay가 바뀌어도 처음부터
export function useTicker(on: boolean, ms: number, reset: unknown = 0) {
  const [n, setN] = useState(0);
  useEffect(() => {
    setN(0);
    if (!on) return;
    const id = setInterval(() => setN((x) => x + 1), ms);
    return () => clearInterval(id);
  }, [on, ms, reset]);
  return n;
}

// 슬라이더 만들기를 짧게
export const num = (key: string, label: string, def: number, min: number, max: number, step = 0.01, digits = 2): CanvasParam => ({ key, label, kind: 'float', def, min, max, step, digits });
export const color = (key: string, label: string, def: string): CanvasParam => ({ key, label, kind: 'color', def });
export const pick = (key: string, label: string, def: unknown, options: [unknown, string][]): CanvasParam => ({ key, label, kind: 'choice', def, options });
export const flag = (key: string, label: string, def: boolean): CanvasParam => ({ key, label, kind: 'bool', def });
