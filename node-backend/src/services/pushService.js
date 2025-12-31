const webpush = require('web-push');
const pool = require('../config/database');

// Configure VAPID keys from environment
const vapidKeys = {
  publicKey: process.env.VAPID_PUBLIC_KEY,
  privateKey: process.env.VAPID_PRIVATE_KEY,
  subject: process.env.VAPID_SUBJECT || 'mailto:admin@nimonspedia.com',
};

webpush.setVapidDetails(
  vapidKeys.subject,
  vapidKeys.publicKey,
  vapidKeys.privateKey
);

class PushService {
  /**
   * Subscribe user to push notifications
   */
  async subscribe(userId, subscription) {
    try {
      const { endpoint, keys } = subscription;

      // Check if this endpoint is already associated with a different user
      const existingForOtherUser = await pool.query(
        'SELECT user_id FROM push_subscriptions WHERE endpoint = $1 AND user_id != $2',
        [endpoint, userId]
      );

      if (existingForOtherUser.rows.length > 0) {
        // Remove the subscription from the other user (user switched accounts on same browser)
        console.log(`[PushService] Endpoint ${endpoint} was associated with user ${existingForOtherUser.rows[0].user_id}, reassigning to user ${userId}`);
        await pool.query(
          'DELETE FROM push_subscriptions WHERE endpoint = $1 AND user_id != $2',
          [endpoint, userId]
        );
      }

      // Check if subscription already exists for this user
      const existing = await pool.query(
        'SELECT subscription_id FROM push_subscriptions WHERE user_id = $1 AND endpoint = $2',
        [userId, endpoint]
      );

      if (existing.rows.length > 0) {
        // Update existing subscription
        await pool.query(
          `UPDATE push_subscriptions
           SET p256dh_key = $1, auth_key = $2
           WHERE user_id = $3 AND endpoint = $4`,
          [keys.p256dh, keys.auth, userId, endpoint]
        );
        return { subscriptionId: existing.rows[0].subscription_id };
      }

      // Insert new subscription
      const result = await pool.query(
        `INSERT INTO push_subscriptions (user_id, endpoint, p256dh_key, auth_key, created_at)
         VALUES ($1, $2, $3, $4, NOW())
         RETURNING subscription_id`,
        [userId, endpoint, keys.p256dh, keys.auth]
      );

      return { subscriptionId: result.rows[0].subscription_id };
    } catch (error) {
      console.error('[PushService] Error subscribing:', error);
      throw error;
    }
  }

  /**
   * Unsubscribe user from push notifications
   */
  async unsubscribe(userId, endpoint) {
    try {
      await pool.query(
        'DELETE FROM push_subscriptions WHERE user_id = $1 AND endpoint = $2',
        [userId, endpoint]
      );
      return true;
    } catch (error) {
      console.error('[PushService] Error unsubscribing:', error);
      throw error;
    }
  }

  /**
   * Get user's push preferences
   */
  async getPreferences(userId) {
    try {
      const result = await pool.query(
        'SELECT * FROM push_preferences WHERE user_id = $1',
        [userId]
      );

      if (result.rows.length === 0) {
        // Create default preferences
        await pool.query(
          `INSERT INTO push_preferences (user_id, chat_enabled, auction_enabled, order_enabled, updated_at)
           VALUES ($1, true, true, true, NOW())`,
          [userId]
        );

        return {
          chat_enabled: true,
          auction_enabled: true,
          order_enabled: true,
        };
      }

      return result.rows[0];
    } catch (error) {
      console.error('[PushService] Error getting preferences:', error);
      throw error;
    }
  }

  /**
   * Update user's push preferences
   */
  async updatePreferences(userId, preferences) {
    try {
      const { chat_enabled, auction_enabled, order_enabled } = preferences;

      await pool.query(
        `INSERT INTO push_preferences (user_id, chat_enabled, auction_enabled, order_enabled, updated_at)
         VALUES ($1, $2, $3, $4, NOW())
         ON CONFLICT (user_id)
         DO UPDATE SET
           chat_enabled = $2,
           auction_enabled = $3,
           order_enabled = $4,
           updated_at = NOW()`,
        [userId, chat_enabled, auction_enabled, order_enabled]
      );

      return true;
    } catch (error) {
      console.error('[PushService] Error updating preferences:', error);
      throw error;
    }
  }

  /**
   * Get all active subscriptions for a user
   */
  async getUserSubscriptions(userId) {
    try {
      const result = await pool.query(
        'SELECT * FROM push_subscriptions WHERE user_id = $1',
        [userId]
      );

      return result.rows.map(row => ({
        endpoint: row.endpoint,
        keys: {
          p256dh: row.p256dh_key,
          auth: row.auth_key,
        },
      }));
    } catch (error) {
      console.error('[PushService] Error getting subscriptions:', error);
      throw error;
    }
  }

