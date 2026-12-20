# FINORA — API Overview

## Tujuan dan ruang lingkup

Dokumen ini menetapkan konvensi lintas endpoint untuk kontrak antara `apps/web` dan `apps/api`: autentikasi, otorisasi, format error, pagination, dan semantik pembatalan. Daftar endpoint ada di `api-endpoints.md`.

**Status:** konvensi bertanda APPROVED bersumber dari DEC-018. Belum ada endpoint yang diimplementasikan.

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
| Pagination | Page-based |
| Ordering | Stable ordering `createdAt DESC`, lalu `id DESC` |
| Error | RFC 9457 Problem Details + `code` internal yang stabil + `errors` untuk validasi field |
| Format tanggal | ISO 8601 |
| Breaking changes | Ditangani eksplisit dan terdokumentasi |

Belum ditetapkan:

| Topik | DEC |
|---|---|
| Status HTTP untuk pelanggaran business rule (400 atau 422) | DEC-027 |
| Casing field JSON | DEC-028 |
| Urutan default daftar transaksi | DEC-029 |
| Idempotency untuk transaksi non-transfer dan reversal | DEC-033 |

Contoh JSON di dokumen API memakai `camelCase` sesuai rekomendasi DEC-028 (PROPOSED); contoh harus diperbarui bila keputusannya berbeda. Nilai uang dikirim sebagai string empat desimal (APPROVED, DEC-030); aturan formatnya ada di `api-endpoints.md`.

## Autentikasi dan otorisasi

| Aspek | Ketentuan |
|---|---|
| Identitas pengguna | Diambil dari session terverifikasi, **tidak pernah** dari body atau query |
| `userId` pada payload | Tidak diterima oleh request DTO |
| Session cookie | Secure, HttpOnly; atribut SameSite dan domain ditetapkan di Implementation Blueprint |
| CSRF | Wajib pada request yang mengubah state; mekanisme ditetapkan di Implementation Blueprint |
| Kepemilikan resource | Diverifikasi pada setiap akses resource, termasuk baca satuan |
| Resource milik orang lain | Dikembalikan sebagai `404 NOT_FOUND`, agar keberadaan resource tidak terungkap |
| FK dalam payload | Divalidasi kepemilikan dan ketersediaannya (bukan soft delete, bukan kategori tersembunyi) |
| Rate limiting | Sejak MVP, minimal pada endpoint autentikasi dan operasi tulis |

## Format response sukses (PROPOSED)

Koleksi:

```json
{
  "data": [],
  "meta": { "page": 1, "pageSize": 25, "totalItems": 0, "totalPages": 0 }
}
```

Resource tunggal: `{ "data": { ... } }`.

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

### Katalog error code awal

| HTTP | `code` | Kapan dipakai | Status |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Validasi DTO gagal | APPROVED |
| 401 | `UNAUTHENTICATED` | Session tidak ada, kedaluwarsa, atau dicabut | PROPOSED |
| 403 | `CSRF_INVALID` | Token CSRF tidak valid | PROPOSED |
| 403 | `EMAIL_NOT_VERIFIED` | Hanya bila DEC-035 memutuskan akses dibatasi | OPEN |
| 404 | `NOT_FOUND` | Resource tidak ada atau bukan milik pengguna | PROPOSED |
| 409 | `CONFLICT` | Pelanggaran keunikan, misalnya email sudah terdaftar | PROPOSED |
| 409 | `ALREADY_REVERSED` | Transaksi atau transfer sudah direversal | PROPOSED |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency key dipakai ulang dengan payload berbeda | PROPOSED |
| 400/422 | `INSUFFICIENT_BALANCE` | Saldo tidak mencukupi | Status HTTP OPEN (DEC-027) |
| 400/422 | `ACCOUNT_BALANCE_NOT_ZERO` | Soft delete rekening ditolak karena `balance` bukan nol | APPROVED (DEC-032); status HTTP OPEN (DEC-027) |
| 400/422 | `CATEGORY_TYPE_MISMATCH` | Tipe kategori tidak sama dengan tipe transaksi (DEC-040) | PROPOSED; status HTTP OPEN (DEC-027) |
| 400/422 | `CATEGORY_NOT_AVAILABLE` | Kategori tersembunyi atau soft-deleted dipakai untuk transaksi baru atau edit (DEC-040) | PROPOSED; status HTTP OPEN (DEC-027) |
| 400/422 | `CATEGORY_NOT_HIDEABLE` | Upaya menyembunyikan kategori sistem "Lainnya" (DEC-040) | PROPOSED; status HTTP OPEN (DEC-027) |
| 400/422 | `CURRENCY_MISMATCH` | Currency account/transfer tidak sama | Status HTTP OPEN (DEC-027) |
| 429 | `RATE_LIMITED` | Terlalu banyak request | PROPOSED |
| 500 | `INTERNAL_ERROR` | Kesalahan tak terduga | PROPOSED |

## Semantik pembatalan dan penghapusan (APPROVED, DEC-012)

- Transaksi dan transfer **tidak memiliki endpoint DELETE**. Pembatalan memakai endpoint reversal dengan `reason` wajib.
- Koreksi = reversal + pembuatan transaksi pengganti oleh klien (dua request) atau oleh satu endpoint koreksi; pilihan ini ditetapkan di API contract final.
- `DELETE` pada accounts dan user-created categories berarti soft delete; respons sukses `204 No Content`.
- System categories tidak dapat dihapus; endpoint terpisah untuk menyembunyikan dan menampilkannya.

## Idempotency (APPROVED untuk transfer, DEC-010)

- `POST /api/v1/transfers` wajib menyertakan idempotency key. Bentuk PROPOSED: header `Idempotency-Key`.
- Request ulang dengan key dan payload yang sama mengembalikan transfer yang sudah dibuat tanpa membuat transfer baru.
- Perluasan ke endpoint lain mengikuti DEC-033.

## Catatan

Seluruh contoh JSON adalah ilustrasi rancangan, bukan kontrak final, dan harus diperbarui bersama `../04-database/data-dictionary.md`.
