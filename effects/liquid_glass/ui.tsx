// 리퀴드 글래스 패널: 뒤 화면을 두꺼운 유리처럼 굴절·흐림·색수차로 비추는 패널. 끌어서 옮길 수 있다.
// liquidglass(MIT, https://github.com/ybouane/liquidglass)의 생각(가장자리 굴절, 프레넬 빛, 색수차)을 따라 새로 쓴 셰이더다.
import { useEffect, useRef } from 'react';
import { sourceSize } from '../../src/source';
import { sampleBackground, sampleImage } from '../../src/sample';
import { color, num, STAGE_H, STAGE_W, type UiEffectDef, type UiProps } from '../../src/ui/kit';
import './style.css';

const VERT = `attribute vec2 a_pos;
void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }`;

const FRAG = `precision highp float;
uniform sampler2D u_tex;
uniform vec2 u_res;      // 무대 크기 (픽셀)
uniform vec4 u_rect;     // 패널 가운데 x, y와 반폭, 반높이 (픽셀, 왼쪽 위 기준)
uniform float u_radius;  // 모서리 둥글기
uniform float u_bezel;   // 굴절이 일어나는 가장자리 폭
uniform float u_refract; // 굴절 세기
uniform float u_blur;    // 흐림 (픽셀)
uniform float u_chroma;  // 색수차
uniform float u_shine;   // 가장자리 빛 (프레넬)
uniform vec3 u_tint;
uniform float u_tint_amount;

// 둥근 네모까지의 거리 (안쪽이 음수)
float box(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
vec3 tex(vec2 px) { return texture2D(u_tex, clamp(px / u_res, 0.0, 1.0)).rgb; }
// 흐리게 읽기: 둘레 8곳 + 가운데
vec3 blurred(vec2 px) {
    if (u_blur < 0.5) return tex(px);
    vec3 c = tex(px) * 2.0;
    for (int i = 0; i < 8; i++) {
        float a = float(i) * 0.785398;
        c += tex(px + vec2(cos(a), sin(a)) * u_blur);
        c += tex(px + vec2(cos(a + 0.39), sin(a + 0.39)) * u_blur * 0.5);
    }
    return c / 18.0;
}

void main() {
    vec2 px = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y);
    vec2 p = px - u_rect.xy;
    float r = min(u_radius, min(u_rect.z, u_rect.w));
    float d = box(p, u_rect.zw, r);
    vec3 bg = tex(px);
    if (d > 0.0) {
        // 패널 밖: 부드러운 그림자
        float sh = exp(-d / 18.0) * 0.28 * smoothstep(-20.0, 30.0, p.y + u_rect.w);
        gl_FragColor = vec4(bg * (1.0 - sh), 1.0);
        return;
    }
    // 가장자리 쪽을 가리키는 방향 (거리의 기울기)
    vec2 e = vec2(1.0, 0.0);
    vec2 n = normalize(vec2(box(p + e.xy, u_rect.zw, r) - box(p - e.xy, u_rect.zw, r),
                            box(p + e.yx, u_rect.zw, r) - box(p - e.yx, u_rect.zw, r)) + 1e-5);
    // 가장자리에서 0, 안쪽 bezel 너머로 1. 볼록한 유리 표면처럼 가장자리에서 가파르게 휜다
    float t = clamp(-d / max(u_bezel, 1.0), 0.0, 1.0);
    float h = 1.0 - t;
    float bend = (1.0 - sqrt(max(0.0, 1.0 - h * h))) * u_refract * u_bezel;
    vec2 off = n * bend;
    vec3 col;
    col.r = blurred(px + off * (1.0 + u_chroma)).r;
    col.g = blurred(px + off).g;
    col.b = blurred(px + off * (1.0 - u_chroma)).b;
    col = mix(col, u_tint, u_tint_amount);
    // 프레넬: 비스듬히 보는 가장자리일수록 빛을 더 반사. 왼쪽 위에서 빛이 온다고 봄
    float fres = pow(h, 3.0);
    float light = 0.55 + 0.45 * dot(n, normalize(vec2(-0.6, -1.0)));
    col += vec3(fres * u_shine * light);
    // 테두리 한 줄
    col += vec3(smoothstep(-1.5, 0.0, d) * 0.35 * u_shine);
    gl_FragColor = vec4(min(col, vec3(1.0)), 1.0);
}`;

