const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const db = require('./config/database');

// Route imports
const authRoutes = require('./routes/auth');
const productRoutes = require('./routes/products');
const categoryRoutes = require('./routes/categories');
const employeeRoutes = require('./routes/employees');
const customerRoutes = require('./routes/customers'); // <-- ADDED
const inventoryRoutes = require('./routes/inventory'); // <-- ADDED
const purchaseOrderRoutes = require('./routes/purchaseOrders'); // <-- ADDED
const salesOrderRoutes = require('./routes/salesOrders'); // <-- ADDED
const supplierRoutes = require('./routes/suppliers'); // <-- ADDED
const warehouseRoutes = require('./routes/warehouses'); // <-- ADDED
const attendanceRoutes = require('./routes/attendance');
const ordersRoutes = require('./routes/orders');


dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/api/attendance', attendanceRoutes);
app.use('/api/orders', ordersRoutes);

// Health Check Route
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    message: 'Server is healthy and running',
    timestamp: new Date().toISOString()
  });
});


// Add this before your other route definitions
const authController = require('./controllers/authController');
app.post('/api/employee/login', authController.login);

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/employees', employeeRoutes); // <-- ADDED
app.use('/api/customers', customerRoutes); // <-- ADDED
app.use('/api/inventory', inventoryRoutes); // <-- ADDED
app.use('/api/purchase-orders', purchaseOrderRoutes); // <-- ADDED
app.use('/api/sales-orders', salesOrderRoutes); // <-- ADDED
app.use('/api/suppliers', supplierRoutes); // <-- ADDED
app.use('/api/warehouses', warehouseRoutes); // <-- ADDED

// Error handling middleware
app.use(require('./middleware/errorHandler'));

// Start server
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});