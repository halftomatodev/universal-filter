# Universal Filter

초보자가 셰이더 효과를 갤러리에서 고르고, 내 그림·영상에 바로 적용해 보고, 렌파이·고도용으로 내보내는 웹앱 (프로토타입).

**바로 써 보기: https://halftomatodev.github.io/universal-filter/** (설치 없음. 올린 그림과 영상은 브라우저 밖으로 나가지 않습니다)

`main`에 올리면 GitHub Actions가 빌드해서 위 주소에 자동으로 올립니다.

## 고치면서 실행하기 (개발용)

`dev.cmd`를 더블클릭하면 됩니다(처음이면 패키지를 설치하고, 개발 서버를 켜서 브라우저를 엽니다). 터미널에서는:

```powershell
.\dev.cmd            # 개발 서버 http://localhost:5173
npm.cmd run build    # dist/ (웹에 올리는 정적 파일. index.html을 더블클릭해서는 열리지 않음)
```

PowerShell에서 `npm`이 아무 말 없이 끝나면, `PATH` 앞쪽에 `npm`이라는 다른 파일이 있어서 그것이 대신 실행된 것입니다. `npm.cmd`로 부르면 됩니다.

## 구조

| 자리 | 내용 |
|---|---|
| `effects/<id>/effect.json` | 사람이 쓰는 설명: 카테고리(ui·text·image·video), 요약, 느낌 단어, 슬라이더 도움말, 구현 단계 |
| `effects/<id>/pygaki.json` | pygaki에서 가져온 값 목록과 슬라이더 묶음 (고치지 않음) |
| `effects/<id>/shader.glsl` | 셰이더 코드. 렌파이와 같은 코드를 WebGL에서 그대로 돌림 |
| `effects/<id>/effect.tsx` | 캔버스 효과(셰이더 대신 CPU로 그림. 예: gameboy2). 있으면 pygaki.json·shader.glsl 대신 씀 |
| `src/renderer.ts` | 렌파이가 넣어 주는 값(`tex0`, `u_time`, `u_model_size` …)을 똑같이 넣어 그리는 WebGL 렌더러 |
| `src/effects.ts` | 효과 폴더 읽기, `shader.glsl` → 조각 셰이더 합치기, 값 → uniform |
| `tools/import-pygaki.mjs` | pygaki의 `screen_fx/shader_list.json`에서 효과 폴더 만들기 |

## 효과 더하기·빼기

효과 하나는 `effects/<id>/` 폴더 하나다. 앱 코드는 고치지 않는다.

```bash
node tools/import-pygaki.mjs <id...>          # 셰이더 효과 (pygaki에서)
node tools/import-textfx.mjs <id...>          # 텍스트 이펙트 (pygaki에서)
node tools/new-effect.mjs ui <id> "이름"       # UI 부품 빈 틀
node tools/new-effect.mjs canvas <id> "이름"   # CPU로 그리는 효과 빈 틀
git rm -r effects/<id>                        # 빼기
```

만든 뒤 `effect.json`의 요약·느낌 단어·도움말·원본 출처를 채운다. 자세한 규칙은 `CLAUDE.md`.

## 라이선스

효과 셰이더는 pygaki(MIT)에서 가져왔다. 효과마다 원본 출처(링크)는 `effect.json`의 `sources`에 있고, 사이트 맨 아래에 보인다.
