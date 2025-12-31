import React, { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import '../../styles/ChatSidebar.css';

const API_BASE_URL = import.meta.env.VITE_API_NODE_URL || '/api/node';
const resolveImageUrl = (path) => {
    if (!path) return null;
    if (path.startsWith('http://') || path.startsWith('https://')) return path;
    if (path.startsWith('/')) return path;
    const normalized = path.replace(/^uploads\//i, '');
    return `/uploads/${normalized}`;
};

const sanitizeRichText = (content) => {
    if (!content) return '';
    try {
        if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
            return content.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '');
        }
        const parser = new DOMParser();
        const doc = parser.parseFromString(content, 'text/html');
        doc.querySelectorAll('script,style').forEach((node) => node.remove());
        doc.body.querySelectorAll('*').forEach((el) => {
            [...el.attributes].forEach((attr) => {
                if (attr.name.toLowerCase().startsWith('on')) {
                    el.removeAttribute(attr.name);
                }
            });
        });
        return doc.body.innerHTML;
    } catch (error) {
        console.error('[ChatSidebar] Failed to sanitize rich text:', error);
        return content;
    }
};

const createRichTextMarkup = (content) => ({
    __html: sanitizeRichText(content),
});

const ChatSidebar = ({ user, rooms, selectedRoom, onSelectRoom, searchQuery, onSearchChange, loading, onRefresh }) => {
    const [showNewChatModal, setShowNewChatModal] = useState(false);
    const [stores, setStores] = useState([]);
    const [loadingStores, setLoadingStores] = useState(false);
    const [searchDebounce, setSearchDebounce] = useState(searchQuery);
    const getRoomAvatar = useCallback((room) => {
        if (!user) return null;
        if (user.role === 'BUYER') {
            return resolveImageUrl(room.store_logo_path);
        }
        return resolveImageUrl(
            room.buyer_avatar_path ||
            room.buyer_avatar ||
            room.buyer_profile_picture ||
            room.buyer_profile_image ||
            ''
        );
    }, [user]);

    useEffect(() => {
        const timer = setTimeout(() => {
            onSearchChange(searchDebounce);
        }, 300);
        return () => clearTimeout(timer);
    }, [searchDebounce, onSearchChange]);

    const fetchStores = useCallback(async () => {
        try {
            setLoadingStores(true);
            const response = await axios.get('/api/stores', { withCredentials: true });
            const storesPayload = response?.data;
            const normalizedStores = Array.isArray(storesPayload?.data?.stores)
                ? storesPayload.data.stores
                : Array.isArray(storesPayload?.data)
                ? storesPayload.data
                : [];
            setStores(normalizedStores);
        } catch (err) {
            console.error('Failed to fetch stores:', err);
        } finally {
            setLoadingStores(false);
        }
    }, []);

    const handleNewChat = () => {
        setShowNewChatModal(true);
        fetchStores();
    };

    const handleSelectStore = async (store) => {
        try {
            const response = await axios.post(
                `${API_BASE_URL}/chat/rooms`,
                { storeId: store.store_id },
                { withCredentials: true }
            );
            if (response.data.success) {
                setShowNewChatModal(false);
                onRefresh();
                const newRoom = {
                    store_id: store.store_id,
                    buyer_id: user.user_id,
                    store_name: store.store_name,
                    store_logo_path: store.store_logo_path,
                    unread_count: 0
                };
                onSelectRoom(newRoom);
            }
        } catch (err) {
            console.error('Failed to create chat:', err);
        }
    };

    const formatTimestamp = (timestamp) => {
        if (!timestamp) return '';
        const now = new Date();
        const messageDate = new Date(timestamp);
        const diffMs = now - messageDate;
        const diffMins = Math.floor(diffMs / 60000);
        const diffHours = Math.floor(diffMs / 3600000);
        const diffDays = Math.floor(diffMs / 86400000);
        if (diffMins < 1) return 'Baru saja';
        if (diffMins < 60) return `${diffMins} menit lalu`;
        if (diffHours < 24) return `${diffHours} jam lalu`;
        if (diffDays === 1) return 'Kemarin';
        if (diffDays < 7) return `${diffDays} hari lalu`;
        return messageDate.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
    };

    const truncateMessage = (message, maxLength = 50) => {
        if (!message) return 'Belum ada pesan';
        if (message.length <= maxLength) return message;
        return message.substring(0, maxLength) + '...';
    };

    return (
        <div className="chat-sidebar">
            <div className="chat-sidebar-header">
                <h2>Pesan</h2>
                {user && user.role === 'BUYER' && (
                    <button className="new-chat-btn" onClick={handleNewChat} title="Chat Baru">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                            <path d="M12 5v14M5 12h14" strokeWidth="2" strokeLinecap="round"/>
                        </svg>
                    </button>
                )}
            </div>
            <div className="chat-search-box">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" className="search-icon">
                    <circle cx="11" cy="11" r="8" strokeWidth="2"/>
                    <path d="m21 21-4.35-4.35" strokeWidth="2" strokeLinecap="round"/>
                </svg>
                <input
                    type="text"
                    placeholder={user && user.role === 'BUYER' ? "Cari toko..." : "Cari pembeli..."}
                    value={searchDebounce}
                    onChange={(e) => setSearchDebounce(e.target.value)}
                    className="chat-search-input"
                />
            </div>
            <div className="chat-rooms-list">
                {loading ? (
                    <div className="chat-loading-skeleton">
                        {[...Array(5)].map((_, i) => (
                            <div key={i} className="room-skeleton">
                                <div className="skeleton-avatar"></div>
                                <div className="skeleton-content">
                                    <div className="skeleton-line skeleton-name"></div>
                                    <div className="skeleton-line skeleton-message"></div>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : rooms.length === 0 ? (
                    <div className="chat-empty-state">
                        <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" strokeWidth="1.5"/>
                        </svg>
                        <p>Belum ada percakapan</p>
                        {user && user.role === 'BUYER' && (
                            <button className="start-chat-btn" onClick={handleNewChat}>Mulai Chat</button>
                        )}
                    </div>
                ) : (
                    rooms.map((room) => (
                        <div
                            key={`${room.store_id}-${room.buyer_id}`}
                            className={`chat-room-card ${selectedRoom && selectedRoom.store_id === room.store_id && selectedRoom.buyer_id === room.buyer_id ? 'active' : ''}`}
                            onClick={() => onSelectRoom(room)}
                        >
                            <div className="room-avatar">
                                {getRoomAvatar(room) ? (
                                    <img src={getRoomAvatar(room)} alt="Avatar" />
                                ) : (
                                    <div className="avatar-placeholder">
                                        {(user.role === 'BUYER' ? room.store_name : room.buyer_name)?.charAt(0)?.toUpperCase()}
                                    </div>
                                )}
                            </div>
                            <div className="room-info">
                                <div className="room-header">
                                    <h3 className="room-name">
                                        {user && user.role === 'BUYER' ? room.store_name : room.buyer_name}
                                    </h3>
                                    <span className="room-time">{formatTimestamp(room.last_message_at)}</span>
                                </div>
                                <div className="room-message-preview">
                                    <p className="last-message">{truncateMessage(room.last_message_content)}</p>
                                    {room.unread_count > 0 && (
                                        <span className="unread-badge">{room.unread_count > 99 ? '99+' : room.unread_count}</span>
                                    )}
                                </div>
                            </div>
                        </div>
                    ))
                )}
            </div>
            {showNewChatModal && (
                <div className="chat-modal-overlay" onClick={() => setShowNewChatModal(false)}>
                    <div className="chat-modal" onClick={(e) => e.stopPropagation()}>
                        <div className="chat-modal-header">
                            <h3>Pilih Toko</h3>
                            <button className="modal-close-btn" onClick={() => setShowNewChatModal(false)}>
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                                    <path d="M18 6L6 18M6 6l12 12" strokeWidth="2" strokeLinecap="round"/>
                                </svg>
                            </button>
                        </div>
                        <div className="chat-modal-body">
                            {loadingStores ? (
                                <div className="modal-loading">Memuat toko...</div>
                            ) : stores.length === 0 ? (
                                <div className="modal-empty">Tidak ada toko tersedia</div>
                            ) : (
                                <div className="stores-list">
                                    {stores.map((store) => (
                                        <div key={store.store_id} className="store-item" onClick={() => handleSelectStore(store)}>
                                            <div className="store-avatar">
                                                {resolveImageUrl(store.store_logo_path) ? (
                                                    <img src={resolveImageUrl(store.store_logo_path)} alt={store.store_name} />
                                                ) : (
                                                    <div className="avatar-placeholder">{store.store_name.charAt(0).toUpperCase()}</div>
                                                )}
                                            </div>
                                            <div className="store-info">
                                                <h4>{store.store_name}</h4>
                                                {(store.store_description || store.description) && (
                                                    <div
                                                        className="store-description"
                                                        dangerouslySetInnerHTML={createRichTextMarkup(
                                                            store.store_description || store.description
                                                        )}
                                                    />
                                                )}
                                            </div>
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

export default ChatSidebar;
