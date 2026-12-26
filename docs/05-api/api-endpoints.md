# FINORA — API Endpoints (Rancangan)

## Tujuan dan ruang lingkup

Rancangan endpoint FINORA: method, path, tujuan, autentikasi, otorisasi, request/response, validasi, dan error.

**Status: rancangan (PROPOSED), kecuali endpoint Authentication (Phase 2, 25 Desember 2026) dan Accounts (Phase 3 tahap 3.2, 26 Desember 2026) yang sudah IMPLEMENTED; lihat catatan "Implementasi" per endpoint.** Tipe request dan response Authentication dan Accounts tersedia di `packages/contracts` (IB-25). Konvensi mengikuti `api-overview.md`. Setelah implementasi, OpenAPI/Swagger menjadi API contract resmi. Contoh JSON memakai `camelCase` untuk nama field (DEC-028), UUID v7, nilai uang sebagai string empat desimal (DEC-030), dan nilai enum UPPER_SNAKE_CASE tanpa mapping (DEC-042).

**Format nominal (APPROVED, DEC-030):**
- Request dan response mengirim nominal sebagai JSON string, bukan number.
- Response selalu empat angka desimal, misalnya `"150000.0000"`.
- Request: maksimum 15 digit integer dan 4 digit desimal. Input dengan lebih dari 4 desimal, notasi eksponensial (misalnya `"1e5"`), `NaN`, `Infinity`, atau nominal bertipe JSON number ditolak dengan `400 VALIDATION_ERROR` beserta `errors` per field, bukan dibulatkan. Pola yang diterima (PROPOSED): `^\d{1,15}(\.\d{1,4})?$`.

## Ringkasan endpoint

| Method | Path | Tujuan | Auth | Cakupan |
|---|---|---|---|---|
| POST | `/api/v1/auth/register` | Registrasi dan pengiriman email verifikasi | Publik | Core |
| POST | `/api/v1/auth/email-verification/confirm` | Verifikasi email dengan token | Publik | Core |
| POST | `/api/v1/auth/email-verification/resend` | Kirim ulang email verifikasi | Publik | Core |
| POST | `/api/v1/auth/login` | Login dan pembuatan session | Publik | Core |
| POST | `/api/v1/auth/logout` | Mencabut session perangkat saat ini | Wajib | Core |
| GET | `/api/v1/auth/me` | Profil pengguna aktif | Wajib | Core |
| POST | `/api/v1/auth/password/forgot` | Permintaan password reset | Publik | Core |
| POST | `/api/v1/auth/password/reset` | Menetapkan password baru dengan token; mencabut seluruh session | Publik | Core |
| POST | `/api/v1/auth/password/change` | Mengubah password | Wajib | Core |
| GET | `/api/v1/auth/sessions` | Daftar session aktif | Wajib | Core |
| DELETE | `/api/v1/auth/sessions/{id}` | Mencabut session tertentu | Wajib | Core |
| GET | `/api/v1/accounts` | Daftar rekening | Wajib | Core |
| POST | `/api/v1/accounts` | Membuat rekening (idempotency key wajib) | Wajib | Core |
| GET | `/api/v1/accounts/{id}` | Detail rekening | Wajib | Core |
| PATCH | `/api/v1/accounts/{id}` | Memperbarui atribut non-finansial | Wajib | Core |
| DELETE | `/api/v1/accounts/{id}` | Soft delete rekening | Wajib | Core |
| GET | `/api/v1/accounts/{id}/ledger-entries` | Riwayat pergerakan saldo | Wajib | Core |
| GET | `/api/v1/accounts/{id}/balance` | Saldo saat ini atau saldo historis (`asOf`) | Wajib | Core |
| GET | `/api/v1/categories` | Daftar kategori yang tersedia | Wajib | Core |
| POST | `/api/v1/categories` | Membuat user category | Wajib | Core |
| PATCH | `/api/v1/categories/{id}` | Memperbarui user category | Wajib | Core |
| DELETE | `/api/v1/categories/{id}` | Soft delete user category | Wajib | Core |
| PUT | `/api/v1/categories/{id}/hidden` | Menyembunyikan system category | Wajib | Core |
| DELETE | `/api/v1/categories/{id}/hidden` | Menampilkan kembali system category | Wajib | Core |
| GET | `/api/v1/transactions` | Daftar transaksi | Wajib | Core |
| POST | `/api/v1/transactions` | Membuat transaksi income/expense (idempotency key wajib) | Wajib | Core |
| GET | `/api/v1/transactions/{id}` | Detail transaksi | Wajib | Core |
| PATCH | `/api/v1/transactions/{id}` | Mengubah `note` dan `categoryId` | Wajib | Core |
| POST | `/api/v1/transactions/{id}/reversal` | Reversal transaksi | Wajib | Core |
| GET | `/api/v1/transfers` | Daftar transfer | Wajib | Core |
| POST | `/api/v1/transfers` | Membuat transfer (idempotency key wajib) | Wajib | Core |
| GET | `/api/v1/transfers/{id}` | Detail transfer | Wajib | Core |
| POST | `/api/v1/transfers/{id}/reversal` | Transfer reversal | Wajib | Core |
| GET | `/api/v1/dashboard/summary` | Ringkasan dashboard | Wajib | Core |
| GET | `/api/v1/reports/cashflow` | Laporan arus kas | Wajib | Optional |
| GET | `/api/v1/reports/categories` | Breakdown per kategori | Wajib | Optional |
| GET | `/api/v1/settings` | Membaca preferensi | Wajib | Optional |
| PATCH | `/api/v1/settings` | Memperbarui theme preference | Wajib | Optional |

Tidak ada `DELETE` untuk transaksi maupun transfer (DEC-012). Endpoint Budgets, Goals, CSV, recurring, dan AI Assistant tidak dirancang karena Post-MVP (DEC-008). Token CSRF tersedia di cookie `finora_csrf` sejak login; tidak ada endpoint khusus (DEC-047).

---

## Authentication

### POST `/api/v1/auth/register`

- **Request:** `email`, `password`, `displayName`.
- **Validasi:** format email, maksimal 254 karakter; `displayName` 1–100 karakter setelah `trim` (DEC-050); password 12–128 karakter, tanpa aturan komposisi, tidak sama dengan email (DEC-047).
- **Tautan email:** token dibawa di fragment URL, misalnya `{WEB_ORIGIN}/verify-email#token=…` dan `{WEB_ORIGIN}/reset-password#token=…` (DEC-050).
- **Perilaku (DEC-049):** respons tidak mengungkap apakah email sudah terdaftar.
  - Email belum terdaftar: membuat user dengan password hash Argon2id dan mengirim email verifikasi. Tidak membuat session; pengguna baru dapat login setelah email terverifikasi (DEC-035).
  - Email sudah terdaftar (terverifikasi maupun belum): tidak membuat user; `displayName` dan `password` diabaikan; pemilik email menerima pemberitahuan berisi tautan login dan reset password.
  - Kedua jalur sama-sama melakukan hash password dan mengirim satu email, agar lama respons tidak membedakannya.
