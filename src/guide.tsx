// 가이드 패널: 효과별 가이드(effects/<id>/guide.md)와 기초 과정(guides/*.md)
// 가이드는 아주 작은 마크다운으로 쓴다: ## 제목, ### 소제목, 문단, - 목록, 1. 목록, **굵게**, `코드`, ```코드 묶음```, [글](주소)
// 링크 주소의 특별한 꼴
//   try:키=값&키=값   "직접 해 보기": 그 슬라이더가 빛나며 값이 움직임 (키는 effect.json의 help 키와 같음)
//   reset:            모든 값을 기본값으로
//   basics:3          기초 과정 3장 열기
//   effect:gameboy    그 효과의 작업실로 가기
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Effect, Values } from './effects';

interface Chapter {
  title: string;
  body: string;
}

// guides/01-*.md … 파일 이름 차례가 장 차례. 맨 위 "# 제목" 줄이 장 제목
const basicFiles = import.meta.glob<string>('../guides/*.md', { eager: true, query: '?raw', import: 'default' });
export const BASICS: Chapter[] = Object.keys(basicFiles)
  .sort()
  .map((k) => {
    const text = basicFiles[k].replace(/\r/g, '');
    const m = /^# (.+)\n/.exec(text);
    return { title: m ? m[1].trim() : k, body: m ? text.slice(m[0].length) : text };
  });

// guide.md가 없는 효과: effect.json의 요약·단계·도움말로 짧은 가이드를 만듦
export function autoGuide(e: Effect): string {
  const out = [`## 한 줄 요약`, e.summary];
  if (e.steps.length) out.push(`## 구현 단계`, e.steps.map((s, i) => `${i + 1}. ${s}`).join('\n'));
  const helps = e.params.filter((p) => p.help);
  if (helps.length) out.push(`## 슬라이더 설명`, helps.map((p) => `- **${p.label}**: ${p.help}`).join('\n'));
  out.push(`이 효과의 자세한 가이드는 아직 쓰는 중입니다. 먼저 [기초 과정](basics:1)을 읽어 보세요.`);
  return out.join('\n\n');
}

// "키=값&키=값" → 값 묶음. 숫자·true·false는 그 값으로, 나머지는 글 그대로 (색 #abcdef, 고르기 이름)
export function parseTry(q: string): Values {
  const v: Values = {};
  for (const part of q.split('&')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const key = part.slice(0, i).trim();
    const raw = decodeURIComponent(part.slice(i + 1).trim());
    v[key] = raw === 'true' ? true : raw === 'false' ? false : raw !== '' && !isNaN(Number(raw)) ? Number(raw) : raw;
  }
  return v;
}

type OnLink = (href: string) => void;

