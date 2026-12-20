# FINORA — API Endpoints (Rancangan)

## Tujuan dan ruang lingkup

Rancangan endpoint FINORA: method, path, tujuan, autentikasi, otorisasi, request/response, validasi, dan error.

**Status: rancangan (PROPOSED).** Belum ada endpoint yang diimplementasikan. Konvensi mengikuti `api-overview.md`. Setelah implementasi, OpenAPI/Swagger menjadi API contract resmi. Contoh JSON memakai `camelCase`, UUID v7, dan nilai uang sebagai string (rekomendasi DEC-028 dan DEC-030).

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
| POST | `/api/v1/accounts` | Membuat rekening | Wajib | Core |
| GET | `/api/v1/accounts/{id}` | Detail rekening | Wajib | Core |
| PATCH | `/api/v1/accounts/{id}` | Memperbarui atribut non-finansial | Wajib | Core |
| DELETE | `/api/v1/accounts/{id}` | Soft delete rekening | Wajib | Core |
| GET | `/api/v1/accounts/{id}/ledger-entries` | Riwayat pergerakan saldo | Wajib | Core |
| GET | `/api/v1/categories` | Daftar kategori yang tersedia | Wajib | Core |
| POST | `/api/v1/categories` | Membuat user category | Wajib | Core |
| PATCH | `/api/v1/categories/{id}` | Memperbarui user category | Wajib | Core |
| DELETE | `/api/v1/categories/{id}` | Soft delete user category | Wajib | Core |
| PUT | `/api/v1/categories/{id}/hidden` | Menyembunyikan system category | Wajib | Core |
| DELETE | `/api/v1/categories/{id}/hidden` | Menampilkan kembali system category | Wajib | Core |
| GET | `/api/v1/transactions` | Daftar transaksi | Wajib | Core |
| POST | `/api/v1/transactions` | Membuat transaksi income/expense | Wajib | Core |
| GET | `/api/v1/transactions/{id}` | Detail transaksi | Wajib | Core |
| PATCH | `/api/v1/transactions/{id}` | Mengubah field yang diizinkan | Wajib | Core, bergantung DEC-024 |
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

Tidak ada `DELETE` untuk transaksi maupun transfer (DEC-012). Endpoint Budgets, Goals, CSV, recurring, dan AI Assistant tidak dirancang karena Post-MVP (DEC-008). Endpoint atau mekanisme untuk memperoleh token CSRF ditetapkan di Implementation Blueprint.

---

## Authentication

### POST `/api/v1/auth/register`

- **Request:** `email`, `password`, `displayName`.
- **Validasi:** format email; kebijakan password ditetapkan di Implementation Blueprint.
- **Perilaku:** membuat user dengan password hash Argon2id dan mengirim email verifikasi. Pembuatan session setelah registrasi bergantung DEC-035.
- **Response 201:** objek user tanpa field kredensial.
- **Error:** `400 VALIDATION_ERROR`, `409 CONFLICT` (email terdaftar), `429 RATE_LIMITED`.

```json
{
  "data": {
    "id": "0193f1a2-7c4e-7a10-9b2d-3f5e6a7b8c9d",
    "email": "user@example.com",
    "displayName": "Pengguna",
    "emailVerified": false,
    "createdAt": "2026-12-20T08:00:00Z"
  }
}
```

### POST `/api/v1/auth/email-verification/confirm`

- **Request:** `token`. **Response:** `204`. Token sekali pakai dan memiliki kedaluwarsa.
- **Error:** `400 VALIDATION_ERROR` untuk token tidak valid atau kedaluwarsa (pesan generik).

### POST `/api/v1/auth/email-verification/resend`

- **Request:** `email`. **Response:** `204` tanpa mengungkap apakah email terdaftar. Dibatasi rate limit.

### POST `/api/v1/auth/login`

- **Request:** `email`, `password`.
- **Response 200:** objek user; session cookie diset. Setiap login membuat session baru untuk perangkat tersebut.
- **Error:** `401 UNAUTHENTICATED` dengan pesan generik, `400`, `429`.

### POST `/api/v1/auth/logout`

- Mencabut session perangkat saat ini dan menghapus cookie. **Response:** `204`. Idempoten.

### GET `/api/v1/auth/me`

- **Response 200:** objek user aktif.

### POST `/api/v1/auth/password/forgot`

- **Request:** `email`. **Response:** `204` tanpa mengungkap apakah email terdaftar.

### POST `/api/v1/auth/password/reset`