- **Response:** `204` di kedua jalur, tanpa body.
- **Error:** `400 VALIDATION_ERROR`, `429 RATE_LIMITED` (5 per jam per IP dan 3 per jam per email). Tidak ada `409`.

### POST `/api/v1/auth/email-verification/confirm`

- **Request:** `token`. **Response:** `204`. Token sekali pakai dan memiliki kedaluwarsa. Mengisi `email_verified_at`; tidak membuat session (DEC-035).
- **Error:** `400 VALIDATION_ERROR` untuk token tidak valid atau kedaluwarsa (pesan generik).
- **Implementasi:** token ditandai terpakai dengan satu `UPDATE` bersyarat, sehingga konfirmasi bersamaan dengan token yang sama hanya berhasil sekali. Bila email sudah terverifikasi lewat jalur lain, `email_verified_at` pertama dipertahankan.

### POST `/api/v1/auth/email-verification/resend`

- **Request:** `email`. **Response:** `204` tanpa mengungkap apakah email terdaftar. **Error:** `400`, `429` (3 per jam per email dan 10 per jam per IP). Token verifikasi lama dinonaktifkan saat token baru dibuat (DEC-035).
- **Implementasi:** hanya akun yang ada dan belum terverifikasi yang dikirimi email; selain itu tidak melakukan apa pun. Token verifikasi lama yang masih aktif dinonaktifkan dengan mengisi `expires_at` = waktu saat ini, lalu dihapus oleh CLI pembersihan bersama token kedaluwarsa lain. Email dikirim setelah commit tanpa ditunggu, agar lama respons tidak mengungkap apakah email terdaftar.

### POST `/api/v1/auth/login`

- **Request:** `email`, `password`.
- **Response 200:** objek user (`id`, `email`, `displayName`, `isEmailVerified`, `timezone`, `createdAt`; DEC-050); session cookie diset. Setiap login membuat session baru untuk perangkat tersebut.
- **Error:** `401 UNAUTHENTICATED` dengan pesan generik, `400`, `429` (5 per 15 menit per email + IP, dan 50 per 15 menit per IP). `403 EMAIL_NOT_VERIFIED` bila email belum terverifikasi, hanya setelah password terbukti benar; tidak ada session yang dibuat (DEC-035).
- **Implementasi:** respons dibungkus `{ data: user }` (IB-27). Email tidak dikenal tetap diverifikasi terhadap hash dummy, sehingga password salah dan email tidak dikenal dijawab identik (DEC-050). Header `User-Agent` disimpan maksimal 512 karakter.

### POST `/api/v1/auth/logout`

- Mencabut session perangkat saat ini dan menghapus cookie. **Response:** `204`. Idempoten: tanpa session yang valid tetap `204` dan cookie dihapus.

### GET `/api/v1/auth/me`

- **Response 200:** objek user aktif dengan bentuk yang sama seperti respons login, termasuk `timezone` (DEC-037, DEC-050).

### Guard session

- Semua endpoint wajib session aktif kecuali yang ditandai publik: register, verifikasi email (confirm dan resend), login, logout, serta lupa dan reset password. Session tidak ada, dicabut, atau melewati idle maupun absolute timeout → `401 UNAUTHENTICATED`.
- Request yang terautentikasi memperpanjang idle timeout paling sering sekali per 5 menit, tidak melewati absolute timeout (IB-04).

### Perlindungan CSRF

- Berlaku untuk `POST`, `PUT`, `PATCH`, dan `DELETE`; `GET`, `HEAD`, dan `OPTIONS` tidak diperiksa.
- Semua endpoint, termasuk yang publik: header `Origin` harus sama persis dengan `WEB_ORIGIN` (IB-08).
- Endpoint yang wajib session: header `X-CSRF-Token` harus sama dengan HMAC-SHA256 dari ID session aktif. Nilainya diambil frontend dari cookie `finora_csrf` (tanpa `HttpOnly`) yang diset saat login, bermasa berlaku sama dengan cookie session, dan dihapus saat logout (IB-07, IB-09). Cookie saja tanpa header tidak cukup.
- Endpoint publik yang membawa session (logout) cukup dilindungi pemeriksaan `Origin`.
- Session diperiksa lebih dulu: request non-publik tanpa session → `401`; gagal CSRF → `403 CSRF_INVALID`.

### Rate limiting

- Batas per endpoint tercantum di masing-masing endpoint (IB-14 dan amandemennya). Setiap request yang terautentikasi juga dibatasi 300 per menit per pengguna, apa pun method-nya.
- Melebihi batas → `429 RATE_LIMITED` dengan header `Retry-After` (detik). Request yang melebihi batas diblokir selama satu jendela penuh (15 menit atau 1 jam), dihitung sejak batas terlampaui.
- Dihitung sebelum validasi body, sehingga request yang tidak valid ikut terhitung. Email dinormalisasi (trim, huruf kecil) sebelum dihitung. IPv6 dihitung per prefix /64.
- IP klien diambil dari `trust proxy` (IB-15): tanpa `TRUST_PROXY`, header `X-Forwarded-For` diabaikan dan tidak dapat dipakai untuk melewati batas.
- Urutan pemeriksaan: session, rate limit, lalu CSRF. Request tanpa session ke endpoint yang wajib session langsung `401` tanpa dihitung.
- Hitungan disimpan di memori proses API (IB-13): direset saat restart, dan harus dipindah ke penyimpanan bersama bila API dijalankan lebih dari satu instance.

### POST `/api/v1/auth/password/forgot`

- **Request:** `email`. **Response:** `204` tanpa mengungkap apakah email terdaftar. **Error:** `400`, `429` (3 per jam per email dan 10 per jam per IP; hitungannya terpisah dari kirim ulang verifikasi).
- **Implementasi:** akun terdaftar, terverifikasi maupun belum (DEC-035), menerima tautan `{WEB_ORIGIN}/reset-password#token=…` yang berlaku 1 jam (IB-12). Token reset aktif sebelumnya dinonaktifkan dengan dibuat kedaluwarsa. Email dikirim setelah commit tanpa ditunggu, seperti kirim ulang verifikasi.

### POST `/api/v1/auth/password/reset`

