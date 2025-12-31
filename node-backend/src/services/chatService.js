const pool = require('../config/database');

class ChatService {
    /* Get all chat rooms for a user (Buyer or Seller) */
    async getChatRooms(userId, role, search = '', limit = 20, offset = 0) {
        const client = await pool.connect();
        try {
            let where = '';
            let params = [];
            let paramCounter = 1;
            if (role === 'BUYER') {
                where = `cr.buyer_id = $${paramCounter++}`;
                params.push(userId);
            } else if (role === 'SELLER') {
                const storeResult = await client.query('SELECT store_id FROM stores WHERE user_id = $1', [userId]);
                if (storeResult.rows.length === 0) {
                    return { rooms: [], total: 0 };
                }
                const storeId = storeResult.rows[0].store_id;
                where = `cr.store_id = $${paramCounter++}`;
                params.push(storeId);
            } else {
                return { rooms: [], total: 0 };
            }

            if (search) {
                const searchParam = `%${search.toLowerCase()}%`;
                params.push(searchParam);
                const searchPlaceholder = `$${paramCounter++}`;
                if (role === 'BUYER') {
                where += ` AND LOWER(s.store_name) LIKE ${searchPlaceholder}`;
                } else if (role === 'SELLER') {
                where += ` AND LOWER(u_buyer.name) LIKE ${searchPlaceholder}`;
                }
            }
            const senderIdPlaceholderIndex = paramCounter++;
            const baseQuery = `
                FROM chat_rooms cr
                JOIN stores s ON cr.store_id = s.store_id
                JOIN users u_buyer ON cr.buyer_id = u_buyer.user_id
                WHERE ${where}
            `;

            // Count total rooms
            const countResult = await client.query(`SELECT COUNT(*) as total ${baseQuery}`, params);
            const total = parseInt(countResult.rows[0].total) || 0;
            let roomQuery = `
                SELECT
                cr.store_id, cr.buyer_id, cr.last_message_at,
                s.store_name, s.store_logo_path,
                u_buyer.name as buyer_name, u_buyer.email as buyer_email,
                (
                    SELECT cm.content
                    FROM chat_messages cm
                    WHERE cm.store_id = cr.store_id AND cm.buyer_id = cr.buyer_id
                    ORDER BY cm.created_at DESC
                    LIMIT 1
                ) as last_message_content,
                (
                    SELECT COUNT(*)
                    FROM chat_messages cm_unread
                    WHERE cm_unread.store_id = cr.store_id AND cm_unread.buyer_id = cr.buyer_id
                    AND cm_unread.is_read = FALSE
                    AND cm_unread.sender_id != $${senderIdPlaceholderIndex}
                ) as unread_count
                ${baseQuery}
                ORDER BY cr.last_message_at DESC NULLS LAST, cr.created_at DESC
                LIMIT $${senderIdPlaceholderIndex + 1} OFFSET $${senderIdPlaceholderIndex + 2}
            `;
            params.push(userId);
            params.push(limit);
            params.push(offset);
            const roomsResult = await client.query(roomQuery, params);
            return { rooms: roomsResult.rows, total };
        } catch (error) {
            console.error('[ChatService] Error getting chat rooms:', error);
            throw error;
        } finally {
            client.release();
        }
    }

    /* Get messages for a specific chat room (cursor-based pagination) */
    async getMessages(storeId, buyerId, limit = 50, cursorTime = null) {
        let sql = `
        SELECT
            cm.*,
            u_sender.name as sender_name
        FROM chat_messages cm
        JOIN users u_sender ON cm.sender_id = u_sender.user_id
        WHERE cm.store_id = $1 AND cm.buyer_id = $2
        `;
        let params = [storeId, buyerId];
        
        // Cursor based pagination (older messages first)
        if (cursorTime) {
            params.push(cursorTime);
            sql += ` AND cm.created_at < $${params.length}`;
        }
        sql += ` ORDER BY cm.created_at DESC LIMIT $${params.length + 1}`;
        params.push(limit);
        try {
            const result = await pool.query(sql, params);
            return result.rows.reverse(); 
        } catch (error) {
            console.error('[ChatService] Error getting chat messages:', error);
            throw error;
        }
    }