function Glass({ values, demo, scene }: UiProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const pos = useRef({ x: 300, y: 270, drag: null as null | { dx: number; dy: number } });
  const vals = useRef(values);
  vals.current = values;
  const demoRef = useRef(demo);
  demoRef.current = demo;

  useEffect(() => {
    const c = canvas.current!;
    const gl = c.getContext('webgl', { antialias: false, premultipliedAlpha: false });
    if (!gl) return;
    const sh = (type: number, code: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, code);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('리퀴드 글래스 셰이더 오류: ' + gl.getShaderInfoLog(s));
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.bindAttribLocation(prog, 0, 'a_pos');
    gl.linkProgram(prog);
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const U = (n: string) => gl.getUniformLocation(prog, n);
    // 바탕 그림을 무대 크기로 맞춘 텍스처
    const src = scene === sampleImage() ? sampleBackground() : scene;
    const flat = document.createElement('canvas');
    flat.width = STAGE_W;
    flat.height = STAGE_H;
    const fctx = flat.getContext('2d')!;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const upload = () => {
      const [w, h] = sourceSize(src);
      const s = Math.max(STAGE_W / w, STAGE_H / h);
      fctx.drawImage(src, (STAGE_W - w * s) / 2, (STAGE_H - h * s) / 2, w * s, h * s);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, flat);
    };
    upload();
    const hex = (v: unknown) => [1, 3, 5].map((i) => parseInt(String(v).slice(i, i + 2), 16) / 255);
    let raf = 0;
    const t0 = performance.now();
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const v = vals.current;
      const P = pos.current;
      if (demoRef.current && !P.drag) {
        const t = (now - t0) / 1000;
        P.x = 480 + Math.sin(t * 0.7) * 300;
        P.y = 250 + Math.sin(t * 1.1) * 110;
      }
      const w = Number(v.width) / 2;
      const h = Number(v.height) / 2;
      if (src instanceof HTMLVideoElement) upload();
      gl.viewport(0, 0, STAGE_W, STAGE_H);
      gl.uniform2f(U('u_res'), STAGE_W, STAGE_H);
      gl.uniform4f(U('u_rect'), P.x, P.y, w, h);
      gl.uniform1f(U('u_radius'), Number(v.radius));
      gl.uniform1f(U('u_bezel'), Number(v.bezel));
      gl.uniform1f(U('u_refract'), Number(v.refract));
      gl.uniform1f(U('u_blur'), Number(v.blur));
      gl.uniform1f(U('u_chroma'), Number(v.chroma));
      gl.uniform1f(U('u_shine'), Number(v.shine));
      gl.uniform3fv(U('u_tint'), hex(v.tint));
      gl.uniform1f(U('u_tint_amount'), Number(v.tint_amount));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      const el = panel.current;
      if (el) {
        el.style.left = P.x - w + 'px';
        el.style.top = P.y - h + 'px';
        el.style.width = w * 2 + 'px';
        el.style.height = h * 2 + 'px';
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      gl.deleteTexture(tex);
      gl.deleteProgram(prog);
    };
  }, [scene]);
  // 컨텍스트는 부품이 사라질 때만 버림 (바탕 그림이 바뀔 때 버리면 같은 캔버스를 다시 못 씀)
  useEffect(() => {
    const c = canvas.current;
    return () => c?.getContext('webgl')?.getExtension('WEBGL_lose_context')?.loseContext();
  }, []);

  // 끌어서 옮기기 (무대가 줄어 보여도 무대 픽셀로 계산)
  const down = (e: React.PointerEvent) => {
    const el = e.currentTarget as HTMLElement;
    const k = el.parentElement!.getBoundingClientRect().width / STAGE_W;
    const b = el.parentElement!.getBoundingClientRect();
    const P = pos.current;
    P.drag = { dx: (e.clientX - b.left) / k - P.x, dy: (e.clientY - b.top) / k - P.y };
    el.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      P.x = (ev.clientX - b.left) / k - P.drag!.dx;
      P.y = (ev.clientY - b.top) / k - P.drag!.dy;
    };
    const up = () => {
      P.drag = null;
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
  };

  return (
    <>
      <canvas ref={canvas} width={STAGE_W} height={STAGE_H} className="lg-canvas" />
      <div ref={panel} className="lg-panel" onPointerDown={down} style={{ color: String(values.ink) }}>
        <div className="lg-title">환경 설정</div>
        <div className="lg-row">
          <span>배경 음악</span>
          <span className="lg-bar">
            <i style={{ width: '70%' }} />
          </span>
        </div>
        <div className="lg-row">
          <span>글자 속도</span>
          <span className="lg-bar">
            <i style={{ width: '45%' }} />
          </span>
        </div>
        <div className="lg-hint">끌어서 옮겨 보세요</div>
      </div>
    </>
  );
}

export default {
  groups: [
    { label: '유리', params: [num('refract', '굴절 세기', 0.9, 0, 3, 0.05), num('bezel', '휘는 가장자리 폭', 28, 2, 80, 1, 0), num('blur', '흐림', 4, 0, 16, 0.5, 1), num('chroma', '색수차', 0.25, 0, 1, 0.01), num('shine', '가장자리 빛', 0.5, 0, 1.5, 0.01)] },
    { label: '모양', params: [num('width', '가로', 340, 120, 700, 10, 0), num('height', '세로', 200, 80, 440, 10, 0), num('radius', '모서리 둥글기', 32, 0, 120, 1, 0), color('tint', '물드는 색', '#ffffff'), num('tint_amount', '물드는 정도', 0.12, 0, 0.8, 0.01), color('ink', '글자 색', '#ffffff')] },
  ],
  Component: Glass,
  scene: true, // 유리는 뒤 그림을 굴절시켜 보여 줘야 해서 바탕 그림이 필요
} satisfies UiEffectDef;
