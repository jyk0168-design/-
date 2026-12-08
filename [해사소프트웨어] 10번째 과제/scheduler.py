"""당직 근무표 자동 편성 로직 (Flask와 분리해 pytest로 바로 검사할 수 있게 함)."""
from datetime import date, timedelta

WEEKDAYS = ["월", "화", "수", "목", "금", "토", "일"]


def make_slots(watch_hours):
    """하루 24시간을 당직 시간 단위로 나눈 시간대 목록. 예) 4 → [(0,4),(4,8),...,(20,24)]"""
    if watch_hours not in (2, 3, 4, 6, 8, 12):
        raise ValueError("당직 시간은 24의 약수(2, 3, 4, 6, 8, 12시간)여야 합니다.")
    return [(h, h + watch_hours) for h in range(0, 24, watch_hours)]


def _rotate(people, n_slots):
    """시간대 순서대로 사람을 돌아가며 배정한다.
    사람 수가 하루 시간대 수의 약수면(예: 3명·6시간대) 매일 같은 시간에 서는
    '고정 당직'(선박의 3직제)이 되고, 아니면 날마다 시간대가 바뀌는 순환 당직이 된다."""
    k = 0
    while True:
        yield people[k % len(people)]
        k += 1


def build_schedule(officers, ratings, start, days, watch_hours):
    """근무표를 만든다.

    officers: 당직사관 이름 목록 (필수, 1명 이상)
    ratings: 당직 부원(타수·견시) 이름 목록 (없어도 됨)
    start: 시작 날짜(date), days: 일수(1~14), watch_hours: 1회 당직 시간
    반환: [{date, weekday, start, end, officer, rating}, ...]
    """
    if not officers:
        raise ValueError("당직사관이 최소 1명 필요합니다.")
    if not 1 <= days <= 14:
        raise ValueError("편성 기간은 1~14일이어야 합니다.")
    slots = make_slots(watch_hours)
    off_iter = _rotate(list(officers), len(slots))
    rat_iter = _rotate(list(ratings), len(slots)) if ratings else None

    rows = []
    for d in range(days):
        day = start + timedelta(days=d)
        for s, e in slots:
            rows.append({
                "date": day.isoformat(),
                "weekday": WEEKDAYS[day.weekday()],
                "start": s,
                "end": e,
                "officer": next(off_iter),
                "rating": next(rat_iter) if rat_iter else "",
            })
    return rows


def hours_by_person(rows):
    """개인별 근무시간 합계 {이름: 시간} (사관·부원 모두)"""
    total = {}
    for r in rows:
        h = r["end"] - r["start"]
        for name in (r["officer"], r["rating"]):
            if name:
                total[name] = total.get(name, 0) + h
    return dict(sorted(total.items(), key=lambda x: (-x[1], x[0])))


def rest_check(rows, min_rest=10):
    """날짜별·개인별 휴식시간(24 - 근무시간)이 기준(STCW 기준 하루 10시간) 이상인지 확인."""
    work = {}
    for r in rows:
        for name in (r["officer"], r["rating"]):
            if name:
                key = (r["date"], name)
                work[key] = work.get(key, 0) + (r["end"] - r["start"])
    result = []
    for (d, name), w in sorted(work.items()):
        rest = 24 - w
        result.append({"date": d, "name": name, "work": w, "rest": rest, "ok": rest >= min_rest})
    return result


def as_table(rows):
    """화면 표시용: 행=시간대, 열=날짜 인 표로 바꾼다."""
    dates = []
    for r in rows:
        if (r["date"], r["weekday"]) not in dates:
            dates.append((r["date"], r["weekday"]))
    slots = sorted({(r["start"], r["end"]) for r in rows})
    cell = {(r["date"], r["start"]): r for r in rows}
    table = []
    for s, e in slots:
        table.append({"slot": f"{s:02d}:00-{e:02d}:00",
                      "cells": [cell.get((d, s)) for d, _ in dates]})
    return dates, table
