const express = require('express');
const router = express.Router();
const pushService = require('../services/pushService');
const { verifySession } = require('../utils/sessionVerifier');

// Middleware to verify session for all routes
router.use(async (req, res, next) => {
  const sessionCookie = req.cookies[process.env.SESSION_COOKIE_NAME || 'NIMONSPEDIA_SESSION'];
  const user = await verifySession(sessionCookie);

  if (!user) {
    return res.status(401).json({
      success: false,
      message: 'Unauthorized. Please login.',
    });
  }

  req.user = user;
  next();
});

// Get VAPID public key
router.get('/vapid-public-key', (req, res) => {
  res.json({
    success: true,
    data: {
      publicKey: process.env.VAPID_PUBLIC_KEY,
    },
  });
});

// Subscribe to push notifications
router.post('/subscribe', async (req, res) => {
  try {
    const { subscription } = req.body;

    if (!subscription || !subscription.endpoint) {
      return res.status(400).json({
        success: false,
        message: 'Invalid subscription object',
      });
    }

    const result = await pushService.subscribe(req.user.user_id, subscription);

    res.json({
      success: true,
      message: 'Successfully subscribed to push notifications',
      data: result,
    });
  } catch (error) {
    console.error('[Push API] Error subscribing:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to subscribe to push notifications',
    });
  }
});

// Unsubscribe from push notifications
router.post('/unsubscribe', async (req, res) => {
  try {
    const { endpoint } = req.body;

    if (!endpoint) {
      return res.status(400).json({
        success: false,
        message: 'Endpoint is required',
      });
    }

    await pushService.unsubscribe(req.user.user_id, endpoint);

    res.json({
      success: true,
      message: 'Successfully unsubscribed from push notifications',
    });
  } catch (error) {
    console.error('[Push API] Error unsubscribing:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to unsubscribe from push notifications',
    });
  }
});

// Get push preferences
router.get('/preferences', async (req, res) => {
  try {
    const preferences = await pushService.getPreferences(req.user.user_id);

    res.json({
      success: true,
      data: preferences,
    });
  } catch (error) {
    console.error('[Push API] Error getting preferences:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get push preferences',
    });
  }
});

// Update push preferences
router.put('/preferences', async (req, res) => {
  try {
    const { chat_enabled, auction_enabled, order_enabled } = req.body;

    if (
      typeof chat_enabled !== 'boolean' ||
      typeof auction_enabled !== 'boolean' ||
      typeof order_enabled !== 'boolean'
    ) {
      return res.status(400).json({
        success: false,
        message: 'All preference fields must be boolean values',
      });
    }

    await pushService.updatePreferences(req.user.user_id, {
      chat_enabled,
      auction_enabled,
      order_enabled,
    });

    res.json({
      success: true,
      message: 'Preferences updated successfully',
    });
  } catch (error) {
    console.error('[Push API] Error updating preferences:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update push preferences',
    });
  }
});

// Test notification (for development only)
if (process.env.NODE_ENV === 'development' || process.env.NODE_ENV !== 'production') {
  router.post('/test', async (req, res) => {
    try {
      const payload = {
        title: 'Test Notification',
        body: 'This is a test push notification from Nimonspedia',
        icon: '/favicon.ico',
        tag: 'test-notification',
        type: 'general',
        data: {
          type: 'general',
          url: '/',
        },
      };

      const result = await pushService.sendToUser(req.user.user_id, payload);

      res.json({
        success: true,
        message: 'Test notification sent',
        data: result,
      });
    } catch (error) {
      console.error('[Push API] Error sending test notification:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to send test notification',
      });
    }
  });

  // Test outbid notification
  router.post('/test-outbid', async (req, res) => {
    try {
      const result = await pushService.sendAuctionNotification(
        req.user.user_id,
        'outbid',
        {
          auctionId: 999,
          productName: 'iPhone 15 Pro Max 256GB',
          previousBid: 15000000,
          newBid: 16000000,
          bidderName: 'Test Bidder',
        }
      );

      res.json({
        success: true,
        message: 'Test outbid notification sent',
        data: result,
      });
    } catch (error) {
      console.error('[Push API] Error sending test outbid notification:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to send test outbid notification',
      });
    }
  });

  // Test ending soon notification
  router.post('/test-ending-soon', async (req, res) => {
    try {
      const result = await pushService.sendAuctionNotification(
        req.user.user_id,
        'ending_soon',
        {
          auctionId: 999,
          productName: 'iPhone 15 Pro Max 256GB',
          currentPrice: 16000000,
          remainingSeconds: 10,
        }
      );

      res.json({
        success: true,
        message: 'Test ending soon notification sent',
        data: result,
      });
    } catch (error) {
      console.error('[Push API] Error sending test ending soon notification:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to send test ending soon notification',
      });
    }
  });

  // Test won notification
  router.post('/test-won', async (req, res) => {
    try {
      const result = await pushService.sendAuctionNotification(
        req.user.user_id,
        'won',
        {
          auctionId: 999,
          productName: 'iPhone 15 Pro Max 256GB',
          winningBid: 18000000,
          orderId: 12345,
        }
      );

      res.json({
        success: true,
        message: 'Test won notification sent',
        data: result,
      });
    } catch (error) {
      console.error('[Push API] Error sending test won notification:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to send test won notification',
      });
    }
  });

  // Get all subscriptions for current user (debug)
  router.get('/subscriptions', async (req, res) => {
    try {
      const subscriptions = await pushService.getUserSubscriptions(req.user.user_id);

      res.json({
        success: true,
        data: {
          userId: req.user.user_id,
          userName: req.user.name,
          subscriptionCount: subscriptions.length,
          subscriptions: subscriptions.map((sub, i) => ({
            index: i,
            endpoint: sub.endpoint,
            endpointShort: sub.endpoint.substring(0, 50) + '...',
          })),
        },
      });
    } catch (error) {
      console.error('[Push API] Error getting subscriptions:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to get subscriptions',
      });
    }
  });
}

module.exports = router;
