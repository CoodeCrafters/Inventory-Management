const mysql = require('mysql2');
require('dotenv').config();

const connection = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

// Convert callbacks to promises
connection.promise = () => {
  return {
    execute: (sql, params) => {
      return new Promise((resolve, reject) => {
        connection.execute(sql, params, (err, results) => {
          if (err) reject(err);
          else resolve(results);
        });
      });
    },
    query: (sql, params) => {
      return new Promise((resolve, reject) => {
        connection.query(sql, params, (err, results) => {
          if (err) reject(err);
          else resolve(results);
        });
      });
    }
  };
};

module.exports = connection;