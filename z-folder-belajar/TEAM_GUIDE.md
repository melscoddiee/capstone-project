# Team Guide

Panduan ini dipakai sebagai baseline kerja tim untuk project `logistic-system`.

Tujuan guide ini:
- membantu teman-teman clone dan menjalankan project dengan benar
- memastikan semua orang ambil code dari branch yang tepat
- mengurangi conflict Git
- menjaga area backend route optimization tetap aman selama fondasi masih dikerjakan

## 1. Current Working Rule

Saat ini branch yang paling lengkap untuk fondasi auth, approval flow, dan dashboard adalah:

- `feature/register`

Branch route foundation yang sedang disiapkan:

- `feature/routefondation`

Untuk sementara:
- jangan kerja dari `main`
- jangan merge ke `main` dulu tanpa review
- jangan ubah schema DB route optimization dulu selain owner backend route foundation

## 2. Team Ownership

Pembagian kerja sementara:

- A: DB schema, migration, backend API, optimization service, seed route
- B: frontend route pages, table, map UI, modal adjust cluster, monitoring UI
- C: vendor module

Aturan utama:
- satu area besar punya satu owner utama
- hindari dua orang edit file yang sama dalam waktu lama
- kalau butuh ubah area milik owner lain, koordinasikan dulu

## 3. Prerequisite

Sebelum menjalankan project, pastikan sudah install:

- Git
- Docker Desktop

Cek cepat:

```bash
git --version
docker --version
docker compose version
```

## 4. Cara Ambil Project Dari GitHub

Kalau pertama kali clone:

```bash
git clone https://github.com/melscoddiee/capstone-project.git
cd capstone-project
```

Kalau repository sudah ada di laptop:

```bash
cd /path/ke/capstone-project
git fetch origin
```

## 5. Cara Mendapatkan Code Paling Update Dari Baseline Mels

Saat ini baseline kerja bersama ada di:

- `feature/register`

Kalau hanya mau pakai semua code terbaru dari Mels:

```bash
git fetch origin
git checkout feature/register
git pull origin feature/register
```

Kalau mau kerja di branch sendiri dengan base terbaru dari Mels, gunakan:

```bash
git fetch origin
git checkout -b feature/nama-branch-kamu origin/feature/register
```

Contoh:

```bash
git checkout -b feature/route-admin-ui origin/feature/register
```

Aturan penting:
- jangan coding langsung di `feature/register`
- buat branch sendiri dari `origin/feature/register`

## 6. Branch Workflow Yang Dipakai Tim

Flow kerja yang dipakai:

1. ambil update terbaru dari `origin/feature/register`
2. buat branch sendiri
3. coding di branch sendiri
4. push ke branch sendiri
5. buat pull request saat sudah siap direview

Contoh:

```bash
git fetch origin
git checkout -b feature/vendor-module origin/feature/register
```

Setelah selesai kerja:

```bash
git add .
git commit -m "feat: update vendor module"
git push -u origin feature/vendor-module
```

## 7. Docker Setup

Project ini dijalankan dengan Docker Compose.

Service yang aktif:
- `frontend` di port `5173`
- `backend` di port `8000`

File yang dipakai:
- [docker-compose.yml](/Users/mels/Documents/Uni/My%20Project/logistic-system/docker-compose.yml)
- [backend/Dockerfile](/Users/mels/Documents/Uni/My%20Project/logistic-system/backend/Dockerfile)
- [frontend/Dockerfile](/Users/mels/Documents/Uni/My%20Project/logistic-system/frontend/Dockerfile)

## 8. Cara Menjalankan Docker

Jalankan dari root project:

```bash
docker compose up --build
```

Kalau mau background mode:

```bash
docker compose up --build -d
```