- **Request:** `token`, `newPassword`.
- **Perilaku:** mengganti password dan mencabut **seluruh** session aktif pengguna secara atomik. Bila email belum terverifikasi, `email_verified_at` ikut diisi (DEC-035).
- **Response:** `204`. **Error:** `400`. Tanpa batas rate limit khusus (IB-14 tidak menetapkannya): token 256 bit tidak dapat ditebak, dan Argon2 hanya dijalankan setelah token terbukti valid.
- **Implementasi:** token tidak valid, sudah dipakai, atau kedaluwarsa → `400` dengan `errors.token` generik. Password baru yang melanggar kebijakan → `400` dengan `errors.newPassword`, dan token **tidak** terpakai sehingga pengguna dapat mencoba lagi. Reset bersamaan dengan token yang sama hanya berhasil sekali.

### POST `/api/v1/auth/password/change`

- **Request:** `currentPassword`, `newPassword`. **Response:** `204`.
- Mencabut seluruh session lain pengguna dan mempertahankan session saat ini (DEC-047). Password baru mengikuti kebijakan yang sama dengan registrasi.
- **Error:** `400 VALIDATION_ERROR` dengan `errors.currentPassword` bila password saat ini salah (bukan `401`, karena session tetap valid), atau `errors.newPassword` bila melanggar kebijakan; `401` tanpa session; `403 CSRF_INVALID`; `429` (5 per 15 menit per pengguna, amandemen IB-14).

### GET `/api/v1/auth/sessions`

- **Response 200:** daftar session aktif milik pengguna: `id`, `userAgent`, `createdAt`, `lastActivityAt`, `isCurrent` (boolean, DEC-028). Token tidak pernah dikembalikan.
- **Implementasi:** `{ data: [...] }` tanpa pagination dan tanpa `meta`, karena jumlah session aktif terbatas oleh absolute timeout 30 hari. Urutan `createdAt DESC`, lalu `id DESC`.

### DELETE `/api/v1/auth/sessions/{id}`

- Mencabut session milik pengguna. **Response:** `204`. Session milik pengguna lain → `404`.
- **Implementasi:** ID yang bukan UUID, tidak ada, atau session yang sudah tidak aktif juga → `404`. Mencabut session saat ini ikut menghapus cookie-nya.

---

## Accounts

**Implementasi (tahap 3.2, 26 Desember 2026):** seluruh endpoint di bagian ini sudah ada (`apps/api/src/modules/accounts/`, tipe di `packages/contracts/src/accounts.ts`). Ketentuan yang berlaku untuk semuanya:

- Query pagination `page` (≥ 1, default 1) dan `pageSize` (1–100, default 25); di luar batas → `400 VALIDATION_ERROR`.
- Rekening yang sudah di-soft delete diperlakukan sebagai tidak ada: `404 NOT_FOUND` pada detail, `PATCH`, `DELETE`, `ledger-entries`, dan `balance`, sama dengan rekening milik pengguna lain atau ID yang bukan UUID.
- Batas `name`: 1–100 karakter setelah `trim` (nilai 100: PROPOSED, mengikuti `displayName`).
- Field yang tidak didefinisikan (`balance`, `userId`, `currencyCode` pada `PATCH`, dan sebagainya) ditolak `400 VALIDATION_ERROR`.

### GET `/api/v1/accounts`

- Rekening aktif (belum soft delete) milik pengguna. Pagination page-based; ordering `createdAt DESC, id DESC`.

```json
{
  "data": [
    {
      "id": "0193f1a2-8d11-7b20-8c3e-4a5b6c7d8e9f",
      "name": "Rekening Utama",
      "type": "BANK",
      "currencyCode": "IDR",
      "balance": "1250000.0000",
      "createdAt": "2026-12-01T03:00:00Z"
    }
  ],
  "meta": { "page": 1, "pageSize": 25, "totalItems": 1, "totalPages": 1 }
}
```

Nilai `type`: `CASH`, `BANK`, `E_WALLET`, `OTHER` (DEC-038). Format string nominal mengikuti DEC-030.

### POST `/api/v1/accounts`

