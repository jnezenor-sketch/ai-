# 檔案：flask_app.py
# 負責：排行榜和回饋單後端（Python Flask + SQLite）
# 部署：貼到 PythonAnywhere 的 /home/帳號/mysite/flask_app.py，再按 Reload
import os
import sqlite3

from flask import Flask, jsonify, request

app = Flask(__name__)

# 資料庫檔案放在這支程式旁邊，第一次使用時會自動建立
HERE = os.path.dirname(os.path.abspath(__file__))
DB = os.path.join(HERE, "scores.db")
# 回饋單的留言另外存成文字檔，在 PythonAnywhere 的 Files 頁點開就能看
COMMENTS = os.path.join(HERE, "feedback.txt")
# 只允許我們的遊戲網站從瀏覽器呼叫
GAME_SITE = "https://jnezenor-sketch.github.io"
MODES = ("normal", "endless")   # 一般模式、無盡模式分開排名
LEVELS = ("easy", "ok", "hard")  # 回饋單的難度：太簡單、剛剛好、太難
NORMAL_WAVES = 10               # 一般模式最多 10 波
TOP = 10                        # 排行榜顯示前幾名
# 誰的成績比較好：波次 → 剩餘健康值 → 擊倒數 → 時間短的在前
BETTER = "wave DESC, health DESC, kills DESC, seconds, id"


def connect():
    """打開資料庫；還沒有資料表就建立一個。"""
    conn = sqlite3.connect(DB)
    conn.execute("""CREATE TABLE IF NOT EXISTS scores (
        id INTEGER PRIMARY KEY,
        mode TEXT, name TEXT,
        wave INTEGER, health INTEGER, kills INTEGER, seconds INTEGER)""")
    conn.execute("""CREATE TABLE IF NOT EXISTS feedback (
        id INTEGER PRIMARY KEY, fun INTEGER, level TEXT)""")
    return conn


def top_scores(mode):
    """取出某個模式的前幾名，同一個名字只留最好的一筆。"""
    conn = connect()
    # 內層：每個名字各自排名，nth = 1 就是那個人最好的成績
    # 外層：只拿每個人的第 1 名，再全部一起排
    rows = conn.execute(f"""
        SELECT id, name, wave, health, kills, seconds FROM (
            SELECT *, ROW_NUMBER() OVER (PARTITION BY name ORDER BY {BETTER}) AS nth
            FROM scores WHERE mode = ?)
        WHERE nth = 1 ORDER BY {BETTER} LIMIT ?""", (mode, TOP)).fetchall()
    conn.close()
    keys = ("id", "name", "wave", "health", "kills", "seconds")
    return [dict(zip(keys, row)) for row in rows]


def read_number(data, key, low, high):
    """讀一個整數，不在合理範圍就當作錯誤。"""
    value = int(data[key])
    if not low <= value <= high:
        raise ValueError(key)
    return value


@app.after_request
def allow_game_site(response):
    """遊戲和後端在不同網址，要加這些標頭瀏覽器才肯連線（CORS）。"""
    response.headers["Access-Control-Allow-Origin"] = GAME_SITE
    response.headers["Access-Control-Allow-Headers"] = "Content-Type"
    return response


@app.get("/")
def home():
    return "免疫塔防排行榜後端運作中"


@app.get("/api/scores")
def list_scores():
    """查排行榜：/api/scores?mode=normal 或 endless"""
    mode = request.args.get("mode", "normal")
    if mode not in MODES:
        return jsonify(error="沒有這個模式"), 400
    return jsonify(scores=top_scores(mode))


@app.post("/api/scores")
def add_score():
    """上傳成績，成功後回傳最新排行榜。"""
    try:
        data = request.get_json()
        mode = data["mode"]
        name = " ".join(str(data["name"]).split())[:8]   # 去掉多餘空白，最多 8 個字
        if mode not in MODES or not name:
            raise ValueError
        wave = read_number(data, "wave", 1, NORMAL_WAVES if mode == "normal" else 999)
        health = read_number(data, "health", 0, 20)
        kills = read_number(data, "kills", 0, 99999)
        seconds = read_number(data, "seconds", 0, 99999)
    except (KeyError, TypeError, ValueError):
        return jsonify(error="成績資料不正確"), 400

    conn = connect()
    with conn:   # 用 ? 帶入資料，避免有人在名字裡塞 SQL 指令
        new_id = conn.execute(
            "INSERT INTO scores (mode, name, wave, health, kills, seconds) VALUES (?, ?, ?, ?, ?, ?)",
            (mode, name, wave, health, kills, seconds)).lastrowid
    conn.close()
    return jsonify(id=new_id, scores=top_scores(mode)), 201


def feedback_result():
    """統計回饋單：幾個人填、好玩平均幾分、三種難度各幾票。不包含留言。"""
    conn = connect()
    count, fun = conn.execute("SELECT COUNT(*), AVG(fun) FROM feedback").fetchone()
    votes = dict(conn.execute("SELECT level, COUNT(*) FROM feedback GROUP BY level"))
    conn.close()
    return {"count": count, "fun": round(fun or 0, 1),
            "levels": {level: votes.get(level, 0) for level in LEVELS}}


@app.get("/api/feedback")
def show_feedback():
    """看回饋單統計。"""
    return jsonify(feedback_result())


@app.post("/api/feedback")
def add_feedback():
    """收一份回饋單，不記名。成功後回傳最新統計。"""
    try:
        data = request.get_json()
        fun = read_number(data, "fun", 1, 5)
        level = data["level"]
        comment = " ".join(str(data.get("comment", "")).split())[:200]   # 留言可不填，最多 200 字
        if level not in LEVELS:
            raise ValueError
    except (KeyError, TypeError, ValueError):
        return jsonify(error="回饋資料不正確"), 400

    conn = connect()
    with conn:
        conn.execute("INSERT INTO feedback (fun, level) VALUES (?, ?)", (fun, level))
    conn.close()
    if comment:
        with open(COMMENTS, "a", encoding="utf-8") as file:
            file.write(f"好玩 {fun} 分｜{level}｜{comment}\n")
    return jsonify(feedback_result()), 201


if __name__ == "__main__":
    app.run()   # 只有在自己電腦測試時才會執行這行
