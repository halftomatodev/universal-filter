// 효과 폴더(effects/<id>/)를 읽어 앱이 쓰는 모양으로 바꾼다.
//   effect.json  사람이 쓴 설명 (카테고리, 요약, 도움말, 원본 출처)
//   셰이더 효과: pygaki.json (값 목록과 막대 묶음) + shader.glsl (렌파이와 같은 셰이더 코드)
//   extra.ts (있으면): 렌파이에서 파이썬이 셰이더에 더 넣어 주던 값과 그림 (예: ASCII의 글자 그림)
//   캔버스 효과: effect.tsx (CPU로 그리는 코드와 값 목록. src/canvasFx.ts 참고)
// 효과를 더할 때는 폴더만 넣으면 된다 (빌드할 때 모두 읽음).
import type { CanvasEffectDef } from './canvasFx';
import type { ShaderExtra } from './renderer';

export type Category = 'ui' | 'text' | 'image' | 'video';
export const CATEGORIES: { id: Category; label: string; hint: string }[] = [
  { id: 'ui', label: 'UI', hint: '버튼, 토스트, 메뉴, 카드 같은 화면 부품과 그 움직임' },
  { id: 'text', label: '텍스트 이펙트', hint: '대사창 글자, 이름표에 거는 효과' },
  { id: 'image', label: '이미지', hint: '배경이나 인물 그림 한 장에 거는 효과' },
  { id: 'video', label: '영상', hint: '시간에 따라 움직이는 화면 전체 효과' },
];

export type ParamKind = 'float' | 'choice' | 'bool' | 'color' | 'resolution';
export interface Param {
  key: string;
  uniform: string;
  label: string;
  kind: ParamKind;
  def: unknown; // 기본값 (resolution은 null = 그림 높이의 절반)
  min?: number;
  max?: number;
  step?: number;
  digits?: number;
  options?: [unknown, string][]; // 화면에 보일 고르기 (값, 글)
  optionsFor?(v: Values): [unknown, string][]; // 다른 값에 따라 바뀌는 고르기 (options 대신)
  select?: boolean; // 고르기가 많으면 버튼 대신 펼침 목록으로
  visibleIf?(v: Values): boolean; // 다른 값에 따라 숨김
  choices?: unknown[]; // 셰이더로 갈 때의 차례 (pygaki PARAMS의 고를 수 있는 값). 고른 값의 번호가 uniform 값
  help?: string;
}
export interface ParamGroup {
  label: string;
  params: Param[];
}
export interface Effect {
  id: string;
  name: string;
  category: Category;
  summary: string;
  tags: string[];
  level: string;
  sources: Credit[];
  steps: string[];
  engines: Record<string, string>;
  groups: ParamGroup[];
  params: Param[];
  glsl: string; // shader.glsl 원문 (가이드와 내보내기에서 보여 줌). 캔버스 효과는 빈 글
  fragment: string; // WebGL에서 컴파일할 조각 셰이더. 캔버스 효과는 빈 글
  canvas?: CanvasEffectDef; // 있으면 셰이더 대신 2D 캔버스로 그림
  extra?: ShaderExtra; // 셰이더에 더 넣을 값과 그림 (effects/<id>/extra.ts, 렌파이에서 파이썬이 하던 일)
}

// 효과의 원본 출처 (사이트 아래에 링크로 보여 줌)
export interface Credit {
  title: string;
  author?: string;
  license?: string;
  url: string;
}

interface EffectJson {
  id: string;
  name: string;
  category: Category;
  summary: string;
  tags: string[];
  level: string;
  sources: Credit[];
  help: Record<string, string>;
  hidden?: string[];
  steps?: string[];
  engines: Record<string, string>;
}
interface PygakiJson {
  prefix: string;
  params: Record<string, [string, unknown, unknown?]>;
  groups: [string, unknown[][]][];
}

const effectFiles = import.meta.glob<EffectJson>('../effects/*/effect.json', { eager: true, import: 'default' });
const pygakiFiles = import.meta.glob<PygakiJson>('../effects/*/pygaki.json', { eager: true, import: 'default' });
const glslFiles = import.meta.glob<string>('../effects/*/shader.glsl', { eager: true, query: '?raw', import: 'default' });
const extraFiles = import.meta.glob<ShaderExtra>('../effects/*/extra.ts', { eager: true, import: 'default' });
const canvasFiles = import.meta.glob<CanvasEffectDef>('../effects/*/effect.tsx', { eager: true, import: 'default' });

const dirOf = (p: string) => p.split('/').slice(-2, -1)[0];

