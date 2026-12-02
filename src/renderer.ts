// 렌파이 셰이더를 WebGL로 그린다. 렌파이가 늘 넣어 주는 값(tex0, u_time, u_model_size …)을 똑같이 넣어서
// 셰이더 코드를 고치지 않고 그대로 쓴다. (pygaki 대본 편집기의 ScreenFxCanvas와 같은 방식)
import type { Effect, Values } from './effects';
import { uniformValues } from './effects';

import type { Source } from './source';
import { sourceSize } from './source';
export type { Source };
export { sourceSize };

// 렌파이에서 파이썬이 셰이더에 더 넣어 주던 값과 그림 (pygaki 효과의 extra). effects/<id>/extra.ts가 내보낸다
export interface ShaderExtraOut {
  uniforms?: Record<string, number[]>;
  textures?: Record<string, { image: HTMLCanvasElement; nearest?: boolean }>;
}
export type ShaderExtra = (values: Values, modelSize: [number, number]) => ShaderExtraOut;

// 렌파이의 꼭짓점 셰이더와 같은 좌표: v_tex_coord는 왼쪽 위가 (0, 0)
// uf_flip: 효과를 겹칠 때 중간 결과(프레임버퍼)에는 위아래를 뒤집어 그린다. 그래야 다음 효과가 읽을 때 그림과 같은 방향
const VERTEX = `attribute vec2 a_position;
uniform float uf_flip;
varying vec2 v_tex_coord;
void main() {
    v_tex_coord = vec2(a_position.x * 0.5 + 0.5, 0.5 - a_position.y * 0.5);
    gl_Position = vec4(a_position.x, a_position.y * uf_flip, 0.0, 1.0);
}
`;

// 겹치기에 쓰는 효과 하나와 그 값
export interface Layer {
  effect: Effect;
  values: Values;
}

interface Program {
  prog: WebGLProgram;
  uniforms: { loc: WebGLUniformLocation; name: string; type: number }[];
  flip: WebGLUniformLocation | null;
}

// 효과를 겹칠 때 중간 결과를 담는 그림 (텍스처를 붙인 프레임버퍼)
interface Target {
  fb: WebGLFramebuffer;
  tex: WebGLTexture;
  w: number;
  h: number;
}


export class FxRenderer {
  gl: WebGLRenderingContext;
  programs = new Map<string, Program>();
  texture: WebGLTexture;
  uploaded: Source | null = null;
  // extra.ts가 준 그림을 올려 둔 텍스처 (uniform 이름별)
  extraTex = new Map<string, { tex: WebGLTexture; image: HTMLCanvasElement | null }>();
  // 효과를 겹칠 때 번갈아 쓰는 중간 그림 두 장 (A에 그리고 B가 읽고, 다음엔 바꿔서)
  targets: Target[] = [];

