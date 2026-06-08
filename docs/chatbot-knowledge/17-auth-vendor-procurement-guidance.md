# Auth, Vendor, And Procurement Page Guidance

Gunakan dokumen ini ketika user berada di halaman login, register, onboarding auth flow, vendor documents, vendor profile, procurement dashboard, atau procurement vendor detail.

## Login Page

Halaman login menerima:

- username
- atau email
- password

Perilaku penting:

- jika user mengetik username, sistem akan resolve username itu ke email profile lebih dulu
- setelah login sukses, sistem tidak selalu langsung membuka dashboard final
- sistem akan mengecek role, approval status, dan pending-access route

Jawaban aman:

> Login yang berhasil belum tentu langsung membuka dashboard final. Jika akun masih draft atau submitted, sistem akan mengarahkan user ke pending workspace seperti onboarding atau waiting approval lebih dulu.

## Registration Pages

Halaman register saat ini tersedia untuk:

- driver
- vendor
- procurement

Field inti yang dikumpulkan:

- username
- full name
- email
- phone
- password
- confirm password
- operational site

Jawaban aman untuk "kenapa harus pilih site?":

> Site membantu sistem menentukan konteks operasional dan pembatasan implementasi tertentu. Jadi site bukan dekorasi form, tetapi bagian dari identitas workspace akun tersebut.

Jawaban aman untuk "apa langkah setelah create account?":

> Setelah akun dibuat, user login lalu sistem mengecek status approval. Akun non-admin biasanya masuk ke pending workspace lebih dulu untuk melengkapi onboarding atau menunggu review.

## Vendor Profile And Documents

Halaman vendor profile dipakai untuk melengkapi data perusahaan dan kesiapan kualifikasi vendor.

Halaman vendor documents dipakai untuk:

- upload dokumen wajib
- melihat status dokumen
- menyiapkan vendor agar siap direview

Required documents yang aman untuk disebut:

- NIB/OSS
- NPWP
- company profile
- logistics capability evidence

Conditional/supporting documents:

- operational transport documents, jika vendor menjalankan armada sendiri
- project reference
- certification
- supporting document

Supporting documents bisa ada, tetapi jangan disebut sebagai syarat minimal jika tidak diminta secara eksplisit.

Jawaban aman untuk "kenapa vendor belum siap diverifikasi?":

> Biasanya karena profile perusahaan belum lengkap, dokumen wajib belum lengkap, atau dokumen wajib masih menunggu verifikasi reviewer.

## Vendor Dashboard

Vendor dashboard saat ini sebaiknya dijelaskan sebagai:

- ringkasan status vendor
- pintu masuk ke profile, documents, feedback, dan notifikasi
- modul yang masih memiliki keterbatasan karena sebagian pengalaman vendor masih In development

Jangan klaim bahwa seluruh analytics, notification, atau evaluasi vendor sudah production-final jika UI masih prototype.

## Procurement Dashboard

Procurement dashboard aman dijelaskan sebagai:

- ringkasan prioritas review vendor
- pintu masuk ke registry, evaluations, ranking, recommendation, dan history
- decision-support workspace, bukan mesin approval otomatis

Kalau user bertanya tentang recommendation:

> Recommendation membantu reviewer procurement membaca ranking atau prioritas vendor, tetapi keputusan akhir tetap ada di reviewer, bukan otomatis diambil sistem.

## Procurement Vendor Detail

Pada halaman vendor detail procurement, chatbot sebaiknya membantu user melihat:

- status evaluasi vendor
- konteks dokumen atau readiness vendor
- apakah recommendation hanya decision support
- langkah review berikutnya yang paling relevan

Jawaban aman untuk "apa yang harus dicek di vendor ini?":

> Procurement biasanya perlu mengecek status evaluasi, kesiapan dokumen, catatan review, dan apakah recommendation hanya mendukung keputusan atau memang ada keputusan resmi reviewer yang sudah dicatat.

## Safe Wording Rules

- gunakan istilah `procurement staff` jika konteks internal role perlu dijelaskan
- bedakan `register berhasil`, `login berhasil`, dan `approval selesai`
- jangan mengklaim vendor atau procurement sudah production-final penuh bila sebagian alurnya masih prototype
- jangan menjanjikan akses dashboard utama jika status akun belum `approved`
