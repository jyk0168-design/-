"""완료 기준을 pytest로 확인한다."""
import os
import sys
from datetime import date

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import scheduler  # noqa: E402
from app import create_app  # noqa: E402


# ---------- 편성 로직 ----------
def test_slots_4h():
    assert scheduler.make_slots(4) == [(0, 4), (4, 8), (8, 12), (12, 16), (16, 20), (20, 24)]


def test_bad_watch_hours():
    with pytest.raises(ValueError):
        scheduler.make_slots(5)


def test_three_officers_fixed_watch():
    """사관 3명·4시간이면 선박 3직제: 각자 하루 2번, 12시간 간격 같은 시간대"""
    rows = scheduler.build_schedule(["A", "B", "C"], [], date(2026, 12, 14), 2, 4)
    day1 = [r for r in rows if r["date"] == "2026-12-14"]
    assert [r["officer"] for r in day1] == ["A", "B", "C", "A", "B", "C"]
    day2 = [r for r in rows if r["date"] == "2026-12-15"]
    assert [r["officer"] for r in day2] == ["A", "B", "C", "A", "B", "C"]


def test_every_slot_filled_and_weekday():
    rows = scheduler.build_schedule(["A", "B"], ["X"], date(2026, 12, 14), 7, 4)
    assert len(rows) == 7 * 6
    assert all(r["officer"] and r["rating"] == "X" for r in rows)
    assert rows[0]["weekday"] == "월"  # 2026-12-14는 월요일


def test_hours_total_fair():
    rows = scheduler.build_schedule(["A", "B", "C"], ["X", "Y", "Z"], date(2026, 12, 14), 7, 4)
    totals = scheduler.hours_by_person(rows)
    assert totals["A"] == totals["B"] == totals["C"] == 56  # 하루 8시간 × 7일
    assert sum(totals.values()) == 7 * 24 * 2  # 사관+부원 모두 하루 24시간씩


def test_rest_check_flags_short_rest():
    rows = scheduler.build_schedule(["A"], [], date(2026, 12, 14), 1, 4)  # 혼자 24시간
    assert all(not r["ok"] for r in scheduler.rest_check(rows))
    rows = scheduler.build_schedule(["A", "B", "C"], [], date(2026, 12, 14), 1, 4)
    assert all(r["ok"] for r in scheduler.rest_check(rows))


def test_no_officer_error():
    with pytest.raises(ValueError):
        scheduler.build_schedule([], ["X"], date(2026, 12, 14), 7, 4)


# ---------- 웹 화면 ----------
@pytest.fixture
def client(tmp_path):
    app = create_app({"TESTING": True, "DATABASE": str(tmp_path / "test.db")})
    return app.test_client()


def test_add_and_delete_crew(client):
    r = client.post("/crew", data={"name": "홍길동", "role": "사관", "position": "2등항해사"},
                    follow_redirects=True)
    assert "홍길동" in r.get_data(as_text=True)
    r = client.post("/crew", data={"name": "홍길동", "role": "사관"}, follow_redirects=True)
    assert "이미 등록" in r.get_data(as_text=True)
    r = client.post("/crew/1/delete", follow_redirects=True)
    assert "등록된 당직자가 없습니다" in r.get_data(as_text=True)


def test_sql_injection_name_is_stored_as_text(client):
    evil = "x'); DROP TABLE crew; --"
    client.post("/crew", data={"name": evil, "role": "부원"})
    r = client.get("/")
    assert "x&#39;); DROP TABLE crew; --" in r.get_data(as_text=True)


def test_create_schedule_page(client):
    client.post("/crew/sample")
    r = client.post("/schedule", data={"title": "테스트표", "start_date": "2026-12-14",
                                       "days": "7", "watch_hours": "4"}, follow_redirects=True)
    html = r.get_data(as_text=True)
    assert "테스트표" in html and "00:00-04:00" in html and "(월)" in html
    assert "개인별 근무시간 합계" in html and "56</b>시간" in html
    assert "휴식 10시간 이상을 확보" in html


def test_schedule_without_officer_shows_error(client):
    r = client.post("/schedule", data={"start_date": "2026-12-14", "days": "7", "watch_hours": "4"},
                    follow_redirects=True)
    assert "당직사관이 최소 1명" in r.get_data(as_text=True)