  constructor(public canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error('이 브라우저에서는 WebGL을 쓸 수 없어요');
    this.gl = gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.texture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  private program(e: Effect): Program {
    const hit = this.programs.get(e.id);
    if (hit) return hit;
    const gl = this.gl;
    const compile = (type: number, code: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, code);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`${e.name} 셰이더 오류: ${gl.getShaderInfoLog(s)}`);
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, e.fragment));
    gl.bindAttribLocation(prog, 0, 'a_position');
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(`${e.name} 셰이더 연결 오류: ${gl.getProgramInfoLog(prog)}`);
    const uniforms = [];
    for (let n = 0; n < gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS); n++) {
      const u = gl.getActiveUniform(prog, n)!;
      uniforms.push({ loc: gl.getUniformLocation(prog, u.name)!, name: u.name, type: u.type });
    }
    const p = { prog, uniforms, flip: gl.getUniformLocation(prog, 'uf_flip') };
    this.programs.set(e.id, p);
    return p;
  }

  // 그림을 텍스처로 올림. 영상은 프레임마다 다시 올림
  upload(src: Source) {
    if (this.uploaded === src && !(src instanceof HTMLVideoElement)) return;
    if (src instanceof HTMLVideoElement && src.readyState < 2) return;
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    this.uploaded = src;
  }

  // modelSize = 원본 그림 크기 (렌파이의 u_model_size). 캔버스가 더 작아도 효과의 모양은 같음
  draw(e: Effect, values: Values, time: number, modelSize: [number, number]) {
    this.drawLayers([{ effect: e, values }], time, modelSize);
  }

  // 효과 여러 개를 차례로 건다. 앞 효과의 결과가 다음 효과의 tex0(원본 그림)이 된다.
  // 중간 결과는 프레임버퍼 두 장에 번갈아 그리고(핑퐁), 마지막 효과만 화면 캔버스에 그린다
  drawLayers(layers: Layer[], time: number, modelSize: [number, number]) {
    const gl = this.gl;
    let input = this.texture;
    layers.forEach((l, i) => {
      const last = i === layers.length - 1;
      const t = last ? null : this.target(i % 2);
      gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null);
      this.pass(l.effect, l.values, time, modelSize, input, !last);
      if (t) input = t.tex;
    });
  }

  private target(n: number): Target {
    const gl = this.gl;
    const w = this.canvas.width;
    const h = this.canvas.height;
    let t = this.targets[n];
    if (!t) {
      const tex = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const fb = gl.createFramebuffer()!;
      t = this.targets[n] = { fb, tex, w: 0, h: 0 };
    }
    if (t.w !== w || t.h !== h) {
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
      t.w = w;
      t.h = h;
    }
    return t;
  }

  private pass(e: Effect, values: Values, time: number, modelSize: [number, number], input: WebGLTexture, flip: boolean) {
    const gl = this.gl;
    const p = this.program(e);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.BLEND);
    gl.useProgram(p.prog);
    gl.uniform1f(p.flip, flip ? -1 : 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, input);
    const vals = uniformValues(e, values, modelSize);
    const extra = e.extra?.(values, modelSize);
    for (const [k, a] of Object.entries(extra?.uniforms ?? {})) vals.set(k, a);
    const drawable: [number, number] = [this.canvas.width, this.canvas.height];
    // 렌파이가 늘 넣어 주는 값들
    const std: Record<string, number[]> = {
      u_time: [time],
      u_model_size: modelSize,
      u_drawable_size: drawable,
      u_virtual_size: modelSize,
      u_lod_bias: [0],
      u_sfx_base: [1],
      u_sfx_text: [0],
      u_random: [0.31, 0.72, 0.18, 0.55],
      u_viewport: [0, 0, drawable[0], drawable[1]],
    };
    for (const u of p.uniforms) {
      if (u.type === gl.SAMPLER_2D) {
        const t = extra?.textures?.[u.name];
        if (t) {
          // 0번은 원본 그림. 추가 그림은 1번부터
          const unit = 1 + Object.keys(extra!.textures!).indexOf(u.name);
          this.bindExtra(u.name, t.image, !!t.nearest, unit);
          gl.uniform1i(u.loc, unit);
        } else gl.uniform1i(u.loc, 0);
        continue;
      }
      let a = vals.get(u.name) ?? std[u.name];
      if (!a) continue;
      if (u.type === gl.FLOAT) gl.uniform1f(u.loc, a[0]);
      else if (u.type === gl.FLOAT_VEC2 && a.length >= 2) gl.uniform2fv(u.loc, a.slice(0, 2));
      else if (u.type === gl.FLOAT_VEC3 && a.length >= 3) gl.uniform3fv(u.loc, a.slice(0, 3));
      else if (u.type === gl.FLOAT_VEC4) {
        if (a.length === 3) a = [...a, 1];
        if (a.length >= 4) gl.uniform4fv(u.loc, a.slice(0, 4));
      } else if (u.type === gl.INT || u.type === gl.BOOL) gl.uniform1i(u.loc, a[0]);
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  private bindExtra(name: string, image: HTMLCanvasElement, nearest: boolean, unit: number) {
    const gl = this.gl;
    let t = this.extraTex.get(name);
    if (!t) this.extraTex.set(name, (t = { tex: gl.createTexture()!, image: null }));
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    if (t.image !== image) {
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      t.image = image;
    }
    const f = nearest ? gl.NEAREST : gl.LINEAR;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    gl.activeTexture(gl.TEXTURE0);
  }

  dispose() {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}

// 갤러리 카드들이 같이 쓰는 렌더러 하나 (브라우저가 WebGL을 16개쯤까지만 허락해서, 카드마다 만들지 않음)
let shared: FxRenderer | null = null;
export function sharedRenderer(): FxRenderer {
  shared ??= new FxRenderer(document.createElement('canvas'));
  return shared;
}
