import { Transform } from 'class-transformer';

/**
 * UUID dari database selalu huruf kecil; input huruf besar disamakan agar perbandingan string di
 * service tidak menganggapnya resource lain.
 */
export function LowerCaseUuid(): PropertyDecorator {
  return Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.toLowerCase() : value,
  );
}
