const { createDataAccess } = require('../../src/dal');
const { createBusiness } = require('../../src/business');

// The business layer over a test database (no Redis), for tests that skip HTTP.
const businessFor = (pool) => createBusiness(createDataAccess({ pool }));

module.exports = { businessFor };
