const dotenv = require('dotenv');
dotenv.config();

const nodeEnv = process.env.NODE_ENV || 'development';

module.exports = {
  port: Number(process.env.PORT || 5000),
  nodeEnv,
  mongodbUri:
    process.env.MONGODB_URI ||
    process.env.MONGODB_URL ||
    (nodeEnv === 'production' ? '' : 'mongodb://127.0.0.1:27017/sports_valley_attendance'),
  jwtSecret: process.env.JWT_SECRET || (nodeEnv === 'production' ? '' : 'dev_secret_change_me'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
  timezone: process.env.TIMEZONE || 'Asia/Kolkata',
  shopOpenHour: Number(process.env.SHOP_OPEN_HOUR || 7),
  shopCloseHour: Number(process.env.SHOP_CLOSE_HOUR || 23),
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  seedAdminCode: process.env.SEED_ADMIN_CODE || 'ADMIN001',
  seedAdminPassword: process.env.SEED_ADMIN_PASSWORD || 'Admin@123',
};
