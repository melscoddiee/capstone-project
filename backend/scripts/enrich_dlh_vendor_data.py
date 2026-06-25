"""
Enrich DLH vendor data by joining with kawasan contract relationships.

Inputs (from fetch_dlh_data.py):
  - dlh_vendors_real.csv        -- 66 vendor entries
  - dlh_kawasan_contracts.csv   -- 321 contract entries

Outputs (in backend/fixtures/vendor_real/):
  - dlh_vendor_enriched.csv          -- 66 vendor + computed fields
  - dlh_distribution_summary.json    -- distribution summary for generator
  - dlh_distribution_summary.md      -- human-readable version for thesis
  - dlh_enrichment_report.txt        -- audit log of joining process
"""
from __future__ import annotations

import csv
import json
import re
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parent.parent / "fixtures" / "vendor_real"


def parse_int(val) -> int:
    """Extract leading integer from values like '75' or '0 (belum lapor DLH)'."""
    if val is None or val == "":
        return 0
    m = re.match(r"\s*(\d+)", str(val))
    return int(m.group(1)) if m else 0


def normalize_name(name: str) -> str:
    return (name or "").strip().upper()


def classify_tier(kontrak: int, armada: int) -> str:
    """Tier classification proxy for capability/track record."""
    if kontrak >= 20 or armada >= 10:
        return "high"
    if kontrak >= 5 or armada >= 4:
        return "mid"
    if kontrak >= 1 or armada >= 1:
        return "low"
    return "unverified"


