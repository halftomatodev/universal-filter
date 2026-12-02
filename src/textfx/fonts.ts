// 텍스트 이펙트 글꼴. 고딕·명조는 컴퓨터에 깔린 글꼴을 쓰고(내려받지 않음), 둥근모만 같이 싣는다.
// 둥근모: Neo둥근모(neodgm.ttf, SIL OFL 1.1, 같은 폴더의 neodgm_OFL.txt)
import dotUrl from '../fonts/neodgm.ttf?url';

export const DEFAULT_FONT = 'gothic';

export const TEXT_FONTS: [string, string][] = [
  ['gothic', '고딕 (기본)'],
  ['myeongjo', '명조'],
  ['dot', '둥근모 (도트)'],
];

const STACKS: Record<string, string> = {
  gothic: "'Pretendard', 'Malgun Gothic', 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif",
  myeongjo: "'Nanum Myeongjo', 'Batang', 'AppleMyungjo', 'Noto Serif KR', serif",
  dot: "'uf-text-neodgm', monospace",
};

let dot: 'none' | 'loading' | 'ready' = 'none';

// 글꼴 이름과, 다 불러왔는지 (아직이면 불러오기 시작. 다 되면 ready가 바뀌어 다시 그림)
export function textFont(id: unknown): { family: string; ready: boolean } {
  const key = typeof id === 'string' && STACKS[id] ? id : DEFAULT_FONT;
  if (key === 'dot' && dot === 'none') {
    dot = 'loading';
    new FontFace('uf-text-neodgm', `url(${dotUrl})`)
      .load()
      .then((f) => {
        document.fonts.add(f);
        dot = 'ready';
      })
      .catch(() => (dot = 'ready'));
  }
  return { family: STACKS[key], ready: key !== 'dot' || dot === 'ready' };
}
