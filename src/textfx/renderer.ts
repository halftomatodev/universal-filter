// 텍스트 이펙트 미리보기: 장면(배경 + 대사창)에 렌파이 글자 효과나 그림 전환을 걸어 되풀이해 보여 준다.
// 글자 효과는 pygaki 대본 편집기(pykaki/src/fx/FxCanvas.tsx)처럼 글자를 그림으로 만들고, 글자마다 조각(줄 높이 × 글자 폭)을
// 나눠 렌파이와 같은 값(a_text_*, u_text_*, res0 …)을 넘긴다. 그림 전환은 대사창 상자(이름·글 포함)가 나타나는 데 건다.
// FxRenderer와 같은 모양(canvas, upload, draw, dispose)이라 갤러리와 작업실이 똑같이 부른다.
import type { Effect, Values } from '../effects';
import { textFont } from './fonts';
import { sampleBackground, sampleImage, sampleNight, SAMPLE_LINE, SAMPLE_NAME } from '../sample';
import type { Source } from '../renderer';
import { colorValue, evalSlow, registerTextShader, shaderSource, transitionSource, TRANSITION_VERTEX, type ShaderEffect } from './shaders';

// 조각 꼭짓점 하나에 넣는 값 (renpy/gl2/gl2mesh.pyx의 TEXT_LAYOUT + 위치)
const ATTRS: [string, number][] = [
  ['a_position', 4], ['a_tex_coord', 2], ['a_text_center', 2], ['a_text_time', 1], ['a_text_min_time', 1], ['a_text_max_time', 1],
  ['a_text_index', 1], ['a_text_pos_rect', 4], ['a_text_ascent', 1], ['a_text_descent', 1], ['a_text_pseudo_glyph', 1],
];
const STRIDE = ATTRS.reduce((n, [, k]) => n + k, 0);
const LOD_BIAS = -0.6; // 렌파이 config.gl_lod_bias
const HOLD = 1.6; // 다 나온 뒤 멈춰 보여 주는 초
const GAP = 0.5; // 되풀이 사이에 비워 두는 초

export interface TextFxDef {
  fx: ShaderEffect;
  box: boolean; // 대사창 상자를 그림 (말풍선처럼 스스로 바탕을 그리는 효과는 끔)
  line?: string; // 보여 줄 대사 (없으면 샘플 대사)
  scene?: boolean; // 그림 전환: 대사창 대신 장면 전체를 지금 그림 → 밤 장면으로
}

type Uniform = number | number[];

interface Glyph { ch: string; x: number; w: number }
interface Line { top: number; bottom: number; base: number; glyphs: Glyph[] }
interface Layout { w: number; h: number; lines: Line[]; ascent: number; descent: number; font: string; color: string }

// 대사 글자 자리 (줄 바꿈 포함). 단위는 장면 픽셀
function layoutText(text: string, font: string, color: string, maxW: number): Layout {
  const ctx = document.createElement('canvas').getContext('2d')!;
  ctx.font = font;
  const m = ctx.measureText('가M');
  const ascent = m.fontBoundingBoxAscent ?? m.actualBoundingBoxAscent;
  const descent = m.fontBoundingBoxDescent ?? m.actualBoundingBoxDescent;
  const lh = ascent + descent;
  const rows: string[] = [];
  for (const para of text.split(/\r?\n/)) {
    let row = '';
    for (const word of para.split(/(?<= )/)) {
      if (row && ctx.measureText(row + word).width > maxW) (rows.push(row), (row = ''));
      row += word;
    }
    rows.push(row);
  }
  const lines: Line[] = rows.map((r, k) => {
    const chars = [...r.replace(/ $/, '')];
    const glyphs = chars.map((ch, i) => {
      const x = ctx.measureText(chars.slice(0, i).join('')).width;
      return { ch, x, w: ctx.measureText(chars.slice(0, i + 1).join('')).width - x };
    });
    return { top: k * lh, bottom: (k + 1) * lh, base: k * lh + ascent, glyphs };
  });
  const w = Math.ceil(Math.max(1, ...lines.map((l) => (l.glyphs.length ? l.glyphs[l.glyphs.length - 1].x + l.glyphs[l.glyphs.length - 1].w : 1))));
  return { w, h: Math.ceil(lines.length * lh), lines, ascent, descent, font, color };
}

