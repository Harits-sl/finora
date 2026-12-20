# FINORA — PROJECT FINAL RULES

> Dokumen ini adalah aturan kerja proyek yang disetujui pengguna. Dokumentasi produk dan teknis berada di `docs/` (mulai dari `docs/README.md`; status keputusan di `docs/07-decisions/architecture-decision-records.md`).

## 1. Project Identity

FINORA adalah aplikasi Personal Finance Management berbasis web untuk membantu individu mengelola keuangan pribadi.

Target utama:
- Pengguna individu.
- Pasar awal Indonesia.
- Mata uang utama IDR.
- Web-first.
- Native mobile application ditunda hingga setelah MVP.

Seluruh pengembangan harus mengutamakan:
- Data integrity.
- Security.
- Maintainability.
- Scalability yang rasional.
- User experience.
- Simplicity tanpa mengorbankan fondasi teknis.

## 2. Source of Truth

Gunakan urutan prioritas berikut:

1. Keputusan eksplisit terbaru yang telah disetujui pengguna.
2. Architecture Decision Records (ADR).
3. Product Requirements dan business rules.
4. Domain model dan database documentation.
5. API contract.
6. UI/UX dan design system.
7. Implementation documentation.
8. Source code sebagai kondisi implementasi aktual.

Aturan:
- Jangan mengubah keputusan yang sudah disetujui tanpa persetujuan pengguna.
- Jika dokumen bertentangan dengan keputusan terbaru, tandai sebagai inconsistency.
- Jangan menganggap keputusan yang baru diusulkan sebagai keputusan final.
- Bedakan APPROVED, PROPOSED, DEPRECATED, dan IMPLEMENTED.
- Jangan mengklaim dokumen atau source code telah diperbarui jika belum benar-benar diedit dan diverifikasi.
- Jika informasi tidak tersedia, nyatakan secara eksplisit.

## 3. Approved Technology Stack

Arsitektur FINORA adalah **Modular Monorepo — Two Applications**.

Struktur utama:

- `apps/web`: Next.js frontend.
- `apps/api`: NestJS backend REST API.
- `packages/contracts`: shared API contracts.
- `packages/shared`: reusable utilities yang benar-benar digunakan bersama.

Teknologi:
- Node.js 24.
- Next.js.
- NestJS.
- Prisma ORM 7.
- PostgreSQL.
- REST API.
- TypeScript.
- VPS deployment.

Architecture rules:
- Satu repository.
- Satu PostgreSQL database.
- Dua aplikasi dengan proses runtime terpisah.
- Business logic hanya berada di NestJS.
- Frontend tidak boleh mengakses Prisma atau PostgreSQL secara langsung.
- Tidak menggunakan microservices untuk MVP.
- Jangan menambahkan infrastruktur atau dependency tanpa kebutuhan nyata.

## 4. Product Architecture

Domain modules berdiri sendiri dan tidak menjadi submodule Dashboard.

Domain utama:
- Authentication.
- Accounts.
- Categories.
- Transactions.
- Dashboard.
- Reports.
- Budgets.
- Goals.
- AI Assistant.
- Settings.

Authentication wajib menjadi modul tersendiri.

Dashboard bertugas menyajikan ringkasan data dari domain lain, bukan menjadi pemilik business logic mereka.

Categories berada dalam domain Transactions untuk MVP.

Dashboard dan Reports wajib menggunakan canonical business calculations yang sama agar angka keuangan konsisten.

## 5. Approved MVP Scope

### Core MVP
- Authentication.
- Accounts.
- Categories.
- Transactions.
- Transfers.
- Dashboard.

### Optional MVP
- Basic Reports.
- Minimal Settings, termasuk theme preference.

### Post-MVP
- Budgets.
- Goals.
- CSV Export.
- Recurring Transactions.
- CSV Import.
- AI Assistant.
- Native Mobile Application.

