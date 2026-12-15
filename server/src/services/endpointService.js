const { withTransaction } = require('../db/pool');
const { createEndpointRepository } = require('../repositories/endpointRepository');
const { formatEndpointLabel } = require('../import/endpointLabel');
const { onlyKeys, requiredText, optionalText } = require('./validate');

function createEndpointService({ pool }) {
  return {
    list: () => createEndpointRepository(pool).list(),
    async create(actor, body) {
      onlyKeys(body, ['provider', 'product', 'os', 'browser']);
      const endpoint = {
        provider: requiredText(body.provider, 'provider', { max: 60 }),
        product: optionalText(body.product, 'product', { max: 60 }),
        os: optionalText(body.os, 'os', { max: 60 }),
        browser: optionalText(body.browser, 'browser', { max: 60 }),
      };
      endpoint.label = formatEndpointLabel(endpoint);
      return withTransaction(pool, actor.id, (db) => createEndpointRepository(db).create(endpoint));
    },
  };
}

module.exports = { createEndpointService };
