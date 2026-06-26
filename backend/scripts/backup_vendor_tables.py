"""
Backup vendor-related tables from Supabase to local CSV files.

Run BEFORE re-importing the dummy dataset to make rollback possible.
Output goes to backend/backups/vendors_<timestamp>/ (gitignored).

Usage:
    backend/.venv/bin/python backend/scripts/backup_vendor_tables.py
"""
from __future__ import annotations

import csv
import os
import sys
from datetime import datetime
from pathlib import Path

from sqlalchemy import create_engine, text


SCRIPT_DIR = Path(__file__).resolve().parent
BACKEND_DIR = SCRIPT_DIR.parent
ROOT_DIR = BACKEND_DIR.parent

# Tables we want to snapshot. Order doesn't matter — each is exported standalone.
# vendor_review_log is included only if the table exists (it's optional).
TABLES = [
    "vendors",
    "vendor_capability",
    "vendor_documents",
    "companies",
    "vendor_review_log",
]


def _load_env_file(path: Path) -> None:
    if not path.exists():
        return
    for line in path.read_text().splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith("#") or "=" not in stripped:
            continue
        key, value = stripped.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip("\"'"))


def main() -> None:
    _load_env_file(ROOT_DIR / ".env")
    _load_env_file(ROOT_DIR / ".env.docker")

    database_url = os.getenv("DATABASE_URL")
    if not database_url:
        raise SystemExit("DATABASE_URL is not set. Cannot connect to backup vendor tables.")

    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    backup_dir = BACKEND_DIR / "backups" / f"vendors_{timestamp}"
    backup_dir.mkdir(parents=True, exist_ok=True)

    engine = create_engine(
        database_url,
        connect_args={"sslmode": "require"} if "postgresql" in database_url else {},
    )

    summary: list[tuple[str, int, str]] = []  # (table, rows, status)
    with engine.connect() as conn:
        for table in TABLES:
            try:
                result = conn.execute(text(f'SELECT * FROM "{table}"'))
                columns = list(result.keys())
                rows = result.fetchall()
            except Exception as exc:
                summary.append((table, 0, f"SKIP ({exc.__class__.__name__})"))
                continue

            out_path = backup_dir / f"{table}.csv"
            with out_path.open("w", newline="", encoding="utf-8") as f:
                writer = csv.writer(f)
                writer.writerow(columns)
                for row in rows:
                    writer.writerow(["" if v is None else str(v) for v in row])
            summary.append((table, len(rows), "OK"))

    print(f"\nBackup directory: {backup_dir}")
    print("─" * 60)
    print(f"{'Table':<25} {'Rows':>10}   Status")
    print("─" * 60)
    for table, count, status in summary:
        print(f"{table:<25} {count:>10}   {status}")
    print("─" * 60)
    total_rows = sum(c for _, c, s in summary if s == "OK")
    print(f"Total rows backed up: {total_rows}")
    print(f"\nTo restore later, you can re-INSERT from these CSVs.")


if __name__ == "__main__":
    main()