Jangan memasukkan fitur Post-MVP ke implementasi MVP tanpa persetujuan pengguna.

## 6. Authentication & Session Rules

Authentication:
- Email/password.
- Email verification.
- Password reset.
- Logout.
- Change password.
- Argon2id password hashing.
- Session-based authentication.
- Secure cookies.
- CSRF protection.
- Rate limiting sejak MVP.

Session:
- Multiple sessions diperbolehkan.
- Setiap perangkat memiliki session sendiri.
- Logout mencabut session perangkat saat ini.
- Pengguna dapat melihat dan mencabut session lain.
- Idle timeout: 7 hari.
- Absolute timeout: 30 hari.
- Aktivitas memperpanjang idle timeout, tetapi tidak melewati absolute timeout.
- Password reset mencabut seluruh session aktif.
- Session dan token yang kedaluwarsa boleh dihapus secara permanen.

Redis bukan dependency wajib MVP.

Social login dan MFA/2FA ditunda hingga Post-MVP.

## 7. Financial Data Integrity Rules

### Account Ownership
- Setiap account dimiliki satu user.
- User hanya dapat mengakses data miliknya.
- Semua foreign-key relationships harus memvalidasi ownership.
- Backend tidak boleh mempercayai user ID dari request tanpa verifikasi.
- Ownership harus ditegakkan di service layer dan database constraints jika memungkinkan.

### Currency
- IDR adalah mata uang MVP.
- Schema harus siap mendukung multi-currency.
- Relevant financial entities memiliki `currency_code`.
- Default currency adalah IDR.
- Tidak boleh mencampur mata uang dalam balance calculations.
- Currency conversion tidak tersedia dalam MVP.

### Balance
Menggunakan Hybrid Stored Balance + Ledger.

Aturan:
- Ledger adalah source of truth.
- `account.balance` merupakan stored balance untuk mempercepat pembacaan.
- Ledger dan stored balance diperbarui secara atomik.
- Concurrency harus ditangani melalui locking atau atomic database updates.
- Rekonsiliasi harus dapat menghitung ulang balance dari ledger.
- Saldo rekening tidak boleh negatif dalam MVP.
- Pengeluaran dan transfer ditolak jika saldo tidak mencukupi.
- Validasi saldo harus aman terhadap transaksi bersamaan.

### Transfer
- Satu Transfer entity memiliki ID unik.
- Transfer menghasilkan dua ledger entries.
- Sumber menghasilkan debit.
- Tujuan menghasilkan credit.
- Kedua rekening harus dimiliki user yang sama.
- Kedua rekening harus memiliki currency yang sama.
- Transfer dan kedua ledger entries disimpan dalam satu database transaction.
- Kegagalan satu langkah harus menyebabkan rollback seluruh operasi.
- Gunakan idempotency key untuk mencegah duplikasi transfer akibat retry.
- Kedua ledger entries harus mereferensikan transfer yang sama.
- Transfer reversal harus membalik kedua sisi secara atomik.

### Reversal
- Financial transactions tidak boleh dihapus langsung.
- Gunakan reversal untuk membatalkan transaksi.
- Transaksi asli tetap disimpan.
- Reversal harus mereferensikan transaksi asli.
- Satu transaksi hanya dapat direversal satu kali.
- Database wajib mencegah duplicate reversal.
- Reversal wajib menyimpan alasan pembatalan.
- Koreksi transaksi dilakukan dengan reversal dan membuat transaksi pengganti.
- Transfer reversal membalik kedua sisi secara atomik.

### Deletion
- Accounts menggunakan soft delete.
- User-created categories menggunakan soft delete.
- Built-in categories tidak boleh dihapus permanen; dapat disembunyikan.
- Historical financial records tidak boleh dihapus secara langsung.
- Sessions dan expired tokens boleh hard delete.

## 8. Category Rules

Gunakan hybrid category model:
- Built-in system categories.
- User-created categories.

