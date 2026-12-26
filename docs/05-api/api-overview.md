# FINORA — API Overview

## Tujuan dan ruang lingkup

Dokumen ini menetapkan konvensi lintas endpoint untuk kontrak antara `apps/web` dan `apps/api`: autentikasi, otorisasi, format error, pagination, dan semantik pembatalan. Daftar endpoint ada di `api-endpoints.md`.

**Status:** konvensi bertanda APPROVED bersumber dari DEC-018. Endpoint Authentication sudah IMPLEMENTED (Phase 2, 25 Desember 2026) serta endpoint Accounts, Categories, Transactions, dan Transfers (tanpa reversal) sudah IMPLEMENTED (Phase 3 tahap 3.2–3.5, 26–27 Desember 2026); endpoint domain lain belum. Fondasi HTTP sudah IMPLEMENTED (25 Desember 2026): format error, validasi DTO, dan penyajian OpenAPI (lihat bagian "Perilaku yang sudah diimplementasikan").

**API contract resmi adalah OpenAPI/Swagger** yang dihasilkan dari `apps/api`. Dokumen markdown di folder ini adalah rancangan sebelum implementasi; setelah implementasi dimulai, OpenAPI menjadi rujukan dan dokumen ini wajib diselaraskan dengannya.

## Konvensi (APPROVED, DEC-018)

| Konvensi | Ketentuan |
|---|---|
| Gaya API | REST |
| Versi | Prefix `/api/v1` |
| Format | JSON request dan response |
| Autentikasi | Cookie-based session (DEC-009) |
| Validasi | NestJS DTO dengan class-validator dan class-transformer |
| DTO | Request DTO dan Response DTO terpisah; database entity tidak diekspos |
| Pagination | Page-based. Pengecualian tanpa pagination: `GET /auth/sessions` dan `GET /categories` (DEC-054) |
| Ordering | Stable ordering `createdAt DESC`, lalu `id DESC`. Pengecualian (DEC-029): transaksi, transfer, dan `recentTransactions` memakai `occurredAt DESC, createdAt DESC, id DESC`; ledger per rekening memakai `effectiveAt DESC, createdAt DESC, id DESC`. Tidak ada parameter `sort` di MVP |
| Error | RFC 9457 Problem Details + `code` internal yang stabil + `errors` untuk validasi field |
| Format tanggal | ISO 8601. Timestamp dikirim sebagai instant dengan offset atau `Z`; server membandingkan berdasarkan instant, bukan string tanggal lokal (DEC-044). Parameter periode `dateFrom`/`dateTo` berupa tanggal lokal `YYYY-MM-DD` menurut `users.timezone`, rentang `[dateFrom 00:00, (dateTo + 1 hari) 00:00)` (DEC-037) |
| Nilai enum | UPPER_SNAKE_CASE di request dan response, sama dengan database (DEC-042) |
| Breaking changes | Ditangani eksplisit dan terdokumentasi |

Nilai enum pada request dan response memakai UPPER_SNAKE_CASE, sama dengan database, tanpa mapping (APPROVED, DEC-042). Nilai uang dikirim sebagai string empat desimal (APPROVED, DEC-030); aturan formatnya ada di `api-endpoints.md`. Nama field memakai `camelCase` (APPROVED, DEC-028): timestamp berakhiran `At`, boolean berawalan `is`, ID di request `xxxId`, relasi di response berupa objek ringkasan tanpa `xxxId` ganda, dan kunci `errors` sama dengan nama field request.

## Autentikasi dan otorisasi

| Aspek | Ketentuan |
|---|---|
| Identitas pengguna | Diambil dari session terverifikasi, **tidak pernah** dari body atau query |
| `userId` pada payload | Tidak diterima oleh request DTO |
| Session cookie | `__Host-finora_session` di produksi: `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/`, tanpa `Domain`; same-origin lewat reverse proxy (DEC-047) |
| CSRF | Wajib pada request yang mengubah state: header `X-CSRF-Token` sama dengan cookie `finora_csrf` (HMAC dari ID session), ditambah pemeriksaan `Origin`; gagal → `403 CSRF_INVALID` (DEC-047) |
| Kepemilikan resource | Diverifikasi pada setiap akses resource, termasuk baca satuan |
| Resource milik orang lain | Dikembalikan sebagai `404 NOT_FOUND`, agar keberadaan resource tidak terungkap |
| FK dalam payload | Divalidasi kepemilikan dan ketersediaannya (bukan soft delete, bukan kategori tersembunyi) |
| Rate limiting | Sejak MVP, minimal pada endpoint autentikasi dan operasi tulis |

