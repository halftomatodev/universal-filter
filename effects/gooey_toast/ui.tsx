// 끈적한 토스트: 알약 모양 알림이 나타났다가 물방울처럼 부풀어 내용을 보여 주고 다시 알약으로 돌아가 사라진다.
// goey-toast(MIT, https://github.com/anl331/goey-toast)의 생각을 따라 새로 썼다. 코드는 가져오지 않았다.
// 끈적함은 SVG 필터: 모양을 흐리게 한 뒤(blur) 투명도를 가파르게 끊으면(color matrix) 가까운 두 모양이 물처럼 이어 붙는다.
import { useEffect, useId, useRef, useState } from 'react';
import { color, num, useSpring, useTicker, type UiEffectDef, type UiProps } from '../../src/ui/kit';
import './style.css';

type Kind = 'ok' | 'err';
const TEXT: Record<Kind, [string, string, string]> = {
  ok: ['✓', '저장했어요', '슬롯 3에 저장되었습니다. 언제든 이어서 할 수 있어요.'],
  err: ['!', '저장하지 못했어요', '저장 공간이 부족합니다. 다른 슬롯을 골라 주세요.'],
};

function Toast({ values, demo, replay }: UiProps) {
  const cfg = { stiffness: Number(values.stiffness), damping: Number(values.damping) };
  const hold = Number(values.hold) * 1000;
  const goo = Number(values.goo);
  const [kind, setKind] = useState<Kind>('ok');
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const timers = useRef<number[]>([]);
  const fid = 'goo' + useId().replace(/:/g, '');

  const show = (k: Kind) => {
    timers.current.forEach(clearTimeout);
    setKind(k);
    setOpen(true);
    setExpanded(false);
    const at = (ms: number, f: () => void) => timers.current.push(window.setTimeout(f, ms));
    at(380, () => setExpanded(true));
    at(380 + hold, () => setExpanded(false));
    at(380 + hold + 420, () => setOpen(false));
  };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const tick = useTicker(demo, hold + 2000);
  useEffect(() => {
    if (demo) show(tick % 2 ? 'err' : 'ok');
  }, [tick, demo]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (replay) show(kind);
  }, [replay]); // eslint-disable-line react-hooks/exhaustive-deps

  // 알약 폭, 몸통 크기 (스프링)
  const pillW = useSpring(open ? 230 : 44, cfg);
  const pillS = useSpring(open ? 1 : 0, cfg);
  const bodyH = useSpring(expanded ? 96 : 0, cfg);
  const bodyW = useSpring(expanded ? 380 : 140, cfg);
  const [icon, title, body] = TEXT[kind];
  const accent = kind === 'ok' ? String(values.ok) : String(values.err);
  const bg = String(values.bg);
  const cx = 480;
  const top = 36;
  const bodyTop = top + 52;

  return (
    <>
      <svg width="0" height="0" style={{ position: 'absolute' }}>
        <filter id={fid}>
          <feGaussianBlur in="SourceGraphic" stdDeviation={goo} result="b" />
          <feColorMatrix in="b" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -10" result="g" />
          <feComposite in="SourceGraphic" in2="g" operator="atop" />
        </filter>
      </svg>
      {/* 모양 겹: 필터로 끈적하게 이어 붙음 */}
      <div className="gt-shapes" style={{ filter: goo > 0 ? `url(#${fid})` : undefined, opacity: Math.min(1, Math.max(0, pillS)) }}>
        <div className="gt-pill" style={{ left: cx - pillW / 2, top, width: pillW, height: 44, background: bg, transform: `scale(${Math.max(0, pillS)})` }} />
        <div className="gt-body" style={{ left: cx - bodyW / 2, top: bodyTop - 4, width: bodyW, height: Math.max(0, bodyH), background: bg }} />
      </div>
      {/* 글 겹: 흐려지지 않게 따로 */}
      <div className="gt-text" style={{ left: cx - pillW / 2, top, width: pillW, height: 44, opacity: Math.min(1, Math.max(0, (pillW - 120) / 100)), color: String(values.fg) }}>
        <span className="gt-icon" style={{ background: accent }}>
          {icon}
        </span>
        {title}
      </div>
      <div className="gt-desc" style={{ left: cx - 190, top: bodyTop + 14, width: 380, opacity: Math.max(0, (bodyH - 60) / 36), color: String(values.fg) }}>
        {body}
      </div>
      {!demo && (
        <div className="gt-buttons">
          <button onClick={() => show('ok')}>성공 토스트 띄우기</button>
          <button onClick={() => show('err')}>오류 토스트 띄우기</button>
        </div>
      )}
    </>
  );
}

export default {
  groups: [
    { label: '움직임', params: [num('stiffness', '스프링 단단함', 260, 60, 700, 10, 0), num('damping', '감쇠', 18, 4, 40, 1, 0), num('hold', '펼쳐 두는 시간 (초)', 2, 0.5, 5, 0.1, 1)] },
    { label: '모양', params: [num('goo', '끈적함', 8, 0, 16, 0.5, 1), color('bg', '토스트 색', '#1f1d24'), color('fg', '글자 색', '#ffffff'), color('ok', '성공 색', '#3ecf8e'), color('err', '오류 색', '#ff5d5d')] },
  ],
  Component: Toast,
} satisfies UiEffectDef;
