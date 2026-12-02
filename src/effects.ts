// 효과 폴더(effects/<id>/)를 읽어 앱이 쓰는 모양으로 바꾼다.
//   effect.json  사람이 쓴 설명 (카테고리, 요약, 도움말, 원본 출처)
//   셰이더 효과: pygaki.json (값 목록과 막대 묶음) + shader.glsl (렌파이와 같은 셰이더 코드)
//   extra.ts (있으면): 렌파이에서 파이썬이 셰이더에 더 넣어 주던 값과 그림 (예: ASCII의 글자 그림)
//   텍스트 이펙트: textfx.glsl (pygaki 글자 효과·그림 전환 파일 그대로. src/textfx/ 참고)
//   UI 부품: ui.tsx (React 부품과 슬라이더 목록. src/ui/kit.tsx 참고)
//   캔버스 효과: effect.tsx (CPU로 그리는 코드와 값 목록. src/canvasFx.ts 참고)
//   guide.md (있으면): 효과 가이드. 없으면 effect.json으로 짧은 가이드를 만듦 (src/guide.tsx 참고)
// 효과를 더할 때는 폴더만 넣으면 된다 (빌드할 때 모두 읽음).
import type { CanvasEffectDef } from './canvasFx';
import type { ShaderExtra } from './renderer';
import { readEffectFile } from './textfx/shaders';
import { DEFAULT_FONT, TEXT_FONTS } from './textfx/fonts';
import { SAMPLE_LINE } from './sample';
import type { TextFxDef } from './textfx/renderer';
import type { UiEffectDef } from './ui/kit';

export type Category = 'ui' | 'text' | 'image' | 'video';
export const CATEGORIES: { id: Category; label: string; hint: string }[] = [
  { id: 'ui', label: 'UI', hint: '버튼, 토스트, 메뉴, 카드 같은 화면 부품과 그 움직임' },
  { id: 'text', label: '텍스트 이펙트', hint: '대사창 글자, 이름표에 거는 효과' },
  { id: 'image', label: '이미지', hint: '배경이나 인물 그림 한 장에 거는 효과' },
  { id: 'video', label: '영상', hint: '시간에 따라 움직이는 화면 전체 효과' },
];

export type ParamKind = 'float' | 'choice' | 'bool' | 'color' | 'resolution' | 'text';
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
  guide?: string; // guide.md 원문
  groups: ParamGroup[];
  params: Param[];
  glsl: string; // shader.glsl 원문 (가이드와 내보내기에서 보여 줌). 캔버스 효과는 빈 글
  fragment: string; // WebGL에서 컴파일할 조각 셰이더. 캔버스 효과는 빈 글
  canvas?: CanvasEffectDef; // 있으면 셰이더 대신 2D 캔버스로 그림
  ui?: UiEffectDef; // 있으면 셰이더가 아닌 화면 부품 (HTML·CSS·JS)
  text?: TextFxDef; // 있으면 대사창 장면에 렌파이 글자 효과나 그림 전환을 걸어 보여 줌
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
  // 텍스트 이펙트만
  box?: boolean; // 대사창 상자를 그릴지 (기본 그림)
  cps?: number; // 글자/초 기본값 (기본 30)
  line?: string; // 보여 줄 대사
  scene?: boolean; // 그림 전환을 대사창 대신 장면 전체에 (지금 그림 → 다른 장면)
  params?: [string, number, number, string][]; // 효과 파일에 @param이 없는 값의 막대 (u__이름, 최소, 최대, 한글 이름)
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
const textFiles = import.meta.glob<string>('../effects/*/textfx.glsl', { eager: true, query: '?raw', import: 'default' });
const uiFiles = import.meta.glob<UiEffectDef>('../effects/*/ui.tsx', { eager: true, import: 'default' });
const canvasFiles = import.meta.glob<CanvasEffectDef>('../effects/*/effect.tsx', { eager: true, import: 'default' });
const guideFiles = import.meta.glob<string>('../effects/*/guide.md', { eager: true, query: '?raw', import: 'default' });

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

