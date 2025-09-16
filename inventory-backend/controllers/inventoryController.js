const db = require('../config/database');

// Get inventory transactions
exports.getInventoryTransactions = async (req, res) => {
  try {
    const { product_id, type, start_date, end_date, page = 1, limit = 50 } = req.query;
    const offset = (page - 1) * limit;

    let query = `
      SELECT it.*, p.name as product_name, p.barcode 
      FROM inventory_transactions it 
      JOIN products p ON it.product_id = p.id 
      WHERE 1=1
    `;
    const params = [];

    if (product_id) {
      query += ' AND it.product_id = ?';
      params.push(product_id);
    }

    if (type) {
      query += ' AND it.change_type = ?';
      params.push(type);
    }

    if (start_date && end_date) {
      query += ' AND DATE(it.created_at) BETWEEN ? AND ?';
      params.push(start_date, end_date);
    }

    query += ' ORDER BY it.created_at DESC LIMIT ? OFFSET ?';
    params.push(parseInt(limit), parseInt(offset));

    const [transactions] = await db.execute(query, params);

    // Get total count
    let countQuery = `
      SELECT COUNT(*) as total 
      FROM inventory_transactions it 
      JOIN products p ON it.product_id = p.id 
      WHERE 1=1
    `;
    const countParams = [];

    if (product_id) {
      countQuery += ' AND it.product_id = ?';
      countParams.push(product_id);
    }

    if (type) {
      countQuery += ' AND it.change_type = ?';
      countParams.push(type);
    }

    if (start_date && end_date) {
      countQuery += ' AND DATE(it.created_at) BETWEEN ? AND ?';
      countParams.push(start_date, end_date);
    }

    const [countResult] = await db.execute(countQuery, countParams);
    const total = countResult[0].total;

    res.json({
      success: true,
      data: transactions,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('Get inventory transactions error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Get low stock alerts
exports.getLowStockAlerts = async (req, res) => {
  try {
    const { threshold } = req.query;
    const alertThreshold = threshold || 5;

    const [products] = await db.execute(
      `SELECT id, name, barcode, stock, min_stock_level 
       FROM products 
       WHERE stock <= min_stock_level OR stock <= ? 
       ORDER BY stock ASC`,
      [alertThreshold]
    );

    res.json({
      success: true,
      data: products
    });
  } catch (error) {
    console.error('Get low stock alerts error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Get inventory summary
exports.getInventorySummary = async (req, res) => {
  try {
    const [summary] = await db.execute(`
      SELECT 
        COUNT(*) as total_products,
        SUM(stock) as total_stock,
        SUM(price * stock) as total_value,
        COUNT(CASE WHEN stock <= min_stock_level THEN 1 END) as low_stock_items
      FROM products
    `);

    const [categorySummary] = await db.execute(`
      SELECT 
        c.name as category_name,
        COUNT(p.id) as product_count,
        SUM(p.stock) as total_stock,
        SUM(p.price * p.stock) as total_value
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      GROUP BY c.id, c.name
      ORDER BY c.name
    `);

    res.json({
      success: true,
      data: {
        summary: summary[0],
        categories: categorySummary
      }
    });
  } catch (error) {
    console.error('Get inventory summary error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Get inventory valuation
exports.getInventoryValuation = async (req, res) => {
  try {
    const [valuation] = await db.execute(`
      SELECT 
        SUM(cost_price * stock) as total_cost_value,
        SUM(price * stock) as total_retail_value,
        SUM((price - cost_price) * stock) as potential_profit
      FROM products
      WHERE cost_price IS NOT NULL
    `);

    res.json({
      success: true,
      data: valuation[0]
    });
  } catch (error) {
    console.error('Get inventory valuation error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};  