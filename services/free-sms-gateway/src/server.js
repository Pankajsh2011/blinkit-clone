require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const { router: smsRoutes } = require('./routes/smsRoutes');
const { router: cashfreeRoutes } = require('./routes/cashfreeRoutes');

function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json());
  app.use(express.static(path.join(__dirname, '..', 'public')));
  app.use('/api', smsRoutes);
  app.use('/api', cashfreeRoutes);
  return app;
}

if (require.main === module) {
  const port = Number(process.env.PORT || 4000);
  const app = createApp();
  app.listen(port, () => {
    console.log(`Free SMS Gateway running at http://localhost:${port}`);
    console.log(`Active provider: ${(process.env.SMS_PROVIDER || 'mock').toLowerCase()}`);
  });
}

module.exports = { createApp };
