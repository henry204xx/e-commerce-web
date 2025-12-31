const pool = require('../config/database');

class AuctionService {
  /**
   * Create a new auction
   */
  async createAuction(productId, startingPrice, minIncrement, quantity, startTime, sellerId) {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      // Verify product belongs to seller
      const productResult = await client.query(
        `SELECT p.product_id, p.stock, s.store_id, s.user_id
         FROM products p
         JOIN stores s ON p.store_id = s.store_id
         WHERE p.product_id = $1`,
        [productId]
      );

      if (productResult.rows.length === 0) {
        throw new Error('Product not found');
      }

      const product = productResult.rows[0];

      if (product.user_id !== sellerId) {
        throw new Error('You do not have permission to create auction for this product');
      }

      // Check if seller already has an active or scheduled auction
      const sellerActiveAuction = await client.query(
        `SELECT a.auction_id FROM auctions a
         JOIN products p ON a.product_id = p.product_id
         JOIN stores s ON p.store_id = s.store_id
         WHERE s.user_id = $1 AND a.status IN ('scheduled', 'active')`,
        [sellerId]
      );

      if (sellerActiveAuction.rows.length > 0) {
        throw new Error('You can only have one active or scheduled auction at a time');
      }

      // Check if auction already exists for this product
      const existingAuction = await client.query(
        'SELECT auction_id FROM auctions WHERE product_id = $1 AND status IN (\'scheduled\', \'active\')',
        [productId]
      );

      if (existingAuction.rows.length > 0) {
        throw new Error('An active auction already exists for this product');
      }

      // Validate quantity
      if (quantity > product.stock) {
        throw new Error('Quantity exceeds available stock');
      }

      // Validate start time
      // Assume input is in Jakarta time (+07:00), convert to UTC for storage
      let startDateTime = new Date(startTime);
      startDateTime = new Date(startDateTime.getTime() - (7 * 60 * 60 * 1000)); // Subtract 7 hours to convert Jakarta to UTC
      const now = new Date();

      let status = 'scheduled';
      if (startDateTime <= now) {
        status = 'active';
      }

      // Create auction
      const result = await client.query(
        `INSERT INTO auctions
         (product_id, starting_price, current_price, min_increment, quantity, start_time, status, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
         RETURNING auction_id`,
        [productId, startingPrice, startingPrice, minIncrement, quantity, startDateTime, status]
      );

      const auctionId = result.rows[0].auction_id;

      // Reduce product stock temporarily
      await client.query(
        'UPDATE products SET stock = stock - $1 WHERE product_id = $2',
        [quantity, productId]
      );

      await client.query('COMMIT');

      return auctionId;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Get auctions with pagination and filters
   */
  async getAuctions(status = null, search = null, page = 1, limit = 12) {
    const offset = (page - 1) * limit;

    let whereConditions = [];
    let params = [];
    let paramIndex = 1;

    if (status) {
      whereConditions.push(`a.status = $${paramIndex}`);
      params.push(status);
      paramIndex++;
    } else {
      whereConditions.push(`a.status IN ('scheduled', 'active')`);
    }

    if (search) {
      whereConditions.push(`(p.product_name ILIKE $${paramIndex} OR s.store_name ILIKE $${paramIndex})`);
      params.push(`%${search}%`);
      paramIndex++;
    }

    const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : '';

    // Get total count
    const countQuery = `
      SELECT COUNT(*) as total
      FROM auctions a
      INNER JOIN products p ON a.product_id = p.product_id
      INNER JOIN stores s ON p.store_id = s.store_id
      ${whereClause}
    `;

    const countResult = await pool.query(countQuery, params);
    const total = parseInt(countResult.rows[0].total);
    const totalPages = Math.ceil(total / limit);

    // Get auctions
    const query = `
      SELECT
        a.auction_id as id,
        a.product_id,
        a.starting_price as "startingPrice",
        a.current_price as "currentPrice",
        a.min_increment as "minIncrement",
        a.quantity,
        a.start_time as "startTime",
        a.end_time as "endTime",
        a.status,
        p.product_name as "productName",
        p.main_image_path as "productImage",
        s.store_id,
        s.store_name as "storeName",
        COALESCE(
          (SELECT COUNT(DISTINCT bidder_id) 
           FROM auction_bids 
           WHERE auction_id = a.auction_id),
          0
        ) as "bidderCount",
        COALESCE(
          (SELECT MAX(bid_amount) 
           FROM auction_bids 
           WHERE auction_id = a.auction_id),
          a.starting_price
        ) as "currentBid"
      FROM auctions a
      INNER JOIN products p ON a.product_id = p.product_id
      INNER JOIN stores s ON p.store_id = s.store_id
      ${whereClause}
      ORDER BY a.start_time ASC
      LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
    `;

    params.push(limit, offset);

    const result = await pool.query(query, params);

    // Convert startTime and endTime to proper format if needed
    const auctions = result.rows.map(auction => ({
      ...auction,
      startTime: auction.startTime ? auction.startTime.toISOString() : null,
      endTime: auction.endTime ? auction.endTime.toISOString() : null
    }));

    return {
      auctions,
      totalPages,
      total
    };
  }

  /**
   * Get auction by ID with product and store information
   */
  async getAuctionById(auctionId) {
    const result = await pool.query(
      `SELECT
        a.auction_id as id,
        a.product_id,
        a.starting_price as "startingPrice",
        a.current_price as "currentPrice",
        a.min_increment as "minIncrement",
        a.quantity,
        a.start_time as "startTime",
        a.end_time as "endTime",
        a.status,
        a.winner_id as "winnerId",
        p.product_name as "productName",
        p.description as "productDescription",
        p.main_image_path as "productImage",
        p.price as "productPrice",
        s.store_name as "storeName",
        s.store_id,
        u.user_id as "sellerId"
      FROM auctions a
      JOIN products p ON a.product_id = p.product_id
      JOIN stores s ON p.store_id = s.store_id
      JOIN users u ON s.user_id = u.user_id
      WHERE a.auction_id = $1`,
      [auctionId]
    );

    return result.rows[0] || null;
  }

  /**
   * Get bid count for auction
   */
  async getBidCount(auctionId) {
    const result = await pool.query(
      'SELECT COUNT(DISTINCT bidder_id) as bid_count FROM auction_bids WHERE auction_id = $1',
      [auctionId]
    );
    return parseInt(result.rows[0].bid_count);
  }

  /**
   * Get latest bids for auction
   */
  async getLatestBids(auctionId, limit = 10, offset = 0) {
    const result = await pool.query(
      `SELECT
        ab.bid_id,
        ab.bidder_id,
        ab.bid_amount,
        ab.bid_time,
        u.name as bidder_name
      FROM auction_bids ab
      JOIN users u ON ab.bidder_id = u.user_id
      WHERE ab.auction_id = $1
      ORDER BY ab.bid_time DESC
      LIMIT $2 OFFSET $3`,
      [auctionId, limit, offset]
    );

    return result.rows;
  }

  /**
   * Get all distinct bidders for an auction
   */
  async getAllBiddersForAuction(auctionId) {
    const result = await pool.query(
      `SELECT DISTINCT bidder_id
      FROM auction_bids
      WHERE auction_id = $1`,
      [auctionId]
    );

    return result.rows;
  }

  /**
   * Place a bid
   */
  async placeBid(auctionId, bidderId, bidAmount) {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      // Get auction details with lock
      const auctionResult = await client.query(
        'SELECT * FROM auctions WHERE auction_id = $1 FOR UPDATE',
        [auctionId]
      );

      const auction = auctionResult.rows[0];

      if (!auction) {
        throw new Error('Auction tidak ditemukan');
      }

      if (auction.status !== 'active') {
        throw new Error('Auction tidak aktif');
      }

      // Check if bid meets minimum requirement
      // First check if there are any existing bids
      const existingBidsResult = await client.query(
        'SELECT COUNT(*) as bid_count FROM auction_bids WHERE auction_id = $1',
        [auctionId]
      );
      
      const hasBids = parseInt(existingBidsResult.rows[0].bid_count) > 0;
      const minimumBid = hasBids 
        ? auction.current_price + auction.min_increment
        : auction.starting_price;
        
      if (bidAmount < minimumBid) {
        throw new Error(`Bid minimal adalah ${minimumBid}`);
      }

      // Get seller ID to prevent self-bidding
      const productResult = await client.query(
        `SELECT s.user_id
         FROM products p
         JOIN stores s ON p.store_id = s.store_id
         WHERE p.product_id = $1`,
        [auction.product_id]
      );

      if (productResult.rows[0].user_id === bidderId) {
        throw new Error('Tidak dapat melakukan bid pada lelang sendiri');
      }

      // Get buyer balance
      const buyerResult = await client.query(
        'SELECT balance FROM users WHERE user_id = $1',
        [bidderId]
      );

      const buyer = buyerResult.rows[0];
      if (!buyer || buyer.balance < bidAmount) {
        throw new Error('Saldo tidak mencukupi');
      }

      // Get previous highest bidder
      const previousBidderResult = await client.query(
        `SELECT bidder_id, bid_amount
         FROM auction_bids
         WHERE auction_id = $1
         ORDER BY bid_amount DESC
         LIMIT 1`,
        [auctionId]
      );

      const previousBidder = previousBidderResult.rows[0];

      // Refund previous bidder if exists
      if (previousBidder) {
        await client.query(
          'UPDATE users SET balance = balance + $1 WHERE user_id = $2',
          [previousBidder.bid_amount, previousBidder.bidder_id]
        );
      }

      // Deduct balance from new bidder
      await client.query(
        'UPDATE users SET balance = balance - $1 WHERE user_id = $2',
        [bidAmount, bidderId]
      );

      // Insert new bid
      const bidResult = await client.query(
        `INSERT INTO auction_bids (auction_id, bidder_id, bid_amount, bid_time)
         VALUES ($1, $2, $3, NOW())
         RETURNING *`,
        [auctionId, bidderId, bidAmount]
      );

      // Update auction current price
      await client.query(
        'UPDATE auctions SET current_price = $1 WHERE auction_id = $2',
        [bidAmount, auctionId]
      );

      await client.query('COMMIT');

      return {
        bid: bidResult.rows[0],
        previousBidder: previousBidder || null,
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * End auction and determine winner
   */
  async endAuction(auctionId) {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      // Get highest bid
      const bidResult = await client.query(
        `SELECT bidder_id, bid_amount
         FROM auction_bids
         WHERE auction_id = $1
         ORDER BY bid_amount DESC
         LIMIT 1`,
        [auctionId]
      );

      console.log(`[endAuction] Auction ${auctionId} - Found ${bidResult.rows.length} bids`);
      if (bidResult.rows.length > 0) {
        console.log(`[endAuction] Highest bid: ${bidResult.rows[0].bid_amount} by user ${bidResult.rows[0].bidder_id}`);
      }

      const highestBid = bidResult.rows[0];

      if (!highestBid) {
        // No bids, mark as ended and restore stock
        await client.query(
          "UPDATE auctions SET status = 'ended', end_time = NOW() WHERE auction_id = $1",
          [auctionId]
        );

        // Get auction details to restore stock
        const auctionResult = await client.query(
          'SELECT product_id, quantity FROM auctions WHERE auction_id = $1',
          [auctionId]
        );

        const auction = auctionResult.rows[0];

        // Restore product stock
        await client.query(
          'UPDATE products SET stock = stock + $1 WHERE product_id = $2',
          [auction.quantity, auction.product_id]
        );

        await client.query('COMMIT');
        return { hasWinner: false };
      }

      // Get auction details
      const auctionResult = await client.query(
        'SELECT * FROM auctions WHERE auction_id = $1',
        [auctionId]
      );

      const auction = auctionResult.rows[0];

      // Update auction with winner
      await client.query(
        `UPDATE auctions
         SET status = 'ended',
             winner_id = $1,
             end_time = NOW()
         WHERE auction_id = $2`,
        [highestBid.bidder_id, auctionId]
      );

      // Get winner's address for shipping
      const userResult = await client.query(
        'SELECT name, address FROM users WHERE user_id = $1',
        [highestBid.bidder_id]
      );

      const winner = userResult.rows[0];
      const shippingAddress = winner.name + '\n' + winner.address;

      // Create order automatically
      // First, create order record
      const orderResult = await client.query(
        `INSERT INTO orders (buyer_id, store_id, status, total_price, shipping_address, created_at)
         SELECT $1, p.store_id, 'approved', $2, $3, NOW()
         FROM products p
         WHERE p.product_id = $4
         RETURNING order_id`,
        [highestBid.bidder_id, highestBid.bid_amount, shippingAddress, auction.product_id]
      );

      const orderId = orderResult.rows[0].order_id;

      // Create order item
      await client.query(
        `INSERT INTO order_items (order_id, product_id, quantity, price_at_order, subtotal)
         VALUES ($1, $2, $3, $4, $5)`,
        [orderId, auction.product_id, auction.quantity, highestBid.bid_amount, highestBid.bid_amount]
      );


      await client.query('COMMIT');

      return {
        hasWinner: true,
        winnerId: highestBid.bidder_id,
        winningBid: highestBid.bid_amount,
        orderId: orderId,
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Cancel auction (only if no bids)
   */
  async cancelAuction(auctionId, sellerId) {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      // Get auction with seller verification
      const auctionResult = await client.query(
        `SELECT a.*, s.user_id
         FROM auctions a
         JOIN products p ON a.product_id = p.product_id
         JOIN stores s ON p.store_id = s.store_id
         WHERE a.auction_id = $1`,
        [auctionId]
      );

      const auction = auctionResult.rows[0];

      if (!auction) {
        throw new Error('Auction tidak ditemukan');
      }

      if (auction.user_id !== sellerId) {
        throw new Error('Anda tidak memiliki akses untuk membatalkan auction ini');
      }

      if (auction.status === 'ended' || auction.status === 'cancelled') {
        throw new Error('Auction sudah berakhir atau dibatalkan');
      }

      // Check if there are any bids
      const bidResult = await client.query(
        'SELECT COUNT(*) as count FROM auction_bids WHERE auction_id = $1',
        [auctionId]
      );

      if (parseInt(bidResult.rows[0].count) > 0) {
        throw new Error('Tidak dapat membatalkan auction yang sudah memiliki bid');
      }

      // Cancel auction
      await client.query(
        "UPDATE auctions SET status = 'cancelled' WHERE auction_id = $1",
        [auctionId]
      );

      // Restore product stock
      await client.query(
        'UPDATE products SET stock = stock + $1 WHERE product_id = $2',
        [auction.quantity, auction.product_id]
      );

      await client.query('COMMIT');
      return true;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Stop auction early (seller can stop even with bids)
   */
  async stopAuction(auctionId, sellerId) {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      // Get auction with seller verification
      const auctionResult = await client.query(
        `SELECT a.*, s.user_id
         FROM auctions a
         JOIN products p ON a.product_id = p.product_id
         JOIN stores s ON p.store_id = s.store_id
         WHERE a.auction_id = $1`,
        [auctionId]
      );

      const auction = auctionResult.rows[0];

      if (!auction) {
        throw new Error('Auction tidak ditemukan');
      }

      if (auction.user_id !== sellerId) {
        throw new Error('Anda tidak memiliki akses untuk menghentikan auction ini');
      }

      if (auction.status !== 'active') {
        throw new Error('Hanya auction aktif yang dapat dihentikan');
      }

      await client.query('COMMIT');

      // End the auction (will handle winner selection)
      return await this.endAuction(auctionId);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Activate scheduled auctions
   */
  async activateScheduledAuctions() {
    try {
      const result = await pool.query(
        `UPDATE auctions
         SET status = 'active'
         WHERE status = 'scheduled'
         AND start_time <= NOW()
         RETURNING auction_id`,
      );

      return result.rows.map(row => row.auction_id);
    } catch (error) {
      console.error('[AuctionService] Error activating scheduled auctions:', error);
      return [];
    }
  }
}

module.exports = new AuctionService();