- **Request:** `token`, `newPassword`.
- **Perilaku:** mengganti password dan mencabut **seluruh** session aktif pengguna secara atomik.
- **Response:** `204`. **Error:** `400`, `429`.

### POST `/api/v1/auth/password/change`

- **Request:** `currentPassword`, `newPassword`. **Response:** `204`.
- Apakah session lain ikut dicabut belum ditetapkan oleh aturan; diputuskan di Implementation Blueprint.

### GET `/api/v1/auth/sessions`

- **Response 200:** daftar session aktif milik pengguna: `id`, `userAgent`, `createdAt`, `lastActivityAt`, `current` (boolean). Token tidak pernah dikembalikan.

### DELETE `/api/v1/auth/sessions/{id}`

- Mencabut session milik pengguna. **Response:** `204`. Session milik pengguna lain → `404`.

---

## Accounts

### GET `/api/v1/accounts`

- Rekening aktif (belum soft delete) milik pengguna. Pagination page-based; ordering `createdAt DESC, id DESC`.

```json
{
  "data": [
    {
      "id": "0193f1a2-8d11-7b20-8c3e-4a5b6c7d8e9f",
      "name": "Rekening Utama",
      "type": "bank",
      "currencyCode": "IDR",
      "balance": "1250000",
      "createdAt": "2026-12-01T03:00:00Z"
    }
  ],
  "meta": { "page": 1, "pageSize": 25, "totalItems": 1, "totalPages": 1 }
}
```

Nilai `type` di atas hanya contoh (DEC-038). Format string nominal mengikuti DEC-030.

### POST `/api/v1/accounts`

- **Request:** `name`, `type`, `currencyCode` (default `IDR`; MVP hanya menerima `IDR`), opening balance sesuai DEC-026.
- **Response 201:** objek rekening. **Error:** `400`, `401`.

### GET `/api/v1/accounts/{id}`

- Rekening milik pengguna, atau `404`.

### PATCH `/api/v1/accounts/{id}`

- **Request:** `name`, `type`. `balance` tidak dapat diubah langsung; `currencyCode` tidak dapat diubah setelah ada ledger entry (PROPOSED).

### DELETE `/api/v1/accounts/{id}`

- Soft delete. Aturan untuk saldo bukan nol mengikuti DEC-032. **Response:** `204`.

### GET `/api/v1/accounts/{id}/ledger-entries`

- Riwayat ledger rekening milik pengguna, dipaginasi.

---

## Categories

Kategori adalah bagian dari domain Transactions.

### GET `/api/v1/categories`

- Mengembalikan system categories dan user categories milik pengguna yang belum dihapus. **Filter:** `type=income|expense`, `includeHidden=true|false` (default `false`).
- Setiap item memuat `isSystem` dan `isHidden`.

### POST / PATCH / DELETE `/api/v1/categories[/{id}]`

- Hanya untuk user-created category. `name` wajib dan unik per pengguna per `type`.
- PATCH/DELETE pada system category ditolak.
- DELETE = soft delete; transaksi lama tetap mereferensikan kategori tersebut.

### PUT / DELETE `/api/v1/categories/{id}/hidden`

- Menyembunyikan atau menampilkan kembali system category untuk pengguna aktif. **Response:** `204`.

---

## Transactions

### GET `/api/v1/transactions`

- **Filter:** `dateFrom`, `dateTo` (terhadap `occurredAt`), `type`, `accountId`, `categoryId`, `search` (pada `note`).
- **Ordering:** mengikuti DEC-029.
- **Validasi:** `dateFrom` ≤ `dateTo`; `accountId` dan `categoryId` milik/tersedia bagi pengguna.

```json
{
  "data": [
    {
      "id": "0193f1a3-0a22-7c30-9d4f-5b6c7d8e9fa0",
      "accountId": "0193f1a2-8d11-7b20-8c3e-4a5b6c7d8e9f",
      "categoryId": "0193f1a1-1111-7000-8000-000000000001",
      "type": "expense",
      "amount": "50000",
      "currencyCode": "IDR",
      "note": "Makan siang",
      "occurredAt": "2026-12-16T05:30:00Z",
      "createdAt": "2026-12-16T05:31:00Z",
      "reversal": null
    }
  ],
  "meta": { "page": 1, "pageSize": 25, "totalItems": 1, "totalPages": 1 }
}
```

`reversal` berisi `{ id, reason, createdAt }` bila transaksi sudah direversal.

### POST `/api/v1/transactions`