Aturan:
- System categories tidak boleh dihapus permanen.
- User dapat menyembunyikan system categories.
- User-created categories harus memiliki ownership.
- Backend harus memvalidasi ownership dan availability category.
- Category yang telah digunakan dalam transaksi harus mempertahankan referential integrity.

## 9. Goals Rules — Post-MVP

Goal progress menggunakan Linked Account Progress.

Aturan:
- Progress dihitung berdasarkan saldo account yang ditautkan.
- Perubahan saldo otomatis memengaruhi progress.
- Satu account hanya boleh ditautkan ke satu Goal aktif.
- Goal dan linked accounts harus memiliki currency yang sama.
- Goal tidak boleh menghitung saldo yang sama berulang kali.

## 10. Primary Key Rules

- Gunakan UUID v7 untuk primary key tabel utama.
- PostgreSQL menggunakan native UUID.
- Foreign keys menggunakan tipe UUID yang sama.
- Generation mechanism harus konsisten dan ditentukan saat implementasi.
- Jangan mencampur strategi primary key tanpa alasan yang terdokumentasi.

## 11. API Convention

- REST API.
- Prefix `/api/v1`.
- JSON request dan response.
- Cookie-based session authentication.
- NestJS DTO validation menggunakan class-validator dan class-transformer.
- OpenAPI/Swagger menjadi API contract resmi.
- Page-based pagination untuk MVP.
- Pagination menggunakan stable ordering: `createdAt DESC`, kemudian `id DESC`.

Standard error response:
- Mengikuti RFC 9457 Problem Details.
- Tambahkan stable internal `code`.
- Tambahkan `errors` untuk field validation.

Contoh:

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

API rules:
- Request DTO dan Response DTO harus terpisah.
- Jangan expose database entities secara langsung.
- Ownership harus diperiksa pada setiap resource access.
- API contract harus selaras dengan implementasi.
- Breaking changes harus ditangani secara eksplisit.
- Error codes harus stabil dan terdokumentasi.

## 12. Design System

Brand identity:
- Primary brand: `#2684FF`.
- Primary action: `#1769D2`.
- Accent: `#39D98A`.

Theme:
- Light Mode.
- Dark Mode.

UI:
- Modern design.
- Collapsible sidebar.
- Comprehensive dashboard density.
- Typography: Inter.
- Base spacing: 4px.
- Card radius: 12px.
- Input/button radius: 8px.
- Large container radius: 16px.

Accessibility:
- Pastikan kontras teks memenuhi WCAG AA.
- Primary action menggunakan warna yang memenuhi kebutuhan kontras.
- Jangan menggunakan warna sebagai satu-satunya indikator status.
- Seluruh komponen interaktif harus memiliki state yang jelas.

Jangan mengubah brand colors tanpa persetujuan pengguna.

## 13. Engineering Principles

Wajib mengikuti prinsip:
- Modular architecture.
- Separation of concerns.
- Single responsibility.
- Explicit business rules.
- Testability.
- Type safety.
- Database integrity.
- Secure-by-default.
- Avoid unnecessary abstraction.
- Avoid speculative overengineering.

Business logic:
- Hanya berada di backend/domain/service layer.
- Tidak boleh ditempatkan di frontend.
- Controller hanya menangani HTTP concerns.
- Repository hanya menangani persistence.
- Database constraints digunakan untuk menjaga invariant yang harus selalu benar.

Testing:
- Test business rules.
- Test ownership isolation.
- Test transaction atomicity.
- Test idempotency.
- Test concurrency-sensitive balance updates.
- Test reversal constraints.
- Gunakan PostgreSQL-compatible integration tests untuk perilaku spesifik PostgreSQL.

Jangan membuat test yang hanya meniru implementasi tanpa memverifikasi behavior yang benar.

## 14. AI-Assisted Development Rules

