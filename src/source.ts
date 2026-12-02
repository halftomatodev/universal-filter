// 원본(그림·캔버스·영상)과 그 크기. 다른 파일에 기대지 않는 작은 파일 (효과 폴더의 파일이 불러도 순환 참조가 생기지 않게)
export type Source = HTMLImageElement | HTMLCanvasElement | HTMLVideoElement;

export function sourceSize(s: Source): [number, number] {
  if (s instanceof HTMLVideoElement) return [s.videoWidth || 1, s.videoHeight || 1];
  if (s instanceof HTMLImageElement) return [s.naturalWidth || 1, s.naturalHeight || 1];
  return [s.width || 1, s.height || 1];
}
