-- Token verifikasi dan reset kini dikelola @nestjs/authentication (DEC-055).
-- Token lama tidak punya alamat tujuan maupun fingerprint, sehingga dibuang; pengguna meminta
-- tautan baru. Belum ada data produksi.
DELETE FROM "auth_tokens";

ALTER TABLE "auth_tokens"
    ADD COLUMN "email" TEXT NOT NULL,
    ADD COLUMN "fingerprint" TEXT,
    DROP COLUMN "used_at";
