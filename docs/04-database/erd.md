# FINORA — Entity Relationship Diagram (Draft)

## Tujuan dan ruang lingkup

Diagram konseptual relasi antar entitas **Core dan Optional MVP** FINORA. Nama kolom pada diagram ini harus identik dengan `data-dictionary.md`; bila berbeda, data dictionary adalah rujukan dan diagram harus dikoreksi. Business rules dibahas di `database-design.md`.

Status: **IMPLEMENTED** (25 Desember 2026) di migration `apps/api/prisma/migrations/20261225063029_init`; kolom sama persis dengan database. Tipe `uuid` adalah UUID v7 native PostgreSQL; primary key dibuat oleh database lewat `uuidv7()` di PostgreSQL 18 (DEC-019, DEC-031); `numeric` adalah PostgreSQL `NUMERIC(19,4)` untuk semua kolom nominal (DEC-030).

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : has
    USERS ||--o{ AUTH_TOKENS : has
    USERS ||--o{ ACCOUNTS : owns
    USERS ||--o{ CATEGORIES : defines
    USERS ||--o{ HIDDEN_CATEGORIES : hides
    CATEGORIES ||--o{ HIDDEN_CATEGORIES : "hidden as"
    USERS ||--o{ TRANSACTIONS : records
    USERS ||--o{ TRANSFERS : records
    USERS ||--o{ REVERSALS : records
    USERS ||--o| USER_SETTINGS : has
    USERS ||--o{ IDEMPOTENCY_KEYS : sends
    ACCOUNTS ||--o{ TRANSACTIONS : contains
    CATEGORIES ||--o{ TRANSACTIONS : classifies
    ACCOUNTS ||--o{ TRANSFERS : "source of"
    ACCOUNTS ||--o{ TRANSFERS : "destination of"
    TRANSACTIONS ||--o| REVERSALS : "reversed by"
    TRANSFERS ||--o| REVERSALS : "reversed by"
    ACCOUNTS ||--o{ LEDGER_ENTRIES : "balance of"
    TRANSACTIONS ||--o| LEDGER_ENTRIES : produces
    TRANSFERS ||--|{ LEDGER_ENTRIES : "produces two"
    REVERSALS ||--|{ LEDGER_ENTRIES : produces

    USERS {
      uuid id PK
      string email
      string display_name
      string password_hash
      timestamptz email_verified_at
      string timezone
      timestamptz created_at
      timestamptz updated_at
    }
    SESSIONS {
      uuid id PK
      uuid user_id FK
      string token_hash
      string user_agent
      timestamptz created_at
      timestamptz last_activity_at
      timestamptz idle_expires_at
      timestamptz absolute_expires_at
      timestamptz revoked_at
    }
    AUTH_TOKENS {
      uuid id PK
      uuid user_id FK
      string purpose
      string token_hash
      timestamptz expires_at
      string email
      string fingerprint
      timestamptz created_at
    }
    ACCOUNTS {
      uuid id PK
      uuid user_id FK
      string name
      string type
      string currency_code
      numeric balance
      timestamptz created_at
      timestamptz updated_at
      timestamptz deleted_at
    }
    CATEGORIES {
      uuid id PK
      uuid user_id FK "null = system"
      string name
      string type
      string system_key
      string icon
      timestamptz created_at
      timestamptz updated_at
      timestamptz deleted_at
    }
    HIDDEN_CATEGORIES {
      uuid user_id PK
      uuid category_id PK
      timestamptz created_at
    }
    TRANSACTIONS {
      uuid id PK
      uuid user_id FK
      uuid account_id FK
      uuid category_id FK
      string type
      numeric amount
      string currency_code
      string note
      timestamptz occurred_at
      timestamptz created_at
      timestamptz updated_at
    }
    TRANSFERS {
      uuid id PK
      uuid user_id FK
      uuid from_account_id FK
      uuid to_account_id FK
      numeric amount
      string currency_code
      string note
      timestamptz occurred_at
      timestamptz created_at
    }
    REVERSALS {
      uuid id PK
      uuid user_id FK
      uuid transaction_id FK "unique"
      uuid transfer_id FK "unique"
      string reason
      timestamptz created_at
    }
    LEDGER_ENTRIES {
      uuid id PK
      uuid user_id FK
      uuid account_id FK
      string entry_type
      string source_type
      string direction
      numeric amount
      string currency_code
      uuid transaction_id FK
      uuid transfer_id FK
      uuid reversal_id FK
      timestamptz effective_at
      timestamptz created_at
    }
    IDEMPOTENCY_KEYS {
      uuid id PK
      uuid user_id FK
      string operation
      string key
      string request_hash
      uuid resource_id
      int response_status
      json response_body
      timestamptz created_at
    }
    USER_SETTINGS {
      uuid user_id PK
      string theme
      timestamptz updated_at
    }
```

## Aturan relasi

| Relasi | Kardinalitas | Catatan integritas |
|---|---|---|
| USERS → SESSIONS | 1 ke banyak | Multiple sessions per pengguna (DEC-009) |
| USERS → ACCOUNTS | 1 ke banyak | Setiap account punya tepat satu pemilik (DEC-022) |
| ACCOUNTS → TRANSACTIONS | 1 ke banyak | Account dan transaksi milik pengguna yang sama dan ber-currency sama |
| CATEGORIES → TRANSACTIONS | 1 ke banyak (wajib di sisi transaksi) | `transactions.category_id` `NOT NULL`; category system atau milik pengguna yang sama; tipe cocok (DEC-040). Transfer dan ledger entry tidak berelasi ke kategori |
| ACCOUNTS → TRANSFERS | 1 ke banyak (dua peran) | Sumber ≠ tujuan; keduanya milik pengguna yang sama dan ber-currency sama |
| TRANSACTIONS/TRANSFERS → REVERSALS | 1 ke 0..1 | Unique constraint mencegah duplicate reversal |
| TRANSACTIONS → LEDGER_ENTRIES | 1 ke 1 | Satu entry per transaksi |
| TRANSFERS → LEDGER_ENTRIES | 1 ke 2 | Satu debit (sumber) dan satu credit (tujuan) |
| REVERSALS → LEDGER_ENTRIES | 1 ke 1 atau 2 | Satu tabel `reversals` untuk transaksi dan transfer. Entry `REVERSAL` merujuk `reversal_id` yang sama; satu entry untuk pembatalan transaksi, dua untuk pembatalan transfer (DEC-043) |
| ACCOUNTS → LEDGER_ENTRIES | 1 ke banyak | Jumlah credit − debit = `accounts.balance`; jumlah sampai `effective_at` ≤ T = saldo historis pada T (DEC-025). `effective_at` = `occurred_at` sumber, atau waktu reversal dibuat (DEC-041) |
| ACCOUNTS → LEDGER_ENTRIES (opening balance) | 1 ke 0..1 | Entry `OPENING_BALANCE` milik rekening dan pemilik yang sama; tidak ada bila saldo awal Rp0 (DEC-026) |
| USERS → IDEMPOTENCY_KEYS | 1 ke banyak | Unique `(user_id, operation, key)`; `resource_id` tidak berupa FK karena dapat merujuk account, transaksi, atau transfer (DEC-033) |
| USERS → USER_SETTINGS | 1 ke 0..1 | `user_id` sekaligus primary key |

**Konsistensi lintas pengguna dan currency (APPROVED, DEC-045):** relasi ACCOUNTS → TRANSACTIONS/TRANSFERS/LEDGER_ENTRIES dan TRANSACTIONS/TRANSFERS → LEDGER_ENTRIES memakai composite FK `(…_id, user_id, currency_code)`; relasi ke REVERSALS dan REVERSALS → LEDGER_ENTRIES memakai `(…_id, user_id)`. Semua FK finansial `ON DELETE RESTRICT`. Relasi kategori dan `idempotency_keys.resource_id` divalidasi service. Rincian di `database-design.md`; katalog constraint dan index lengkap di `schema-constraint-catalog.md` (DEC-046).

## Catatan

- Entitas Post-MVP (`budgets`, `budget_items`, `goals`, `goal_accounts`) tidak digambarkan; lihat `data-dictionary.md`.
- `accounts.type` bernilai `CASH`, `BANK`, `E_WALLET`, atau `OTHER` (DEC-038).
- `ledger_entries.entry_type` dan `source_type` mengikuti tabel kombinasi DEC-043; setiap entry punya tepat satu FK sumber yang sesuai dengan `source_type`, kecuali opening balance.
- Opening balance adalah ledger entry `OPENING_BALANCE` tanpa FK sumber (DEC-026).
- `ledger_entries` dan `accounts.balance` dimiliki Accounts; `transfers` dan `reversals` dimiliki Transactions. Relasi lintas modul ini ditulis hanya lewat Accounts posting service (DEC-023).
- Soft delete account tidak memutus relasi ke `ledger_entries`, `transactions`, maupun `transfers`; histori tetap utuh. Account soft-deleted tidak menerima ledger entry baru (DEC-032).
- `goals.current_amount` dan `goal_contributions` DEPRECATED (DEC-017).
