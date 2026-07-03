# Backup & Restore Guide

Panduan backup manual untuk deployment capstone. **Lakukan minimal sebelum demo/sidang
dan sebelum menjalankan migration ke database produksi.**

Prinsip penting: **backup yang belum pernah diuji restore = belum tentu backup.**
Setelah backup, sesekali coba restore ke tempat lain untuk memastikan datanya utuh.

Ada 3 hal yang perlu di-backup:

| Data | Lokasi | Kritis? |
|---|---|---|
| Database (tabel, RLS, function) | Supabase (cloud) | ✅ Paling kritis |
| Workflow chatbot + kredensial n8n | folder `n8n-data/` | ✅ Kritis |
| File dokumen vendor/driver | Supabase Storage (bucket `documents`) | 🟡 Bisa di-upload ulang |

---

## 1. Backup database (Supabase)

Supabase = PostgreSQL. Backup pakai `pg_dump` dengan `DATABASE_URL` dari `.env.production`.

### Backup

```bash
# Ambil DATABASE_URL dari .env.production, lalu:
pg_dump "postgresql://USER:PASSWORD@HOST:PORT/postgres?sslmode=require" \
  --no-owner --no-privileges \
  -f backup-db-$(date +%Y%m%d-%H%M).sql
```

> Kalau `pg_dump` belum ada: `sudo apt install postgresql-client` (Ubuntu) /
> `brew install libpq` (macOS). Gunakan versi yang cocok dengan Postgres Supabase.

### Restore (ke DB kosong / project lain untuk uji)

```bash
psql "postgresql://USER:PASSWORD@HOST:PORT/postgres?sslmode=require" \
  -f backup-db-YYYYMMDD-HHMM.sql
```

### Catatan
- Supabase juga punya **backup otomatis** di dashboard (Project → Database → Backups) —
  ketersediaan tergantung plan. `pg_dump` manual ini jaring pengaman tambahan yang gratis.
- Simpan file backup di tempat aman (bukan cuma di VPS). File ini berisi seluruh data —
  perlakukan seperti secret.

---

## 2. Backup data n8n

Folder `n8n-data/` berisi seluruh workflow, riwayat, dan **kredensial** (terenkripsi
dengan `N8N_ENCRYPTION_KEY`). Kalau folder ini hilang, chatbot workflow hilang.

### Backup

```bash
# Dari root project (di VPS atau lokal)
tar -czf backup-n8n-$(date +%Y%m%d-%H%M).tar.gz n8n-data/
```

### Restore

```bash
# Hentikan n8n dulu, ganti folder, nyalakan lagi
docker compose -f docker-compose.prod.yml stop n8n
rm -rf n8n-data/
tar -xzf backup-n8n-YYYYMMDD-HHMM.tar.gz
docker compose -f docker-compose.prod.yml up -d n8n
```

> ⚠️ Kredensial n8n hanya bisa dibaca dengan `N8N_ENCRYPTION_KEY` yang sama.
> Backup `n8n-data/` **dan** simpan `N8N_ENCRYPTION_KEY` (di `.env.production`) —
> restore tanpa key yang sama = kredensial tidak terbaca.

Selain itu, workflow chatbot yang penting juga sudah ter-version di git:
`n8n/workflows/chatbot-chat-code-rag.json` (tanpa secret, pakai `$env`).

---

## 3. Backup file storage (opsional)

Dokumen vendor/driver ada di Supabase Storage (bucket `documents`, private).
Untuk capstone, metadata-nya sudah ikut backup database di langkah 1; file fisiknya
bisa di-download manual dari dashboard Supabase (Storage) bila perlu, atau di-upload
ulang saat demo. Bukan prioritas untuk demo.

---

## Checklist sebelum demo

- [ ] `pg_dump` database → simpan file `.sql` di luar VPS
- [ ] `tar` folder `n8n-data/` → simpan `.tar.gz`
- [ ] Pastikan `N8N_ENCRYPTION_KEY` tercatat aman
- [ ] (Sekali saja) uji restore database ke project Supabase kosong untuk verifikasi
