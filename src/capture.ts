export function captureMessage(e: unknown) {
  const name = e instanceof Error ? e.name : "";
  switch (name) {
    case "NotAllowedError":
      return "화면 공유가 취소되었거나 권한이 거부되었습니다. 화면 공유를 다시 눌러 게임 창을 선택하세요.";
    case "NotFoundError":
      return "공유 가능한 창이 없습니다. 게임 창을 연 뒤 다시 시도하세요.";
    case "NotReadableError":
    case "AbortError":
      return "게임 화면을 읽지 못했습니다. 창 최소화를 해제하고 창 모드로 다시 공유하세요.";
    case "InvalidStateError":
      return "이 탭을 활성화하고 화면 공유를 다시 눌러 주세요.";
    default:
      return "화면 공유를 시작하지 못했습니다. Chrome 또는 Edge에서 다시 시도하거나 이미지를 열어 주세요.";
  }
}
export function detach(video: HTMLVideoElement | null) {
  if (!video) return;
  const media = video.srcObject as MediaStream | null;
  for (const track of media?.getTracks() ?? []) {
    track.onended = null;
    track.onmute = null;
    track.onunmute = null;
    track.stop();
  }
  video.pause();
  video.srcObject = null;
}
