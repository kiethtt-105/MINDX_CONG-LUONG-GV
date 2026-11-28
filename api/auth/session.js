const { route } = require('../_lib/http');

module.exports = route(['GET'], async req => ({ expiresAt: req.session.exp }));