// shader.glsl의 // @variables, // @functions, // @fragment <차례> 표시를 나눠
// 렌파이가 합치는 차례대로 조각 셰이더 하나로 만든다 (변수 → 함수 → main 안에 fragment를 차례대로)
export function buildFragment(glsl: string): string {
  const vars: string[] = [];
  const funcs: string[] = [];
  const frags: [number, string][] = [];
  let mode = '';
  let order = 0;
  let buf: string[] = [];
  const flush = () => {
    const text = buf.join('\n');
    if (mode === 'variables')
      for (const raw of text.split('\n')) {
        const l = raw.split('//')[0].trim().replace(/;$/, '');
        if (/^(uniform|varying)\s/.test(l) && !vars.includes(l)) vars.push(l);
      }
    else if (mode === 'functions') funcs.push(text);
    else if (mode === 'fragment') frags.push([order, text]);
    buf = [];
  };
  for (const line of glsl.replace(/\r/g, '').split('\n')) {
    const m = line.match(/^\/\/ @(variables|functions|fragment)(?:\s+(\d+))?\s*$/);
    if (m) {
      flush();
      mode = m[1];
      order = Number(m[2] ?? 0);
    } else buf.push(line);
  }
  flush();
  frags.sort((a, b) => a[0] - b[0]);
  return 'precision highp float;\n' + vars.map((l) => l + ';\n').join('') + funcs.join('\n') + '\nvoid main() {\n' + frags.map((f) => f[1]).join('\n') + '\n}\n';
}

function makeParams(e: EffectJson, p: PygakiJson): ParamGroup[] {
  const hidden = new Set(e.hidden ?? []);
  return p.groups.map(([label, rows]) => ({
    label,
    params: rows
      .map((r): Param | null => {
        const key = String(r[0]);
        const spec = p.params[key];
        if (!spec || hidden.has(key)) return null;
        const base = { key, uniform: p.prefix + key, label: String(r[1]), def: spec[1], help: e.help[key] };
        if (typeof r[2] === 'number' && typeof r[3] === 'number')
          return { ...base, kind: 'float', min: r[2], max: r[3], step: typeof r[4] === 'number' ? r[4] : 0.01, digits: typeof r[5] === 'number' ? r[5] : 2 };
        if (r[2] === 'bool') return { ...base, kind: 'bool' };
        if (r[2] === 'color') return { ...base, kind: 'color' };
        if (r[2] === 'options' && Array.isArray(r[3])) return { ...base, kind: 'choice', options: r[3] as [unknown, string][], choices: (spec[2] as unknown[]) ?? [] };
        if (r[2] === 'resolution') return { ...base, kind: 'resolution', min: 60, max: 1080, step: 1, digits: 0 };
        return null;
      })
      .filter((x): x is Param => !!x),
  }));
}

export const EFFECTS: Effect[] = Object.entries(effectFiles)
  .map(([path, e]): Effect | null => {
    const dir = dirOf(path);
    const base = {
      id: e.id,
      name: e.name,
      category: e.category,
      summary: e.summary,
      tags: e.tags,
      level: e.level,
      sources: e.sources ?? [],
      steps: e.steps ?? [],
      engines: e.engines,
    };
    const cv = Object.entries(canvasFiles).find(([q]) => dirOf(q) === dir)?.[1];
    if (cv) {
      const groups = cv.groups.map((g) => ({ label: g.label, params: g.params.map((q) => ({ ...q, uniform: '', help: e.help[q.key] })) }));
      return { ...base, groups, params: groups.flatMap((g) => g.params), glsl: '', fragment: '', canvas: cv } satisfies Effect;
    }
    const p = Object.entries(pygakiFiles).find(([q]) => dirOf(q) === dir)?.[1];
    const glsl = Object.entries(glslFiles).find(([q]) => dirOf(q) === dir)?.[1];
    if (!p || !glsl) {
      console.warn(`효과 폴더 ${dir}에 effect.tsx, 또는 pygaki.json과 shader.glsl이 없어요`);
      return null;
    }
    const groups = makeParams(e, p);
    return {
      ...base,
      groups,
      params: groups.flatMap((g) => g.params),
      glsl,
      fragment: buildFragment(glsl),
      extra: Object.entries(extraFiles).find(([q]) => dirOf(q) === dir)?.[1],
    } satisfies Effect;
  })
  .filter((x): x is Effect => !!x);

export type Values = Record<string, unknown>;

export function defaults(e: Effect): Values {
  return Object.fromEntries(e.params.map((p) => [p.key, p.def]));
}

const hex = (v: string) => [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16) / 255);

// 값 → 셰이더 uniform 값. pygaki screen_fx.rpy ShaderEffect._apply_values와 같은 규칙
export function uniformValues(e: Effect, values: Values, size: [number, number]): Map<string, number[]> {
  const out = new Map<string, number[]>();
  for (const p of e.params) {
    const x = values[p.key] ?? p.def;
    let a: number[];
    if (p.kind === 'choice') a = [Math.max(0, (p.choices ?? []).findIndex((o) => JSON.stringify(o) === JSON.stringify(x)))];
    else if (p.kind === 'bool') a = [x ? 1 : 0];
    else if (p.kind === 'color') a = hex(String(x));
    else if (p.kind === 'resolution') {
      const lines = typeof x === 'number' ? x : size[1] / 2;
      a = [(lines * size[0]) / size[1], lines];
    } else a = [Number(x)];
    if (a.every((n) => isFinite(n))) out.set(p.uniform, a);
  }
  return out;
}
