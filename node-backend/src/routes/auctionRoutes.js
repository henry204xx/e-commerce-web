const express = require('express');
const router = express.Router();
const auctionService = require('../services/auctionService');
const { verifySession } = require('../utils/sessionVerifier');
const { checkAuctionEnabled } = require('../middleware/featureFlagMiddleware');

// Middleware to verify session for all auction routes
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

// Check if auction feature is enabled for all routes
router.use(checkAuctionEnabled);

// GET /api/node/auctions - Get auctions with filters and pagination
router.get('/', async (req, res) => {
    try {
        const { status, search, page = 1, limit = 12 } = req.query;

        // Validate status
        if (status && !['active', 'scheduled', 'ended'].includes(status)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid status parameter'
            });
        }

        const result = await auctionService.getAuctions(status, search, parseInt(page), parseInt(limit));

        // Add remainingSeconds to each auction
        const auctionScheduler = req.app.get('auctionScheduler');
        const auctionsWithTime = result.auctions.map(auction => ({
            ...auction,
            remainingSeconds: auctionScheduler.getRemainingTime(auction.auction_id)
        }));

        res.json({
            success: true,
            data: {
                ...result,
                auctions: auctionsWithTime
            }
        });
    } catch (error) {
        console.error('[AuctionRoutes] Error getting auctions:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to get auctions'
        });
    }
});

// GET /api/node/auctions/:auctionId - Get auction details
router.get('/:auctionId', async (req, res) => {
    try {
        const { auctionId } = req.params;
        const auction = await auctionService.getAuctionById(parseInt(auctionId));

        if (!auction) {
            return res.status(404).json({
                success: false,
                message: 'Auction not found'
            });
        }

        const auctionScheduler = req.app.get('auctionScheduler');
        const bidCount = await auctionService.getBidCount(parseInt(auctionId));
        const remainingSeconds = auctionScheduler.getRemainingTime(parseInt(auctionId));

        res.json({
            success: true,
            data: {
                ...auction,
                bidCount,
                remainingSeconds,
            }
        });
    } catch (error) {
        console.error('[AuctionRoutes] Error getting auction:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to get auction details'
        });
    }
});

// GET /api/node/auctions/:auctionId/remaining-time - Get remaining time for auction
router.get('/:auctionId/remaining-time', async (req, res) => {
    try {
        const { auctionId } = req.params;

        // Check if auction exists
        const auction = await auctionService.getAuctionById(parseInt(auctionId));
        if (!auction) {
            return res.status(404).json({
                success: false,
                message: 'Auction not found'
            });
        }

        // Get remaining time from auction scheduler
        const auctionScheduler = req.app.get('auctionScheduler');
        const remainingSeconds = auctionScheduler.getRemainingTime(parseInt(auctionId));

        res.json({
            success: true,
            data: {
                remainingSeconds: remainingSeconds || 0,
            }
        });
    } catch (error) {
        console.error('[AuctionRoutes] Error getting remaining time:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to get remaining time'
        });
    }
});

// GET /api/node/auctions/:auctionId/bids - Get auction bid history
router.get('/:auctionId/bids', async (req, res) => {
    try {
        const { auctionId } = req.params;
        const { limit = 10, offset = 0 } = req.query;

        const bids = await auctionService.getLatestBids(
            parseInt(auctionId),
            parseInt(limit),
            parseInt(offset)
        );

        res.json({
            success: true,
            data: bids
        });
    } catch (error) {
        console.error('[AuctionRoutes] Error getting bids:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to get bid history'
        });
    }
});

