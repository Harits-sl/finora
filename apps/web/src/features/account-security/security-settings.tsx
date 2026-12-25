'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useState } from 'react';
import { ChangePasswordForm } from './change-password-form';
import { SessionList } from './session-list';

/** Halaman keamanan akun (DEC-052): ganti password dan daftar session, milik Authentication. */
export function SecuritySettings({ email, timeZone }: { email: string; timeZone: string }) {
  // Ganti password mencabut session lain, sehingga daftar perlu dimuat ulang.
  const [sessionsReloadKey, setSessionsReloadKey] = useState(0);

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Ganti password</h2>
          </CardTitle>
          <CardDescription>
            Setelah password diganti, semua perangkat lain akan dikeluarkan. Perangkat ini tetap
            masuk.
          </CardDescription>
        </CardHeader>
        <CardContent className="max-w-md">
          <ChangePasswordForm
            email={email}
            onChanged={() => setSessionsReloadKey((key) => key + 1)}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Perangkat yang sedang masuk</h2>
          </CardTitle>
          <CardDescription>
            Keluarkan perangkat yang tidak Anda kenali. Untuk keluar dari perangkat ini, gunakan
            tombol Keluar di bagian atas.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <SessionList timeZone={timeZone} reloadKey={sessionsReloadKey} />
        </CardContent>
      </Card>
    </div>
  );
}
