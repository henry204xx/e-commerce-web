const express = require('express');
const router = express.Router();
const { getRooms, getHistory, createRoom } = require('../controllers/chatController');
const { verifySession } = require('../utils/sessionVerifier');
const { checkChatEnabled } = require('../middleware/featureFlagMiddleware');

// Middleware to verify session for all chat routes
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

// Check if chat feature is enabled for all routes
router.use(checkChatEnabled);

// GET /api/node/chat/rooms - Get list of chat rooms for current user
router.get('/rooms', getRooms);

// GET /api/node/chat/history/:storeId/:buyerId - Get message history (Cursor based)
router.get('/history/:storeId/:buyerId', getHistory);

// POST /api/node/chat/rooms - Create/Ensure a chat room exists
router.post('/rooms', createRoom);

module.exports = router;