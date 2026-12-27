import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { hashPassword } from '../../src/modules/authentication/password.js';
import { testConfig } from '../support/test-config.js';
import {
  resetRateLimits,
  startTestApp,
  type TestApp,
  type TestSession,
} from './support/auth-client.js';
import { checkInvariantsAfterEach } from './support/invariants.js';

// Endpoint Categories lewat HTTP nyata (api-endpoints.md, DEC-014, DEC-040, DEC-046) dengan
// PostgreSQL finora_test dan system categories hasil seed.

const PASSWORD = 'kata sandi yang panjang';

let testApp: TestApp;
let passwordHash: string;

beforeAll(async () => {
  testApp = await startTestApp(testConfig());
  passwordHash = await hashPassword(PASSWORD);
});

afterAll(() => testApp.close());
beforeEach(() => resetRateLimits(testApp.app));
const track = checkInvariantsAfterEach(() => testApp);

interface TestUser {
  id: string;
  session: TestSession;
}

interface Item {
  id: string;
  name: string;
  type: string;
  isSystem: boolean;
  isHidden: boolean;
  systemKey: string | null;
}

interface Body {
  data: Item & Item[];
  code?: string;
  errors?: Record<string, string[]>;
}

async function createUser(): Promise<TestUser> {
  const email = `cat-${randomUUID()}@example.test`;
  const user = await testApp.prisma.user.create({
    data: { email, displayName: 'Budi', passwordHash, emailVerifiedAt: new Date() },
  });
  track(user.id);
  return { id: user.id, session: await testApp.login(email, PASSWORD) };
}

async function call(
  user: TestUser | null,
  method: string,
  path: string,
  body?: unknown,
): Promise<{ status: number; body: Body }> {
  const response = await testApp.request(method, path, { session: user?.session, body });
  const text = await response.text();
  return { status: response.status, body: (text ? JSON.parse(text) : {}) as Body };
}

const create = (user: TestUser, name: string, type = 'EXPENSE') =>
  call(user, 'POST', '/categories', { name, type });

async function list(user: TestUser, query = ''): Promise<Item[]> {
  const response = await call(user, 'GET', `/categories${query}`);
  expect(response.status).toBe(200);
  return response.body.data;
}

async function systemCategory(systemKey: string): Promise<string> {
  const category = await testApp.prisma.category.findUniqueOrThrow({ where: { systemKey } });
  return category.id;
}

describe('GET /categories', () => {
  it('returns system categories plus only the caller’s own, filtered by type', async () => {
    const [user, other] = [await createUser(), await createUser()];
    await create(user, 'Kopi');
    await create(other, 'Rahasia');

    const items = await list(user, '?type=EXPENSE');

    expect(items.every((item) => item.type === 'EXPENSE')).toBe(true);
    expect(items.filter((item) => !item.isSystem).map((item) => item.name)).toEqual(['Kopi']);
    expect(items.filter((item) => item.isSystem)).toHaveLength(9);
    expect(await list(user)).toHaveLength(15);
  });

  it('rejects unknown filter values and requires a session', async () => {
    const user = await createUser();
    for (const query of ['?type=TRANSFER', '?includeHidden=yes']) {
      expect((await call(user, 'GET', `/categories${query}`)).status).toBe(400);
    }
    expect((await call(null, 'GET', '/categories')).status).toBe(401);
  });
});

describe('POST dan PATCH /categories', () => {
  it('creates a trimmed user category', async () => {
    const response = await create(await createUser(), '  Kopi  ');

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      name: 'Kopi',
      type: 'EXPENSE',
      isSystem: false,
      isHidden: false,
      systemKey: null,
    });
  });

  it('rejects a name already used by the user or by a system category of the same type', async () => {
    const user = await createUser();
    await create(user, 'Kopi');

    for (const name of ['KOPI', 'lainnya', 'Transportasi']) {
      const response = await create(user, name);
      expect(response.status).toBe(409);
      expect(response.body.code).toBe('CATEGORY_NAME_TAKEN');
    }
  });

  it('allows the same name for another type, another user, or as a wildcard look-alike', async () => {
    const user = await createUser();
    await create(user, 'Kopi');

    expect((await create(user, 'Kopi', 'INCOME')).status).toBe(201);
    expect((await create(await createUser(), 'Kopi')).status).toBe(201);
    expect((await create(user, 'Lainny_')).status).toBe(201);
    expect((await create(user, '%')).status).toBe(201);
  });

  it('lets only one of two concurrent creations with the same name succeed', async () => {
    const user = await createUser();

    const responses = await Promise.all([create(user, 'Kopi'), create(user, 'kopi')]);

    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
  });

  it('renames, keeps the type, and rejects a taken name', async () => {
    const user = await createUser();
    const { id } = (await create(user, 'Kopi')).body.data;
    await create(user, 'Teh');

    const renamed = await call(user, 'PATCH', `/categories/${id}`, { name: 'KOPI' });
    expect(renamed.status).toBe(200);
    expect(renamed.body.data).toMatchObject({ name: 'KOPI', type: 'EXPENSE' });

    for (const name of ['teh', 'Belanja']) {
      expect((await call(user, 'PATCH', `/categories/${id}`, { name })).status).toBe(409);
    }
    expect((await call(user, 'PATCH', `/categories/${id}`, {})).body.data.name).toBe('KOPI');
  });

  it.each([{ name: null }, { name: '   ' }, { name: 'a\tb' }, { type: 'INCOME' }])(
    'rejects PATCH %o',
    async (payload) => {
      const user = await createUser();
      const { id } = (await create(user, 'Kopi')).body.data;

      const response = await call(user, 'PATCH', `/categories/${id}`, payload);

      expect(response.status).toBe(400);
      expect(response.body.errors).toHaveProperty(Object.keys(payload));
    },
  );
});

