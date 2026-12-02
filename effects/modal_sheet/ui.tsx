// 모달 · 드로어 · 시트 + 배경막: 창이 나타나는 세 방식. 모달은 가운데에서 커지며, 드로어는 옆에서 밀려 들어오고,
// 시트는 아래에서 올라온다. 셋 다 뒤 화면을 어둡게(그리고 흐리게) 덮는 배경막(scrim)이 깔리고, 배경막을 누르면 닫힌다.
// 움직임은 스프링 하나(0 닫힘 → 1 열림)로 모두 정한다.
import { useEffect, useState } from 'react';
import { flag, num, useSpring, useTicker, type UiEffectDef, type UiProps } from '../../src/ui/kit';
import './style.css';

type Kind = 'modal' | 'drawer' | 'sheet';
const KINDS: [Kind, string][] = [
  ['modal', '모달'],
  ['drawer', '드로어'],
  ['sheet', '시트'],
];

function ModalSheet({ values, demo, replay }: UiProps) {
  const [open, setOpen] = useState<Kind | null>(null);
  const [last, setLast] = useState<Kind>('modal'); // 닫히는 동안에도 그 모양으로
  const show = (k: Kind) => (setLast(k), setOpen(k));
  const tick = useTicker(demo, 1700);
  useEffect(() => {
    if (!demo) return;
    if (tick % 2 === 0) show(KINDS[(tick / 2) % 3][0]);
    else setOpen(null);
  }, [tick, demo]);
  useEffect(() => {
    if (replay) show(last);
  }, [replay]); // eslint-disable-line react-hooks/exhaustive-deps

  const p = useSpring(open ? 1 : 0, { stiffness: Number(values.stiffness), damping: Number(values.damping) });
  const vis = Math.max(0, p);
  const scrim = Number(values.scrim) * Math.min(1, vis);
  const blur = Number(values.blur) * Math.min(1, vis);

  let panel: React.CSSProperties = {};
  if (last === 'modal') panel = { opacity: Math.min(1, vis), transform: `translate(-50%, -50%) scale(${0.9 + 0.1 * p})` };
  else if (last === 'drawer') panel = { transform: `translateX(${(1 - p) * 105}%)` };
  else panel = { transform: `translateY(${(1 - p) * 105}%)` };

  return (
    <div className="ms">
      <div className="ms-buttons">
        {KINDS.map(([k, label]) => (
          <button key={k} onClick={() => show(k)}>
            {label} 열기
          </button>
        ))}
      </div>
      {vis > 0.001 && (
        <>
          <div className="ms-scrim" style={{ background: `rgba(0,0,0,${scrim})`, backdropFilter: blur > 0.05 ? `blur(${blur}px)` : undefined }} onClick={() => setOpen(null)} />
          <div className={`ms-panel ms-${last}`} style={panel}>
            {last === 'sheet' && values.handle ? <div className="ms-handle" /> : null}
            <div className="ms-title">{last === 'modal' ? '저장할까요?' : last === 'drawer' ? '메뉴' : '아이템 고르기'}</div>
            <div className="ms-text">
              {last === 'modal' ? '지금까지 한 것을 슬롯 3에 저장합니다.' : last === 'drawer' ? '불러오기 · 저장 · 환경 설정 · 타이틀로' : '포션 ×3 · 열쇠 · 낡은 지도'}
            </div>
            <button className="ms-close" onClick={() => setOpen(null)}>
              닫기
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export default {
  groups: [
    { label: '배경막', params: [num('scrim', '어둡게', 0.45, 0, 0.9, 0.01), num('blur', '흐리게 (픽셀)', 4, 0, 14, 0.5, 1)] },
    { label: '움직임', params: [num('stiffness', '스프링 단단함', 320, 60, 800, 10, 0), num('damping', '감쇠', 28, 6, 60, 1, 0), flag('handle', '시트 손잡이', true)] },
  ],
  Component: ModalSheet,
} satisfies UiEffectDef;
