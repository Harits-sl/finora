// Membaca email dari Mailpit (DEC-034) lewat API HTTP-nya.
const MAILPIT_URL = process.env.MAILPIT_URL || 'http://127.0.0.1:8025';

interface MailpitSearch {
  messages?: Array<{ ID: string }>;
}
interface MailpitMessage {
  Subject: string;
  Text: string;
}

/** Menunggu email pertama untuk `to`, lalu mengembalikan tautan yang cocok dengan `pattern`. */
export async function waitForLink(
  to: string,
  pattern: RegExp,
  timeoutMs = 15_000,
): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const search = (await (
      await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`)
    ).json()) as MailpitSearch;
    const id = search.messages?.[0]?.ID;
    if (id) {
      const message = (await (
        await fetch(`${MAILPIT_URL}/api/v1/message/${id}`)
      ).json()) as MailpitMessage;
      const link = message.Text.match(pattern)?.[0];
      if (!link) throw new Error(`Email "${message.Subject}" tidak berisi tautan ${pattern}`);
      return link;
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error(`Tidak ada email untuk ${to} dalam ${timeoutMs} ms`);
}
