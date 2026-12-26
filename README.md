# 🤖 강남 딜리버리 봇 (Gangnam Delivery Bot)

강남역 사거리 한복판에서 귀여운 배달 로봇(`deliverybot2.glb`)을 조종해 매장의 음식과 택배를 손님에게 안전하게 전달하는 **3D 웹 힐링 게임**입니다.

## ✨ 주요 특징

- **강남역 3D 월드**: 강남대로 6차선(중앙버스전용차로·버스정류장), 테헤란로 4차선, 강남역 9·10·11·12번 출구, 5개 픽업 매장, 고층 빌딩과 LED 전광판, 아침·노을·밤 시간대 전환
- **실시간 신호등 & 차량 회피**: 4방향 차량 신호등 및 8개 보행자 신호등(점멸 카운트다운), 서울 파란/초록 버스·서울 택시·승용차 AI
- **뚜껑 슬라이드 적재 연출**: 픽업·배달 시 `deliverybot2.glb`의 상단 뚜껑이 뒤로 슬라이드되어 열리며 3D 음식/택배가 적재함으로 쏙 들어가는 애니메이션
- **힐링 편의 요소**: 실시간 미니맵, 3D 길 안내 화살표, 안전 배달 보너스, 로봇 업그레이드, Web Audio 힐링 사운드

## 🎮 조작법

| 키 / 입력 | 기능 |
| --- | --- |
| `WASD` / `방향키` | 로봇 이동 |
| `Shift` | 부드러운 부스트 주행 |
| `E` | 로봇 뚜껑 수동 슬라이드 열기/닫기 |
| `Space` | 귀여운 "삐빅~" 로봇 인사 (주변 보행자 손 흔듦) |
| 마우스 드래그 / 휠 (`Q`, `R`) | 카메라 회전 / 줌 |

## 🚀 로컬 실행

```bash
npm install
npm run dev
```

브라우저에서 `http://localhost:5173` 에 접속합니다.

## ☁️ GitHub & Vercel 배포 방법

1. GitHub에 새 저장소(Repository)를 생성합니다.
2. 아래 명령어로 이 프로젝트를 GitHub에 푸시합니다:
   ```bash
   git remote add origin https://github.com/<본인아이디>/<저장소이름>.git
   git push -u origin main
   ```
3. [Vercel](https://vercel.com/new)에서 **Import Git Repository**로 방금 올린 GitHub 저장소를 선택합니다.
4. `vercel.json`이 이미 설정되어 있으므로 별도 설정 없이 **Deploy** 버튼만 누르면 바로 배포됩니다!
   - Framework Preset: `Vite`
   - Build Command: `npm run build`
   - Output Directory: `dist`