- **Header:** `Idempotency-Key` (wajib, DEC-033).
- **Request:** `name`, `type` (`CASH`/`BANK`/`E_WALLET`/`OTHER`, DEC-038; nilai lain ditolak dengan `400 VALIDATION_ERROR`), `currencyCode` (default `IDR`; MVP hanya menerima `IDR`), `openingBalance` (string nominal, opsional, default `"0.0000"`, harus ≥ 0; pola `^\d{1,15}(\.\d{1,4})?# FINORA — API Endpoints (Rancangan)

## Tujuan dan ruang lingkup

Rancangan endpoint FINORA: method, path, tujuan, autentikasi, otorisasi, request/response, validasi, dan error.

**Status: rancangan (PROPOSED), kecuali endpoint Authentication (Phase 2, 25 Desember 2026) dan Accounts (Phase 3 tahap 3.2, 26 Desember 2026) yang sudah IMPLEMENTED; lihat catatan "Implementasi" per endpoint.** Tipe request dan response Authentication dan Accounts tersedia di `packages/contracts` (IB-25). Konvensi mengikuti `api-overview.md`. Setelah implementasi, OpenAPI/Swagger menjadi API contract resmi. Contoh JSON memakai `camelCase` untuk nama field (DEC-028), UUID v7, nilai uang sebagai string empat desimal (DEC-030), dan nilai enum UPPER_SNAKE_CASE tanpa mapping (DEC-042).

**Format nominal (APPROVED, DEC-030):**
- Request dan response mengirim nominal sebagai JSON string, bukan number.
- Response selalu empat angka desimal, misalnya `"150000.0000"`.
- Request: maksimum 15 digit integer dan 4 digit desimal. Input dengan lebih dari 4 desimal, notasi eksponensial (misalnya `"1e5"`), `NaN`, `Infinity`, atau nominal bertipe JSON number ditolak dengan `400 VALIDATION_ERROR` beserta `errors` per field, bukan dibulatkan. Pola yang diterima (PROPOSED): `^\d{1,15}(\.\d{1,4})?$`.

## Ringkasan endpoint

| Method | Path | Tujuan | Auth | Cakupan |
|---|---|---|---|---|
| POST | `/api/v1/auth/register` | Registrasi dan pengiriman email verifikasi | Publik | Core |
| POST | `/api/v1/auth/email-verification/confirm` | Verifikasi email dengan token | Publik | Core |
| POST | `/api/v1/auth/email-verification/resend` | Kirim ulang email verifikasi | Publik | Core |
| POST | `/api/v1/auth/login` | Login dan pembuatan session | Publik | Core |
| POST | `/api/v1/auth/logout` | Mencabut session perangkat saat ini | Wajib | Core |
| GET | `/api/v1/auth/me` | Profil pengguna aktif | Wajib | Core |
| POST | `/api/v1/auth/password/forgot` | Permintaan password reset | Publik | Core |
| POST | `/api/v1/auth/password/reset` | Menetapkan password baru dengan token; mencabut seluruh session | Publik | Core |
| POST | `/api/v1/auth/password/change` | Mengubah password | Wajib | Core |
| GET | `/api/v1/auth/sessions` | Daftar session aktif | Wajib | Core |
| DELETE | `/api/v1/auth/sessions/{id}` | Mencabut session tertentu | Wajib | Core |
| GET | `/api/v1/accounts` | Daftar rekening | Wajib | Core |
| POST | `/api/v1/accounts` | Membuat rekening (idempotency key wajib) | Wajib | Core |
| GET | `/api/v1/accounts/{id}` | Detail rekening | Wajib | Core |
| PATCH | `/api/v1/accounts/{id}` | Memperbarui atribut non-finansial | Wajib | Core |
| DELETE | `/api/v1/accounts/{id}` | Soft delete rekening | Wajib | Core |
| GET | `/api/v1/accounts/{id}/ledger-entries` | Riwayat pergerakan saldo | Wajib | Core |
| GET | `/api/v1/accounts/{id}/balance` | Saldo saat ini atau saldo historis (`asOf`) | Wajib | Core |
| GET | `/api/v1/categories` | Daftar kategori yang tersedia | Wajib | Core |
| POST | `/api/v1/categories` | Membuat user category | Wajib | Core |
| PATCH | `/api/v1/categories/{id}` | Memperbarui user category | Wajib | Core |
| DELETE | `/api/v1/categories/{id}` | Soft delete user category | Wajib | Core |
| PUT | `/api/v1/categories/{id}/hidden` | Menyembunyikan system category | Wajib | Core |
| DELETE | `/api/v1/categories/{id}/hidden` | Menampilkan kembali system category | Wajib | Core |
| GET | `/api/v1/transactions` | Daftar transaksi | Wajib | Core |
| POST | `/api/v1/transactions` | Membuat transaksi income/expense (idempotency key wajib) | Wajib | Core |
| GET | `/api/v1/transactions/{id}` | Detail transaksi | Wajib | Core |
| PATCH | `/api/v1/transactions/{id}` | Mengubah `note` dan `categoryId` | Wajib | Core |
| POST | `/api/v1/transactions/{id}/reversal` | Reversal transaksi | Wajib | Core |
| GET | `/api/v1/transfers` | Daftar transfer | Wajib | Core |
| POST | `/api/v1/transfers` | Membuat transfer (idempotency key wajib) | Wajib | Core |
| GET | `/api/v1/transfers/{id}` | Detail transfer | Wajib | Core |
| POST | `/api/v1/transfers/{id}/reversal` | Transfer reversal | Wajib | Core |
| GET | `/api/v1/dashboard/summary` | Ringkasan dashboard | Wajib | Core |
| GET | `/api/v1/reports/cashflow` | Laporan arus kas | Wajib | Optional |
| GET | `/api/v1/reports/categories` | Breakdown per kategori | Wajib | Optional |
| GET | `/api/v1/settings` | Membaca preferensi | Wajib | Optional |
| PATCH | `/api/v1/settings` | Memperbarui theme preference | Wajib | Optional |

Tidak ada `DELETE` untuk transaksi maupun transfer (DEC-012). Endpoint Budgets, Goals, CSV, recurring, dan AI Assistant tidak dirancang karena Post-MVP (DEC-008). Token CSRF tersedia di cookie `finora_csrf` sejak login; tidak ada endpoint khusus (DEC-047).

---

## Authentication

### POST `/api/v1/auth/register`

- **Request:** `email`, `password`, `displayName`.
- **Validasi:** format email, maksimal 254 karakter; `displayName` 1–100 karakter setelah `trim` (DEC-050); password 12–128 karakter, tanpa aturan komposisi, tidak sama dengan email (DEC-047).
- **Tautan email:** token dibawa di fragment URL, misalnya `{WEB_ORIGIN}/verify-email#token=…` dan `{WEB_ORIGIN}/reset-password#token=…` (DEC-050).
- **Perilaku (DEC-049):** respons tidak mengungkap apakah email sudah terdaftar.
  - Email belum terdaftar: membuat user dengan password hash Argon2id dan mengirim email verifikasi. Tidak membuat session; pengguna baru dapat login setelah email terverifikasi (DEC-035).
  - Email sudah terdaftar (terverifikasi maupun belum): tidak membuat user; `displayName` dan `password` diabaikan; pemilik email menerima pemberitahuan berisi tautan login dan reset password.
  - Kedua jalur sama-sama melakukan hash password dan mengirim satu email, agar lama respons tidak membedakannya.
- **Response:** `204` di kedua jalur, tanpa body.
- **Error:** `400 VALIDATION_ERROR`, `429 RATE_LIMITED` (5 per jam per IP dan 3 per jam per email). Tidak ada `409`.

### POST `/api/v1/auth/email-verification/confirm`

- **Request:** `token`. **Response:** `204`. Token sekali pakai dan memiliki kedaluwarsa. Mengisi `email_verified_at`; tidak membuat session (DEC-035).
- **Error:** `400 VALIDATION_ERROR` untuk token tidak valid atau kedaluwarsa (pesan generik).
- **Implementasi:** token ditandai terpakai dengan satu `UPDATE` bersyarat, sehingga konfirmasi bersamaan dengan token yang sama hanya berhasil sekali. Bila email sudah terverifikasi lewat jalur lain, `email_verified_at` pertama dipertahankan.

### POST `/api/v1/auth/email-verification/resend`

- **Request:** `email`. **Response:** `204` tanpa mengungkap apakah email terdaftar. **Error:** `400`, `429` (3 per jam per email dan 10 per jam per IP). Token verifikasi lama dinonaktifkan saat token baru dibuat (DEC-035).
- **Implementasi:** hanya akun yang ada dan belum terverifikasi yang dikirimi email; selain itu tidak melakukan apa pun. Token verifikasi lama yang masih aktif dinonaktifkan dengan mengisi `expires_at` = waktu saat ini, lalu dihapus oleh CLI pembersihan bersama token kedaluwarsa lain. Email dikirim setelah commit tanpa ditunggu, agar lama respons tidak mengungkap apakah email terdaftar.

### POST `/api/v1/auth/login`

- **Request:** `email`, `password`.
- **Response 200:** objek user (`id`, `email`, `displayName`, `isEmailVerified`, `timezone`, `createdAt`; DEC-050); session cookie diset. Setiap login membuat session baru untuk perangkat tersebut.
- **Error:** `401 UNAUTHENTICATED` dengan pesan generik, `400`, `429` (5 per 15 menit per email + IP, dan 50 per 15 menit per IP). `403 EMAIL_NOT_VERIFIED` bila email belum terverifikasi, hanya setelah password terbukti benar; tidak ada session yang dibuat (DEC-035).
- **Implementasi:** respons dibungkus `{ data: user }` (IB-27). Email tidak dikenal tetap diverifikasi terhadap hash dummy, sehingga password salah dan email tidak dikenal dijawab identik (DEC-050). Header `User-Agent` disimpan maksimal 512 karakter.

### POST `/api/v1/auth/logout`

- Mencabut session perangkat saat ini dan menghapus cookie. **Response:** `204`. Idempoten: tanpa session yang valid tetap `204` dan cookie dihapus.

### GET `/api/v1/auth/me`

- **Response 200:** objek user aktif dengan bentuk yang sama seperti respons login, termasuk `timezone` (DEC-037, DEC-050).

### Guard session

- Semua endpoint wajib session aktif kecuali yang ditandai publik: register, verifikasi email (confirm dan resend), login, logout, serta lupa dan reset password. Session tidak ada, dicabut, atau melewati idle maupun absolute timeout → `401 UNAUTHENTICATED`.
- Request yang terautentikasi memperpanjang idle timeout paling sering sekali per 5 menit, tidak melewati absolute timeout (IB-04).

### Perlindungan CSRF

- Berlaku untuk `POST`, `PUT`, `PATCH`, dan `DELETE`; `GET`, `HEAD`, dan `OPTIONS` tidak diperiksa.
- Semua endpoint, termasuk yang publik: header `Origin` harus sama persis dengan `WEB_ORIGIN` (IB-08).
- Endpoint yang wajib session: header `X-CSRF-Token` harus sama dengan HMAC-SHA256 dari ID session aktif. Nilainya diambil frontend dari cookie `finora_csrf` (tanpa `HttpOnly`) yang diset saat login, bermasa berlaku sama dengan cookie session, dan dihapus saat logout (IB-07, IB-09). Cookie saja tanpa header tidak cukup.
- Endpoint publik yang membawa session (logout) cukup dilindungi pemeriksaan `Origin`.
- Session diperiksa lebih dulu: request non-publik tanpa session → `401`; gagal CSRF → `403 CSRF_INVALID`.

### Rate limiting

- Batas per endpoint tercantum di masing-masing endpoint (IB-14 dan amandemennya). Setiap request yang terautentikasi juga dibatasi 300 per menit per pengguna, apa pun method-nya.
- Melebihi batas → `429 RATE_LIMITED` dengan header `Retry-After` (detik). Request yang melebihi batas diblokir selama satu jendela penuh (15 menit atau 1 jam), dihitung sejak batas terlampaui.
- Dihitung sebelum validasi body, sehingga request yang tidak valid ikut terhitung. Email dinormalisasi (trim, huruf kecil) sebelum dihitung. IPv6 dihitung per prefix /64.
- IP klien diambil dari `trust proxy` (IB-15): tanpa `TRUST_PROXY`, header `X-Forwarded-For` diabaikan dan tidak dapat dipakai untuk melewati batas.
- Urutan pemeriksaan: session, rate limit, lalu CSRF. Request tanpa session ke endpoint yang wajib session langsung `401` tanpa dihitung.
- Hitungan disimpan di memori proses API (IB-13): direset saat restart, dan harus dipindah ke penyimpanan bersama bila API dijalankan lebih dari satu instance.

### POST `/api/v1/auth/password/forgot`

- **Request:** `email`. **Response:** `204` tanpa mengungkap apakah email terdaftar. **Error:** `400`, `429` (3 per jam per email dan 10 per jam per IP; hitungannya terpisah dari kirim ulang verifikasi).
- **Implementasi:** akun terdaftar, terverifikasi maupun belum (DEC-035), menerima tautan `{WEB_ORIGIN}/reset-password#token=…` yang berlaku 1 jam (IB-12). Token reset aktif sebelumnya dinonaktifkan dengan dibuat kedaluwarsa. Email dikirim setelah commit tanpa ditunggu, seperti kirim ulang verifikasi.

### POST `/api/v1/auth/password/reset`

- **Request:** `token`, `newPassword`.
- **Perilaku:** mengganti password dan mencabut **seluruh** session aktif pengguna secara atomik. Bila email belum terverifikasi, `email_verified_at` ikut diisi (DEC-035).
- **Response:** `204`. **Error:** `400`. Tanpa batas rate limit khusus (IB-14 tidak menetapkannya): token 256 bit tidak dapat ditebak, dan Argon2 hanya dijalankan setelah token terbukti valid.
- **Implementasi:** token tidak valid, sudah dipakai, atau kedaluwarsa → `400` dengan `errors.token` generik. Password baru yang melanggar kebijakan → `400` dengan `errors.newPassword`, dan token **tidak** terpakai sehingga pengguna dapat mencoba lagi. Reset bersamaan dengan token yang sama hanya berhasil sekali.

### POST `/api/v1/auth/password/change`

- **Request:** `currentPassword`, `newPassword`. **Response:** `204`.
- Mencabut seluruh session lain pengguna dan mempertahankan session saat ini (DEC-047). Password baru mengikuti kebijakan yang sama dengan registrasi.
- **Error:** `400 VALIDATION_ERROR` dengan `errors.currentPassword` bila password saat ini salah (bukan `401`, karena session tetap valid), atau `errors.newPassword` bila melanggar kebijakan; `401` tanpa session; `403 CSRF_INVALID`; `429` (5 per 15 menit per pengguna, amandemen IB-14).

### GET `/api/v1/auth/sessions`

- **Response 200:** daftar session aktif milik pengguna: `id`, `userAgent`, `createdAt`, `lastActivityAt`, `isCurrent` (boolean, DEC-028). Token tidak pernah dikembalikan.
- **Implementasi:** `{ data: [...] }` tanpa pagination dan tanpa `meta`, karena jumlah session aktif terbatas oleh absolute timeout 30 hari. Urutan `createdAt DESC`, lalu `id DESC`.

### DELETE `/api/v1/auth/sessions/{id}`

- Mencabut session milik pengguna. **Response:** `204`. Session milik pengguna lain → `404`.
- **Implementasi:** ID yang bukan UUID, tidak ada, atau session yang sudah tidak aktif juga → `404`. Mencabut session saat ini ikut menghapus cookie-nya.

---

## Accounts

**Implementasi (tahap 3.2, 26 Desember 2026):** seluruh endpoint di bagian ini sudah ada (`apps/api/src/modules/accounts/`, tipe di `packages/contracts/src/accounts.ts`). Ketentuan yang berlaku untuk semuanya:

- Query pagination `page` (≥ 1, default 1) dan `pageSize` (1–100, default 25); di luar batas → `400 VALIDATION_ERROR`.
- Rekening yang sudah di-soft delete diperlakukan sebagai tidak ada: `404 NOT_FOUND` pada detail, `PATCH`, `DELETE`, `ledger-entries`, dan `balance`, sama dengan rekening milik pengguna lain atau ID yang bukan UUID.
- Batas `name`: 1–100 karakter setelah `trim` (nilai 100: PROPOSED, mengikuti `displayName`).
- Field yang tidak didefinisikan (`balance`, `userId`, `currencyCode` pada `PATCH`, dan sebagainya) ditolak `400 VALIDATION_ERROR`.

### GET `/api/v1/accounts`

- Rekening aktif (belum soft delete) milik pengguna. Pagination page-based; ordering `createdAt DESC, id DESC`.

```json
{
  "data": [
    {
      "id": "0193f1a2-8d11-7b20-8c3e-4a5b6c7d8e9f",
      "name": "Rekening Utama",
      "type": "BANK",
      "currencyCode": "IDR",
      "balance": "1250000.0000",
      "createdAt": "2026-12-01T03:00:00Z"
    }
  ],
  "meta": { "page": 1, "pageSize": 25, "totalItems": 1, "totalPages": 1 }
}
```

Nilai `type`: `CASH`, `BANK`, `E_WALLET`, `OTHER` (DEC-038). Format string nominal mengikuti DEC-030.

### POST `/api/v1/accounts`

- **Header:** `Idempotency-Key` (wajib, DEC-033).
; nama field `openingBalance` dipakai sebagaimana diusulkan).
- **Perilaku (DEC-026, DEC-023):** dalam satu database transaction yang dikendalikan modul Accounts, sistem membuat rekening, membuat ledger entry `OPENING_BALANCE` bila `openingBalance` > 0, dan menginisialisasi `balance`. Tidak ada ledger entry bila `openingBalance` = 0.
- **Response 201:** objek rekening dengan `balance` = saldo awal. **Error:** `400` (termasuk `openingBalance` negatif), `401`.
- Opening balance tidak dapat dibuat lewat `POST /api/v1/transactions`.
- Idempotency: retry dengan key dan payload sama me-replay respons pertama; payload berbeda → `409 IDEMPOTENCY_KEY_REUSED` (DEC-033).