// 텍스트 이펙트의 값: 효과 파일의 @param(막대 범위, 한글 이름)과 @set(기본값). 색은 @param 범위가 0 0이고 기본값이 #…
function textParams(e: EffectJson, fx: ReturnType<typeof readEffectFile>): ParamGroup[] {
  const hidden = new Set(e.hidden ?? []);
  const defs = new Map(fx.uniforms);
  const params: Param[] = [];
  for (const [key, min, max, label] of [...fx.params, ...(e.params ?? [])]) {
    const short = key.replace(/^u__/, '');
    const d = defs.get(key);
    if (d === undefined || hidden.has(short)) continue;
    const base = { key: short, uniform: key, label, help: e.help[short] };
    if (d.startsWith('#')) params.push({ ...base, kind: 'color', def: d.slice(0, 7) });
    else {
      const span = max - min;
      const step = span <= 1 ? 0.01 : span <= 5 ? 0.05 : 1;
      params.push({ ...base, kind: 'float', def: Number(d), min, max, step, digits: step === 1 ? 0 : 2 });
    }
  }
  const play: Param[] = fx.kind === 'transition'
    ? [{ key: 'time', uniform: '', label: '걸리는 시간 (초)', kind: 'float', def: fx.time, min: 0.1, max: 3, step: 0.05, digits: 2, help: e.help.time ?? '상자가 다 나타나기까지 걸리는 시간입니다. 렌파이에서는 img_fx.use("이름", 시간)의 시간입니다.' }]
    : fx.cps
      ? [{ key: 'cps', uniform: '', label: '글자/초', kind: 'float', def: e.cps ?? 30, min: 2, max: 60, step: 1, digits: 0, help: e.help.cps ?? '1초에 몇 글자씩 나올지입니다. 렌파이 대사의 cps 값과 같습니다.' }]
      : [];
  // 글자를 보여 주는 효과는 대사와 글꼴을 바꿀 수 있음 (장면 전체 전환은 글자가 없음)
  if (!e.scene)
    play.push(
      { key: 'dialog', uniform: '', label: '대사', kind: 'text', def: e.line ?? SAMPLE_LINE, help: '미리보기에 보여 줄 글입니다. 줄을 바꾸려면 Enter를 누릅니다.' },
      { key: 'font', uniform: '', label: '글꼴', kind: 'choice', def: DEFAULT_FONT, options: TEXT_FONTS, select: true, help: '미리보기 글꼴입니다. 고딕·명조는 이 컴퓨터에 깔린 글꼴로 보입니다. 렌파이에서는 스타일의 font로 정합니다.' },
    );
  return [{ label: '효과', params }, ...(play.length ? [{ label: '보기', params: play }] : [])];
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
      guide: Object.entries(guideFiles).find(([q]) => dirOf(q) === dir)?.[1],
    };
    const cv = Object.entries(canvasFiles).find(([q]) => dirOf(q) === dir)?.[1];
    if (cv) {
      const groups = cv.groups.map((g) => ({ label: g.label, params: g.params.map((q) => ({ ...q, uniform: '', help: e.help[q.key] })) }));
      return { ...base, groups, params: groups.flatMap((g) => g.params), glsl: '', fragment: '', canvas: cv } satisfies Effect;
    }
    const ui = Object.entries(uiFiles).find(([q]) => dirOf(q) === dir)?.[1];
    if (ui) {
      const groups = ui.groups.map((g) => ({ label: g.label, params: g.params.map((q) => ({ ...q, uniform: '', help: e.help[q.key] })) }));
      return { ...base, groups, params: groups.flatMap((g) => g.params), glsl: '', fragment: '', ui };
    }
    const tf = Object.entries(textFiles).find(([q]) => dirOf(q) === dir)?.[1];
    if (tf) {
      const fx = readEffectFile(tf);
      const groups = textParams(e, fx);
      return { ...base, groups, params: groups.flatMap((g) => g.params), glsl: tf, fragment: '', text: { fx, box: e.box ?? true, line: e.line, scene: e.scene } };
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
