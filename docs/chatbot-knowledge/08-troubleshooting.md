# Troubleshooting

Use this file to answer common support questions. Keep answers grounded in current behavior.

## Driver Does Not See Route

Symptoms:

- Driver Route page is empty.
- Dashboard says no route assigned.

Possible causes:

- Admin has not assigned a route to the driver.
- Driver selected the wrong service date.
- Route belongs to another date.
- Driver account is not approved/active.
- Route is old and appears in History instead of active Route.
- Route was rejected, interrupted, cancelled, or completed.

Suggested answer:

> Cek service date yang dipilih, pastikan admin sudah assign route ke driver tersebut, dan pastikan route masih active untuk tanggal itu. Rute lama akan muncul di History, bukan halaman Route.

## Old Route Appears In History

This is expected.

Explanation:

- Driver Route page shows only current active route for selected service date.
- Old routes are shown in Driver History grouped by service date.
- History can include completed, interrupted, rejected, cancelled, and older in-progress routes.

## OSRM Route Is Straight Line

Possible causes:

- `ROUTE_GEOMETRY_MODE` is not set to OSRM mode.
- `OSRM_BASE_URL` is missing.
- OSRM server is not running.
- OSRM local map data is not prepared.
- OSRM request timed out.
- OSRM returned empty/invalid geometry.
- Coordinates are missing or invalid.

Explanation:

- The app falls back to straight-line/haversine when OSRM is unavailable.
- Geometry source may show `mock_straight_line`.

Suggested answer:

> Kalau rute terlihat garis lurus, kemungkinan OSRM tidak aktif/terhubung atau data koordinat bermasalah. Sistem fallback ke `mock_straight_line` agar workflow tetap berjalan.

## Confirm Pickup Fails

Possible causes:

- No active route.
- No next pending stop.
- Stop does not belong to that route.
- Driver is not assigned to the route.
- Route data is stale and needs refresh.
- Network/API request failed.

Suggested answer:

> Refresh halaman, cek apakah masih ada next stop, dan pastikan route memang ditugaskan ke driver tersebut. Kalau masih gagal, admin perlu cek route detail dan status stop.

## Emergency Stop Disabled

Expected behavior:

- Emergency Stop is enabled when route is already `in_progress`.
- Cannot Take Route is used before route execution.
- Completed routes cannot be interrupted.

Suggested answer:

> Tombol Emergency Stop aktif saat route sudah berjalan. Kalau route belum berjalan, gunakan Cannot Take Route. Kalau route sudah completed, action emergency/reject tidak tersedia.

## Route Optimization Empty

Possible causes:

- Pickup jobs do not exist for service date.
- Pickup batch was not validated.
- Jobs were not sent to optimization.
- No active depot.
- No usable vehicle data.
- Pickup nodes have missing/invalid coordinates.
- Optimization run was not created or not loaded.
- Cluster generation has not been run.

Suggested answer:

> Mulai dari Pickup Data: generate/validate pickup jobs, lalu send to optimization. Setelah itu buka Route Optimization, generate clusters, dan run optimization.

## Service Date Confusion

Common issue:

- User expects today's route but selected another date.
- User wants old history but still viewing active Route page.

Suggested answer:

> Service date adalah tanggal operasional. Untuk rute aktif, pilih tanggal yang sesuai di driver/admin page. Untuk rute lama, buka History dan search service date.

## Chatbot Cannot Answer Live Data

Current limitation:

- The chatbot uses knowledge base/RAG docs.
- It cannot query live database data unless future n8n/backend database tooling is added.

Suggested answer:

> Aku bisa bantu jelaskan alur dan troubleshooting, tapi belum bisa membaca data live seperti jumlah route hari ini atau driver mana yang sedang aktif kecuali ada tool database/API tambahan.

## n8n Webhook Failed To Fetch

Possible causes:

- `VITE_CHATBOT_WEBHOOK_URL` is missing.
- Frontend `.env` was changed but dev server was not restarted.
- n8n is not running.
- Webhook path is wrong.
- CORS/network issue.
- Webhook workflow is inactive.

Suggested checks:

1. Add `VITE_CHATBOT_WEBHOOK_URL` in frontend env.
2. Restart frontend dev server.
3. Make sure n8n is running.
4. Make sure webhook URL matches the n8n workflow.
5. Activate the n8n workflow if using production webhook.

## n8n Model Or Quota Errors

Possible causes:

- LLM provider key is missing in n8n credentials.
- Provider quota/credit is exhausted.
- Model name is wrong.
- Rate limit reached.
- Embeddings model unavailable.
- Vector store has no documents.

Suggested answer:

> Jika chatbot error dari model/quota, cek credential LLM di n8n, kuota provider, nama model, rate limit, dan pastikan dokumen knowledge base sudah masuk vector store.

## Vendor/Procurement Feature Missing

Expected behavior:

- Vendor module is In development.
- Procurement module is In development and mostly mock/prototype data.

Suggested answer:

> Fitur tersebut belum production-ready. Vendor/procurement saat ini sebagian masih prototype, jadi jangan dianggap sebagai workflow final.
