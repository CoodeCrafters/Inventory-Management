const db = require('../config/database');

// Get all customers
exports.getAllCustomers = async (req, res) => {
  try {
    const { page = 1, limit = 50, search } = req.query;
    const offset = (page - 1) * limit;

    let query = `
      SELECT * FROM customers WHERE 1=1
    `;
    const params = [];

    if (search) {
      query += ' AND (name LIKE ? OR email LIKE ? OR phone LIKE ?)';
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }

    query += ' ORDER BY name LIMIT ? OFFSET ?';
    params.push(parseInt(limit), parseInt(offset));

    const [customers] = await db.execute(query, params);

    // Get total count
    let countQuery = 'SELECT COUNT(*) as total FROM customers WHERE 1=1';
    const countParams = [];

    if (search) {
      countQuery += ' AND (name LIKE ? OR email LIKE ? OR phone LIKE ?)';
      countParams.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }

    const [countResult] = await db.execute(countQuery, countParams);
    const total = countResult[0].total;

    res.json({
      success: true,
      data: customers,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('Get customers error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Get customer by ID
exports.getCustomerById = async (req, res) => {
  try {
    const { id } = req.params;

    const [customers] = await db.execute(
      'SELECT * FROM customers WHERE id = ?',
      [id]
    );

    if (customers.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Customer not found'
      });
    }

    // Get customer's order history
    const [orders] = await db.execute(
      `SELECT so.*, e.name as employee_name 
       FROM sales_orders so 
       LEFT JOIN employees e ON so.employee_id = e.id 
       WHERE so.customer_email = ? OR so.customer_phone = ?
       ORDER BY so.order_date DESC
       LIMIT 10`,
      [customers[0].email, customers[0].phone]
    );

    res.json({
      success: true,
      data: {
        ...customers[0],
        orders
      }
    });
  } catch (error) {
    console.error('Get customer error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Create customer
exports.createCustomer = async (req, res) => {
  try {
    const { name, email, phone, address } = req.body;

    if (!name) {
      return res.status(400).json({
        success: false,
        message: 'Customer name is required'
      });
    }

    // Check if email already exists
    if (email) {
      const [existingEmail] = await db.execute(
        'SELECT id FROM customers WHERE email = ?',
        [email]
      );

      if (existingEmail.length > 0) {
        return res.status(400).json({
          success: false,
          message: 'Email already exists'
        });
      }
    }

    // Check if phone already exists
    if (phone) {
      const [existingPhone] = await db.execute(
        'SELECT id FROM customers WHERE phone = ?',
        [phone]
      );

      if (existingPhone.length > 0) {
        return res.status(400).json({
          success: false,
          message: 'Phone number already exists'
        });
      }
    }

    const [result] = await db.execute(
      'INSERT INTO customers (name, email, phone, address) VALUES (?, ?, ?, ?)',
      [name, email, phone, address]
    );

    res.status(201).json({
      success: true,
      message: 'Customer created successfully',
      data: { id: result.insertId }
    });
  } catch (error) {
    console.error('Create customer error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Update customer
exports.updateCustomer = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, email, phone, address } = req.body;

    if (!name) {
      return res.status(400).json({
        success: false,
        message: 'Customer name is required'
      });
    }

    // Check if email already exists (excluding current customer)
    if (email) {
      const [existingEmail] = await db.execute(
        'SELECT id FROM customers WHERE email = ? AND id != ?',
        [email, id]
      );

      if (existingEmail.length > 0) {
        return res.status(400).json({
          success: false,
          message: 'Email already exists'
        });
      }
    }

    // Check if phone already exists (excluding current customer)
    if (phone) {
      const [existingPhone] = await db.execute(
        'SELECT id FROM customers WHERE phone = ? AND id != ?',
        [phone, id]
      );

      if (existingPhone.length > 0) {
        return res.status(400).json({
          success: false,
          message: 'Phone number already exists'
        });
      }
    }

    await db.execute(
      'UPDATE customers SET name = ?, email = ?, phone = ?, address = ? WHERE id = ?',
      [name, email, phone, address, id]
    );

    res.json({
      success: true,
      message: 'Customer updated successfully'
    });
  } catch (error) {
    console.error('Update customer error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Delete customer
exports.deleteCustomer = async (req, res) => {
  try {
    const { id } = req.params;

    // Check if customer has orders
    const [orders] = await db.execute(
      'SELECT id FROM sales_orders WHERE customer_email IN (SELECT email FROM customers WHERE id = ?) OR customer_phone IN (SELECT phone FROM customers WHERE id = ?)',
      [id, id]
    );

    if (orders.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete customer with associated orders'
      });
    }

    await db.execute(
      'DELETE FROM customers WHERE id = ?',
      [id]
    );

    res.json({
      success: true,
      message: 'Customer deleted successfully'
    });
  } catch (error) {
    console.error('Delete customer error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};