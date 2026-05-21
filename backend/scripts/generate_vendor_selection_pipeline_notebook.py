from __future__ import annotations

from pathlib import Path

import nbformat as nbf


ROOT_DIR = Path(__file__).resolve().parents[2]
NOTEBOOK_DIR = ROOT_DIR / "notebooks"
NOTEBOOK_PATH = NOTEBOOK_DIR / "vendor_selection_pipeline.ipynb"


def build_notebook() -> nbf.NotebookNode:
    notebook = nbf.v4.new_notebook()
    notebook.metadata.update(
        {
            "kernelspec": {
                "display_name": "Python 3",
                "language": "python",
                "name": "python3",
            },
            "language_info": {
                "name": "python",
                "version": "3.11",
            },
        }
    )

    cells: list[nbf.NotebookNode] = []

    cells.append(
        nbf.v4.new_markdown_cell(
            """# Vendor Selection Pipeline

Notebook ini disiapkan untuk menjelaskan alur penelitian **vendor selection** yang lebih realistis:

1. membaca raw vendor candidate data seperti spreadsheet procurement client
2. melakukan cleaning dan standarisasi field penting
3. membangun bobot AHP untuk initial vendor selection
4. menghitung `selection score`
5. menghasilkan `qualification status` dan `selection recommendation`

Catatan penting:

- dataset pada notebook ini masih bersifat **synthetic raw data**, tetapi strukturnya dibuat menyerupai spreadsheet procurement yang wajar untuk perusahaan yang belum sepenuhnya terdigitalisasi
- notebook ini memisahkan **raw data**, **cleaning**, **AHP scoring**, dan **recommendation output** agar metodologinya lebih kuat untuk presentasi maupun sidang
"""
        )
    )

    cells.append(
        nbf.v4.new_code_cell(
            """from pathlib import Path
import math
import sys

import numpy as np
import pandas as pd
import seaborn as sns
import matplotlib.pyplot as plt

sns.set_theme(style="whitegrid")
plt.rcParams["figure.figsize"] = (10, 5)

ROOT = Path.cwd().resolve()
if not (ROOT / "backend").exists():
    ROOT = ROOT.parent.resolve()

if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

RAW_MASTER_PATH = ROOT / "backend" / "fixtures" / "vendor_module_roadmap_dummy" / "vendor_selection_master_raw.csv"
RAW_ASSESSMENT_PATH = ROOT / "backend" / "fixtures" / "vendor_module_roadmap_dummy" / "vendor_selection_assessment.csv"

assert RAW_MASTER_PATH.exists(), f"Missing raw master file: {RAW_MASTER_PATH}"
assert RAW_ASSESSMENT_PATH.exists(), f"Missing assessment file: {RAW_ASSESSMENT_PATH}"

print("Root:", ROOT)
print("Raw master:", RAW_MASTER_PATH)
print("Assessment:", RAW_ASSESSMENT_PATH)
"""
        )
    )

    cells.append(
        nbf.v4.new_markdown_cell(
            """## 1. Load Raw Files

Di tahap ini kita memperlakukan data sebagai file mentah yang diberikan client:

- `vendor_selection_master_raw.csv`: vendor master, dokumen, capability, dan range harga
- `vendor_selection_assessment.csv`: hasil penilaian awal berbasis business rule / reviewer prototype
"""
        )
    )

    cells.append(
        nbf.v4.new_code_cell(
            """master_raw = pd.read_csv(RAW_MASTER_PATH)
assessment_raw = pd.read_csv(RAW_ASSESSMENT_PATH)

print("Master rows:", len(master_raw))
print("Assessment rows:", len(assessment_raw))

display(master_raw.head(3))
display(assessment_raw.head(3))
"""
        )
    )

    cells.append(
        nbf.v4.new_markdown_cell(
            """## 2. Quick Audit

Bagian ini membantu menjelaskan kepada dosen bahwa data tidak langsung dipakai mentah-mentah, melainkan diaudit dulu:

- distribusi periode submission
- missing / pending / verified document pattern
- sebaran harga penawaran
"""
        )
    )

    cells.append(
        nbf.v4.new_code_cell(
            """period_counts = master_raw["submission_period"].value_counts().sort_index()
display(period_counts.rename_axis("submission_period").reset_index(name="vendor_count"))

fig, ax = plt.subplots()
sns.barplot(x=period_counts.index, y=period_counts.values, color="#0f766e", ax=ax)
ax.set_title("Vendor Candidate Distribution by Submission Period")
ax.set_xlabel("Submission period")
ax.set_ylabel("Vendor count")
plt.tight_layout()
plt.show()

document_columns = [
    "nib_oss_status",
    "npwp_status",
    "company_profile_status",
    "logistics_capability_status",
    "operational_transport_docs_status",
    "project_reference_status",
    "certification_status",
]

document_summary = (
    master_raw[document_columns]
    .melt(var_name="document", value_name="status")
    .groupby(["document", "status"])
    .size()
    .reset_index(name="count")
)
display(document_summary.head(20))
"""
        )
    )

    cells.append(
        nbf.v4.new_markdown_cell(
            """## 3. Cleaning and Standardization

Contoh cleaning yang relevan untuk file procurement:

- standardisasi kolom numerik
- hitung `mid price`
- mapping status dokumen ke nilai biner / ordinal
- rapikan field kategorikal yang penting untuk analisis awal
"""
        )
    )

    cells.append(
        nbf.v4.new_code_cell(
            """master = master_raw.copy()
assessment = assessment_raw.copy()

numeric_columns = [
    "fleet_count",
    "coverage_city_count",
    "years_in_operation",
    "reference_project_count",
    "price_range_min_idr",
    "price_range_max_idr",
    "payment_term_days",
    "response_sla_hours",
]
for column in numeric_columns:
    master[column] = pd.to_numeric(master[column], errors="coerce")

assessment_numeric_columns = [
    "required_docs_uploaded_count",
    "required_docs_verified_count",
    "legal_compliance_score",
    "logistics_capability_score",
    "cost_competitiveness_score",
    "service_fit_score",
    "experience_reference_score",
    "responsiveness_score",
    "ahp_selection_score",
    "ml_onboarding_risk_probability",
]
for column in assessment_numeric_columns:
    assessment[column] = pd.to_numeric(assessment[column], errors="coerce")

master["quoted_mid_price_idr"] = (
    master["price_range_min_idr"] + master["price_range_max_idr"]
) / 2

doc_status_map = {
    "verified": 1.0,
    "available": 1.0,
    "pending": 0.5,
    "not_available": 0.0,
    "missing": 0.0,
}
for column in document_columns:
    master[f"{column}_score"] = master[column].map(doc_status_map).fillna(0.0)

master_clean = master.copy()
assessment_clean = assessment.copy()

display(master_clean.head(3))
display(assessment_clean.head(3))
"""
        )
    )

    cells.append(
        nbf.v4.new_markdown_cell(
            """## 4. Qualification Gate

Sebelum masuk selection recommendation, vendor harus melewati gerbang qualification.

Pada prototype ini:

- `Qualified` = semua dokumen inti verified dan capability cukup
- `Qualified with note` = sebagian syarat inti terpenuhi, tapi masih ada catatan
- `Not qualified` = belum layak masuk tahap selection
"""
        )
    )

    cells.append(
        nbf.v4.new_code_cell(
            """required_document_scores = [
    "nib_oss_status_score",
    "npwp_status_score",
    "company_profile_status_score",
    "logistics_capability_status_score",
]

qualification_frame = master_clean[[
    "vendor_id",
    "fleet_count",
    "coverage_city_count",
    "backup_unit_available",
] + required_document_scores].copy()

qualification_frame["required_verified_count_proxy"] = (
    qualification_frame[required_document_scores] == 1.0
).sum(axis=1)
qualification_frame["required_uploaded_count_proxy"] = (
    qualification_frame[required_document_scores] > 0.0
).sum(axis=1)
qualification_frame["capability_ready_proxy"] = (
    (qualification_frame["fleet_count"] >= 3)
    & (qualification_frame["coverage_city_count"] >= 2)
).astype(int)

def derive_qualification(row):
    if row["required_verified_count_proxy"] == 4 and row["capability_ready_proxy"] == 1:
        return "qualified"
    if row["required_uploaded_count_proxy"] >= 3 and row["required_verified_count_proxy"] >= 2:
        return "qualified_with_note"
    return "not_qualified"

qualification_frame["derived_qualification_status"] = qualification_frame.apply(derive_qualification, axis=1)
display(
    qualification_frame["derived_qualification_status"]
    .value_counts()
    .rename_axis("qualification_status")
    .reset_index(name="vendor_count")
)
"""
        )
    )

    cells.append(
        nbf.v4.new_markdown_cell(
            """## 5. AHP Setup

Untuk initial vendor selection, kita gunakan kriteria yang lebih realistis untuk organisasi yang belum punya histori operasional digital yang lengkap:

1. Legal & Compliance
2. Logistics Capability
3. Cost / Commercial Offer
4. Service Fit
5. Experience & Reference
6. Responsiveness & Communication

Di bawah ini kita buat pairwise matrix sederhana dan hitung bobotnya.
"""
        )
    )

    cells.append(
        nbf.v4.new_code_cell(
            """criteria = [
    "Legal & Compliance",
    "Logistics Capability",
    "Cost / Commercial Offer",
    "Service Fit",
    "Experience & Reference",
    "Responsiveness & Communication",
]

pairwise = np.array([
    [1,   1,   2,   3,   4,   5],
    [1,   1,   2,   3,   4,   5],
    [1/2, 1/2, 1,   2,   3,   4],
    [1/3, 1/3, 1/2, 1,   2,   3],
    [1/4, 1/4, 1/3, 1/2, 1,   2],
    [1/5, 1/5, 1/4, 1/3, 1/2, 1],
], dtype=float)

column_sums = pairwise.sum(axis=0)
normalized = pairwise / column_sums
weights = normalized.mean(axis=1)

weight_df = pd.DataFrame({
    "criteria": criteria,
    "weight": weights,
})

eigen_vector = pairwise @ weights
lambda_max = np.mean(eigen_vector / weights)
consistency_index = (lambda_max - len(criteria)) / (len(criteria) - 1)
random_index = 1.24
consistency_ratio = consistency_index / random_index

display(pd.DataFrame(pairwise, index=criteria, columns=criteria))
display(weight_df.sort_values("weight", ascending=False))
print("Lambda max:", round(float(lambda_max), 4))
print("Consistency Index:", round(float(consistency_index), 4))
print("Consistency Ratio:", round(float(consistency_ratio), 4))
"""
        )
    )

    cells.append(
        nbf.v4.new_markdown_cell(
            """## 6. Mapping Raw Selection Data to AHP Criteria

Setelah bobot AHP tersedia, kita map data raw ke 6 kriteria tersebut. Pada prototype ini kita memakai score hasil assessment awal sebagai nilai kriterianya.
"""
        )
    )

    cells.append(
        nbf.v4.new_code_cell(
            """selection = assessment_clean.merge(
    master_clean[
        [
            "vendor_id",
            "submission_period",
            "quoted_mid_price_idr",
            "pricing_model",
            "service_type",
            "vehicle_type",
        ]
    ],
    on="vendor_id",
    how="left",
)

selection_feature_map = {
    "Legal & Compliance": "legal_compliance_score",
    "Logistics Capability": "logistics_capability_score",
    "Cost / Commercial Offer": "cost_competitiveness_score",
    "Service Fit": "service_fit_score",
    "Experience & Reference": "experience_reference_score",
    "Responsiveness & Communication": "responsiveness_score",
}

selection["ahp_score_recomputed"] = 0.0
for criterion_name, feature_column in selection_feature_map.items():
    criterion_weight = float(weight_df.loc[weight_df["criteria"] == criterion_name, "weight"].iloc[0])
    selection["ahp_score_recomputed"] += selection[feature_column] * criterion_weight

selection["ahp_score_recomputed"] = selection["ahp_score_recomputed"].round(2)

comparison = selection[[
    "vendor_id",
    "qualification_status",
    "ahp_selection_score",
    "ahp_score_recomputed",
    "ml_onboarding_risk_probability",
    "final_recommendation",
]].head(10)
display(comparison)
"""
        )
    )

    cells.append(
        nbf.v4.new_markdown_cell(
            """## 7. Selection Recommendation Logic

Prototype rule:

- `Not qualified` -> otomatis `Not recommended`
- `AHP score >= 82` dan `risk < 0.40` -> `Preferred`
- `AHP score >= 70` dan `risk < 0.67` -> `Consider with caution`
- selain itu -> `Not recommended`
"""
        )
    )

    cells.append(
        nbf.v4.new_code_cell(
            """def derive_recommendation(qualification_status, ahp_score, risk_probability):
    if qualification_status == "not_qualified":
        return "Not recommended"
    if ahp_score >= 82 and risk_probability < 0.40:
        return "Preferred"
    if ahp_score >= 70 and risk_probability < 0.67:
        return "Consider with caution"
    return "Not recommended"

selection["recommendation_recomputed"] = selection.apply(
    lambda row: derive_recommendation(
        row["qualification_status"],
        row["ahp_score_recomputed"],
        row["ml_onboarding_risk_probability"],
    ),
    axis=1,
)

display(
    selection["recommendation_recomputed"]
    .value_counts()
    .rename_axis("recommendation")
    .reset_index(name="vendor_count")
)

display(
    selection[
        [
            "vendor_id",
            "submission_period",
            "qualification_status",
            "ahp_score_recomputed",
            "ml_onboarding_risk_probability",
            "recommendation_recomputed",
        ]
    ].head(15)
)
"""
        )
    )

    cells.append(
        nbf.v4.new_markdown_cell(
            """## 8. Recommendation Distribution and Business Reading

Bagian ini membantu menjelaskan hasil selection ke dosen atau stakeholder procurement:

- berapa vendor yang `Preferred`
- berapa vendor yang `Consider with caution`
- berapa vendor yang `Not recommended`
"""
        )
    )

    cells.append(
        nbf.v4.new_code_cell(
            """summary = (
    selection.groupby(["submission_period", "recommendation_recomputed"])
    .size()
    .reset_index(name="vendor_count")
)
display(summary)

fig, ax = plt.subplots(figsize=(11, 5))
sns.countplot(
    data=selection,
    x="recommendation_recomputed",
    order=["Preferred", "Consider with caution", "Not recommended"],
    palette=["#0f766e", "#d97706", "#dc2626"],
    ax=ax,
)
ax.set_title("Initial Vendor Selection Recommendation")
ax.set_xlabel("Recommendation")
ax.set_ylabel("Vendor count")
plt.tight_layout()
plt.show()
"""
        )
    )

    cells.append(
        nbf.v4.new_markdown_cell(
            """## 9. Export Clean Output

Di tahap akhir, kita siapkan tabel yang lebih siap masuk database / modul recommendation.
"""
        )
    )

    cells.append(
        nbf.v4.new_code_cell(
            """selection_output = selection[
    [
        "vendor_id",
        "submission_period",
        "assessment_date",
        "qualification_status",
        "legal_compliance_score",
        "logistics_capability_score",
        "cost_competitiveness_score",
        "service_fit_score",
        "experience_reference_score",
        "responsiveness_score",
        "ahp_score_recomputed",
        "ml_onboarding_risk_probability",
        "ml_onboarding_risk_label",
        "recommendation_recomputed",
        "reviewer_note",
    ]
].rename(
    columns={
        "ahp_score_recomputed": "selection_score",
        "recommendation_recomputed": "selection_recommendation",
    }
)

display(selection_output.head(10))

OUTPUT_PATH = ROOT / "backend" / "fixtures" / "vendor_module_roadmap_dummy" / "vendor_selection_recommendation_output.csv"
selection_output.to_csv(OUTPUT_PATH, index=False)
print("Saved:", OUTPUT_PATH)
"""
        )
    )

    cells.append(
        nbf.v4.new_markdown_cell(
            """## 10. Research Narrative

Dengan notebook ini, alur penelitian vendor menjadi lebih kuat:

- **Qualification** memeriksa kelayakan awal vendor
- **Selection Recommendation** menggunakan AHP dan risk signal untuk membantu procurement memilih vendor
- **Monthly Monitoring** tetap dapat dipakai sebagai fase berikutnya setelah vendor benar-benar aktif

Dengan kata lain, modul ini tidak hanya mengevaluasi vendor setelah berjalan, tetapi juga mendukung **initial vendor selection** secara lebih realistis.
"""
        )
    )

    notebook.cells = cells
    return notebook


def main() -> None:
    NOTEBOOK_DIR.mkdir(parents=True, exist_ok=True)
    notebook = build_notebook()
    NOTEBOOK_PATH.write_text(nbf.writes(notebook), encoding="utf-8")
    print(f"Notebook written to: {NOTEBOOK_PATH}")


if __name__ == "__main__":
    main()
