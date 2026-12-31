# SILAB 홈페이지 유지보수 가이드

## 프로젝트 개요

가천대학교 스마트보안학과 **보안 지능 연구실(SILAB)** 공식 홈페이지.
- 도메인: `silab.ai.kr`
- 배포: GitHub Pages (CNAME 설정됨)
- 관리자 이메일: `kinjecs0@gmail.com`

---

## 기술 스택

| 항목 | 내용 |
|------|------|
| 프론트엔드 | 순수 HTML / CSS / JavaScript (프레임워크 없음) |
| 인증 | Firebase Authentication (이메일/비밀번호) |
| 데이터베이스 | Firebase Realtime Database |
| 이미지 저장 | Cloudinary (`dtgwtdf3q` / preset: `jfwl9ton`) |
| 아이콘 | Font Awesome 6.7.2 (CDN) |
| 글꼴 | Paperlogy (jsDelivr projectnoonnu, common.css @font-face) + 테마의 숫자·날짜는 IBM Plex Mono |
| Firebase SDK | v8.10.1 (CDN, compat 방식) |

---

## 파일 구조

**2026-07 개편: 페이지별 폴더 구조.** 각 페이지는 자기 폴더 안에 `.html/.css/.js`를 둔다(예: `members/members.html`). **홈(index)·공유파일·CNAME은 root 유지.** 페이지 URL은 `silab.ai.kr/members/members.html` 형태다(기존 평면 `members.html`에서 변경됨 → 옛 외부 링크·북마크는 깨질 수 있음).

⚠**모든 경로는 root 절대경로**(`/members/members.html`, `/common.css`)로 작성한다. 상대경로(`./x.html`)를 쓰면 폴더 깊이 때문에 깨진다. 새 페이지 추가 시에도 nav·자산·교차CSS를 전부 `/폴더/파일` 형태로.

```
Silab/
├── index.html / index.css / index.js       # 홈 (root 필수 — Pages 진입점)
├── common.css / common.js / config.js       # 전 페이지 공유 (root, /common.css 로 참조)
├── silab-logo.svg                           # 연구실 로고 벡터(상단 메뉴·푸터 <img>, 2026-12 image.png 외곽선을 추적해 만듦 — 글자는 벡터, 방패는 벡터 클립+그라데이션 이미지)
├── image.png                                # 예전 로고 비트맵 (favicon 으로만 사용)
├── gachon-logo.png                          # 가천대학교 로고 (푸터 .footer-univ, 흰색 단색으로 표시·학교 홈페이지 링크)
├── CNAME                                    # GitHub Pages 도메인 설정 (root 필수)
├── members/    (members.html/.css/.js)      # 연구원 소개 (파트타임 카드는 사진·연구분야 생략)
├── research/   · projects/ · project/       # 연구/프로젝트 목록·상세(project-editor.js 포함)
├── Publication/ · photo/ · news/            # 논문 / 활동사진 / 뉴스검색
├── performance/ · member-performance/ · team-performance/   # 실적
├── worklog/    (worklog.css만 남음)          # labnote 가 공유하는 스타일 — 페이지는 삭제됨
├── labnote/    (SILab 업무관리 허브)         # 트리 메뉴·텍스트창·캘린더·임베드
├── database.rules.json                      # Realtime Database 규칙 사본 (콘솔에 붙여넣어 게시)
├── roster/     (roster.html/.css/.js)       # Lab 인원 기본 정보 (로그인 전용·개인정보)
├── index_preview/ · batch_upload/           # 홈 미리보기 / 일괄 업로드 도구
└── worker/     (news-proxy.js + README)     # Cloudflare Worker 프록시 (네이버 키 보관)
```

- **nav 활성화**(common.js)는 URL의 **파일명**으로 판정(`pathname.split('/').pop()`)하므로 폴더 구조에서도 동작. navAlias 키도 파일명 기준.
- **labnote 내부 링크**: 기본값은 새 절대경로. 예전에 저장된 짧은 링크(`members.html` 등)는 `LN_PAGE_MOVES` 매핑(`resolveLink()`)으로 자동 변환.
- **2026-10 삭제된 페이지**: 업무보드(worklog)·개인별 평가(worklog-eval)·예산관리(budget)·연구활동비 집행(activity)·학생 인건비(payroll). 코드·Firebase 데이터(`/budget` `/activity` `/payroll` `/worklog`)·DB 규칙 모두 제거됨. 업무관리 드롭다운은 **SILab 업무관리 + Performance 2개**만 남음.

---

## 페이지별 역할

