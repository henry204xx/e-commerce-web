const express = require('express');
const router = express.Router();
const { verifyAdminToken } = require('../middleware/authMiddleware');
const {
  loginAdmin,
  verifyAdmin,
  getUsers,
  getUserFlags,
  updateUserFlags,
  getGlobalFlags,
  updateGlobalFlags
} = require('../controllers/adminController');

// Public routes
router.post('/login', loginAdmin);

// Protected routes (require JWT)
router.get('/verify', verifyAdminToken, verifyAdmin);
router.get('/users', verifyAdminToken, getUsers);
router.get('/users/:userId/flags', verifyAdminToken, getUserFlags);
router.put('/users/:userId/flags', verifyAdminToken, updateUserFlags);
router.get('/global-flags', verifyAdminToken, getGlobalFlags);
router.put('/global-flags', verifyAdminToken, updateGlobalFlags);

module.exports = router;
