const express = require('express');
const router = express.Router();
const db = require('../config/database');
const { authenticateToken } = require('../middleware/auth');

// Log attendance
router.post('/log', authenticateToken, async (req, res) => {
  try {
    const { employee_id, action } = req.body;

    if (!employee_id || !action) {
      return res.status(400).json({
        success: false,
        message: 'Employee ID and action are required'
      });
    }

    await db.execute(
      'INSERT INTO attendance_logs (employee_id, action) VALUES (?, ?)',
      [employee_id, action]
    );

    res.json({
      success: true,
      message: 'Attendance logged successfully'
    });

  } catch (error) {
    console.error('Attendance log error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
});

// Get attendance records
// In routes/attendance.js - update the GET endpoint
router.get('/', authenticateToken, async (req, res) => {
  try {
    const { date } = req.query;

    let query = `
      SELECT al.*, e.name as employee_name 
      FROM attendance_logs al 
      JOIN employees e ON al.employee_id = e.id 
      WHERE 1=1
    `;
    const params = [];

    if (date) {
      query += ' AND DATE(al.timestamp) = ?';
      params.push(date);
    }

    query += ' ORDER BY al.employee_id, al.timestamp';

    const [records] = await db.execute(query, params);

    // Group and pair login/logout records
    const pairedRecords = [];
    const employeeSessions = {};

    for (const record of records) {
      const empId = record.employee_id;
      
      if (record.action === 'login') {
        if (empId in employeeSessions) {
          // Already have an active session, close it abnormally
          pairedRecords.push({
            employee_id: empId,
            employee_name: record.employee_name,
            login_time: employeeSessions[empId].timestamp,
            logout_time: record.timestamp, // Use next login as implicit logout
            hours_worked: calculateHours(employeeSessions[empId].timestamp, record.timestamp)
          });
        }
        employeeSessions[empId] = record;
      } 
      else if (record.action === 'logout') {
        if (empId in employeeSessions) {
          // Pair with existing login
          pairedRecords.push({
            employee_id: empId,
            employee_name: record.employee_name,
            login_time: employeeSessions[empId].timestamp,
            logout_time: record.timestamp,
            hours_worked: calculateHours(employeeSessions[empId].timestamp, record.timestamp)
          });
          delete employeeSessions[empId];
        } else {
          // Orphaned logout
          pairedRecords.push({
            employee_id: empId,
            employee_name: record.employee_name,
            login_time: null,
            logout_time: record.timestamp,
            hours_worked: 'N/A'
          });
        }
      }
    }

    // Add any remaining active sessions
    for (const empId in employeeSessions) {
      pairedRecords.push({
        employee_id: empId,
        employee_name: employeeSessions[empId].employee_name,
        login_time: employeeSessions[empId].timestamp,
        logout_time: null,
        hours_worked: 'Still working'
      });
    }

    res.json({
      success: true,
      data: pairedRecords
    });

  } catch (error) {
    console.error('Get attendance error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
});

// Helper function to calculate hours
function calculateHours(loginTime, logoutTime) {
  if (!loginTime || !logoutTime) return 'N/A';
  
  const login = new Date(loginTime);
  const logout = new Date(logoutTime);
  const hours = (logout - login) / (1000 * 60 * 60);
  
  return hours.toFixed(2) + ' hours';
}

module.exports = router;