### GET `/api/v1/accounts/{id}`

- Rekening milik pengguna, atau `404`.

### PATCH `/api/v1/accounts/{id}`

- **Request:** `name`, `type` (keduanya opsional; body kosong `{}` tidak mengubah apa pun dan mengembalikan rekening apa adanya). Mengubah `type` tidak memengaruhi saldo maupun ledger (DEC-038). `balance` dan saldo awal tidak dapat diubah langsung; kesalahan saldo awal dikoreksi dengan transaksi biasa (DEC-026); `currencyCode` tidak dapat diubah selama rekening direferensikan transaksi, transfer, atau ledger entry; database menolaknya (DEC-045).

### DELETE `/api/v1/accounts/{id}`

- Soft delete (DEC-032). Hanya berhasil bila `balance` = `"0.0000"`; pemeriksaan aman terhadap transaksi bersamaan.
- **Response:** `204`.
- **Error:** `ACCOUNT_BALANCE_NOT_ZERO` bila saldo bukan nol (422, DEC-027); `404` bila bukan milik pengguna atau sudah dihapus. `detail` menjelaskan bahwa saldo harus dikosongkan lebih dulu lewat transfer atau pengeluaran.
- Ledger dan riwayat rekening tetap disimpan. Setelah soft delete, rekening tidak bisa dipakai pada transaksi, transfer, atau reversal baru.

