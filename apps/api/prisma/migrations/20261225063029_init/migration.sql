-- CreateEnum
CREATE TYPE "auth_token_purpose" AS ENUM ('EMAIL_VERIFICATION', 'PASSWORD_RESET');

-- CreateEnum
CREATE TYPE "account_type" AS ENUM ('CASH', 'BANK', 'E_WALLET', 'OTHER');

-- CreateEnum
CREATE TYPE "transaction_type" AS ENUM ('INCOME', 'EXPENSE');

-- CreateEnum
CREATE TYPE "ledger_entry_type" AS ENUM ('OPENING_BALANCE', 'INCOME', 'EXPENSE', 'TRANSFER_OUT', 'TRANSFER_IN', 'REVERSAL');

-- CreateEnum
CREATE TYPE "ledger_source_type" AS ENUM ('ACCOUNT_OPENING', 'TRANSACTION', 'TRANSFER', 'REVERSAL');

-- CreateEnum
CREATE TYPE "ledger_direction" AS ENUM ('DEBIT', 'CREDIT');

-- CreateEnum
CREATE TYPE "idempotency_operation" AS ENUM ('CREATE_ACCOUNT', 'CREATE_TRANSACTION', 'CREATE_TRANSFER');

-- CreateEnum
CREATE TYPE "theme" AS ENUM ('LIGHT', 'DARK');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "email" TEXT NOT NULL,
    "display_name" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "email_verified_at" TIMESTAMPTZ,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Jakarta',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "user_agent" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_activity_at" TIMESTAMPTZ NOT NULL,
    "idle_expires_at" TIMESTAMPTZ NOT NULL,
    "absolute_expires_at" TIMESTAMPTZ NOT NULL,
    "revoked_at" TIMESTAMPTZ,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auth_tokens" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "purpose" "auth_token_purpose" NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "used_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auth_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "accounts" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "type" "account_type" NOT NULL,
    "currency_code" CHAR(3) NOT NULL DEFAULT 'IDR',
    "balance" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ledger_entries" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "entry_type" "ledger_entry_type" NOT NULL,
    "source_type" "ledger_source_type" NOT NULL,
    "direction" "ledger_direction" NOT NULL,
    "amount" DECIMAL(19,4) NOT NULL,
    "currency_code" CHAR(3) NOT NULL,
    "transaction_id" UUID,
    "transfer_id" UUID,
    "reversal_id" UUID,
    "effective_at" TIMESTAMPTZ NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ledger_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "categories" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID,
    "name" TEXT NOT NULL,
    "type" "transaction_type" NOT NULL,
    "system_key" TEXT,
    "icon" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hidden_categories" (
    "user_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hidden_categories_pkey" PRIMARY KEY ("user_id","category_id")
);

