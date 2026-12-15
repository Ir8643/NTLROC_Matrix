const { createDataAccess } = require('./dal');
const { createBusiness } = require('./business');
const { createService } = require('./service/app');

// Composition root. The tiers are wired bottom-up, and each one only sees the one below:
//   service (HTTP)  ->  business (rules)  ->  data access (Postgres + Redis)
// Pool and Redis are passed in so tests can supply their own.
function createApp({ pool, redis }) {
  const dal = createDataAccess({ pool, redis });
  const business = createBusiness(dal);
  return createService(business);
}

module.exports = { createApp };
