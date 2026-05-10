from __future__ import annotations

from pathlib import Path

from predict import predict_vendor


def run_tests() -> None:
    model_dir = Path(__file__).resolve().parent / "model"
    print(f"Using model artifacts from: {model_dir}")

    healthy_vendor = {
        "avg_score_3m": 88.4,
        "score_trend_3m": 4.2,
        "doc_rejection_count_3m": 0,
        "doc_missing_days": 1,
        "approval_cycle_days": 4,
        "complaint_count_3m": 1,
        "issue_recurrence_rate": 0.08,
        "late_response_rate": 0.07,
        "compliance_gap_count": 0,
        "site_count_served": 4,
        "evaluation_volatility": 1.1,
        "evidence_completeness_ratio": 0.93,
    }

    risky_vendor = {
        "avg_score_3m": 62.1,
        "score_trend_3m": -10.5,
        "doc_rejection_count_3m": 3,
        "doc_missing_days": 28,
        "approval_cycle_days": 16,
        "complaint_count_3m": 7,
        "issue_recurrence_rate": 0.61,
        "late_response_rate": 0.38,
        "compliance_gap_count": 3,
        "site_count_served": 2,
        "evaluation_volatility": 7.8,
        "evidence_completeness_ratio": 0.49,
    }

    mid_vendor = {
        "avg_score_3m": 75.2,
        "score_trend_3m": -1.4,
        "doc_rejection_count_3m": 1,
        "doc_missing_days": 9,
        "approval_cycle_days": 9,
        "complaint_count_3m": 3,
        "issue_recurrence_rate": 0.24,
        "late_response_rate": 0.18,
        "compliance_gap_count": 1,
        "site_count_served": 3,
        "evaluation_volatility": 3.4,
        "evidence_completeness_ratio": 0.76,
    }

    print("HEALTHY:", predict_vendor(healthy_vendor))
    print("RISKY:", predict_vendor(risky_vendor))
    print("MID:", predict_vendor(mid_vendor))


if __name__ == "__main__":
    run_tests()
