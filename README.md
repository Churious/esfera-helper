# Esfera Helper

[웹에서 바로 사용하기](https://churious.github.io/esfera-helper/) · [검증 결과](docs/VALIDATION.md) · [메커니즘과 출처](docs/RESEARCH.md)

메이플스토리 한국 PC판 프로텍트 에스페라를 위한 비공식 화면 분석 도구입니다. 화면의 차원 문 배치와 포탑 조준 UI를 읽어 참고 눈금과 현재 방향을 비교합니다. 설치, 회원가입, 확장 프로그램, API 키가 필요 없습니다. 넥슨이 제공하거나 승인한 서비스가 아닙니다.

![실제 웹 앱의 공유 대기 화면](docs/preview.png)

| 게임 이미지 분석 중 표시되는 자체 조준 패널 | 작은 창에서의 라이트 모드 |
| --- | --- |
| ![게임 화면을 제외한 조준 패널](docs/aim.png) | ![390px 라이트 모드](docs/compact.png) |

## 사용법

1. 입장 후 미니맵을 펼치고 웹사이트에서 **화면 공유**를 누릅니다. 다른 개인정보가 보이지 않도록 게임 창만 선택합니다.
2. 배치가 잡히면 현재 목표를 확인합니다. 지도 또는 번호를 클릭해 다른 문을 볼 수 있습니다. 캡처를 쓸 수 없는 환경에서는 이미지 열기, Ctrl+V 또는 A/B형 공략 눈금표를 이용합니다.
3. 포탑 탑승 후 일반탄은 A, 슈퍼탄은 S를 누릅니다. 위아래 방향키로 조준하고 Space로 직접 발사합니다. 노란 화살표는 일반탄 참고 눈금, 청록 점선은 화면에서 읽은 방향입니다. 참고 눈금은 위부터 큰 구간과 작은 선을 세어 읽습니다.
4. 남은 문은 자동으로 갱신됩니다. 종료할 때 **공유 종료**를 누릅니다. 다시 연결할 때는 브라우저에서 창을 다시 선택합니다.

## 지원 환경과 한계

- Windows용 Chrome 및 Edge의 HTTPS 환경을 우선합니다. Chrome for Testing과 Edge에서 테스트 탭 공유를 확인했습니다. 실제 게임 창, 독점 전체 화면과 모든 캡처 환경에서의 동작은 검증되지 않았습니다.
- 조준 일치는 공략 도식에서의 방향 비교입니다. 포탄 파워, 목표 크기, 충돌 순서가 달라질 수 있으며 명중률이나 성공을 보장하지 않습니다. 에르다는 막대 길이 추정치입니다.
- 처음에는 최소 5개의 문이 있어야 배열을 대조합니다. 미니맵 가림과 마지막 문 소멸을 구별하기 어려워 빈 화면을 성공으로 판정하지 않습니다. 배치나 포인터가 잘리지 않도록 창을 복원하세요. 필요할 때만 디버그에서 영역을 조절하세요.
- [메이플스토리 운영정책](https://maplestory.nexon.com/Common/Footer/OperationPolicy)상 실시간 보조 도구가 허용된다는 확인은 없습니다. 비인가 프로그램으로 분류되면 이용 제한 위험이 있습니다. 실제 이용 전 넥슨에 문의하세요.

## 개인정보

화면과 이미지의 디코딩, 분석 및 비교는 브라우저 내부에서만 수행합니다. 앱은 입력 화면을 전송·녹화하거나 서버에 저장하지 않습니다. 게임 프로세스, 메모리, 패킷, 자동 조작에 접근하지 않습니다. 별도 서버, 데이터베이스, 추적 코드 및 광고가 없습니다. LocalStorage에는 테마, 화면 구성, 분석 영역 등 설정만 남습니다. 사이트 데이터를 삭제하면 초기화됩니다.

[GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)는 보안을 위해 접속 IP를 기록합니다. 외부 출처 링크는 사용자가 열 때 해당 사이트에 연결됩니다.

## 로컬 개발

Node.js 24와 npm이 필요합니다. HTTPS 테스트에만 OpenSSL과 테스트용 브라우저가 필요합니다.

```sh
npm ci
npm run dev
npm test
npm run build
npm run preview
```

개발 주소는 http://localhost:5173/ 이며 빌드 프리뷰는 http://localhost:4173/esfera-helper/ 입니다. 브라우저별 점검은 [검증 문서](docs/VALIDATION.md)를 참고하세요.

main에 반영된 변경은 [Actions](https://github.com/Churious/esfera-helper/actions)에서 테스트, Vite 빌드 및 HTTPS 확인을 거쳐 dist만 GitHub Pages에 게시합니다. PR은 검증만 진행합니다. GitHub 공개 저장소와 무료 Pages 범위에서 운영하며 별도 유료 인프라를 사용하지 않습니다.

[MIT](LICENSE)는 자체 코드에 적용합니다. 게임 화면·리소스 및 타사 자료는 제외합니다. [타사 고지](THIRD_PARTY_NOTICES.md) · [기여 안내](CONTRIBUTING.md) · [보안 신고](SECURITY.md)
