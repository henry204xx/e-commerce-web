const chatService = require('../services/chatService');

/* Get list of chat rooms for the authenticated user (Buyer or Seller) */
const getRooms = async (req, res) => {
    try {
        const user = req.user;
        const { search = '', page = 1, limit = 20 } = req.query;
        const sanitizedLimit = parseInt(limit, 10);
        const sanitizedPage = parseInt(page, 10);
        const offset = (sanitizedPage - 1) * sanitizedLimit;
        const result = await chatService.getChatRooms(
            user.user_id,
            user.role,
            search,
            sanitizedLimit,
            offset
        );
        return res.status(200).json({
            success: true,
            data: {
                rooms: result.rooms,
                total: result.total,
                pagination: {
                    currentPage: sanitizedPage,
                    totalPages: Math.ceil(result.total / sanitizedLimit)
                }
            }
        });
    } catch (error) {
        console.error('Chat controller error (getRooms):', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to retrieve chat rooms'
        });
    }
};

/* Get message history for a specific room */
const getHistory = async (req, res) => {
    try {
        const user = req.user;
        const { storeId, buyerId } = req.params;
        const { limit = 50, cursor } = req.query;
        if (user.role === 'BUYER' && parseInt(buyerId, 10) !== user.user_id) {
            return res.status(403).json({ success: false, message: 'Access denied' });
        }
        const messages = await chatService.getMessages(
            parseInt(storeId),
            parseInt(buyerId),
            parseInt(limit),
            cursor
        );
        return res.status(200).json({
            success: true,
            data: {
                messages,
                next_cursor: messages.length > 0 ? messages[0].created_at : null // Cursor is the timestamp of the oldest message
            }
        });
    } catch (error) {
        console.error('Chat controller error (getHistory):', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to retrieve message history'
        });
    }
};

/* Create a new chat room (Buyer only) */
const createRoom = async (req, res) => {
    try {
        const user = req.user;
        const { storeId } = req.body;

        if (user.role !== 'BUYER') {
            return res.status(403).json({
                success: false,
                message: 'Only buyers can create chat rooms'
            });
        }

        if (!storeId) {
            return res.status(400).json({
                success: false,
                message: 'Store ID is required'
            });
        }

        // Create the room
        await chatService.createRoom(parseInt(storeId), user.user_id);

        // Get store info
        const storeInfo = await chatService.getStoreInfo(parseInt(storeId));

        return res.status(200).json({
            success: true,
            message: 'Chat room created successfully',
            data: {
                storeName: storeInfo?.store_name || 'Toko',
                storeLogo: storeInfo?.store_logo_path || null
            }
        });
    } catch (error) {
        console.error('Chat controller error (createRoom):', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to create chat room'
        });
    }
};


module.exports = {
    getRooms,
    getHistory,
    createRoom,
};