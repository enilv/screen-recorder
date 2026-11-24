# Safari 화면 녹화 화질 이슈 분석 및 해결 가능성 보고서

## 2026-11-24 공유 취소·재시도 검증

화면 공유는 시작 한 번에 한 건만 요청합니다. 취소·권한 거부 뒤에는 앱이 자동으로 다시 요청하지 않습니다. 캡처 제약 옵션이 맞지 않으면 다음 명시적 시작에서만 기본 비디오 설정으로 요청합니다. [W3C 화면 캡처 규격](https://www.w3.org/TR/screen-capture/#dom-mediadevices-getdisplaymedia)을 참고했습니다. 아래의 기존 Safari 화질 검토는 별도이며 이번 확인으로 화질 문제 해결을 단정하지 않습니다.

검증: 320/390px 오프라인 Chromium의 앱 UI에 합성 캔버스 스트림을 연결했습니다. 실제 화면·마이크·카메라 권한과 공개 주소는 시험하지 않았습니다.

```sh
NODE_PATH="../retro-typing-lab/node_modules:../onedaytools-app-pages/node_modules" node --test tests/cancel-capture.browser.mjs
```

## 1. 현재 상황 요약
- **현상**: Chrome은 고화질(4K/QHD) 녹화가 잘 되지만, Safari는 모든 표준 시도에도 불구하고 저화질(Blurry)로 녹화됨.
- **원인**: Safari(WebKit)의 `getDisplayMedia` 구현부 버그 또는 정책으로 인해, 초기 요청 시 해상도 제약 조건이 무시되거나 강제로 다운스케일링됨.

## 2. 리서치 기반 해결 가능성 리스트 (Potential Solutions)
StackOverflow 및 WebKit 버그 리포트 분석 결과, 시도해볼 만한 **3가지 유력한 우회법(Workarounds)**이 확인되었습니다.

### **전략 A: "Height 제약 조건 제거" (가장 유력)**
- **내용**: Safari 16.1+ 버전부터 `width`와 `height`를 동시에 지정하면 해상도 협상 로직이 고장나서 최저 화질로 떨어지는 버그가 보고됨.
- **방법**: `height` 제약 조건을 아예 삭제하고, 오직 `width: { ideal: 3840 }` 하나만 보냄.
- **원리**: Safari가 "가로 해상도" 하나만 맞추기 위해 자동으로 비율을 계산하면서, 내부 버그를 피해 최대 해상도를 잡을 가능성이 높음.

### **전략 B: "후행 제약 적용 (applyConstraints)"**
- **내용**: `getDisplayMedia()` 호출 시점의 제약 조건(Constraints)은 무시되지만, **"스트림이 생성된 직후"**에 명령을 다시 보내면 적용되는 경우가 있음.
- **방법**:
  1. 초기에는 아무 조건 없이 스트림 생성 (`video: true`)
  2. 0.5초 딜레이 후 `track.applyConstraints({ width: 3840, height: 2160 })` 실행
- **원리**: 초기 협상 단계의 버그를 우회하여, 이미 열린 파이프라인의 설정을 강제로 변경.

### **전략 C: "캔버스 업스케일링 (Canvas Upscaling)" (최후의 수단)**
- **내용**: 브라우저가 끝내 저화질 원본만 준다면, 우리가 **"녹화 엔진 내부에서"** 강제로 키우는 방법.
- **방법**: `CanvasProcessor`에서 캔버스 크기를 강제로 `window.devicePixelRatio` (약 2배) 만큼 곱해서 설정.
- **장단점**: 
  - 텍스트 선명도는 어느 정도 회복될 수 있으나, CPU 사용량이 늘어남.
  - 근본적인 해결책은 아니지만, 시각적으로 "덜 흐려 보이게" 만들 수는 있음.

## 3. 제안 사항
위 3가지 방법 중 **"전략 A (Height 제거)"**와 **"전략 B (후행 적용)"**를 순차적으로 코드에 적용하여 테스트해보는 것을 권장합니다.

---
**작성일**: 2026-01-28
**작성자**: Antigravity Agent
