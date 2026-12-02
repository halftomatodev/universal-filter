// 새 효과 폴더의 빈 틀을 만든다. 효과 하나 = effects/<id>/ 폴더 하나 (앱 코드는 고치지 않음).
//   node tools/new-effect.mjs ui <id> "한글 이름"       화면 부품 (ui.tsx + style.css)
//   node tools/new-effect.mjs canvas <id> "한글 이름"   CPU로 그리는 효과 (effect.tsx)
// 셰이더 효과는 pygaki에서 가져온다: node tools/import-pygaki.mjs <id...> / node tools/import-textfx.mjs <id...>
// 효과 빼기: 폴더를 지우면 끝 (git rm -r effects/<id>)
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const [kind, id, name = id] = process.argv.slice(2);
if (!['ui', 'canvas'].includes(kind) || !/^[a-z][a-z0-9_]*$/.test(id ?? '')) {
  console.log('쓰는 법: node tools/new-effect.mjs <ui|canvas> <영문_id> "한글 이름"');
  process.exit(1);
}
const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'effects', id);
if (existsSync(dir)) {
  console.log(`effects/${id} 가 이미 있어요`);
  process.exit(1);
}
mkdirSync(dir, { recursive: true });

const json = {
  id,
  name,
  category: kind === 'ui' ? 'ui' : 'shader',
  summary: '',
  tags: [],
  level: '쉬움',
  sources: [],
  help: kind === 'ui' ? { speed: '' } : { amount: '' },
  steps: [],
  engines: { renpy: '미확인', godot: '미확인' },
};
writeFileSync(join(dir, 'effect.json'), JSON.stringify(json, null, 2) + '\n');

const UI = `// ${name}
import { useEffect, useState } from 'react';
import { num, useSpring, useTicker, type UiEffectDef, type UiProps } from '../../src/ui/kit';
import './style.css';

function Part({ values, demo, replay }: UiProps) {
  const [on, setOn] = useState(false);
  const tick = useTicker(demo, 1400); // 갤러리 카드: 스스로 되풀이
  useEffect(() => void (demo && setOn(tick % 2 === 0)), [tick, demo]);
  useEffect(() => void (replay && setOn((o) => !o)), [replay]);
  const p = useSpring(on ? 1 : 0, { stiffness: Number(values.speed), damping: 20 });
  return (
    <div className="${id}">
      <button className="${id}-box" style={{ transform: \`scale(\${0.6 + 0.4 * p})\`, opacity: Math.max(0, Math.min(1, p)) }} onClick={() => setOn((o) => !o)}>
        ${name}
      </button>
    </div>
  );
}

export default {
  groups: [{ label: '움직임', params: [num('speed', '스프링 단단함', 300, 60, 800, 10, 0)] }],
  Component: Part,
} satisfies UiEffectDef;
`;
const CSS = `.${id} {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
}
.${id}-box {
  padding: 18px 32px;
  font-size: 24px;
  border-radius: 14px;
}
`;
const CANVAS = `// ${name}: CPU로 픽셀을 계산하는 효과 (src/canvasFx.ts 참고. 예: effects/gameboy2)
import type { CanvasEffectDef } from '../../src/canvasFx';
import { sourceSize } from '../../src/source';

const off = document.createElement('canvas');
const ctx = off.getContext('2d', { willReadFrequently: true })!;

const def: CanvasEffectDef = {
  groups: [{ label: '기본', params: [{ key: 'amount', label: '세기', kind: 'float', def: 0.5, min: 0, max: 1, step: 0.01, digits: 2 }] }],
  process(src, v) {
    const [sw, sh] = sourceSize(src);
    const w = 320; // 작게 줄여서 계산 (원본 비율 그대로)
    const h = Math.max(1, Math.round((w * sh) / sw));
    off.width = w;
    off.height = h;
    ctx.drawImage(src, 0, 0, w, h);
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    const a = Number(v.amount);
    for (let i = 0; i < d.length; i += 4) {
      const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      for (let k = 0; k < 3; k++) d[i + k] = d[i + k] * (1 - a) + g * a; // 예: 흑백으로 섞기
    }
    ctx.putImageData(img, 0, 0);
    return { image: off, fit: 'cover', grid: false };
  },
};
export default def;
`;
if (kind === 'ui') {
  writeFileSync(join(dir, 'ui.tsx'), UI);
  writeFileSync(join(dir, 'style.css'), CSS);
} else writeFileSync(join(dir, 'effect.tsx'), CANVAS);

console.log(`effects/${id}/ 를 만들었어요. effect.json의 요약·느낌 단어·도움말·출처를 채우세요.`);