// 글자를 그림으로. outline이 있으면 외곽선 겹 (그 색으로, 굵기만큼 두껍게)
function paint(l: Layout, color: string | null, outline: number) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, l.w);
  c.height = Math.max(1, l.h);
  const ctx = c.getContext('2d')!;
  ctx.font = l.font;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color ?? l.color;
  for (const line of l.lines)
    for (const g of line.glyphs) {
      if (!g.ch.trim()) continue;
      if (outline > 0) {
        ctx.lineJoin = 'round';
        ctx.lineWidth = outline * 2;
        ctx.strokeStyle = color ?? l.color;
        ctx.strokeText(g.ch, g.x, line.base);
      }
      ctx.fillText(g.ch, g.x, line.base);
    }
  return c;
}

// 조각 만들기 (renpy/text/text.py create_mesh_displayable + gl2mesh2.pyx add_glyph). 글자 i는 i/cps초에 나옴
function buildMesh(l: Layout, cps: number) {
  const quads: number[][] = [];
  const tw = l.w;
  const th = l.h;
  const dur = cps > 0 ? 1 / cps : 0;
  let index = 0;
  let lastIndex = 0;
  let lastTime = 0;
  const glyph = (cx: number, cy: number, idx: number, left: number, top: number, right: number, bottom: number, lt: number, rt: number, asc: number, desc: number, pseudo: number) => {
    if (right <= left) return;
    const mint = Math.min(lt, rt);
    const maxt = Math.max(lt, rt);
    const v = (x: number, y: number, time: number) => [x, y, 0, 1, x / tw, y / th, cx, cy, time, mint, maxt, idx, left, top, right - left, bottom - top, asc, desc, pseudo];
    quads.push([...v(left, bottom, lt), ...v(right, bottom, rt), ...v(right, top, rt), ...v(left, top, lt)]);
  };
  for (const line of l.lines) {
    if (!line.glyphs.length) continue;
    let right = line.glyphs[0].x;
    if (right > 0) glyph(right / 2, line.base, lastIndex, 0, line.top, right, line.bottom, lastTime, lastTime, line.base - line.top, line.bottom - line.base, 1);
    for (const g of line.glyphs) {
      const left = right;
      right = Math.min(tw, Math.max(left, g.x + g.w));
      const min = index * dur;
      const end = min + dur;
      glyph(g.x + g.w / 2, line.base, index, left, line.top, right, line.bottom, min, end, l.ascent, l.descent, 0);
      lastTime = end;
      lastIndex = index++;
    }
    if (right < tw) glyph(right + (tw - right) / 2, line.base, lastIndex, right, line.top, tw, line.bottom, lastTime, lastTime, line.base - line.top, line.bottom - line.base, 1);
  }
  const data = new Float32Array(quads.length * 4 * STRIDE);
  quads.forEach((q, n) => data.set(q, n * 4 * STRIDE));
  const idx = new Uint16Array(quads.length * 6);
  for (let n = 0; n < quads.length; n++) idx.set([n * 4, n * 4 + 1, n * 4 + 2, n * 4, n * 4 + 2, n * 4 + 3], n * 6);
  return { data, idx, count: quads.length * 6, glyphs: index, lastEnd: lastTime };
}

interface Program { prog: WebGLProgram; attrs: [number, number, number][]; uniforms: { loc: WebGLUniformLocation; name: string; type: number }[] }

// 효과 값(짧은 이름) → 셰이더 uniform. @set 기본값 위에 고친 값을 덮음
export function fxUniforms(def: TextFxDef, values: Values): { uniforms: Map<string, Uniform>; kw: Record<string, number> } {
  const { fx } = def;
  const prefix = fx.kind === 'effect' ? `u_textshader_${fx.name}_` : `u_imgfx_${fx.name}_`;
  const uniforms = new Map<string, Uniform>();
  const kw: Record<string, number> = {};
  for (const [key, d] of fx.uniforms) {
    const short = key.replace(/^u__/, '');
    const v = values[short] ?? d;
    const s = String(v).trim();
    const val = s.startsWith('#') ? colorValue(s) : s.replace(/^\(|\)$/g, '').split(',').map(Number);
    const one = val.length === 1 ? val[0] : val;
    uniforms.set(prefix + short, one);
    if (typeof one === 'number') kw[key] = one;
  }
  return { uniforms, kw };
}

const blank = (() => {
  let c: HTMLCanvasElement | null = null;
  return () => {
    if (!c) ((c = document.createElement('canvas')), (c.width = c.height = 1));
    return c;
  };
})();