- **격자 배경 영상(2026-12)** — 공개 페이지(`#themeLight` 가 있는 페이지)의 제목 띠(`.page-hero`/`.page-header`)와 footer 뒤에 `/grid-video.mp4`(+`grid-video-poster.jpg`, 소리 없는 8초 격자 네트워크 영상)가 깔린다. common.js `initGridBg` 가 `.grid-bg` 를 끼워 넣고 common.css `.has-grid-bg` 가 모양·밝은 글자색을 정한다. 업무관리 페이지(theme-work.css)는 footer 에만 넣고(2026-12 요청), `?embed=1` 에는 넣지 않는다. 홈 영상과 마찬가지로 '움직임 줄이기' 설정과 상관없이 항상 재생한다(2026-12 요청). 영상을 바꾸면 common.js 안의 `?v=` 를 올릴 것.
- **index**: **홈 영상(2026-12)** — 히어로 윗줄(제목 + 현황 콘솔) 뒤에 화면 폭 가득 깔리는 배경 영상이다(2026-12 요청: 따로 칸을 두면 자리를 너무 차지함). 배치·어둡게 누르는 막·그 위 밝은 글자색은 전부 index.css 의 `.hero-section.on-video` 규칙이고, `--hv-top` 은 theme-console*.css 의 `.hero-section` padding-top 과 같아야 한다. `#heroVideo`(`/hero-video.mp4` + `hero-video-poster.jpg`, Dreamina Seedance 로 만든 소리 없는 8초 개념 영상: 관제실 벽면 세계 지도에 붉은 공격이 들어오고 AI 스캔 뒤 파랗게 차단되는 장면). 사진 슬라이더와 무관하게 화면에 보일 때만 혼자 반복 재생하고(index.js `initHeroVideo`) — 영상을 바꾸면 index.html 의 `?v=` 를 같이 고칠 것. 2026-12 요청으로 영상 위 단계 자막과 'AI 생성' 설명줄은 넣지 않고(글자 없이 영상만), 사진 슬라이드에 섞지 않는다 + 메인 이미지 슬라이더 + 주요 연구분야 카드 + ⚠**건수·통계(구성원 수·논문 수·특허 수 등)는 홈에 표시하지 않는다(2026-11 교수님 지시)** — 히어로의 '연구실 현황' 콘솔(관제 테마에서만 보임, `renderHeroLog`)도 연구 분야·최근 수상·최근 착수 과제 목록만 보여준다 + **최근 논문 3건**(**`publications/sci`만** — 2026-11 요청으로 KCI/학회 제외 — Publication 페이지와 같은 `publicationId` 숫자 내림차순으로 정렬한 상위 3건 — ⚠논문엔 `year` 필드가 없으니 year로 정렬하지 말 것, 연도 표시는 저널란의 `(2026.11)` 표기에서 추출) + **진행 중인 프로젝트**(`current projects` 전부, 과제 번호 `[PJ53]`/`[P52]` 내림차순 — 새 과제엔 `displayOrder`가 없어 그걸로 정렬하면 맨 아래에 붙음).
- **members**: 교수/학생 프로필 (사진, 소속, 연구분야). 카드는 **원래 디자인(원형 사진 + 직책·연구분야·학위 줄)을 유지**한다 — 2026-11 세로형·라벨 제거 정리를 해 봤다가 요청으로 되돌림. 색만 관제 테마(theme-console.css Members 블록)가 덮는다. 사진이 없거나 깨지면 `/members/default-avatar.svg`(기본 얼굴 그림)를 쓴다. ⚠`onerror`에서 다른 그림으로 바꿀 땐 반드시 `this.onerror=null`을 먼저 — 2026-11까지 대체 그림 경로(`./members_img/f4.png`)가 없는 파일이라 404 → onerror → 같은 주소 재요청이 끝없이 돌았고, 구성원 페이지를 열어 둔 것만으로 GitHub Pages가 연구실 IP에 429(Rate limit)를 걸었다.
- **research**: 연구 주제 상세 설명. 카드(2026-11 정리): 도식 이미지는 가로로 긴 그림이라 흰 판 위에 전체가 보이게(object-fit: contain), Cloudinary 줄인 크기 900/1800px srcset(`diagramAttrs`). 카드를 누르면 같은 카드를 복제해 상세 창에 보여준다.
- **projects**: 연구과제/프로젝트 목록 (연도별)
- **Publication**: 논문 목록 (SCI/KCI 등 구분). **목록 모양(2026-11)**: 한 줄 = 번호 | 제목·저자·게재처(+수상 배지·1장 요약 버튼) | 게재 연월. 연월은 `pubDateOf()`(괄호 속 날짜 → 연.월 → 단독 연도 순, 쪽수 '1919~1935' 제외), 게재처의 날짜만 든 괄호는 `pubVenueOf()`가 뗀다. ⚠**수정 폼은 화면 글자가 아니라 `data-pub-*`(원본 값)을 읽는다** — 목록 마크업을 바꿀 때 이 속성들을 유지할 것. **논문 1장 요약([Summary])**: 2026-11 요청으로 2025년~ SCIE 논문은 목록에 `[Summary]` 링크가 뜨고, 클릭하면 **현재 화면 위 모달(iframe)** 로 `Publication/summary/P###.html` 이 열린다(단독 URL로도 열림, 모달 상단에 새 탭 열기 버튼). 요약 페이지는 정적 HTML(공통 `summary/summary.css`, 그림은 `summary/img/`)이고 **`Publication.js` 의 `SUMMARY_PAGES` 목록에 번호가 있는 논문만** 링크가 표시됨 → 새 요약은 `P229.html` 을 복사해 내용만 바꾸고 목록에 번호 추가. Summary 가 있는 논문은 예전 `project page` 링크(`projectUrl`/`PROJECT_PAGE_MAP`)를 표시하지 않는다. P229 는 교수님이 주신 PDF 요약을 옮긴 것, 나머지(P187·P196·P212·P190)는 공개 원문 기반 AI 초안(하단에 '저자 검토 전 초안' 표기).
- **photo** (Other Activities): 워크숍, 학회 등 활동 사진 갤러리 + 특허·수상 목록. **목록 모양(2026-11)**: 특허 = 번호 | 명칭 + 등록번호 | 연월(`splitPatent()`가 '명칭, (10-2846030, 2025.8)'을 나눔), 수상 = 대회명 + 상 이름 배지(highlight) + 수상자 | 연월(`splitAward()`). 연도·카테고리 카드는 큰 사진 1 + 작은 사진 2 묶음. ⚠**수정 폼은 화면 글자가 아니라 `data-raw-number`/`data-raw-content`/`data-raw-highlight`(원본 값)을 읽는다** — 마크업을 바꿀 때 유지할 것. **사진 크기(2026-11 성능)**: 업로드 원본(6000×4000, 장당 ~5MB)을 썸네일에 그대로 써서 사진 탭이 매우 무거웠다(첫 화면만 ~49MB) → `cldImg(url, 변환)`이 Cloudinary 주소 `/image/upload/` 뒤에 변환을 넣어 필요한 크기만 받는다. 한 크기만 주면 고해상도 화면(배율 150~200%)에서 흐려서 `srcset`으로 크기별 주소를 같이 주고 브라우저가 고른다: 연도·카테고리 카드 400/800px, 갤러리 카드 640/1280px(q_auto:best), 크게 보기 1280/1920/2560px. **홈 슬라이드도 같은 방식**(index.js `CLD_SLIDE`, 1280/1920/2560px, 관리자 순서 창 미리보기는 160px)(원본은 보존, `dataset.src`·사진 찾기는 원본 주소 그대로). 줄인 사진은 처음 요청 때 Cloudinary가 만들어 저장하므로 새 사진은 첫 표시가 잠깐 느릴 수 있다. 섹션 등장 효과는 스크롤 처리기 대신 IntersectionObserver. 크게 보기 창은 열 때 앞뒤 사진(±1, +2)을 같은 srcset 으로 미리 받고 디코딩해 둬서(`preloadAround`) 다음·이전이 바로 뜬다. **수상 정렬은 `awardSortKey()`** — 내용 끝의 `(2025.6)` 같은 표기를 우선, 없으면 `date` 필드. ⚠예전엔 수정 폼의 날짜칸이 항상 숨겨져 있어 수정할 때마다 `date`가 오늘로 덮어써졌음(2026-10 수정: 기존 날짜 프리필 + 비우면 유지). 그래서 DB의 `date`는 일부 틀려 있고 내용 속 날짜가 정답.
- **news** (보안 뉴스 검색): **공개 페이지(로그인 불필요)** — nav의 News 링크도 전 페이지에서 항상 노출, '키워드 채널 편집' 관리자 패널만 로그인(관리자 UID 2계정) 시 표시. 네이버 뉴스 검색 API 기반 뉴스 검색. 결과는 **3단 고정 카드 그리드**(≤1024px 2단, ≤768px 1단, 24건씩). 카드는 언론사·시간(맨 위 한 줄) → 제목 → 요약 **3줄** 클램프(2026-11 정리, 예전 5줄). ⚠제목이 '...'로 잘리는 건 네이버 API 자체 절단이라 프론트에서 못 늘림(카드 CSS엔 제목 줄수 제한 없음). 기본 키워드는 연구주제 정렬(LLM 보안·AI 에이전트 보안·프롬프트 인젝션·AI 레드팀·보안관제·엔드포인트 보안·위협 인텔리전스·APT 공격·침해사고). GitHub Pages는 정적이라 네이버 API 직접 호출 불가(CORS + Secret 노출) → **Cloudflare Worker(`worker/news-proxy.js`)가 중계**하고 네이버 키는 Worker 비밀 변수에만 저장(저장소에 키 없음). `news.js` 상단 `NEWS_PROXY_URL`에 Worker 주소 입력 필요(배포 절차는 `worker/README.md`). 검색창+정렬(최신/정확도)+더보기 페이지네이션, 키워드 채널 칩은 `news/keywords`(Firebase)에서 로드(규칙 미설정 시 `DEFAULT_KEYWORDS` 사용), 관리자 로그인 시 '키워드 채널 편집' 가능 — DB 규칙에 `news` 노드 read true / write 관리자 허용 필요. API 응답의 `<b>` 강조는 template 기반 `sanitizeApiHtml()`로 XSS 없이 유지. 무료 한도: 네이버 25,000회/일, Worker 100,000회/일(같은 검색어 5분 에지 캐시).
- **labnote** (Lab 노트): (로그인 전용) 교수님 초안(`test.html`)의 트리 메뉴 + 자유 텍스트창 양식을 준용한 **원포인트 업무 허브**. 회의/논의 내용을 서식 유지 텍스트창에 편하게 기재하고 추후 이어서 논의. 좌측 3단 트리(메뉴 group > 서브탭 item > 세부 sub, 각 단계 모두 본문 보유) + 우측 contenteditable 편집창(B/U/S·글자색·배경색·**글자크기(px 절대값)**·서식지우기 + 📅오늘 날짜 머리글은 **맨 위**에 삽입=주간보고 '최근 날짜가 위로' 규칙 + 편집창 전용 A±글자크기 localStorage `ln_edfs`). **맞춤법 검사 끔**(spellcheck=false). 메뉴/서브탭/세부는 ＋추가·⋯팝업(이름변경/링크지정/삭제)·드래그로 순서변경·다른 부모로 이동. 서브탭·세부에 **링크 지정** 가능(외부 URL 새 탭 / 내부 페이지 예: `members.html` 현재 탭) → 트리 라벨 클릭 시 바로 이동, 본문엔 '열기' 카드. 기본 메뉴 6종(주간보고, 연구논의, 논문·특허 관리[논문 제출처 링크], Projects(90), 실적평가(91)[개인별 실적 전반→member-performance 링크], 기타관리(99)[운영정책·구성원→members·주소록→구글시트·인원 기본 정보→roster])은 `labnote` 노드가 비었을 때만 자동 생성(`LN_DEFAULT_GROUPS`), 이후 자유 편집. **이미 저장된 트리에 대한 소급 반영 2가지**: (1) 이름에 '주소록'이 들어가고 링크가 비어 있으면 `LN_ADDRBOOK_URL`(구글시트) 자동 연결 — `addrRetro()`, normalize에서 매 로드마다(이미 링크가 있으면 손 안 댐), (2) '기타관리'에 **Lab 인원 기본 정보**(`/roster/roster.html`) 항목 추가 — `ensureRosterItem()`, `labnote/rosterItemAdded` 플래그로 **최초 1회만**(나중에 지우면 다시 안 생김). 메뉴 **맨 위 고정: Drive**(구글 드라이브 링크 새 탭, 2026-10 교수님 요청으로 하단→상단) · 하단 고정: **Lab 캘린더**(월간 뷰, 날짜칸 클릭→휴가/출장/세미나/기타 일정 추가, 일정 클릭→수정/삭제, `data.calendar` 배열). 저장(2026-07 동시편집 개편): **본문 내용은 노드 id별 경로 `labnote/bodies/{id}`에 개별 저장**(그룹/서브탭 `body`, 세부 `text`) — 여러 명이 서로 다른 서브탭을 편집해도 다른 경로에 기록되어 덮어쓰기 없음. **트리 뼈대(이름·순서·색·링크·잠금)는 본문을 뺀 `labnote/groups`**(skeleton), 캘린더는 `labnote/calendar`. 편집 종류별로 예약 후 0.8초 디바운스 `flushSave()`로 경로별 `update`. 인메모리 `data`는 여전히 배열 구조(로드 시 `mergeBodies`로 bodies를 노드에 병합, 저장 시 `skeleton()`으로 본문 분리). **우측 편집창 제목줄의 [저장] 버튼**은 현재 노드 본문만 즉시 저장(`lnSaveOne`), 상단 [저장]은 예약분 즉시 flush. **최초 1회 마이그레이션**(`migrateBodies`, `labnote/bodiesMigrated` 플래그): 트리 안에 있던 구버전 본문을 bodies 경로로 안전 복사(손실 없음, 구버전 데이터는 로드 시 폴백으로도 읽힘). JSON 내보내기/불러오기(초안 `test.json`의 `{knowledge:{groups}}` 형식 호환, 불러오기는 `saveEverything`로 전체 교체). ⚠**DB 규칙 필요**: `labnote` 노드(및 그 하위 `bodies`) read/write를 ADMIN_UID+ROOT_UID에 허용해야 저장/로드됨 — 규칙을 `labnote` 부모에 걸었으면 하위 `bodies`는 자동 상속(추가 작업 불필요), 자식 단위로 걸었으면 `labnote/bodies` 규칙을 별도 추가. 메뉴는 `.nav-perf`로 로그인 시에만 노출(업무관리 드롭다운 첫 항목).
- **labnote 글자 크기(2026-08 개편)**: **작게(12px) / 중간(=기본) / 크게(20px) 3단계**(`LN_SIZE_SMALL/LARGE`) — px 목록으로 되돌리지 말 것(사용자가 단순화 요청). ⚠**`execCommand('fontSize')`는 어떤 형태로든 금지**: 브라우저가 마킹을 어느 태그에 얹을지(새 span/기존 `<b>`/`<font>`…) 예측이 안 돼 서식 조합에 따라 되다 안 되다 했고, 커서만 있을 때는 '다음 입력 스타일'(xxx-large=48px)이 새는 버그도 있었다 — 두 방식(1~7 단계, fontSize 7 마킹+스캔) 모두 실패한 이력 있음. 지금은 `applySizeToSelection(px|null)`이 **선택 경계 텍스트 노드를 `splitText`로 쪼개고, 선택에 완전히 든 텍스트 노드마다 전용 span을 확보해 직접 `font-size:Npx`를 넣는다**(단독 SPAN/FONT는 재사용하며 `size` 속성만 제거 — color 보존, `<b>` 등은 안에 새 span). '중간'은 크기 지정 제거이되, 부분 선택으로 못 쪼갠 **조상에 크기가 남아 있으면 그 기기의 `edFontSize()`를 명시**(안 하면 조상 크기를 물려받음). 적용 후 선택을 복원해 연달아 바꿔볼 수 있다. `syncFontSel()`은 커서 위치 크기를 3단계로 환산해 표시(≤13 작게, ≥18 크게, 그 외 중간; 옛 `<font size>`는 `LN_LEGACY_PX` 매핑). ⚠UI는 **드롭다운이 아니라 버튼 3개**(`.ln-tb.size-btn`, data-size, 눌림표시 `.on`) — 드롭다운은 표시된 값과 같은 항목을 다시 골라도 change가 안 떠서 "옛 큰 글자를 선택하고 크게를 골랐는데 아무 일도 없는" 증상이 났었다(셀렉트로 되돌리지 말 것). 버튼은 툴바 공통 mousedown preventDefault 덕에 눌러도 편집창 선택이 안 풀린다. 셀렉트를 클릭하면 편집창 선택이 풀리므로 `mousedown`에서 Range를 저장해 `change` 때 복원한다. 직접 DOM을 고치므로 input 이벤트가 안 떠서 `rtSync()`를 수동 호출해야 저장이 예약된다. ⚠**커서만 있을 때(선택 없음)는 절대 `markSelection()`(execCommand) 경로를 타면 안 된다** — 감쌀 게 없어 아무 일도 없는 듯 보이지만 브라우저가 '다음 입력 스타일'로 xxx-large(48px)를 기억해 이어 타이핑하는 글자가 거대해진다(실제 발생했던 버그). 커서 전용 경로: px 선택 시 `caretSpanWithSize()`가 폭 0 공백(U+200B)을 크기 span으로 넣어 "고르고 이어서 쓰기"가 되게 하고, '기본' 선택 시 `caretEscapeSize()`가 크기 span을 커서 자리에서 둘로 쪼개 밖으로 나온다. U+200B와 빈 span은 저장 시 `cleanHtml()`로 걸러내고(화면 DOM은 유지), 백스페이스가 U+200B에 걸려 헛돌지 않게 keydown에서 선제거한다. 소스에 U+200B는 리터럴 금지, `​` 이스케이프만. A±(`ln_edfs`)는 **크기를 지정하지 않은 글자에만** 걸리는 기본 크기(기기별 localStorage).
- **labnote 2026-07 개편**: 페이지명 **"SILab 업무관리"**(파일명은 labnote.* 유지, nav/H1/title 변경) — 랩 업무 단일 기준. 메뉴 점 대신 **번호**(1/1-1/1-1-1, 드래그 시 자동). **모든 링크 항목은 클릭 시 우측 본문에 iframe 임베드가 기본**(`openNew:true`만 새 창 이동, ⋯메뉴로 전환). 구버전 `embed` 플래그는 normalize에서 제거. 외부 구글시트는 X-Frame-Options로 막힐 수 있어 '새 탭' 폴백. 임베드 제목줄(및 전체화면)의 **새로고침** 버튼은 `reloadEmbed()`로 **iframe만** 다시 불러온다(바깥 페이지 유지) — 같은 출처면 `contentWindow.location.reload()`, 외부 사이트는 cross-origin이라 `src` 재지정(처음 주소로 돌아감). 캘린더 **시작~종료일**(여러날)+색상(휴가 노랑/출장 연두/세미나 파랑/기타 검정). 날짜 칸에는 **3건까지만** 표시하고 나머지는 `+N건 더 보기` → 클릭 시 `openDayPop()`이 **그날 전체 목록** 팝오버를 띄운다(항목 클릭=수정, 추가 버튼 포함). 예전엔 `+N건 더`가 클릭 안 되는 라벨이라 4번째부터 볼 방법이 없었음. ⚠`openDayPop`의 항목/추가 버튼 핸들러에는 **`stopPropagation` 필수** — `openEvPop`이 팝오버 innerHTML을 갈아끼우면 눌린 버튼이 DOM에서 떨어져 나가고, 계속 올라간 클릭을 문서의 바깥클릭 감지가 '팝오버 밖'으로 판정해 방금 연 창을 즉시 닫아버린다(실제 발생). 팝오버 위치는 `placeEvPop()` 공통 함수(아래 좁으면 위로 뒤집고, 그래도 넘치면 화면 안으로 클램프). 폭 1680px·툴바 한 줄·첫 로드 시 첫 메뉴 자동선택. **권한(UI 레벨)**: 그룹 `ownerOnly`(Lab 세미나·연구논의·실적평가) → `ROOT_UID`만 편집, 그 외 계정 보기 전용(⋯/드래그/툴바 숨김). 소유자는 ⋯로 잠금 토글. UI 레벨이라 서버 강제는 아님.
- **labnote 2026-10 메뉴 재배치(교수님 지시)**: 그룹에 **`num`(번호 직접 지정)** 필드 추가 — 비우면 순서대로 1,2,3…, 지정하면 그 번호(서브탭·세부도 `90-1`, `90-1-1` 식으로 따라감). ⋯메뉴 → **🔢 번호 지정**. 운영 중심 3개(1 주간보고 · 2 연구논의 · 3 논문/특허 관리) + 참고관리용(90 Projects · 91 실적평가 · 99 기타관리), `Lab 세미나`·`Lab 수시업무`는 삭제. 실제 데이터 반영은 **최초 1회 마이그레이션 `reorgMenu2026_10()`**(플래그 `labnote/menuReorg2026_10`, id 우선·이름 폴백 매칭, 서브탭이 생긴 메뉴는 삭제 대신 뒤로 보냄, bodies 는 안 건드림 → 삭제된 메뉴 본문은 `labnote/bodies/{id}` 에 남아 복구 가능). 관리자 누구든 처음 페이지를 열 때 한 번 실행된다.
- **roster** (Lab 인원 기본 정보): (로그인 전용, ADMIN_UID+ROOT_UID) 구성원 인적사항 표. labnote **기타관리 > Lab 인원 기본 정보**에서 iframe으로 열린다. ⚠**개인정보 페이지**(전화번호·생년월일·과학기술인번호) — 저장소가 공개(GitHub Pages)라 **실데이터는 절대 코드에 넣지 않고 Firebase에만** 둔다(공개 저장소라 실데이터 커밋 금지). DB 경로 `labnote/roster` = `{members:[...], updatedAt}` — **labnote 노드 규칙을 상속하므로 Firebase 규칙 추가 작업 불필요**(labnote.js는 groups/bodies/calendar만 `update()`해서 roster를 안 건드림). **한 페이지 안에서 재학 / 졸업 / 파트 3개 탭**으로 나뉜다(별도 페이지·nav 서브탭이 아니라 `state.group` + `.rs-tabs`). 멤버마다 `group: current|alumni|part`, group 없던 구버전 데이터는 `current`로 본다. 검색·직위칩·정렬·열 일괄 입력·인원수는 **모두 현재 탭 범위**에서만 동작하고, CSV 가져오기는 대상 탭을 골라서 넣는다(전체 교체도 그 탭만). **같은 이름이 다른 탭에 동시에 존재할 수 있다**(졸업생이 파트로 다시 참여 — 이현우·김수정·김진강·황찬웅) → 병합은 반드시 `group`이 같은 것끼리만.
기능: 검색·직위 필터 칩·**주요 항목만/전체 항목** 토글·**민감정보 가리기**(화면 공유용 마스킹)·인원 추가/수정/삭제(모달의 '구분' 셀렉트로 탭 이동 가능)·**열 추가**·**열 일괄 입력**·**CSV 가져오기**. ⚠CSV 내보내기는 없다(요청으로 제거된 상태 유지). CSV 가져오기는 노션 표 내보내기용 — 첫 줄 머리글 이름으로 열을 매핑하므로 **열 순서 무관**, 인식 못한 머리글은 미리보기에 '무시된 열'로 표시. **파트 표에만 있는 `소속!` 열 → `org`(소속기관, KISA·KISTI·앰진 등)**이고 `only:'part'`라 파트 탭에서만 열이 보인다(`소속`=`dept`와 정확 일치로 구분). 데이터 입력은 CSV 외에 **열 단위 붙여넣기**도 된다: 머리글의 `⋯` → **열 일괄 입력** → 엑셀·노션에서 복사한 열을 붙여넣으면 표에 보이는 순서대로 채워진다. **이름 열**은 줄이 인원보다 많으면 그만큼 인원을 새로 만든다(= 최초 입력 경로, 빈 줄은 건너뜀). 탭(`\t`)이 섞이면 그 열부터 오른쪽으로 여러 열을 한 번에 채운다. **기본 정렬은 Lab 활동기간 오름차순**(먼저 들어온 사람이 위, `periodKey()`가 `2023.06 ~`/`2024 ~`/`26.06~` 같은 제각각 표기에서 시작 시점을 YYYYMM으로 뽑음, 값 없으면 맨 뒤) · **기본 보기는 전체 항목**(compact=false). ⚠**정렬값이 같으면 `0`을 돌려 입력 순서를 유지**한다(`filtered()`) — 열 단위 붙여넣기라 화면 순서가 바뀌면 값이 엉뚱한 사람에게 들어간다. 특히 이름만 붙여넣은 직후엔 활동기간이 전부 비어 동점이 되는데, 여기서 이름순 같은 걸로 재정렬하면 이어서 붙여넣는 전화번호·이메일이 전부 어긋난다(실제로 그렇게 만들었다가 고침). 모달은 현재 정렬 기준을 알려주고 `적용 미리보기`로 `이름 ← 값` 대응을 보여준다. 필터·검색 중이면 별도 경고. **추가 열**은 `state.columns`(`{id,label}`)에 정의하고 값은 멤버의 `ext:{열id:값}`에 저장 — 기본 열과 달리 '주요 항목만' 보기에서도 항상 보이며, 머리글 ⋯로 이름변경·삭제(삭제 시 `ext` 값도 정리). 이메일 `mailto:` 접두어·전화번호 형식·앞뒤 공백은 입력 시 자동 정리(`normVal()`). 생일은 YYMMDD 6자리 저장 → 화면에 `YYYY-MM-DD`로 변환(50 이상은 19xx). 첫 사용 시 비어 있으므로 이름 열 일괄 입력으로 인원을 먼저 만들어야 한다.
- **nav 구조**: 로그인 전용 메뉴는 **업무관리 드롭다운 하나**(`.nav-drop.nav-perf`, common.css)로 통합 — 하위에 SILab 업무관리(labnote)/Performance(performance) 2개. 드롭다운 버튼 자체는 labnote 로 연결. 데스크톱은 hover로 펼침, 모바일(≤768px)은 항상 펼침. 하위 페이지 활성 시 부모 버튼도 active(common.js). 별칭: member-/team-performance→performance.
- **출퇴근 메뉴(2026-12)**: 업무관리 다음에 `.nav-perf` 링크 **출퇴근**(`https://silab-commute.web.app/`, 별도 Firebase 프로젝트 `silab-commute`의 웹앱, 저장소 Sw4381/silab-commute). 로그인 전용 메뉴라 ADMIN/ROOT 계정으로 로그인했을 때만 보인다(학생은 홈페이지에 로그인하지 않으므로 직접 주소·홈 화면 아이콘으로 연다). 출퇴근 앱은 자체 구글 로그인(가천대 계정)을 쓰고, 생김새는 theme-work.css 토큰(#eef2f7 격자·흰 판·#0a6cbf·Paperlogy·어두운 상단 띠)을 그대로 옮겨 맞춰 두었다. 메뉴를 바꿀 때는 업무관리 링크가 있는 모든 페이지 html의 nav를 같이 고칠 것(현재 13개).
- **performance**: (로그인 전용) 과제별 연차 실적 요구사항(목표) 입력 + 실적 등록 → 달성/목표 자동 집계 대시보드. 로그아웃 시 내용 비공개, 메뉴(`.nav-perf`)도 숨김. DB 경로: `performance/{과제}/{meta, rows, achievements}`, 논문/특허 트래커는 `performance/__track__/{papers, patents, meta}`
- **member-performance** (멤버 실적): (로그인 전용, 읽기 전용) 현재 구성원(`members/{phd,ms,bs}`, 파트타임·졸업생·교수 제외)별로 논문·특허·수상을 종합 집계. **별도 입력 없이** 기존 DB를 재집계:
    - 논문/수상: `publications/{sci,kci,other}` — `sci`→SCI, `kci`→KCI, `other`→Conference(저널명 한글 포함 시 국내, 아니면 국외). 논문 `award` 필드가 있으면 수상 1건. 저자 귀속은 **정확 일치만** 인정(부분일치 제외): 한글은 이름 완전일치, 영문/이니셜은 멤버 별칭과 정규화 후 완전일치. `authors` 첫 항목이면 1저자. ⚠**동명이인은 이름 뒤 영문 접미로 구분**(예: `이주영(Ju Young Lee)` / `이주영B(Joo Young Lee)`) — `korName()`이 한글 뒤 1~2자 영문 접미를 키에 유지하므로 저자란에 `이주영B`라고 적어야 B에게 집계되고, `이주영`만 적으면 원래 이주영에게만 간다(2026-11 수정 전엔 접미를 버려 둘 다에 중복 집계됐음). 영문 이니셜 별칭(J.Y. Lee)은 둘이 같아지니 동명이인에겐 풀네임 별칭만 등록할 것.
    - 저자 표기(별칭): `memberPerfAliases/{memberKey}` = "Lee Seon Woo; S.W. Lee; L.S.W" 형식 문자열. **DB 규칙에 관리자 read/write 허용 필요**(최상위 노드는 기본 read 거부). 페이지 상단 '저자 표기 관리' 버튼으로 편집. SCI 등 영문 저자 논문은 여기에 영문 표기를 등록해야 멤버에 집계됨. 미매칭 논문은 '미배정' 섹션에 표시.
    - 특허: `performance/__track__/patents` — label 발명자 토큰을 구성원 이름과 매칭(미매칭은 '미배정' 표시).
    - 수상: `awards` 노드 content의 `" - "` 앞 수상자 명단에서 **첫 번째(대표 수상자)만** 집계·점수 반영(2026-10 교수님 요청). 공동 수상자는 표·카드·점수 어디에도 안 들어감.
    - 실적 점수 = Σ(항목 가중치 × 저자 가중치). 항목: SCI 3.0 / KCI 1.5 / 국제컨퍼 1.5 / 국내컨퍼 1.0 / 특허등록 2.0 / 특허출원 1.0 / 수상 1.0. 저자: 1저자 1.0 / 공저 0.3. 가중치는 `member-performance.js`의 `W`, `AW` 상수에서 수정.
    - 메뉴는 `.nav-perf` 클래스로 로그인 시에만 노출.
- **team-performance** (팀별 실적): (로그인 전용) `teams/{key}` = `{name, area, leader, members:[memberKey], order}` 팀을 만들고, **멤버 실적 페이지의 멤버별 수치·실적 점수를 팀원끼리 그대로 더해** 보여준다(멤버가 여러 팀이면 각 팀에 중복 합산, 같은 팀원 둘이 공저한 논문도 2건). ⚠**멤버별 집계 코드(이름 매칭 `korName` 등·수상 대표 수상자만·`SCORE` 점수표)는 `member-performance.js` 복사본**이라 한쪽을 고치면 반드시 다른 쪽도 맞출 것 — 2026-11 전엔 팀 페이지만 공동 수상자까지 세고 동명이인 접미도 버려서 멤버 합과 안 맞았음(수상 37 vs 19건).

---

## 관리자 기능

로그인 후 각 페이지에 **관리자 패널**이 표시되며, Firebase DB를 통해 콘텐츠를 CRUD한다.
- 인증: Firebase Auth 이메일 로그인, `ALLOWED_EMAIL` 상수로 단일 계정 제한
- 이미지 업로드: Cloudinary unsigned upload (직접 브라우저 → Cloudinary)
- 데이터 저장: Firebase Realtime Database (JSON 트리 구조)

---

## 수정 시 주의사항

### 공통
- `common.css`는 모든 페이지에서 공유하므로 변경 시 전체 페이지 영향 확인
- **테마 2종(2026-11)**: 공개 페이지(홈·Members·Research·Projects·과제 상세·Publications·Other Activities·News)는 `<head>` 끝에서 **`/theme-console.css`**(보안 관제 화면풍: 조준선 꺾쇠·`>` 프롬프트 제목·고정폭 숫자. **2026-11 말 요청으로 바탕을 업무관리와 같은 밝은 작업면(#eef2f7+옅은 격자, 흰 판, 진한 파랑 #0a6cbf)으로 바꿈** — 상단 메뉴·푸터와 홈 '연구실 현황' 콘솔만 어두운 남색 유지(콘솔은 `.hero-console` 안에서 `--c-*` 토큰을 어두운 값으로 재정의). 어두운 밤바탕 버전은 **`/theme-console-dark.css`**(git 태그 `console-dark-design` 에서 꺼냄). **2026-12 밝게/어둡게 선택 기능**: 각 공개 페이지 `<head>` 에 `#themeLight`(theme-console.css)·`#themeDark`(theme-console-dark.css, 평소 `media="not all"`) 두 링크 + 그리기 전에 localStorage `silab-theme` 을 읽어 media 를 바꾸는 한 줄 스크립트. 상단 메뉴의 해/달 버튼은 common.js 가 `#themeDark` 있는 페이지에만 붙인다(모양은 common.css `.theme-toggle`). 논문 요약(P*.html)은 `summary-dark.css` 를 같은 방식으로 켠다. ⚠두 테마 파일은 선택자가 같으니 한쪽을 고치면 다른 쪽도 같이 볼 것)를, 로그인 전용 도구(labnote·performance·member-/team-performance·roster)는 **`/theme-work.css`**(같은 어두운 상단 메뉴·푸터 + 흰 작업 영역, 교수님이 직접 보는 화면이라 **가시성 우선**: 글자 크게·대비 높게·선택 상태는 색 채움)를 각 페이지 css **뒤에** 불러온다. **업무관리 어두운 화면(2026-12)**: theme-work.css 뒤에 `#themeDark`(`/theme-work-dark/<페이지>.css`, 평소 `media="not all"`)가 덮어쓰기로 붙고 같은 해/달 버튼으로 켠다(밝은 링크는 그대로 둠). 이 css 들은 **`theme-work-dark/make.py` 가 자동 생성**한다 — 각 페이지가 불러오는 css 를 순서대로 읽어 색 선언만 같은 선택자로 다시 쓰며 밝기를 뒤집고(색상은 유지, 상단 메뉴·푸터·창 제목 띠 등 이미 어두운 곳은 제외), 끝에 손으로 다듬은 TAIL 을 붙인다. ⚠**업무관리 쪽 css(common.css·worklog·labnote·performance·member-/team-performance·roster css·theme-work.css)를 고치면 `python theme-work-dark/make.py` 를 다시 돌리고 해당 html 의 `theme-work-dark/*.css?v=` 를 올릴 것**(생성 파일을 직접 고치지 말 것). 업무관리 노트 본문(`.ln-editor`/`.ln-readonly`)은 글자색·형광펜을 직접 칠한 내용이 있어 어두운 화면에서도 밝은 종이로 남긴다. 다른 탭·임베드 화면은 `storage` 이벤트로 같이 바뀐다. 새 페이지를 만들면 성격에 맞는 테마 링크를 같은 위치에 넣을 것. 링크를 지우면 테마 이전 모습으로 돌아간다.
- **테마 밖 페이지**: 논문 요약(`Publication/summary/summary.css`)은 끝부분 `@media screen` 블록으로 공개 페이지와 같은 밝은 작업면 톤(인쇄는 원래 스타일), 일괄 업로드 도구(`batch_upload`)는 페이지 안 `<style>` 로 업무 도구 톤(공통 CSS 는 `.card` 등 클래스가 겹쳐 넣지 않음). **`index_preview` 는 예전 홈 시안(건수 통계 막대 포함)이라 2026-11부터 `/index.html` 로 넘긴다** — 시안 코드는 보존, `<head>` 맨 위 두 줄을 지우면 되살아남.
- **밝은 디자인 보관본**: 관제 테마 적용 직전 상태는 git 태그 **`light-design`** (`git show light-design`, 필요하면 `git checkout light-design -- <파일>`).
- Firebase 설정값(apiKey 등)은 `index.js` 최상단에 있으며, 모든 `.js` 파일에 동일하게 존재
- Firebase SDK는 v8 compat 방식 사용 — `firebase.database()`, `firebase.auth()` 형태 유지

### 콘텐츠 추가/수정 절차
1. 브라우저에서 `kinjecs0@gmail.com`으로 로그인
2. 해당 페이지의 관리자 패널 사용 (직접 HTML 수정 불필요)
3. 이미지는 Cloudinary에 자동 업로드됨

### 코드 수정
- 각 페이지는 `(페이지명).html + (페이지명).css + (페이지명).js` 세트로 독립 구성
- JS 파일 상단의 `firebaseConfig`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_UPLOAD_PRESET`, `ALLOWED_EMAIL` 상수는 모든 파일에서 동일한 값 유지

---

## 배포

```bash
git add .
git commit -m "변경 내용 설명"
git push origin main   # GitHub Pages 자동 배포
```

배포 후 `silab.ai.kr`에서 반영 확인 (보통 수 분 이내).

---

## 자주 하는 작업

| 작업 | 방법 |
|------|------|
| 멤버 추가/수정 | 브라우저 로그인 → Members 페이지 관리자 패널 |
| 논문 추가 | 브라우저 로그인 → Publications 페이지 관리자 패널 |
| 홈 슬라이드 이미지 추가 | 브라우저 로그인 → Home 관리자 패널 → 슬라이드 추가 |
| 연구분야 카드 수정 | 브라우저 로그인 → Home 관리자 패널 → 연구카드 수정 |
| 새 페이지 추가 | `(페이지명).html/.css/.js` 생성 + `common.css` 포함 + 모든 페이지 nav에 링크 추가. ⚠`.login-modal`(display:none)·`.admin-panel`·`.submit-btn/.cancel-btn` 스타일은 common.css에 없고 **각 페이지 css마다 복사돼 있음** — 새 페이지 css에 안 넣으면 로그인 폼이 페이지 상단에 그대로 노출됨(news.css 하단 블록 참고) |
| Firebase 규칙 변경 | `database.rules.json` 수정 → Firebase Console → Realtime Database → Rules 에 붙여넣어 게시 (규칙 파일은 저장소 사본일 뿐 자동 배포되지 않음) |
