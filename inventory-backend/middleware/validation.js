// middleware/validation.js

const { body, validationResult } = require('express-validator');

const validateProduct = [
  // Rule: 'name' must not be empty
  body('name').trim().notEmpty().withMessage('Product name is required.'),
  
  // Rule: 'price' must be a number greater than 0
  body('price').isFloat({ gt: 0 }).withMessage('Price must be a positive number.'),
  
  // Rule: 'stock' must be an integer of 0 or more
  body('stock').isInt({ min: 0 }).withMessage('Stock must be a non-negative integer.'),

  // This function checks for validation errors
  (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      // If there are errors, return a 400 Bad Request response
      return res.status(400).json({ success: false, errors: errors.array() });
    }
    // If validation passes, proceed to the next middleware (the controller)
    next();
  },
];

module.exports = {
  validateProduct,
};