export class TextFxRenderer {
  ctx: CanvasRenderingContext2D;
  glCanvas = document.createElement('canvas');
  gl: WebGLRenderingContext;
  programs = new Map<string, Program>();
  vbo: WebGLBuffer;
  ibo: WebGLBuffer;
  quad: WebGLBuffer;
  tex: WebGLTexture[] = [];
  src: Source | null = null;
  // 글자 그림과 조각은 글·크기·효과가 같으면 다시 만들지 않음
  built = '';
  mesh: ReturnType<typeof buildMesh> | null = null;
  layout: Layout | null = null;
  layer: HTMLCanvasElement | null = null; // 그림 전환에 쓰는 대사창 겹

  constructor(public canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    const gl = this.glCanvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
    if (!ctx || !gl) throw new Error('이 브라우저에서는 WebGL을 쓸 수 없어요');
    this.ctx = ctx;
    this.gl = gl;
    this.vbo = gl.createBuffer()!;
    this.ibo = gl.createBuffer()!;
    this.quad = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  }

  upload(src: Source) {
    this.src = src;
  }

  private compile(key: string, vertex: string, fragment: string, attrs: [string, number][]): Program {
    const had = this.programs.get(key);
    if (had) return had;
    const gl = this.gl;
    const sh = (type: number, code: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, code);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('셰이더 오류: ' + gl.getShaderInfoLog(s));
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, vertex));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fragment));
    if (attrs.length === 1) gl.bindAttribLocation(prog, 0, attrs[0][0]);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('셰이더 연결 오류: ' + gl.getProgramInfoLog(prog));
    const list: [number, number, number][] = [];
    let off = 0;
    for (const [name, size] of attrs) {
      const loc = gl.getAttribLocation(prog, name);
      if (loc >= 0) list.push([loc, size, off]);
      off += size;
    }
    const uniforms: Program['uniforms'] = [];
    for (let n = 0; n < gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS); n++) {
      const u = gl.getActiveUniform(prog, n)!;
      uniforms.push({ loc: gl.getUniformLocation(prog, u.name)!, name: u.name, type: u.type });
    }
    const p = { prog, attrs: list, uniforms };
    this.programs.set(key, p);
    return p;
  }

  private setTextures(list: HTMLCanvasElement[]) {
    const gl = this.gl;
    for (const t of this.tex) gl.deleteTexture(t);
    this.tex = list.map((c) => {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    });
  }

  private setUniforms(p: Program, values: Map<string, Uniform>, samplers: Record<string, number>) {
    const gl = this.gl;
    for (const u of p.uniforms) {
      if (u.type === gl.SAMPLER_2D) {
        gl.uniform1i(u.loc, samplers[u.name] ?? 0);
        continue;
      }
      const v = values.get(u.name);
      if (v === undefined) continue;
      const a = typeof v === 'number' ? [v] : v;
      if (u.type === gl.FLOAT) gl.uniform1f(u.loc, a[0]);
      else if (u.type === gl.FLOAT_VEC2) gl.uniform2fv(u.loc, a.slice(0, 2));
      else if (u.type === gl.FLOAT_VEC3) gl.uniform3fv(u.loc, a.slice(0, 3));
      else if (u.type === gl.FLOAT_VEC4) gl.uniform4fv(u.loc, a.length === 3 ? [...a, 1] : a.slice(0, 4));
      else if (u.type === gl.FLOAT_MAT4) gl.uniformMatrix4fv(u.loc, false, a);
      else if (u.type === gl.INT || u.type === gl.BOOL) gl.uniform1i(u.loc, a[0]);
    }
  }

  // size = 장면 크기 (그림 크기). 캔버스가 더 작으면 줄여 그림
  draw(e: Effect, values: Values, time: number, size: [number, number]) {
    const def = e.text;
    const src = this.src;
    if (!def || !src) return;
    if (src instanceof HTMLVideoElement && src.readyState < 2) return;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const ctx = this.ctx;
    const k = W / size[0]; // 장면 픽셀 → 캔버스 픽셀

    // 장면 자리 (샘플 960×540 기준을 그림 크기에 맞춤)
    const u = Math.min(size[0] / 960, size[1] / 540) * k;
    const box = { x: (60 / 960) * W, y: H - 140 * u, w: (840 / 960) * W, h: 120 * u };
    // 샘플이면 흰 바탕에 글자만 (글자에 집중). 내 그림이면 그 위에 대사창. 장면 전체 전환은 늘 장면
    const plain = isPlainText(e, src);
    const { family, ready } = textFont(values.font);
    const fontPx = Math.max(8, Math.round((plain && e.text?.fx.kind === 'effect' ? 40 : 24) * u));
    const font = `${fontPx}px ${family}`;

    // 1) 배경: 샘플이면 흰 바탕(장면 전체 전환은 대사창 없는 그림)
    const bg = src === sampleImage() ? sampleBackground() : src;
    ctx.clearRect(0, 0, W, H);
    if (plain) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, W, H);
    } else ctx.drawImage(bg, 0, 0, W, H);

    const line = typeof values.dialog === 'string' ? values.dialog : def.line ?? SAMPLE_LINE;
    const look = `${line}|${family}|${ready}|${plain}`;
    const fx = def.fx;
    const { uniforms, kw } = fxUniforms(def, values);
    const gl = this.gl;
    if (this.glCanvas.width !== W || this.glCanvas.height !== H) ((this.glCanvas.width = W), (this.glCanvas.height = H));
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    if (fx.kind === 'transition') {
      // 2) 그림 전환: 비어 있던 자리에 대사창(상자 + 이름 + 글)이 나타남
      //    scene이면 장면 전체: 지금 그림 → 밤 장면 (영상은 매 프레임 다시 올림)
      const key = `t|${e.id}|${W}x${H}|${look}`;
      if (this.built !== key || (def.scene && src instanceof HTMLVideoElement)) {
        const layer = document.createElement('canvas');
        layer.width = W;
        layer.height = H;
        const g = layer.getContext('2d')!;
        if (def.scene) {
          g.drawImage(bg, 0, 0, W, H);
          const next = document.createElement('canvas');
          next.width = W;
          next.height = H;
          next.getContext('2d')!.drawImage(sampleNight(), 0, 0, W, H);
          this.setTextures([layer, next]);
        } else {
          drawBox(g, box, u, font, line);
          this.setTextures([blank(), layer]);
        }
        this.layer = layer;
        this.built = key;
      }
      const dur = Math.max(0.05, Number(values.time ?? fx.time));
      const period = GAP + dur + HOLD;
      const phase = time % period;
      const t = Math.min(1, Math.max(0, (phase - GAP) / dur));
      const p = this.compile('transition|' + fx.name, TRANSITION_VERTEX, transitionSource(fx), [['a_position', 2]]);
      gl.useProgram(p.prog);
      gl.disable(gl.BLEND);
      for (let i = 1; i < 16; i++) gl.disableVertexAttribArray(i);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      for (const slot of [0, 1]) {
        gl.activeTexture(gl.TEXTURE0 + slot);
        gl.bindTexture(gl.TEXTURE_2D, this.tex[slot]);
      }
      gl.activeTexture(gl.TEXTURE0);
      uniforms.set('u_imgfx_t', phase < GAP ? 0 : t);
      uniforms.set('u_imgfx_size', [W / k, H / k]);
      this.setUniforms(p, uniforms, { tex0: 0, tex1: 1 });
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      ctx.drawImage(this.glCanvas, 0, 0);
      return;
    }

    // 2) 글자 효과: 대사창을 깔고 그 위에 글자를 셰이더로
    if (def.box && !plain) drawBox(ctx, box, u, font, null);
    const cps = Math.max(1, Number(values.cps ?? 30));
    const boxed = def.box && !plain;
    const maxW = plain ? W * 0.8 : boxed ? box.w - 60 * u : W * 0.26;
    const key = `e|${e.id}|${W}x${H}|${look}|${cps}`;
    if (this.built !== key) {
      const layout = layoutText(line, font, plain ? '#1f1d2b' : '#ffffff', maxW);
      this.layout = layout;
      this.mesh = buildMesh(layout, cps);
      this.setTextures([...fx.outlines.map(([w, color]) => paint(layout, cssColor(color), w * u)), paint(layout, null, 0)]);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
      gl.bufferData(gl.ARRAY_BUFFER, this.mesh.data, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, this.mesh.idx, gl.STATIC_DRAW);
      this.built = key;
    }
    const layout = this.layout!;
    const mesh = this.mesh!;
    const slowDur = 1 / cps;
    const maxTime = mesh.lastEnd + (fx.slow ? evalSlow(fx.slow, kw) : 0) * slowDur + (fx.slowtime ? evalSlow(fx.slowtime, kw) : 0);
    const period = GAP + maxTime + HOLD;
    const phase = time % period;
    const elapsed = Math.max(0, phase - GAP);
    const slow = Math.min(elapsed, maxTime);
    if (phase < GAP && fx.cps) {
      ctx.drawImage(this.glCanvas, 0, 0);
      return;
    }
    // 글 자리: 흰 바탕이면 가운데, 상자가 있으면 이름 아래, 없으면 인물 머리 오른쪽 위
    const ox = plain ? (W - layout.w) / 2 : boxed ? box.x + 30 * u : W * 0.6;
    const oy = plain ? (H - layout.h) / 2 : boxed ? box.y + 84 * u - layout.ascent : H * 0.14;
    const code = shaderSource(['renpy.texture', registerTextShader(fx)]);
    const p = this.compile(code.key, code.vertex, code.fragment, ATTRS);
    gl.useProgram(p.prog);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
    for (let i = 0; i < 16; i++) gl.disableVertexAttribArray(i);
    for (const [loc, sz, off] of p.attrs) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, sz, gl.FLOAT, false, STRIDE * 4, off * 4);
    }
    const outlines = fx.outlines;
    const maxDepth = outlines.length;
    const layers = [...outlines.map((o, n) => ({ o, n })), { o: null as (typeof outlines)[number] | null, n: outlines.length }];
    for (const { o, n } of layers) {
      const xo = (o?.[2] ?? 0) * u;
      const yo = (o?.[3] ?? 0) * u;
      const tx = (2 * (ox + xo)) / W - 1;
      const ty = 1 - (2 * (oy + yo)) / H;
      const vals = new Map<string, Uniform>([
        ['u_transform', [2 / W, 0, 0, 0, 0, -2 / H, 0, 0, 0, 0, 1, 0, tx, ty, 0, 1]],
        ['u_lod_bias', LOD_BIAS],
        ['res0', [layout.w, layout.h]],
        ['u_time', time],
        ['u_random', [0.31, 0.72, 0.18, 0.55]],
        ['u_drawable_size', [W, H]],
        ['u_text_slow_time', slow],
        ['u_text_time', elapsed],
        ['u_text_slow_duration', slowDur],
        ['u_text_depth', maxDepth - n],
        ['u_text_max_depth', maxDepth],
        ['u_text_outline', o?.[0] ?? 0],
        ['u_text_offset', [o?.[2] ?? 0, o?.[3] ?? 0]],
        ['u_text_main', o ? 0 : 1],
        ['u_text_to_virtual', 1 / u],
        ['u_text_to_drawable', u],
        ...uniforms,
      ]);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.tex[n]);
      this.setUniforms(p, vals, {});
      gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
    }
    ctx.drawImage(this.glCanvas, 0, 0);
  }

  dispose() {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}

