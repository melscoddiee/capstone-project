# Vendor And Procurement Status

Keywords: vendor, procurement, In development, vendor dashboard, vendor registry, AHP, Random Forest, XGBoost, recommendations, mock data, prototype.

## Vendor Module

Status: **In development**.

Current vendor route:

- `/vendor/dashboard`

Current visible features:

- Vendor dashboard.
- Account snapshot.
- Static-style metrics:
  - Documents Submitted.
  - Compliance Score.
  - Latest Evaluation.
- Next Steps panel.
- Menu labels for:
  - Vendor Profile.
  - Document Upload.
  - Evaluation Results.
  - Analytics.
  - Notifications.

Important limitation:

- These menu labels do not mean full workflows are implemented.
- The current code does not provide a complete real document upload flow.
- The current code does not provide production vendor analytics.
- The current code does not provide real vendor notification workflow.
- The current code does not provide real vendor evaluation API response for vendor users.

Suggested chatbot answer:

> Modul vendor saat ini masih In development. Dashboard vendor sudah ada, tetapi upload dokumen, analytics, notifications, dan hasil evaluasi real belum menjadi workflow penuh.

## Procurement Module

Status: **In development**.

Current procurement routes:

- `/procurement/dashboard`
- `/procurement/vendors`
- `/procurement/evaluation-criteria`
- `/procurement/evaluations`
- `/procurement/recommendations`
- `/procurement/history`
- `/procurement/profile`

Current visible features:

- Procurement dashboard.
- Vendor Registry.
- Evaluation Criteria.
- Vendor Evaluation.
- Vendor Recommendations.
- Vendor Performance History.
- Procurement Profile.

Backend support:

- Procurement/admin can list vendor accounts through procurement API.
- Procurement/admin can access operational route/pickup APIs guarded by operations role checks.

Important limitation:

- Several procurement screens use `procurementMockData`.
- AHP weights are represented in the UI/prototype data.
- Random Forest risk and XGBoost confidence are represented in the UI/prototype data.
- Current code should not be described as a production-ready vendor scoring system.

Do not claim:

- Real production AHP pipeline is complete.
- Real Random Forest model runs in the app.
- Real XGBoost model runs in the app.
- Vendor scoring is persisted as final production results.
- Procurement recommendations are production-grade outputs.

Suggested chatbot answer:

> Modul procurement sudah punya UI untuk vendor registry, evaluation criteria, evaluation preview, recommendations, dan history. Namun statusnya masih In development karena sebagian besar data masih mock/prototype, bukan pipeline scoring production.

## How To Discuss Vendor/Procurement With Users

If user asks "Vendor bisa upload dokumen?":

- Answer: Belum sebagai workflow penuh. Menu/konsep ada, tetapi fitur upload dokumen real masih In development.

If user asks "Apakah rekomendasi vendor sudah dari ML beneran?":

- Answer: Saat ini UI menampilkan konsep AHP, Random Forest, dan XGBoost berbasis mock/prototype data. Jangan dianggap production scoring final.

If user asks "Procurement bisa lihat vendor?":

- Answer: Ada Vendor Registry UI dan API untuk list vendor accounts, tetapi modul keseluruhan masih In development.
