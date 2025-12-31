const express = require('express');
const router = express.Router();
const pushService = require('../services/pushService');

/**
 * Internal API routes for push notifications
 */

// Send order notification (called by PHP backend)
router.post('/send-order', async (req, res) => {
  try {
    const { userId, orderId, status } = req.body;

    if (!userId || !orderId || !status) {
      return res.status(400).json({
        success: false,
        message: 'userId, orderId, and status are required',
      });
    }

    const result = await pushService.sendOrderNotification(userId, {
      orderId,
      status,
    });

    res.json({
      success: true,
      message: 'Order notification sent',
      data: result,
    });
  } catch (error) {
    console.error('[Internal Push API] Error sending order notification:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to send order notification',
    });
  }
});

module.exports = router;