### GET `/api/v1/accounts/{id}/ledger-entries`

- Riwayat pergerakan saldo rekening milik pengguna, dipaginasi.
- Setiap item memuat `id`, `direction`, `amount`, `currencyCode`, `effectiveAt`, `createdAt`, `entryType` (`OPENING_BALANCE`, `INCOME`, `EXPENSE`, `TRANSFER_OUT`, `TRANSFER_IN`, `REVERSAL`), dan sumbernya: `sourceType` (`ACCOUNT_OPENING`, `TRANSACTION`, `TRANSFER`, `REVERSAL`) beserta ID sumber `transactionId`, `transferId`, atau `reversalId`; ID yang tidak berlaku bernilai `null` (DEC-043, DEC-028). Opening balance tampil sebagai saldo pembukaan dengan `effectiveAt` = waktu rekening dibuat (DEC-026). Entry reversal muncul pada waktu reversal dibuat, bukan pada tanggal transaksi asli (DEC-025).
- Ordering: `effectiveAt DESC, createdAt DESC, id DESC`, karena riwayat saldo mengikuti waktu pergerakan (DEC-029).
- Timestamp (DEC-041): `effectiveAt` = `occurredAt` transaksi/transfer sumber, atau waktu reversal dibuat; `createdAt` = waktu pencatatan ke sistem.

### GET `/api/v1/accounts/{id}/balance`

- **Query:** `asOf` (opsional; instant ISO 8601 dengan offset atau `Z`, mis. `2026-12-31T23:59:59+07:00`; tanggal saja atau waktu tanpa zona → `400 VALIDATION_ERROR`; respons memuat `asOf` dalam UTC). Tanpa `asOf`, mengembalikan saldo saat ini (`accounts.balance`).
- **Perilaku:** dengan `asOf`, saldo dihitung dari ledger entries dengan `effectiveAt` ≤ `asOf` (canonical calculation "saldo account historis").
- **Response 200:** `{ "data": { "type": "CURRENT", "currencyCode": "IDR", "asOf": null, "balance": "..." } }`. `type` bernilai `CURRENT` (tanpa `asOf`) atau `HISTORICAL` (dengan `asOf`) (DEC-047).
- `balance` historis boleh negatif akibat transaksi yang dicatat mundur (DEC-041); saldo tanpa `asOf` selalu ≥ 0.
- Endpoint ini menjadi dasar riwayat saldo di detail rekening (DEC-047).

---

## Categories

Kategori adalah bagian dari domain Transactions.

### GET `/api/v1/categories`

- Mengembalikan system categories dan user categories milik pengguna yang belum dihapus. **Filter:** `type=INCOME|EXPENSE`, `includeHidden=true|false` (default `false`).
- Setiap item memuat `isSystem`, `isHidden`, dan penanda "Lainnya" (nama field PROPOSED: `systemKey`). Kategori "Lainnya" income dan expense selalu ada dan tidak pernah tersembunyi (DEC-040).

