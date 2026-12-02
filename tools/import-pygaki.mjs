// pygaki 화면 효과를 Universal Filter 효과 폴더로 가져온다.
//
//   node tools/import-pygaki.mjs [shader_list.json 경로] [효과 id ...]
//
// pygaki 플러그인이 게임을 켤 때 내놓는 screen_fx/shader_list.json에는 효과마다
// 렌파이 셰이더 코드 조각(variables, fragment_functions, fragment)과 값 목록(params, groups)이 들어 있다.
// 이것을 effects/<id>/ 에 두 파일로 옮긴다. 셰이더 코드는 한 글자도 바꾸지 않는다(렌파이와 같은 코드를 쓰려고).
//   shader.glsl   셰이더 코드. // @variables, // @functions, // @fragment <차례> 표시로 나눔
//   pygaki.json   값 목록과 편집기 막대 묶음 (pygaki가 정한 것 그대로)
// effect.json(카테고리, 설명, 도움말)은 사람이 쓰는 파일이라 없을 때만 틀을 만든다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const src = args[0] && args[0].endsWith('.json') ? args.shift() : path.join(root, '..', 'pygaki', 'showpy', 'game', 'screen_fx', 'shader_list.json');
const want = args.length ? args : ['gameboy', 'halftone', 'vhs_crt'];

const list = JSON.parse(fs.readFileSync(src, 'utf8'));
for (const id of want) {
  const s = list.shaders.find((x) => x.id === id);
  if (!s) {
    console.error(`없는 효과: ${id}`);
    process.exitCode = 1;
    continue;
  }
  if (s.extra) console.warn(`${id}: 파이썬이 그림을 더 넣는 효과라 웹에서는 일부만 그려질 수 있어요`);
  const dir = path.join(root, 'effects', id);
  fs.mkdirSync(dir, { recursive: true });

  let glsl = `// ${s.name} — pygaki 화면 효과 "${id}"에서 가져옴 (MIT). 렌파이와 같은 코드\n`;
  for (const part of s.glsl) {
    glsl += `\n// @variables\n${dedent(part.variables)}\n\n// @functions\n${dedent(part.fragment_functions)}\n`;
    for (const [order, body] of part.fragment) glsl += `\n// @fragment ${order}\n${dedent(body)}\n`;
  }
  fs.writeFileSync(path.join(dir, 'shader.glsl'), glsl);

  const meta = { id, name: s.name, prefix: s.prefix, params: s.params, groups: s.groups, overlayOnly: s.overlay_only, extra: s.extra, pygakiVersion: list.pygaki };
  fs.writeFileSync(path.join(dir, 'pygaki.json'), JSON.stringify(meta, null, 2) + '\n');

  const eff = path.join(dir, 'effect.json');
  if (!fs.existsSync(eff)) {
    const stub = { id, name: s.name, category: 'image', summary: '', tags: [], level: '보통', source: `pygaki screen_fx/${id} (MIT)`, help: {}, engines: { renpy: '확인됨', godot: '미확인' } };
    fs.writeFileSync(eff, JSON.stringify(stub, null, 2) + '\n');
  }
  console.log(`가져옴: ${id} → effects/${id}/`);
}

// 공통 들여쓰기 빼기 (렌파이 파이썬 문자열 안에 들여 써 있음)
function dedent(text) {
  const lines = text.replace(/\r/g, '').split('\n');
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  const ind = Math.min(...lines.filter((l) => l.trim()).map((l) => l.match(/^ */)[0].length));
  return lines.map((l) => l.slice(Number.isFinite(ind) ? ind : 0)).join('\n');
}
