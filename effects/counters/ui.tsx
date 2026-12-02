// 카운트업 · 오도미터 · 플립 시계: 점수나 돈이 바뀔 때 숫자가 움직이는 세 방식.
// 카운트업은 앞 값에서 새 값까지 사이 값을 차례로 보여 주고(보간), 오도미터는 자리마다 0~9 띠를 굴리며,
// 플립 시계는 바뀐 자리의 카드 위쪽 반이 접히고 새 숫자의 아래쪽 반이 펴진다.
// 숫자 폭이 저마다 다르면 바뀌는 동안 글이 흔들려서, 모든 숫자 폭이 같은 글꼴 설정(tabular-nums)을 쓴다.
import { useEffect, useRef, useState } from 'react';
import { color, flag, num, useTicker, type UiEffectDef, type UiProps } from '../../src/ui/kit';
import './style.css';

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

function CountUp({ value, dur, tab }: { value: number; dur: number; tab: boolean }) {
  const [shown, setShown] = useState(value);
  const cur = useRef(value);
  useEffect(() => {
    const a = cur.current;
    const start = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / 1000 / Math.max(0.01, dur));
      const v = Math.round(a + (value - a) * easeOut(t));
      cur.current = v;
      setShown(v);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  return <span className={`ct-count ${tab ? 'tab' : ''}`}>{shown.toLocaleString('ko-KR')}</span>;
}

function Odometer({ digits, dur }: { digits: string; dur: number }) {
  return (
    <div className="ct-odo">
      {[...digits].map((d, i) => (
        <div key={i} className="ct-wheel">
          <div style={{ transform: `translateY(${-Number(d)}em)`, transitionDuration: `${dur}s` }}>
            {Array.from({ length: 10 }, (_, n) => (
              <span key={n}>{n}</span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// 카드 하나: 바뀌면 앞 숫자 위쪽이 접히고(fold) 새 숫자 아래쪽이 펴짐(unfold). key를 바꿔 애니메이션을 다시 시작
function FlipCard({ d }: { d: string }) {
  const [prev, setPrev] = useState(d);
  const [n, setN] = useState(0);
  const last = useRef(d);
  useEffect(() => {
    if (d === last.current) return;
    setPrev(last.current);
    last.current = d;
    setN((x) => x + 1);
  }, [d]);
  return (
    <div className="ct-card">
      <div className="ct-half top">
        <span>{d}</span>
      </div>
      <div className="ct-half bottom">
        <span>{n ? prev : d}</span>
      </div>
      {n > 0 && (
        <>
          <div key={'f' + n} className="ct-half top fold">
            <span>{prev}</span>
          </div>
          <div key={'u' + n} className="ct-half bottom unfold">
            <span>{d}</span>
          </div>
        </>
      )}
    </div>
  );
}

function Counters({ values, demo, replay }: UiProps) {
  const places = Math.round(Number(values.digits));
  const max = Math.pow(10, places) - 1;
  const [value, setValue] = useState(1250);
  const add = (n: number) => setValue((v) => (v + n > max ? (v + n) % (max + 1) : v + n));
  const tick = useTicker(demo, 2600);
  useEffect(() => {
    if (demo && tick) add(37 + Math.floor(Math.random() * 2400));
  }, [tick, demo]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (replay) add(1234);
  }, [replay]); // eslint-disable-line react-hooks/exhaustive-deps
  const dur = Number(values.duration);
  const v = Math.min(value, max);
  const digits = String(v).padStart(places, '0');
  return (
    <div className="ct" style={{ '--ct-color': String(values.color), '--ct-half': `${dur / 2}s` } as React.CSSProperties}>
      <div className="ct-row" style={{ top: 50 }}>
        <span className="ct-label">카운트업</span>
        <CountUp value={v} dur={dur} tab={!!values.tabular} />
      </div>
      <div className="ct-row" style={{ top: 160 }}>
        <span className="ct-label">오도미터</span>
        <Odometer digits={digits} dur={dur} />
      </div>
      <div className="ct-row" style={{ top: 270 }}>
        <span className="ct-label">플립 시계</span>
        <div className="ct-flip">
          {[...digits].map((d, i) => (
            <FlipCard key={i} d={d} />
          ))}
        </div>
      </div>
      {!demo && (
        <div className="ct-buttons">
          <button onClick={() => add(1)}>+1</button>
          <button onClick={() => add(100)}>+100</button>
          <button onClick={() => add(1234)}>+1,234</button>
          <button onClick={() => setValue(Math.floor(Math.random() * max))}>무작위</button>
        </div>
      )}
    </div>
  );
}

export default {
  groups: [
    { label: '움직임', params: [num('duration', '걸리는 시간 (초)', 1, 0.1, 3, 0.05)] },
    { label: '모양', params: [num('digits', '자릿수', 6, 3, 8, 1, 0), flag('tabular', '카운트업 숫자 폭 고정', true), color('color', '숫자 색', '#ffd36b')] },
  ],
  Component: Counters,
} satisfies UiEffectDef;