// POST /api/node/auctions - Create a new auction
router.post('/', async (req, res) => {
    try {
        const user = req.user;
        const {
            product_id,
            starting_price,
            min_increment,
            quantity,
            start_time
        } = req.body;

        // Validate required fields
        if (!product_id || !starting_price || !min_increment || !quantity || !start_time) {
            return res.status(400).json({
                success: false,
                message: 'All fields are required'
            });
        }

        // Only sellers can create auctions
        if (user.role !== 'SELLER') {
            return res.status(403).json({
                success: false,
                message: 'Only sellers can create auctions'
            });
        }

        // Validate data types and ranges
        const startingPrice = parseFloat(starting_price);
        const minIncrement = parseFloat(min_increment);
        const auctionQuantity = parseInt(quantity);

        if (startingPrice <= 0 || minIncrement <= 0 || auctionQuantity <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid price, increment, or quantity values'
            });
        }

        // Create auction
        const auctionId = await auctionService.createAuction(
            parseInt(product_id),
            startingPrice,
            minIncrement,
            auctionQuantity,
            start_time,
            user.user_id
        );

        if (!auctionId) {
            return res.status(500).json({
                success: false,
                message: 'Failed to create auction'
            });
        }

        // Get the created auction details
        const auction = await auctionService.getAuctionById(auctionId);

        // Emit WebSocket event to all connected clients
        const io = req.app.get('io');
        const bidderCount = await auctionService.getBidCount(auctionId);

        console.log('Emitting auction-created:', {
            auction: {
                id: auction.id,
                product_id: auction.product_id,
                startingPrice: auction.startingPrice,
                currentPrice: auction.currentPrice,
                minIncrement: auction.minIncrement,
                quantity: auction.quantity,
                startTime: auction.startTime,
                endTime: auction.endTime,
                status: auction.status,
                productName: auction.productName,
                productImage: auction.productImage,
                store_id: auction.store_id,
                storeName: auction.storeName,
                bidderCount: bidderCount,
                currentBid: auction.currentPrice
            }
        });

        io.emit('auction-created', {
            auction: {
                id: auction.id,
                product_id: auction.product_id,
                startingPrice: auction.startingPrice,
                currentPrice: auction.currentPrice,
                minIncrement: auction.minIncrement,
                quantity: auction.quantity,
                startTime: auction.startTime,
                endTime: auction.endTime,
                status: auction.status,
                productName: auction.productName,
                productImage: auction.productImage,
                store_id: auction.store_id,
                storeName: auction.storeName,
                bidderCount: bidderCount,
                currentBid: auction.currentPrice
            }
        });

        res.status(201).json({
            success: true,
            message: 'Auction created successfully',
            data: {
                auction_id: auctionId,
                auction: {
                    id: auction.auction_id,
                    product_id: auction.product_id,
                    startingPrice: auction.startingPrice,
                    currentPrice: auction.currentPrice,
                    minIncrement: auction.minIncrement,
                    quantity: auction.quantity,
                    startTime: auction.startTime,
                    endTime: auction.endTime,
                    status: auction.status,
                    productName: auction.productName,
                    productImage: auction.productImage,
                    store_id: auction.store_id,
                    storeName: auction.storeName,
                    bidderCount: bidderCount,
                    currentBid: auction.currentPrice
                }
            }
        });
    } catch (error) {
        console.error('[AuctionRoutes] Error creating auction:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to create auction'
        });
    }
});

// POST /api/node/auctions/:auctionId/bids - Place a bid
router.post('/:auctionId/bids', async (req, res) => {
    try {
        const { auctionId } = req.params;
        const { bidAmount } = req.body;
        const user = req.user;

        if (user.role !== 'BUYER') {
            return res.status(403).json({
                success: false,
                message: 'Only buyers can place bids'
            });
        }

        // Validate bid amount
        if (!bidAmount || bidAmount <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid bid amount'
            });
        }

        // Place bid
        const result = await auctionService.placeBid(
            parseInt(auctionId),
            user.user_id,
            parseInt(bidAmount)
        );

        // Import auctionScheduler here to avoid circular dependency
        const auctionScheduler = req.app.get('auctionScheduler');
        auctionScheduler.resetAuctionTimer(parseInt(auctionId));

        // Get auction details
        const auction = await auctionService.getAuctionById(parseInt(auctionId));
        const bidCount = await auctionService.getBidCount(parseInt(auctionId));

        // Get remaining time
        const remainingSeconds = auctionScheduler.getRemainingTime(parseInt(auctionId));

        // Get io instance for broadcasting
        const io = req.app.get('io');

        // Broadcast new bid to all clients
        io.emit('new-bid', {
            auctionId: parseInt(auctionId),
            bidId: result.bid.bid_id,
            bidderId: user.user_id,
            bidderName: user.name,
            bidAmount: parseInt(bidAmount),
            bidTime: result.bid.bid_time,
            currentPrice: parseInt(bidAmount),
            bidCount: bidCount,
            remainingSeconds: remainingSeconds,
        });

        // Notify previous bidder they were outbid
        if (result.previousBidder) {
            const outbidData = {
                auctionId: parseInt(auctionId),
                productName: auction.productName,
                previousBid: result.previousBidder.bid_amount,
                newBid: parseInt(bidAmount),
                bidderName: user.name,
            };

            // WebSocket notification
            io.to(`user-${result.previousBidder.bidder_id}`).emit('outbid', outbidData);

            // Push notification
            const pushService = require('../services/pushService');
            pushService.sendAuctionNotification(
                result.previousBidder.bidder_id,
                'outbid',
                outbidData
            ).catch(err => console.error('[Bid] Error sending push notification:', err));
        }

        res.json({
            success: true,
            message: 'Bid placed successfully',
            data: {
                bid: result.bid,
                currentPrice: parseInt(bidAmount),
                remainingSeconds: remainingSeconds,
            }
        });
    } catch (error) {
        console.error('[AuctionRoutes] Error placing bid:', error);
        res.status(400).json({
            success: false,
            message: error.message || 'Failed to place bid'
        });
    }
});

