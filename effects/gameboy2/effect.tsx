// 게임보이 필터 2: 사용자가 만든 "GB 카메라 필터" 페이지를 옮긴 것.
// 셰이더가 아니라 CPU로 픽셀을 하나씩 계산한다 (플로이드-스타인버그 디더링은 앞 픽셀 결과가 필요해서 셰이더로 못 함).
import { useState } from 'react';
import type { CanvasEffectDef, ExtrasProps } from '../../src/canvasFx';
import type { Values } from '../../src/effects';
import type { Source } from '../../src/renderer';

type Pal = string[] | null; // null = 풀컬러 (15비트)

const DMG: Record<string, Pal> = {
  '클래식 그린': ['#9bbc0f', '#8bac0f', '#306230', '#0f380f'],
  '밝은 그린': ['#e0f8d0', '#88c070', '#346856', '#081820'],
  '포켓 그레이': ['#c4cfa1', '#8b956d', '#4d533c', '#1f1f1f'],
  흑백: ['#ffffff', '#aaaaaa', '#555555', '#000000'],
};
const GBC: Record<string, Pal> = {
  '주황·갈색': ['#ffffff', '#ffad63', '#843100', '#000000'],
  '분홍·적갈색': ['#ffffff', '#ff8484', '#943a3a', '#000000'],
  '베이지·황토': ['#ffe6c5', '#ce9c84', '#846b29', '#5a3108'],
  '청록·파랑': ['#ffffff', '#65a49b', '#0000ff', '#000000'],
  '연보라·남보라': ['#ffffff', '#8b8cde', '#52528c', '#000000'],
  회색: ['#ffffff', '#a5a5a5', '#525252', '#000000'],
  '연노랑·분홍·연보라': ['#ffffa5', '#ff9494', '#9494ff', '#000000'],
  '노랑·빨강': ['#ffffff', '#ffff00', '#ff0000', '#000000'],
  '노랑·갈색': ['#ffffff', '#ffff00', '#7b4a00', '#000000'],
  '연두·주황': ['#ffffff', '#52ff00', '#ff4200', '#000000'],
  '연두·파랑': ['#ffffff', '#7bff31', '#0063c5', '#000000'],
  '검정·청록·노랑·흰색': ['#000000', '#008484', '#ffde00', '#ffffff'],
  '풀컬러 (15비트)': null,
};
const CUSTOM = '직접 입력';
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

// 내가 저장한 팔레트 (이 브라우저에만 저장)
interface Saved {
  name: string;
  cols: string[];
}
const KEY = 'gbcam-pals';
const isHex = (c: unknown) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
function loadSaved(): Saved[] {
  try {
    const a = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(a) ? a.filter((p) => p && typeof p.name === 'string' && Array.isArray(p.cols) && p.cols.length === 4 && p.cols.every(isHex)) : [];
  } catch {
    return [];
  }
}
function storeSaved(s: Saved[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* 저장소를 못 쓰면 이번 방문에서만 기억 */
  }
}

const setOf = (mode: unknown) => (mode === 'gbc' ? GBC : DMG);
const colsOf = (v: Values) => [0, 1, 2, 3].map((i) => String(v['c' + i]));

// 지금 고른 팔레트의 색. null이면 풀컬러
function paletteOf(v: Values): Pal {
  const name = String(v.palette);
  if (name === CUSTOM) return colsOf(v);
  if (name.startsWith('★ ')) return loadSaved().find((p) => '★ ' + p.name === name)?.cols ?? colsOf(v);
  const set = setOf(v.mode);
  return name in set ? set[name] : Object.values(set)[0];
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const hexRgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
function hsl(h: number, s: number, l: number) {
  s /= 100;
  l /= 100;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return '#' + [f(0), f(8), f(4)].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
}

function sharpen(a: Float32Array, amt: number, W: number, H: number) {
  if (!amt) return a;
  const o = new Float32Array(a.length);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const c = a[i];
      const n = (a[y > 0 ? i - W : i] + a[y < H - 1 ? i + W : i] + a[x > 0 ? i - 1 : i] + a[x < W - 1 ? i + 1 : i]) / 4;
      o[i] = c + amt * (c - n);
    }
  return o;
}

// v: 0..levels 사이 실수 → 정수 단계
function quant(v: Float32Array, levels: number, algo: string, W: number, H: number) {
  const out = new Uint8Array(v.length);
  if (algo === 'fs') {
    const e = Float32Array.from(v);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const old = e[i];
        const nw = clamp(Math.round(old), 0, levels);
        const er = old - nw;
        out[i] = nw;
        if (x < W - 1) e[i + 1] += (er * 7) / 16;
        if (y < H - 1) {
          if (x > 0) e[i + W - 1] += (er * 3) / 16;
          e[i + W] += (er * 5) / 16;
          if (x < W - 1) e[i + W + 1] += er / 16;
        }
      }
  } else
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        out[i] = algo === 'bayer' ? clamp(Math.floor(v[i] + (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16), 0, levels) : clamp(Math.round(v[i]), 0, levels);
      }
  return out;
}

