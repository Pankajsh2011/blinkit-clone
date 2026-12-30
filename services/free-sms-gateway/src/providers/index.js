const mockProvider = require('./mockProvider');
const androidGatewayProvider = require('./androidGatewayProvider');
const textbeltProvider = require('./textbeltProvider');
const opensmsProvider = require('./opensmsProvider');

const PROVIDERS = {
  mock: mockProvider,
  'android-gateway': androidGatewayProvider,
  textbelt: textbeltProvider,
  opensms: opensmsProvider,
};

function getProvider(overrideName) {
  const name = (overrideName || process.env.SMS_PROVIDER || 'mock').toLowerCase();
  const provider = PROVIDERS[name];
  if (!provider) {
    throw new Error(
      `Unsupported SMS_PROVIDER "${name}". Valid options: ${Object.keys(PROVIDERS).join(', ')}`
    );
  }
  return { name, provider };
}

module.exports = { getProvider, availableProviders: Object.keys(PROVIDERS) };
