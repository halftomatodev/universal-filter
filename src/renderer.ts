// 렌파이 셰이더를 WebGL로 그린다. 렌파이가 늘 넣어 주는 값(tex0, u_time, u_model_size …)을 똑같이 넣어서
// 셰이더 코드를 고치지 않고 그대로 쓴다. (pygaki 대본 편집기의 ScreenFxCanvas와 같은 방식)
import type { Effect, Values } from './effects';
import { uniformValues } from './effects';

export type Source = HTMLImageElement | HTMLCanvasElement | HTMLVideoElement;

// 렌파이의 꼭짓점 셰이더와 같은 좌표: v_tex_coord는 왼쪽 위가 (0, 0)
const VERTEX = `attribute vec2 a_position;
varying vec2 v_tex_coord;
void main() {
    v_tex_coord = vec2(a_position.x * 0.5 + 0.5, 0.5 - a_position.y * 0.5);
    gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

interface Program {
  prog: WebGLProgram;
  uniforms: { loc: WebGLUniformLocation; name: string; type: number }[];
}

export function sourceSize(s: Source): [number, number] {
  if (s instanceof HTMLVideoElement) return [s.videoWidth || 1, s.videoHeight || 1];
  if (s instanceof HTMLImageElement) return [s.naturalWidth || 1, s.naturalHeight || 1];
  return [s.width || 1, s.height || 1];
}

export class FxRenderer {
  gl: WebGLRenderingContext;
  programs = new Map<string, Program>();
  texture: WebGLTexture;
  uploaded: Source | null = null;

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
    const p = { prog, uniforms };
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
    const gl = this.gl;
    const p = this.program(e);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.BLEND);
    gl.useProgram(p.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    const vals = uniformValues(e, values, modelSize);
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
        gl.uniform1i(u.loc, 0);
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
