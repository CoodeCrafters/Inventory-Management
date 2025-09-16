const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/database');
const { sendEmail } = require('../utils/emailService');

// Employee Login
exports.login = async (req, res) => {
  let connection;
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({
        success: false,
        message: 'Username and password are required'
      });
    }

    // Get a connection from the pool
    connection = await db.getConnection();

    // Find employee - FIXED: Use proper query execution
    const [rows] = await connection.execute(
      'SELECT * FROM employees WHERE username = ? AND status = "active"',
      [username]
    );

    if (rows.length === 0) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials'
      });
    }

    const employee = rows[0];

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
      process.env.JWT_SECRET || 'your-secret-key', // Fallback secret
      { expiresIn: '8h' }
    );

    // Generate verification code
    const verificationCode = Math.floor(100000 + Math.random() * 900000).toString();

    // Send verification email (optional)
    try {
      await sendEmail(
        employee.email,
        'Login Verification Code',
        `Your verification code is: ${verificationCode}`
      );
    } catch (emailError) {
      console.log('Email sending failed (might be misconfigured):', emailError.message);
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
      verificationCode
    });

  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  } finally {
    // Release the connection back to the pool
    if (connection) {
      connection.release();
    }
  }
};

// Verify 2FA Code
exports.verify2FA = async (req, res) => {
  try {
    const { employeeId, code } = req.body;
    
    if (!employeeId || !code) {
      return res.status(400).json({
        success: false,
        message: 'Employee ID and code are required'
      });
    }
    
    // For demo purposes, we'll assume any 6-digit code is valid
    if (code && code.length === 6 && /^\d+$/.test(code)) {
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
  let connection;
  try {
    const { currentPassword, newPassword } = req.body;
    const employeeId = req.user.id;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Current password and new password are required'
      });
    }

    // Get a connection
    connection = await db.getConnection();

    // Verify current password
    const [rows] = await connection.execute(
      'SELECT password FROM employees WHERE id = ?',
      [employeeId]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Employee not found'
      });
    }

    const isValid = await bcrypt.compare(currentPassword, rows[0].password);
    if (!isValid) {
      return res.status(400).json({
        success: false,
        message: 'Current password is incorrect'
      });
    }

    // Hash new password
    const hashedPassword = await bcrypt.hash(newPassword, 12);

    // Update password
    await connection.execute(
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
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

// Get current user profile
exports.getProfile = async (req, res) => {
  let connection;
  try {
    const employeeId = req.user.id;

    // Get a connection
    connection = await db.getConnection();

    const [rows] = await connection.execute(
      'SELECT id, username, name, email, phone, role, created_at FROM employees WHERE id = ?',
      [employeeId]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Employee not found'
      });
    }

    res.json({
      success: true,
      data: rows[0]
    });

  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};