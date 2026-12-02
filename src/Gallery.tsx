import { useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORIES, EFFECTS, defaults, type Category, type Effect } from './effects';
import { sharedRenderer, sourceSize, type Source } from './renderer';
import { sharedCanvasFx } from './canvasFx';
import { sharedTextFx } from './textfx/renderer';
import { Footer } from './Footer';
import { UiStage } from './ui/kit';

const THUMB_W = 384;
const THUMB_H = 216;

interface Props {
  source: Source;
  sourceName: string;
  onOpenFile(): void;
  onResetSource(): void;
  onPick(e: Effect): void;
  cat: Category;
  onCat(c: Category): void;
  onGuide(): void;
}

export function Gallery({ source, sourceName, onOpenFile, onResetSource, onPick, cat, onCat: setCat, onGuide }: Props) {
  const [query, setQuery] = useState('');
  const q = query.trim();
  // 작업실에서 영상을 멈추고 돌아와도 카드는 움직이게
  useEffect(() => {
    if (source instanceof HTMLVideoElement && source.paused) source.play().catch(() => {});
  }, [source]);
  // 검색어가 있으면 모든 카테고리에서 찾음 (이름, 요약, 느낌 단어)
  const shown = useMemo(
    () => EFFECTS.filter((e) => (q ? [e.name, e.summary, ...e.tags].some((s) => s.includes(q)) : e.category === cat)),
    [cat, q],
  );

  return (
    <div className="gallery">
      <header className="topbar">
        <div className="brand">
          Universal Filter <span className="ver">프로토타입 2주차</span>
        </div>
        <input className="search" placeholder="느낌으로 찾기 (예: 옛날, 인쇄, 도트)" value={query} onChange={(e) => setQuery(e.target.value)} />
        <button onClick={onGuide}>가이드</button>
        <div className="source-pick">
          <span className="muted">미리보기 그림: {sourceName}</span>
          <button onClick={onOpenFile}>내 그림·영상으로 보기</button>
          {sourceName !== '샘플' && <button onClick={onResetSource}>샘플로</button>}
        </div>
      </header>

      {!q && (
        <nav className="tabs">
          {CATEGORIES.map((c) => (
            <button key={c.id} className={c.id === cat ? 'on' : ''} onClick={() => setCat(c.id)}>
              {c.label} <span className="count">{EFFECTS.filter((e) => e.category === c.id).length}</span>
            </button>
          ))}
          <span className="tab-hint muted">{CATEGORIES.find((c) => c.id === cat)?.hint}</span>
        </nav>
      )}

      {shown.length === 0 ? (
        <div className="empty">{q ? `"${q}"에 맞는 효과가 없어요.` : '이 카테고리의 효과는 다음 단계에서 추가합니다.'}</div>
      ) : (
        <div className="cards">
          {shown.map((e) =>
            e.ui ? <UiCard key={e.id} effect={e} source={source} onPick={() => onPick(e)} /> : <Card key={e.id} effect={e} source={source} onPick={() => onPick(e)} />,
          )}
        </div>
      )}
      <Footer effects={EFFECTS} />
    </div>
  );
}

// 카드: 효과가 걸린 미리보기가 계속 움직이고, 마우스를 올리면 원본을 보여 줌 (텍스트 이펙트는 원본과 비교하지 않음)
function Card({ effect, source, onPick }: { effect: Effect; source: Source; onPick(): void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [hover, setHover] = useState(false);
  const [error, setError] = useState('');
  const compare = !effect.text;
  const hoverRef = useRef(hover);
  hoverRef.current = hover;

  useEffect(() => {
    const c = canvas.current!;
    const ctx = c.getContext('2d')!;
    const vals = defaults(effect);
    let raf = 0;
    let visible = true;
    const io = new IntersectionObserver(([en]) => (visible = en.isIntersecting));
    io.observe(c);
    const t0 = performance.now();
    let last = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!visible || now - last < 33) return; // 카드는 초당 30번이면 충분
      last = now;
      try {
        const size = sourceSize(source);
        const fit = cover(size, [THUMB_W, THUMB_H]);
        if (compare && hoverRef.current) {
          ctx.drawImage(source, fit.sx, fit.sy, fit.sw, fit.sh, 0, 0, THUMB_W, THUMB_H);
          return;
        }
        const r = effect.canvas ? sharedCanvasFx() : effect.text ? sharedTextFx() : sharedRenderer();
        // 큰 그림이면 렌더러 크기를 줄임 (효과의 점 크기 등은 u_model_size 기준이라 모양은 같음)
        const scale = Math.min(1, 960 / size[0]);
        r.canvas.width = Math.round(size[0] * scale);
        r.canvas.height = Math.round(size[1] * scale);
        r.upload(source);
        r.draw(effect, vals, (now - t0) / 1000, size);
        ctx.drawImage(r.canvas, fit.sx * scale, fit.sy * scale, fit.sw * scale, fit.sh * scale, 0, 0, THUMB_W, THUMB_H);
      } catch (err) {
        setError(String(err instanceof Error ? err.message : err));
        cancelAnimationFrame(raf);
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
    };
  }, [effect, source, compare]);

  return (
    <button className="card" onClick={onPick} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <div className="thumb">
        <canvas ref={canvas} width={THUMB_W} height={THUMB_H} />
        {compare && <span className="thumb-label">{hover ? '원본' : '효과'}</span>}
        {error && <div className="thumb-error">{error}</div>}
      </div>
      <div className="card-body">
        <div className="card-title">
          {effect.name} <span className={`level level-${effect.level}`}>{effect.level}</span>
        </div>
        <div className="card-summary">{effect.summary}</div>
      </div>
    </button>
  );
}

// UI 부품 카드: 부품이 스스로 시연을 되풀이 (카드 안은 누를 수 없고, 누르면 작업실로)
function UiCard({ effect, source, onPick }: { effect: Effect; source: Source; onPick(): void }) {
  const Ui = effect.ui!.Component;
  const vals = useMemo(() => defaults(effect), [effect]);
  return (
    <div className="card as-div" role="button" tabIndex={0} onClick={onPick} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onPick()}>
      <div className="thumb">
        <UiStage scene={effect.ui!.scene ? source : null} className="ui-thumb">
          <Ui values={vals} demo replay={0} scene={source} />
        </UiStage>
        <span className="thumb-label">시연</span>
      </div>
      <div className="card-body">
        <div className="card-title">
          {effect.name} <span className={`level level-${effect.level}`}>{effect.level}</span>
        </div>
        <div className="card-summary">{effect.summary}</div>
      </div>
    </div>
  );
}

// 그림을 틀에 꽉 차게 자를 범위
function cover([w, h]: [number, number], [tw, th]: [number, number]) {
  const s = Math.max(tw / w, th / h);
  const sw = tw / s;
  const sh = th / s;
  return { sx: (w - sw) / 2, sy: (h - sh) / 2, sw, sh };
}
