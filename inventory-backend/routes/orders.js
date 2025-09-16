const express = require('express');
const router = express.Router();
const db = require('../config/database');
const { authenticateToken } = require('../middleware/auth');

// Get orders
router.get('/', authenticateToken, async (req, res) => {
  try {
    const { employee_id, start_date, end_date, page = 1, limit = 50 } = req.query;
    const offset = (page - 1) * limit;

    let query = `
      SELECT so.*, e.name as employee_name 
      FROM sales_orders so 
      LEFT JOIN employees e ON so.employee_id = e.id 
      WHERE 1=1
    `;
    const params = [];

    if (employee_id) {
      query += ' AND so.employee_id = ?';
      params.push(employee_id);
    }

    if (start_date && end_date) {
      query += ' AND DATE(so.order_date) BETWEEN ? AND ?';
      params.push(start_date, end_date);
    }

    query += ' ORDER BY so.order_date DESC LIMIT ? OFFSET ?';
    params.push(parseInt(limit), parseInt(offset));

    const [orders] = await db.execute(query, params);

    // Get order items for each order
    for (const order of orders) {
      const [items] = await db.execute(
        'SELECT * FROM sales_order_items WHERE order_id = ?',
        [order.id]
      );
      order.items = items;
    }

    // Get total count
    let countQuery = 'SELECT COUNT(*) as total FROM sales_orders WHERE 1=1';
    const countParams = [];

    if (employee_id) {
      countQuery += ' AND employee_id = ?';
      countParams.push(employee_id);
    }

    if (start_date && end_date) {
      countQuery += ' AND DATE(order_date) BETWEEN ? AND ?';
      countParams.push(start_date, end_date);
    }

    const [countResult] = await db.execute(countQuery, countParams);
    const total = countResult[0].total;

    res.json({
      success: true,
      data: orders,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });

  } catch (error) {
    console.error('Get orders error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
});

// Get order by ID
router.get('/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    const [orders] = await db.execute(
      `SELECT so.*, e.name as employee_name 
       FROM sales_orders so 
       LEFT JOIN employees e ON so.employee_id = e.id 
       WHERE so.id = ?`,
      [id]
    );

    if (orders.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    const [items] = await db.execute(
      'SELECT * FROM sales_order_items WHERE order_id = ?',
      [id]
    );

    res.json({
      success: true,
      data: {
        ...orders[0],
        items
      }
    });

  } catch (error) {
    console.error('Get order error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
});

module.exports = router;