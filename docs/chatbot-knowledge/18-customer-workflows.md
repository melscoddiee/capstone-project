# Customer Workflows

Keywords: customer portal, customer dashboard, customer service registration, pickup status, customer profile, payment, schedule, pickup readiness, mobile customer.

Dokumen ini menjelaskan flow customer berdasarkan halaman yang ada di frontend saat ini. Gunakan dokumen ini saat user bertanya tentang customer dashboard, daftar layanan pickup, pembayaran, jadwal pickup, profile customer, atau perbedaan tampilan desktop dan mobile.

## Customer Routes And Navigation

Customer routes:

- `/customer` opens the public customer landing page.
- `/customer/register` opens public customer registration.
- `/customer/dashboard` opens service overview.
- `/customer/service-registration` opens service registration and payment preparation.
- `/customer/pickup-status` opens pickup readiness and schedule status.
- `/customer/profile` opens account, service, subscription, and support details.

Customer menu:

- Beranda: `/customer/dashboard`; also matches `/customer/service-registration`.
- Jadwal: `/customer/pickup-status`.
- Profil: `/customer/profile`.

Desktop uses the role layout sidebar. Mobile uses a customer mobile shell with sticky role header and bottom navigation. On mobile, information is more task-focused: dashboard highlights next pickup and payment action, pickup status shows timeline, and profile opens detail sheets.

## Customer Dashboard Flow

The customer dashboard loads `getCustomerServiceOverview()`.

It reads:

- `application`
- `next_pickup`
- `last_pickup`

If no service application exists:

- Dashboard shows an empty state.
- User is guided to `/customer/service-registration`.
- Safe answer: "Daftarkan layanan dulu agar jadwal pickup bisa dibuat."

If an application exists:

- Dashboard shows application status.
- Dashboard shows payment status.
- Dashboard shows subscription status.
- Dashboard shows next pickup if available.
- Dashboard shows service package, area, pickup days, frequency, and address.
- Dashboard shows last pickup if available.

Payment action appears only when:

- application exists
- `payment_status` is not `paid`
- `status` is `auto_approved`
- `subscription_status` is `pending_payment`

If `payment_checkout_url` already exists, the user is redirected to that URL. Otherwise frontend calls `createCustomerServicePayment()` and redirects if the payment checkout URL is returned.

Suggested answer for "Kenapa tombol bayar muncul?":

> Tombol bayar muncul karena registrasi layanan sudah auto approved, pembayaran belum paid, dan subscription masih pending_payment. Sistem akan memakai checkout URL yang sudah ada, atau membuat payment link baru.

Suggested answer for "Kenapa belum ada jadwal pickup?":

> Jadwal pickup baru muncul setelah registrasi layanan ada, aplikasi disetujui, pembayaran confirmed, subscription aktif, dan job pickup atau pickup schedule sudah tersedia. Kalau status masih pending payment atau belum aktif, pickup berikutnya bisa masih "Not scheduled" atau "Menunggu Job".

## Service Registration Flow

The service registration page is used to create or continue a customer service application.

Main fields:

- customer name
- email
- phone
- customer type
- business name if customer type is business
- province
- city or regency
- district
- service area
- village
- full address
- address note
- latitude and longitude
- non-organic package
- organic package
- pickup day preferences
- frequency per week
- subscription duration
- preferred start date
- referral/source fields
- tax invoice information if requested

Supported Bali service areas are mapped in the UI:

- Badung: Kuta Utara, Kuta Selatan, Mengwi, Kuta, Abiansemal
- Denpasar: Denpasar Selatan, Denpasar Barat, Denpasar Timur, Denpasar Utara
- Gianyar: Ubud, Sukawati, Tegallalang, Tampaksiring, Blahbatuh, Payangan
- Tabanan: Kediri, Tabanan

Location rules:

- Latitude and longitude are required.
- Coordinates must be inside Bali bounds used by the frontend.
- The "use current location" action uses browser geolocation.
- Reverse geocoding is optional; coordinates are enough for route validation.
- In local development, there is a Bali test location helper.

Package behavior:

- Non-organic packages can be selected.
- Organic package selection changes frequency to 3 times per week.
- If only non-organic is selected, frequency is 1 time per week.
- User must select the same number of pickup days as `frequency_per_week`.
- At least one package must be selected.

Submission behavior:

- Logged-in customer uses `submitCustomerServiceApplication(payload)`.
- Public/non-logged flow uses `submitServiceApplication(payload)`.
- After successful response with `payment_checkout_url`, frontend redirects to payment.
- If logged in and no direct payment URL is returned, frontend navigates to `/customer/dashboard`.

Validation blockers:

- missing name/email/phone
- missing address
- missing district or city/regency
- missing latitude/longitude
- coordinates outside Bali bounds
- pickup day count does not match frequency
- subscription duration outside 6 to 36 months
- no package selected
- business customer without business name
- tax invoice requested but tax information empty

Suggested answer for "Kenapa Continue to Payment disabled?":

> Biasanya karena ada field wajib belum lengkap: lokasi/koordinat belum valid di Bali, jumlah pickup day belum sesuai frekuensi, belum pilih paket, durasi langganan di luar 6-36 bulan, business name kosong untuk customer business, atau tax information kosong saat tax invoice dicentang.

## Pickup Status Flow

Pickup status also loads `getCustomerServiceOverview()`.

It calculates readiness:

- `registered`: application exists.
- `approved`: application status is `auto_approved`.
- `paid`: payment status is `paid`.
- `active`: subscription status is `active`.
- `scheduled`: next pickup exists.

Timeline order:

1. Registration submitted.
2. Application approved.
3. Payment confirmed.
4. Schedule visible.

Status labels:

- If next pickup exists: scheduled/terjadwal.
- If subscription is active but no next pickup: waiting job/menunggu job.
- If payment is paid but subscription not active: activation processing/aktivasi diproses.
- If unpaid or inactive: not active/belum aktif.

`next_pickup.source === "pickup_schedule"` means the active pickup schedule can be calculated, but the operational pickup job may not have been generated yet.

Suggested answer for "Jadwal ada tapi job belum ada?":

> Kalau sumbernya pickup_schedule, berarti jadwal aktif sudah bisa dihitung dari subscription, tetapi job operasional belum dibuat. Biasanya tunggu generate pickup jobs di sisi admin untuk service date tersebut.

Suggested answer for "Kenapa status pickup menunggu job?":

> Subscription sudah aktif, tetapi `next_pickup` belum tersedia. Artinya jadwal/job pickup operasional belum muncul untuk customer tersebut. Admin perlu memastikan pickup schedule aktif dan pickup jobs untuk service date terkait sudah digenerate.

## Customer Profile Flow

Customer profile loads the same overview and shows read-oriented account/service data.

Desktop profile sections:

- Account: full name, email, username, role, approval status.
- Service Identity: application code, customer type, business name, phone, service type, package.
- Pickup Address: address, village, district, city/regency, service area, preferred start.
- Subscription: application status, payment status, subscription status, duration, paid at, activated at.

Mobile profile sections:

- Informasi Akun
- Identitas Layanan
- Detail Langganan
- Logout

Mobile profile opens bottom/detail sheet sections. It does not behave like a full editable form. For data changes, the UI points to support contact or service registration.

Profile completeness is calculated from:

- name
- email
- phone
- address
- service area
- pickup day
- selected package
- preferred start date
- paid or active status

Suggested answer for "Bisa ubah data langganan dari profile?":

> Profile customer saat ini lebih banyak menampilkan data dari service registration. Untuk perubahan detail langganan atau jadwal, gunakan support link atau buka service registration/update service jika tersedia di halaman.

## Mobile Versus Desktop Behavior

Desktop customer pages show wider cards, tables, and full detail sections.

Mobile customer pages use simplified action-first screens:

- Dashboard: next pickup, subscription/payment summary, pay/register/extra pickup action.
- Pickup Status: next pickup hero, readiness timeline, pickup detail, support link.
- Profile: identity card, completion card, menu rows, detail sheet.

When answering, do not imply mobile has a different backend workflow. Mobile and desktop read the same service overview; the difference is layout and which details are surfaced first.

## Safe Answering Rules For Customer Questions

- If user asks why there is no pickup schedule, check the readiness order: registered, approved, paid, active, scheduled.
- If user asks why payment is needed, explain pending payment and Mayar/checkout link flow.
- If user asks why pickup jobs are missing, connect customer status to admin pickup job generation for the service date.
- If user asks about changing schedule/address, say customer profile is mostly read-only and route them to support or service registration/update service.
- Do not claim customer can track live driver GPS. Customer pages show service and pickup readiness, not live driver tracking.
- Do not claim customer can self-edit every profile field unless the current page actually provides that action.