// POST /api/node/auctions/:auctionId/cancel - Cancel auction (seller only, no bids)
router.post('/:auctionId/cancel', async (req, res) => {
    try {
        const { auctionId } = req.params;
        const user = req.user;

        if (user.role !== 'SELLER') {
            return res.status(403).json({
                success: false,
                message: 'Only sellers can cancel auctions'
            });
        }

        await auctionService.cancelAuction(parseInt(auctionId), user.user_id);

        // Import auctionScheduler here to avoid circular dependency
        const auctionScheduler = req.app.get('auctionScheduler');
        auctionScheduler.clearAuctionTimer(parseInt(auctionId));

        // Get auction details
        const auction = await auctionService.getAuctionById(parseInt(auctionId));

        // Get io instance for broadcasting
        const io = req.app.get('io');

        // Broadcast cancellation
        io.emit('auction-cancelled', {
            auctionId: parseInt(auctionId),
            productId: auction.product_id,
            productName: auction.productName,
        });

        res.json({
            success: true,
            message: 'Auction cancelled successfully'
        });
    } catch (error) {
        console.error('[AuctionRoutes] Error cancelling auction:', error);
        res.status(400).json({
            success: false,
            message: error.message || 'Failed to cancel auction'
        });
    }
});

// POST /api/node/auctions/:auctionId/stop - Stop auction early (seller only)
router.post('/:auctionId/stop', async (req, res) => {
    try {
        const { auctionId } = req.params;
        const user = req.user;

        if (user.role !== 'SELLER') {
            return res.status(403).json({
                success: false,
                message: 'Only sellers can stop auctions'
            });
        }

        const result = await auctionService.stopAuction(parseInt(auctionId), user.user_id);

        // Import auctionScheduler here to avoid circular dependency
        const auctionScheduler = req.app.get('auctionScheduler');
        auctionScheduler.clearAuctionTimer(parseInt(auctionId));

        // Get auction details
        const auction = await auctionService.getAuctionById(parseInt(auctionId));

        // Get io instance for broadcasting
        const io = req.app.get('io');

        // Broadcast auction ended
        const endedData = {
            auctionId: parseInt(auctionId),
            productId: auction.product_id,
            productName: auction.productName,
            storeName: auction.storeName,
            hasWinner: result.hasWinner,
            winnerId: result.winnerId || null,
            winningBid: result.winningBid || null,
            orderId: result.orderId || null,
            endTime: auction.endTime,
        };

        console.log(`[StopAuction] Broadcasting auction-ended for ${auctionId}:`, endedData);
        io.emit('auction-ended', endedData);

        res.json({
            success: true,
            message: 'Auction stopped successfully',
            data: result
        });
    } catch (error) {
        console.error('[AuctionRoutes] Error stopping auction:', error);
        res.status(400).json({
            success: false,
            message: error.message || 'Failed to stop auction'
        });
    }
});

module.exports = router;