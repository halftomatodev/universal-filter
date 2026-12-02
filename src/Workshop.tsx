import { useEffect, useRef, useState } from 'react';
import { CATEGORIES, EFFECTS, defaults, type Effect, type Param, type Values } from './effects';
import { FxRenderer, sourceSize, type Layer, type Source } from './renderer';
import { CanvasFx } from './canvasFx';
import { isPlainText, TextFxRenderer } from './textfx/renderer';
import { Footer } from './Footer';
import { UiStage } from './ui/kit';
import { GuidePanel } from './guide';

const MAX_W = 1600; // 미리보기 캔버스의 최대 가로 (큰 그림은 줄여서 그림)
const MAX_LAYERS = 3; // 겹칠 수 있는 효과 수 (지금 효과 포함)
// 겹칠 수 있는 효과: 셰이더로 그리는 이미지·영상 효과
const STACKABLE = EFFECTS.filter((e) => !e.canvas && !e.text && !e.ui);

interface Props {
  effect: Effect;
  source: Source;
  sourceName: string;
  onBack(): void;
  onOpenFile(): void;
  onResetSource(): void;
  // 넓은 가이드의 ▶ 버튼으로 열었을 때: 가이드를 펼치고 이 값을 움직임 (null이면 처음 값)
  start?: { values: Values | null } | null;
  onStarted?(): void;
}

const GUIDE_W = 'uf-guide-width'; // 가이드 패널 폭을 기억하는 곳 (localStorage)