- **Request:** `accountId`, `categoryId` (wajib atau opsional mengikuti DEC-040), `type` (`income`/`expense`), `amount`, `occurredAt`, `note`.
- **Validasi:**
  - `amount` > 0; arah ditentukan `type`.
  - `accountId` milik pengguna dan aktif; `categoryId` tersedia bagi pengguna dan tipenya cocok.
  - `currencyCode` transaksi mengikuti rekening.
  - Expense ditolak dengan `INSUFFICIENT_BALANCE` bila saldo tidak mencukupi.
- **Perilaku:** transaksi, ledger entry, dan pembaruan `accounts.balance` dalam satu database transaction.
- **Response 201:** objek transaksi.

### PATCH `/api/v1/transactions/{id}`

- Hanya field yang diizinkan DEC-024. Field finansial dikoreksi lewat reversal + transaksi pengganti.

### POST `/api/v1/transactions/{id}/reversal`

- **Request:** `reason` (wajib, tidak kosong).
- **Perilaku:** membuat reversal dan ledger entry berlawanan arah serta memperbarui saldo secara atomik. Ditolak bila saldo akan menjadi negatif.
- **Response 201:** objek reversal. **Error:** `409 ALREADY_REVERSED`, `404`, `INSUFFICIENT_BALANCE`.

---

## Transfers

### POST `/api/v1/transfers`

- **Header:** `Idempotency-Key` (wajib).
- **Request:** `fromAccountId`, `toAccountId`, `amount`, `occurredAt`, `note`.
- **Validasi:** kedua rekening milik pengguna, aktif, berbeda, dan ber-currency sama; `amount` > 0; saldo sumber mencukupi.
- **Perilaku:** transfer + dua ledger entries + pembaruan dua saldo dalam satu database transaction.
- **Response 201:** objek transfer. Retry dengan key dan payload sama mengembalikan transfer yang sama.
- **Error:** `400`, `404`, `INSUFFICIENT_BALANCE`, `CURRENCY_MISMATCH`, `409 IDEMPOTENCY_KEY_REUSED`.

### GET `/api/v1/transfers`, GET `/api/v1/transfers/{id}`

- Transfer milik pengguna, dipaginasi, ordering `createdAt DESC, id DESC`.

### POST `/api/v1/transfers/{id}/reversal`

- **Request:** `reason` (wajib).
- **Perilaku:** membalik kedua sisi secara atomik; ditolak bila saldo rekening tujuan tidak cukup untuk didebit.
- **Error:** `409 ALREADY_REVERSED`, `404`, `INSUFFICIENT_BALANCE`.

---

## Dashboard

### GET `/api/v1/dashboard/summary`

- **Query:** `dateFrom`, `dateTo`.
- **Perhitungan:** wajib memakai canonical business calculations di `../03-architecture/module-architecture.md`.

```json
{
  "data": {
    "period": { "dateFrom": "2026-12-01", "dateTo": "2026-12-31" },
    "currencyCode": "IDR",
    "totalBalance": "1250000",
    "totalIncome": "5000000",
    "totalExpense": "3750000",
    "netCashflow": "1250000",
    "recentTransactions": []
  }
}
```

---

## Reports (Optional MVP)

### GET `/api/v1/reports/cashflow`

- **Query:** `dateFrom`, `dateTo` (wajib), `granularity` (`day`/`week`/`month`), `accountId` (opsional).
- **Response:** deret waktu `income`, `expense`, dan `net` per interval. Angka harus identik dengan Dashboard untuk periode yang sama.

### GET `/api/v1/reports/categories`

- **Query:** `dateFrom`, `dateTo` (wajib), `type` (opsional).
- **Response:** total per kategori beserta porsinya.

---

## Settings (Optional MVP)

### GET / PATCH `/api/v1/settings`

- Selalu beroperasi pada pengaturan pengguna aktif.
- **Field:** `theme` (`light`/`dark`). Timezone mengikuti DEC-037.

```json
{ "data": { "theme": "dark" } }
```

---

## Persyaratan keamanan lintas endpoint

- Resource hanya dapat diakses pemiliknya; ID resource bukan mekanisme otorisasi.
- Identitas pengguna selalu dari session.
- CSRF protection pada request yang mengubah state.
- Rate limiting pada endpoint autentikasi dan operasi tulis.
- Pesan error tidak membocorkan keberadaan data milik pengguna lain.
- Catat aktivitas penting tanpa menuliskan nominal atau kredensial ke log.
