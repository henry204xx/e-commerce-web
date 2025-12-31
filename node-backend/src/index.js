const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const cookieParser = require('cookie-parser');

// Import routes
const adminRoutes = require('./routes/adminRoutes');
const pushRoutes = require('./routes/pushRoutes');
const internalPushRoutes = require('./routes/internalPushRoutes');
const chatRoutes = require('./routes/chatRoutes');
const auctionRoutes = require('./routes/auctionRoutes');

// Import services
const auctionService = require('./services/auctionService');
const AuctionScheduler = require('./services/auctionScheduler');
const pushService = require('./services/pushService');
const chatService = require('./services/chatService');
const { verifySession, extractSessionCookie } = require('./utils/sessionVerifier');

const allowedOrigins = Array.from(
  new Set(
    [
      process.env.FRONTEND_URL || 'http://localhost',
      'http://localhost',
      'http://127.0.0.1',
      process.env.FRONTEND_DEV_URL,
      'http://localhost:5173',
      'http://127.0.0.1:5173',
    ].filter(Boolean)
  )
);

const corsOptions = {
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error(`Origin ${origin} not allowed by CORS`));
  },
  credentials: true,
};

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  path: '/ws',
  cors: corsOptions,
  pingInterval: 25000,    // Send ping every 25 seconds
  pingTimeout: 60000,     // Wait 60 seconds for pong before disconnect
});

// Middleware
app.use(cors(corsOptions));
app.use(express.json());
app.use(cookieParser());

// Make io instance available to routes
app.set('io', io);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'healthy', service: 'node-backend', timestamp: new Date().toISOString() });
});

// API Routes
app.get('/api', (req, res) => {
  res.json({ message: 'Nimonspedia Node.js API', version: '1.0.0' });
});

// Admin routes
app.use('/api/admin', adminRoutes);

// Push notification routes (support both /api/node/push and /api/push to match nginx rewrite)
app.use('/api/node/push', pushRoutes);
app.use('/api/push', pushRoutes);  // After nginx rewrite

app.use('/api/push-internal', internalPushRoutes);  // Renamed to avoid conflict

// Chat API Routes (support both /api/node/chat and /api/chat to match nginx rewrite)
app.use('/api/node/chat', chatRoutes);
app.use('/api/chat', chatRoutes);

// Auction API Routes (support both /api/node/auctions and /api/auctions to match nginx rewrite)
app.use('/api/node/auctions', auctionRoutes);
app.use('/api/auctions', auctionRoutes);

// Initialize auction scheduler
const auctionScheduler = new AuctionScheduler(io);
app.set('auctionScheduler', auctionScheduler);