Setelah berhasil:
- frontend: [http://localhost:5173](http://localhost:5173)
- backend: [http://localhost:8000](http://localhost:8000)

## 9. Command Docker Yang Sering Dipakai

Menjalankan semua service:

```bash
docker compose up --build
```

Menjalankan tanpa rebuild:

```bash
docker compose up
```

Stop container:

```bash
docker compose down
```

Stop lalu hapus volume:

```bash
docker compose down -v
```

Lihat container aktif:

```bash
docker compose ps
```

Lihat log backend:

```bash
docker compose logs -f backend
```

Lihat log frontend:

```bash
docker compose logs -f frontend
```

Build ulang frontend saja:

```bash
docker compose up --build frontend
```

Build ulang backend saja:

```bash
docker compose up --build backend
```

## 10. Rule Environment

Jangan membuat atau mengubah environment variable tanpa koordinasi.

Catatan sementara:
- frontend memakai file `.env` di folder `frontend`
- backend Docker memakai `.env.docker`

Kalau ada env baru yang diperlukan:
- diskusikan dulu ke owner backend
- jangan commit env pribadi tanpa izin

## 11. Rule Backend Route Optimization

Untuk sementara, area route optimization masih dibangun sebagai baseline backend.

Aturan keras sementara:
- jangan ubah schema DB route optimization dulu
- jangan buat migration route baru sendiri
- jangan ubah status enum route/pickup tanpa koordinasi
- jangan ubah kontrak API route yang sudah disepakati

Area yang sementara jangan disentuh selain owner backend route:
- `backend/db/`
- `backend/app/models/route.py`
- `backend/app/models/pickup.py`
- `backend/app/models/vehicle.py`
- `backend/app/api/route.py`
- `backend/app/api/pickup.py`
- `backend/app/services/route_service.py`
- `backend/app/services/optimization_service.py`

Kalau butuh data untuk frontend route:
- pakai endpoint yang diberikan backend
- jangan ubah DB structure sendiri

## 12. Rule Frontend

Untuk frontend:
- boleh bikin page baru sesuai branch masing-masing
- hindari edit layout shared tanpa koordinasi
- kalau perlu API baru, request ke owner backend dulu

Untuk teman yang pegang route frontend, fokus awal:
- pickup data page
- route optimization page
- route detail page
- route monitoring page

## 13. Flow Pull Request

Jangan merge langsung ke `main`.

Flow yang benar:

1. push branch masing-masing
2. buat pull request
3. minta review
4. resolve comment/conflict kalau ada
5. merge setelah disetujui

Contoh target PR:

- `feature/vendor-module` -> `feature/register`
- `feature/route-admin-ui` -> `feature/register`

Atau kalau nanti sudah disepakati:

- `feature/register` -> `main`

## 14. Cara Ambil Update Terbaru Ke Branch Sendiri

Kalau branch kamu sudah ada dan ingin update dari baseline:

```bash
git fetch origin
git checkout feature/nama-branch-kamu
git merge origin/feature/register
```

Kalau ada conflict:
- jangan asal overwrite
- koordinasikan dulu kalau file conflict adalah shared file

## 15. Rule Conflict

Kalau conflict terjadi:
- cek file mana yang conflict
- selesaikan per file kalau perlu
- jangan force push ke `main`
- jangan reset branch orang lain

Kalau branch kamu perlu mengikuti baseline terbaru:

```bash
git fetch origin
git checkout feature/nama-branch-kamu
git merge origin/feature/register
```

## 16. Baseline Route API Contract

Untuk frontend route, jangan menebak backend sendiri. Gunakan kontrak endpoint yang sudah disepakati.

Endpoint awal yang akan dipakai:

- `GET /pickup/jobs`
- `POST /pickup/jobs/send-to-optimization`
- `GET /route/optimization/status`
- `POST /route/optimization/run`
- `GET /route/optimization/runs/{run_id}`
- `POST /route/clusters/{cluster_id}/adjust`
- `GET /routes/{route_id}`

Kalau endpoint berubah:
- owner backend harus update dokumentasi ini
- owner frontend harus sinkron ulang

## 17. Prioritas Kerja Sekarang

Urutan kerja tim saat ini:

1. stabilkan branch `feature/register`
2. backend route foundation dikerjakan di `feature/routefondation`
3. frontend route mulai dari contract backend
4. vendor module jalan di branch terpisah
5. `main` tetap dijaga bersih sampai milestone siap

## 18. Quick Start Untuk Teman Tim

Kalau mau paling cepat mulai kerja:

```bash
git clone https://github.com/melscoddiee/capstone-project.git
cd capstone-project
git fetch origin
git checkout -b feature/nama-branch-kamu origin/feature/register
docker compose up --build
```

Kalau frontend dan backend sudah jalan:
- frontend: [http://localhost:5173](http://localhost:5173)
- backend: [http://localhost:8000](http://localhost:8000)

## 19. Notes

- `feature/register` saat ini adalah baseline kerja terbaru
- `feature/routefondation` adalah branch fondasi route yang sedang disiapkan
- `main` belum jadi sumber kerja utama untuk tim saat ini

Kalau ada perubahan besar pada:
- schema DB
- flow Docker
- branch strategy

maka dokumen ini harus ikut diperbarui.
