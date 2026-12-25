// Session pengguna di server Next.js (DEC-052): `GET /auth/me` ke API_INTERNAL_URL dengan
// meneruskan cookie browser. Sumber kebenaran session tetap API; fungsi ini gerbang tampilan.
import type { DataEnvelope, UserResponse } from '@finora/contracts';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { API_BASE_PATH, ApiUnavailableError, readResponse } from '../api';
import { API_INTERNAL_URL } from './config';

export const LOGIN_PATH = '/login';

/**
 * Mengembalikan user aktif atau redirect ke `/login` bila session tidak ada atau tidak valid.
 * Dipanggil di layout dan di setiap halaman terlindungi, karena layout tidak dirender ulang saat
 * navigasi di klien; `cache` membuatnya hanya satu request per render.
 */
export const getCurrentUser = cache(async (): Promise<UserResponse> => {
  const cookie = (await headers()).get('cookie');
  if (!cookie) {
    redirect(LOGIN_PATH);
  }

  let response: Response;
  try {
    response = await fetch(`${API_INTERNAL_URL}${API_BASE_PATH}/auth/me`, {
      headers: { Accept: 'application/json', Cookie: cookie },
      cache: 'no-store',
    });
  } catch (error) {
    throw new ApiUnavailableError('Tidak dapat menghubungi API', undefined, { cause: error });
  }
  if (response.status === 401) {
    redirect(LOGIN_PATH);
  }
  return (await readResponse<DataEnvelope<UserResponse>>(response)).data;
});
