-- 2026-12-31 무너 월드 추첨 기록 (사용자 요청). 새 표만 추가합니다. 기록은 덧붙이기만 하고 고치거나 지우지 않습니다.
CREATE TABLE IF NOT EXISTS muneo_draws (
 seq INTEGER PRIMARY KEY,
 request_id TEXT NOT NULL UNIQUE,
 drawn_at TEXT NOT NULL,
 actor TEXT NOT NULL,
 mode TEXT NOT NULL,
 duration INTEGER NOT NULL,
 prize TEXT NOT NULL,
 participants TEXT NOT NULL,
 winner_member_id TEXT NOT NULL,
 winner_name TEXT NOT NULL,
 seed TEXT NOT NULL,
 redraw_of INTEGER UNIQUE REFERENCES muneo_draws(seq),
 reason TEXT
);
