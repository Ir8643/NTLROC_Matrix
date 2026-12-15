const { freshDatabase } = require('../helpers/db');
const { businessFor } = require('../helpers/business');

// The business layer on its own, without HTTP: rules hold no matter who calls them.
let pool;
let business;
beforeAll(async () => { pool = await freshDatabase(); business = businessFor(pool); });
afterAll(async () => { await pool.end(); });

describe('people', () => {
  test('ensure adds the first admin, then promotes instead of duplicating', async () => {
    const first = await business.users.ensure({ name: 'Enzo R', initials: 'ir', admin: false });
    expect(first).toMatchObject({ created: true, user: { name: 'Enzo R', initials: 'IR', role: 'tester' } });

    const again = await business.users.ensure({ name: 'Enzo R', admin: true });
    expect(again).toMatchObject({ created: false, user: { id: first.user.id, initials: 'IR', role: 'admin' } });
  });

  test('only admins add people, whatever the caller', async () => {
    const { user: tester } = await business.users.ensure({ name: 'Tony E', initials: 'TE' });
    await expect(business.users.create(tester, { name: 'Someone' })).rejects.toMatchObject({ code: 'forbidden' });
    await expect(business.users.create(null, { name: 'Someone' })).rejects.toMatchObject({ code: 'unauthenticated' });
  });

  test('database rule violations come back as business errors, not SQL errors', async () => {
    const { user: admin } = await business.users.ensure({ name: 'Admin', admin: true });
    await expect(business.users.create(admin, { name: 'Clash', initials: 'TE' })).rejects.toMatchObject({ code: 'conflict' });
  });
});
