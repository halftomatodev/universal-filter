// 갤러리와 작업실의 기본 샘플 그림. 저작권 걱정이 없도록 코드로 그린다.
// 비주얼 노벨 한 장면처럼: 노을 하늘(부드러운 그라데이션 → 디더링이 잘 보임), 산, 건물, 인물 실루엣, 대사창

export const SAMPLE_NAME = '하루';
export const SAMPLE_LINE = '노을이 지는 걸 보니, 오늘도 끝나 가는구나.';

let cache: HTMLCanvasElement | null = null;
let bgCache: HTMLCanvasElement | null = null;

// 대사창까지 있는 장면
export function sampleImage(): HTMLCanvasElement {
  return (cache ??= drawScene(true));
}

// 대사창 없는 배경만 (텍스트 이펙트가 그 위에 대사창과 글자를 그림)
export function sampleBackground(): HTMLCanvasElement {
  return (bgCache ??= drawScene(false));
}

let nightCache: HTMLCanvasElement | null = null;

// 같은 동네의 밤 (인물 없음, 달은 왼쪽). 장면 전환 효과가 넘어갈 다음 장면
export function sampleNight(): HTMLCanvasElement {
  if (nightCache) return nightCache;
  const W = 960, H = 540;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;

  const sky = g.createLinearGradient(0, 0, 0, H * 0.75);
  sky.addColorStop(0, '#05071a');
  sky.addColorStop(0.6, '#142a55');
  sky.addColorStop(1, '#2d4f7a');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);

  // 별
  g.fillStyle = '#e8eeff';
  for (let i = 0; i < 90; i++) {
    const x = (i * 197.3) % W, y = (i * 83.7) % 300, s = (i % 3) * 0.6 + 0.8;
    g.fillRect(x, y, s, s);
  }

  // 달과 달무리
  const glow = g.createRadialGradient(230, 140, 20, 230, 140, 170);
  glow.addColorStop(0, 'rgba(220,230,255,0.45)');
  glow.addColorStop(1, 'rgba(220,230,255,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#f4f1dc';
  g.beginPath();
  g.arc(230, 140, 46, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#0b1430';
  g.beginPath();
  g.arc(252, 128, 42, 0, Math.PI * 2);
  g.fill();

  const hills = (base: number, amp: number, color: string, seed: number) => {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, H);
    for (let x = 0; x <= W; x += 8) g.lineTo(x, base - amp * (Math.sin(x * 0.006 + seed) * 0.6 + Math.sin(x * 0.017 + seed * 2) * 0.4));
    g.lineTo(W, H);
    g.fill();
  };
  hills(360, 60, '#1c2748', 1);
  hills(410, 40, '#111833', 4);

  // 건물과 거의 다 켜진 창문, 가운데 큰 탑
  g.fillStyle = '#080c1c';
  const blds: [number, number, number][] = [[40, 120, 150], [170, 90, 210], [270, 130, 120], [420, 120, 300], [720, 110, 180], [840, 120, 140]];
  for (const [x, w, h] of blds) g.fillRect(x, 430 - h + 40, w, h + 200);
  g.fillStyle = '#ffe9a8';
  for (const [x, w, h] of blds)
    for (let yy = 430 - h + 56; yy < 440; yy += 22)
      for (let xx = x + 10; xx < x + w - 14; xx += 20) if ((xx * 7 + yy * 3) % 5 < 4) g.fillRect(xx, yy, 8, 10);

  g.fillStyle = '#04060f';
  g.fillRect(0, 470, W, 80);
  return (nightCache = c);
}

function drawScene(withBox: boolean): HTMLCanvasElement {
  const W = 960, H = 540;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;

  // 하늘
  const sky = g.createLinearGradient(0, 0, 0, H * 0.75);
  sky.addColorStop(0, '#2b2d6e');
  sky.addColorStop(0.45, '#c2577a');
  sky.addColorStop(0.8, '#f6a85b');
  sky.addColorStop(1, '#ffd98a');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);

  // 해와 빛
  const sun = g.createRadialGradient(640, 330, 10, 640, 330, 220);
  sun.addColorStop(0, 'rgba(255,245,200,1)');
  sun.addColorStop(0.18, 'rgba(255,220,140,0.9)');
  sun.addColorStop(1, 'rgba(255,200,120,0)');
  g.fillStyle = sun;
  g.fillRect(0, 0, W, H);

  // 구름
  g.fillStyle = 'rgba(255,190,170,0.55)';
  for (const [x, y, s] of [[180, 120, 1], [420, 80, 0.7], [780, 150, 0.9]] as const) {
    g.beginPath();
    g.ellipse(x, y, 90 * s, 18 * s, 0, 0, Math.PI * 2);
    g.ellipse(x + 50 * s, y - 10 * s, 60 * s, 16 * s, 0, 0, Math.PI * 2);
    g.fill();
  }

  // 산 두 겹
  const hills = (base: number, amp: number, color: string, seed: number) => {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, H);
    for (let x = 0; x <= W; x += 8) g.lineTo(x, base - amp * (Math.sin(x * 0.006 + seed) * 0.6 + Math.sin(x * 0.017 + seed * 2) * 0.4));
    g.lineTo(W, H);
    g.fill();
  };
  hills(360, 60, '#7a3f6b', 1);
  hills(410, 40, '#4a2850', 4);

  // 건물 실루엣과 창문
  g.fillStyle = '#2a1733';
  const blds: [number, number, number][] = [[40, 120, 150], [170, 90, 210], [270, 130, 120], [720, 110, 180], [840, 120, 140]];
  for (const [x, w, h] of blds) g.fillRect(x, 430 - h + 40, w, h + 200);
  g.fillStyle = '#ffd27a';
  for (const [x, w, h] of blds)
    for (let yy = 430 - h + 56; yy < 440; yy += 22)
      for (let xx = x + 10; xx < x + w - 14; xx += 20) if ((xx * 7 + yy * 3) % 5 < 2) g.fillRect(xx, yy, 8, 10);

  // 땅
  g.fillStyle = '#1d1024';
  g.fillRect(0, 470, W, 80);

  // 인물 실루엣 (머리, 머리카락, 몸)
  g.fillStyle = '#3c2547';
  g.beginPath();
  g.ellipse(470, 250, 62, 70, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.moveTo(360, 540);
  g.quadraticCurveTo(380, 330, 470, 320);
  g.quadraticCurveTo(560, 330, 580, 540);
  g.fill();
  const face = g.createLinearGradient(430, 210, 510, 300);
  face.addColorStop(0, '#ffe2d0');
  face.addColorStop(1, '#e9a88f');
  g.fillStyle = face;
  g.beginPath();
  g.ellipse(472, 262, 46, 54, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#3c2547';
  g.beginPath();
  g.ellipse(470, 222, 60, 36, 0, Math.PI, Math.PI * 2);
  g.fill();

  if (!withBox) return c;

  // 대사창
  g.fillStyle = 'rgba(20,14,36,0.82)';
  roundRect(g, 60, 400, 840, 120, 14);
  g.fill();
  g.strokeStyle = 'rgba(255,220,180,0.7)';
  g.lineWidth = 2;
  g.stroke();
  g.fillStyle = '#ffcf8a';
  g.font = 'bold 24px sans-serif';
  g.fillText(SAMPLE_NAME, 90, 440);
  g.fillStyle = '#ffffff';
  g.font = '24px sans-serif';
  g.fillText(SAMPLE_LINE, 90, 484);

  return c;
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
