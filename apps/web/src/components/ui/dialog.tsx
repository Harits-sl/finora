'use client';

import { cn } from 'cn';
import { X } from 'lucide-react';
import { Dialog as Primitive } from 'radix-ui';
import type { ReactNode } from 'react';
import { Button } from './button';

/** Dialog modal; dirender hanya saat terbuka. `side="left"` dipakai sebagai drawer navigasi. */
export function Dialog({
  title,
  description,
  side = 'center',
  onClose,
  children,
}: {
  title: string;
  description?: string;
  side?: 'center' | 'left';
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Primitive.Root open onOpenChange={(open) => !open && onClose()}>
      <Primitive.Portal>
        <Primitive.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Primitive.Content
          {...(description ? {} : { 'aria-describedby': undefined })}
          className={cn(
            'fixed z-50 flex flex-col gap-4 overflow-y-auto border border-border bg-card p-6 text-card-foreground shadow-md',
            side === 'center'
              ? 'top-1/2 left-1/2 max-h-[90dvh] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl'
              : 'inset-y-0 left-0 w-72 max-w-[85%]',
          )}
        >
          <div className="flex items-start justify-between gap-4">
            <Primitive.Title className="text-lg font-semibold">{title}</Primitive.Title>
            <Primitive.Close asChild>
              <Button variant="ghost" size="icon" aria-label="Tutup dialog">
                <X aria-hidden="true" />
              </Button>
            </Primitive.Close>
          </div>
          {description && (
            <Primitive.Description className="text-sm text-muted-foreground">
              {description}
            </Primitive.Description>
          )}
          {children}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
