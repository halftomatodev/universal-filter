import { useEffect, useRef, useState } from 'react';
import { CATEGORIES, EFFECTS, type Category, type Effect, type Values } from './effects';
import { Gallery } from './Gallery';
import { Workshop } from './Workshop';
import { GuidePage, parseGuideHash, type GuideRoute } from './guide';
import { sampleImage } from './sample';
import type { Source } from './renderer';

// 그림·영상 파일 → 화면에 쓸 원본. 파일은 브라우저 밖으로 나가지 않음
function loadFile(file: File): Promise<Source> {
  const url = URL.createObjectURL(file);
  if (file.type.startsWith('video/')) {
    const v = document.createElement('video');
    v.src = url;
    v.muted = true;
    v.loop = true;
    v.playsInline = true;
    return new Promise((ok, fail) => {
      v.onloadeddata = () => (v.play().catch(() => {}), ok(v));
      v.onerror = () => fail(new Error('이 영상을 열 수 없어요'));
    });
  }
  const img = new Image();
  img.src = url;
  return img.decode().then(
    () => img,
    () => {
      throw new Error('이 그림을 열 수 없어요');
    },
  );
}

// 더 쓰지 않는 원본을 놓아줌: 영상은 멈추고, 파일을 가리키던 주소는 지워 메모리를 돌려받음
function release(s: Source) {
  if (s instanceof HTMLVideoElement) {
    s.pause();
    URL.revokeObjectURL(s.src);
    s.removeAttribute('src');
    s.load();
  } else if (s instanceof HTMLImageElement && s.src.startsWith('blob:')) URL.revokeObjectURL(s.src);
}

export function App() {
  const [source, setSource] = useState<Source>(() => sampleImage());
  const [sourceName, setSourceName] = useState('샘플');
  const [cat, setCat] = useState<Category>('shader'); // 갤러리에서 보던 탭 (갤러리가 사라져도 기억)
  const [open, setOpen] = useState<Effect | null>(null);
  const [guide, setGuide] = useState<GuideRoute | null>(null); // 넓은 가이드 페이지 (#guide…)
  // 넓은 가이드의 ▶ 버튼으로 작업실을 열 때: 가이드를 펼친 채, 그 값을 움직이며 시작
  const wsStart = useRef<{ effect: string; values: Values | null } | null>(null);
  const [notice, setNotice] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

  const useFile = async (f: File | undefined) => {
    if (!f) return;
    if (!/^(image|video)\//.test(f.type)) return setNotice('그림이나 영상 파일만 열 수 있어요');
    try {
      const s = await loadFile(f);
      release(source);
      setSource(s);
      setSourceName(f.name);
      setNotice('');
    } catch (e) {
      setNotice(String(e instanceof Error ? e.message : e));
    }
  };
  const resetSource = () => {
    release(source);
    setSource(sampleImage());
    setSourceName('샘플');
  };

  // 창 어디에 끌어 놓아도 열림
  useEffect(() => {
    const over = (e: DragEvent) => e.preventDefault();
    const drop = (e: DragEvent) => {
      e.preventDefault();
      useFile(e.dataTransfer?.files[0]);
    };
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
    };
  });

  // 주소 끝 #효과id 로 바로 열기 (새로고침해도 같은 효과)
  useEffect(() => {
    const pick = () => {
      const g = parseGuideHash(location.hash);
      setGuide(g);
      const e = g ? null : EFFECTS.find((x) => x.id === location.hash.slice(1)) ?? null;
      setOpen(e);
      if (g?.kind === 'effect') {
        const ge = EFFECTS.find((x) => x.id === g.id);
        if (ge) setCat(ge.category);
      }
      if (e) setCat(e.category); // 작업실에서 뒤로 가면 그 효과의 탭으로 돌아옴
    };
    pick();
    window.addEventListener('hashchange', pick);
    return () => window.removeEventListener('hashchange', pick);
  }, []);

  const common = { source, sourceName, onOpenFile: () => fileInput.current?.click(), onResetSource: resetSource };
  return (
    <>
      {guide ? (
        <GuidePage
          route={guide}
          effects={EFFECTS}
          categories={CATEGORIES}
          onBack={() => (location.hash = '')}
          onTryIn={(e, values) => {
            wsStart.current = { effect: e.id, values };
            location.hash = e.id;
          }}
        />
      ) : open ? (
        <Workshop
          key={open.id}
          effect={open}
          {...common}
          start={wsStart.current?.effect === open.id ? wsStart.current : null}
          onStarted={() => (wsStart.current = null)}
          onBack={() => (location.hash = '')}
        />
      ) : (
        <Gallery {...common} cat={cat} onCat={setCat} onPick={(e) => (location.hash = e.id)} onGuide={() => (location.hash = 'guide')} />
      )}
      <input ref={fileInput} type="file" accept="image/*,video/*" hidden onChange={(e) => (useFile(e.target.files?.[0]), (e.target.value = ''))} />
      {notice && (
        <div className="notice" onClick={() => setNotice('')}>
          {notice}
        </div>
      )}
    </>
  );
}
