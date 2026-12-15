const { validation, notFound } = require('../common/errors');
const { requireAdmin } = require('./permissions');
const { onlyKeys, requiredText, optionalText, oneOf } = require('./validate');

function initialsOf(value) {
  const v = optionalText(value, 'initials', { max: 4 });
  if (v && !/^[A-Za-z]{1,4}$/.test(v)) throw validation('initials must be 1 to 4 letters');
  return v && v.toUpperCase();
}

// People: who can sign in, their role, and the initials used in the VRS sheets.
function createUserManager(dal) {
  return {
    list: () => dal.users.list(),
    signInList: async () => (await dal.users.list({ activeOnly: true })).map(({ id, name, initials }) => ({ id, name, initials })),
    findById: (id) => dal.users.findById(id),

    // Command-line setup, before anyone can sign in: adds a person or promotes an existing one.
    async ensure({ name, initials, admin = false }) {
      const person = { name: requiredText(name, 'name', { max: 100 }), initials: initialsOf(initials), role: admin ? 'admin' : 'tester' };
      const existing = await dal.users.findByNameOrInitials(person.name, person.initials);
      if (!existing) return { created: true, user: await dal.transaction(null, (tx) => tx.users.create({ ...person, email: null })) };
      const changes = { name: person.name, role: person.role, active: true };
      if (person.initials) changes.initials = person.initials;
      return { created: false, user: await dal.transaction(null, (tx) => tx.users.update(existing.id, changes)) };
    },

    async create(actor, body) {
      requireAdmin(actor);
      onlyKeys(body, ['name', 'initials', 'email', 'role']);
      const user = {
        name: requiredText(body.name, 'name', { max: 100 }),
        initials: initialsOf(body.initials),
        email: optionalText(body.email, 'email', { max: 200 }),
        role: oneOf(body.role || 'tester', 'role', ['admin', 'tester']),
      };
      return dal.transaction(actor.id, (tx) => tx.users.create(user));
    },

    async update(actor, id, body) {
      requireAdmin(actor);
      onlyKeys(body, ['name', 'initials', 'email', 'role', 'active']);
      const changes = {};
      if ('name' in body) changes.name = requiredText(body.name, 'name', { max: 100 });
      if ('initials' in body) changes.initials = initialsOf(body.initials);
      if ('email' in body) changes.email = optionalText(body.email, 'email', { max: 200 });
      if ('role' in body) changes.role = oneOf(body.role, 'role', ['admin', 'tester']);
      if ('active' in body) {
        if (typeof body.active !== 'boolean') throw validation('active must be true or false');
        changes.active = body.active;
      }
      if (id === actor.id && (changes.active === false || changes.role === 'tester')) {
        throw validation("You can't deactivate or demote yourself");
      }
      if (!Object.keys(changes).length) throw validation('Nothing to change');
      const updated = await dal.transaction(actor.id, (tx) => tx.users.update(id, changes));
      if (!updated) throw notFound('Person not found');
      return updated;
    },
  };
}

module.exports = { createUserManager };
