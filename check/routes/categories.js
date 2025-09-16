// routes/categories.js

const express = require('express');
const router = express.Router();

// You will need to create a categoryController.js file later
// const categoryController = require('../controllers/categoryController');
// const { auth, adminOnly } = require('../middleware/auth');

// TODO: Create the controller functions and uncomment these routes

// GET /api/categories - Get all categories
// router.get('/', categoryController.getAllCategories);

// POST /api/categories - Create a new category
// router.post('/', /* auth, adminOnly, */ categoryController.createCategory);


// This is the most important line - it makes the router available to server.js
module.exports = router;