// 대사창 상자와 이름. line이 있으면 대사도 그냥 글자로 그림 (그림 전환의 새 그림)
function drawBox(g: CanvasRenderingContext2D, b: { x: number; y: number; w: number; h: number }, u: number, font: string, line: string | null) {
  g.fillStyle = 'rgba(20,14,36,0.82)';
  g.beginPath();
  g.roundRect(b.x, b.y, b.w, b.h, 14 * u);
  g.fill();
  g.strokeStyle = 'rgba(255,220,180,0.7)';
  g.lineWidth = 2 * u;
  g.stroke();
  g.fillStyle = '#ffcf8a';
  g.font = `bold ${font}`;
  g.textBaseline = 'alphabetic';
  g.fillText(SAMPLE_NAME, b.x + 30 * u, b.y + 40 * u);
  if (line) {
    g.fillStyle = '#ffffff';
    g.font = font;
    g.fillText(line.replace(/\s*\n\s*/g, ' '), b.x + 30 * u, b.y + 84 * u);
  }
}

// "#2a4cff" 같은 렌파이 색을 캔버스 색으로
function cssColor(c: string) {
  const [r, g, b, a] = colorValue(c);
  return a > 0 ? `rgba(${(r / a) * 255}, ${(g / a) * 255}, ${(b / a) * 255}, ${a})` : 'transparent';
}

// 샘플 그림이면 흰 바탕에 글자만 그림 (장면 전체 전환은 빼고)
export function isPlainText(e: Effect, src: unknown) {
  return !!e.text && !e.text.scene && src === sampleImage();
}

let shared: TextFxRenderer | null = null;
export function sharedTextFx(): TextFxRenderer {
  shared ??= new TextFxRenderer(document.createElement('canvas'));
  return shared;
}
