import { TEST_MAILPIT_URL } from '../../support/test-config.js';

export interface CapturedEmail {
  Subject: string;
  Text: string;
  HTML: string;
  From: { Address: string; Name: string };
  To: { Address: string; Name: string }[];
}

interface SearchResult {
  messages: { ID: string }[];
}

/** Menunggu email untuk penerima tertentu tertangkap Mailpit, lalu mengembalikan isinya. */
export async function waitForEmail(recipient: string, timeoutMs = 5000): Promise<CapturedEmail> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const search = await fetch(
      `${TEST_MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${recipient}"`)}`,
    );
    const result = (await search.json()) as SearchResult;
    const first = result.messages[0];
    if (first) {
      const message = await fetch(`${TEST_MAILPIT_URL}/api/v1/message/${first.ID}`);
      return (await message.json()) as CapturedEmail;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`No email captured for ${recipient}`);
}

/** Jumlah email yang tertangkap untuk penerima tertentu. */
export async function countEmails(recipient: string): Promise<number> {
  const search = await fetch(
    `${TEST_MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${recipient}"`)}`,
  );
  return ((await search.json()) as SearchResult).messages.length;
}
