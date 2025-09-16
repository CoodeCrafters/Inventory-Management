require('dotenv').config();
const mysql = require('mysql2');

// Create a connection pool
const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || 'root',
  database: process.env.DB_NAME || 'inventory_management_db',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

// Create a promise wrapper
const promisePool = pool.promise();

// Test the connection
pool.getConnection((err, connection) => {
  if (err) {
    console.error('Database connection failed:', err.message);
    process.exit(1); // stop app if DB fails
  } else {
    console.log('Connected to MariaDB database successfully!');
    connection.release();
  }
});

module.exports = promisePool;