export function Workshop({ effect, source, sourceName, onBack, onOpenFile, onResetSource, start, onStarted }: Props) {
  const [values, setValues] = useState<Values>(() => defaults(effect));
  const [split, setSplit] = useState(0.5);
  const [error, setError] = useState('');
  const [replay, setReplay] = useState(0);
  const [demo, setDemo] = useState(false);
  const [guide, setGuide] = useState(!!start);
  const [guideW, setGuideW] = useState(() => Number(localStorage.getItem(GUIDE_W)) || 440);
  const [flash, setFlash] = useState<string[]>([]); // "직접 해 보기"로 움직이는 슬라이더
  const tryAnim = useRef({ raf: 0, timer: 0, end: 0 });
  const pendingTry = useRef<Values>({}); // 가이드 버튼이 움직이는 중인 값들의 끝값
  const fxCanvas = useRef<HTMLCanvasElement>(null);
  const origCanvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const renderer = useRef<FxRenderer | CanvasFx | TextFxRenderer | null>(null);
  const kind = effect.canvas ? 'canvas' : effect.text ? 'text' : 'webgl';
  const valuesRef = useRef(values);
  valuesRef.current = values;
  // 지금 효과 위에 더 건 효과들 (셰이더 효과만)
  const [layers, setLayers] = useState<Layer[]>([]);
  const [openLayer, setOpenLayer] = useState(-1);
  const layersRef = useRef(layers);
  layersRef.current = layers;
  const canStack = kind === 'webgl' && !effect.ui;
  const plainText = isPlainText(effect, source); // 흰 바탕 글자만
  const compare = !effect.text; // 텍스트 이펙트는 원본과 반반 비교하지 않음 (이미지·영상 효과만)

  useEffect(() => setValues(defaults(effect)), [effect]);

  // 매 프레임: 원본을 올려 효과를 그리고, 왼쪽에 겹칠 원본도 그림
  useEffect(() => {
    if (effect.ui) return; // UI 부품은 캔버스에 그리지 않음
    const fc = fxCanvas.current!;
    const oc = origCanvas.current!;
    const size = sourceSize(source);
    const scale = Math.min(1, MAX_W / size[0]);
    fc.width = oc.width = Math.round(size[0] * scale);
    fc.height = oc.height = Math.round(size[1] * scale);
    const octx = oc.getContext('2d')!;
    let r: FxRenderer | CanvasFx | TextFxRenderer;
    try {
      // 렌더러는 캔버스 하나에 하나만 (효과를 바꿔도 다시 만들지 않음. 셰이더는 효과마다 기억)
      // 셰이더 효과와 캔버스 효과는 캔버스 자체가 다름 (아래 key). 캔버스가 바뀌었으면 새로 만듦
      if (renderer.current && renderer.current.canvas !== fc) {
        renderer.current.dispose();
        renderer.current = null;
      }
      r = renderer.current ??= effect.canvas ? new CanvasFx(fc) : effect.text ? new TextFxRenderer(fc) : new FxRenderer(fc);
    } catch (e) {
      setError(String(e instanceof Error ? e.message : e));
      return;
    }
    setError('');
    const isVideo = source instanceof HTMLVideoElement;
    let raf = 0;
    const t0 = performance.now();
    let drewOrig = false;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      try {
        const sz = sourceSize(source);
        r.upload(source);
        const time = (now - t0) / 1000;
        if (r instanceof FxRenderer && layersRef.current.length) r.drawLayers([{ effect, values: valuesRef.current }, ...layersRef.current], time, sz);
        else r.draw(effect, valuesRef.current, time, sz);
        if (isVideo || !drewOrig) {
          octx.drawImage(source, 0, 0, oc.width, oc.height);
          drewOrig = true;
        }
      } catch (e) {
        setError(String(e instanceof Error ? e.message : e));
        cancelAnimationFrame(raf);
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [effect, source]);

  useEffect(
    () => () => {
      renderer.current?.dispose();
      renderer.current = null;
    },
    [],
  );

  // 전후 비교 선 끌기
  const dragSplit = (ev: React.PointerEvent) => {
    const el = stage.current!;
    el.setPointerCapture(ev.pointerId);
    const move = (x: number) => {
      const b = el.getBoundingClientRect();
      setSplit(Math.min(1, Math.max(0, (x - b.left) / b.width)));
    };
    move(ev.clientX);
    const onMove = (e: PointerEvent) => move(e.clientX);
    const onUp = () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
  };

  const savePng = () => {
    fxCanvas.current!.toBlob((b) => {
      if (!b) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = `${effect.name}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }, 'image/png');
  };

  const setValue = (key: string, v: unknown) =>
    setValues((old) => {
      const next = { ...old, [key]: v };
      return effect.canvas?.adjust ? effect.canvas.adjust(next, key) : next;
    });
  // 가이드의 "직접 해 보기": 슬라이더를 빛내고, 숫자는 지금 값에서 목표 값까지 부드럽게 옮김
  const tryValues = (target: Values) => {
    const keys = Object.keys(target).filter((k) => effect.params.some((p) => p.key === k));
    if (!keys.length) return;
    const t = tryAnim.current;
    cancelAnimationFrame(t.raf);
    clearTimeout(t.timer);
    clearTimeout(t.end);
    setFlash(keys);
    t.timer = window.setTimeout(() => setFlash([]), 1800);
    document.querySelector(`.params-scroll [data-param="${keys[0]}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    // 앞 버튼이 아직 움직이는 중이면 그 값은 끝값으로 두고, 이번 값만 움직임
    const from = { ...valuesRef.current, ...pendingTry.current };
    pendingTry.current = { ...pendingTry.current, ...Object.fromEntries(keys.map((k) => [k, target[k]])) };
    const t0 = performance.now();
    const apply = (k: number) => {
      const e = k * (2 - k);
      const goal = pendingTry.current; // 업데이트 함수는 나중에 돌므로 지금 것을 잡아 둠
      setValues((old) => {
        const next = { ...old, ...(k < 1 ? {} : goal) };
        if (k < 1) {
          for (const key of Object.keys(goal)) {
            const a = from[key];
            const b = goal[key];
            next[key] = keys.includes(key) && typeof a === 'number' && typeof b === 'number' ? a + (b - a) * e : b;
          }
        }
        return next;
      });
      if (k >= 1) pendingTry.current = {};
    };
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / 700);
      apply(k);
      if (k < 1) t.raf = requestAnimationFrame(step);
      else clearTimeout(t.end);
    };
    step(t0);
    // 창이 가려져 프레임이 멈춰도 끝값은 꼭 들어가게
    t.end = window.setTimeout(() => (cancelAnimationFrame(t.raf), apply(1)), 750);
  };
  useEffect(() => () => (cancelAnimationFrame(tryAnim.current.raf), clearTimeout(tryAnim.current.timer), clearTimeout(tryAnim.current.end)), []);
  // 넓은 가이드의 ▶로 들어왔으면, 화면이 자리 잡은 뒤 그 값을 움직임
  useEffect(() => {
    if (!start) return;
    onStarted?.();
    if (!start.values) return;
    const v = start.values;
    const id = window.setTimeout(() => tryValues(v), 400);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 가이드 패널 왼쪽 가장자리를 끌어 폭 조절 (가운데 그림 칸은 360px 남김)
  const dragGuide = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    let w = guideW;
    const move = (ev: PointerEvent) => {
      w = Math.round(Math.max(320, Math.min(window.innerWidth - 360, window.innerWidth - ev.clientX)));
      setGuideW(w);
    };
    const up = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.classList.remove('dragging');
      localStorage.setItem(GUIDE_W, String(w));
    };
    el.classList.add('dragging');
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
  };

  const changed = effect.params.some((p) => values[p.key] !== p.def);
  const addLayer = (id: string) => {
    const e = STACKABLE.find((x) => x.id === id);
    if (!e) return;
    setLayers((ls) => [...ls, { effect: e, values: defaults(e) }]);
    setOpenLayer(layers.length);
  };
  const setLayerValue = (i: number, key: string, v: unknown) =>
    setLayers((ls) => ls.map((l, j) => (j === i ? { ...l, values: { ...l.values, [key]: v } } : l)));
  const moveLayer = (i: number, d: number) =>
    setLayers((ls) => {
      const next = [...ls];
      [next[i], next[i + d]] = [next[i + d], next[i]];
      return next;
    });
  const Extras = effect.canvas?.Extras;

  return (
    <div className="workshop">
      <header className="topbar">
        <button className="back" onClick={onBack}>
          ← 갤러리
        </button>
        <div className="ws-title">
          {effect.name}
          <span className="muted"> · {CATEGORIES.find((c) => c.id === effect.category)?.label}</span>
        </div>
        <div className="spacer" />
        <button className={guide ? 'on' : ''} onClick={() => setGuide((g) => !g)}>
          가이드
        </button>
        {!effect.ui && (
          <button className="primary" onClick={savePng}>
            PNG로 저장
          </button>
        )}
      </header>

      <div className="ws-body">
        <section className="ws-main">
          <p className="ws-summary">{effect.summary}</p>
          {effect.ui ? (
            <UiStage scene={effect.ui.scene ? source : null} className="ui-big">
              <effect.ui.Component values={values} demo={demo} replay={replay} scene={source} />
            </UiStage>
          ) : (
          <div className="stage" ref={stage} onPointerDown={compare ? dragSplit : undefined}>
            <canvas key={kind} ref={fxCanvas} className="fx" />
            <canvas ref={origCanvas} className="orig" style={{ clipPath: `inset(0 ${(1 - split) * 100}% 0 0)`, display: compare ? undefined : 'none' }} />
            {compare && (
              <>
                <div className="split-line" style={{ left: `${split * 100}%` }}>
                  <div className="split-knob" />
                </div>
                <span className="stage-label left">원본</span>
                <span className="stage-label right">효과 적용</span>
              </>
            )}
            {error && <pre className="stage-error">{error}</pre>}
          </div>
          )}
          <div className="source-bar">
            {(!effect.ui || effect.ui.scene) && (
              <>
                <span className="muted">그림: {sourceName}</span>
                <button onClick={onOpenFile}>내 그림·영상 열기</button>
                {sourceName !== '샘플' && <button onClick={onResetSource}>샘플로</button>}
              </>
            )}
            {effect.ui && <button onClick={() => setReplay((n) => n + 1)}>↻ 다시 보기</button>}
            {effect.ui && (
              <label className="check">
                <input type="checkbox" checked={demo} onChange={(e) => setDemo(e.target.checked)} /> 자동 시연
              </label>
            )}
            <span className="spacer" />
            <span className="muted small">{effect.ui ? '부품을 직접 누르고 마우스를 올려 보세요 · 바탕 그림을 끌어 놓아 바꿀 수 있습니다' : plainText ? '오른쪽에서 대사와 글꼴을 바꿀 수 있습니다 · 내 그림을 열면 그 위에 대사창으로 보입니다' : effect.text ? '오른쪽에서 대사와 글꼴을 바꿀 수 있습니다 · 그림 파일을 여기로 끌어 놓아도 됩니다' : '선을 끌어 원본과 비교 · 그림 파일을 여기로 끌어 놓아도 됩니다'}</span>
          </div>
          {source instanceof HTMLVideoElement && <VideoBar video={source} />}
        </section>

        <aside className={`params ${guide ? 'with-guide' : ''}`} style={guide ? { width: guideW } : undefined}>
          {guide && <div className="guide-resize" title="끌어서 폭 조절 · 두 번 눌러 기본 폭" onPointerDown={dragGuide} onDoubleClick={() => (setGuideW(440), localStorage.removeItem(GUIDE_W))} />}
          {guide && <GuidePanel effect={effect} onTry={tryValues} onReset={() => (cancelAnimationFrame(tryAnim.current.raf), clearTimeout(tryAnim.current.end), (pendingTry.current = {}), setValues(defaults(effect)))} onClose={() => setGuide(false)} />}
          <div className="params-scroll">
          <div className="params-head">
            <span>매개변수</span>
            <button className="link" disabled={!changed} onClick={() => setValues(defaults(effect))}>
              모두 기본값으로
            </button>
          </div>
          {effect.groups.map((g) => (
            <div key={g.label} className="group">
              <div className="group-label">{g.label}</div>
              {g.params
                .filter((p) => !p.visibleIf || p.visibleIf(values))
                .map((p) => (
                  <ParamRow key={p.key} p={p} values={values} flash={flash.includes(p.key)} onChange={(v) => setValue(p.key, v)} />
                ))}
            </div>
          ))}
          {Extras && <Extras values={values} setValues={setValues} source={source} name={effect.name} />}
          {canStack && (
            <div className="stack">
              <div className="params-head">
                <span>효과 겹치기</span>
                <span className="muted small">
                  {1 + layers.length} / {MAX_LAYERS}
                </span>
              </div>
              <p className="muted small">위 효과의 결과에 아래 효과를 차례로 한 번 더 겁니다. 순서를 바꾸면 결과도 바뀝니다.</p>
              <div className="stack-item base">1. {effect.name}</div>
              {layers.map((l, i) => (
                <div key={i} className="stack-layer">
                  <div className="stack-item">
                    <button className="link stack-name" onClick={() => setOpenLayer(openLayer === i ? -1 : i)}>
                      {openLayer === i ? '▾' : '▸'} {i + 2}. {l.effect.name}
                    </button>
                    <span className="spacer" />
                    <button className="icon" title="위로" disabled={i === 0} onClick={() => (moveLayer(i, -1), setOpenLayer(i - 1))}>
                      ↑
                    </button>
                    <button className="icon" title="아래로" disabled={i === layers.length - 1} onClick={() => (moveLayer(i, 1), setOpenLayer(i + 1))}>
                      ↓
                    </button>
                    <button className="icon" title="빼기" onClick={() => (setLayers((ls) => ls.filter((_, j) => j !== i)), setOpenLayer(-1))}>
                      ✕
                    </button>
                  </div>
                  {openLayer === i &&
                    l.effect.groups.map((g) => (
                      <div key={g.label} className="group">
                        <div className="group-label">{g.label}</div>
                        {g.params
                          .filter((p) => !p.visibleIf || p.visibleIf(l.values))
                          .map((p) => (
                            <ParamRow key={p.key} p={p} values={l.values} onChange={(v) => setLayerValue(i, p.key, v)} />
                          ))}
                      </div>
                    ))}
                </div>
              ))}
              {1 + layers.length < MAX_LAYERS && (
                <select className="select" value="" onChange={(e) => addLayer(e.target.value)}>
                  <option value="">+ 효과 더하기…</option>
                  {STACKABLE.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}
          </div>
        </aside>
      </div>
      <Footer effects={[effect, ...layers.map((l) => l.effect)]} />
    </div>
  );
}

// 내 영상 재생바: 재생·멈춤(스페이스바), 원하는 곳으로 옮기기, 시간, 빠르기
function VideoBar({ video }: { video: HTMLVideoElement }) {
  const [playing, setPlaying] = useState(!video.paused);
  const [time, setTime] = useState(video.currentTime);
  const [rate, setRate] = useState(video.playbackRate);
  const dur = Number.isFinite(video.duration) ? video.duration : 0;

  useEffect(() => {
    // 작업실에 들어오면 재생. 브라우저가 막으면 멈춘 채로 둠
    video.play().catch(() => {});
    const sync = () => setPlaying(!video.paused);
    video.addEventListener('play', sync);
    video.addEventListener('pause', sync);
    let raf = 0;
    const tick = () => {
      setTime(video.currentTime);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.code !== 'Space' || /^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(t.tagName)) return;
      e.preventDefault();
      toggle();
    };
    window.addEventListener('keydown', key);
    return () => {
      video.removeEventListener('play', sync);
      video.removeEventListener('pause', sync);
      window.removeEventListener('keydown', key);
      cancelAnimationFrame(raf);
    };
  }, [video]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = () => (video.paused ? video.play().catch(() => {}) : video.pause());
  const fmt = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  return (
    <div className="video-bar">
      <button className="play" onClick={toggle} title="스페이스바로도 됩니다">
        {playing ? '❚❚' : '▶'}
      </button>
      <input
        type="range"
        min={0}
        max={dur || 1}
        step={0.01}
        value={Math.min(time, dur || 1)}
        onChange={(e) => {
          video.currentTime = Number(e.target.value);
          setTime(video.currentTime);
        }}
      />
      <span className="num">
        {fmt(time)} / {fmt(dur)}
      </span>
      <select
        className="select"
        value={rate}
        title="재생 빠르기"
        onChange={(e) => {
          video.playbackRate = Number(e.target.value);
          setRate(video.playbackRate);
        }}
      >
        {[0.25, 0.5, 1, 1.5, 2].map((r) => (
          <option key={r} value={r}>
            {r}배
          </option>
        ))}
      </select>
    </div>
  );
}

function ParamRow({ p, values, flash, onChange }: { p: Param; values: Values; flash?: boolean; onChange(v: unknown): void }) {
  const [help, setHelp] = useState(false);
  const value = values[p.key];
  const options = p.optionsFor ? p.optionsFor(values) : p.options ?? [];
  const isDefault = value === p.def;
  let field: React.ReactNode;
  if (p.kind === 'float' || p.kind === 'resolution') {
    const v = typeof value === 'number' ? value : p.kind === 'resolution' ? 270 : 0;
    field = (
      <div className="slider">
        <input type="range" min={p.min} max={p.max} step={p.step} value={v} onChange={(e) => onChange(Number(e.target.value))} />
        <span className="num">{p.kind === 'resolution' && value == null ? '자동' : v.toFixed(p.digits ?? 2)}</span>
      </div>
    );
  } else if (p.kind === 'bool') field = <input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} />;
  else if (p.kind === 'color') field = <ColorField value={String(value)} onChange={onChange} />;
  else if (p.kind === 'text') field = <textarea className="text-field" rows={3} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} />;
  else if (p.select)
    field = (
      <select className="select" value={String(value)} onChange={(e) => onChange(options.find(([v]) => String(v) === e.target.value)?.[0])}>
        {options.map(([v, label]) => (
          <option key={String(v)} value={String(v)}>
            {label}
          </option>
        ))}
      </select>
    );
  else
    field = (
      <div className="seg">
        {options.map(([v, label]) => (
          <button key={String(v)} className={JSON.stringify(v) === JSON.stringify(value) ? 'on' : ''} onClick={() => onChange(v)}>
            {label}
          </button>
        ))}
      </div>
    );
  return (
    <div className={`param ${p.kind} ${flash ? 'flash' : ''}`} data-param={p.key}>
      <div className="param-head">
        <span className="param-label">{p.label}</span>
        {p.help && (
          <button className={`q ${help ? 'on' : ''}`} onClick={() => setHelp((h) => !h)} title="이 값은 무엇을 바꾸나요?">
            ?
          </button>
        )}
        <span className="spacer" />
        {!isDefault && (
          <button className="reset" title="기본값으로" onClick={() => onChange(p.def)}>
            ↺
          </button>
        )}
        {(p.kind === 'bool' || p.kind === 'color') && field}
      </div>
      {p.kind !== 'bool' && p.kind !== 'color' && field}
      {help && <div className="help">{p.help}</div>}
    </div>
  );
}

// 색 고르기 + 헥스 코드 칸 (#abc, abcdef 도 받음)
function ColorField({ value, onChange }: { value: string; onChange(v: string): void }) {
  const [text, setText] = useState<string | null>(null);
  const norm = (t: string) => {
    t = t.trim().toLowerCase();
    if (t[0] !== '#') t = '#' + t;
    if (/^#[0-9a-f]{3}$/.test(t)) t = '#' + [1, 2, 3].map((i) => t[i] + t[i]).join('');
    return /^#[0-9a-f]{6}$/.test(t) ? t : null;
  };
  const shown = text ?? value.slice(0, 7);
  return (
    <span className="color-field">
      <input
        type="text"
        className={`hex ${text !== null && !norm(text) ? 'bad' : ''}`}
        maxLength={7}
        spellCheck={false}
        value={shown}
        onChange={(e) => {
          setText(e.target.value);
          const n = norm(e.target.value);
          if (n) onChange(n);
        }}
        onBlur={() => setText(null)}
      />
      <input type="color" value={value.slice(0, 7)} onChange={(e) => (setText(null), onChange(e.target.value))} />
    </span>
  );
}
