// Library memberi ID berupa SHA-256 base64url dari token; database menyimpannya sebagai hex
// (IB-02), format yang sama dengan `hashToken`.

export function toStoredHash(libraryId: string): string {
  return Buffer.from(libraryId, 'base64url').toString('hex');
}

export function toLibraryId(storedHash: string): string {
  return Buffer.from(storedHash, 'hex').toString('base64url');
}
