from __future__ import annotations

from pathlib import Path

import nbformat as nbf


ROOT_DIR = Path(__file__).resolve().parents[2]
NOTEBOOK_DIR = ROOT_DIR / "notebooks"
NOTEBOOK_PATH = NOTEBOOK_DIR / "vendor_model_evaluation.ipynb"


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
            """# Vendor Risk Model Evaluation

Notebook ini disiapkan untuk presentasi dosen agar evaluasi model bisa dilihat dengan jelas:

- split validasi berbasis waktu
- perbandingan baseline vs challenger
- metric utama: `F1`, `recall`, `PR-AUC`, dan `Brier score`
- confusion matrix, precision-recall curve, calibration curve
- feature importance dan contoh prediksi

Catatan penting: hasil di notebook ini berasal dari dataset prototype/dummy production-style, jadi metodologinya sudah benar tetapi hasil angkanya belum boleh diklaim sebagai evidence production final.
"""
        )
    )

    cells.append(
        nbf.v4.new_code_cell(
            """from pathlib import Path
import json
import sys

import joblib
import matplotlib.pyplot as plt
import pandas as pd
import seaborn as sns
from sklearn.calibration import calibration_curve
from sklearn.metrics import (
    ConfusionMatrixDisplay,
    average_precision_score,
    brier_score_loss,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_recall_curve,
    precision_score,
    recall_score,
)

sns.set_theme(style="whitegrid")
plt.rcParams["figure.figsize"] = (10, 6)

ROOT = Path.cwd().resolve()
if not (ROOT / "backend").exists():
    ROOT = ROOT.parent.resolve()

if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

FEATURE_TABLE_PATH = ROOT / "backend" / "fixtures" / "vendor_module_roadmap_dummy" / "vendor_feature_table.csv"
OUTCOME_TABLE_PATH = ROOT / "backend" / "fixtures" / "vendor_module_roadmap_dummy" / "vendor_outcomes.csv"
MODEL_DIR = ROOT / "backend" / "app" / "ml" / "model"
TRAINING_SUMMARY_PATH = MODEL_DIR / "training_summary.json"
METADATA_PATH = MODEL_DIR / "metadata.json"
REGISTRY_PATH = MODEL_DIR / "registry.json"
FEATURES_PATH = MODEL_DIR / "features.pkl"
MODEL_PATH = MODEL_DIR / "vendor_model.pkl"

from backend.app.ml.train_model import build_time_splits, fit_imputer, load_joined_dataset, prepare_matrices
from backend.app.ml.predict import predict_vendor

assert FEATURE_TABLE_PATH.exists(), f"Missing feature table: {FEATURE_TABLE_PATH}"
assert OUTCOME_TABLE_PATH.exists(), f"Missing outcome table: {OUTCOME_TABLE_PATH}"
assert TRAINING_SUMMARY_PATH.exists(), f"Missing training summary: {TRAINING_SUMMARY_PATH}"
assert METADATA_PATH.exists(), f"Missing metadata: {METADATA_PATH}"
assert REGISTRY_PATH.exists(), f"Missing registry: {REGISTRY_PATH}"
assert FEATURES_PATH.exists(), f"Missing features artifact: {FEATURES_PATH}"
assert MODEL_PATH.exists(), f"Missing model artifact: {MODEL_PATH}"

print("Root:", ROOT)
print("Feature table:", FEATURE_TABLE_PATH)
print("Outcome table:", OUTCOME_TABLE_PATH)
print("Model dir:", MODEL_DIR)
"""
        )
    )

    cells.append(
        nbf.v4.new_markdown_cell(
            """## 1. Problem Framing

Target model aktif saat ini adalah `hold_next_period`, artinya model memprediksi apakah vendor kemungkinan perlu ditahan (`hold`) pada periode berikutnya.

Pemisahan peran sistem:

- **AHP**: business scoring rule-based untuk evaluasi periode berjalan
- **ML**: prediksi risk/outcome periode berikutnya

Ini penting untuk menjelaskan ke dosen bahwa model tidak dipakai untuk menggantikan penilaian procurement, tetapi sebagai sinyal risiko tambahan.
"""
        )
    )

    cells.append(
        nbf.v4.new_code_cell(
            """features = pd.read_csv(FEATURE_TABLE_PATH)
outcomes = pd.read_csv(OUTCOME_TABLE_PATH)
training_summary = json.loads(TRAINING_SUMMARY_PATH.read_text(encoding="utf-8"))
metadata = json.loads(METADATA_PATH.read_text(encoding="utf-8"))
registry = json.loads(REGISTRY_PATH.read_text(encoding="utf-8"))

display(pd.DataFrame(registry))
metadata
"""
        )
    )

    cells.append(
        nbf.v4.new_markdown_cell(
            """## 2. Dataset Overview

Satu baris pada feature table mewakili satu vendor per periode. Outcome disimpan terpisah agar target model tidak tercampur dengan fitur input.
"""
        )
    )

    cells.append(
        nbf.v4.new_code_cell(
            """joined, feature_columns, outcome_columns = load_joined_dataset(
    FEATURE_TABLE_PATH,
    OUTCOME_TABLE_PATH,
    metadata["target_name"],
)

print("Joined rows:", len(joined))
print("Feature columns:", feature_columns)
print("Outcome columns:", outcome_columns)

display(joined.head())
display(joined.describe(include="all").transpose().head(20))
"""
        )
    )

    cells.append(
        nbf.v4.new_code_cell(
            """period_distribution = (
    joined.groupby("period_end")[metadata["target_name"]]
    .agg(["count", "sum", "mean"])
    .rename(columns={"count": "rows", "sum": "positive_labels", "mean": "positive_rate"})
    .reset_index()
)

display(period_distribution)

fig, ax = plt.subplots(figsize=(11, 4))
sns.barplot(data=period_distribution, x="period_end", y="positive_rate", color="#0f766e", ax=ax)
ax.set_title("Positive Label Rate per Period")
ax.set_xlabel("Period")
ax.set_ylabel("Positive Rate")
ax.tick_params(axis="x", rotation=45)
plt.tight_layout()
plt.show()
"""
        )
    )

    cells.append(
        nbf.v4.new_markdown_cell(
            """## 3. Time-Based Split Validation

Evaluasi tidak memakai random split. Train hanya melihat periode lama, calibration melihat periode sesudah train, dan test memakai periode yang paling baru.
"""
        )
    )

    cells.append(
        nbf.v4.new_code_cell(
            """train_df, calibration_df, test_df = build_time_splits(joined)

split_summary = pd.DataFrame(
    {
        "split": ["train", "calibration", "test"],
        "rows": [len(train_df), len(calibration_df), len(test_df)],
        "periods": [
            ", ".join(sorted(train_df["period_end"].astype(str).unique())),
            ", ".join(sorted(calibration_df["period_end"].astype(str).unique())),
            ", ".join(sorted(test_df["period_end"].astype(str).unique())),
        ],
    }
)

display(split_summary)
display(pd.DataFrame({key: pd.Series(value) for key, value in metadata["period_splits"].items()}))
"""
        )
    )

    cells.append(
        nbf.v4.new_markdown_cell(
            """## 4. Baseline vs Challenger Metrics

Bagian ini menjawab pertanyaan utama dosen: model mana yang dipilih dan kenapa. Accuracy tidak dipakai sebagai metric utama.
"""
        )
    )

    cells.append(
        nbf.v4.new_code_cell(
            """metrics_rows = []
for model_name, payload in training_summary["results"].items():
    row = {"model_name": model_name, "family": payload["family"]}
    row.update(payload["metrics"])
    metrics_rows.append(row)

metrics_df = pd.DataFrame(metrics_rows).sort_values(["pr_auc", "f1", "recall"], ascending=False)
display(metrics_df)

fig, axes = plt.subplots(1, 4, figsize=(18, 4))
for axis, metric_name in zip(axes, ["f1", "recall", "pr_auc", "brier"], strict=True):
    sns.barplot(data=metrics_df, x="model_name", y=metric_name, palette="crest", ax=axis)
    axis.set_title(metric_name.upper())
    axis.set_xlabel("")
    axis.tick_params(axis="x", rotation=15)
plt.tight_layout()
plt.show()
"""
        )
    )

    cells.append(
        nbf.v4.new_markdown_cell(
            """## 5. Champion Test Evaluation

Di bawah ini kita hitung ulang performa model champion pada test split terbaru agar bukti evaluasi tidak hanya berasal dari file JSON.
"""
        )
    )

    cells.append(
        nbf.v4.new_code_cell(
            """x_train, y_train, _ = prepare_matrices(train_df, metadata["target_name"], feature_columns)
x_calibration, y_calibration, _ = prepare_matrices(calibration_df, metadata["target_name"], feature_columns)
x_test, y_test, _ = prepare_matrices(test_df, metadata["target_name"], feature_columns)

x_train_imputed, x_calibration_imputed, x_test_imputed, stats_frame = fit_imputer(
    x_train, x_calibration, x_test
)

feature_artifact = joblib.load(FEATURES_PATH)
champion_model = joblib.load(MODEL_PATH)

assert list(feature_artifact) == feature_columns, "Feature artifact mismatch with feature table columns."

test_probabilities = champion_model.predict_proba(x_test_imputed)[:, 1]
test_predictions = (test_probabilities >= metadata["threshold"]).astype(int)

champion_metrics = {
    "precision": precision_score(y_test, test_predictions, zero_division=0),
    "recall": recall_score(y_test, test_predictions, zero_division=0),
    "f1": f1_score(y_test, test_predictions, zero_division=0),
    "pr_auc": average_precision_score(y_test, test_probabilities),
    "brier": brier_score_loss(y_test, test_probabilities),
}

pd.DataFrame([champion_metrics]).round(4)
"""
        )
    )

    cells.append(
        nbf.v4.new_code_cell(
            """cm = confusion_matrix(y_test, test_predictions)
disp = ConfusionMatrixDisplay(confusion_matrix=cm, display_labels=["stable", "hold"])
disp.plot(cmap="Blues")
plt.title("Champion Confusion Matrix on Test Split")
plt.grid(False)
plt.show()

print(classification_report(y_test, test_predictions, target_names=["stable", "hold"], zero_division=0))
"""
        )
    )

    cells.append(
        nbf.v4.new_code_cell(
            """precision_curve, recall_curve, _ = precision_recall_curve(y_test, test_probabilities)

fig, ax = plt.subplots(figsize=(7, 5))
ax.plot(recall_curve, precision_curve, color="#0f766e", linewidth=2)
ax.set_title("Precision-Recall Curve")
ax.set_xlabel("Recall")
ax.set_ylabel("Precision")
ax.set_xlim(0, 1)
ax.set_ylim(0, 1.05)
plt.tight_layout()
plt.show()
"""
        )
    )

    cells.append(
        nbf.v4.new_code_cell(
            """prob_true, prob_pred = calibration_curve(y_test, test_probabilities, n_bins=5, strategy="quantile")

fig, ax = plt.subplots(figsize=(6, 6))
ax.plot([0, 1], [0, 1], linestyle="--", color="gray", label="Perfect calibration")
ax.plot(prob_pred, prob_true, marker="o", linewidth=2, color="#0369a1", label="Champion model")
ax.set_title("Calibration Curve")
ax.set_xlabel("Mean predicted probability")
ax.set_ylabel("Observed positive rate")
ax.legend()
plt.tight_layout()
plt.show()
"""
        )
    )

    cells.append(
        nbf.v4.new_markdown_cell(
            """## 6. Feature Importance

Feature importance diambil dari artifact model champion dan bisa dipakai untuk menjelaskan faktor utama yang mendorong prediksi risiko.
"""
        )
    )

    cells.append(
        nbf.v4.new_code_cell(
            """importance_df = (
    pd.DataFrame(
        [
            {"feature": feature_name, "importance": importance}
            for feature_name, importance in metadata.get("feature_importances", {}).items()
        ]
    )
    .sort_values("importance", ascending=False)
)

display(importance_df)

fig, ax = plt.subplots(figsize=(10, 5))
sns.barplot(data=importance_df.head(10), x="importance", y="feature", palette="mako", ax=ax)
ax.set_title("Top Feature Importances")
ax.set_xlabel("Importance")
ax.set_ylabel("")
plt.tight_layout()
plt.show()
"""
        )
    )

    cells.append(
        nbf.v4.new_markdown_cell(
            """## 7. Example Predictions

Bagian ini berguna untuk demo ke dosen karena menunjukkan output inference yang benar-benar akan dikirim API: label, probability, model version, dan top driver.
"""
        )
    )

    cells.append(
        nbf.v4.new_code_cell(
            """sample_rows = test_df.sort_values(["period_end", "vendor_id"]).tail(5).copy()
prediction_rows = []

for _, row in sample_rows.iterrows():
    feature_payload = {feature_name: row[feature_name] for feature_name in feature_columns}
    prediction = predict_vendor(feature_payload)
    prediction_rows.append(
        {
            "vendor_id": row["vendor_id"],
            "period_end": row["period_end"],
            "actual_label": row[metadata["target_name"]],
            "predicted_label": prediction["prediction_label"],
            "probability": prediction["probability"],
            "risk_level": prediction["risk_level"],
            "category": prediction["category"],
            "model_version": prediction["model_version"],
            "top_driver": prediction["explanation"][0]["feature"] if prediction["explanation"] else None,
        }
    )

display(pd.DataFrame(prediction_rows))
"""
        )
    )

    cells.append(
        nbf.v4.new_markdown_cell(
            """## 8. Conclusion Template for Presentation

Contoh narasi yang aman:

1. Model dievaluasi menggunakan **time-based split**, bukan random split, agar lebih sesuai dengan data periodik vendor.
2. Metric utama yang dilihat adalah **F1**, **recall**, **PR-AUC**, dan **calibration/Brier score**.
3. Challenger dipilih sebagai champion karena memberi hasil terbaik pada test period terbaru.
4. Meski hasil prototype tinggi, dataset saat ini masih berbasis dummy production-style sehingga bukti ini diposisikan sebagai **prototype experiment with correct methodology**, bukan final production evidence.
"""
        )
    )

    notebook.cells = cells
    return notebook


def main() -> None:
    NOTEBOOK_DIR.mkdir(parents=True, exist_ok=True)
    notebook = build_notebook()
    NOTEBOOK_PATH.write_text(nbf.writes(notebook), encoding="utf-8")
    print(f"Notebook written to {NOTEBOOK_PATH}")


if __name__ == "__main__":
    main()
