import { isUUID } from 'class-validator';
import { ApiException } from '../errors/api.exception.js';

/** ID yang bukan UUID tidak mungkin ada; dijawab sama seperti resource yang tidak ditemukan. */
export function requireUuid(id: string, detail: string): string {
  if (!isUUID(id)) {
    throw new ApiException('NOT_FOUND', detail);
  }
  return id;
}
