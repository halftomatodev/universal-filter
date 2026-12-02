// 글자 효과(렌파이 텍스트 셰이더)와 그림 전환의 셰이더 파일 읽기와 합치기.
// pygaki 대본 편집기(pykaki/src/fx/textShaders.ts, TransitionCanvas.tsx)에서 옮겼다. 같은 저자, MIT.
// 합치는 방식은 렌파이 8.5 renpy/gl2/gl2shadercache.py와 renpy/text/shader.py를 따른다.
import engineSource from './text_effects.glsl?raw';

export interface ShaderEffect {
  name: string;
  label: string;
  cps: boolean; // 글자가 하나씩 나와야 보임
  slow: string | null; // 다 나온 뒤 더 기다릴 시간(글자 수)의 식
  slowtime: string | null; // 다 나온 뒤 더 기다릴 시간(초)의 식
  redraw: string | null; // 'always' 또는 u__ 이름
  outlines: [number, string, number, number][]; // 굵기, 색, x, y
  uniforms: [string, string][]; // u__이름, 기본값 (적힌 그대로)
  code: [string, string][]; // variables, vertex_N, fragment_N
  kind: 'effect' | 'transition';
  params: [string, number, number, string][]; // @param: u__이름, 최소, 최대, 한글 이름
  time: number; // 전환이 걸리는 초 (@time)
}

// 셰이더 파일 읽기 (showpy text_effects.rpy의 tfx_parse와 같은 규칙)
export function parseShaders(text: string, shared: Record<string, string[]>): ShaderEffect[] {
  const parts = shared;
  const effects: ShaderEffect[] = [];
  const raw: [string, string[]][][] = [];
  let cur: string[] | null = null;
  let eff: ShaderEffect | null = null;
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith('//')) continue; // 맨 앞의 // 줄은 설명
    const s = line.trim();
    if (!s.startsWith('@')) {
      if (cur) cur.push(line);
      continue;
    }
    const sp = s.indexOf(' ');
    const word = sp < 0 ? s.slice(1) : s.slice(1, sp);
    const rest = sp < 0 ? '' : s.slice(sp + 1).trim();
    if (word === 'part') {
      cur = parts[rest] = [];
      eff = null;
    } else if (word === 'effect' || word === 'transition') {
      const k = rest.indexOf(' ');
      eff = { name: k < 0 ? rest : rest.slice(0, k), label: k < 0 ? '' : rest.slice(k + 1).trim(), cps: false, slow: null, slowtime: null, redraw: null, outlines: [], uniforms: [], code: [], kind: word, params: [], time: 1 };
      effects.push(eff);
      raw.push([]);
      cur = null;
    } else if (!eff) throw new Error('셰이더 파일: @effect 밖의 줄 ' + s);
    else if (word === 'use') {
      if (!cur || !parts[rest]) throw new Error('셰이더 파일: ' + s);
      cur.push(...parts[rest]);
    } else if (word === 'cps') eff.cps = true;
    else if (word === 'slow') eff.slow = rest;
    else if (word === 'slowtime') eff.slowtime = rest;
    else if (word === 'redraw') eff.redraw = rest;
    else if (word === 'outline') {
      const [size, color, x, y] = rest.split(/\s+/);
      eff.outlines.push([Number(size), color, Number(x), Number(y)]);
    } else if (word === 'set') {
      const k = rest.indexOf(' ');
      eff.uniforms.push([rest.slice(0, k), rest.slice(k + 1).trim()]);
    } else if (word === 'param') {
      const w = rest.split(/\s+/);
      if (w.length < 3 || isNaN(Number(w[1])) || isNaN(Number(w[2]))) throw new Error('셰이더 파일: ' + s);
      eff.params.push([w[0], Number(w[1]), Number(w[2]), w.slice(3).join(' ') || w[0]]);
    } else if (word === 'time') eff.time = Number(rest) || 1;
    else if (word === 'variables' || word === 'fragment' || word.startsWith('vertex_') || word.startsWith('fragment_')) {
      cur = [];
      raw[raw.length - 1].push([word, cur]);
    } else throw new Error('셰이더 파일: 모르는 표시 ' + s);
  }
  effects.forEach((e, i) => (e.code = raw[i].map(([k, v]) => [k, expandRand(v.join('\n') + '\n')])));
  return effects;
}