  /**
   * Send push notification to user
   */
  async sendToUser(userId, payload, notificationType = 'general') {
    try {
      // Check user preferences
      const preferences = await this.getPreferences(userId);

      // Skip if notification type is disabled
      if (notificationType === 'chat' && !preferences.chat_enabled) {
        console.log(`[PushService] Chat notifications disabled for user ${userId}`);
        return { sent: 0, skipped: 1 };
      }
      if (notificationType === 'auction' && !preferences.auction_enabled) {
        console.log(`[PushService] Auction notifications disabled for user ${userId}`);
        return { sent: 0, skipped: 1 };
      }
      if (notificationType === 'order' && !preferences.order_enabled) {
        console.log(`[PushService] Order notifications disabled for user ${userId}`);
        return { sent: 0, skipped: 1 };
      }

      // Get user subscriptions
      const subscriptions = await this.getUserSubscriptions(userId);

      if (subscriptions.length === 0) {
        console.log(`[PushService] No subscriptions found for user ${userId}`);
        return { sent: 0, skipped: 0 };
      }

      // Send to all subscriptions
      const results = await Promise.allSettled(
        subscriptions.map(subscription =>
          webpush.sendNotification(subscription, JSON.stringify(payload))
        )
      );

      // Count successes and failures
      let sent = 0;
      let failed = 0;

      results.forEach((result, index) => {
        if (result.status === 'fulfilled') {
          sent++;
        } else {
          failed++;
          console.error(`[PushService] Failed to send to subscription ${index}:`, result.reason);

          // Remove invalid subscriptions
          if (result.reason.statusCode === 410 || result.reason.statusCode === 404) {
            this.unsubscribe(userId, subscriptions[index].endpoint).catch(console.error);
          }
        }
      });

      console.log(`[PushService] Sent ${sent} notifications to user ${userId}, ${failed} failed`);

      return { sent, failed };
    } catch (error) {
      console.error('[PushService] Error sending notification:', error);
      throw error;
    }
  }

  /**
   * Send auction notification
   */
  async sendAuctionNotification(userId, type, data) {
    let title, body, tag;

    switch (type) {
      case 'outbid':
        title = 'Anda telah di-Outbid!';
        body = `${data.bidderName} melakukan bid ${this.formatPrice(data.newBid)} pada ${data.productName}`;
        tag = `auction-outbid-${data.auctionId}-${Date.now()}`;
        break;

      case 'won':
        title = 'Selamat! Anda Memenangkan Lelang';
        body = `Anda memenangkan lelang untuk ${data.productName} dengan bid ${this.formatPrice(data.winningBid)}`;
        tag = `auction-won-${data.auctionId}-${Date.now()}`;
        break;

      case 'ending_soon':
        title = 'Lelang Akan Berakhir!';
        // Calculate remaining time dynamically
        const remainingSeconds = data.remainingSeconds || 5; // default 5 seconds if not provided
        const timeText = this.formatRemainingTime(remainingSeconds);
        body = `Lelang untuk ${data.productName} akan berakhir dalam ${timeText}`;
        tag = `auction-ending-${data.auctionId}-${Date.now()}`;
        break;

      default:
        title = 'Notifikasi Lelang';
        body = 'Anda memiliki update lelang';
        tag = `auction-${data.auctionId}-${Date.now()}`;
    }

    const payload = {
      title,
      body,
      icon: '/favicon.ico',
      tag,
      type: 'auction',
      data: {
        type: 'auction',
        auctionId: data.auctionId,
        ...data,
      },
    };

    return this.sendToUser(userId, payload, 'auction');
  }

  /**
   * Send order notification
   */
  async sendOrderNotification(userId, data) {
    const statusMessages = {
      approved: 'Order Anda telah disetujui',
      rejected: 'Order Anda ditolak',
      on_delivery: 'Order Anda sedang dikirim',
      received: 'Order Anda telah diterima',
    };

    const payload = {
      title: 'Update Order',
      body: statusMessages[data.status] || 'Status order Anda telah berubah',
      icon: '/favicon.ico',
      tag: `order-${data.orderId}-${Date.now()}`,
      type: 'order',
      data: {
        type: 'order',
        orderId: data.orderId,
        status: data.status,
      },
    };

    return this.sendToUser(userId, payload, 'order');
  }

  /**
   * Send chat notification
   */
  async sendChatNotification(userId, data) {
    const payload = {
      title: `Pesan Baru dari ${data.senderName}`,
      body: data.message,
      icon: '/favicon.ico',
      tag: `chat-${data.roomId}-${Date.now()}`,
      type: 'chat',
      data: {
        type: 'chat',
        storeId: data.storeId,
        senderId: data.senderId,
      },
    };

    return this.sendToUser(userId, payload, 'chat');
  }

  /**
   * Format price to IDR
   */
  formatPrice(amount) {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0,
    }).format(amount);
  }

  /**
   * Format remaining time to human-readable text
   */
  formatRemainingTime(seconds) {
    if (seconds < 60) {
      return `${seconds} detik`;
    } else if (seconds < 3600) {
      const minutes = Math.floor(seconds / 60);
      const remainingSeconds = seconds % 60;
      if (remainingSeconds > 0) {
        return `${minutes} menit ${remainingSeconds} detik`;
      }
      return `${minutes} menit`;
    } else {
      const hours = Math.floor(seconds / 3600);
      const minutes = Math.floor((seconds % 3600) / 60);
      if (minutes > 0) {
        return `${hours} jam ${minutes} menit`;
      }
      return `${hours} jam`;
    }
  }
}

module.exports = new PushService();
