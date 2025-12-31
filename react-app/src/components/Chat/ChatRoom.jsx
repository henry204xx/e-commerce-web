import { useState, useEffect, useRef, useCallback } from 'react';
import axios from 'axios';
import '../../styles/ChatRoom.css';

const API_BASE_URL = import.meta.env.VITE_API_NODE_URL || '/api/node';
const PENDING_QUEUE_KEY = 'chat_pending_messages';

const resolveMediaUrl = (path) => {
    if (!path) return null;
    if (path.startsWith('http://') || path.startsWith('https://')) return path;
    if (path.startsWith('/')) return path;
    if (path.startsWith('data:')) return path;
    const normalized = path.replace(/^uploads\//i, '');
    return `/uploads/${normalized}`;
};

const generateClientMessageId = () => `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const loadPendingQueue = () => {
    if (typeof window === 'undefined') return [];
    try {
        const raw = window.localStorage.getItem(PENDING_QUEUE_KEY);
        return raw ? JSON.parse(raw) : [];
    } catch {
        return [];
    }
};

const savePendingQueue = (queue) => {
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.setItem(PENDING_QUEUE_KEY, JSON.stringify(queue));
    } catch (error) {
        console.error('[ChatRoom] Failed to persist pending queue:', error);
    }
};

const fileToDataUrl = (file) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
});

const dataUrlToBlob = (dataUrl) => {
    const [metadata, base64Data] = dataUrl.split(',');
    const match = metadata.match(/data:(.*);base64/);
    const mime = match ? match[1] : 'application/octet-stream';
    const byteString = atob(base64Data);
    const len = byteString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i += 1) {
        bytes[i] = byteString.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
};

const ChatRoom = ({ user, room, socket, connected, onBack }) => {
    const [messages, setMessages] = useState([]);
    const [inputMessage, setInputMessage] = useState('');
    const [loading, setLoading] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [hasMore, setHasMore] = useState(true);
    const [typingStatus, setTypingStatus] = useState(null);
    const [showProductModal, setShowProductModal] = useState(false);
    const [products, setProducts] = useState([]);
    const [uploadingImage, setUploadingImage] = useState(false);

    const messagesEndRef = useRef(null);
    const messagesContainerRef = useRef(null);
    const typingTimeoutRef = useRef(null);
    const fileInputRef = useRef(null);
    const isInitialLoad = useRef(true);
    const oldestCursor = useRef(null);

    const isAuthenticated = Boolean(user);
    const isOnline = Boolean(connected && isAuthenticated && socket);

    const scrollToBottom = useCallback(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, []);

    const normalizeMessage = useCallback((msg) => {
        // Don't override localStatus if it already exists (for optimistic messages)
        if (msg.localStatus) {
            return msg;
        }
        return {
            ...msg,
            localStatus: msg.sender_id === user?.user_id ? 'delivered' : 'received'
        };
    }, [user]);

    const normalizeBatch = useCallback((batch) => batch.map(normalizeMessage), [normalizeMessage]);

    const getMessageStatusMeta = useCallback((msg) => {
        if (!user || msg.sender_id !== user.user_id) return null;

        // Local status for optimistic updates (queued, sending)
        if (msg.localStatus === 'queued' || msg.localStatus === 'sending') {
            return { label: '\u2713', variant: 'single' };
        }

        // Server statuses
        // 1. Read (blue double checkmark) - highest priority
        if (msg.is_read) {
            return { label: '\u2713\u2713', variant: 'read' };
        }

        // 2. Delivered but not read (gray double checkmark)
        if (msg.delivered_at) {
            return { label: '\u2713\u2713', variant: 'double' };
        }

        // 3. Sent but not delivered (gray single checkmark)
        return { label: '\u2713', variant: 'single' };
    }, [user]);

    const queuePendingMessage = useCallback((entry) => {
        const queue = loadPendingQueue();
        queue.push(entry);
        savePendingQueue(queue);
    }, []);

    const addOptimisticMessage = useCallback((messageType, content, productId = null, options = {}) => {
        if (!room || !user) return null;
        const clientMessageId = options.clientMessageId || generateClientMessageId();
        const optimisticMessage = {
            message_id: clientMessageId,
            clientMessageId,
            store_id: room.store_id,
            buyer_id: room.buyer_id,
            sender_id: user.user_id,
            message_type: messageType,
            content,
            product_id: productId,
            is_read: false,
            created_at: new Date().toISOString(),
            localStatus: options.localStatus || 'sending'
        };
        setMessages(prev => {
            if (options.clientMessageId && prev.some(msg => msg.clientMessageId === options.clientMessageId)) {
                return prev;
            }
            return [...prev, optimisticMessage];
        });
        setTimeout(scrollToBottom, 100);
        return clientMessageId;
    }, [room, user, scrollToBottom]);

    const updateLocalMessage = useCallback((clientMessageId, updater) => {
        if (!clientMessageId) return;
        setMessages(prev =>
            prev.map(msg => (msg.clientMessageId === clientMessageId ? { ...msg, ...updater(msg) } : msg))
        );
    }, []);

    const flushPendingMessages = useCallback(async () => {
        if (!room || !isOnline || !socket) return;
        const queue = loadPendingQueue();
        if (!queue.length) return;

        const remaining = [];

        for (const entry of queue) {
            if (entry.storeId === room.store_id && entry.buyerId === room.buyer_id) {
                try {
                    let content = entry.content;
                    if (entry.messageType === 'image' && entry.isBase64) {
                        const blob = dataUrlToBlob(entry.content);
                        const formData = new FormData();
                        formData.append('image', blob, entry.fileName || 'chat-upload.png');
                        const response = await axios.post('/api/upload/chat-image', formData, {
                            headers: { 'Content-Type': 'multipart/form-data' },
                            withCredentials: true
                        });
                        if (!response.data?.success) {
                            throw new Error('Upload failed');
                        }
                        content = response.data.data.path;
                        updateLocalMessage(entry.id, () => ({ content }));
                    }

                    updateLocalMessage(entry.id, () => ({ localStatus: 'sending' }));

                    socket.emit('send-message', {
                        storeId: room.store_id,
                        buyerId: room.buyer_id,
                        messageType: entry.messageType,
                        content,
                        productId: entry.productId || null,
                        clientMessageId: entry.id
                    });
                } catch (error) {
                    console.error('[ChatRoom] Failed to flush pending message:', error);
                    remaining.push(entry);
                }
            } else {
                remaining.push(entry);
            }
        }

        savePendingQueue(remaining);
    }, [room, isOnline, socket, updateLocalMessage]);

    const fetchMessages = useCallback(async (cursor = null) => {
        if (!room) return;
        try {
            if (cursor) {
                setLoadingMore(true);
            } else {
                setLoading(true);
            }
            const response = await axios.get(
                `${API_BASE_URL}/chat/history/${room.store_id}/${room.buyer_id}`,
                {
                    params: { limit: 50, cursor },
                    withCredentials: true
                }
            );
            if (response.data.success) {
                const rawMessages = response.data.data.messages || [];
                const newMessages = normalizeBatch(rawMessages);
                if (cursor) {
                    setMessages(prev => [...newMessages, ...prev]);
                } else {
                    setMessages(newMessages);
                    isInitialLoad.current = true;
                }
                if (newMessages.length > 0) {
                    oldestCursor.current = newMessages[0].created_at;
                }
                setHasMore(newMessages.length === 50);
            }
        } catch (err) {
            console.error('Failed to fetch messages:', err);
        } finally {
            setLoading(false);
            setLoadingMore(false);
        }
    }, [room, normalizeBatch]);

    useEffect(() => {
        if (room) {
            oldestCursor.current = null;
            isInitialLoad.current = true;
            setHasMore(true);
            fetchMessages();
        } else {
            setMessages([]);
        }
    }, [room, fetchMessages]);

    useEffect(() => {
        if (isOnline) {
            flushPendingMessages();
        }
    }, [isOnline, flushPendingMessages]);

    useEffect(() => {
        if (!socket || !room || !isOnline) return;
        socket.emit('join-chat-room', {
            storeId: room.store_id,
            buyerId: room.buyer_id
        });
        return () => {
            socket.emit('leave-chat-room', {
                storeId: room.store_id,
                buyerId: room.buyer_id
            });
        };
    }, [socket, room, isOnline]);

    useEffect(() => {
        if (isInitialLoad.current && messages.length > 0) {
            setTimeout(scrollToBottom, 100);
            isInitialLoad.current = false;
        }
    }, [messages, scrollToBottom]);

    useEffect(() => {
        if (!socket) return;
        const handleNewMessage = (data) => {
            if (data.storeId === room?.store_id && data.buyerId === room?.buyer_id) {
                console.log('[ChatRoom] new-message received:', data);
                const normalizedData = normalizeMessage({
                    ...data,
                    created_at: data.created_at || new Date().toISOString()
                });

                // If message is from other user and we're in this room, mark as read immediately
                if (data.sender_id !== user?.user_id && socket && room) {
                    console.log('[ChatRoom] Auto-marking message as read (active in room)');
                    // Emit read event to server
                    socket.emit('mark-as-read', {
                        storeId: room.store_id,
                        buyerId: room.buyer_id
                    });
                }

                setMessages(prev => {
                    // First, try to find by clientMessageId (for optimistic updates)
                    if (normalizedData.clientMessageId) {
                        const clientIndex = prev.findIndex(msg => msg.clientMessageId === normalizedData.clientMessageId);
                        if (clientIndex !== -1) {
                            // Replace optimistic message with server message
                            const updated = [...prev];
                            updated[clientIndex] = { ...prev[clientIndex], ...normalizedData };
                            console.log('[ChatRoom] Replaced optimistic message with server message');
                            return updated;
                        }
                    }

                    // Check if message already exists by message_id
                    if (normalizedData.message_id) {
                        const exists = prev.some(msg => msg.message_id === normalizedData.message_id);
                        if (exists) {
                            console.log('[ChatRoom] Message already exists, skipping');
                            return prev;
                        }
                    }

                    // Add new message
                    console.log('[ChatRoom] Adding new message');
                    return [...prev, normalizedData];
                });
                setTimeout(scrollToBottom, 100);
            }
        };

        const handleMessagesDelivered = (data) => {
            if (data.storeId === room?.store_id && data.buyerId === room?.buyer_id) {
                console.log('[ChatRoom] messages-delivered event received');
                setMessages(prev =>
                    prev.map(msg => {
                        // Mark messages as delivered if they were sent by current user and not yet delivered
                        if (msg.sender_id === user?.user_id && !msg.delivered_at) {
                            return { ...msg, delivered_at: new Date().toISOString() };
                        }
                        return msg;
                    })
                );
            }
        };

        const handleMessagesRead = (data) => {
            if (data.storeId === room?.store_id && data.buyerId === room?.buyer_id) {
                console.log('[ChatRoom] messages-read event received');
                setMessages(prev =>
                    prev.map(msg => {
                        // Mark messages as read if they were sent by current user
                        if (msg.sender_id === user?.user_id && !msg.is_read) {
                            return { ...msg, is_read: true };
                        }
                        return msg;
                    })
                );
            }
        };

        const handleMessagesUndelivered = (data) => {
            if (data.storeId === room?.store_id && data.buyerId === room?.buyer_id) {
                console.log('[ChatRoom] messages-undelivered event received (recipient went offline)');
                setMessages(prev =>
                    prev.map(msg => {
                        // Downgrade delivered messages to undelivered if sent by current user
                        if (msg.sender_id === user?.user_id && msg.delivered_at && !msg.is_read) {
                            return { ...msg, delivered_at: null };
                        }
                        return msg;
                    })
                );
            }
        };

        socket.on('new-message', handleNewMessage);
        socket.on('messages-delivered', handleMessagesDelivered);
        socket.on('messages-read', handleMessagesRead);
        socket.on('messages-undelivered', handleMessagesUndelivered);

        return () => {
            socket.off('new-message', handleNewMessage);
            socket.off('messages-delivered', handleMessagesDelivered);
            socket.off('messages-read', handleMessagesRead);
            socket.off('messages-undelivered', handleMessagesUndelivered);
        };
    }, [socket, room, normalizeMessage, scrollToBottom, user]);

    useEffect(() => {
        if (!socket) return;
        const handleTypingStatus = (data) => {
            if (data.storeId === room?.store_id && data.buyerId === room?.buyer_id) {
                if (data.senderId !== user?.user_id) {
                    setTypingStatus(data.isTyping ? data.senderName : null);
                    if (data.isTyping) {
                        setTimeout(() => setTypingStatus(null), 3000);
                    }
                }
            }
        };
        socket.on('typing-status', handleTypingStatus);
        return () => socket.off('typing-status', handleTypingStatus);
    }, [socket, room, user]);

    const handleScroll = () => {
        if (!messagesContainerRef.current || loading || loadingMore || !hasMore) return;
        const { scrollTop } = messagesContainerRef.current;
        if (scrollTop === 0) {
            const prevScrollHeight = messagesContainerRef.current.scrollHeight;
            fetchMessages(oldestCursor.current).then(() => {
                setTimeout(() => {
                    if (messagesContainerRef.current) {
                        const newScrollHeight = messagesContainerRef.current.scrollHeight;
                        messagesContainerRef.current.scrollTop = newScrollHeight - prevScrollHeight;
                    }
                }, 100);
            });
        }
    };

    const handleTyping = () => {
        if (!socket || !room || !isAuthenticated) return;
        socket.emit('typing', {
            storeId: room.store_id,
            buyerId: room.buyer_id,
            isTyping: true
        });
        if (typingTimeoutRef.current) {
            clearTimeout(typingTimeoutRef.current);
        }
        typingTimeoutRef.current = setTimeout(() => {
            socket.emit('typing', {
                storeId: room.store_id,
                buyerId: room.buyer_id,
                isTyping: false
            });
        }, 3000);
    };

    const handleSendMessage = async (e) => {
        e.preventDefault();
        if (!inputMessage.trim() || !room || !isAuthenticated) return;
        const messageContent = inputMessage.trim();
        setInputMessage('');

        if (!isOnline || !socket) {
            const entry = {
                id: generateClientMessageId(),
                storeId: room.store_id,
                buyerId: room.buyer_id,
                messageType: 'text',
                content: messageContent,
                createdAt: new Date().toISOString()
            };
            queuePendingMessage(entry);
            addOptimisticMessage('text', messageContent, null, {
                localStatus: 'queued',
                clientMessageId: entry.id
            });
            return;
        }

        const clientMessageId = addOptimisticMessage('text', messageContent);
        socket.emit('send-message', {
            storeId: room.store_id,
            buyerId: room.buyer_id,
            messageType: 'text',
            content: messageContent,
            productId: null,
            clientMessageId
        });
        if (typingTimeoutRef.current) {
            clearTimeout(typingTimeoutRef.current);
        }
        socket.emit('typing', {
            storeId: room.store_id,
            buyerId: room.buyer_id,
            isTyping: false
        });
    };

    const handleImageUpload = async (e) => {
        const file = e.target.files?.[0];
        if (!file || !room || !isAuthenticated) return;
        if (!file.type.startsWith('image/')) {
            alert('Hanya file gambar yang diperbolehkan');
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            alert('Ukuran file maksimal 5MB');
            return;
        }
        try {
            setUploadingImage(true);

            if (!isOnline || !socket) {
                const dataUrl = await fileToDataUrl(file);
                const entry = {
                    id: generateClientMessageId(),
                    storeId: room.store_id,
                    buyerId: room.buyer_id,
                    messageType: 'image',
                    content: dataUrl,
                    fileName: file.name,
                    fileType: file.type,
                    createdAt: new Date().toISOString(),
                    isBase64: true
                };
                queuePendingMessage(entry);
                addOptimisticMessage('image', dataUrl, null, {
                    localStatus: 'queued',
                    clientMessageId: entry.id
                });
                return;
            }

            const formData = new FormData();
            formData.append('image', file);
            const response = await axios.post('/api/upload/chat-image', formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
                withCredentials: true
            });
            if (response.data.success) {
                const imagePath = response.data.data.path;
                const clientMessageId = addOptimisticMessage('image', imagePath);
                socket.emit('send-message', {
                    storeId: room.store_id,
                    buyerId: room.buyer_id,
                    messageType: 'image',
                    content: imagePath,
                    productId: null,
                    clientMessageId
                });
            } else {
                throw new Error('Upload gagal');
            }
        } catch (err) {
            console.error('Failed to upload image:', err);
            alert('Gagal mengunggah gambar');
        } finally {
            setUploadingImage(false);
            if (fileInputRef.current) {
                fileInputRef.current.value = '';
            }
        }
    };

    const fetchProducts = useCallback(async () => {
        if (!room) return;
        console.log('[ChatRoom] Fetching products for store:', room.store_id);
        try {
            const response = await axios.get(`/api/stores/${room.store_id}/products`, {
                params: { limit: 50 },
                withCredentials: true
            });
            console.log('[ChatRoom] Products API response:', response.data);
            if (response.data.success) {
                const productsData = (response.data.data.items || []).map(product => ({
                    product_id: product.product_id,
                    name: product.product_name,
                    price: product.price,
                    image_path: product.main_image_path
                }));
                console.log('[ChatRoom] Mapped products:', productsData);
                setProducts(productsData);
            } else {
                console.error('[ChatRoom] API returned success=false:', response.data);
            }
        } catch (err) {
            console.error('Failed to fetch products:', err);
        }
    }, [room]);

    const handleSendProduct = async (product) => {
        if (!room || !isAuthenticated) return;

        // Create content with product info
        const content = JSON.stringify({
            name: product.name,
            price: product.price,
            image_path: product.image_path || product.imagePath
        });

        if (!isOnline || !socket) {
            const entry = {
                id: generateClientMessageId(),
                storeId: room.store_id,
                buyerId: room.buyer_id,
                messageType: 'item_preview',
                content,
                productId: product.product_id,
                createdAt: new Date().toISOString()
            };
            queuePendingMessage(entry);
            addOptimisticMessage('item_preview', content, product.product_id, {
                localStatus: 'queued',
                clientMessageId: entry.id
            });
            setShowProductModal(false);
            return;
        }

        const clientMessageId = addOptimisticMessage('item_preview', content, product.product_id);
        socket.emit('send-message', {
            storeId: room.store_id,
            buyerId: room.buyer_id,
            messageType: 'item_preview',
            content,
            productId: product.product_id,
            clientMessageId
        });
        setShowProductModal(false);
    };

    const formatTime = (timestamp) => {
        const date = new Date(timestamp);
        return date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    };

    const formatDateSeparator = (timestamp) => {
        if (!timestamp) return '';
        const date = new Date(timestamp);
        const today = new Date();
        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);

        // Reset time to compare only dates
        today.setHours(0, 0, 0, 0);
        yesterday.setHours(0, 0, 0, 0);
        date.setHours(0, 0, 0, 0);

        if (date.getTime() === today.getTime()) {
            return 'Hari Ini';
        } else if (date.getTime() === yesterday.getTime()) {
            return 'Kemarin';
        } else {
            return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
        }
    };

    const shouldShowDateSeparator = (currentMsg, prevMsg) => {
        if (!prevMsg) return true;

        const currentDate = new Date(currentMsg.created_at);
        const prevDate = new Date(prevMsg.created_at);

        currentDate.setHours(0, 0, 0, 0);
        prevDate.setHours(0, 0, 0, 0);

        return currentDate.getTime() !== prevDate.getTime();
    };

    const renderMessage = (msg) => {
        const isOwn = msg.sender_id === user.user_id;
        const statusMeta = getMessageStatusMeta(msg);
        const key = msg.message_id || msg.clientMessageId;
        return (
            <div key={key} className={`chat-message ${isOwn ? 'own' : 'other'}`}>
                <div className="message-content">
                    {msg.message_type === 'text' && (
                        <div className="message-bubble">
                            <p>{msg.content}</p>
                            <span className="message-time">{formatTime(msg.created_at)}</span>
                            {statusMeta && (
                                <span className={`message-status ${statusMeta.variant}`}>{statusMeta.label}</span>
                            )}
                        </div>
                    )}
                    {msg.message_type === 'image' && (
                        <div className="message-image">
                            {resolveMediaUrl(msg.content) && (
                                <img src={resolveMediaUrl(msg.content)} alt="Chat" />
                            )}
                            <span className="message-time">{formatTime(msg.created_at)}</span>
                            {statusMeta && (
                                <span className={`message-status ${statusMeta.variant}`}>{statusMeta.label}</span>
                            )}
                        </div>
                    )}
                    {msg.message_type === 'item_preview' && (() => {
                        let productData;
                        try {
                            productData = JSON.parse(msg.content);
                        } catch {
                            // Fallback for old format
                            productData = { name: msg.content };
                        }
                        return (
                            <div className="message-product">
                                <div className="product-preview-card">
                                    {productData.image_path && (
                                        <div className="product-preview-image">
                                            <img src={resolveMediaUrl(productData.image_path)} alt={productData.name} />
                                        </div>
                                    )}
                                    <div className="product-preview-info">
                                        <p className="product-name">{productData.name}</p>
                                        {productData.price && (
                                            <p className="product-price">Rp {Number(productData.price).toLocaleString('id-ID')}</p>
                                        )}
                                    </div>
                                    {msg.product_id && (
                                        <a href={`http://localhost/product-detail?id=${msg.product_id}`} className="view-product-link" target="_blank" rel="noopener noreferrer">
                                            Lihat Produk →
                                        </a>
                                    )}
                                </div>
                                <span className="message-time">{formatTime(msg.created_at)}</span>
                                {statusMeta && (
                                    <span className={`message-status ${statusMeta.variant}`}>{statusMeta.label}</span>
                                )}
                            </div>
                        );
                    })()}
                </div>
            </div>
        );
    };

    if (!room) {
        return (
            <div className="chat-room-empty">
                <svg width="80" height="80" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" strokeWidth="1.5"/>
                    <path d="M9 10h.01M15 10h.01M9 14h6" strokeWidth="2" strokeLinecap="round"/>
                </svg>
                <p>Pilih chat untuk memulai percakapan</p>
            </div>
        );
    }

    return (
        <div className="chat-room">
            <div className="chat-room-header">
                {onBack && (
                    <button className="back-button" onClick={onBack} title="Kembali">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                            <path d="M19 12H5M12 19l-7-7 7-7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
                    </button>
                )}
                <div className="room-header-info">
                    <div className="room-avatar-small">
                        {resolveMediaUrl(
                            user.role === 'BUYER'
                                ? room.store_logo_path
                                : room.buyer_avatar_path || room.buyer_avatar
                        ) ? (
                            <img
                                src={resolveMediaUrl(
                                    user.role === 'BUYER'
                                        ? room.store_logo_path
                                        : room.buyer_avatar_path || room.buyer_avatar
                                )}
                                alt="Avatar"
                            />
                        ) : (
                            <div className="avatar-placeholder-small">
                                {(user.role === 'BUYER' ? room.store_name : room.buyer_name)?.charAt(0)?.toUpperCase()}
                            </div>
                        )}
                    </div>
                    <div>
                        <h3>{user.role === 'BUYER' ? room.store_name : room.buyer_name}</h3>
                        {isOnline ? (
                            <span className="status-online">Terhubung</span>
                        ) : (
                            <span className="status-offline">Offline</span>
                        )}
                    </div>
                </div>
            </div>
            <div className="chat-messages-container" ref={messagesContainerRef} onScroll={handleScroll}>
                {loadingMore && (
                    <div className="loading-more">
                        <div className="spinner-small"></div>
                        <span>Memuat pesan...</span>
                    </div>
                )}
                {loading ? (
                    <div className="chat-loading-skeleton">
                        {[...Array(5)].map((_, i) => (
                            <div key={i} className={`message-skeleton ${i % 2 === 0 ? 'own' : 'other'}`}>
                                <div className="skeleton-bubble"></div>
                            </div>
                        ))}
                    </div>
                ) : messages.length === 0 ? (
                    <div className="chat-empty-messages">
                        <p>Belum ada pesan. Mulai percakapan!</p>
                    </div>
                ) : (
                    messages.map((msg, index) => {
                        const prevMsg = index > 0 ? messages[index - 1] : null;
                        const showDateSeparator = shouldShowDateSeparator(msg, prevMsg);
                        return (
                            <div key={msg.message_id || msg.clientMessageId}>
                                {showDateSeparator && (
                                    <div className="date-separator">
                                        <span className="date-separator-text">{formatDateSeparator(msg.created_at)}</span>
                                    </div>
                                )}
                                {renderMessage(msg)}
                            </div>
                        );
                    })
                )}
                {typingStatus && (
                    <div className="typing-indicator">
                        <span>{typingStatus} sedang mengetik...</span>
                        <div className="typing-dots">
                            <span></span>
                            <span></span>
                            <span></span>
                        </div>
                    </div>
                )}
                <div ref={messagesEndRef} />
            </div>
            <div className="chat-input-container">
                <input
                    type="file"
                    ref={fileInputRef}
                    accept="image/*"
                    onChange={handleImageUpload}
                    style={{ display: 'none' }}
                />
                <button
                    className="chat-action-btn"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={!isAuthenticated || uploadingImage}
                    title="Kirim Gambar"
                >
                    {uploadingImage ? (
                        <div className="spinner-small"></div>
                    ) : (
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                            <rect x="3" y="3" width="18" height="18" rx="2" strokeWidth="2"/>
                            <circle cx="8.5" cy="8.5" r="1.5" fill="currentColor"/>
                            <path d="m21 15-5-5L5 21" strokeWidth="2" strokeLinecap="round"/>
                        </svg>
                    )}
                </button>
                <button
                    className="chat-action-btn"
                    onClick={() => {
                        setShowProductModal(true);
                        fetchProducts();
                    }}
                    disabled={!isAuthenticated}
                    title="Kirim Produk"
                >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                        <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" strokeWidth="2"/>
                        <line x1="3" y1="6" x2="21" y2="6" strokeWidth="2"/>
                        <path d="M16 10a4 4 0 0 1-8 0" strokeWidth="2"/>
                    </svg>
                </button>
                <form onSubmit={handleSendMessage} className="chat-input-form">
                    <input
                        type="text"
                        value={inputMessage}
                        onChange={(e) => {
                            setInputMessage(e.target.value);
                            handleTyping();
                        }}
                        placeholder="Ketik pesan..."
                        className="chat-input"
                        disabled={!isAuthenticated}
                    />
                    <button
                        type="submit"
                        className="chat-send-btn"
                        disabled={!isAuthenticated || !inputMessage.trim()}
                    >
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/>
                        </svg>
                    </button>
                </form>
            </div>
            {showProductModal && (
                <div className="chat-modal-overlay" onClick={() => setShowProductModal(false)}>
                    <div className="chat-modal" onClick={(e) => e.stopPropagation()}>
                        <div className="chat-modal-header">
                            <h3>Pilih Produk</h3>
                            <button className="modal-close-btn" onClick={() => setShowProductModal(false)}>
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                                    <path d="M18 6L6 18M6 6l12 12" strokeWidth="2" strokeLinecap="round"/>
                                </svg>
                            </button>
                        </div>
                        <div className="chat-modal-body">
                            {products.length === 0 ? (
                                <div className="modal-empty">Tidak ada produk tersedia</div>
                            ) : (
                                <div className="products-grid">
                                    {products.map((product) => (
                                        <div
                                            key={product.product_id}
                                            className="product-card"
                                            onClick={() => handleSendProduct(product)}
                                        >
                                            {(product.image_path || product.imagePath) ? (
                                                <img
                                                    src={resolveMediaUrl(product.image_path || product.imagePath)}
                                                    alt={product.name}
                                                    onError={(e) => {
                                                        e.target.style.display = 'none';
                                                    }}
                                                />
                                            ) : (
                                                <div className="product-placeholder">
                                                    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                                                        <rect x="3" y="3" width="18" height="18" rx="2" strokeWidth="2"/>
                                                        <circle cx="8.5" cy="8.5" r="1.5" fill="currentColor"/>
                                                        <path d="m21 15-5-5L5 21" strokeWidth="2" strokeLinecap="round"/>
                                                    </svg>
                                                </div>
                                            )}
                                            <h4>{product.name}</h4>
                                            <p className="product-price">Rp {Number(product.price || 0).toLocaleString('id-ID')}</p>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ChatRoom;
