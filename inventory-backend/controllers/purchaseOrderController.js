const db = require('../config/database');

// Get all purchase orders
exports.getAllPurchaseOrders = async (req, res) => {
  try {
    const { page = 1, limit = 50, status, supplier_id } = req.query;
    const offset = (page - 1) * limit;

    let query = `
      SELECT po.*, s.name as supplier_name 
      FROM purchase_orders po 
      LEFT JOIN suppliers s ON po.supplier_id = s.id 
      WHERE 1=1
    `;
    const params = [];

    if (status) {
      query += ' AND po.status = ?';
      params.push(status);
    }

    if (supplier_id) {
      query += ' AND po.supplier_id = ?';
      params.push(supplier_id);
    }

    query += ' ORDER BY po.order_date DESC LIMIT ? OFFSET ?';
    params.push(parseInt(limit), parseInt(offset));

    const [orders] = await db.execute(query, params);

    // Get order items for each order
    for (const order of orders) {
      const [items] = await db.execute(
        'SELECT poi.*, p.name as product_name FROM purchase_order_items poi LEFT JOIN products p ON poi.product_id = p.id WHERE poi.order_id = ?',
        [order.id]
      );
      order.items = items;
    }

    // Get total count
    let countQuery = 'SELECT COUNT(*) as total FROM purchase_orders WHERE 1=1';
    const countParams = [];

    if (status) {
      countQuery += ' AND status = ?';
      countParams.push(status);
    }

    if (supplier_id) {
      countQuery += ' AND supplier_id = ?';
      countParams.push(supplier_id);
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
    console.error('Get purchase orders error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Get purchase order by ID
exports.getPurchaseOrderById = async (req, res) => {
  try {
    const { id } = req.params;

    const [orders] = await db.execute(
      `SELECT po.*, s.name as supplier_name 
       FROM purchase_orders po 
       LEFT JOIN suppliers s ON po.supplier_id = s.id 
       WHERE po.id = ?`,
      [id]
    );

    if (orders.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Purchase order not found'
      });
    }

    const [items] = await db.execute(
      'SELECT poi.*, p.name as product_name FROM purchase_order_items poi LEFT JOIN products p ON poi.product_id = p.id WHERE poi.order_id = ?',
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
    console.error('Get purchase order error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Create purchase order
exports.createPurchaseOrder = async (req, res) => {
  const connection = await db.getConnection();
  
  try {
    await connection.beginTransaction();

    const {
      supplier_id,
      items,
      total,
      notes
    } = req.body;

    if (!supplier_id || !items || items.length === 0 || !total) {
      return res.status(400).json({
        success: false,
        message: 'Supplier ID, items, and total are required'
      });
    }

    // Generate order number
    const orderNumber = `PO-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`;

    // Create order
    const [orderResult] = await connection.execute(
      `INSERT INTO purchase_orders 
       (order_number, supplier_id, total, notes) 
       VALUES (?, ?, ?, ?)`,
      [orderNumber, supplier_id, total, notes || '']
    );

    const orderId = orderResult.insertId;

    // Add order items
    for (const item of items) {
      if (!item.product_id || !item.quantity || !item.unit_cost) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: 'Each item must have product_id, quantity, and unit_cost'
        });
      }

      await connection.execute(
        `INSERT INTO purchase_order_items 
         (order_id, product_id, quantity, unit_cost, total) 
         VALUES (?, ?, ?, ?, ?)`,
        [orderId, item.product_id, item.quantity, item.unit_cost, item.quantity * item.unit_cost]
      );
    }

    await connection.commit();

    res.status(201).json({
      success: true,
      message: 'Purchase order created successfully',
      data: { id: orderId, order_number: orderNumber }
    });

  } catch (error) {
    await connection.rollback();
    console.error('Create purchase order error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  } finally {
    connection.release();
  }
};

// Update purchase order status
exports.updatePurchaseOrderStatus = async (req, res) => {
  const connection = await db.getConnection();
  
  try {
    await connection.beginTransaction();

    const { id } = req.params;
    const { status } = req.body;

    if (!status) {
      return res.status(400).json({
        success: false,
        message: 'Status is required'
      });
    }

    // Get current status
    const [orders] = await connection.execute(
      'SELECT status FROM purchase_orders WHERE id = ?',
      [id]
    );

    if (orders.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Purchase order not found'
      });
    }

    const currentStatus = orders[0].status;

    // If changing to "received", update inventory
    if (status === 'received' && currentStatus !== 'received') {
      const [items] = await connection.execute(
        'SELECT product_id, quantity FROM purchase_order_items WHERE order_id = ?',
        [id]
      );

      for (const item of items) {
        // Update product stock
        await connection.execute(
          'UPDATE products SET stock = stock + ? WHERE id = ?',
          [item.quantity, item.product_id]
        );

        // Get current stock for transaction record
        const [product] = await connection.execute(
          'SELECT stock FROM products WHERE id = ?',
          [item.product_id]
        );

        const previousStock = product[0].stock;
        const newStock = previousStock + item.quantity;

        // Record inventory transaction
        await connection.execute(
          `INSERT INTO inventory_transactions 
           (product_id, change_type, quantity_change, previous_stock, new_stock, reference_id, notes) 
           VALUES (?, 'PURCHASE', ?, ?, ?, ?, ?)`,
          [item.product_id, item.quantity, previousStock, newStock, id, `Purchase of ${item.quantity} units`]
        );
      }
    }

    // Update order status
    await connection.execute(
      'UPDATE purchase_orders SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [status, id]
    );

    await connection.commit();

    res.json({
      success: true,
      message: 'Purchase order status updated successfully'
    });

  } catch (error) {
    await connection.rollback();
    console.error('Update purchase order status error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  } finally {
    connection.release();
  }
};

// Delete purchase order
exports.deletePurchaseOrder = async (req, res) => {
  try {
    const { id } = req.params;

    // Check if order can be deleted (only draft orders can be deleted)
    const [order] = await db.execute(
      'SELECT status FROM purchase_orders WHERE id = ?',
      [id]
    );

    if (order.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Purchase order not found'
      });
    }

    if (order[0].status !== 'draft') {
      return res.status(400).json({
        success: false,
        message: 'Only draft purchase orders can be deleted'
      });
    }

    await db.execute(
      'DELETE FROM purchase_orders WHERE id = ?',
      [id]
    );

    res.json({
      success: true,
      message: 'Purchase order deleted successfully'
    });
  } catch (error) {
    console.error('Delete purchase order error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};