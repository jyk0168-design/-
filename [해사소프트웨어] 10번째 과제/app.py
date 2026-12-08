"""항해 당직 근무표 자동 편성기 (Flask + SQLite)"""
import os
import sqlite3
from datetime import date

from flask import Flask, abort, flash, redirect, render_template, request, url_for

import db
import scheduler

# 가상 데이터 (실제 인물 아님). 등록 순서대로 00-04시 당직부터 배정되므로
# 실제 선박 3직제에 맞게 2등항해사(00-04) → 1등항해사(04-08) → 3등항해사(08-12) 순서로 둔다.
SAMPLE_CREW = [
    ("이항해", "사관", "2등항해사"),
    ("김항해", "사관", "1등항해사"),
    ("박항해", "사관", "3등항해사"),
    ("최갑판", "부원", "갑판수(AB)"),
    ("정갑판", "부원", "갑판수(AB)"),
    ("한갑판", "부원", "갑판원(OS)"),
]


def create_app(test_config=None):
    app = Flask(__name__, instance_relative_config=True)
    app.config.from_mapping(
        SECRET_KEY="dev-only-change-me",
        DATABASE=os.path.join(app.instance_path, "watch.db"),
    )
    if test_config:
        app.config.update(test_config)
    os.makedirs(app.instance_path, exist_ok=True)
    app.teardown_appcontext(db.close_db)
    with app.app_context():
        db.init_db()

    # ---------- 당직자 관리 ----------
    @app.get("/")
    def index():
        crew = db.get_db().execute(
            "SELECT * FROM crew ORDER BY role DESC, id").fetchall()
        return render_template("index.html", crew=crew)

    @app.post("/crew")
    def add_crew():
        name = request.form.get("name", "").strip()
        role = request.form.get("role", "")
        position = request.form.get("position", "").strip()
        if not name:
            flash("이름을 입력하세요.", "error")
        elif role not in ("사관", "부원"):
            flash("구분은 사관 또는 부원이어야 합니다.", "error")
        else:
            try:
                con = db.get_db()
                con.execute("INSERT INTO crew (name, role, position) VALUES (?, ?, ?)",
                            (name, role, position))
                con.commit()
                flash(f"{name} 님을 등록했습니다.", "ok")
            except sqlite3.IntegrityError:
                flash(f"{name} 님은 이미 등록되어 있습니다.", "error")
        return redirect(url_for("index"))

    @app.post("/crew/<int:crew_id>/delete")
    def delete_crew(crew_id):
        con = db.get_db()
        con.execute("DELETE FROM crew WHERE id = ?", (crew_id,))
        con.commit()
        flash("삭제했습니다.", "ok")
        return redirect(url_for("index"))

    @app.post("/crew/sample")
    def sample_crew():
        con = db.get_db()
        con.executemany("INSERT OR IGNORE INTO crew (name, role, position) VALUES (?, ?, ?)",
                        SAMPLE_CREW)
        con.commit()
        flash("예시 당직자 6명(가상)을 불러왔습니다.", "ok")
        return redirect(url_for("index"))

    # ---------- 근무표 편성 ----------
    @app.get("/schedule")
    def schedule_list():
        con = db.get_db()
        counts = {r["role"]: r["n"] for r in con.execute(
            "SELECT role, COUNT(*) AS n FROM crew GROUP BY role")}
        schedules = con.execute("SELECT * FROM schedule ORDER BY id DESC").fetchall()
        return render_template("schedule_new.html", counts=counts, schedules=schedules,
                               today=date.today().isoformat())

    @app.post("/schedule")
    def create_schedule():
        con = db.get_db()
        title = request.form.get("title", "").strip() or "당직 근무표"
        try:
            start = date.fromisoformat(request.form.get("start_date", ""))
            days = int(request.form.get("days", "7"))
            hours = int(request.form.get("watch_hours", "4"))
        except ValueError:
            flash("날짜·일수·당직 시간을 올바르게 입력하세요.", "error")
            return redirect(url_for("schedule_list"))

        officers = [r["name"] for r in con.execute(
            "SELECT name FROM crew WHERE role = '사관' ORDER BY id")]
        ratings = [r["name"] for r in con.execute(
            "SELECT name FROM crew WHERE role = '부원' ORDER BY id")]
        try:
            rows = scheduler.build_schedule(officers, ratings, start, days, hours)
        except ValueError as e:
            flash(str(e), "error")
            return redirect(url_for("schedule_list"))

        cur = con.execute(
            "INSERT INTO schedule (title, start_date, days, watch_hours) VALUES (?, ?, ?, ?)",
            (title, start.isoformat(), days, hours))
        sid = cur.lastrowid
        con.executemany(
            "INSERT INTO assignment (schedule_id, date, weekday, start_hour, end_hour, officer, rating)"
            " VALUES (?, ?, ?, ?, ?, ?, ?)",
            [(sid, r["date"], r["weekday"], r["start"], r["end"], r["officer"], r["rating"])
             for r in rows])
        con.commit()
        flash("근무표를 자동 편성했습니다.", "ok")
        return redirect(url_for("schedule_view", sid=sid))

    @app.get("/schedule/<int:sid>")
    def schedule_view(sid):
        con = db.get_db()
        sch = con.execute("SELECT * FROM schedule WHERE id = ?", (sid,)).fetchone()
        if sch is None:
            abort(404)
        rows = [{"date": a["date"], "weekday": a["weekday"], "start": a["start_hour"],
                 "end": a["end_hour"], "officer": a["officer"], "rating": a["rating"]}
                for a in con.execute(
                    "SELECT * FROM assignment WHERE schedule_id = ? ORDER BY date, start_hour", (sid,))]
        dates, table = scheduler.as_table(rows)
        totals = scheduler.hours_by_person(rows)
        rest = scheduler.rest_check(rows)
        return render_template("schedule_view.html", sch=sch, dates=dates, table=table,
                               totals=totals, rest=rest,
                               rest_bad=[r for r in rest if not r["ok"]])

    @app.post("/schedule/<int:sid>/delete")
    def schedule_delete(sid):
        con = db.get_db()
        con.execute("DELETE FROM schedule WHERE id = ?", (sid,))
        con.commit()
        flash("근무표를 삭제했습니다.", "ok")
        return redirect(url_for("schedule_list"))

    return app


app = create_app()

if __name__ == "__main__":
    app.run(debug=True)
