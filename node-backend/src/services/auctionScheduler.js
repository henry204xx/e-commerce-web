const auctionService = require('./auctionService');
const pushService = require('./pushService');

class AuctionScheduler {
  constructor(io) {
    this.io = io;
    this.auctionTimers = new Map(); // Map<auctionId, { timer, endTime, endingSoonSent }>
    this.schedulerInterval = null;
  }

  /**
   * Start the scheduler
   */
  start() {
    console.log('[AuctionScheduler] Starting scheduler...');

    // Check for scheduled auctions every 5 seconds
    this.schedulerInterval = setInterval(async () => {
      await this.checkScheduledAuctions();
    }, 5000);

    // Initial check
    this.checkScheduledAuctions();
  }

  /**
   * Stop the scheduler
   */
  stop() {
    if (this.schedulerInterval) {
      clearInterval(this.schedulerInterval);
      this.schedulerInterval = null;
    }

    // Clear all auction timers
    for (const [auctionId, data] of this.auctionTimers.entries()) {
      if (data.timer) {
        clearTimeout(data.timer);
      }
    }
    this.auctionTimers.clear();

    console.log('[AuctionScheduler] Scheduler stopped');
  }

  /**
   * Check and activate scheduled auctions
   */
  async checkScheduledAuctions() {
    try {
      const activatedIds = await auctionService.activateScheduledAuctions();

      for (const auctionId of activatedIds) {
        console.log(`[AuctionScheduler] Activated auction ${auctionId}`);

        // Get auction details
        const auction = await auctionService.getAuctionById(auctionId);

        if (auction) {
          console.log(`[AuctionScheduler] Emitting auction-started for ${auctionId}`);
          // Broadcast auction started event
          this.io.emit('auction-started', {
            auctionId: auction.id,
            startTime: auction.startTime.toISOString(),
            auction: {
              id: auction.id,
              product_id: auction.product_id,
              startingPrice: auction.startingPrice,
              currentPrice: auction.currentPrice,
              minIncrement: auction.minIncrement,
              quantity: auction.quantity,
              startTime: auction.startTime.toISOString(),
              endTime: auction.endTime ? auction.endTime.toISOString() : null,
              status: 'active',
              productName: auction.productName,
              productImage: auction.productImage,
              store_id: auction.store_id,
              storeName: auction.storeName,
              bidderCount: 0, // New active auction has no bids yet
              currentBid: auction.startingPrice
            }
          });

          // Do not schedule auto-end until first bid is placed
        }
      }
    } catch (error) {
      console.error('[AuctionScheduler] Error checking scheduled auctions:', error);
    }
  }

  /**
   * Schedule auto-end for auction
   * @param {number} auctionId
   * @param {number} seconds - Seconds until auction ends
   */
  scheduleAutoEnd(auctionId, seconds) {
    // Clear existing timer if any
    this.clearAuctionTimer(auctionId);

    const endTime = Date.now() + seconds * 1000;

    const timer = setTimeout(async () => {
      await this.endAuction(auctionId);
    }, seconds * 1000);

    this.auctionTimers.set(auctionId, { timer, endTime, endingSoonSent: false });

    // Schedule "ending soon" notification at 5 seconds remaining
    if (seconds > 5) {
      const endingSoonDelay = (seconds - 5) * 1000;
      setTimeout(async () => {
        await this.sendEndingSoonNotifications(auctionId);
      }, endingSoonDelay);
    }

    console.log(`[AuctionScheduler] Scheduled auto-end for auction ${auctionId} in ${seconds} seconds`);
  }

  /**
   * Reset auction timer (called when new bid is placed)
   * @param {number} auctionId
   */
  resetAuctionTimer(auctionId) {
    // Reset to 15 seconds
    this.scheduleAutoEnd(auctionId, 15);
  }

  /**
   * Clear auction timer
   * @param {number} auctionId
   */
  clearAuctionTimer(auctionId) {
    const data = this.auctionTimers.get(auctionId);
    if (data && data.timer) {
      clearTimeout(data.timer);
      this.auctionTimers.delete(auctionId);
    }
  }

  /**
   * Get remaining time for auction
   * @param {number} auctionId
   * @returns {number} Remaining seconds, or null if no timer
   */
  getRemainingTime(auctionId) {
    const data = this.auctionTimers.get(auctionId);
    if (!data) {
      return null;
    }

    const remaining = Math.max(0, Math.ceil((data.endTime - Date.now()) / 1000));
    return remaining;
  }

