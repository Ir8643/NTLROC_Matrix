const { requireAdmin } = require('./permissions');
const { formatEndpointLabel } = require('./domain/endpointLabel');
const { onlyKeys, requiredText, optionalText } = require('./validate');

// VRS clients: provider + product + OS + browser, with one canonical label.
function createEndpointManager(dal) {
  return {
    list: () => dal.endpoints.list(),
    async create(actor, body) {
      requireAdmin(actor);
      onlyKeys(body, ['provider', 'product', 'os', 'browser']);
      const endpoint = {
        provider: requiredText(body.provider, 'provider', { max: 60 }),
        product: optionalText(body.product, 'product', { max: 60 }),
        os: optionalText(body.os, 'os', { max: 60 }),
        browser: optionalText(body.browser, 'browser', { max: 60 }),
      };
      endpoint.label = formatEndpointLabel(endpoint);
      return dal.transaction(actor.id, (tx) => tx.endpoints.create(endpoint));
    },
  };
}

module.exports = { createEndpointManager };
