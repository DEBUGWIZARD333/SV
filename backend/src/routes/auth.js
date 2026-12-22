const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const config = require('../config');
const User = require('../models/User');
const Session = require('../models/Session');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.post('/login', async (req, res) => {
  try {
    const employeeCode = String(req.body.employeeCode || '').trim().toUpperCase();
    const password = String(req.body.password || '');

    if (!employeeCode || !password) {
      return res.status(400).json({ error: 'Employee ID and password are required.' });
    }

    const user = await User.findOne({ employeeCode });
    if (!user) {
      return res.status(401).json({ error: 'Invalid Employee ID or password.' });
    }
    if (!user.isActive) {
      return res.status(403).json({ error: 'Account is deactivated. Contact the Super Admin.' });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid Employee ID or password.' });
    }

    const tokenId = crypto.randomUUID();
    const expiresInMs = 12 * 60 * 60 * 1000;
    const expiresAt = new Date(Date.now() + expiresInMs);

    await Session.create({
      userId: user._id,
      tokenId,
      expiresAt,
    });

    const token = jwt.sign(
      { sub: user._id.toString(), role: user.role, jti: tokenId },
      config.jwtSecret,
      { expiresIn: config.jwtExpiresIn }
    );

    return res.json({
      token,
      expiresAt,
      user: user.toSafeJSON(),
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Server error during login.' });
  }
});

router.post('/logout', requireAuth, async (req, res) => {
  try {
    await Session.updateOne({ _id: req.session._id }, { revokedAt: new Date() });
    return res.json({ message: 'Logged out successfully.' });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to logout.' });
  }
});

router.get('/me', requireAuth, (req, res) => {
  return res.json({ user: req.user.toSafeJSON() });
});

module.exports = router;
