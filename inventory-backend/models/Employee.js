const db = require('../config/database');

class Employee {
  static async findByUsername(username) {
    const [rows] = await db.execute(
      'SELECT * FROM employees WHERE username = ? AND status = "active"',
      [username]
    );
    return rows[0];
  }

  static async findById(id) {
    const [rows] = await db.execute(
      'SELECT id, username, name, email, phone, role FROM employees WHERE id = ? AND status = "active"',
      [id]
    );
    return rows[0];
  }

  static async create(employeeData) {
    const { username, password, name, email, phone, role } = employeeData;
    const [result] = await db.execute(
      'INSERT INTO employees (username, password, name, email, phone, role) VALUES (?, ?, ?, ?, ?, ?)',
      [username, password, name, email, phone, role]
    );
    return result.insertId;
  }

  static async getAll() {
    const [rows] = await db.execute(
      'SELECT id, username, name, email, phone, role, status, created_at FROM employees'
    );
    return rows;
  }
}

module.exports = Employee;