const mongoose = require('mongoose');
const config = require('./config');
const app = require('./app');

async function start() {
  try {
    await mongoose.connect(config.mongodbUri);
    console.log(`Connected to MongoDB: ${config.mongodbUri}`);
    app.listen(config.port, () => {
      console.log(`Sports Valley API running on http://localhost:${config.port}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

start();
