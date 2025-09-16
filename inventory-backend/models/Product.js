const db = require('../config/database');

class Product {
  // Get all products
  static async findAll() {
    const sql = `
      SELECT p.*, c.category_name, s.supplier_name 
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.category_id
      LEFT JOIN suppliers s ON p.supplier_id = s.supplier_id
    `;
    const [rows] = await db.promise().query(sql);
    return rows;
  }

  // Find product by ID
  static async findById(id) {
    const sql = `
      SELECT p.*, c.category_name, s.supplier_name 
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.category_id
      LEFT JOIN suppliers s ON p.supplier_id = s.supplier_id
      WHERE p.product_id = ?
    `;
    const [rows] = await db.promise().execute(sql, [id]);
    return rows[0];
  }

  // Create new product
  static async create(productData) {
    const { product_name, description, category_id, supplier_id, unit_price, reorder_level } = productData;
    const sql = `
      INSERT INTO products (product_name, description, category_id, supplier_id, unit_price, reorder_level)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    const [result] = await db.promise().execute(
      sql, [product_name, description, category_id, supplier_id, unit_price, reorder_level]
    );
    return result.insertId;
  }

  // Update product
  static async update(id, productData) {
    const { product_name, description, category_id, supplier_id, unit_price, reorder_level, discontinued } = productData;
    const sql = `
      UPDATE products 
      SET product_name = ?, description = ?, category_id = ?, supplier_id = ?, 
          unit_price = ?, reorder_level = ?, discontinued = ?, updated_at = CURRENT_TIMESTAMP
      WHERE product_id = ?
    `;
    const [result] = await db.promise().execute(
      sql, [product_name, description, category_id, supplier_id, unit_price, reorder_level, discontinued, id]
    );
    return result.affectedRows;
  }

  // Delete product
  static async delete(id) {
    const sql = 'DELETE FROM products WHERE product_id = ?';
    const [result] = await db.promise().execute(sql, [id]);
    return result.affectedRows;
  }
}

module.exports = Product;