# Routing and Tracking Stack Checklist

Dokumen ini merangkum implementasi `Leaflet + OSM + OSRM + Supabase Realtime`
yang sudah masuk ke codebase, apa yang masih mode dev, dan langkah upgrade ke
production.

## Sudah dikerjakan

- [x] Route optimization menyimpan geometry route per route
- [x] Engine GA dapat memakai matrix OSRM Table untuk evaluasi route
- [x] Local improvement `2-opt` ditambahkan setelah hasil GA
- [x] Route detail memakai geometry route jika tersedia
- [x] Driver payload membawa navigation URL ke next stop
- [x] Tracking runtime mode ditambahkan:
  - `mock`
  - `lite`
  - `live`
- [x] Endpoint backend untuk update lokasi driver ditambahkan
- [x] Tabel `driver_locations` ditambahkan
- [x] `Route Monitoring` mendukung live refresh lewat Supabase Realtime
- [x] Docker Compose menyiapkan service OSRM

## Masih mode dev / pilot

- [x] Default `ROUTE_GEOMETRY_MODE=mock`
- [x] Default `DRIVER_TRACKING_MODE=mock`
- [x] Route Monitoring Realtime masih memakai `postgres_changes`
- [x] Update lokasi driver masih dibatasi interval tetap untuk menekan limit
- [x] Driver app masih mengandalkan tombol `Navigate` untuk membuka external navigation

## Agar geometry ikut jalan sungguhan

1. Siapkan file OSM extract di folder `./osrm-data`
   - contoh: `bali-latest.osm.pbf`
2. Jalankan:
   - `docker compose --profile routing-setup up osrm-extract`
   - `docker compose --profile routing-setup up osrm-contract`
3. Nyalakan service:
   - `docker compose up -d osrm`
4. Set env:
   - `ROUTE_GEOMETRY_MODE=osrm`
   - `ROUTE_TRAVEL_MATRIX_MODE=osrm`
   - `OSRM_BASE_URL=http://osrm:5000`

## Agar tracking naik ke production

1. Ganti env:
   - `DRIVER_TRACKING_MODE=lite` untuk pilot
   - `DRIVER_TRACKING_MODE=live` untuk production
2. Turunkan interval hanya jika memang dibutuhkan:
   - `30s` untuk dev / demo
   - `15s` untuk pilot
   - `10s` untuk production kecil
3. Monitor Supabase Realtime usage:
   - messages per month
   - peak connections
4. Kalau traffic mulai padat:
   - gunakan event-driven updates
   - pertimbangkan Supabase Broadcast
   - pertimbangkan map matching / route snapping

## Catatan arsitektur

- GA tetap bertugas menentukan urutan stop
- Evaluasi GA sekarang bisa memakai `OSRM Table` agar urutan stop lebih dekat ke kondisi jalan nyata
- OSRM bertugas memberi geometry jalan dan estimasi jalan yang lebih realistis
- Supabase Realtime saat ini dipakai untuk monitoring admin
- Driver location saat ini dikirim lewat backend, bukan write langsung dari frontend ke tabel

## Langkah produksi berikutnya

- [ ] Tambahkan Supabase Broadcast untuk tracking yang lebih scalable
- [ ] Tambahkan map matching untuk posisi driver ke polyline jalan
- [ ] Tambahkan reroute / deviation alert
- [ ] Tambahkan worker / queue khusus untuk route geometry regeneration jika route berubah
