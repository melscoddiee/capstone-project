// BERKAS INI DIBUAT OTOMATIS. JANGAN DIEDIT TANGAN.
// Sumber: fungsi dan model produksi di backend/app/ (services + ml).
// Diambil pada: 2026-07-23 01:50 WIB
// Commit saat pengambilan: 32d5dd6
//
// Perbarui dengan menjalankan dari folder illustration:
//   ../../backend/.venv/bin/python tools/build_vendor_frames.py

window.VENDOR_FRAMES = {
 "generatedAt": "2026-07-23 01:50 WIB",
 "revision": "32d5dd6",
 "marketBenchmark": 5000000.0,
 "criteria": [
  {
   "code": "KPI01",
   "name": "On-Time Performance",
   "weight": 0.25,
   "description": "Measures whether the vendor completes pickups, deliveries, or assigned logistics services on the agreed schedule.",
   "guidance": "Strong (85-100) = service is consistently on time, Acceptable (70-84) = minor delays occur but remain manageable, Follow-up (0-69) = delays are frequent or disrupt operations."
  },
  {
   "code": "KPI02",
   "name": "Operational Reliability",
   "weight": 0.2,
   "description": "Measures service consistency, fleet or resource readiness, and the vendor's ability to fulfill assigned logistics work.",
   "guidance": "Strong (85-100) = service is stable and resources are ready, Acceptable (70-84) = occasional operational gaps occur, Follow-up (0-69) = reliability gaps frequently affect service execution."
  },
  {
   "code": "KPI03",
   "name": "Service Execution Quality",
   "weight": 0.2,
   "description": "Measures execution quality, handling accuracy, shipment or service condition, and field work quality.",
   "guidance": "Strong (85-100) = execution quality is consistently good, Acceptable (70-84) = minor quality issues occur, Follow-up (0-69) = repeated handling, accuracy, or service quality issues need action."
  },
  {
   "code": "KPI04",
   "name": "Compliance & Documentation Accuracy",
   "weight": 0.2,
   "description": "Measures SLA compliance, operational document accuracy, proof of delivery, invoice support, and required logistics records.",
   "guidance": "Strong (85-100) = documents and SLA compliance are complete and accurate, Acceptable (70-84) = minor documentation gaps occur, Follow-up (0-69) = repeated missing or inaccurate records affect accountability."
  },
  {
   "code": "KPI05",
   "name": "Incident & Complaint Control",
   "weight": 0.15,
   "description": "Measures incident frequency, complaint control, issue response, and corrective action quality during the review period.",
   "guidance": "Strong (85-100) = incidents are rare and handled quickly, Acceptable (70-84) = issues occur but are controlled, Follow-up (0-69) = repeated incidents or weak issue handling require corrective action."
  }
 ],
 "selectionWeights": {
  "legal_compliance_score": 0.25,
  "logistics_capability_score": 0.25,
  "cost_competitiveness_score": 0.2,
  "service_fit_score": 0.15,
  "experience_reference_score": 0.1,
  "responsiveness_score": 0.05
 },
 "vendors": [
  {
   "key": "lengkap",
   "name": "PT Andalan Logistik",
   "headline": "Dokumen lengkap dan sudah terverifikasi",
   "status": "approved",
   "serviceType": "RWM, waste hauling",
   "requiredDocuments": [
    "NIB_OSS",
    "NPWP",
    "COMPANY_PROFILE",
    "LOGISTICS_CAPABILITY",
    "IZIN_ANGKUT_SAMPAH_DLH"
   ],
   "documents": [
    {
     "type": "NIB_OSS",
     "status": "verified"
    },
    {
     "type": "NPWP",
     "status": "verified"
    },
    {
     "type": "COMPANY_PROFILE",
     "status": "verified"
    },
    {
     "type": "LOGISTICS_CAPABILITY",
     "status": "verified"
    },
    {
     "type": "IZIN_ANGKUT_SAMPAH_DLH",
     "status": "verified"
    }
   ],
   "midPrice": 3900000.0,
   "priceRatio": 0.78,
   "validationState": {
    "profile_complete": true,
    "required_documents_uploaded": true,
    "documents_approved": true,
    "is_vendor_valid": true,
    "ready_for_evaluation": true,
    "ready_for_selection": true,
    "qualification_status": "qualified",
    "document_status": "verified"
   },
   "validationIssues": [],
   "qualification": {
    "total": 100.0,
    "breakdown": {
     "document_completeness": {
      "score": 50.0,
      "max": 50,
      "weight": 0.5,
      "detail": "5/5 required documents verified"
     },
     "profile_completeness": {
      "score": 30.0,
      "max": 30,
      "weight": 0.3,
      "detail": "All essential profile fields complete"
     },
     "compliance_check": {
      "score": 20.0,
      "max": 20,
      "weight": 0.2,
      "items": [
       {
        "label": "Tax number on file",
        "earned": 5.0,
        "max": 5.0,
        "passed": true
       },
       {
        "label": "Business License (NIB/OSS) verified",
        "earned": 5.0,
        "max": 5.0,
        "passed": true
       },
       {
        "label": "DLH waste hauling permit verified (regulated activity)",
        "earned": 10.0,
        "max": 10.0,
        "passed": true
       }
      ]
     }
    },
    "recommendation": "Ready to qualify"
   },
   "featureScores": {
    "qualification_status": "qualified",
    "qualification_code": 2.0,
    "required_docs_uploaded_count": 4.0,
    "required_docs_verified_count": 4.0,
    "legal_compliance_score": 95.0,
    "logistics_capability_score": 82.0,
    "cost_competitiveness_score": 88.0,
    "service_fit_score": 82.0,
    "experience_reference_score": 77.0,
    "responsiveness_score": 78.0
   },
   "weightedScore": 85.75,
   "selection": {
    "qualification_status": "qualified",
    "selection_status": "preferred",
    "selection_score": 85.75,
    "selection_recommendation": "Preferred",
    "onboarding_risk_probability": 0.0857,
    "onboarding_risk_label": "low"
   },
   "mlSelection": {
    "recommendation": "Preferred",
    "selection_status": "preferred",
    "probabilities": {
     "Consider with caution": 0.124847,
     "Not recommended": 0.003968,
     "Preferred": 0.871186
    },
    "risk_probability": 0.0857,
    "risk_label": "low",
    "model_version": "randomforestselection_selection_20260626T001913Z",
    "model_family": "RandomForestSelection",
    "features_used": {
     "qualification_code": 2.0,
     "required_docs_uploaded_count": 4.0,
     "required_docs_verified_count": 4.0,
     "legal_compliance_score": 95.0,
     "logistics_capability_score": 82.0,
     "cost_competitiveness_score": 88.0,
     "service_fit_score": 82.0,
     "experience_reference_score": 77.0,
     "responsiveness_score": 78.0,
     "ahp_selection_score": 85.75
    }
   }
  },
  {
   "key": "catatan",
   "name": "CV Mitra Angkut",
   "headline": "Dokumen lengkap tetapi sebagian masih menunggu verifikasi",
   "status": "approved",
   "serviceType": "general cargo",
   "requiredDocuments": [
    "NIB_OSS",
    "NPWP",
    "COMPANY_PROFILE",
    "LOGISTICS_CAPABILITY"
   ],
   "documents": [
    {
     "type": "NIB_OSS",
     "status": "verified"
    },
    {
     "type": "NPWP",
     "status": "verified"
    },
    {
     "type": "COMPANY_PROFILE",
     "status": "pending"
    },
    {
     "type": "LOGISTICS_CAPABILITY",
     "status": "pending"
    }
   ],
   "midPrice": 6200000.0,
   "priceRatio": 1.24,
   "validationState": {
    "profile_complete": true,
    "required_documents_uploaded": true,
    "documents_approved": false,
    "is_vendor_valid": false,
    "ready_for_evaluation": false,
    "ready_for_selection": true,
    "qualification_status": "qualified_with_note",
    "document_status": "pending"
   },
   "validationIssues": [
    "Required qualification documents are still pending procurement verification."
   ],
   "qualification": {
    "total": 75.0,
    "breakdown": {
     "document_completeness": {
      "score": 25.0,
      "max": 50,
      "weight": 0.5,
      "detail": "2/4 required documents verified"
     },
     "profile_completeness": {
      "score": 30.0,
      "max": 30,
      "weight": 0.3,
      "detail": "All essential profile fields complete"
     },
     "compliance_check": {
      "score": 20.0,
      "max": 20,
      "weight": 0.2,
      "items": [
       {
        "label": "Tax number on file",
        "earned": 5.0,
        "max": 5.0,
        "passed": true
       },
       {
        "label": "Business License (NIB/OSS) verified",
        "earned": 5.0,
        "max": 5.0,
        "passed": true
       },
       {
        "label": "Operating track record or certification on file",
        "earned": 10.0,
        "max": 10.0,
        "passed": true
       }
      ]
     }
    },
    "recommendation": "Qualify with note"
   },
   "featureScores": {
    "qualification_status": "qualified_with_note",
    "qualification_code": 1.0,
    "required_docs_uploaded_count": 4.0,
    "required_docs_verified_count": 2.0,
    "legal_compliance_score": 72.0,
    "logistics_capability_score": 82.0,
    "cost_competitiveness_score": 55.0,
    "service_fit_score": 82.0,
    "experience_reference_score": 59.0,
    "responsiveness_score": 78.0
   },
   "weightedScore": 71.6,
   "selection": {
    "qualification_status": "qualified_with_note",
    "selection_status": "consider_with_caution",
    "selection_score": 71.6,
    "selection_recommendation": "Consider with caution",
    "onboarding_risk_probability": 0.671,
    "onboarding_risk_label": "high"
   },
   "mlSelection": {
    "recommendation": "Consider with caution",
    "selection_status": "consider_with_caution",
    "probabilities": {
     "Consider with caution": 0.910782,
     "Not recommended": 0.068658,
     "Preferred": 0.020559
    },
    "risk_probability": 0.671,
    "risk_label": "high",
    "model_version": "randomforestselection_selection_20260626T001913Z",
    "model_family": "RandomForestSelection",
    "features_used": {
     "qualification_code": 1.0,
     "required_docs_uploaded_count": 4.0,
     "required_docs_verified_count": 2.0,
     "legal_compliance_score": 72.0,
     "logistics_capability_score": 82.0,
     "cost_competitiveness_score": 55.0,
     "service_fit_score": 82.0,
     "experience_reference_score": 59.0,
     "responsiveness_score": 78.0,
     "ahp_selection_score": 71.6
    }
   }
  },
  {
   "key": "kurang",
   "name": "UD Sinar Baru",
   "headline": "Profil belum lengkap dan ada dokumen wajib yang ditolak",
   "status": "pending",
   "serviceType": "general cargo",
   "requiredDocuments": [
    "NIB_OSS",
    "NPWP",
    "COMPANY_PROFILE",
    "LOGISTICS_CAPABILITY"
   ],
   "documents": [
    {
     "type": "NIB_OSS",
     "status": "verified"
    },
    {
     "type": "NPWP",
     "status": "rejected"
    },
    {
     "type": "COMPANY_PROFILE",
     "status": "pending"
    }
   ],
   "midPrice": null,
   "priceRatio": null,
   "validationState": {
    "profile_complete": false,
    "required_documents_uploaded": false,
    "documents_approved": false,
    "is_vendor_valid": false,
    "ready_for_evaluation": false,
    "ready_for_selection": false,
    "qualification_status": "not_qualified",
    "document_status": "rejected"
   },
   "validationIssues": [
    "Complete the qualification profile, commercial offer, service coverage, and logistics capability data.",
    "Upload required documents: Logistics Capability.",
    "Resolve rejected documents: Tax ID (NPWP).",
    "Vendor qualification decision is still pending procurement review."
   ],
   "qualification": {
    "total": 22.5,
    "breakdown": {
     "document_completeness": {
      "score": 12.5,
      "max": 50,
      "weight": 0.5,
      "detail": "1/4 required documents verified"
     },
     "profile_completeness": {
      "score": 0.0,
      "max": 30,
      "weight": 0.3,
      "detail": "Profile is missing essential fields"
     },
     "compliance_check": {
      "score": 10.0,
      "max": 20,
      "weight": 0.2,
      "items": [
       {
        "label": "Tax number on file",
        "earned": 0.0,
        "max": 5.0,
        "passed": false
       },
       {
        "label": "Business License (NIB/OSS) verified",
        "earned": 5.0,
        "max": 5.0,
        "passed": true
       },
       {
        "label": "Operating track record or certification on file",
        "earned": 5.0,
        "max": 10.0,
        "passed": false
       }
      ]
     }
    },
    "recommendation": "Significant gaps \u2014 send back or hold"
   },
   "featureScores": {
    "qualification_status": "not_qualified",
    "qualification_code": 0.0,
    "required_docs_uploaded_count": 3.0,
    "required_docs_verified_count": 1.0,
    "legal_compliance_score": 35.0,
    "logistics_capability_score": 82.0,
    "cost_competitiveness_score": 55.0,
    "service_fit_score": 82.0,
    "experience_reference_score": 49.0,
    "responsiveness_score": 78.0
   },
   "weightedScore": 61.35,
   "selection": {
    "qualification_status": "not_qualified",
    "selection_status": "not_recommended",
    "selection_score": 61.35,
    "selection_recommendation": "Not recommended",
    "onboarding_risk_probability": 1.0,
    "onboarding_risk_label": "high"
   },
   "mlSelection": {
    "recommendation": "Not recommended",
    "selection_status": "not_recommended",
    "probabilities": {
     "Consider with caution": 0.00022,
     "Not recommended": 0.997533,
     "Preferred": 0.002247
    },
    "risk_probability": 1.0,
    "risk_label": "high",
    "model_version": "randomforestselection_selection_20260626T001913Z",
    "model_family": "RandomForestSelection",
    "features_used": {
     "qualification_code": 0.0,
     "required_docs_uploaded_count": 3.0,
     "required_docs_verified_count": 1.0,
     "legal_compliance_score": 35.0,
     "logistics_capability_score": 82.0,
     "cost_competitiveness_score": 55.0,
     "service_fit_score": 82.0,
     "experience_reference_score": 49.0,
     "responsiveness_score": 78.0,
     "ahp_selection_score": 61.35
    }
   }
  }
 ],
 "evaluation": {
  "criteriaVersion": "2026-Q1",
  "totalWeight": 1.0,
  "categoryRanges": {
   "strong": [
    85.0,
    100.0
   ],
   "acceptable": [
    70.0,
    84.0
   ],
   "follow_up": [
    0.0,
    69.0
   ]
  },
  "previousTotals": [
   79.4,
   83.1
  ],
  "steps": [
   {
    "code": "KPI01",
    "name": "On-Time Performance",
    "weight": 0.25,
    "score": 88.0,
    "category": "strong",
    "categoryRange": [
     85.0,
     100.0
    ],
    "categoryValid": true,
    "normalizedScore": 0.88,
    "normalizedWeight": 0.25,
    "weightedScore": 0.22,
    "runningTotal": 0.22,
    "needsFollowUp": false
   },
   {
    "code": "KPI02",
    "name": "Operational Reliability",
    "weight": 0.2,
    "score": 76.0,
    "category": "acceptable",
    "categoryRange": [
     70.0,
     84.0
    ],
    "categoryValid": true,
    "normalizedScore": 0.76,
    "normalizedWeight": 0.2,
    "weightedScore": 0.152,
    "runningTotal": 0.372,
    "needsFollowUp": false
   },
   {
    "code": "KPI03",
    "name": "Service Execution Quality",
    "weight": 0.2,
    "score": 82.0,
    "category": "acceptable",
    "categoryRange": [
     70.0,
     84.0
    ],
    "categoryValid": true,
    "normalizedScore": 0.82,
    "normalizedWeight": 0.2,
    "weightedScore": 0.164,
    "runningTotal": 0.536,
    "needsFollowUp": false
   },
   {
    "code": "KPI04",
    "name": "Compliance & Documentation Accuracy",
    "weight": 0.2,
    "score": 64.0,
    "category": "follow_up",
    "categoryRange": [
     0.0,
     69.0
    ],
    "categoryValid": true,
    "normalizedScore": 0.64,
    "normalizedWeight": 0.2,
    "weightedScore": 0.128,
    "runningTotal": 0.664,
    "needsFollowUp": true
   },
   {
    "code": "KPI05",
    "name": "Incident & Complaint Control",
    "weight": 0.15,
    "score": 90.0,
    "category": "strong",
    "categoryRange": [
     85.0,
     100.0
    ],
    "categoryValid": true,
    "normalizedScore": 0.9,
    "normalizedWeight": 0.15,
    "weightedScore": 0.135,
    "runningTotal": 0.799,
    "needsFollowUp": false
   }
  ],
  "weightedTotalScore": 0.799,
  "totalScore": 79.9,
  "kpiStatus": "Average",
  "kpiRiskLevel": "medium",
  "kpiRecommendation": "Vendor may continue operations with caution while weaker logistics KPIs are reviewed.",
  "derived": {
   "punctuality": 88.0,
   "reliability": 82.67,
   "compliance": 64.0
  },
  "mlFeatureColumns": [
   "avg_score_3m",
   "score_trend_3m",
   "doc_rejection_count_3m",
   "doc_missing_days",
   "approval_cycle_days",
   "complaint_count_3m",
   "issue_recurrence_rate",
   "late_response_rate",
   "compliance_gap_count",
   "site_count_served",
   "evaluation_volatility",
   "evidence_completeness_ratio"
  ],
  "mlPayload": {
   "avg_score_3m": 80.8,
   "score_trend_3m": 0.5,
   "doc_rejection_count_3m": 0.0,
   "doc_missing_days": 0.0,
   "approval_cycle_days": 17.0,
   "complaint_count_3m": 3.0,
   "issue_recurrence_rate": 0.34,
   "late_response_rate": 0.6,
   "compliance_gap_count": 0.0,
   "site_count_served": 2.0,
   "evaluation_volatility": 1.6391,
   "evidence_completeness_ratio": 1.0
  },
  "mlResult": {
   "prediction": "Good",
   "prediction_label": "stable",
   "target_name": "hold_next_period",
   "probability": 0.358,
   "threshold": 0.5,
   "risk_level": "low",
   "category": "Good",
   "model_version": "randomforest_hold_next_period_20260625T233554Z",
   "model_family": "RandomForest",
   "explanation": [
    {
     "feature": "late_response_rate",
     "value": 0.6,
     "median": 0.1419,
     "importance": 0.276397,
     "impact_score": 2.027558
    },
    {
     "feature": "doc_rejection_count_3m",
     "value": 0.0,
     "median": 2.5,
     "importance": 0.123249,
     "impact_score": 0.169847
    },
    {
     "feature": "evidence_completeness_ratio",
     "value": 1.0,
     "median": 0.8554,
     "importance": 0.066719,
     "impact_score": 0.157991
    }
   ],
   "features_used": {
    "avg_score_3m": 80.8,
    "score_trend_3m": 0.5,
    "doc_rejection_count_3m": 0.0,
    "doc_missing_days": 0.0,
    "approval_cycle_days": 17.0,
    "complaint_count_3m": 3.0,
    "issue_recurrence_rate": 0.34,
    "late_response_rate": 0.6,
    "compliance_gap_count": 0.0,
    "site_count_served": 2.0,
    "evaluation_volatility": 1.6391,
    "evidence_completeness_ratio": 1.0
   }
  },
  "finalRecommendation": "Vendor may continue operations with caution while weaker logistics KPIs are reviewed.",
  "recommendationOverridden": false
 },
 "pairwise": [
  {
   "left": "KPI01",
   "right": "KPI02",
   "leftWeight": 0.25,
   "rightWeight": 0.2,
   "ratio": 1.25,
   "leftToRight": 2.0,
   "rightToLeft": 0.5
  },
  {
   "left": "KPI01",
   "right": "KPI03",
   "leftWeight": 0.25,
   "rightWeight": 0.2,
   "ratio": 1.25,
   "leftToRight": 2.0,
   "rightToLeft": 0.5
  },
  {
   "left": "KPI01",
   "right": "KPI04",
   "leftWeight": 0.25,
   "rightWeight": 0.2,
   "ratio": 1.25,
   "leftToRight": 2.0,
   "rightToLeft": 0.5
  },
  {
   "left": "KPI01",
   "right": "KPI05",
   "leftWeight": 0.25,
   "rightWeight": 0.15,
   "ratio": 1.6667,
   "leftToRight": 3.0,
   "rightToLeft": 0.3333
  },
  {
   "left": "KPI02",
   "right": "KPI03",
   "leftWeight": 0.2,
   "rightWeight": 0.2,
   "ratio": 1.0,
   "leftToRight": 1.0,
   "rightToLeft": 1.0
  },
  {
   "left": "KPI02",
   "right": "KPI04",
   "leftWeight": 0.2,
   "rightWeight": 0.2,
   "ratio": 1.0,
   "leftToRight": 1.0,
   "rightToLeft": 1.0
  },
  {
   "left": "KPI02",
   "right": "KPI05",
   "leftWeight": 0.2,
   "rightWeight": 0.15,
   "ratio": 1.3333,
   "leftToRight": 2.0,
   "rightToLeft": 0.5
  },
  {
   "left": "KPI03",
   "right": "KPI04",
   "leftWeight": 0.2,
   "rightWeight": 0.2,
   "ratio": 1.0,
   "leftToRight": 1.0,
   "rightToLeft": 1.0
  },
  {
   "left": "KPI03",
   "right": "KPI05",
   "leftWeight": 0.2,
   "rightWeight": 0.15,
   "ratio": 1.3333,
   "leftToRight": 2.0,
   "rightToLeft": 0.5
  },
  {
   "left": "KPI04",
   "right": "KPI05",
   "leftWeight": 0.2,
   "rightWeight": 0.15,
   "ratio": 1.3333,
   "leftToRight": 2.0,
   "rightToLeft": 0.5
  }
 ],
 "models": {
  "risk": {
   "featureColumns": [
    "avg_score_3m",
    "score_trend_3m",
    "doc_rejection_count_3m",
    "doc_missing_days",
    "approval_cycle_days",
    "complaint_count_3m",
    "issue_recurrence_rate",
    "late_response_rate",
    "compliance_gap_count",
    "site_count_served",
    "evaluation_volatility",
    "evidence_completeness_ratio"
   ],
   "metadata": {
    "model_version": "randomforest_hold_next_period_20260625T233554Z",
    "model_family": "RandomForest",
    "target_name": "hold_next_period",
    "threshold": 0.5,
    "positive_label": "hold",
    "negative_label": "stable",
    "feature_importances": {
     "avg_score_3m": 0.22786295,
     "score_trend_3m": 0.00920407,
     "doc_rejection_count_3m": 0.12324867,
     "doc_missing_days": 0.06699645,
     "approval_cycle_days": 0.03997978,
     "complaint_count_3m": 0.1566594,
     "issue_recurrence_rate": 0.02522031,
     "late_response_rate": 0.27639682,
     "compliance_gap_count": 0.00527144,
     "site_count_served": 0.00100675,
     "evaluation_volatility": 0.0014343,
     "evidence_completeness_ratio": 0.06671905
    },
    "metrics": {
     "precision": 0.9286,
     "recall": 0.7647,
     "f1": 0.8387,
     "pr_auc": 0.9617,
     "brier": 0.0994
    },
    "train_rows": 90,
    "calibration_rows": 36,
    "test_rows": 36,
    "period_splits": {
     "train": [
      "2025-06",
      "2025-07",
      "2025-08",
      "2025-09",
      "2025-10"
     ],
     "calibration": [
      "2025-11",
      "2025-12"
     ],
     "test": [
      "2026-01",
      "2026-02"
     ]
    },
    "generated_at": "2026-06-25T23:35:54.255342+00:00"
   },
   "registry": [
    {
     "model_name": "random_forest",
     "model_family": "RandomForest",
     "target_name": "hold_next_period",
     "is_active": true,
     "metrics": {
      "precision": 0.9286,
      "recall": 0.7647,
      "f1": 0.8387,
      "pr_auc": 0.9617,
      "brier": 0.0994
     }
    },
    {
     "model_name": "challenger",
     "model_family": "HistGradientBoostingFallback",
     "target_name": "hold_next_period",
     "is_active": false,
     "metrics": {
      "precision": 0.8125,
      "recall": 0.7647,
      "f1": 0.7879,
      "pr_auc": 0.7324,
      "brier": 0.1944
     }
    }
   ]
  },
  "selection": {
   "featureColumns": [
    "qualification_code",
    "required_docs_uploaded_count",
    "required_docs_verified_count",
    "legal_compliance_score",
    "logistics_capability_score",
    "cost_competitiveness_score",
    "service_fit_score",
    "experience_reference_score",
    "responsiveness_score",
    "ahp_selection_score"
   ],
   "metadata": {
    "model_version": "randomforestselection_selection_20260626T001913Z",
    "model_family": "RandomForestSelection",
    "target_name": "final_recommendation",
    "classes": [
     "Consider with caution",
     "Not recommended",
     "Preferred"
    ],
    "feature_importances": {
     "qualification_code": 0.27001844,
     "required_docs_uploaded_count": 0.02971039,
     "required_docs_verified_count": 0.22564892,
     "legal_compliance_score": 0.15042288,
     "logistics_capability_score": 0.03502782,
     "cost_competitiveness_score": 0.00984904,
     "service_fit_score": 0.00692254,
     "experience_reference_score": 0.02469439,
     "responsiveness_score": 0.01265221,
     "ahp_selection_score": 0.23505337
    },
    "metrics": {
     "accuracy": 0.9867,
     "precision_macro": 0.9479,
     "recall_macro": 0.9479,
     "f1_macro": 0.9479,
     "f1_weighted": 0.9867
    },
    "train_rows": 700,
    "validation_rows": 150,
    "test_rows": 150,
    "generated_at": "2026-06-26T00:19:13.279740+00:00"
   },
   "registry": [
    {
     "model_name": "random_forest",
     "model_family": "RandomForestSelection",
     "target_name": "final_recommendation",
     "is_active": true,
     "metrics": {
      "accuracy": 0.9867,
      "precision_macro": 0.9479,
      "recall_macro": 0.9479,
      "f1_macro": 0.9479,
      "f1_weighted": 0.9867
     }
    },
    {
     "model_name": "challenger",
     "model_family": "HistGradientBoostingSelection",
     "target_name": "final_recommendation",
     "is_active": false,
     "metrics": {
      "accuracy": 0.9733,
      "precision_macro": 0.9413,
      "recall_macro": 0.9271,
      "f1_macro": 0.9338,
      "f1_weighted": 0.973
     }
    }
   ]
  }
 },
 "dataset": {
  "seed": 20260510,
  "generatedAt": "2026-06-25T23:55:14Z",
  "sourceCounts": {
   "F1_logistik": 16,
   "F2_master_data": 1009,
   "F3_master_vc": 1109,
   "Pengangkut_Berizin_reference": 58
  },
  "mergedTotal": 2134,
  "uniqueTotal": 1163,
  "tier1": {
   "source": "Copy of Database Vendor Logistik (1).xlsx / Sheet1",
   "nVendors": 16,
   "serviceTypes": {
    "Trading & RWM": 0.25,
    "RWM": 0.4375,
    "Trading": 0.3125
   },
   "capabilityMarginal": {
    "capability_pickup": 0.375,
    "capability_cde": 0.375,
    "capability_cdd": 0.5625,
    "capability_fuso": 0.25,
    "capability_tronton": 0.375,
    "capability_dumptruck": 0.1875,
    "capability_other_vehicle": 0.0
   },
   "wastePermitRate": 0.3077
  },
  "dlhVendorCount": 65,
  "anonymizedCount": 1163,
  "fileRows": {
   "vendors.csv": 24,
   "vendor_selection_master_raw.csv": 1000,
   "vendor_selection_assessment.csv": 1000,
   "vendor_capabilities.csv": 24,
   "vendor_documents.csv": 216,
   "vendor_review_log.csv": 413,
   "evaluation_criteria_versions.csv": 2,
   "evaluation_criteria.csv": 60,
   "ahp_pairwise_matrix.csv": 42,
   "vendor_evaluations.csv": 216,
   "vendor_evaluation_items.csv": 6480,
   "vendor_evaluation_results.csv": 216,
   "vendor_complaints.csv": 216,
   "vendor_sla_history.csv": 216,
   "vendor_notifications.csv": 372,
   "vendor_feature_table.csv": 162,
   "vendor_outcomes.csv": 162,
   "vendor_ranking_snapshot.csv": 18,
   "procurement_analytics_monthly.csv": 12,
   "model_registry.csv": 2
  },
  "fileCount": 20,
  "selection": {
   "rows": 1000,
   "realIdentities": 65,
   "syntheticIdentities": 935,
   "realExamples": [
    "PT. ARIE KARYA UTAMA",
    "PT. Wasteforchange Alam Indonesia",
    "PT. Reksa Wijaya Mandiri",
    "BLUD UNIT PENGELOLA SAMPAH TERPADU"
   ],
   "labels": {
    "Not recommended": 788,
    "Preferred": 55,
    "Consider with caution": 157
   },
   "qualification": {
    "not_qualified": 781,
    "qualified": 41,
    "qualified_with_note": 178
   },
   "testLabels": {
    "Not recommended": 110,
    "Consider with caution": 32,
    "Preferred": 8
   },
   "testRows": 150,
   "majorityBaseline": 0.7333
  },
  "risk": {
   "featureRows": 162,
   "outcomeRows": 162,
   "vendors": 18,
   "periods": [
    "2025-06",
    "2025-07",
    "2025-08",
    "2025-09",
    "2025-10",
    "2025-11",
    "2025-12",
    "2026-01",
    "2026-02"
   ],
   "holdPositive": 64,
   "holdRate": 0.3951
  },
  "walkthrough": {
   "vendorId": "V008",
   "periods": [
    "2025-04",
    "2025-05",
    "2025-06",
    "2025-07",
    "2025-08",
    "2025-09",
    "2025-10",
    "2025-11",
    "2025-12",
    "2026-01",
    "2026-02",
    "2026-03"
   ],
   "timeline": [
    {
     "period": "2025-04",
     "ahpScore": 76.44,
     "mlProbability": 0.19,
     "complaintCount": 2,
     "lateResponseRate": 0.1094,
     "issueRecurrenceRate": 0.3176,
     "belowSla": false,
     "hasFeatureRow": false,
     "holdNextPeriod": null
    },
    {
     "period": "2025-05",
     "ahpScore": 77.95,
     "mlProbability": 0.2291,
     "complaintCount": 2,
     "lateResponseRate": 0.1175,
     "issueRecurrenceRate": 0.2034,
     "belowSla": false,
     "hasFeatureRow": false,
     "holdNextPeriod": null
    },
    {
     "period": "2025-06",
     "ahpScore": 76.37,
     "mlProbability": 0.1982,
     "complaintCount": 1,
     "lateResponseRate": 0.1383,
     "issueRecurrenceRate": 0.2078,
     "belowSla": false,
     "hasFeatureRow": true,
     "holdNextPeriod": 0
    },
    {
     "period": "2025-07",
     "ahpScore": 74.8,
     "mlProbability": 0.1882,
     "complaintCount": 2,
     "lateResponseRate": 0.1468,
     "issueRecurrenceRate": 0.2015,
     "belowSla": false,
     "hasFeatureRow": true,
     "holdNextPeriod": 0
    },
    {
     "period": "2025-08",
     "ahpScore": 76.34,
     "mlProbability": 0.2165,
     "complaintCount": 1,
     "lateResponseRate": 0.1499,
     "issueRecurrenceRate": 0.1034,
     "belowSla": false,
     "hasFeatureRow": true,
     "holdNextPeriod": 0
    },
    {
     "period": "2025-09",
     "ahpScore": 77.18,
     "mlProbability": 0.2022,
     "complaintCount": 2,
     "lateResponseRate": 0.1073,
     "issueRecurrenceRate": 0.2722,
     "belowSla": false,
     "hasFeatureRow": true,
     "holdNextPeriod": 0
    },
    {
     "period": "2025-10",
     "ahpScore": 74.39,
     "mlProbability": 0.1936,
     "complaintCount": 2,
     "lateResponseRate": 0.1538,
     "issueRecurrenceRate": 0.258,
     "belowSla": false,
     "hasFeatureRow": true,
     "holdNextPeriod": 0
    },
    {
     "period": "2025-11",
     "ahpScore": 70.98,
     "mlProbability": 0.24,
     "complaintCount": 2,
     "lateResponseRate": 0.121,
     "issueRecurrenceRate": 0.2862,
     "belowSla": false,
     "hasFeatureRow": true,
     "holdNextPeriod": 0
    },
    {
     "period": "2025-12",
     "ahpScore": 70.49,
     "mlProbability": 0.1916,
     "complaintCount": 1,
     "lateResponseRate": 0.1689,
     "issueRecurrenceRate": 0.1821,
     "belowSla": false,
     "hasFeatureRow": true,
     "holdNextPeriod": 1
    },
    {
     "period": "2026-01",
     "ahpScore": 69.85,
     "mlProbability": 0.2216,
     "complaintCount": 2,
     "lateResponseRate": 0.1482,
     "issueRecurrenceRate": 0.3154,
     "belowSla": false,
     "hasFeatureRow": true,
     "holdNextPeriod": 1
    },
    {
     "period": "2026-02",
     "ahpScore": 69.49,
     "mlProbability": 0.2795,
     "complaintCount": 2,
     "lateResponseRate": 0.1434,
     "issueRecurrenceRate": 0.2657,
     "belowSla": false,
     "hasFeatureRow": true,
     "holdNextPeriod": 1
    },
    {
     "period": "2026-03",
     "ahpScore": 69.94,
     "mlProbability": 0.2574,
     "complaintCount": 3,
     "lateResponseRate": 0.2008,
     "issueRecurrenceRate": 0.3137,
     "belowSla": true,
     "hasFeatureRow": false,
     "holdNextPeriod": null
    }
   ],
   "focusPeriod": "2025-12",
   "focusIndex": 8,
   "windowPeriods": [
    "2025-10",
    "2025-11",
    "2025-12"
   ],
   "labelPeriod": "2026-01",
   "featureRow": {
    "vendor_id": "V008",
    "period_end": "2025-12",
    "avg_score_3m": "71.95",
    "score_trend_3m": "-3.9",
    "doc_rejection_count_3m": "3",
    "doc_missing_days": "10",
    "approval_cycle_days": "8",
    "complaint_count_3m": "5",
    "issue_recurrence_rate": "0.1821",
    "late_response_rate": "0.1689",
    "compliance_gap_count": "1",
    "site_count_served": "4",
    "evaluation_volatility": "1.7346",
    "evidence_completeness_ratio": "0.8025"
   },
   "outcomeRow": {
    "vendor_id": "V008",
    "period_end": "2025-12",
    "hold_next_period": "1",
    "rejected_next_period": "0",
    "renewed_contract": "0",
    "high_incident_vendor": "0",
    "below_sla_next_period": "0"
   },
   "riskWeights": {
    "late_response_rate": 0.28,
    "complaint_count / 6": 0.18,
    "doc_missing_days / 40": 0.16,
    "compliance_gap_count / 4": 0.16,
    "issue_recurrence_rate": 0.12,
    "1 - evidence_ratio": 0.1
   }
  }
 }
};
