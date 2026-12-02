// 호버 3종: 마우스를 올렸을 때의 세 가지 반응. 강조(색이 바뀜), 들림(위로 뜨고 그림자가 커짐), 스포트라이트(커서 자리에 빛).
// 셋 다 CSS transition으로 상태(올림/안 올림) 사이를 부드럽게 잇는다. 스포트라이트만 커서 좌표를 CSS 변수로 넘긴다.
import { useEffect, useRef, useState } from 'react';
import { color, num, STAGE_W, type UiEffectDef, type UiProps } from '../../src/ui/kit';
import './style.css';

const CARDS = [
  { cls: 'ht-highlight', title: '강조', text: '배경과 테두리 색이 바뀝니다' },
  { cls: 'ht-lift', title: '들림', text: '위로 떠오르고 그림자가 커집니다' },
  { cls: 'ht-spot', title: '스포트라이트', text: '커서 자리에 빛이 따라옵니다' },
];
const LEFT = 120;
const GAP = 30;
const CW = 220;
const TOP = 190;
const CH = 160;

function HoverTrio({ values, demo }: UiProps) {
  const [hot, setHot] = useState(-1);
  const [spot, setSpot] = useState({ x: 110, y: 80 });
  const [cursor, setCursor] = useState({ x: 60, y: 300 });
  const world = useRef<HTMLDivElement>(null);

  // 시연: 가짜 커서가 세 카드를 차례로 지나감
  useEffect(() => {
    if (!demo) return setHot(-1);
    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      raf = requestAnimationFrame(step);
      const t = ((now - t0) / 1000) % 6;
      const x = 60 + (t / 6) * 840;
      const y = TOP + CH / 2 + Math.sin(t * 2.4) * 45;
      setCursor({ x, y });
      const i = CARDS.findIndex((_, k) => x >= LEFT + k * (CW + GAP) && x <= LEFT + k * (CW + GAP) + CW && y >= TOP && y <= TOP + CH);
      setHot(i);
      if (i >= 0) setSpot({ x: x - (LEFT + i * (CW + GAP)), y: y - TOP });
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [demo]);

  const vars = {
    '--ht-speed': `${values.speed}ms`,
    '--ht-lift': `${values.lift}px`,
    '--ht-shadow': `${values.shadow}px`,
    '--ht-spot': `${values.spot}px`,
    '--ht-accent': String(values.accent),
  } as React.CSSProperties;

  const move = (i: number) => (e: React.PointerEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const k = r.width / CW;
    setSpot({ x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k });
    setHot(i);
  };

  return (
    <div ref={world} className="ht" style={vars}>
      {CARDS.map((c, i) => (
        <div
          key={c.cls}
          className={`ht-card ${c.cls} ${hot === i ? 'on' : ''}`}
          style={{ left: LEFT + i * (CW + GAP), top: TOP, width: CW, height: CH, ...(i === 2 ? ({ '--mx': `${spot.x}px`, '--my': `${spot.y}px` } as React.CSSProperties) : {}) }}
          onPointerEnter={demo ? undefined : move(i)}
          onPointerMove={demo ? undefined : move(i)}
          onPointerLeave={demo ? undefined : () => setHot(-1)}
        >
          <div className="ht-title">{c.title}</div>
          <div className="ht-text">{c.text}</div>
        </div>
      ))}
      {demo && (
        <svg className="ht-cursor" style={{ left: cursor.x, top: cursor.y }} width="22" height="28" viewBox="0 0 22 28">
          <path d="M2 2 L2 22 L7.5 17 L11 25 L14.5 23.5 L11 15.8 L18.5 15.8 Z" fill="#fff" stroke="#111" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      )}
      <div className="ht-note" style={{ width: STAGE_W }}>
        카드에 마우스를 올려 보세요
      </div>
    </div>
  );
}

export default {
  groups: [
    { label: '공통', params: [num('speed', '바뀌는 시간 (ms)', 180, 0, 800, 10, 0), color('accent', '강조 색', '#2f6fdb')] },
    { label: '들림', params: [num('lift', '뜨는 높이 (픽셀)', 8, 0, 30, 1, 0), num('shadow', '그림자 크기 (픽셀)', 28, 0, 70, 1, 0)] },
    { label: '스포트라이트', params: [num('spot', '빛 크기 (픽셀)', 140, 40, 320, 5, 0)] },
  ],
  Component: HoverTrio,
} satisfies UiEffectDef;