-- CreateTable
CREATE TABLE "transactions" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "type" "transaction_type" NOT NULL,
    "amount" DECIMAL(19,4) NOT NULL,
    "currency_code" CHAR(3) NOT NULL,
    "note" TEXT,
    "occurred_at" TIMESTAMPTZ NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transfers" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "from_account_id" UUID NOT NULL,
    "to_account_id" UUID NOT NULL,
    "amount" DECIMAL(19,4) NOT NULL,
    "currency_code" CHAR(3) NOT NULL,
    "note" TEXT,
    "occurred_at" TIMESTAMPTZ NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "transfers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reversals" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "transaction_id" UUID,
    "transfer_id" UUID,
    "reason" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reversals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "idempotency_keys" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "operation" "idempotency_operation" NOT NULL,
    "key" TEXT NOT NULL,
    "request_hash" TEXT NOT NULL,
    "resource_id" UUID NOT NULL,
    "response_status" INTEGER NOT NULL,
    "response_body" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "idempotency_keys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_settings" (
    "user_id" UUID NOT NULL,
    "theme" "theme" NOT NULL,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "user_settings_pkey" PRIMARY KEY ("user_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_token_hash_key" ON "sessions"("token_hash");

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

-- CreateIndex
CREATE INDEX "sessions_idle_expires_at_idx" ON "sessions"("idle_expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "auth_tokens_token_hash_key" ON "auth_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "auth_tokens_user_id_purpose_idx" ON "auth_tokens"("user_id", "purpose");

-- CreateIndex
CREATE INDEX "auth_tokens_expires_at_idx" ON "auth_tokens"("expires_at");

-- CreateIndex
CREATE INDEX "accounts_user_id_idx" ON "accounts"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "accounts_id_user_id_currency_code_key" ON "accounts"("id", "user_id", "currency_code");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_entries_transaction_id_key" ON "ledger_entries"("transaction_id");

-- CreateIndex
CREATE INDEX "ledger_entries_account_id_effective_at_created_at_id_idx" ON "ledger_entries"("account_id", "effective_at", "created_at", "id");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_entries_transfer_id_direction_key" ON "ledger_entries"("transfer_id", "direction");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_entries_reversal_id_direction_key" ON "ledger_entries"("reversal_id", "direction");

-- CreateIndex
CREATE UNIQUE INDEX "categories_system_key_key" ON "categories"("system_key");

-- CreateIndex
CREATE UNIQUE INDEX "categories_id_type_key" ON "categories"("id", "type");

-- CreateIndex
CREATE INDEX "transactions_user_id_occurred_at_created_at_id_idx" ON "transactions"("user_id", "occurred_at" DESC, "created_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "transactions_account_id_occurred_at_created_at_id_idx" ON "transactions"("account_id", "occurred_at" DESC, "created_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "transactions_category_id_idx" ON "transactions"("category_id");

-- CreateIndex
CREATE UNIQUE INDEX "transactions_id_user_id_currency_code_key" ON "transactions"("id", "user_id", "currency_code");

-- CreateIndex
CREATE UNIQUE INDEX "transactions_id_user_id_key" ON "transactions"("id", "user_id");

-- CreateIndex
CREATE INDEX "transfers_user_id_occurred_at_created_at_id_idx" ON "transfers"("user_id", "occurred_at" DESC, "created_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "transfers_from_account_id_occurred_at_created_at_id_idx" ON "transfers"("from_account_id", "occurred_at" DESC, "created_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "transfers_to_account_id_occurred_at_created_at_id_idx" ON "transfers"("to_account_id", "occurred_at" DESC, "created_at" DESC, "id" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "transfers_id_user_id_currency_code_key" ON "transfers"("id", "user_id", "currency_code");

-- CreateIndex
CREATE UNIQUE INDEX "transfers_id_user_id_key" ON "transfers"("id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "reversals_transaction_id_key" ON "reversals"("transaction_id");

-- CreateIndex
CREATE UNIQUE INDEX "reversals_transfer_id_key" ON "reversals"("transfer_id");

-- CreateIndex
CREATE UNIQUE INDEX "reversals_id_user_id_key" ON "reversals"("id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "idempotency_keys_user_id_operation_key_key" ON "idempotency_keys"("user_id", "operation", "key");

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "auth_tokens" ADD CONSTRAINT "auth_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_account_id_user_id_currency_code_fkey" FOREIGN KEY ("account_id", "user_id", "currency_code") REFERENCES "accounts"("id", "user_id", "currency_code") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_transaction_id_user_id_currency_code_fkey" FOREIGN KEY ("transaction_id", "user_id", "currency_code") REFERENCES "transactions"("id", "user_id", "currency_code") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_transfer_id_user_id_currency_code_fkey" FOREIGN KEY ("transfer_id", "user_id", "currency_code") REFERENCES "transfers"("id", "user_id", "currency_code") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_reversal_id_user_id_fkey" FOREIGN KEY ("reversal_id", "user_id") REFERENCES "reversals"("id", "user_id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "categories" ADD CONSTRAINT "categories_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "hidden_categories" ADD CONSTRAINT "hidden_categories_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "hidden_categories" ADD CONSTRAINT "hidden_categories_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_account_id_user_id_currency_code_fkey" FOREIGN KEY ("account_id", "user_id", "currency_code") REFERENCES "accounts"("id", "user_id", "currency_code") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_category_id_type_fkey" FOREIGN KEY ("category_id", "type") REFERENCES "categories"("id", "type") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_from_account_id_user_id_currency_code_fkey" FOREIGN KEY ("from_account_id", "user_id", "currency_code") REFERENCES "accounts"("id", "user_id", "currency_code") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_to_account_id_user_id_currency_code_fkey" FOREIGN KEY ("to_account_id", "user_id", "currency_code") REFERENCES "accounts"("id", "user_id", "currency_code") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "reversals" ADD CONSTRAINT "reversals_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "reversals" ADD CONSTRAINT "reversals_transaction_id_user_id_fkey" FOREIGN KEY ("transaction_id", "user_id") REFERENCES "transactions"("id", "user_id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "reversals" ADD CONSTRAINT "reversals_transfer_id_user_id_fkey" FOREIGN KEY ("transfer_id", "user_id") REFERENCES "transfers"("id", "user_id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "idempotency_keys" ADD CONSTRAINT "idempotency_keys_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- ===========================================================================
-- SQL manual (amandemen DEC-046): konstruksi yang tidak dinyatakan di Prisma schema.
-- Sumber: docs/04-database/schema-constraint-catalog.md. Jangan hapus saat membuat migration baru.
-- ===========================================================================

-- users (P-03, P-06, DEC-037)
ALTER TABLE "users"
    ADD CONSTRAINT "users_email_normalized_check" CHECK ("email" = lower(btrim("email"))),
    ADD CONSTRAINT "users_display_name_not_blank_check" CHECK (btrim("display_name") <> ''),
    ADD CONSTRAINT "users_timezone_check" CHECK ("timezone" IN ('Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura'));

-- sessions (P-07)
ALTER TABLE "sessions"
    ADD CONSTRAINT "sessions_idle_within_absolute_check" CHECK ("idle_expires_at" <= "absolute_expires_at");

-- accounts (P-02, P-03, P-08, DEC-011)
ALTER TABLE "accounts"
    ADD CONSTRAINT "accounts_currency_code_format_check" CHECK ("currency_code" ~ '^[A-Z]{3}$'),
    ADD CONSTRAINT "accounts_balance_non_negative_check" CHECK ("balance" >= 0),
    ADD CONSTRAINT "accounts_deleted_requires_zero_balance_check" CHECK ("deleted_at" IS NULL OR "balance" = 0),
    ADD CONSTRAINT "accounts_name_not_blank_check" CHECK (btrim("name") <> '');

-- categories (P-03, P-10, DEC-040)
ALTER TABLE "categories"
    ADD CONSTRAINT "categories_system_key_iff_system_check" CHECK (("user_id" IS NULL) = ("system_key" IS NOT NULL)),
    ADD CONSTRAINT "categories_system_not_deleted_check" CHECK ("user_id" IS NOT NULL OR "deleted_at" IS NULL),
    ADD CONSTRAINT "categories_name_not_blank_check" CHECK (btrim("name") <> '');

-- Keunikan nama kategori tanpa membedakan huruf besar-kecil (P-11)
CREATE UNIQUE INDEX "categories_user_type_name_unique"
    ON "categories" ("user_id", "type", lower("name"))
    WHERE "user_id" IS NOT NULL AND "deleted_at" IS NULL;
CREATE UNIQUE INDEX "categories_system_type_name_unique"
    ON "categories" ("type", lower("name"))
    WHERE "user_id" IS NULL;

-- transactions (P-02, DEC-010)
ALTER TABLE "transactions"
    ADD CONSTRAINT "transactions_currency_code_format_check" CHECK ("currency_code" ~ '^[A-Z]{3}$'),
    ADD CONSTRAINT "transactions_amount_positive_check" CHECK ("amount" > 0);

-- transfers (P-02, DEC-010)
ALTER TABLE "transfers"
    ADD CONSTRAINT "transfers_currency_code_format_check" CHECK ("currency_code" ~ '^[A-Z]{3}$'),
    ADD CONSTRAINT "transfers_amount_positive_check" CHECK ("amount" > 0),
    ADD CONSTRAINT "transfers_distinct_accounts_check" CHECK ("from_account_id" <> "to_account_id");

-- reversals (P-03, DEC-043, DEC-045)
ALTER TABLE "reversals"
    ADD CONSTRAINT "reversals_single_source_check" CHECK (num_nonnulls("transaction_id", "transfer_id") = 1),
    ADD CONSTRAINT "reversals_reason_not_blank_check" CHECK (btrim("reason") <> '');

-- ledger_entries (P-02, DEC-010, DEC-043)
ALTER TABLE "ledger_entries"
    ADD CONSTRAINT "ledger_entries_currency_code_format_check" CHECK ("currency_code" ~ '^[A-Z]{3}$'),
    ADD CONSTRAINT "ledger_entries_amount_positive_check" CHECK ("amount" > 0),
    ADD CONSTRAINT "ledger_entries_type_source_check" CHECK (
        ("entry_type" = 'OPENING_BALANCE' AND "source_type" = 'ACCOUNT_OPENING' AND "direction" = 'CREDIT'
            AND "transaction_id" IS NULL AND "transfer_id" IS NULL AND "reversal_id" IS NULL)
        OR ("entry_type" = 'INCOME' AND "source_type" = 'TRANSACTION' AND "direction" = 'CREDIT'
            AND "transaction_id" IS NOT NULL AND "transfer_id" IS NULL AND "reversal_id" IS NULL)
        OR ("entry_type" = 'EXPENSE' AND "source_type" = 'TRANSACTION' AND "direction" = 'DEBIT'
            AND "transaction_id" IS NOT NULL AND "transfer_id" IS NULL AND "reversal_id" IS NULL)
        OR ("entry_type" = 'TRANSFER_OUT' AND "source_type" = 'TRANSFER' AND "direction" = 'DEBIT'
            AND "transaction_id" IS NULL AND "transfer_id" IS NOT NULL AND "reversal_id" IS NULL)
        OR ("entry_type" = 'TRANSFER_IN' AND "source_type" = 'TRANSFER' AND "direction" = 'CREDIT'
            AND "transaction_id" IS NULL AND "transfer_id" IS NOT NULL AND "reversal_id" IS NULL)
        OR ("entry_type" = 'REVERSAL' AND "source_type" = 'REVERSAL'
            AND "transaction_id" IS NULL AND "transfer_id" IS NULL AND "reversal_id" IS NOT NULL)
    );

-- Satu opening balance per rekening (P-14, DEC-026)
CREATE UNIQUE INDEX "ledger_entries_opening_balance_unique"
    ON "ledger_entries" ("account_id")
    WHERE "entry_type" = 'OPENING_BALANCE';

-- Ledger append-only (P-15)
CREATE FUNCTION "ledger_entries_reject_mutation"() RETURNS trigger
    LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'ledger_entries is append-only: % is not allowed', TG_OP
        USING ERRCODE = 'restrict_violation';
END;
$$;

CREATE TRIGGER "ledger_entries_append_only"
    BEFORE UPDATE OR DELETE ON "ledger_entries"
    FOR EACH ROW EXECUTE FUNCTION "ledger_entries_reject_mutation"();

-- idempotency_keys (P-16)
ALTER TABLE "idempotency_keys"
    ADD CONSTRAINT "idempotency_keys_key_length_check" CHECK (char_length("key") BETWEEN 1 AND 255);
