function apiKeyAuth(req, res, next) {
  const configuredKey = (process.env.API_KEY || '').trim();
  if (!configuredKey) return next();

  const providedKey = req.headers['x-api-key'];
  if (providedKey !== configuredKey) {
    return res.status(401).json({
      success: false,
      error: 'Unauthorized: invalid or missing x-api-key header',
    });
  }
  return next();
}

module.exports = { apiKeyAuth };