// RAND(1.0) → 글자마다 다른 값(0~1)
const expandRand = (code: string) => code.replace(/RAND\(([^()]*)\)/g, 'fract(sin(a_text_index * 12.9898 + $1) * 43758.5453)');

// showpy 기본 글자 효과 파일의 공용 조각 (@part T, ROTATE). 효과 파일이 @use로 쓴다
const ENGINE_PARTS: Record<string, string[]> = {};
parseShaders(engineSource, ENGINE_PARTS);

// 효과 폴더의 textfx.glsl 하나 → 효과 하나
export function readEffectFile(text: string): ShaderEffect {
  const list = parseShaders(text, { ...ENGINE_PARTS });
  if (list.length !== 1) throw new Error('textfx.glsl에는 효과가 하나만 있어야 해요');
  return list[0];
}

// ── 렌파이 셰이더 조각 (renpy/gl2/gl2shadercache.py의 ShaderPart) ──

interface Variable {
  storage: string;
  type: string;
  name: string;
  line: string;
}
interface Part {
  name: string;
  vertex: [number, string, string][];
  fragment: [number, string, string][];
  vertexVars: Variable[];
  fragmentVars: Variable[];
  types: Record<string, string>;
  uniforms: string[];
}

function parseVariable(l: string): Variable {
  const line = l.trim().replace(/[; ]+$/, '');
  const w = line.split(/\s+/);
  if (w[0] === 'invariant') w.shift();
  const [storage, ...more] = w;
  let i = 0;
  if (['highp', 'mediump', 'lowp'].includes(more[0])) i++;
  return { storage, type: more[i], name: (more[i + 1] ?? '').replace(/\[.*$/, ''), line };
}

// u__x → u_<조각 이름>_x. l__, v__, a__도 같다
function substituteName(partName: string, s: string) {
  const name = partName.replace(/\./g, '_');
  return s.replace(/\b([uavl])__(\w+)/g, (_m, k, rest) => `${k}_${name}_${rest}`).replace(/\bu_(\w+)__(\w+)/g, 'u_$1_OP_$2');
}

function makePart(name: string, code: [string, string][]): Part {
  const p: Part = { name, vertex: [], fragment: [], vertexVars: [], fragmentVars: [], types: {}, uniforms: [] };
  const used = { vertex: new Set<string>(), fragment: new Set<string>() };
  let variables = '';
  for (const [k, v0] of code) {
    if (k === 'variables') {
      variables = v0;
      continue;
    }
    const [shader, priority] = k.split('_');
    const v = substituteName(name, v0);
    (shader === 'vertex' ? p.vertex : p.fragment).push([Number(priority), name, v]);
    for (const m of v.matchAll(/\b\w+\b/g)) used[shader as 'vertex' | 'fragment'].add(m[0]);
  }
  for (const l0 of substituteName(name, variables).split('\n')) {
    const l = l0.split('//')[0].trim();
    if (!l) continue;
    const v = parseVariable(l);
    p.types[v.name] = v.type;
    if (used.vertex.has(v.name)) p.vertexVars.push(v);
    if (used.fragment.has(v.name)) p.fragmentVars.push(v);
    if (v.storage === 'uniform') p.uniforms.push(v.name);
  }
  return p;
}

// 렌파이 기본 조각 (renpy/common/_shaders.rpym)
const PARTS = new Map<string, Part>();
PARTS.set(
  'renpy.geometry',
  makePart('renpy.geometry', [
    ['variables', 'uniform mat4 u_transform;\nattribute vec4 a_position;\n'],
    ['vertex_0', '\n    gl_Position = a_position;\n'],
    ['vertex_100', '\n    gl_Position = u_transform * gl_Position;\n'],
  ]),
);
PARTS.set(
  'renpy.texture',
  makePart('renpy.texture', [
    ['variables', 'uniform float u_lod_bias;\nuniform sampler2D tex0;\nattribute vec2 a_tex_coord;\nvarying vec2 v_tex_coord;\n'],
    ['vertex_200', '\n    v_tex_coord = a_tex_coord;\n'],
    ['fragment_200', '\n    gl_FragColor = texture2D(tex0, v_tex_coord.xy, u_lod_bias);\n'],
  ]),
);

// 글자 효과를 조각으로 올림. 조각 이름은 렌파이처럼 textshader.<이름>
export function registerTextShader(e: ShaderEffect) {
  const name = 'textshader.' + e.name;
  if (!PARTS.has(name)) PARTS.set(name, makePart(name, e.code));
  return name;
}

// 셰이더 코드 만들기 (gl2shadercache.py의 source). WebGL1은 조각 셰이더에 정밀도가 있어야 한다
function source(vars: Variable[], parts: [number, string, string][], fragment: boolean) {
  const out: string[] = [];
  if (fragment) out.push('precision highp float;\n');
  const seen = new Map<string, Variable>();
  for (const v of vars) seen.set(v.line, v);
  for (const v of [...seen.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) out.push(v.line + ';\n');
  out.push('\nvoid main() {\n');
  const sorted = [...parts].sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0) || (a[2] < b[2] ? -1 : a[2] > b[2] ? 1 : 0));
  for (const [, , text] of sorted) out.push(text);
  out.push('}\n');
  return out.join('');
}

