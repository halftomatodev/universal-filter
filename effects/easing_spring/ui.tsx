// 이징 vs 스프링: 같은 거리를 움직이는 두 상자. 위는 이징 곡선(정한 시간 동안 정한 모양으로), 아래는 스프링(힘과 감쇠로).
// 아래 그래프는 시간(가로)에 따른 자리(세로)다. 스프링은 시간을 정하지 않아서, 값에 따라 목표를 지나쳤다 돌아온다.
import { useEffect, useMemo, useRef, useState } from 'react';
import { bezier, num, pick, springAt, useSpring, useTicker, type UiEffectDef, type UiProps } from '../../src/ui/kit';
import './style.css';

const CURVES: Record<string, [number, number, number, number]> = {
  ease: [0.25, 0.1, 0.25, 1],
  'ease-in': [0.42, 0, 1, 1],
  'ease-out': [0, 0, 0.58, 1],
  'ease-in-out': [0.42, 0, 0.58, 1],
  linear: [0, 0, 1, 1],
  back: [0.34, 1.56, 0.64, 1],
};
const X0 = 170;
const X1 = 760;
const GRAPH_T = 2; // 그래프의 가로: 2초

function EasingSpring({ values, demo, replay }: UiProps) {
  const [at, setAt] = useState(0);
  const tick = useTicker(demo, 2400);
  useEffect(() => {
    if (demo && tick) setAt((a) => 1 - a);
  }, [tick, demo]);
  useEffect(() => {
    if (replay) setAt((a) => 1 - a);
  }, [replay]);

  // 이징: 시작한 때부터 걸린 시간 / 정한 시간 → 곡선 → 자리
  const curve = CURVES[String(values.curve)] ?? CURVES.ease;
  const ease = useMemo(() => bezier(...curve), [curve]);
  const dur = Number(values.duration);
  const [e, setE] = useState(0);
  const [since, setSince] = useState(0); // 움직인 뒤 초 (그래프 점)
  const from = useRef(0);
  useEffect(() => {
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const step = (now: number) => {
      const t = (now - start) / 1000;
      const p = ease(Math.min(1, t / dur));
      const v = a + (at - a) * p;
      from.current = v;
      setE(v);
      setSince(t);
      if (t < GRAPH_T) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [at]); // eslint-disable-line react-hooks/exhaustive-deps

  const cfg = { stiffness: Number(values.stiffness), damping: Number(values.damping), mass: Number(values.mass) };
  const s = useSpring(at, cfg);

  // 그래프 (0→1로 움직일 때의 모양)
  const W = 640;
  const H = 130;
  const gx = (t: number) => (t / GRAPH_T) * W;
  const gy = (v: number) => H - v * (H - 30) - 10;
  const paths = useMemo(() => {
    const ep: string[] = [];
    const sp: string[] = [];
    for (let i = 0; i <= 120; i++) {
      const t = (i / 120) * GRAPH_T;
      ep.push(`${gx(t).toFixed(1)},${gy(ease(Math.min(1, t / dur))).toFixed(1)}`);
      sp.push(`${gx(t).toFixed(1)},${gy(springAt(t, cfg)).toFixed(1)}`);
    }
    return { e: ep.join(' '), s: sp.join(' ') };
  }, [ease, dur, cfg.stiffness, cfg.damping, cfg.mass]); // eslint-disable-line react-hooks/exhaustive-deps
  const tNow = Math.min(since, GRAPH_T);

  return (
    <div className="es">
      <div className="es-lane" style={{ top: 50 }}>
        <span className="es-label">
          이징 <small>{String(values.curve)} · {dur.toFixed(2)}초</small>
        </span>
        <div className="es-track" />
        <div className="es-box ease" style={{ left: X0 + (X1 - X0) * e }} />
      </div>
      <div className="es-lane" style={{ top: 170 }}>
        <span className="es-label">
          스프링 <small>단단함 {cfg.stiffness} · 감쇠 {cfg.damping}</small>
        </span>
        <div className="es-track" />
        <div className="es-box spring" style={{ left: X0 + (X1 - X0) * s }} />
      </div>
      <svg className="es-graph" width={W} height={H} style={{ left: 160, top: 320 }}>
        <line x1={0} x2={W} y1={gy(1)} y2={gy(1)} className="es-goal" />
        <line x1={0} x2={W} y1={gy(0)} y2={gy(0)} className="es-goal" />
        <polyline points={paths.e} className="ease" />
        <polyline points={paths.s} className="spring" />
        <line x1={gx(tNow)} x2={gx(tNow)} y1={0} y2={H} className="es-now" />
        <text x={4} y={gy(1) - 4}>목표</text>
        <text x={W - 4} y={H - 2} textAnchor="end">
          {GRAPH_T}초
        </text>
      </svg>
      {!demo && (
        <button className="es-go" onClick={() => setAt((a) => 1 - a)}>
          움직이기
        </button>
      )}
    </div>
  );
}

export default {
  groups: [
    {
      label: '이징',
      params: [
        pick('curve', '곡선', 'ease-out', [['ease', 'ease'], ['ease-in', 'ease-in'], ['ease-out', 'ease-out'], ['ease-in-out', 'ease-in-out'], ['linear', 'linear'], ['back', 'back']]),
        num('duration', '시간 (초)', 0.6, 0.1, 2, 0.05),
      ],
    },
    { label: '스프링', params: [num('stiffness', '단단함', 170, 20, 600, 5, 0), num('damping', '감쇠', 12, 1, 40, 0.5, 1), num('mass', '질량', 1, 0.2, 5, 0.1, 1)] },
  ],
  Component: EasingSpring,
} satisfies UiEffectDef;
