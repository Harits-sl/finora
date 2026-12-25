// Konfigurasi server apps/web (IB-29). Dipakai next.config.ts (rewrites development) dan
// pemanggilan API dari server untuk proteksi halaman (DEC-052).
export const API_INTERNAL_URL = process.env.API_INTERNAL_URL ?? 'http://localhost:4000';
