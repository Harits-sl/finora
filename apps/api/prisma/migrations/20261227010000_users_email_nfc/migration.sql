-- Email disimpan dalam bentuk Unicode NFC (DEC-055). Gagal bila dua akun hanya berbeda bentuk
-- Unicode; itu harus diselesaikan manual, bukan digabung diam-diam.
UPDATE "users"
SET "email" = lower(normalize("email", NFC))
WHERE "email" <> lower(normalize("email", NFC));