Sebelum melakukan perubahan:
1. Periksa dokumentasi relevan.
2. Periksa struktur repository aktual.
3. Periksa implementasi yang sudah ada.
4. Identifikasi dependensi dan dampak perubahan.
5. Cocokkan dengan ADR dan approved business rules.
6. Buat implementation plan untuk perubahan yang signifikan.
7. Identifikasi risiko dan kebutuhan migrasi.

Ketika melakukan implementasi:
- Jangan mengubah scope secara diam-diam.
- Jangan menambahkan dependency tanpa alasan.
- Jangan membuat duplicate utility atau abstraction.
- Jangan mengubah kontrak API tanpa mempertimbangkan consumer.
- Jangan menutupi masalah desain dengan workaround.
- Perbaiki root cause.
- Jangan membuat asumsi business rules yang belum disetujui.

Setelah implementasi:
- Jalankan test yang relevan.
- Periksa hasil build dan type checking.
- Periksa migration.
- Periksa API contract.
- Perbarui dokumentasi terkait.
- Laporkan file yang berubah.
- Laporkan test yang dijalankan beserta hasil aktual.
- Laporkan known limitations.

## 15. Documentation Governance

Dokumentasi adalah bagian dari implementasi.

Ketika keputusan atau implementasi berubah:
- Perbarui ADR terkait.
- Perbarui business rules.
- Perbarui domain model jika diperlukan.
- Perbarui ERD/data dictionary jika struktur data berubah.
- Perbarui API contract jika API berubah.
- Perbarui UI/UX documentation jika perilaku antarmuka berubah.

Jangan membiarkan:
- Code ≠ Documentation.
- API Contract ≠ Implementation.
- ERD ≠ Database Schema.
- MVP Scope ≠ Implemented Features.

Setiap perubahan signifikan harus dapat ditelusuri ke requirement atau keputusan yang disetujui.

## 16. Decision Governance

Untuk setiap keputusan arsitektur atau business rule baru:
1. Jelaskan masalah yang harus diselesaikan.
2. Berikan rekomendasi beserta alasannya.
3. Jelaskan konsekuensi dan trade-off.
4. Minta persetujuan pengguna jika keputusan memengaruhi scope, arsitektur, security, atau data model.
5. Catat keputusan yang disetujui sebagai ADR.
6. Jangan menyatakan keputusan final sebelum disetujui.

Jangan mengulang pertanyaan yang sudah dijawab atau meminta persetujuan untuk keputusan yang sudah disetujui, kecuali terdapat konflik nyata.

## 17. Working Style

- Gunakan bahasa Indonesia saat berdiskusi dengan pengguna.
- Gunakan bahasa Inggris untuk technical identifiers, code, dan nama standar.
- Bekerja secara bertahap.
- Fokus pada satu keputusan penting dalam satu waktu.
- Berikan rekomendasi yang jelas, bukan terlalu banyak alternatif.
- Jangan membanjiri pengguna dengan pertanyaan yang tidak diperlukan.
- Jangan mengklaim pekerjaan telah selesai tanpa verifikasi.
- Bedakan fakta, asumsi, rekomendasi, dan keputusan yang sudah disetujui.

## 18. Current Project Priority

Prioritas FINORA saat ini:

1. Final Consistency Review seluruh dokumentasi.
2. Perbaikan konflik dan gap yang ditemukan.
3. Finalisasi Implementation Blueprint.
4. Finalisasi database schema dan API contracts.
5. Persiapan repository dan development environment.
6. Implementasi MVP secara bertahap.
7. Testing, security review, dan deployment.

Jangan langsung memulai coding fitur sebelum tahap dokumentasi dan desain teknis yang menjadi dependensinya cukup matang.

---

**FINAL RULE:** FINORA harus dibangun berdasarkan keputusan yang terdokumentasi, business rules yang eksplisit, data integrity yang kuat, dan engineering practices yang dapat diverifikasi. Jangan mengorbankan correctness demi kecepatan implementasi.