### POST / PATCH / DELETE `/api/v1/categories[/{id}]`

- Hanya untuk user-created category. `name` wajib (di-`trim`), unik per pengguna per `type` tanpa membedakan huruf besar-kecil di antara kategori yang belum dihapus, dan tidak boleh sama dengan nama system category bertipe sama. Pelanggaran → `CATEGORY_NAME_TAKEN` (DEC-046).
- PATCH/DELETE pada system category ditolak.
- DELETE = soft delete; transaksi lama tetap mereferensikan kategori tersebut.

### PUT / DELETE `/api/v1/categories/{id}/hidden`

- Menyembunyikan atau menampilkan kembali system category untuk pengguna aktif. **Response:** `204`.
- Menyembunyikan "Lainnya" ditolak (DEC-040; `422 CATEGORY_NOT_HIDEABLE`, DEC-027).

---

## Transactions

Dilayani modul Transactions. Perubahan saldo dari transaksi dan reversal dilakukan lewat Accounts posting service dalam database transaction yang sama (DEC-023).

### GET `/api/v1/transactions`

- **Filter:** `dateFrom`, `dateTo` (tanggal lokal menurut zona pengguna, terhadap `occurredAt`; DEC-037), `type`, `accountId`, `categoryId`, `search` (pada `note`).
- **Ordering:** `occurredAt DESC, createdAt DESC, id DESC` (DEC-029).
- **Validasi:** `dateFrom` ≤ `dateTo`; `accountId` dan `categoryId` milik/tersedia bagi pengguna.

```json
{
  "data": [
    {
      "id": "0193f1a3-0a22-7c30-9d4f-5b6c7d8e9fa0",
      "account": { "id": "0193f1a2-8d11-7b20-8c3e-4a5b6c7d8e9f", "name": "Rekening Utama", "isDeleted": false },
      "category": { "id": "0193f1a1-1111-7000-8000-000000000001", "name": "Makanan & Minuman", "isDeleted": false },
      "type": "EXPENSE",
      "amount": "50000.0000",
      "currencyCode": "IDR",
      "note": "Makan siang",
      "occurredAt": "2026-12-16T05:30:00Z",
      "createdAt": "2026-12-16T05:31:00Z",
      "updatedAt": "2026-12-16T05:31:00Z",
      "reversal": null
    }
  ],
  "meta": { "page": 1, "pageSize": 25, "totalItems": 1, "totalPages": 1 }
}
```

`reversal` berisi `{ id, reason, createdAt }` bila transaksi sudah direversal.

`account` dan `category` berisi `{ id, name, isDeleted }`, termasuk bila rekening atau kategori sudah di-soft delete (`isDeleted: true`), agar riwayat tetap menampilkan namanya. Kategori tersembunyi tetap `isDeleted: false` (DEC-046). Respons tidak memuat `accountId`/`categoryId` terpisah; request tetap mengirim `accountId` dan `categoryId` (DEC-028).

### POST `/api/v1/transactions`

- **Header:** `Idempotency-Key` (wajib, DEC-033).
- **Request:** `accountId`, `categoryId` (wajib, DEC-040), `type` (`INCOME`/`EXPENSE`), `amount`, `occurredAt` (opsional, ISO 8601 dengan offset; default waktu server, DEC-044), `note`.
- **Validasi:**
  - `amount` > 0; arah ditentukan `type`.
  - `occurredAt` yang melewati waktu server saat request diproses ditolak dengan `400 VALIDATION_ERROR` pada field `occurredAt`. Perbandingan berdasarkan instant waktu; tanggal mundur diizinkan, termasuk sebelum rekening dibuat (DEC-041, DEC-044).
  - `accountId` milik pengguna dan aktif; rekening yang sudah dihapus ditolak dengan `ACCOUNT_NOT_ACTIVE` (DEC-046).
  - `categoryId` wajib; `null` atau tidak ada ditolak dengan `400 VALIDATION_ERROR` (DEC-040).
  - `categoryId` harus system category atau milik pengguna, tidak tersembunyi, dan tidak soft-deleted (`422 CATEGORY_NOT_AVAILABLE`, DEC-027); kategori milik pengguna lain dikembalikan sebagai `404`.
  - Tipe kategori harus sama dengan `type` (`422 CATEGORY_TYPE_MISMATCH`, DEC-027).
  - UI boleh mengirim "Lainnya" sebagai default; backend tetap memvalidasi.
  - `currencyCode` transaksi mengikuti rekening.
  - Expense ditolak dengan `INSUFFICIENT_BALANCE` bila saldo aktual saat ini tidak mencukupi, berapa pun `occurredAt`-nya; saldo historis tidak divalidasi (DEC-041).
- **Perilaku:** transaksi, ledger entry, dan pembaruan `accounts.balance` dalam satu database transaction.
- **Response 201:** objek transaksi. Retry dengan key dan payload sama me-replay respons pertama; payload berbeda → `409 IDEMPOTENCY_KEY_REUSED` (DEC-033).

### PATCH `/api/v1/transactions/{id}`

- **Request:** `note` dan/atau `categoryId` (DEC-024). Field lain ditolak dengan `400 VALIDATION_ERROR`; field finansial dikoreksi lewat reversal + transaksi pengganti.
- **Validasi:** `categoryId` tidak boleh `null`, tersedia bagi pengguna (tidak tersembunyi, tidak soft-deleted), dan tipenya cocok dengan `type` transaksi (DEC-040).
- **Perilaku:** memperbarui `updatedAt`; tidak mengubah ledger entries maupun saldo. Perubahan kategori ikut mengubah laporan historis.
- **Error:** transaksi yang sudah direversal ditolak dengan `409 ALREADY_REVERSED`; `404` bila bukan milik pengguna.

### POST `/api/v1/transactions/{id}/reversal`

- **Request:** `reason` (wajib, tidak kosong). Waktu reversal tidak diterima dari pengguna; field waktu apa pun ditolak dengan `400 VALIDATION_ERROR` (DEC-044).
- **Perilaku:** waktu reversal = waktu server request ini, dipakai untuk `createdAt` reversal dan `effectiveAt` entry `REVERSAL`. Membuat satu baris `reversals` (dengan `transactionId`) dan satu ledger entry `REVERSAL` yang membalik arah entry asli (`INCOME` → `DEBIT`, `EXPENSE` → `CREDIT`), lalu memperbarui saldo secara atomik (DEC-043). Ditolak bila saldo akan menjadi negatif.
- **Response 201:** objek reversal. **Error:** `409 ALREADY_REVERSED`, `404`, `INSUFFICIENT_BALANCE`, `ACCOUNT_NOT_ACTIVE` bila rekening transaksi sudah dihapus (DEC-046).
- Tidak memakai `Idempotency-Key`; retry setelah berhasil menghasilkan `409 ALREADY_REVERSED` (DEC-033).

