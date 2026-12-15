const { withTransaction } = require('../db/pool');
const { createUserRepository } = require('../repositories/userRepository');
const { badRequest, notFound } = require('../middleware/errors');
const { onlyKeys, requiredText, optionalText, oneOf } = require('./validate');

function initialsOf(value) {
  const v = optionalText(value, 'initials', { max: 4 });
  if (v && !/^[A-Za-z]{1,4}$/.test(v)) throw badRequest('initials must be 1 to 4 letters');
  return v && v.toUpperCase();
}

function createUserService({ pool }) {
  const users = createUserRepository(pool);
  return {
    list: () => users.list(),
    signInList: async () => (await users.list({ activeOnly: true })).map(({ id, name, initials }) => ({ id, name, initials })),
    findById: (id) => users.findById(id),

    async create(actor, body) {
      onlyKeys(body, ['name', 'initials', 'email', 'role']);
      const user = {
        name: requiredText(body.name, 'name', { max: 100 }),
        initials: initialsOf(body.initials),
        email: optionalText(body.email, 'email', { max: 200 }),
        role: oneOf(body.role || 'tester', 'role', ['admin', 'tester']),
      };
      return withTransaction(pool, actor.id, (db) => createUserRepository(db).create(user));
    },

    async update(actor, id, body) {
      onlyKeys(body, ['name', 'initials', 'email', 'role', 'active']);
      const changes = {};
      if ('name' in body) changes.name = requiredText(body.name, 'name', { max: 100 });
      if ('initials' in body) changes.initials = initialsOf(body.initials);
      if ('email' in body) changes.email = optionalText(body.email, 'email', { max: 200 });
      if ('role' in body) changes.role = oneOf(body.role, 'role', ['admin', 'tester']);
      if ('active' in body) {
        if (typeof body.active !== 'boolean') throw badRequest('active must be true or false');
        changes.active = body.active;
      }
      if (id === actor.id && (changes.active === false || changes.role === 'tester')) {
        throw badRequest("You can't deactivate or demote yourself");
      }
      if (!Object.keys(changes).length) throw badRequest('Nothing to change');
      const updated = await withTransaction(pool, actor.id, (db) => createUserRepository(db).update(id, changes));
      if (!updated) throw notFound('Person not found');
      return updated;
    },
  };
}

module.exports = { createUserService };