const off = document.createElement('canvas');
const octx = off.getContext('2d', { willReadFrequently: true })!;
const sizeOf = (s: Source): [number, number] =>
  s instanceof HTMLVideoElement ? [s.videoWidth, s.videoHeight] : s instanceof HTMLImageElement ? [s.naturalWidth, s.naturalHeight] : [s.width, s.height];

function render(source: Source, v: Values) {
  const W = Number(v.res) || 160;
  const H = (W * 9) / 10;
  if (off.width !== W || off.height !== H) {
    off.width = W;
    off.height = H;
  }
  const [sw, sh] = sizeOf(source);
  if (!sw || !sh) return null;
  const fit = String(v.fit);
  const sc = (fit === 'cover' ? Math.max : Math.min)(W / sw, H / sh);
  const dw = sw * sc;
  const dh = sh * sc;
  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = 'high';
  octx.fillStyle = fit === 'white' ? '#fff' : '#000';
  octx.fillRect(0, 0, W, H);
  octx.drawImage(source, (W - dw) / 2, (H - dh) / 2, dw, dh);
  const img = octx.getImageData(0, 0, W, H);
  const d = img.data;
  const N = W * H;
  const bri = Number(v.bri) * 2.55;
  const con = Number(v.con);
  const f = (259 * (con + 255)) / (255 * (259 - con));
  const amt = Number(v.shp);
  const algo = String(v.dither);
  const pal = paletteOf(v);
  const adj = (a: Float32Array) => {
    const o = new Float32Array(N);
    for (let i = 0; i < N; i++) o[i] = clamp(f * (a[i] + bri - 128) + 128, 0, 255);
    return sharpen(o, amt, W, H);
  };
  if (pal) {
    const g = new Float32Array(N);
    for (let i = 0; i < N; i++) g[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
    const a = adj(g);
    const lv = new Float32Array(N);
    for (let i = 0; i < N; i++) lv[i] = (clamp(a[i], 0, 255) / 255) * 3;
    const q = quant(lv, 3, algo, W, H);
    const rgb = pal.map(hexRgb);
    for (let i = 0; i < N; i++) {
      const c = rgb[3 - q[i]];
      d[i * 4] = c[0];
      d[i * 4 + 1] = c[1];
      d[i * 4 + 2] = c[2];
      d[i * 4 + 3] = 255;
    }
  } else {
    const ch = [0, 1, 2].map((k) => {
      const a = new Float32Array(N);
      for (let i = 0; i < N; i++) a[i] = d[i * 4 + k];
      const b = adj(a);
      const lv = new Float32Array(N);
      for (let i = 0; i < N; i++) lv[i] = (clamp(b[i], 0, 255) / 255) * 31;
      return quant(lv, 31, algo, W, H);
    });
    for (let i = 0; i < N; i++) {
      for (let k = 0; k < 3; k++) {
        const l = ch[k][i];
        d[i * 4 + k] = (l << 3) | (l >> 2);
      }
      d[i * 4 + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  return off;
}

const def: CanvasEffectDef = {
  groups: [
    {
      label: '팔레트',
      params: [
        { key: 'mode', label: '모드', kind: 'choice', def: 'dmg', options: [['dmg', '게임보이'], ['gbc', '게임보이 컬러']] },
        {
          key: 'palette',
          label: '팔레트',
          kind: 'choice',
          select: true,
          def: '클래식 그린',
          optionsFor: (v) => [...Object.keys(setOf(v.mode)), ...loadSaved().map((p) => '★ ' + p.name), CUSTOM].map((k) => [k, k === CUSTOM ? '직접 입력 (저장 안 됨)' : k]),
        },
        ...[0, 1, 2, 3].map((i) => ({
          key: 'c' + i,
          label: ['가장 밝은 색', '밝은 중간색', '어두운 중간색', '가장 어두운 색'][i],
          kind: 'color' as const,
          def: DMG['클래식 그린']![i],
          visibleIf: (v: Values) => paletteOf(v) !== null,
        })),
      ],
    },
    {
      label: '변환',
      params: [
        { key: 'dither', label: '디더링', kind: 'choice', def: 'bayer', options: [['bayer', '베이어 4×4'], ['fs', '플로이드-스타인버그'], ['none', '없음']] },
        { key: 'fit', label: '사진 맞춤', kind: 'choice', def: 'cover', options: [['cover', '꽉 채우기'], ['black', '전체 (검은 여백)'], ['white', '전체 (흰 여백)']] },
        { key: 'res', label: '해상도', kind: 'choice', def: 160, options: [[160, '160×144'], [80, '80×72'], [40, '40×36']] },
      ],
    },
    {
      label: '보정',
      params: [
        { key: 'bri', label: '밝기', kind: 'float', def: 0, min: -100, max: 100, step: 1, digits: 0 },
        { key: 'con', label: '대비', kind: 'float', def: 20, min: -100, max: 100, step: 1, digits: 0 },
        { key: 'shp', label: '윤곽 강조', kind: 'float', def: 1, min: 0, max: 3, step: 0.1, digits: 1 },
        { key: 'grid', label: '픽셀 격자선', kind: 'bool', def: false },
      ],
    },
  ],

  process(src, v) {
    const image = render(src, v);
    return image && { image, fit: v.fit === 'cover' ? 'cover' : 'contain', grid: !!v.grid };
  },

  adjust(v, key) {
    // 모드를 바꾸면 그 모드의 첫 팔레트로
    if (key === 'mode') v = { ...v, palette: Object.keys(setOf(v.mode))[0] };
    // 팔레트를 고르면 색 칸이 그 색을 보여 줌
    if (key === 'mode' || key === 'palette') {
      const p = paletteOf(v);
      if (p) v = { ...v, c0: p[0], c1: p[1], c2: p[2], c3: p[3] };
    }
    // 색 칸을 고치면: 내 팔레트면 그 팔레트를 고치고, 아니면 '직접 입력'으로
    if (/^c[0-3]$/.test(key)) {
      const name = String(v.palette);
      if (name.startsWith('★ ')) {
        const s = loadSaved();
        const hit = s.find((p) => '★ ' + p.name === name);
        if (hit) {
          hit.cols = colsOf(v);
          storeSaved(s);
          return v;
        }
      }
      v = { ...v, palette: CUSTOM };
    }
    return v;
  },

  Extras,
};
export default def;

function Extras({ values, setValues, source, name }: ExtrasProps) {
  const [pname, setPname] = useState('');
  const [msg, setMsg] = useState('');
  const pal = paletteOf(values);
  const isSaved = String(values.palette).startsWith('★ ');

  const save = () => {
    const s = loadSaved();
    let nm = (pname.trim() || '내 팔레트 ' + (s.length + 1)).slice(0, 20);
    while (s.some((p) => p.name === nm)) nm = nm.slice(0, 18) + ' ' + (s.length + 1);
    s.push({ name: nm, cols: colsOf(values) });
    storeSaved(s);
    setPname('');
    setValues({ ...values, palette: '★ ' + nm });
  };
  const del = () => {
    storeSaved(loadSaved().filter((p) => '★ ' + p.name !== values.palette));
    const first = Object.keys(setOf(values.mode))[0];
    const p = setOf(values.mode)[first]!;
    setValues({ ...values, palette: first, c0: p[0], c1: p[1], c2: p[2], c3: p[3] });
  };
  const random = () => {
    const h = Math.random() * 360;
    const s = 40 + Math.random() * 50;
    const d = (Math.random() < 0.5 ? 1 : -1) * (20 + Math.random() * 60);
    const c = [
      [h, s * 0.6, 92],
      [h + d * 0.4, s, 66],
      [h + d, s, 36],
      [h + d * 1.2, s * 0.9, 10],
    ].map((a) => hsl(((a[0] % 360) + 360) % 360, a[1], a[2]));
    setValues({ ...values, palette: CUSTOM, c0: c[0], c1: c[1], c2: c[2], c3: c[3] });
  };
  const png = (scale: number) => {
    const img = render(source, values);
    if (!img) return;
    const c = document.createElement('canvas');
    c.width = img.width * scale;
    c.height = img.height * scale;
    const x = c.getContext('2d')!;
    x.imageSmoothingEnabled = false;
    x.drawImage(img, 0, 0, c.width, c.height);
    c.toBlob((b) => {
      if (!b) return setMsg('저장하지 못했어요');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = `${name}-${c.width}x${c.height}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      setMsg('');
    }, 'image/png');
  };

  const W = Number(values.res) || 160;
  const H = (W * 9) / 10;
  const big = 800 / W;
  return (
    <>
      {pal && (
        <div className="group">
          <div className="group-label">내 팔레트</div>
          <div className="extras-row">
            <input className="text" maxLength={20} placeholder="저장할 이름 (비우면 자동)" value={pname} onChange={(e) => setPname(e.target.value)} />
          </div>
          <div className="extras-row">
            <button onClick={save}>현재 색 저장</button>
            {isSaved && <button onClick={del}>이 팔레트 삭제</button>}
            <button onClick={random}>무작위 색</button>
          </div>
          <div className="muted small">저장한 팔레트는 이 브라우저에만 남고, 팔레트 목록에 ★로 나옵니다.</div>
        </div>
      )}
      <div className="group">
        <div className="group-label">픽셀 그대로 저장</div>
        <div className="extras-row">
          <button onClick={() => png(1)}>
            {W}×{H} PNG
          </button>
          <button onClick={() => png(big)}>
            {big}배 확대 PNG ({W * big}×{H * big})
          </button>
        </div>
        {msg && <div className="muted small">{msg}</div>}
      </div>
    </>
  );
}
