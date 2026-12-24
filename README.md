# <img src="docs/logo.png" alt="" width="44" align="top"> 구독 관리

결제 문자를 붙여넣으면 어떤 구독에 얼마를 쓰는지 정리하고, 결제일 전에 알려 주는 앱입니다. iOS와 Android에서 동작합니다.

[![앱 시연](docs/demo.gif)](docs/demo.mp4)

[자막만 있는 영상(1분 10초)](docs/demo.mp4) | [음성 설명이 있는 발표용 영상(1분 33초)](docs/presentation.mp4)

영상과 화면은 샘플 데이터가 든 테스트 버전입니다. 발표용 영상의 음성은 컴퓨터 음성입니다.

| 로그인 | 구독 | 문자로 추가 |
|---|---|---|
| ![카카오, Google, 네이버, 이메일 로그인](docs/screens/login.png) | ![매달 나가는 구독료와 결제 달력](docs/screens/list.png) | ![결제 문자에서 찾은 내용 확인](docs/screens/add.png) |

| 나눠 내기 | 결제 알림 | 리포트 |
|---|---|---|
| ![함께 내는 사람 수를 고르는 구독 수정](docs/screens/edit.png) | ![넷플릭스 결제 3일 전 알림](docs/screens/notify.png) | ![최근 6개월 지출 리포트](docs/screens/report.png) |

## 할 수 있는 일

- **간편 로그인**: 카카오, Google, 네이버 계정이나 이메일로 로그인합니다. 네이버는 검수가 끝날 때까지 등록한 사람만 쓸 수 있습니다.
- **문자로 추가하기**: 카드 결제 문자나 영수증을 붙여넣으면 서비스, 금액, 날짜를 찾습니다. Android에서는 문자 앱의 공유 메뉴로 보내도 됩니다.
- **결제 달력**: 앞으로 언제 무엇이 결제되는지 로고로 보여 줍니다. 로고를 누르면 그 구독으로 갑니다.
- **결제 전 알림**: 구독마다 당일, 1일 전, 3일 전, 7일 전 중에 고릅니다.
- **숨은 구독 찾기**: 같은 곳에서 반복된 결제를 찾아 구독인지 물어봅니다.
- **아낄 곳 알려 주기**: 오른 요금, 종류가 겹치는 구독, 해지하면 1년에 아끼는 금액을 보여 줍니다.
- **나눠 내기**: 함께 내는 사람 수를 정하면 내 몫만 셉니다.
- **달러 결제**: 구독 화면의 월 합계에는 최근 환율로 바꿔 더하고, 리포트에는 통화별로 따로 보여 줍니다.
- **리포트**: 최근 6개월 지출을 월별, 서비스별, 종류별로 봅니다. 서버에 Claude API 키를 연결하면 AI에게 줄일 방법도 물어볼 수 있습니다.

## 바로 실행해 보기

계정이나 서버를 만들지 않고 샘플 데이터로 볼 수 있습니다. Node.js 22.13 이상과 휴대폰의 Expo Go(또는 시뮬레이터)가 필요합니다.

```bash
git clone https://github.com/choijunhuk/subscription_app.git
cd subscription_app/mobile
npm install
npm run test-app start
```

로그인 화면이 나오면 간편 로그인 버튼을 누르거나, 이메일 `you@example.com`과 비밀번호 `123456`을 넣습니다. 바꾼 내용은 앱을 닫으면 사라집니다.

### 테스트 버전과 본 버전

| | 테스트 버전 | 본 버전 |
|---|---|---|
| 켜기 | `npm run test-app start` | `npm start` |
| 데이터 | 앱에 든 샘플 | Supabase 서버 |
| 로그인 | 샘플 계정 | 이메일, 카카오·Google·네이버 |
| 앱 이름 | 구독 관리 테스트 | 구독 관리 |

두 앱은 ID가 달라 한 기기에 같이 설치할 수 있습니다. 한쪽을 빌드한 뒤 다른 쪽을 빌드할 때는 먼저 `npx expo prebuild --clean`(테스트 버전은 `npm run test-app -- prebuild --clean`)으로 `android`와 `ios` 폴더를 새로 만듭니다. 그러지 않으면 앞에서 쓴 ID가 그대로 남습니다. 본 버전은 `mobile/.env.example`을 `.env.local`로 복사해 Supabase 주소와 anon key를 넣은 뒤 켭니다. 서버와 간편 로그인을 준비하는 방법은 [backend/README.md](backend/README.md)에 있습니다.

공유 메뉴로 받기는 Expo Go에서 되지 않습니다. `npx expo run:android`(테스트 버전은 `npm run test-app run:android`)로 만든 앱에서 쓸 수 있습니다. 휴대폰에서 간편 로그인을 쓸 때도 이렇게 설치합니다. iPhone용 설정도 들어 있지만 아직 기기에서 확인하지 않았습니다.

## 구조

```mermaid
flowchart LR
  sms[결제 문자] --> app[앱<br/>문자 분석, 알림, 리포트]
  app <--> db[(Supabase<br/>로그인, 구독, 결제)]
  app --> fn[Edge Function] --> claude[Claude API]
  fn --> db
  app --> fx[환율 API]
```

- 결제 문자는 휴대폰 안에서만 읽습니다. 원문과 승인번호는 저장하지 않고, 카드번호는 끝 4자리만 저장합니다.
- 데이터베이스는 로그인한 사람에게 자기 데이터만 보여 줍니다(행 단위 보안).
- AI 분석은 버튼을 눌렀을 때만 합니다. 쓰고 있는 구독의 이름, 금액, 통화, 주기, 종류, 함께 내는 사람 수와 그것으로 계산한 1년 비용만 Claude에 보냅니다.
- 저장하는 정보와 지우는 방법은 [개인정보처리방침](docs/privacy.md)에 있습니다.

| 폴더 | 내용 |
|---|---|
| `mobile/` | 화면. Expo, React Native, TypeScript |
| `backend/src/` | 문자 분석, 반복 결제 찾기, 날짜 계산, 집계. 앱이 그대로 가져다 씁니다 |
| `backend/supabase/` | 테이블, 권한, 저장 함수, Edge Function |
| `backend/docs/` | [설계](backend/docs/spec.md), [앱과 서버의 약속](backend/docs/frontend-contract.md) |

## 검사

```bash
cd backend && npm install && npm run check   # 타입 검사와 단위 테스트
npm run db:start && npm run db:test          # 권한과 저장 함수 (Docker와 Supabase CLI 필요)
cd ../mobile && npx tsc --noEmit && npx expo lint
```

`main`에 합치기 전에 `tools/gate.sh`가 통과해야 합니다.

## 만든 사람

- [@kimjaemin0126-jpg](https://github.com/kimjaemin0126-jpg): 화면
- [@choijunhuk](https://github.com/choijunhuk): 백엔드
