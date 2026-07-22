// BERKAS INI DIBUAT OTOMATIS. JANGAN DIEDIT TANGAN.
// Sumber: backend/evaluation/results/evaluation_20260721T150657.csv
// Perbarui dengan: python3 tools/build_eval_summary.py

window.ILLUS_EVAL = {
 "berkas": "evaluation_20260721T150657.csv",
 "dibuatPada": "2026-07-22 17:32 WIB",
 "revision": "32d5dd6",
 "jumlahRun": 840,
 "jumlahTanggal": 84,
 "jumlahSeed": 10,
 "tanggalPertama": "2026-04-06",
 "tanggalTerakhir": "2026-07-22",
 "sumberMatriks": [
  "osrm_table"
 ],
 "assignmentGaEnabled": [
  "True"
 ],
 "ringkasan": {
  "total_jobs": {
   "label": "pickup per tanggal",
   "mean": 49.96,
   "stdev": 9.69,
   "min": 34.0,
   "max": 82.0
  },
  "clusters": {
   "label": "cluster per run",
   "mean": 2.9,
   "stdev": 0.59,
   "min": 2.0,
   "max": 4.0
  },
  "duration_selected_min": {
   "label": "durasi rute terpilih (menit)",
   "mean": 296.82,
   "stdev": 46.76,
   "min": 198.99,
   "max": 404.7
  },
  "duration_no_clustering_min": {
   "label": "durasi tanpa clustering (menit)",
   "mean": 1054.3,
   "stdev": 250.03,
   "min": 543.81,
   "max": 1633.57
  },
  "duration_input_order_min": {
   "label": "durasi urutan input (menit)",
   "mean": 645.23,
   "stdev": 133.97,
   "min": 446.26,
   "max": 1142.25
  },
  "duration_nearest_neighbor_min": {
   "label": "durasi nearest neighbor (menit)",
   "mean": 304.81,
   "stdev": 47.7,
   "min": 210.58,
   "max": 418.05
  },
  "duration_plain_ga_min": {
   "label": "durasi plain GA (menit)",
   "mean": 389.85,
   "stdev": 73.59,
   "min": 236.16,
   "max": 637.28
  },
  "duration_improvement_vs_no_clustering_pct": {
   "label": "unggul vs tanpa clustering (%)",
   "mean": 71.11,
   "stdev": 4.05,
   "min": 59.0,
   "max": 80.07
  },
  "duration_improvement_vs_input_order_pct": {
   "label": "unggul vs urutan input (%)",
   "mean": 52.59,
   "stdev": 10.19,
   "min": 31.69,
   "max": 69.56
  },
  "duration_improvement_vs_nearest_neighbor_pct": {
   "label": "unggul vs nearest neighbor (%)",
   "mean": 2.63,
   "stdev": 1.38,
   "min": 0.02,
   "max": 7.98
  },
  "hybrid_gain_vs_plain_ga_pct": {
   "label": "hybrid unggul vs plain GA (%)",
   "mean": 22.76,
   "stdev": 10.88,
   "min": 3.22,
   "max": 51.11
  },
  "clustering_contribution_pct": {
   "label": "sumbangan tahap clustering (%)",
   "mean": 36.42,
   "stdev": 15.16,
   "min": 2.5,
   "max": 59.34
  },
  "capacity_violations": {
   "label": "pelanggaran kapasitas",
   "mean": 0.0,
   "stdev": 0.0,
   "min": 0.0,
   "max": 0.0
  },
  "load_balance_bag_std": {
   "label": "simpangan baku bags antar rute",
   "mean": 28.98,
   "stdev": 13.25,
   "min": 0.0,
   "max": 55.96
  },
  "cluster_radius_avg_km": {
   "label": "radius rata-rata cluster (km)",
   "mean": 3.99,
   "stdev": 1.55,
   "min": 2.07,
   "max": 8.25
  },
  "total_seconds": {
   "label": "lama satu run (detik)",
   "mean": 3.24,
   "stdev": 2.13,
   "min": 1.19,
   "max": 19.2
  }
 }
};