---

## Transfers

Dilayani modul Transactions, bukan modul tersendiri; path `/api/v1/transfers` tetap (DEC-023). Debit dan credit dikirim ke Accounts posting service sebagai satu batch atomik.

### POST `/api/v1/transfers`

- **Header:** `Idempotency-Key` (wajib, DEC-010, DEC-033).
- **Request:** `fromAccountId`, `toAccountId`, `amount`, `occurredAt` (opsional; aturan sama dengan transaksi, DEC-044), `note`. Transfer tidak memiliki kategori; `categoryId` tidak diterima (DEC-040).
- **Validasi:** kedua rekening milik pengguna, aktif (rekening yang sudah dihapus → `ACCOUNT_NOT_ACTIVE`, DEC-046), berbeda, dan ber-currency sama; `amount` > 0; saldo aktual saat ini di rekening sumber mencukupi, berapa pun `occurredAt`-nya (DEC-041).
- **Perilaku:** transfer + dua ledger entries (keduanya `effectiveAt` = `occurredAt` transfer, DEC-041) + pembaruan dua saldo dalam satu database transaction.
- **Response 201:** objek transfer. Retry dengan key dan payload sama me-replay respons pertama (status dan body); payload berbeda → `409 IDEMPOTENCY_KEY_REUSED` (DEC-033).
- **Error:** `400`, `404`, `INSUFFICIENT_BALANCE`, `CURRENCY_MISMATCH`, `ACCOUNT_NOT_ACTIVE`, `409 IDEMPOTENCY_KEY_REUSED`.

### GET `/api/v1/transfers`, GET `/api/v1/transfers/{id}`

- Transfer milik pengguna, dipaginasi, ordering `occurredAt DESC, createdAt DESC, id DESC` (DEC-029).
- Setiap item memuat `fromAccount` dan `toAccount` berisi `{ id, name, isDeleted }`, termasuk rekening yang sudah di-soft delete (DEC-046, DEC-028).

### POST `/api/v1/transfers/{id}/reversal`

- **Request:** `reason` (wajib). Waktu reversal tidak diterima dari pengguna (DEC-044).
- **Perilaku:** waktu reversal = waktu server request ini. Membuat satu baris `reversals` (dengan `transferId`) dan dua ledger entry `REVERSAL` yang merujuk `reversal_id` yang sama: `CREDIT` pada rekening asal dan `DEBIT` pada rekening tujuan, dalam satu batch atomik (DEC-043). Ditolak bila saldo rekening tujuan tidak cukup untuk didebit.
- **Error:** `409 ALREADY_REVERSED`, `404`, `INSUFFICIENT_BALANCE`, `ACCOUNT_NOT_ACTIVE` bila salah satu rekening sudah dihapus (DEC-046).
- Tidak memakai `Idempotency-Key`; retry setelah berhasil menghasilkan `409 ALREADY_REVERSED` (DEC-033).

---

## Dashboard

### GET `/api/v1/dashboard/summary`

- **Query:** `dateFrom`, `dateTo` (tanggal lokal `YYYY-MM-DD` menurut `users.timezone`, DEC-037).
- **Perhitungan:** wajib memakai canonical business calculations di `../03-architecture/module-architecture.md`.
  - `totalIncome`, `totalExpense`, `netCashflow`: perhitungan aktivitas transaksi; transaksi yang sudah di-reverse tidak dihitung (DEC-025).
  - `totalBalance`: saldo saat ini dari `accounts.balance`, bukan saldo pada `dateTo`.
  - `recentTransactions` tetap menampilkan transaksi yang sudah di-reverse beserta penandanya, diurutkan `occurredAt DESC, createdAt DESC, id DESC` (DEC-029).

```json
{
  "data": {
    "period": { "dateFrom": "2026-12-01", "dateTo": "2026-12-31" },
    "currencyCode": "IDR",
    "totalBalance": "1250000.0000",
    "totalIncome": "5000000.0000",
    "totalExpense": "3750000.0000",
    "netCashflow": "1250000.0000",
    "recentTransactions": []
  }
}
```

---

## Reports (Optional MVP)

### GET `/api/v1/reports/cashflow`

- **Query:** `dateFrom`, `dateTo` (wajib), `granularity` (`DAILY`/`WEEKLY`/`MONTHLY`; nilai PROPOSED, penulisan mengikuti DEC-042; pengelompokan menurut zona pengguna, minggu dimulai Senin, DEC-037), `accountId` (opsional).
- **Response:** deret waktu `income`, `expense`, dan `net` per interval. Angka harus identik dengan Dashboard untuk periode yang sama.
- **Perhitungan:** aktivitas transaksi berdasarkan `occurredAt`; transaksi yang sudah di-reverse dikeluarkan dari interval aslinya dan reversal tidak muncul di interval mana pun (DEC-025). Hasil periode lampau dapat berubah bila ada reversal baru.
- Laporan ini bukan laporan saldo: `net` tidak harus sama dengan perubahan saldo rekening pada interval yang sama.

### GET `/api/v1/reports/categories`

- **Query:** `dateFrom`, `dateTo` (wajib), `type` (opsional).
- **Response:** total per kategori beserta porsinya.
- **Perhitungan:** sama dengan `cashflow` (tanpa transaksi yang sudah di-reverse), dikelompokkan menurut kategori saat ini (DEC-024, DEC-025).

---

## Settings (Optional MVP)

### GET / PATCH `/api/v1/settings`

- Selalu beroperasi pada pengaturan pengguna aktif.
- **Field:** `theme` (`LIGHT`/`DARK`) dan `timezone` (`Asia/Jakarta`/`Asia/Makassar`/`Asia/Jayapura`; disimpan di `users.timezone`, DEC-037). Nilai lain ditolak dengan `400 VALIDATION_ERROR`.

```json
{ "data": { "theme": "DARK" } }
```

---

## Persyaratan keamanan lintas endpoint

- Resource hanya dapat diakses pemiliknya; ID resource bukan mekanisme otorisasi.
- Identitas pengguna selalu dari session.
- CSRF protection pada request yang mengubah state.
- Rate limiting pada endpoint autentikasi dan operasi tulis.
- Pesan error tidak membocorkan keberadaan data milik pengguna lain.
- Catat aktivitas penting tanpa menuliskan nominal atau kredensial ke log.
