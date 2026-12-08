# CLAUDE.md - 항해 당직 근무표 자동 편성기

## 프로젝트
- 미니프로젝트 주제 1-06: 항해 당직 근무표 자동 편성기
- 기술: Python Flask + SQLite (외부 API·인터넷 없이, 가상 데이터만 사용)
- 기능 기술서: docs/기능기술서.md 를 항상 기준으로 삼는다

## 규칙
- 실행 환경은 Windows PowerShell 기준으로 명령을 안내한다 (가상환경: `.venv\Scripts\Activate.ps1`)
- 서버(flask run, python app.py)는 Claude가 직접 실행하지 않는다. 실행 명령만 알려 준다
- SQL은 반드시 `?` 파라미터 바인딩을 쓴다 (문자열 이어 붙이기 금지)
- 화면 문구는 모두 한글
- 요청하지 않은 기능은 추가하지 않는다
- 각 단계가 끝나면 변경 내용을 짧게 설명하고 git 커밋한다
- 편성 로직은 scheduler.py, 화면·DB는 app.py / db.py 로 나눈다 (pytest로 로직을 따로 검사하기 위함)
