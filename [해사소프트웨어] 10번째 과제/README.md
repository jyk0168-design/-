# ⚓ 항해 당직 근무표 자동 편성기 (미니프로젝트 주제 1-06)

> **[해사소프트웨어] 10번째 과제: 15주 발표자료**
> 발표자료: [발표자료/15주_발표자료_항해당직근무표편성기.pptx](발표자료/15주_발표자료_항해당직근무표편성기.pptx) · [PDF로 바로 보기](발표자료/15주_발표자료_항해당직근무표편성기.pdf)

해사소프트웨어 Claude 코딩 미니프로젝트. 당직자와 당직 시간을 넣으면 **요일별 근무표를 자동으로 만들고, 개인별 근무시간 합계와 STCW 휴식시간 충족 여부**를 보여 줍니다.

- 기술: Python Flask + SQLite (인터넷·외부 API 없음, 가상 데이터)
- 개발 방법: Claude 코딩 방법02 (기능 기술서 → 단계적 한글 명령서 → Claude Code 단계별 실행)
- 문서: [기능 기술서](docs/기능기술서.md) · [단계적 한글 명령서](docs/단계적_한글_명령서.md)

## 실행 화면

| ① 당직자 관리 | ② 근무표 편성 |
|---|---|
| ![](images/01_crew.png) | ![](images/03_schedule_new.png) |

**③ 근무표 보기: 사관 3명 · 4시간 → 선박 3직제와 같은 결과**
![](images/02_schedule_view.png)

**사관 4명이면 날마다 시간대가 바뀌는 순환 당직**
![](images/04_rotation_4officers.png)

## 설치와 실행 (Windows PowerShell)

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python app.py          # http://127.0.0.1:5000 접속
pytest -v              # 테스트 11개
```

## 테스트 결과

```
tests/test_app.py::test_slots_4h PASSED
tests/test_app.py::test_bad_watch_hours PASSED
tests/test_app.py::test_three_officers_fixed_watch PASSED
tests/test_app.py::test_every_slot_filled_and_weekday PASSED
tests/test_app.py::test_hours_total_fair PASSED
tests/test_app.py::test_rest_check_flags_short_rest PASSED
tests/test_app.py::test_no_officer_error PASSED
tests/test_app.py::test_add_and_delete_crew PASSED
tests/test_app.py::test_sql_injection_name_is_stored_as_text PASSED
tests/test_app.py::test_create_schedule_page PASSED
tests/test_app.py::test_schedule_without_officer_shows_error PASSED
11 passed
```

## 파일 구성

```
app.py            Flask 화면과 라우트
db.py             SQLite 연결, 테이블 생성
scheduler.py      편성 로직 (시간대 나누기, 배정, 합계, 휴식시간 확인)
templates/        화면 (base, index, schedule_new, schedule_view)
static/style.css  화면 스타일
tests/            pytest 테스트
docs/             기능 기술서, 단계적 한글 명령서
CLAUDE.md         Claude Code 작업 규칙
```

## 진행 상황 (15주차 발표 기준)

- [x] F1 당직자 등록·삭제, F2 편성 조건 입력, F3 자동 편성, F4 요일별 근무표, F5 개인별 합계
- [x] 확장 E1 근무표 저장, E2 STCW 휴식시간 확인, E3 예시 데이터
- [ ] 다음 단계: E4 인쇄·CSV 내보내기, E5 휴가·하선일 제외 편성
