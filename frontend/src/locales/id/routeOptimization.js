const routeOptimizationId = {
  "route_opt.title": "Optimasi Rute",
  "route_opt.subtitle":
    "Siapkan satu service date, cek kesiapan operasional, lalu hasilkan output cluster dan rute untuk review dispatch.",
  "route_opt.summary_intro":
    "Gunakan workspace ini untuk memastikan service date, meninjau distribusi di peta, dan memfinalkan hasil rute tanpa kehilangan konteks operasional.",
  "route_opt.summary_date": "Tanggal",
  "route_opt.summary_run": "Run",
  "route_opt.summary_waiting": "Waiting",
  "route_opt.summary_routes": "Rute",
  "route_opt.workflow_title": "Workflow",
  "route_opt.workflow_subtitle":
    "Pilih service date terlebih dulu, lalu jalankan langkah operasional secara berurutan sebelum meninjau peta dan hasil akhir.",
  "route_opt.current_run": "Run Saat Ini",
  "route_opt.no_active_run": "Belum ada run aktif",
  "route_opt.scheduler": "Jadwal Otomatis",
  "route_opt.syncing": "Menyinkronkan pickup batch, run aktif, dan ringkasan peta terbaru.",
  "route_opt.loading_saved_title": "Memuat hasil tersimpan",
  "route_opt.loading_saved_description":
    "Sistem sedang memeriksa apakah service date ini sudah memiliki output cluster dan rute.",
  "route_opt.loading_saved_short": "Memuat hasil cluster dan rute yang sudah tersimpan untuk tanggal ini...",
  "route_opt.batch_ready": "Batch siap untuk clustering.",
  "route_opt.load_run_for_date_error":
    "Gagal memuat proses optimasi tersimpan untuk tanggal layanan yang dipilih.",
  "route_opt.step_service_date": "Step 1",
  "route_opt.select_service_date": "Pilih Service Date",
  "route_opt.select_service_date_help":
    "Pilih tanggal batch terlebih dulu agar sistem memuat pickup batch yang akan dipakai untuk proses clustering.",
  "route_opt.step_validate": "Step 2",
  "route_opt.validate_batch": "Validasi Batch",
  "route_opt.validate_desc":
    "Pastikan pickup job yang masih draft disahkan lebih dulu sebelum masuk ke workflow optimasi.",
  "route_opt.validated": "Tervalidasi",
  "route_opt.validated_hint": "{draftCount} draft tersisa",
  "route_opt.step_generate": "Step 2",
  "route_opt.step_generate_with_validate": "Step 3",
  "route_opt.generate_clusters": "Generate Clusters",
  "route_opt.generate_desc":
    "Kelompokkan pickup job berstatus waiting menjadi cluster operasional yang siap ditinjau di peta dan hasil tabel.",
  "route_opt.waiting_jobs": "Waiting Jobs",
  "route_opt.waiting_hint": "Siap masuk ke alur clustering",
  "route_opt.step_optimize": "Step 3",
  "route_opt.step_optimize_with_validate": "Step 4",
  "route_opt.run_optimization": "Optimasi Rute",
  "route_opt.rerun_optimization": "Optimasi Rute Lagi",
  "route_opt.optimization_complete": "Optimasi Selesai",
  "route_opt.optimize_desc":
    "Finalisasi urutan rute setelah output cluster ditinjau dan dikonfirmasi.",
  "route_opt.routes_ready": "Rute Siap",
  "route_opt.not_optimized": "Belum dioptimasi",
  "route_opt.map_title": "Tampilan Peta",
  "route_opt.map_subtitle":
    "Gunakan peta untuk meninjau persebaran pickup dan posisi cluster sebelum masuk ke hasil detail.",
  "route_opt.map_pickup_points": "Titik pickup",
  "route_opt.map_cluster_centroids": "Centroid cluster",
  "route_opt.map_help":
    "Gunakan scroll, pinch, atau double click untuk zoom. Peta kini mempertahankan level zoom selama data dasarnya belum berubah.",
  "route_opt.preview_title": "Preview Pickup Batch",
  "route_opt.preview_subtitle":
    "Preview ringkas dari batch sumber sebelum kamu lanjut ke peta dan hasil operasional utama.",
  "route_opt.preview_jobs_count": "{count} jobs",
  "route_opt.preview_empty": "Belum ada pickup jobs untuk service date yang dipilih.",
  "route_opt.preview_more":
    "Menampilkan {count} data pertama. Tabel lengkap tetap tersedia di Pickup Batch Review.",
  "route_opt.output_snapshot": "Snapshot Output",
  "route_opt.output_snapshot_help":
    "Output utama cluster dan rute tetap tersedia di tabel hasil utama di bawah peta.",
  "route_opt.refresh_run": "Refresh Run",
  "route_opt.reset_batch": "Reset Batch",
  "route_opt.cluster_result_title": "Hasil Cluster",
  "route_opt.cluster_result_subtitle":
    "Output utama dari generate cluster. Tinjau keseimbangan kapasitas dan lakukan penyesuaian langsung dari tabel ini.",
  "route_opt.quick_action_label": "Aksi cepat",
  "route_opt.cluster_next_action_title": "Siap lanjut ke routing",
  "route_opt.cluster_next_action_desc":
    "Tinjau tabel cluster, lalu lanjutkan saat pembagian tugas sudah sesuai.",
  "route_opt.cluster_processing_queued_title": "Proses cluster sedang mengantre",
  "route_opt.cluster_processing_queued_description":
    "Permintaan generate cluster sudah masuk ke antrean worker. Tabel hasil akan terisi otomatis begitu proses mulai dijalankan.",
  "route_opt.cluster_processing_title": "Generate cluster sedang berlangsung",
  "route_opt.cluster_processing_description":
    "Pickup jobs sedang dikelompokkan menjadi cluster operasional. Tabel hasil ini akan terisi otomatis setelah proses selesai.",
  "route_opt.cluster_empty":
    "Generate cluster terlebih dulu untuk meninjau pengelompokan operasional dan kapasitas.",
  "route_opt.route_result_title": "Hasil Rute",
  "route_opt.route_result_subtitle":
    "Output rute utama untuk review dispatch setelah optimasi selesai dijalankan.",
  "route_opt.route_next_action_title": "Siap ditinjau di peta",
  "route_opt.route_next_action_desc":
    "Buka detail rute dari tabel untuk mengecek jalurnya langsung di peta.",
  "route_opt.view_first_route_map": "Buka Rute Pertama",
  "route_opt.route_processing_title": "Route optimization sedang berlangsung",
  "route_opt.route_processing_description":
    "Engine GA sedang menghitung urutan rute, jarak, dan estimasi bahan bakar. Tabel ini akan diperbarui otomatis saat hasil akhir siap.",
  "route_opt.route_empty":
    "Jalankan route optimization untuk meninjau hasil rute final.",
  "route_opt.pickup_review_title": "Review Pickup Batch",
  "route_opt.pickup_review_subtitle":
    "Data sumber penjemputan tetap tersedia di bawah untuk audit dan pemeriksaan silang.",
  "route_opt.selected_service_date": "Tanggal Layanan Terpilih",
  "route_opt.batch_health": "Kondisi Batch",
  "route_opt.batch_health_value": "{validated}/{total} tervalidasi",
  "route_opt.pickup_empty": "Tidak ada pickup jobs untuk service date ini.",
  "route_opt.job": "Job",
  "route_opt.job_code": "Kode Job",
  "route_opt.node": "Node",
  "route_opt.area": "Area",
  "route_opt.bags": "Bags",
  "route_opt.request": "Request",
  "route_opt.optimization": "Optimization",
  "route_opt.cluster": "Cluster",
  "route_opt.total_jobs": "Total Jobs",
  "route_opt.vehicle": "Kendaraan",
  "route_opt.capacity": "Kapasitas",
  "route_opt.status": "Status",
  "route_opt.action": "Aksi",
  "route_opt.route": "Rute",
  "route_opt.distance": "Jarak",
  "route_opt.time": "Waktu",
  "route_opt.fuel": "Bahan Bakar",
  "route_opt.adjust_cluster": "Sesuaikan",
  "route_opt.view_detail": "Lihat Detail",
  "route_opt.adjust_title": "Penyesuaian Cluster",
  "route_opt.adjust_subtitle":
    "Tinjau distribusi kapasitas dan terapkan penyesuaian operasional sebelum rute difinalkan.",
  "route_opt.capacity_review":
    "Review kapasitas untuk {clusterCode}: {bagCount} bags teralokasi, estimasi beban {capacityUsage}%, kendaraan {vehicleCode}.",
  "route_opt.reassign_vehicle": "Ganti Kendaraan",
  "route_opt.reassign_vehicle_desc":
    "Pilih kendaraan langsung dari hasil cluster yang sudah tergenerate agar tidak perlu mengetik kode manual.",
  "route_opt.select_vehicle": "Pilih Kendaraan",
  "route_opt.vehicle_option_current": "{vehicleCode} - kendaraan cluster ini",
  "route_opt.vehicle_option_available": "{vehicleCode} - tersedia",
  "route_opt.vehicle_option_assigned": "{vehicleCode} - dari {clusterCode}",
  "route_opt.selected_vehicle_summary": "Ringkasan kendaraan",
  "route_opt.reassign_vehicle_swap_hint":
    "{vehicleCode} saat ini dipakai di {clusterCode}. Saat penyesuaian disimpan, kendaraan akan ditukar antar kedua cluster.",
  "route_opt.reassign_vehicle_available_hint":
    "{vehicleCode} akan dipakai untuk cluster ini.",
  "route_opt.vehicle_placeholder": "Masukkan kode kendaraan, misalnya TRK-04",
  "route_opt.split_cluster": "Pisahkan Cluster",
  "route_opt.split_cluster_desc":
    "Buat dua cluster operasional. Sistem akan mempertahankan kendaraan saat ini di salah satu hasil split dan memilih kendaraan aktif cadangan terbaik untuk cluster lainnya.",
  "route_opt.split_cluster_blocked":
    "Cluster ini membutuhkan minimal 2 jobs sebelum bisa dipisah.",
  "route_opt.split_cluster_summary": "Cara kerja split",
  "route_opt.split_cluster_summary_desc":
    "Aksi ini membuat satu cluster tambahan, membagi ulang jobs di dalamnya, lalu mengosongkan hasil rute saat ini agar optimasi bisa dijalankan ulang dengan struktur cluster baru.",
  "route_opt.select_split_label_a": "Pilih Label Split A",
  "route_opt.select_split_label_b": "Pilih Label Split B",
  "route_opt.split_label_a": "Label split A",
  "route_opt.split_label_b": "Label split B",
  "route_opt.reason_placeholder": "Catatan opsional untuk log penyesuaian",
  "route_opt.apply_adjustment": "Terapkan Penyesuaian",
  "route_opt.load_error_retry":
    "Backend sedang tidak tersedia untuk sementara. Data terakhir tetap ditampilkan. Silakan coba muat ulang lagi.",
  "route_opt.load_error_initial": "Gagal memuat data optimasi rute.",
  "route_opt.error_select_service_date_generate":
    "Pilih service date sebelum memulai generate clusters.",
  "route_opt.error_no_waiting_jobs":
    "Tidak ada pickup jobs berstatus waiting untuk service date yang dipilih.",
  "route_opt.success_generate_started":
    "Generate cluster dimulai untuk {count} pickup jobs. Halaman akan memperbarui data secara otomatis.",
  "route_opt.error_failed_generate": "Gagal melakukan generate cluster.",
  "route_opt.error_generate_first":
    "Lakukan generate clusters terlebih dulu sebelum menjalankan route optimization.",
  "route_opt.success_optimization_started":
    "Route optimization sudah dimulai. Run ini akan terus diperbarui sampai hasil akhir siap.",
  "route_opt.error_failed_optimization": "Gagal menjalankan route optimization.",
  "route_opt.error_adjust_before_rerun":
    "Run ini sudah selesai. Sesuaikan cluster sebelum menjalankan optimasi rute lagi.",
  "route_opt.error_run_not_ready":
    "Run saat ini belum siap untuk optimasi rute.",
  "route_opt.error_failed_refresh": "Gagal memperbarui run optimasi saat ini.",
  "route_opt.error_select_service_date_reset":
    "Pilih service date sebelum melakukan reset batch.",
  "route_opt.confirm_reset_batch":
    "Kembalikan pickup jobs untuk {serviceDate} ke status waiting dan tutup run optimasi saat ini? Hasil sebelumnya tetap tersedia di riwayat.",
  "route_opt.success_reset_batch":
    "{count} pickup jobs dikembalikan ke status waiting untuk {serviceDate}. Generate cluster untuk memulai run baru.",
  "route_opt.reset_reason_label": "Alasan reset",
  "route_opt.reset_reason_placeholder":
    "Jelaskan alasan batch ini perlu dioptimasi ulang",
  "route_opt.reset_reason_required": "Alasan reset wajib diisi.",
  "route_opt.error_failed_reset": "Gagal mereset pickup batch.",
  "route_opt.error_select_service_date_validate":
    "Pilih service date sebelum melakukan validasi batch.",
  "route_opt.error_all_validated":
    "Semua pickup jobs di batch ini sudah tervalidasi.",
  "route_opt.confirm_validate_batch":
    "Validasi semua pickup jobs draft untuk {serviceDate} agar batch siap ditinjau secara operasional?",
  "route_opt.success_validate_batch":
    "{count} pickup jobs diperbarui menjadi tervalidasi untuk {serviceDate}.",
  "route_opt.error_failed_validate": "Gagal melakukan validasi pickup batch.",
  "route_opt.success_adjust_applied":
    "Penyesuaian berhasil diterapkan ke {clusterCode}.",
  "route_opt.error_failed_adjust": "Gagal melakukan penyesuaian cluster.",
}

export default routeOptimizationId
