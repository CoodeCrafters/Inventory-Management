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

    if (!employee_id || !items || items.length === 0 || !total) {
      return res.status(400).json({
        success: false,
        message: 'Employee ID, items, and total are required'
      });
    }

    // Generate order number
    const orderNumber = `SO-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`;

    // Create order
    const [orderResult] = await connection.execute(
      `INSERT INTO sales_orders 
       (order_number, employee_id, customer_name, customer_phone, customer_email, 
        subtotal, discount, total, payment_method) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [orderNumber, employee_id, customer_name, customer_phone, customer_email, 
       subtotal || 0, discount || 0, total, payment_method || 'Cash']
    );

    const orderId = orderResult.insertId;

    // Add order items and update inventory
    for (const item of items) {
      if (!item.product_id || !item.quantity || !item.price) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: 'Each item must have product_id, quantity, and price'
        });
      }

      // Check stock availability
      const [product] = await connection.execute(
        'SELECT stock, name FROM products WHERE id = ?',
        [item.product_id]
      );

      if (product.length === 0) {
        await connection.rollback();
        return res.status(404).json({
          success: false,
          message: `Product with ID ${item.product_id} not found`
        });
      }

      if (product[0].stock < item.quantity) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: `Insufficient stock for ${product[0].name}. Available: ${product[0].stock}, Requested: ${item.quantity}`
        });
      }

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

    if (!start_date || !end_date) {
      return res.status(400).json({
        success: false,
        message: 'Start date and end date are required'
      });
    }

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

    // Get top selling products
    const [topProducts] = await db.execute(
      `SELECT 
        p.name as product_name,
        SUM(soi.quantity) as total_quantity,
        SUM(soi.total) as total_revenue
       FROM sales_order_items soi
       JOIN sales_orders so ON soi.order_id = so.id
       JOIN products p ON soi.product_id = p.id
       WHERE so.order_date BETWEEN ? AND ?
       GROUP BY soi.product_id, p.name
       ORDER BY total_quantity DESC
       LIMIT 10`,
      [start_date, end_date]
    );

    res.json({
      success: true,
      data: {
        report,
        summary: summary[0],
        top_products: topProducts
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

// Get today's sales summary
exports.getTodaysSales = async (req, res) => {
  try {
    const today = new Date().toISOString().split('T')[0];

    const [summary] = await db.execute(
      `SELECT 
        COUNT(*) as order_count,
        SUM(total) as total_sales,
        AVG(total) as average_order
       FROM sales_orders 
       WHERE DATE(order_date) = ?`,
      [today]
    );

    const [recentOrders] = await db.execute(
      `SELECT so.*, e.name as employee_name 
       FROM sales_orders so 
       LEFT JOIN employees e ON so.employee_id = e.id 
       WHERE DATE(so.order_date) = ?
       ORDER BY so.order_date DESC
       LIMIT 10`,
      [today]
    );

    res.json({
      success: true,
      data: {
        summary: summary[0],
        recent_orders: recentOrders
      }
    });
  } catch (error) {
    console.error('Get today\'s sales error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};