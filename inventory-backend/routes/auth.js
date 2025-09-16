// routes/auth.js
const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { authenticateToken } = require('../middleware/auth');

router.post('/employee/login', authController.login);
router.post('/verify-2fa', authController.verify2FA);
router.post('/change-password', authenticateToken, authController.changePassword);

module.exports = router;