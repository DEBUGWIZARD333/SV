const mongoose = require('mongoose');
const config = require('./config');
const app = require('./app');

async function start() {
  try {
    if (config.nodeEnv === 'production' && !config.mongodbUri) {
      throw new Error('MONGODB_URI must be set in production.');
    }
    if (config.nodeEnv === 'production' && !config.jwtSecret) {
      throw new Error('JWT_SECRET must be set in production.');
    }

    await mongoose.connect(config.mongodbUri);
    console.log('Connected to MongoDB.');
    app.listen(config.port, () => {
      console.log(`Sports Valley API running on http://localhost:${config.port}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

start();
