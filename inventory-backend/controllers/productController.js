const db = require('../config/database');

// Get all products
exports.getAllProducts = async (req, res) => {
  try {
    const { category, search, page = 1, limit = 50, lowStock } = req.query;
    const offset = (page - 1) * limit;

    let query = `
      SELECT p.*, c.name as category_name 
      FROM products p 
      LEFT JOIN categories c ON p.category_id = c.id 
      WHERE 1=1
    `;
    const params = [];

    if (category) {
      query += ' AND p.category_id = ?';
      params.push(category);
    }

    if (search) {
      query += ' AND (p.name LIKE ? OR p.barcode LIKE ? OR p.description LIKE ?)';
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }

    if (lowStock === 'true') {
      query += ' AND p.stock <= p.min_stock_level';
    }

    query += ' ORDER BY p.name LIMIT ? OFFSET ?';
    params.push(parseInt(limit), parseInt(offset));

    const [products] = await db.execute(query, params);

    // Get total count
    let countQuery = 'SELECT COUNT(*) as total FROM products p WHERE 1=1';
    const countParams = [];

    if (category) {
      countQuery += ' AND p.category_id = ?';
      countParams.push(category);
    }

    if (search) {
      countQuery += ' AND (p.name LIKE ? OR p.barcode LIKE ? OR p.description LIKE ?)';
      countParams.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }

    if (lowStock === 'true') {
      countQuery += ' AND p.stock <= p.min_stock_level';
    }

    const [countResult] = await db.execute(countQuery, countParams);
    const total = countResult[0].total;

    res.json({
      success: true,
      data: products,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('Get products error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Get product by ID
exports.getProductById = async (req, res) => {
  try {
    const { id } = req.params;

    const [products] = await db.execute(
      `SELECT p.*, c.name as category_name 
       FROM products p 
       LEFT JOIN categories c ON p.category_id = c.id 
       WHERE p.id = ?`,
      [id]
    );

    if (products.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }

    res.json({
      success: true,
      data: products[0]
    });
  } catch (error) {
    console.error('Get product error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Add this method to your controller
exports.getProductByBarcode = async (req, res) => {
  try {
    const { barcode } = req.params;

    const [products] = await db.execute(
      `SELECT p.*, c.name as category_name 
       FROM products p 
       LEFT JOIN categories c ON p.category_id = c.id 
       WHERE p.barcode = ?`,
      [barcode]
    );

    if (products.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }

    res.json({
      success: true,
      data: products[0]
    });
  } catch (error) {
    console.error('Get product by barcode error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Create product
exports.createProduct = async (req, res) => {
  try {
    const {
      name,
      barcode,
      description,
      price,
      cost_price,
      stock,
      min_stock_level,
      category_id,
      supplier_id
    } = req.body;

    if (!name || !barcode || !price) {
      return res.status(400).json({
        success: false,
        message: 'Name, barcode, and price are required'
      });
    }

    // Check if barcode already exists
    const [existing] = await db.execute(
      'SELECT id FROM products WHERE barcode = ?',
      [barcode]
    );

    if (existing.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Barcode already exists'
      });
    }

    const [result] = await db.execute(
      `INSERT INTO products 
       (name, barcode, description, price, cost_price, stock, min_stock_level, category_id, supplier_id) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [name, barcode, description, price, cost_price, stock || 0, min_stock_level || 5, category_id, supplier_id]
    );

    res.status(201).json({
      success: true,
      message: 'Product created successfully',
      data: { id: result.insertId }
    });
  } catch (error) {
    console.error('Create product error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Update product
exports.updateProduct = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      name,
      description,
      price,
      cost_price,
      min_stock_level,
      category_id,
      supplier_id
    } = req.body;

    if (!name || !price) {
      return res.status(400).json({
        success: false,
        message: 'Name and price are required'
      });
    }

    await db.execute(
      `UPDATE products 
       SET name = ?, description = ?, price = ?, cost_price = ?, 
           min_stock_level = ?, category_id = ?, supplier_id = ? 
       WHERE id = ?`,
      [name, description, price, cost_price, min_stock_level, category_id, supplier_id, id]
    );

    res.json({
      success: true,
      message: 'Product updated successfully'
    });
  } catch (error) {
    console.error('Update product error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Update product stock
exports.updateStock = async (req, res) => {
  try {
    const { id } = req.params;
    const { quantity, type, notes } = req.body;

    if (!quantity || !type) {
      return res.status(400).json({
        success: false,
        message: 'Quantity and type are required'
      });
    }

    // Get current stock
    const [products] = await db.execute(
      'SELECT stock FROM products WHERE id = ?',
      [id]
    );

    if (products.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }

    const currentStock = products[0].stock;
    let newStock = currentStock;

    if (type === 'increment') {
      newStock = currentStock + quantity;
    } else if (type === 'decrement') {
      newStock = currentStock - quantity;
      if (newStock < 0) {
        return res.status(400).json({
          success: false,
          message: 'Insufficient stock'
        });
      }
    } else if (type === 'set') {
      newStock = quantity;
    } else {
      return res.status(400).json({
        success: false,
        message: 'Invalid type. Use "increment", "decrement", or "set"'
      });
    }

    // Update stock
    await db.execute(
      'UPDATE products SET stock = ? WHERE id = ?',
      [newStock, id]
    );

    // Record inventory transaction
    await db.execute(
      `INSERT INTO inventory_transactions 
       (product_id, change_type, quantity_change, previous_stock, new_stock, notes) 
       VALUES (?, ?, ?, ?, ?, ?)`,
      [id, type, newStock - currentStock, currentStock, newStock, notes || '']
    );

    res.json({
      success: true,
      message: 'Stock updated successfully',
      data: { newStock }
    });
  } catch (error) {
    console.error('Update stock error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Delete product
exports.deleteProduct = async (req, res) => {
  try {
    const { id } = req.params;

    await db.execute(
      'DELETE FROM products WHERE id = ?',
      [id]
    );

    res.json({
      success: true,
      message: 'Product deleted successfully'
    });
  } catch (error) {
    console.error('Delete product error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};