const db = require('../config/database');

// Get all warehouses
exports.getAllWarehouses = async (req, res) => {
  try {
    const [warehouses] = await db.execute(
      'SELECT * FROM warehouses ORDER BY name'
    );

    res.json({
      success: true,
      data: warehouses
    });
  } catch (error) {
    console.error('Get warehouses error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Get warehouse by ID
exports.getWarehouseById = async (req, res) => {
  try {
    const { id } = req.params;

    const [warehouses] = await db.execute(
      'SELECT * FROM warehouses WHERE id = ?',
      [id]
    );

    if (warehouses.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Warehouse not found'
      });
    }

    // Get warehouse inventory
    const [inventory] = await db.execute(
      `SELECT p.*, wi.quantity as warehouse_quantity 
       FROM warehouse_inventory wi 
       JOIN products p ON wi.product_id = p.id 
       WHERE wi.warehouse_id = ?
       ORDER BY p.name`,
      [id]
    );

    res.json({
      success: true,
      data: {
        ...warehouses[0],
        inventory
      }
    });
  } catch (error) {
    console.error('Get warehouse error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Create warehouse
exports.createWarehouse = async (req, res) => {
  try {
    const { name, address, phone, manager } = req.body;

    if (!name) {
      return res.status(400).json({
        success: false,
        message: 'Warehouse name is required'
      });
    }

    // Check if warehouse already exists
    const [existing] = await db.execute(
      'SELECT id FROM warehouses WHERE name = ?',
      [name]
    );

    if (existing.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Warehouse already exists'
      });
    }

    const [result] = await db.execute(
      'INSERT INTO warehouses (name, address, phone, manager) VALUES (?, ?, ?, ?)',
      [name, address, phone, manager]
    );

    res.status(201).json({
      success: true,
      message: 'Warehouse created successfully',
      data: { id: result.insertId }
    });
  } catch (error) {
    console.error('Create warehouse error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Update warehouse
exports.updateWarehouse = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, address, phone, manager } = req.body;

    if (!name) {
      return res.status(400).json({
        success: false,
        message: 'Warehouse name is required'
      });
    }

    await db.execute(
      'UPDATE warehouses SET name = ?, address = ?, phone = ?, manager = ? WHERE id = ?',
      [name, address, phone, manager, id]
    );

    res.json({
      success: true,
      message: 'Warehouse updated successfully'
    });
  } catch (error) {
    console.error('Update warehouse error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Delete warehouse
exports.deleteWarehouse = async (req, res) => {
  try {
    const { id } = req.params;

    // Check if warehouse has inventory
    const [inventory] = await db.execute(
      'SELECT id FROM warehouse_inventory WHERE warehouse_id = ?',
      [id]
    );

    if (inventory.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete warehouse with inventory'
      });
    }

    await db.execute(
      'DELETE FROM warehouses WHERE id = ?',
      [id]
    );

    res.json({
      success: true,
      message: 'Warehouse deleted successfully'
    });
  } catch (error) {
    console.error('Delete warehouse error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Transfer inventory between warehouses
exports.transferInventory = async (req, res) => {
  const connection = await db.getConnection();
  
  try {
    await connection.beginTransaction();

    const { from_warehouse_id, to_warehouse_id, product_id, quantity, notes } = req.body;

    if (!from_warehouse_id || !to_warehouse_id || !product_id || !quantity) {
      return res.status(400).json({
        success: false,
        message: 'From warehouse, to warehouse, product, and quantity are required'
      });
    }

    if (from_warehouse_id === to_warehouse_id) {
      return res.status(400).json({
        success: false,
        message: 'Cannot transfer to the same warehouse'
      });
    }

    if (quantity <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Quantity must be greater than 0'
      });
    }

    // Check if source warehouse has enough inventory
    const [sourceInventory] = await connection.execute(
      'SELECT quantity FROM warehouse_inventory WHERE warehouse_id = ? AND product_id = ?',
      [from_warehouse_id, product_id]
    );

    if (sourceInventory.length === 0 || sourceInventory[0].quantity < quantity) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: 'Insufficient inventory in source warehouse'
      });
    }

    // Update source warehouse inventory
    await connection.execute(
      'UPDATE warehouse_inventory SET quantity = quantity - ? WHERE warehouse_id = ? AND product_id = ?',
      [quantity, from_warehouse_id, product_id]
    );

    // Update or create destination warehouse inventory
    const [destInventory] = await connection.execute(
      'SELECT id FROM warehouse_inventory WHERE warehouse_id = ? AND product_id = ?',
      [to_warehouse_id, product_id]
    );

    if (destInventory.length > 0) {
      await connection.execute(
        'UPDATE warehouse_inventory SET quantity = quantity + ? WHERE warehouse_id = ? AND product_id = ?',
        [quantity, to_warehouse_id, product_id]
      );
    } else {
      await connection.execute(
        'INSERT INTO warehouse_inventory (warehouse_id, product_id, quantity) VALUES (?, ?, ?)',
        [to_warehouse_id, product_id, quantity]
      );
    }

    // Record transfer transaction
    await connection.execute(
      `INSERT INTO inventory_transfers 
       (from_warehouse_id, to_warehouse_id, product_id, quantity, notes) 
       VALUES (?, ?, ?, ?, ?)`,
      [from_warehouse_id, to_warehouse_id, product_id, quantity, notes || '']
    );

    await connection.commit();

    res.json({
      success: true,
      message: 'Inventory transferred successfully'
    });

  } catch (error) {
    await connection.rollback();
    console.error('Transfer inventory error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  } finally {
    connection.release();
  }
};