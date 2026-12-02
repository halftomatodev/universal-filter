# Universal Filter 작업 규칙

초보자용 효과 갤러리 웹앱 (Vite + React + TS). `main`에 push하면 GitHub Pages로 배포된다. 지난 상황은 `docs/HANDOFF.md`(로컬 전용)에 있다.

## 효과 = 폴더 하나

`src/`에는 효과 이름이 하나도 없다. 빌드할 때 `effects/*/`를 모두 읽는다. 이 상태를 지킨다(효과 하나 때문에 `src/`를 고치지 않는다).

| 종류 | 폴더에 있는 것 | 만드는 법 |
|---|---|---|
| 셰이더 (그림·영상 화면 전체) | `effect.json` `pygaki.json` `shader.glsl` (+ `extra.ts`) | `node tools/import-pygaki.mjs <id...>` |
| 텍스트 이펙트·전환 | `effect.json` `textfx.glsl` | `node tools/import-textfx.mjs <id...>` (장면 전체 전환이면 `effect.json`에 `"scene": true`, `"category": "transition"`) |
| UI 부품 | `effect.json` `ui.tsx` `style.css` | `node tools/new-effect.mjs ui <id> "이름"` |
| 캔버스 (CPU) | `effect.json` `effect.tsx` | `node tools/new-effect.mjs canvas <id> "이름"` |

- 더하기: 위 명령 → `effect.json`의 요약·느낌 단어(`tags`)·도움말(`help`)·원본 출처(`sources`)를 채운다
- 효과는 사용자가 이름을 말한 것만 하나씩 가져온다(가져오기 → 확인 → 커밋 → 다음). 지금 있는 효과 목록은 `effects/` 폴더가 기준이다
- 빼기: `git rm -r effects/<id>` 끝
- `sources`에는 pygaki가 아니라 원본만 적는다 (사이트 맨 아래에 링크로 나옴)

## 컨텍스트 아끼기

- 새 효과는 같은 종류의 효과 **하나만** 본보기로 읽는다. `src/` 전체를 읽지 않는다
- `pygaki.json`, `shader.glsl`, 글꼴 같은 큰 파일은 `grep`이나 `head`로 필요한 곳만 본다
- 계획서(Claude Docs)는 통째로 읽지 말고 outline이나 search로 읽는다. 한글은 `\uXXXX`로 이스케이프하지 않고 그대로 보낸다
- 브라우저 확인은 `get_page_text`, 콘솔 오류 확인을 먼저 하고, 스크린샷은 `scale: 0.5`로 꼭 필요할 때만 찍는다
- 브라우저 `navigate`·클릭은 화면 구조를 통째로 돌려준다. 페이지는 처음 한 번만 열고, 그 뒤로는 `javascript_tool`로 `location.hash`를 바꾸고 버튼을 눌러 필요한 값(슬라이더 값 등)만 읽는다
- 계획서(Claude Docs)는 쓰기 전에 긴 사용법 안내를 읽어야 해서 비싸다. 사용자가 시킬 때만 열고, 효과를 넣고 뺄 때는 고치지 않는다
- 가이드를 쓰기 전에 그 효과를 남길지 사용자에게 먼저 확인한다(쓴 뒤 빼면 다 버려짐)
- 커밋은 효과 몇 개씩 작게 끊는다. `HANDOFF.md`에는 지난 일의 긴 기록 대신 지금 상태와 다음 할 일만 짧게 남긴다

## 실행

- PowerShell에서 `npm`은 아무것도 안 한다. `npm.cmd …` 또는 `node node_modules/vite/bin/vite.js build`
- 로컬 미리보기: `.claude/launch.json`의 `universal-filter` (포트 5180)
- 배포가 GitHub 일시 오류로 실패하면 `gh run rerun <id>`