export function shaderSource(partnames: string[]) {
  const names = [...new Set([...partnames, 'renpy.geometry'])].sort();
  const vv: Variable[] = [];
  const fv: Variable[] = [];
  const vp: [number, string, string][] = [];
  const fp: [number, string, string][] = [];
  for (const n of names) {
    const p = PARTS.get(n);
    if (!p) throw new Error(n + '는 모르는 셰이더 조각이에요');
    vv.push(...p.vertexVars);
    fv.push(...p.fragmentVars);
    vp.push(...p.vertex);
    fp.push(...p.fragment);
  }
  return { key: names.join('|'), vertex: source(vv, vp, false), fragment: source(fv, fp, true) };
}

// 색: 투명도를 곱한 vec4 (renpy.color.Color.premultiplied)
export function colorValue(s: string): number[] {
  let h = s.replace('#', '');
  if (h.length <= 4) h = [...h].map((c) => c + c).join('');
  const n = (i: number) => parseInt(h.slice(i, i + 2), 16) / 255;
  const a = h.length >= 8 ? n(6) : 1;
  return [n(0) * a, n(2) * a, n(4) * a, a];
}

// "u__pop * 2 + 3" 같은 @slow 식
export function evalSlow(expr: string, kw: Record<string, number>) {
  let total = 0;
  for (const term of expr.split('+')) {
    let v = 1;
    for (const f0 of term.split('*')) {
      const f = f0.trim();
      v *= f in kw ? Number(kw[f]) : Number(f);
    }
    total += v;
  }
  return total;
}

// ── 그림 전환 (showpy image_effects.rpy, pykaki TransitionCanvas.tsx) ──
// 앞 그림(tex0)과 새 그림(tex1)을 깔고 효과 코드에 l__uv, l__old, l__new, l__t, l__size를 넘긴다

// u__이름 → u_imgfx_<효과>_이름 (image_effects.rpy _rename과 같음)
const rename = (name: string, code: string) => code.replace(/\b([ul])__(\w+)/g, (_m, k, rest) => `${k}_imgfx_${name}_${rest}`);

export const TRANSITION_VERTEX = `attribute vec2 a_position;
varying vec2 v_tex_coord;
void main() {
    v_tex_coord = vec2(a_position.x * 0.5 + 0.5, 0.5 - a_position.y * 0.5);
    gl_Position = vec4(a_position, 0.0, 1.0);
}
`;
const VARIABLES = `precision highp float;
uniform sampler2D tex0;
uniform sampler2D tex1;
uniform float u_imgfx_t;
uniform vec2 u_imgfx_size;
varying vec2 v_tex_coord;
`;
const PRELUDE = `
    vec2 l__uv = v_tex_coord;
    vec4 l__old = texture2D(tex0, v_tex_coord);
    vec4 l__new = texture2D(tex1, v_tex_coord);
    float l__t = u_imgfx_t;
    vec2 l__size = u_imgfx_size;
`;

export function transitionSource(e: ShaderEffect) {
  const code = new Map(e.code);
  const frag = code.get('fragment') ?? code.get('fragment_300');
  if (!frag) throw new Error('@fragment가 없어요: ' + e.name);
  return VARIABLES + rename(e.name, code.get('variables') ?? '') + '\nvoid main() {\n' + rename(e.name, PRELUDE + frag) + '}\n';
}
