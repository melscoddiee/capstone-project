"""
Fetch real vendor & contract data from UPST DLH DKI Jakarta public registry.

Source: https://upstdlh.id/wastemanagement/data
Endpoints discovered:
  - /wastemanagement/ajaxpenyediajasa  -> 66 licensed waste-management vendors
  - /wastemanagement/ajaxdata          -> 321 area-manager (kawasan) contracts

Output (in backend/fixtures/vendor_real/):
  - dlh_vendors_raw.json            -- raw API payload (audit trail)
  - dlh_kawasan_contracts_raw.json  -- raw API payload (audit trail)
  - dlh_vendors_real.csv            -- 66 vendor rows (name, address, kontrak, armada)
  - dlh_kawasan_contracts.csv       -- 321 contract rows (wilayah, kecamatan, kawasan, vendor)
  - dlh_fetch_report.txt            -- summary stats

Sopan: pakai User-Agent jujur, jeda 1.5s antar request, tidak hammer server.
"""
from __future__ import annotations

import csv
import json
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

BASE = "https://upstdlh.id"
ENDPOINT_VENDORS = f"{BASE}/wastemanagement/ajaxpenyediajasa"
ENDPOINT_KAWASAN = f"{BASE}/wastemanagement/ajaxdata"

USER_AGENT = "Mozilla/5.0 (Academic-Research; Capstone-LogisticsSystem)"
REQUEST_DELAY = 1.5  # seconds between requests

OUTPUT_DIR = Path(__file__).resolve().parent.parent / "fixtures" / "vendor_real"

VENDOR_COLUMNS = ["name", "address", "total", "angkutan"]
KAWASAN_COLUMNS = [
    "nama_wilayah",
    "nama_kecamatan",
    "nama_gedung",
    "alamat",
    "nama_status_pkm",
    "penyedia_jasa_perorangan",
]


def _build_datatables_params(columns: list[str], start: int, length: int) -> str:
    params: list[tuple[str, str]] = [
        ("draw", "1"),
        ("start", str(start)),
        ("length", str(length)),
    ]
    for idx, col in enumerate(columns):
        params.append((f"columns[{idx}][data]", col))
        params.append((f"columns[{idx}][name]", col))
    return urlencode(params)


def _fetch_one(url: str, columns: list[str], start: int, length: int) -> dict:
    query = _build_datatables_params(columns, start=start, length=length)
    full_url = f"{url}?{query}"
    req = Request(full_url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    print(f"  GET start={start} length={length}")
    with urlopen(req, timeout=60) as resp:
        body = resp.read().decode("utf-8")
    return json.loads(body)


def fetch_endpoint(url: str, columns: list[str], page_size: int = 50) -> dict:
    """Paginate through DataTables endpoint until all rows fetched."""
    first = _fetch_one(url, columns, start=0, length=page_size)
    total = first.get("recordsTotal", 0)
    all_rows = list(first.get("data", []))
    fetched = len(all_rows)
    print(f"  recordsTotal={total}, page 1 returned {fetched} rows")

    while fetched < total:
        time.sleep(REQUEST_DELAY)
        page = _fetch_one(url, columns, start=fetched, length=page_size)
        rows = page.get("data", [])
        if not rows:
            print("  empty page received, stopping")
            break
        all_rows.extend(rows)
        fetched = len(all_rows)
        print(f"  cumulative {fetched}/{total}")

    return {
        "recordsTotal": total,
        "recordsFiltered": first.get("recordsFiltered", total),
        "data": all_rows,
    }


def save_json(path: Path, payload: dict) -> None:
    path.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"  wrote {path.name} ({path.stat().st_size:,} bytes)")


def save_csv(path: Path, rows: list[dict], fieldnames: list[str]) -> None:
    with path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        for row in rows:
            writer.writerow({k: row.get(k, "") for k in fieldnames})
    print(f"  wrote {path.name} ({len(rows)} rows)")


def main() -> None:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    print("Fetching DLH vendor list (Penyedia Jasa)...")
    vendors_payload = fetch_endpoint(ENDPOINT_VENDORS, VENDOR_COLUMNS)
    vendors_rows = vendors_payload.get("data", [])
    vendors_total = vendors_payload.get("recordsTotal", len(vendors_rows))
    save_json(OUTPUT_DIR / "dlh_vendors_raw.json", vendors_payload)
    save_csv(OUTPUT_DIR / "dlh_vendors_real.csv", vendors_rows, VENDOR_COLUMNS)
    print(f"  vendors: {len(vendors_rows)}/{vendors_total} fetched")

    time.sleep(REQUEST_DELAY)

    print("\nFetching DLH kawasan contracts (Pengelola Kawasan)...")
    kawasan_payload = fetch_endpoint(ENDPOINT_KAWASAN, KAWASAN_COLUMNS)
    kawasan_rows = kawasan_payload.get("data", [])
    kawasan_total = kawasan_payload.get("recordsTotal", len(kawasan_rows))
    save_json(OUTPUT_DIR / "dlh_kawasan_contracts_raw.json", kawasan_payload)
    save_csv(OUTPUT_DIR / "dlh_kawasan_contracts.csv", kawasan_rows, KAWASAN_COLUMNS)
    print(f"  kawasan: {len(kawasan_rows)}/{kawasan_total} fetched")

    report_path = OUTPUT_DIR / "dlh_fetch_report.txt"
    report = [
        f"DLH Data Fetch Report",
        f"Generated: {datetime.now(timezone.utc).isoformat()}",
        f"Source: {BASE}/wastemanagement/data",
        "",
        f"Endpoint A: {ENDPOINT_VENDORS}",
        f"  recordsTotal: {vendors_total}",
        f"  rows fetched: {len(vendors_rows)}",
        "",
        f"Endpoint B: {ENDPOINT_KAWASAN}",
        f"  recordsTotal: {kawasan_total}",
        f"  rows fetched: {len(kawasan_rows)}",
        "",
        "Outputs:",
        "  - dlh_vendors_raw.json",
        "  - dlh_vendors_real.csv",
        "  - dlh_kawasan_contracts_raw.json",
        "  - dlh_kawasan_contracts.csv",
    ]
    report_path.write_text("\n".join(report), encoding="utf-8")
    print(f"\nReport: {report_path}")


if __name__ == "__main__":
    main()
