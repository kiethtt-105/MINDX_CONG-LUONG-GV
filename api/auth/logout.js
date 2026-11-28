const { route } = require('../_lib/http');
const session = require('../_lib/session');

// POST /api/auth/logout
module.exports = route(['POST'], async (req, res) => {
  session.end(req, res);
  return true;
}, { auth: false });
