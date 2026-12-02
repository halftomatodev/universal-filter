// pygaki 글자 효과·그림 전환을 Universal Filter 효과 폴더로 가져온다.
//
//   node tools/import-textfx.mjs [효과 id ...]
//
// pygaki의 글자 효과는 화면 효과(shader_list.json)와 형식이 달라서 따로 가져온다.
//   - ui_kit/effects/<id>.glsl     효과 하나에 파일 하나 (@effect 글자 효과, @transition 그림 전환). 파일을 통째로 복사
//   - ui_kit/engine/text_effects.glsl  기본 글자 효과와 공용 조각(@part). 효과가 여기 있으면 그 @effect 덩어리만 떼어 옴.
//                                       공용 조각을 @use로 쓰므로 이 파일도 src/textfx/에 통째로 복사
//   - pykaki/src/fx/renpy_textshaders.glsl  렌파이에 들어 있는 효과(dissolve 등)를 같은 형식으로 옮긴 것
// 셰이더 코드는 한 글자도 바꾸지 않는다. 앞에 붙이는 설명 줄은 맨 앞이 //라 읽을 때 건너뛴다.
// effect.json(카테고리, 설명, 도움말)은 사람이 쓰는 파일이라 없을 때만 틀을 만든다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pygaki = path.join(root, '..', 'pygaki');
const engine = path.join(pygaki, 'showpy', 'game', 'ui_kit', 'engine', 'text_effects.glsl');
const folder = path.join(pygaki, 'showpy', 'game', 'ui_kit', 'effects');
const renpy = path.join(pygaki, 'pykaki', 'src', 'fx', 'renpy_textshaders.glsl');
const want = process.argv.slice(2);
if (!want.length) want.push('dissolve', 'vibrate', 'bubble', 'karaoke');

fs.mkdirSync(path.join(root, 'src', 'textfx'), { recursive: true });
fs.copyFileSync(engine, path.join(root, 'src', 'textfx', 'text_effects.glsl'));
console.log('복사: text_effects.glsl → src/textfx/');

// "@effect 이름" 덩어리 하나: 그 줄부터 다음 @effect·@part·@transition 줄 앞까지. 바로 위의 // 설명 줄도 함께
function block(text, id) {
  const lines = text.replace(/\r/g, '').split('\n');
  const start = lines.findIndex((l) => new RegExp(`^@(effect|transition) ${id}(\\s|$)`).test(l.trim()));
  if (start < 0) return null;
  let from = start;
  while (from > 0 && lines[from - 1].startsWith('//')) from--;
  let end = start + 1;
  while (end < lines.length && !/^@(effect|transition|part)\s/.test(lines[end].trim())) end++;
  // 다음 덩어리의 설명 줄은 빼기
  while (end > start + 1 && (lines[end - 1].startsWith('//') || !lines[end - 1].trim())) end--;
  return lines.slice(from, end).join('\n') + '\n';
}

for (const id of want) {
  let code = null;
  let from = '';
  const file = path.join(folder, `${id}.glsl`);
  if (fs.existsSync(file)) {
    code = fs.readFileSync(file, 'utf8');
    from = `showpy/game/ui_kit/effects/${id}.glsl`;
  } else if ((code = block(fs.readFileSync(engine, 'utf8'), id))) from = 'showpy/game/ui_kit/engine/text_effects.glsl';
  else if ((code = block(fs.readFileSync(renpy, 'utf8'), id))) from = 'pykaki/src/fx/renpy_textshaders.glsl (렌파이 8.6 00textshader_ren.py를 옮긴 것)';
  if (!code) {
    console.error(`없는 효과: ${id}`);
    process.exitCode = 1;
    continue;
  }
  const kind = /^@transition\s/m.test(code) ? 'transition' : 'effect';
  const dir = path.join(root, 'effects', id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'textfx.glsl'), `// pygaki ${from}에서 가져옴 (MIT). 렌파이와 같은 코드\n${code}`);
  const eff = path.join(dir, 'effect.json');
  if (!fs.existsSync(eff)) {
    const name = (code.match(/^@(?:effect|transition) \S+ (.*)$/m)?.[1] ?? id).trim();
    const stub = { id, name, category: kind === 'transition' ? 'transition' : 'text', summary: '', tags: [], level: '보통', sources: [], help: {}, steps: [], engines: { renpy: '확인됨', godot: '미확인' } };
    fs.writeFileSync(eff, JSON.stringify(stub, null, 2) + '\n');
  }
  console.log(`가져옴: ${id} (${kind === 'effect' ? '글자 효과' : '그림 전환'}) → effects/${id}/`);
}
