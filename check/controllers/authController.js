const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/database');
const { sendEmail } = require('../utils/emailService');

// Employee Login
exports.login = async (req, res) => {
  try {
    const { username, password } = req.body;

    // Find employee
    const [employees] = await db.execute(
      'SELECT * FROM employees WHERE username = ? AND status = "active"',
      [username]
    );

    if (employees.length === 0) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials'
      });
    }

    const employee = employees[0];

    // Verify password
    const isValidPassword = await bcrypt.compare(password, employee.password);
    if (!isValidPassword) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials'
      });
    }

    // Generate JWT token
    const token = jwt.sign(
      { 
        id: employee.id, 
        username: employee.username,
        role: employee.role 
      },
      process.env.JWT_SECRET,
      { expiresIn: '8h' }
    );

    // Generate verification code
    const verificationCode = Math.floor(100000 + Math.random() * 900000).toString();

    // Send verification email
    try {
      await sendEmail(
        employee.email,
        'Login Verification Code',
        `Your verification code is: ${verificationCode}`
      );
    } catch (emailError) {
      console.error('Email sending failed:', emailError);
    }

    res.json({
      success: true,
      message: 'Login successful',
      token,
      employee: {
        id: employee.id,
        username: employee.username,
        name: employee.name,
        email: employee.email,
        role: employee.role
      },
      verificationCode // In production, store this securely and verify separately
    });

  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Verify 2FA Code
exports.verify2FA = async (req, res) => {
  try {
    const { employeeId, code } = req.body;
    
    // In a real implementation, you would verify against a stored code
    // For demo purposes, we'll assume any 6-digit code is valid
    if (code && code.length === 6) {
      res.json({
        success: true,
        message: 'Verification successful'
      });
    } else {
      res.status(400).json({
        success: false,
        message: 'Invalid verification code'
      });
    }
  } catch (error) {
    console.error('2FA verification error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Change Password
exports.changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const employeeId = req.user.id;

    // Verify current password
    const [employees] = await db.execute(
      'SELECT password FROM employees WHERE id = ?',
      [employeeId]
    );

    if (employees.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Employee not found'
      });
    }

    const isValid = await bcrypt.compare(currentPassword, employees[0].password);
    if (!isValid) {
      return res.status(400).json({
        success: false,
        message: 'Current password is incorrect'
      });
    }

    // Hash new password
    const hashedPassword = await bcrypt.hash(newPassword, 12);

    // Update password
    await db.execute(
      'UPDATE employees SET password = ? WHERE id = ?',
      [hashedPassword, employeeId]
    );

    res.json({
      success: true,
      message: 'Password updated successfully'
    });

  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};