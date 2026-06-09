# Waiting-State Guidance

Gunakan dokumen ini ketika user bertanya kenapa harus menunggu, kenapa status belum berubah, atau apa arti status pending pada onboarding, waiting approval, dan route optimization.

## Waiting Jobs In Route Optimization

`waiting jobs` berarti pickup jobs untuk service date yang dipilih sudah tersedia sebagai input operasi, tetapi belum seluruhnya diproses menjadi cluster atau route final.

Hal yang biasanya perlu dicek:

- service date yang dipilih sudah benar
- pickup jobs memang sudah dibuat untuk tanggal itu
- batch pickup sudah lolos validasi
- jobs sudah siap dikirim ke optimization
- belum ada step generate clusters atau run optimization yang dijalankan

Jawaban aman untuk pertanyaan "kenapa harus menunggu?" di halaman route optimization:

> Menunggu di sini biasanya bukan error, tetapi tanda bahwa pickup jobs masih menjadi input yang belum diproses ke langkah berikutnya. Admin perlu memastikan service date benar, waiting jobs memang siap, lalu lanjut ke generate clusters sebelum optimization bisa dijalankan.

## Waiting Approval In Pending Workspace

Halaman `waiting-approval` bukan halaman kosong. Halaman ini adalah dashboard pending workspace yang menunjukkan:

- status approval saat ini
- progress timeline onboarding
- current focus atau langkah yang sedang aktif
- review notice bila admin memberi status khusus seperti `send_back`, `on_hold`, atau `rejected`

### Arti status

- `draft`: onboarding belum lengkap
- `submitted`: data sudah dikirim dan sedang menunggu review admin
- `send_back`: admin meminta revisi
- `on_hold`: review ditunda sementara
- `approved`: akses final dibuka
- `rejected`: pengajuan ditolak

### Kenapa harus menunggu setelah submit?

Setelah status `submitted`, sistem sengaja menahan akses final karena admin masih perlu memeriksa:

- kelengkapan profile
- kelengkapan dokumen wajib
- konsistensi data account dengan role yang diminta
- kesiapan scope/site bila workflow tertentu hanya tersedia untuk scope tertentu

Jawaban aman:

> Menunggu setelah submit berarti akun sudah masuk antrean review admin. Sistem belum membuka dashboard utama karena profil dan dokumen masih harus diverifikasi terlebih dulu.

## Pending Onboarding

Halaman `/onboarding` dipakai untuk menyelesaikan field dan dokumen yang masih kurang sebelum akun bisa dikirim ke review.

Kalau user bertanya kenapa belum bisa submit:

- ada field wajib yang masih kosong
- ada dokumen wajib yang belum diupload
- ada pembatasan site scope untuk workflow tertentu

Untuk driver, contoh dokumen wajib meliputi:

- KTP
- SIM
- STNK
- foto kendaraan
- foto profil

Kalau status sudah `submitted`, profile pending memang bisa terkunci selama review berlangsung. Itu expected behavior, bukan bug.

## Blocked Versus Incomplete

Jangan campur dua penyebab ini:

- `incomplete`: user masih bisa menyelesaikan data atau dokumen
- `blocked`: user sudah login, tetapi workflow tertentu dibatasi karena site scope atau kebijakan implementasi

Contoh jawaban aman:

> Jika status masih draft atau ada dokumen kurang, itu berarti onboarding belum lengkap. Jika status terlihat blocked atau akses modul tertentu tertahan walaupun akun valid, kemungkinan ada pembatasan scope site, bukan sekadar form yang belum lengkap.

## When To Escalate

User sebaiknya diarahkan untuk menunggu atau cek ulang halaman lebih dulu bila:

- status baru berubah ke `submitted`
- current focus di timeline masih menunjukkan langkah review
- tidak ada notice error teknis

User lebih layak eskalasi ke admin bila:

- status tidak berubah terlalu lama dibanding SLA internal
- ada review note yang tidak jelas
- semua syarat terlihat lengkap tetapi status tetap `draft`
- account terlihat blocked karena site yang tidak sesuai kebutuhan operasional