    /* Create a new chat message and update the room's last_message_at timestamp */
    async createMessage(storeId, buyerId, senderId, messageType, content, productId = null) {
        const client = await pool.connect();
        try {
            await client.query('BEGIN');
            const roomResult = await client.query(
                `INSERT INTO chat_rooms (store_id, buyer_id, created_at, updated_at, last_message_at)
                 VALUES ($1, $2, NOW(), NOW(), NOW())
                 ON CONFLICT (store_id, buyer_id) DO UPDATE
                 SET last_message_at = NOW(), updated_at = NOW()
                 RETURNING store_id`,
                [storeId, buyerId]
            );

            // Insert the new message with delivered_at set to NULL initially
            const messageSql = `
                INSERT INTO chat_messages (store_id, buyer_id, sender_id, message_type, content, product_id, is_read, delivered_at, created_at)
                VALUES ($1, $2, $3, $4, $5, $6, FALSE, NULL, NOW())
                RETURNING message_id, created_at, content, sender_id, message_type, product_id, is_read, delivered_at
            `;
            const messageResult = await client.query(
                messageSql,
                [storeId, buyerId, senderId, messageType, content, productId]
            );
            await client.query('COMMIT');
            return messageResult.rows[0];
        } catch (error) {
            await client.query('ROLLBACK');
            console.error('[ChatService] Error creating message:', error);
            throw error;
        } finally {
            client.release();
        }
    }

    /* Mark messages as delivered when recipient comes online */
    async markMessagesAsDelivered(storeId, buyerId, recipientId) {
        try {
            const result = await pool.query(
                `UPDATE chat_messages
                 SET delivered_at = NOW()
                 WHERE store_id = $1 AND buyer_id = $2
                 AND sender_id != $3
                 AND delivered_at IS NULL`,
                [storeId, buyerId, recipientId]
            );
            return result.rowCount;
        } catch (error) {
            console.error('[ChatService] Error marking messages as delivered:', error);
            throw error;
        }
    }

    /* Downgrade delivered messages to undelivered when recipient goes offline */
    async downgradeDeliveredMessages(userId) {
        try {
            // Find all messages sent TO this user that are delivered but not read
            const result = await pool.query(
                `UPDATE chat_messages cm
                 SET delivered_at = NULL
                 FROM chat_rooms cr
                 LEFT JOIN stores s ON cr.store_id = s.store_id
                 WHERE cm.store_id = cr.store_id AND cm.buyer_id = cr.buyer_id
                 AND cm.delivered_at IS NOT NULL
                 AND cm.is_read = FALSE
                 AND (
                    (cr.buyer_id = $1 AND cm.sender_id = s.user_id) OR
                    (s.user_id = $1 AND cm.sender_id = cr.buyer_id)
                 )
                 RETURNING cm.store_id, cm.buyer_id, cm.sender_id`,
                [userId]
            );
            return result.rows;
        } catch (error) {
            console.error('[ChatService] Error downgrading delivered messages:', error);
            throw error;
        }
    }

    /* Create a new chat room (if it doesn't exist). Used when buyer clicks 'Start Chat' */
    async createRoom(storeId, buyerId) {
        try {
            const result = await pool.query(
                `INSERT INTO chat_rooms (store_id, buyer_id, created_at, updated_at) 
                 VALUES ($1, $2, NOW(), NOW())
                 ON CONFLICT (store_id, buyer_id) DO NOTHING
                 RETURNING store_id`,
                [storeId, buyerId]
            );
            return result.rowCount > 0 || true; // Returns true even if no row inserted (because it existed)
        } catch (error) {
            console.error('[ChatService] Error creating chat room:', error);
            throw error;
        }
    }

    /* Mark unread messages from the other party as read.*/
    async markMessagesAsRead(storeId, buyerId, readerId) {
        try {
            // Mark all messages as read that were NOT sent by the readerId
            const result = await pool.query(
                `UPDATE chat_messages
                 SET is_read = TRUE
                 WHERE store_id = $1 AND buyer_id = $2
                 AND sender_id != $3 AND is_read = FALSE`,
                [storeId, buyerId, readerId]
            );
            return result.rowCount;
        } catch (error) {
            console.error('[ChatService] Error marking messages as read:', error);
            throw error;
        }
    }

    /* Get store information by store ID */
    async getStoreInfo(storeId) {
        try {
            const result = await pool.query(
                `SELECT store_id, store_name, store_logo_path, user_id
                 FROM stores
                 WHERE store_id = $1`,
                [storeId]
            );
            return result.rows[0] || null;
        } catch (error) {
            console.error('[ChatService] Error getting store info:', error);
            throw error;
        }
    }
}

module.exports = new ChatService();