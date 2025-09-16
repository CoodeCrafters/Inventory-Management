const db = require('../config/database');

// Create sales order
exports.createSalesOrder = async (req, res) => {
  const connection = await db.getConnection();
  
  try {
    await connection.beginTransaction();

    const {
      employee_id,
      customer_name,
      customer_phone,
      customer_email,
      items,
      subtotal,
      discount,
      total,
      payment_method
    } = req.body;

    // Generate order number
    const orderNumber = `SO-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`;

    // Create order
    const [orderResult] = await connection.execute(
      `INSERT INTO sales_orders 
       (order_number, employee_id, customer_name, customer_phone, customer_email, 
        subtotal, discount, total, payment_method) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [orderNumber, employee_id, customer_name, customer_phone, customer_email, 
       subtotal, discount, total, payment_method]
    );

    const orderId = orderResult.insertId;

    // Add order items and update inventory
    for (const item of items) {
      // Insert order item
      await connection.execute(
        `INSERT INTO sales_order_items 
         (order_id, product_id, barcode, name, price, quantity, total) 
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [orderId, item.product_id, item.barcode, item.name, item.price, item.quantity, item.price * item.quantity]
      );

      // Update product stock
      await connection.execute(
        'UPDATE products SET stock = stock - ? WHERE id = ?',
        [item.quantity, item.product_id]
      );

      // Record inventory transaction
      const [product] = await connection.execute(
        'SELECT stock FROM products WHERE id = ?',
        [item.product_id]
      );

      const previousStock = product[0].stock;
      const newStock = previousStock - item.quantity;

      await connection.execute(
        `INSERT INTO inventory_transactions 
         (product_id, change_type, quantity_change, previous_stock, new_stock, reference_id, notes) 
         VALUES (?, 'SALE', ?, ?, ?, ?, ?)`,
        [item.product_id, -item.quantity, previousStock, newStock, orderId, `Sale of ${item.quantity} units`]
      );
    }

    await connection.commit();

    // Get complete order details
    const [order] = await connection.execute(
      `SELECT so.*, e.name as employee_name 
       FROM sales_orders so 
       LEFT JOIN employees e ON so.employee_id = e.id 
       WHERE so.id = ?`,
      [orderId]
    );

    const [orderItems] = await connection.execute(
      'SELECT * FROM sales_order_items WHERE order_id = ?',
      [orderId]
    );

    res.status(201).json({
      success: true,
      message: 'Sales order created successfully',
      data: {
        ...order[0],
        items: orderItems
      }
    });

  } catch (error) {
    await connection.rollback();
    console.error('Create sales order error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  } finally {
    connection.release();
  }
};

// Get sales orders
exports.getSalesOrders = async (req, res) => {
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
    console.error('Get sales orders error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Get sales order by ID
exports.getSalesOrderById = async (req, res) => {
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
        message: 'Sales order not found'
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
    console.error('Get sales order error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Get sales report
exports.getSalesReport = async (req, res) => {
  try {
    const { start_date, end_date, group_by = 'day' } = req.query;

    let dateFormat;
    switch (group_by) {
      case 'day':
        dateFormat = '%Y-%m-%d';
        break;
      case 'week':
        dateFormat = '%Y-%u';
        break;
      case 'month':
        dateFormat = '%Y-%m';
        break;
      default:
        dateFormat = '%Y-%m-%d';
    }

    const [report] = await db.execute(
      `SELECT 
        DATE_FORMAT(order_date, ?) as period,
        COUNT(*) as order_count,
        SUM(total) as total_sales,
        AVG(total) as average_order
       FROM sales_orders 
       WHERE order_date BETWEEN ? AND ?
       GROUP BY period
       ORDER BY period`,
      [dateFormat, start_date, end_date]
    );

    const [summary] = await db.execute(
      `SELECT 
        COUNT(*) as total_orders,
        SUM(total) as total_sales,
        AVG(total) as average_order,
        MIN(total) as min_order,
        MAX(total) as max_order
       FROM sales_orders 
       WHERE order_date BETWEEN ? AND ?`,
      [start_date, end_date]
    );

    res.json({
      success: true,
      data: {
        report,
        summary: summary[0]
      }
    });
  } catch (error) {
    console.error('Get sales report error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};