## Format response sukses (APPROVED, DEC-047)

Koleksi:

```json
{
  "data": [],
  "meta": { "page": 1, "pageSize": 25, "totalItems": 0, "totalPages": 0 }
}
```

Resource tunggal: `{ "data": { ... } }`. `pageSize` default 25, maksimum 100.

## Format error (APPROVED: RFC 9457)

Response error memakai media type `application/problem+json`.

```json
{
  "type": "about:blank",
  "title": "Validation Error",
  "status": 400,
  "code": "VALIDATION_ERROR",
  "detail": "Request validation failed",
  "errors": {
    "amount": ["Amount must be greater than zero"]
  }
}
```

- `code` stabil dan terdokumentasi; klien bergantung pada `code`, bukan pada `title` atau `detail`.
- `errors` hanya ada untuk kesalahan validasi field.
- Detail internal (stack trace, query) tidak pernah diekspos.

### Perilaku yang sudah diimplementasikan

| Situasi | Respons |
|---|---|
| Route tidak ada | `404 NOT_FOUND` |
| Body JSON rusak atau kesalahan bentuk request lain dari framework (misalnya body terlalu besar) | `400 VALIDATION_ERROR`, sesuai aturan DEC-027 bahwa 400 = bentuk input salah |
| Validasi DTO gagal | `400 VALIDATION_ERROR` dengan `errors`; kunci berupa path field request, misalnya `amount` atau `items.0.amount` |
| Field yang tidak didefinisikan DTO, termasuk `userId` | Ditolak dengan `400 VALIDATION_ERROR` (`errors.<field>`), bukan dibuang diam-diam |
| Error tak terduga | `500 INTERNAL_ERROR` dengan `detail` generik; error lengkap hanya dicatat di log server |

Katalog error code (status dan title) berada di `packages/contracts` (`ERROR_DEFINITIONS`), dipakai bersama `apps/api` dan `apps/web`. Di `apps/web`, API client (`src/lib/api.ts`) mengubah Problem Details menjadi `ApiError` (`code`, `fieldErrors` dari `errors`, `retryAfterSeconds` dari header `Retry-After`); response di luar kontrak dan kegagalan jaringan menjadi `ApiUnavailableError`. Header `X-Powered-By` tidak dikirim.

Dokumen OpenAPI: Swagger UI `/api/v1/docs` dan JSON `/api/v1/docs/openapi.json`, hanya di luar produksi (DEC-048). Dokumen mendeklarasikan skema keamanan `session` (cookie `finora_session`) dan `csrf` (header `X-CSRF-Token`). Endpoint tulis yang wajib session mencantumkan keduanya dalam satu requirement, karena keduanya wajib. Respons error setiap endpoint didokumentasikan sebagai `application/problem+json`, dikelompokkan per status dengan daftar `code`-nya.

Kontrak TypeScript di `packages/contracts` (IB-25): katalog error, tipe request dan response per endpoint, `DataEnvelope<T>`, serta nama cookie dan header CSRF. DTO `apps/api` mengimplementasikan (`implements`) tipe tersebut, sehingga field yang hilang atau bertipe beda gagal di typecheck.

### Katalog error code awal