def main() -> None:
    vendors_path = DATA_DIR / "dlh_vendors_real.csv"
    contracts_path = DATA_DIR / "dlh_kawasan_contracts.csv"

    with vendors_path.open() as f:
        vendors = list(csv.DictReader(f))
    with contracts_path.open() as f:
        contracts = list(csv.DictReader(f))

    # Index contracts by normalized vendor name
    contracts_by_vendor: dict[str, list[dict]] = defaultdict(list)
    for c in contracts:
        key = normalize_name(c.get("penyedia_jasa_perorangan"))
        if key:
            contracts_by_vendor[key].append(c)

    # Build enriched vendor records
    enriched_rows: list[dict] = []
    seen_names: set[str] = set()
    for v in vendors:
        name = v.get("name", "").strip()
        key = normalize_name(name)
        if key in seen_names:
            continue
        seen_names.add(key)

        kontrak_dlh = parse_int(v.get("total"))
        armada = parse_int(v.get("angkutan"))
        related = contracts_by_vendor.get(key, [])
        kontrak_real = len(related)
        wilayah_set = sorted({c["nama_wilayah"] for c in related if c.get("nama_wilayah")})
        status_set = sorted({c["nama_status_pkm"] for c in related if c.get("nama_status_pkm")})

        kontrak_effective = max(kontrak_dlh, kontrak_real)
        tier = classify_tier(kontrak_effective, armada)

        enriched_rows.append({
            "vendor_name": name,
            "address": v.get("address", "").strip(),
            "kontrak_dlh_reported": kontrak_dlh,
            "kontrak_kawasan_matched": kontrak_real,
            "kontrak_effective": kontrak_effective,
            "armada_berizin": armada,
            "coverage_areas": "|".join(wilayah_set),
            "coverage_area_count": len(wilayah_set),
            "service_types": "|".join(status_set),
            "has_dlh_permit": True,  # by definition: all 66 are licensed
            "tier": tier,
        })

    # Write enriched CSV
    enriched_path = DATA_DIR / "dlh_vendor_enriched.csv"
    fieldnames = list(enriched_rows[0].keys())
    with enriched_path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(enriched_rows)
    print(f"Wrote {enriched_path.name} ({len(enriched_rows)} vendors)")

    # Build distribution summary
    tier_counts = Counter(r["tier"] for r in enriched_rows)
    armada_values = [r["armada_berizin"] for r in enriched_rows]
    kontrak_values = [r["kontrak_effective"] for r in enriched_rows]
    wilayah_counter: Counter[str] = Counter()
    for r in enriched_rows:
        for w in r["coverage_areas"].split("|"):
            if w:
                wilayah_counter[w] += 1

    # Also wilayah weighted by contract count (more realistic geographic demand)
    wilayah_by_contract = Counter(c["nama_wilayah"] for c in contracts if c.get("nama_wilayah"))
    status_pkm_dist = Counter(c["nama_status_pkm"] for c in contracts if c.get("nama_status_pkm"))

    def stats(values: list[int]) -> dict:
        if not values:
            return {"count": 0}
        sorted_v = sorted(values)
        n = len(sorted_v)
        return {
            "count": n,
            "min": sorted_v[0],
            "max": sorted_v[-1],
            "mean": round(sum(sorted_v) / n, 2),
            "median": sorted_v[n // 2],
            "p25": sorted_v[n // 4],
            "p75": sorted_v[(3 * n) // 4],
        }

    summary = {
        "source": "UPST DLH DKI Jakarta - https://upstdlh.id/wastemanagement/data",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "total_vendors": len(enriched_rows),
        "total_contracts": len(contracts),
        "vendor_tier_distribution": {
            tier: {
                "count": tier_counts[tier],
                "proportion": round(tier_counts[tier] / len(enriched_rows), 4),
            }
            for tier in ("high", "mid", "low", "unverified")
        },
        "armada_distribution": stats(armada_values),
        "kontrak_distribution": stats(kontrak_values),
        "coverage_area_per_vendor": stats([r["coverage_area_count"] for r in enriched_rows]),
        "wilayah_vendor_presence": {
            w: {
                "vendor_count": wilayah_counter[w],
                "proportion": round(wilayah_counter[w] / len(enriched_rows), 4),
            }
            for w in sorted(wilayah_counter, key=lambda x: -wilayah_counter[x])
        },
        "wilayah_contract_demand": {
            w: {
                "contract_count": wilayah_by_contract[w],
                "proportion": round(wilayah_by_contract[w] / len(contracts), 4),
            }
            for w in sorted(wilayah_by_contract, key=lambda x: -wilayah_by_contract[x])
        },
        "service_type_distribution": {
            s: {
                "count": status_pkm_dist[s],
                "proportion": round(status_pkm_dist[s] / len(contracts), 4),
            }
            for s in sorted(status_pkm_dist, key=lambda x: -status_pkm_dist[x])
        },
    }

    summary_path = DATA_DIR / "dlh_distribution_summary.json"
    summary_path.write_text(json.dumps(summary, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Wrote {summary_path.name}")

    # Human-readable markdown
    md = ["# DLH Distribution Summary", ""]
    md.append(f"**Source**: {summary['source']}")
    md.append(f"**Generated**: {summary['generated_at']}")
    md.append(f"**Total vendors**: {summary['total_vendors']}")
    md.append(f"**Total contracts**: {summary['total_contracts']}")
    md.append("")
    md.append("## Vendor Tier Distribution")
    md.append("| Tier | Count | Proportion | Criteria |")
    md.append("|---|---|---|---|")
    tier_criteria = {
        "high": "kontrak ≥ 20 OR armada ≥ 10",
        "mid": "kontrak ≥ 5 OR armada ≥ 4",
        "low": "kontrak ≥ 1 OR armada ≥ 1",
        "unverified": "0 kontrak AND 0 armada",
    }
    for tier in ("high", "mid", "low", "unverified"):
        d = summary["vendor_tier_distribution"][tier]
        md.append(f"| {tier} | {d['count']} | {d['proportion']*100:.1f}% | {tier_criteria[tier]} |")
    md.append("")
    md.append("## Armada (DLH-licensed vehicles)")
    a = summary["armada_distribution"]
    md.append(f"min={a['min']}, p25={a['p25']}, median={a['median']}, p75={a['p75']}, max={a['max']}, mean={a['mean']}")
    md.append("")
    md.append("## Kontrak (effective)")
    k = summary["kontrak_distribution"]
    md.append(f"min={k['min']}, p25={k['p25']}, median={k['median']}, p75={k['p75']}, max={k['max']}, mean={k['mean']}")
    md.append("")
    md.append("## Wilayah (Demand — by 321 contracts)")
    for w, d in summary["wilayah_contract_demand"].items():
        md.append(f"- {w}: {d['contract_count']} contracts ({d['proportion']*100:.1f}%)")
    md.append("")
    md.append("## Service Type (Status PKM)")
    for s, d in summary["service_type_distribution"].items():
        md.append(f"- {s}: {d['count']} ({d['proportion']*100:.1f}%)")

    md_path = DATA_DIR / "dlh_distribution_summary.md"
    md_path.write_text("\n".join(md), encoding="utf-8")
    print(f"Wrote {md_path.name}")

    # Audit report
    matched = sum(1 for r in enriched_rows if r["kontrak_kawasan_matched"] > 0)
    contract_vendor_names = {normalize_name(c["penyedia_jasa_perorangan"]) for c in contracts if c.get("penyedia_jasa_perorangan")}
    in_contracts_not_registry = sorted(contract_vendor_names - seen_names)

    report = [
        "DLH Enrichment Report",
        f"Generated: {datetime.now(timezone.utc).isoformat()}",
        "",
        f"Input vendors:    {len(vendors)}",
        f"Input contracts:  {len(contracts)}",
        f"Output vendors:   {len(enriched_rows)} (after dedup)",
        f"Vendors matched to ≥1 contract: {matched}",
        f"Vendors without kawasan contract: {len(enriched_rows) - matched}",
        f"Contract vendor names not in registry: {len(in_contracts_not_registry)}",
        "",
        "Sample of unmatched contract-vendor names (possible typos / not in registry):",
    ]
    for n in in_contracts_not_registry[:10]:
        report.append(f"  - {n}")
    report_path = DATA_DIR / "dlh_enrichment_report.txt"
    report_path.write_text("\n".join(report), encoding="utf-8")
    print(f"Wrote {report_path.name}")


if __name__ == "__main__":
    main()