  /**
   * Send "ending soon" notifications to all bidders
   * @param {number} auctionId
   */
  async sendEndingSoonNotifications(auctionId) {
    try {
      // Check if notification was already sent
      const timerData = this.auctionTimers.get(auctionId);
      if (!timerData || timerData.endingSoonSent) {
        return;
      }

      // Mark as sent
      timerData.endingSoonSent = true;

      console.log(`[AuctionScheduler] Sending ending soon notifications for auction ${auctionId}`);

      // Get auction details
      const auction = await auctionService.getAuctionById(auctionId);
      if (!auction) {
        console.error(`[AuctionScheduler] Auction ${auctionId} not found for ending soon notification`);
        return;
      }

      // Get all bidders for this auction
      const bidders = await auctionService.getAllBiddersForAuction(auctionId);

      if (bidders.length === 0) {
        console.log(`[AuctionScheduler] No bidders found for auction ${auctionId}`);
        return;
      }

      const endingSoonData = {
        auctionId: auction.id,
        productName: auction.productName,
        productImage: auction.productImage,
        currentPrice: auction.currentPrice,
        remainingSeconds: 5,
      };

      // Send WebSocket notification to all bidders
      bidders.forEach(bidder => {
        this.io.to(`user-${bidder.bidder_id}`).emit('auction-ending-soon', endingSoonData);
        console.log(`[AuctionScheduler] Sent ending soon WebSocket to user ${bidder.bidder_id}`);
      });

      // Send push notifications to all bidders
      const pushPromises = bidders.map(bidder =>
        pushService.sendAuctionNotification(
          bidder.bidder_id,
          'ending_soon',
          endingSoonData
        ).catch(err => console.error(`[AuctionScheduler] Error sending push to ${bidder.bidder_id}:`, err))
      );

      await Promise.all(pushPromises);

      console.log(`[AuctionScheduler] Sent ending soon notifications to ${bidders.length} bidders for auction ${auctionId}`);
    } catch (error) {
      console.error(`[AuctionScheduler] Error sending ending soon notifications for auction ${auctionId}:`, error);
    }
  }

  /**
   * End an auction
   * @param {number} auctionId
   */
  async endAuction(auctionId) {
    try {
      console.log(`[AuctionScheduler] Ending auction ${auctionId}`);

      // Clear timer
      this.clearAuctionTimer(auctionId);

      // End auction and get result
      const result = await auctionService.endAuction(auctionId);

      console.log(`[AuctionScheduler] endAuction result for ${auctionId}:`, {
        hasWinner: result.hasWinner,
        winnerId: result.winnerId,
        winningBid: result.winningBid,
        orderId: result.orderId
      });

      console.log(`[AuctionScheduler] endAuction result for ${auctionId}:`, {
        hasWinner: result.hasWinner,
        winnerId: result.winnerId,
        winningBid: result.winningBid,
        orderId: result.orderId
      });

      // Get auction details
      const auction = await auctionService.getAuctionById(auctionId);

      if (!auction) {
        console.error(`[AuctionScheduler] Auction ${auctionId} not found after ending`);
        return;
      }

      // Broadcast auction ended event
      const endedData = {
        auctionId: auction.id,
        productId: auction.product_id,
        productName: auction.productName,
        storeName: auction.storeName,
        hasWinner: result.hasWinner,
        winnerId: result.winnerId || null,
        winningBid: result.winningBid || null,
        orderId: result.orderId || null,
        endTime: auction.endTime,
      };

      console.log(`[AuctionScheduler] Broadcasting auction-ended for ${auctionId}:`, endedData);
      this.io.emit('auction-ended', endedData);

      // Send notifications to winner
      if (result.hasWinner && result.winnerId) {
        const winnerData = {
          auctionId: auction.id,
          productName: auction.productName,
          productImage: auction.productImage,
          winningBid: result.winningBid,
          orderId: result.orderId,
        };

        // WebSocket notification to winner
        this.io.to(`user-${result.winnerId}`).emit('auction-won', winnerData);
        console.log(`[AuctionScheduler] Sent auction-won WebSocket to winner ${result.winnerId}`);

        // Push notification to winner
        pushService.sendAuctionNotification(
          result.winnerId,
          'won',
          winnerData
        ).catch(err => console.error('[AuctionScheduler] Error sending winner notification:', err));
      }

      console.log(`[AuctionScheduler] Auction ${auctionId} ended. Winner: ${result.hasWinner ? result.winnerId : 'None'}`);
    } catch (error) {
      console.error(`[AuctionScheduler] Error ending auction ${auctionId}:`, error);
    }
  }

  /**
   * Get all active timers (for debugging)
   */
  getActiveTimers() {
    const timers = [];
    for (const [auctionId, data] of this.auctionTimers.entries()) {
      timers.push({
        auctionId,
        remainingSeconds: Math.ceil((data.endTime - Date.now()) / 1000),
      });
    }
    return timers;
  }
}

module.exports = AuctionScheduler;