| HTTP | `code` | Kapan dipakai | Status |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Validasi DTO gagal, termasuk `occurredAt` masa depan dan header `Idempotency-Key` yang hilang | APPROVED (DEC-027) |
| 401 | `UNAUTHENTICATED` | Session tidak ada, kedaluwarsa, atau dicabut | APPROVED (DEC-027) |
| 403 | `CSRF_INVALID` | Token CSRF tidak valid | APPROVED (DEC-027) |
| 403 | `EMAIL_NOT_VERIFIED` | Login dengan password benar pada akun yang emailnya belum terverifikasi | APPROVED (DEC-035, DEC-027) |
| 404 | `NOT_FOUND` | Resource tidak ada atau bukan milik pengguna | APPROVED (DEC-027) |
| 409 | `CONFLICT` | Pelanggaran keunikan yang tidak memiliki code khusus. Tidak dipakai registrasi: email terdaftar tetap dijawab `204` (DEC-049) | APPROVED (DEC-027, DEC-049) |
| 409 | `ALREADY_REVERSED` | Transaksi atau transfer sudah direversal | APPROVED (DEC-027) |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency key dipakai ulang dengan payload berbeda | APPROVED (DEC-033, DEC-027) |
| 409 | `CATEGORY_NAME_TAKEN` | Nama kategori sudah dipakai kategori pengguna aktif atau system category bertipe sama | APPROVED (DEC-046, DEC-027) |
| 422 | `INSUFFICIENT_BALANCE` | Saldo tidak mencukupi | APPROVED (DEC-027) |
| 422 | `ACCOUNT_BALANCE_NOT_ZERO` | Soft delete rekening ditolak karena `balance` bukan nol | APPROVED (DEC-032, DEC-027) |
| 422 | `ACCOUNT_NOT_ACTIVE` | Operasi finansial menyentuh rekening yang sudah di-soft delete, termasuk reversal | APPROVED (DEC-046, DEC-027) |
| 422 | `CURRENCY_MISMATCH` | Currency account/transfer tidak sama | APPROVED (DEC-027) |
| 422 | `CATEGORY_TYPE_MISMATCH` | Tipe kategori tidak sama dengan tipe transaksi (DEC-040) | APPROVED (DEC-027) |
| 422 | `CATEGORY_NOT_AVAILABLE` | Kategori tersembunyi atau soft-deleted dipakai untuk transaksi baru atau edit (DEC-040) | APPROVED (DEC-027) |
| 422 | `CATEGORY_NOT_HIDEABLE` | Upaya menyembunyikan kategori sistem "Lainnya" (DEC-040) | APPROVED (DEC-027) |
| 429 | `RATE_LIMITED` | Terlalu banyak request | APPROVED (DEC-027) |
| 500 | `INTERNAL_ERROR` | Kesalahan tak terduga | APPROVED (DEC-027) |

Aturan status (DEC-027): 400 = bentuk input salah; 404 = tidak ada atau bukan milik pengguna; 409 = bentrok dengan data atau keadaan yang sudah ada; 422 = input valid tetapi melanggar business rule. Frontend menentukan perilaku dari `code`, bukan dari status.

## Semantik pembatalan dan penghapusan (APPROVED, DEC-012)

- Transaksi dan transfer **tidak memiliki endpoint DELETE**. Pembatalan memakai endpoint reversal dengan `reason` wajib.
- Koreksi = reversal + pembuatan transaksi pengganti oleh klien (dua request) atau oleh satu endpoint koreksi; pilihan ini ditetapkan di API contract final.
- `DELETE` pada accounts dan user-created categories berarti soft delete; respons sukses `204 No Content`.
- System categories tidak dapat dihapus; endpoint terpisah untuk menyembunyikan dan menampilkannya.

## Idempotency (APPROVED, DEC-010, DEC-033)

| Operasi | Header `Idempotency-Key` |
|---|---|
| `POST /api/v1/accounts` | Wajib |
| `POST /api/v1/transactions` | Wajib |
| `POST /api/v1/transfers` | Wajib |
| `POST .../reversal` | Tidak wajib; unique constraint mencegah pembatalan ganda, retry menghasilkan `409 ALREADY_REVERSED` |
| `PATCH` | Tidak wajib |

| Kondisi | Perilaku |
|---|---|
| Key baru | Operasi dijalankan |
| Key sama, payload sama | Replay status HTTP dan body respons pertama |
| Key sama, payload berbeda | `409 IDEMPOTENCY_KEY_REUSED` |
| Dua request bersamaan dengan key sama | Hanya satu operasi dieksekusi |
| Operasi gagal (termasuk error bisnis seperti `422`) | Tidak ada record yang disimpan; retry dengan key yang sama diproses ulang (DEC-047) |

- Key berlaku dalam scope pengguna dan operasi. Klien membuat key unik per aksi pengguna (misalnya UUID saat form dibuka) dan memakai ulang key yang sama hanya untuk retry aksi itu.
- Header tidak ada pada endpoint yang mewajibkannya → `400 VALIDATION_ERROR` (DEC-027). Format key: 1–255 karakter ASCII terlihat; frontend memakai `crypto.randomUUID()` per pengiriman form (DEC-047).
- `request_hash` = SHA-256 dari canonical JSON body yang lolos validasi DTO (DEC-047).
- Implementasi (25 Desember 2026): header yang hilang atau salah format menghasilkan `errors` dengan kunci `Idempotency-Key`. Replay mengembalikan status `201` dan body yang sama persis dengan respons pertama.

## Catatan

Seluruh contoh JSON adalah ilustrasi rancangan, bukan kontrak final, dan harus diperbarui bersama `../04-database/data-dictionary.md`.