// 줄 안: **굵게**, `코드`, [글](주소)
function inline(text: string, onLink: OnLink, key = ''): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let n = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const k = `${key}-${n++}`;
    if (m[1] != null) out.push(<strong key={k}>{inline(m[1], onLink, k)}</strong>);
    else if (m[2] != null) out.push(<code key={k}>{m[2]}</code>);
    else {
      const href = m[4];
      const label = inline(m[3], onLink, k);
      if (/^https?:/.test(href))
        out.push(
          <a key={k} href={href} target="_blank" rel="noreferrer">
            {label}
          </a>,
        );
      else
        out.push(
          <button key={k} className={href.startsWith('try:') || href.startsWith('reset:') ? 'try' : 'link'} onClick={() => onLink(href)}>
            {href.startsWith('try:') && '▶ '}
            {label}
          </button>,
        );
    }
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function Markdown({ text, onLink }: { text: string; onLink: OnLink }) {
  const lines = text.replace(/\r/g, '').split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    const k = String(i);
    if (!l.trim()) {
      i++;
    } else if (l.startsWith('```')) {
      const code: string[] = [];
      for (i++; i < lines.length && !lines[i].startsWith('```'); i++) code.push(lines[i]);
      i++;
      blocks.push(
        <pre key={k} className="guide-code">
          {code.join('\n')}
        </pre>,
      );
    } else if (/^#{2,3} /.test(l)) {
      const h = l.startsWith('### ') ? 'h4' : 'h3';
      const t = l.replace(/^#+ /, '');
      blocks.push(h === 'h3' ? <h3 key={k}>{inline(t, onLink, k)}</h3> : <h4 key={k}>{inline(t, onLink, k)}</h4>);
      i++;
    } else if (/^(- |\d+\. )/.test(l)) {
      const ordered = /^\d+\. /.test(l);
      const items: string[] = [];
      for (; i < lines.length && (ordered ? /^\d+\. /.test(lines[i]) : lines[i].startsWith('- ')); i++) items.push(lines[i].replace(/^(- |\d+\. )/, ''));
      const lis = items.map((t, j) => <li key={j}>{inline(t, onLink, `${k}-${j}`)}</li>);
      blocks.push(ordered ? <ol key={k}>{lis}</ol> : <ul key={k}>{lis}</ul>);
    } else {
      const para: string[] = [];
      for (; i < lines.length && lines[i].trim() && !/^(```|#{2,3} |- |\d+\. )/.test(lines[i]); i++) para.push(lines[i]);
      blocks.push(<p key={k}>{inline(para.join(' '), onLink, k)}</p>);
    }
  }
  return <div className="md">{blocks}</div>;
}

interface PanelProps {
  effect: Effect;
  onTry(v: Values): void;
  onReset(): void;
  onClose(): void;
}

// 작업실 오른쪽, 슬라이더 위에 펼쳐지는 패널. 탭 두 개: 이 효과 / 기초 과정
export function GuidePanel({ effect, onTry, onReset, onClose }: PanelProps) {
  const [tab, setTab] = useState<'effect' | 'basics'>('effect');
  const [chapter, setChapter] = useState(-1); // 기초 과정에서 연 장 (-1 = 목차)
  const body = useRef<HTMLDivElement>(null);

  useEffect(() => {
    body.current?.scrollTo(0, 0);
  }, [tab, chapter, effect]);

  // 크게 보기: 지금 보던 글을 메인의 넓은 가이드 페이지로
  const wide = () => (location.hash = tab === 'effect' ? `guide/${effect.id}` : chapter < 0 ? 'guide' : `guide/basics/${chapter + 1}`);

  const onLink = (href: string) => {
    const [scheme, ...rest] = href.split(':');
    const arg = rest.join(':');
    if (scheme === 'try') onTry(parseTry(arg));
    else if (scheme === 'reset') onReset();
    else if (scheme === 'basics') {
      setTab('basics');
      setChapter(Math.max(0, Math.min(BASICS.length - 1, Number(arg) - 1)));
    } else if (scheme === 'effect') location.hash = arg;
  };

  return (
    <div className="guide">
      <div className="guide-head">
        <div className="seg">
          <button className={tab === 'effect' ? 'on' : ''} onClick={() => setTab('effect')}>
            이 효과
          </button>
          <button className={tab === 'basics' ? 'on' : ''} onClick={() => setTab('basics')}>
            기초 과정
          </button>
        </div>
        <span className="spacer" />
        <button className="icon" title="넓은 페이지로 보기" onClick={wide}>
          ⤢
        </button>
        <button className="icon" title="가이드 닫기" onClick={onClose}>
          ✕
        </button>
      </div>
      <div className="guide-body" ref={body}>
        {tab === 'effect' ? (
          <>
            <h2>{effect.name}</h2>
            <Markdown text={effect.guide ?? autoGuide(effect)} onLink={onLink} />
          </>
        ) : chapter < 0 ? (
          <>
            <h2>기초 과정</h2>
            <p className="muted">셰이더를 처음 보는 사람을 위한 {BASICS.length}장입니다. 차례대로 읽으면 효과 가이드가 훨씬 쉬워집니다.</p>
            <ol className="chapters">
              {BASICS.map((c, i) => (
                <li key={i}>
                  <button className="link" onClick={() => setChapter(i)}>
                    {c.title}
                  </button>
                </li>
              ))}
            </ol>
          </>
        ) : (
          <>
            <button className="link small" onClick={() => setChapter(-1)}>
              ← 기초 과정 목차
            </button>
            <h2>
              {chapter + 1}장. {BASICS[chapter].title}
            </h2>
            <Markdown text={BASICS[chapter].body} onLink={onLink} />
            <div className="chapter-nav">
              {chapter > 0 && (
                <button className="link" onClick={() => setChapter(chapter - 1)}>
                  ← {BASICS[chapter - 1].title}
                </button>
              )}
              <span className="spacer" />
              {chapter < BASICS.length - 1 && (
                <button className="link" onClick={() => setChapter(chapter + 1)}>
                  {BASICS[chapter + 1].title} →
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// 주소 #guide, #guide/basics/3, #guide/<효과id> → 풀 페이지 가이드의 어느 쪽인지
export type GuideRoute = { kind: 'home' } | { kind: 'basics'; n: number } | { kind: 'effect'; id: string };
export function parseGuideHash(hash: string): GuideRoute | null {
  const h = hash.replace(/^#/, '');
  if (h !== 'guide' && !h.startsWith('guide/')) return null;
  const parts = h.split('/').slice(1);
  if (parts[0] === 'basics' && parts[1]) return { kind: 'basics', n: Math.max(1, Math.min(BASICS.length, Number(parts[1]) || 1)) };
  if (parts[0] && parts[0] !== 'basics') return { kind: 'effect', id: parts[0] };
  return { kind: 'home' };
}

interface PageProps {
  route: GuideRoute;
  effects: Effect[];
  categories: { id: string; label: string }[];
  onBack(): void;
  // ▶ 버튼: 그 효과의 작업실을 가이드를 연 채로 열고 값을 움직임 (values 없으면 처음 값)
  onTryIn(effect: Effect, values: Values | null): void;
}

// 메인에서 여는 넓은 가이드: 왼쪽 목차(기초 과정, 카테고리별 효과), 오른쪽 읽기 칸
export function GuidePage({ route, effects, categories, onBack, onTryIn }: PageProps) {
  const effect = route.kind === 'effect' ? effects.find((e) => e.id === route.id) ?? null : null;

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route.kind, route.kind === 'basics' ? route.n : route.kind === 'effect' ? route.id : '']);

  const onLink = (href: string) => {
    const [scheme, ...rest] = href.split(':');
    const arg = rest.join(':');
    if (scheme === 'basics') location.hash = `guide/basics/${arg}`;
    else if (scheme === 'effect') location.hash = `guide/${arg}`;
    else if (effect && scheme === 'try') onTryIn(effect, parseTry(arg));
    else if (effect && scheme === 'reset') onTryIn(effect, null);
  };

  const here = (k: string) => (route.kind === 'basics' && k === `b${route.n}`) || (route.kind === 'effect' && k === route.id) || (route.kind === 'home' && k === 'home');

  return (
    <div className="guide-page">
      <header className="topbar">
        <button className="back" onClick={onBack}>
          ← 갤러리
        </button>
        <div className="ws-title">가이드</div>
        <div className="spacer" />
        {effect && (
          <button className="primary" onClick={() => (location.hash = effect.id)}>
            작업실에서 열기
          </button>
        )}
      </header>
      <div className="gp-body">
        <nav className="gp-nav">
          <button className={`gp-item ${here('home') ? 'on' : ''}`} onClick={() => (location.hash = 'guide')}>
            처음
          </button>
          <div className="gp-label">기초 과정</div>
          {BASICS.map((c, i) => (
            <button key={i} className={`gp-item ${here(`b${i + 1}`) ? 'on' : ''}`} onClick={() => (location.hash = `guide/basics/${i + 1}`)}>
              {i + 1}. {c.title}
            </button>
          ))}
          {categories.map((cat) => (
            <div key={cat.id}>
              <div className="gp-label">{cat.label}</div>
              {effects
                .filter((e) => e.category === cat.id)
                .map((e) => (
                  <button key={e.id} className={`gp-item ${here(e.id) ? 'on' : ''}`} onClick={() => (location.hash = `guide/${e.id}`)}>
                    {e.name}
                    {!e.guide && <span className="gp-auto"> · 짧은 가이드</span>}
                  </button>
                ))}
            </div>
          ))}
        </nav>
        <article className="gp-main guide-body">
          {route.kind === 'home' ? (
            <>
              <h2>가이드</h2>
              <p>
                셰이더를 처음 보는 사람은 <button className="link" onClick={() => (location.hash = 'guide/basics/1')}>기초 과정</button>부터 차례대로 읽어 보세요. 효과 가이드는 왼쪽 목차에서 고릅니다.
              </p>
              <p className="muted">
                효과 가이드의 ▶ 버튼을 누르면 그 효과의 작업실이 열리고 슬라이더가 직접 움직입니다. 작업실에서도 "가이드" 버튼으로 같은 글을 옆에 펼쳐 볼 수 있습니다.
              </p>
              <ol className="chapters">
                {BASICS.map((c, i) => (
                  <li key={i}>
                    <button className="link" onClick={() => (location.hash = `guide/basics/${i + 1}`)}>
                      {c.title}
                    </button>
                  </li>
                ))}
              </ol>
            </>
          ) : route.kind === 'basics' ? (
            <>
              <h2>
                {route.n}장. {BASICS[route.n - 1].title}
              </h2>
              <Markdown text={BASICS[route.n - 1].body} onLink={onLink} />
              <div className="chapter-nav">
                {route.n > 1 && (
                  <button className="link" onClick={() => (location.hash = `guide/basics/${route.n - 1}`)}>
                    ← {BASICS[route.n - 2].title}
                  </button>
                )}
                <span className="spacer" />
                {route.n < BASICS.length && (
                  <button className="link" onClick={() => (location.hash = `guide/basics/${route.n + 1}`)}>
                    {BASICS[route.n].title} →
                  </button>
                )}
              </div>
            </>
          ) : effect ? (
            <>
              <h2>{effect.name}</h2>
              <p className="muted small">▶ 버튼을 누르면 이 효과의 작업실이 가이드를 펼친 채 열리고, 슬라이더가 그 값으로 움직입니다.</p>
              <Markdown text={effect.guide ?? autoGuide(effect)} onLink={onLink} />
            </>
          ) : (
            <p>이 효과를 찾을 수 없어요.</p>
          )}
        </article>
      </div>
    </div>
  );
}