// WebSocket connection handling
io.on('connection', async (socket) => {
  console.log(`[WebSocket] Client connected: ${socket.id}`);
  console.log(`[WebSocket] Headers:`, socket.handshake.headers.cookie);

  // Verify session
  const sessionCookie = extractSessionCookie(socket);
  console.log(`[WebSocket] Extracted session cookie:`, sessionCookie);

  const user = await verifySession(sessionCookie);

  if (!user) {
    console.log(`[WebSocket] Unauthorized connection: ${socket.id} - No valid session found`);
    socket.emit('error', { message: 'Unauthorized. Please login.' });
    socket.disconnect(true);
    return;
  }

  // Store user data in socket
  socket.user = user;

  // Join user-specific room for notifications
  socket.join(`user-${user.user_id}`);

  socket.on('join-chat-room', async (data) => {
    const { storeId, buyerId } = data;
    const roomId = `${storeId}:${buyerId}`;
    socket.join(roomId);
    console.log(`[WebSocket] User ${socket.user.name} joined room ${roomId}`);
    try {
      const userId = socket.user.user_id;

      // Mark messages as delivered first (for messages sent to this user that haven't been delivered yet)
      const deliveredCount = await chatService.markMessagesAsDelivered(storeId, buyerId, userId);
      if (deliveredCount > 0) {
        console.log(`[WebSocket] Marked ${deliveredCount} messages as delivered in room ${roomId}`);
        io.to(roomId).emit('messages-delivered', { storeId, buyerId, recipientId: userId });
      }

      // Then mark messages as read
      const readCount = await chatService.markMessagesAsRead(storeId, buyerId, userId);
      if (readCount > 0) {
        console.log(`[WebSocket] Marked ${readCount} messages as read in room ${roomId}`);
        io.to(roomId).emit('messages-read', { storeId, buyerId, readerId: userId });
      }
    } catch (error) {
      console.error('[WebSocket] Error in join-chat-room:', error);
    }
  });

  socket.on('send-message', async (data) => {
    const { storeId, buyerId, messageType, content, productId, clientMessageId } = data;
    const roomId = `${storeId}:${buyerId}`;

    if (!storeId || !buyerId || !content || !['text', 'image', 'item_preview'].includes(messageType)) {
      socket.emit('error', { message: 'Invalid message data' });
      return;
    }

    console.log(`[WebSocket] send-message received from ${socket.user.name} (${socket.user.user_id}) in room ${roomId}, clientMessageId: ${clientMessageId}`);

    try {
      const newMessage = await chatService.createMessage(
        storeId, buyerId, socket.user.user_id, messageType, content, productId
      );

      const messageData = {
        ...newMessage,
        senderName: socket.user.name,
        storeId,
        buyerId,
        clientMessageId: clientMessageId || null,
      };

      console.log(`[WebSocket] Broadcasting new-message to room ${roomId}, message_id: ${newMessage.message_id}`);

      // Emit to all clients in the room (including sender)
      io.to(roomId).emit('new-message', messageData);

      // Determine recipient user_id based on sender role
      let recipientUserId = null;
      if (socket.user.role === 'BUYER') {
        const storeInfo = await chatService.getStoreInfo(storeId);
        recipientUserId = storeInfo?.user_id;
      } else if (socket.user.role === 'SELLER') {
        recipientUserId = buyerId;
      }

      // Check if recipient is online (anywhere, not just in room)
      if (recipientUserId) {
        const recipientUserRoom = `user-${recipientUserId}`;
        const recipientSockets = await io.in(recipientUserRoom).fetchSockets();
        const recipientOnline = recipientSockets.length > 0;

        if (recipientOnline) {
          // Mark message as delivered immediately if recipient is online
          console.log(`[WebSocket] Recipient user ${recipientUserId} is online, marking message ${newMessage.message_id} as delivered`);
          await chatService.markMessagesAsDelivered(storeId, buyerId, socket.user.user_id);

          // Emit delivered status to the chat room
          io.to(roomId).emit('messages-delivered', {
            storeId,
            buyerId,
            senderId: socket.user.user_id,
            messageIds: [newMessage.message_id]
          });

          // Also emit to recipient's personal room to update their sidebar
          io.to(recipientUserRoom).emit('messages-delivered', {
            storeId,
            buyerId,
            senderId: socket.user.user_id,
            messageIds: [newMessage.message_id]
          });
        } else {
          console.log(`[WebSocket] Recipient user ${recipientUserId} is offline, message stays undelivered`);
        }
      }

      // Update sidebar for all connected users who have this room
      const roomUpdateData = {
        storeId,
        buyerId,
        lastMessage: content,
        lastMessageAt: newMessage.created_at,
        senderId: socket.user.user_id
      };
      console.log('[WebSocket] Emitting room-updated:', roomUpdateData);

      // Emit to the chat room (for users currently in the room)
      io.to(roomId).emit('room-updated', roomUpdateData);

      // Also emit to sender's personal room (to update their sidebar if they're not in chat page)
      io.to(`user-${socket.user.user_id}`).emit('room-updated', roomUpdateData);

      // Emit to recipient's personal room (to update their sidebar even if not in this room)
      if (recipientUserId) {
        io.to(`user-${recipientUserId}`).emit('room-updated', roomUpdateData);
      }

      // Send push notification to recipient
      let targetUserId = null;
      if (socket.user.role === 'BUYER') {
        const storeInfo = await chatService.getStoreInfo(storeId);
        targetUserId = storeInfo?.user_id;
      } else if (socket.user.role === 'SELLER') {
        targetUserId = buyerId;
      }

      if (targetUserId && targetUserId !== socket.user.user_id) {
        pushService.sendChatNotification(
          targetUserId,
          {
            senderName: socket.user.name,
            message: content,
            storeId: storeId,
            buyerId: buyerId
          }
        ).catch(err => console.error('[Chat] Error sending chat notification:', err));
      }
    } catch (error) {
      console.error('[WebSocket] Error sending message:', error);
      socket.emit('error', { message: error.message || 'Failed to send message' });
    }
  });

  socket.on('mark-as-read', async (data) => {
    const { storeId, buyerId } = data;
    const roomId = `${storeId}:${buyerId}`;
    const userId = socket.user.user_id;

    try {
      console.log(`[WebSocket] mark-as-read from ${socket.user.name} for room ${roomId}`);
      const readCount = await chatService.markMessagesAsRead(storeId, buyerId, userId);
      if (readCount > 0) {
        console.log(`[WebSocket] Marked ${readCount} messages as read`);
        io.to(roomId).emit('messages-read', { storeId, buyerId, readerId: userId });
      }
    } catch (error) {
      console.error('[WebSocket] Error in mark-as-read:', error);
    }
  });

  socket.on('typing', (data) => {
    const { storeId, buyerId, isTyping } = data;
    const roomId = `${storeId}:${buyerId}`;
    socket.to(roomId).emit('typing-status', {
      senderId: socket.user.user_id,
      senderName: socket.user.name,
      isTyping: isTyping,
      storeId,
      buyerId,
    });
  });

  socket.on('leave-chat-room', (data) => {
    const { storeId, buyerId } = data;
    const roomId = `${storeId}:${buyerId}`;
    socket.leave(roomId);
  });

  console.log(`[WebSocket] User ${user.name} (${user.role}) authenticated: ${socket.id}`);

  // Handle join auction room
  socket.on('join-auction', async (data) => {
    const { auctionId } = data;
    socket.join(`auction-${auctionId}`);
    console.log(`[WebSocket] User ${user.name} joined auction ${auctionId}`);

    // Send current auction state
    try {
      const auction = await auctionService.getAuctionById(auctionId);
      const bidCount = await auctionService.getBidCount(auctionId);
      const remainingSeconds = auctionScheduler.getRemainingTime(auctionId);

      socket.emit('auction-state', {
        auction,
        bidCount,
        remainingSeconds,
      });
    } catch (error) {
      console.error('[WebSocket] Error getting auction state:', error);
    }
  });

  // Handle leave auction room
  socket.on('leave-auction', (data) => {
    const { auctionId } = data;
    socket.leave(`auction-${auctionId}`);
    console.log(`[WebSocket] User ${user.name} left auction ${auctionId}`);
  });

  // Handle disconnect
  socket.on('disconnect', async () => {
    console.log(`[WebSocket] User ${user.name} (${user.user_id}) disconnected: ${socket.id}`);

    try {
      // Check if user still has other active connections
      const userRoom = `user-${user.user_id}`;
      const remainingSockets = await io.in(userRoom).fetchSockets();
      const stillOnline = remainingSockets.length > 0;

      if (!stillOnline) {
        console.log(`[WebSocket] User ${user.name} fully offline, downgrading delivered messages`);
        // Downgrade delivered messages to undelivered
        const downgraded = await chatService.downgradeDeliveredMessages(user.user_id);

        // Emit downgrade events to affected rooms
        downgraded.forEach(msg => {
          const roomId = `${msg.store_id}:${msg.buyer_id}`;
          io.to(roomId).emit('messages-undelivered', {
            storeId: msg.store_id,
            buyerId: msg.buyer_id,
            recipientId: user.user_id
          });
        });

        console.log(`[WebSocket] Downgraded ${downgraded.length} messages for user ${user.name}`);
      } else {
        console.log(`[WebSocket] User ${user.name} still has ${remainingSockets.length} active connections`);
      }
    } catch (error) {
      console.error('[WebSocket] Error handling disconnect:', error);
    }
  });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Error:', err);
  res.status(500).json({
    success: false,
    message: 'Terjadi kesalahan pada server'
  });
});

// Start server
const PORT = process.env.PORT || 3111;
server.listen(PORT, () => {
  console.log(`Node.js backend running on port ${PORT}`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);

  // Start auction scheduler
  auctionScheduler.start();
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM signal received: closing HTTP server');
  auctionScheduler.stop();
  server.close(() => {
    console.log('HTTP server closed');
  });
});
