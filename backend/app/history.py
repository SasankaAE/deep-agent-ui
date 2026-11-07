"""Thread metadata (sidebar list). Message content lives in the LangGraph checkpointer."""
import time
import uuid

import aiosqlite


class ThreadStore:
    def __init__(self, path: str):
        self.path = path

    async def init(self) -> None:
        async with aiosqlite.connect(self.path) as db:
            await db.execute(
                "CREATE TABLE IF NOT EXISTS threads (id TEXT PRIMARY KEY, title TEXT NOT NULL,"
                " created_at REAL NOT NULL, updated_at REAL NOT NULL)"
            )
            await db.commit()

    async def list(self) -> list[dict]:
        async with aiosqlite.connect(self.path) as db:
            db.row_factory = aiosqlite.Row
            rows = await db.execute_fetchall("SELECT * FROM threads ORDER BY updated_at DESC")
            return [dict(r) for r in rows]

    async def create(self, title: str = "New chat", thread_id: str | None = None) -> dict:
        tid, now = thread_id or str(uuid.uuid4()), time.time()
        async with aiosqlite.connect(self.path) as db:
            await db.execute(
                "INSERT OR IGNORE INTO threads VALUES (?,?,?,?)", (tid, title, now, now)
            )
            await db.commit()
        return {"id": tid, "title": title, "created_at": now, "updated_at": now}

    async def touch(self, tid: str, title_if_default: str | None = None) -> None:
        async with aiosqlite.connect(self.path) as db:
            await db.execute("UPDATE threads SET updated_at=? WHERE id=?", (time.time(), tid))
            if title_if_default:
                await db.execute(
                    "UPDATE threads SET title=? WHERE id=? AND title='New chat'",
                    (title_if_default[:60], tid),
                )
            await db.commit()

    async def rename(self, tid: str, title: str) -> None:
        async with aiosqlite.connect(self.path) as db:
            await db.execute("UPDATE threads SET title=? WHERE id=?", (title, tid))
            await db.commit()

    async def delete(self, tid: str) -> None:
        async with aiosqlite.connect(self.path) as db:
            await db.execute("DELETE FROM threads WHERE id=?", (tid,))
            await db.commit()
