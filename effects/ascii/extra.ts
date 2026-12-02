// ASCII 효과에 셰이더 값 말고 더 넣어 줄 것: 글자 칸 크기, 글자 수, 글자 그림(아틀라스).
// 렌파이에서는 pygaki의 screen_fx/engine/ascii.rpy(cell_size, _Atlas, extra)가 하는 일을 똑같이 옮겼다.
// 글꼴은 pygaki와 같은 Neo둥근모(neodgm.ttf, SIL OFL 1.1, 같은 폴더의 neodgm_OFL.txt).
import type { ShaderExtra } from '../../src/renderer';
import fontUrl from './neodgm.ttf?url';

const FAMILY = 'uf-neodgm';
let fontState: 'none' | 'loading' | 'ready' = 'none';
const cache = new Map<string, HTMLCanvasElement>();

function loadFont() {
  if (fontState !== 'none') return;
  fontState = 'loading';
  const face = new FontFace(FAMILY, `url(${fontUrl})`);
  face
    .load()
    .then((f) => {
      document.fonts.add(f);
      fontState = 'ready';
      cache.clear(); // 기본 글꼴로 그려 둔 글자 그림을 버리고 다시 그림
    })
    .catch(() => (fontState = 'ready'));
}

// (가로, 세로) 글자 칸 크기(픽셀). ascii.rpy cell_size와 같음
function cellSize(v: Record<string, unknown>): [number, number] {
  let h = Number(v.cell ?? 16);
  if (v.crisp ?? true) h = Math.max(8, Math.round(h / 8) * 8);
  else h = Math.max(4, Math.round(h));
  const w = Math.max(2, Math.round(h * Number(v.aspect ?? 0.5)));
  return [w, h];
}

// 글자들을 칸 하나에 하나씩 가로로 늘어놓은 그림. 크기가 정확히 (칸 가로 × 글자 수, 칸 세로)
function atlas(chars: string, w: number, h: number, smooth: boolean): HTMLCanvasElement {
  const key = `${chars}|${w}|${h}|${smooth}|${fontState}`;
  const hit = cache.get(key);
  if (hit) return hit;
  if (cache.size > 64) cache.clear();
  const list = [...chars];
  const c = document.createElement('canvas');
  c.width = w * list.length;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.font = `${h}px ${FAMILY}, monospace`;
  ctx.textBaseline = 'top';
  list.forEach((ch, i) => {
    if (ch === ' ') return;
    const tw = ctx.measureText(ch).width;
    ctx.fillText(ch, Math.floor(w * i + (w - tw) / 2), 0);
  });
  // 렌파이는 선명하게(16의 배수)일 때 글자를 계단 없이(antialias 끔) 그린다. 캔버스는 늘 부드럽게 그려서 반으로 끊음
  if (!smooth) {
    const img = ctx.getImageData(0, 0, c.width, c.height);
    for (let i = 3; i < img.data.length; i += 4) {
      const on = img.data[i] >= 128 ? 255 : 0;
      img.data[i - 3] = img.data[i - 2] = img.data[i - 1] = 255;
      img.data[i] = on;
    }
    ctx.putImageData(img, 0, 0);
  }
  cache.set(key, c);
  return c;
}

const extra: ShaderExtra = (values) => {
  loadFont();
  const [w, h] = cellSize(values);
  const chars = String(values.chars || ' ');
  const crisp = !!(values.crisp ?? true);
  const smooth = !(crisp && h % 16 === 0);
  return {
    uniforms: { u_ascii_cellsize: [w, h], u_ascii_count: [[...chars].length] },
    textures: { u_ascii_atlas: { image: atlas(chars, w, h, smooth), nearest: !smooth } },
  };
};
export default extra;