it.each(['Kopi ☕', 'Keluarga 👨‍👩‍👧', 'Lainnya\u200B', '\u200B'])(
  'rejects the name %j',
  async (name) => {
    const response = await create(await createUser(), name);

    expect(response.status).toBe(400);
    expect(response.body.errors).toHaveProperty('name');
  },
);

describe('DELETE /categories/{id}', () => {
  it('soft deletes, removes it from the list, and frees the name', async () => {
    const user = await createUser();
    const { id } = (await create(user, 'Kopi')).body.data;

    expect((await call(user, 'DELETE', `/categories/${id}`)).status).toBe(204);

    const row = await testApp.prisma.category.findUniqueOrThrow({ where: { id } });
    expect(row.deletedAt).not.toBeNull();
    expect((await list(user, '?includeHidden=true')).map((item) => item.id)).not.toContain(id);
    expect((await call(user, 'DELETE', `/categories/${id}`)).status).toBe(404);
    expect((await create(user, 'Kopi')).status).toBe(201);
  });

  it('answers 404 for another user’s category, system categories, and non-UUID ids', async () => {
    const [user, other] = [await createUser(), await createUser()];
    const theirs = (await create(other, 'Kopi')).body.data.id;

    for (const id of [theirs, await systemCategory('SALARY'), 'bukan-uuid', randomUUID()]) {
      expect((await call(user, 'DELETE', `/categories/${id}`)).status).toBe(404);
      expect((await call(user, 'PATCH', `/categories/${id}`, { name: 'X' })).status).toBe(404);
    }
    expect(await list(other)).toHaveLength(15);
  });
});

describe('PUT dan DELETE /categories/{id}/hidden', () => {
  it('hides and restores a system category for the caller only, idempotently', async () => {
    const [user, other] = [await createUser(), await createUser()];
    const id = await systemCategory('TRANSPORTATION');

    for (let i = 0; i < 2; i++) {
      expect((await call(user, 'PUT', `/categories/${id}/hidden`)).status).toBe(204);
    }
    expect((await list(user)).map((item) => item.id)).not.toContain(id);
    expect(await list(user, '?includeHidden=true')).toContainEqual(
      expect.objectContaining({ id, isHidden: true }),
    );
    expect(await list(other)).toContainEqual(expect.objectContaining({ id, isHidden: false }));

    for (let i = 0; i < 2; i++) {
      expect((await call(user, 'DELETE', `/categories/${id}/hidden`)).status).toBe(204);
    }
    expect(await list(user)).toContainEqual(expect.objectContaining({ id, isHidden: false }));
  });

  it.each(['OTHER_INCOME', 'OTHER_EXPENSE'])('never hides %s', async (systemKey) => {
    const user = await createUser();

    const response = await call(
      user,
      'PUT',
      `/categories/${await systemCategory(systemKey)}/hidden`,
    );

    expect(response.status).toBe(422);
    expect(response.body.code).toBe('CATEGORY_NOT_HIDEABLE');
    expect(await testApp.prisma.hiddenCategory.count({ where: { userId: user.id } })).toBe(0);
  });

  it('answers 404 for user categories, own or not', async () => {
    const [user, other] = [await createUser(), await createUser()];
    for (const owner of [user, other]) {
      const { id } = (await create(owner, 'Kopi')).body.data;
      expect((await call(user, 'PUT', `/categories/${id}/hidden`)).status).toBe(404);
      expect((await call(user, 'DELETE', `/categories/${id}/hidden`)).status).toBe(404);
    }
  });
});

describe('category icon (DEC-054)', () => {
  it('stores, changes, and clears an icon from the offered list', async () => {
    const user = await createUser();
    const send = async (method: string, path: string, body: unknown) => {
      const response = await testApp.request(method, path, { session: user.session, body });
      const json = (await response.json()) as { data?: { id: string; icon: string | null } };
      return { status: response.status, data: json.data };
    };

    const made = await send('POST', '/categories', {
      name: 'Kopi',
      type: 'EXPENSE',
      icon: 'coffee',
    });
    expect(made).toMatchObject({ status: 201, data: { icon: 'coffee' } });
    const path = `/categories/${made.data?.id}`;
    expect((await send('PATCH', path, { name: 'Teh' })).data?.icon).toBe('coffee');
    expect((await send('PATCH', path, { icon: 'gift' })).data?.icon).toBe('gift');
    expect((await send('PATCH', path, { icon: null })).data?.icon).toBeNull();
    expect((await send('PATCH', path, { icon: 'skull' })).status).toBe(400);
  });
});
