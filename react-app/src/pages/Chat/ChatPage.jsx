import { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import axios from 'axios';
import useWebSocket from '../../hooks/useWebSocket';
import Navbar from '../../components/Navbar';
import ChatSidebar from '../../components/Chat/ChatSidebar';
import ChatRoom from '../../components/Chat/ChatRoom';
import '../../styles/ChatPage.css';

const API_BASE_URL = import.meta.env.VITE_API_NODE_URL || '/api/node';

const ChatPage = () => {
    const [searchParams, setSearchParams] = useSearchParams();
    const [user, setUser] = useState(null);
    const [rooms, setRooms] = useState([]);
    const [selectedRoom, setSelectedRoom] = useState(null);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [cartCount, setCartCount] = useState(0);
    const [balance, setBalance] = useState(0);
    const storeIdParam = searchParams.get('store_id');
    const { socket, isConnected } = useWebSocket();

    // Use ref to track selectedRoom without causing re-renders in socket listeners
    const selectedRoomRef = useRef(null);

    // Update ref whenever selectedRoom changes
    useEffect(() => {
        selectedRoomRef.current = selectedRoom;
    }, [selectedRoom]);

    useEffect(() => {
        const fetchUser = async () => {
            try {
                const response = await axios.get('/api/user/me', { withCredentials: true });
                if (response.data.success && response.data.data.user) {
                    setUser(response.data.data.user);
                    setBalance(response.data.data.user.balance || 0);
                    // Fetch cart count after user is loaded
                    fetchCartCount();
                } else {
                    window.location.href = '/login';
                }
            } catch (err) {
                console.error('Failed to fetch user:', err);
                window.location.href = '/login';
            }
        };

        const fetchCartCount = async () => {
            try {
                const response = await axios.get('/api/cart', { withCredentials: true });
                if (response.data.success && response.data.data) {
                    const stores = response.data.data.stores || [];
                    let uniqueItems = 0;
                    stores.forEach(store => {
                        uniqueItems += store.items.length;
                    });
                    setCartCount(uniqueItems);
                }
            } catch (error) {
                console.error('Error fetching cart count:', error);
            }
        };

        fetchUser();
    }, []);

    const handleLogout = async () => {
        try {
            const response = await fetch('/api/auth/logout', {
                method: 'POST',
                credentials: 'include'
            });
            
            if (response.ok) {
                window.location.href = '/login';
            }
        } catch (error) {
            console.error('Logout error:', error);
            window.location.href = '/login';
        }
    };

    const fetchRooms = useCallback(async () => {
        if (!user) return;
        try {
            setLoading(true);
            const response = await axios.get(`${API_BASE_URL}/chat/rooms`, {
                params: { search: searchQuery },
                withCredentials: true
            });
            if (response.data.success) {
                setRooms(response.data.data.rooms);
            }
        } catch (err) {
            console.error('Failed to fetch chat rooms:', err);
        } finally {
            setLoading(false);
        }
    }, [user, searchQuery]);

    useEffect(() => {
        if (user) {
            fetchRooms();
        }
    }, [user, fetchRooms]);

    useEffect(() => {
        if (storeIdParam && user && user.role === 'BUYER') {
            const openChatWithStore = async () => {
                try {
                    const response = await axios.post(
                        `${API_BASE_URL}/chat/rooms`,
                        { storeId: parseInt(storeIdParam) },
                        { withCredentials: true }
                    );
                    if (response.data.success) {
                        const newRoom = {
                            store_id: parseInt(storeIdParam),
                            buyer_id: user.user_id,
                            store_name: response.data.data.storeName || 'Toko',
                            store_logo_path: response.data.data.storeLogo || null,
                            unread_count: 0,
                            buyer_name: user.name
                        };
                        setSelectedRoom(newRoom);
                        setRooms(prev => {
                            const exists = prev.some(
                                room =>
                                    room.store_id === newRoom.store_id &&
                                    room.buyer_id === newRoom.buyer_id
                            );
                            if (exists) return prev;
                            return [
                                {
                                    ...newRoom,
                                    last_message_content: '',
                                    last_message_at: null
                                },
                                ...prev
                            ];
                        });
                        fetchRooms();
                    }
                } catch (err) {
                    console.error('Failed to create chat room:', err);
                }
            };
            openChatWithStore();
        }
    }, [storeIdParam, user, fetchRooms]);

    useEffect(() => {
        if (!selectedRoom) return;
        const enriched = rooms.find(
            room =>
                room.store_id === selectedRoom.store_id &&
                room.buyer_id === selectedRoom.buyer_id
        );
        if (!enriched) return;

        const needsMetadataUpdate =
            (enriched.store_logo_path && enriched.store_logo_path !== selectedRoom.store_logo_path) ||
            (enriched.store_name && enriched.store_name !== selectedRoom.store_name) ||
            (enriched.buyer_name && enriched.buyer_name !== selectedRoom.buyer_name);

        if (needsMetadataUpdate) {
            setSelectedRoom(prev => ({ ...prev, ...enriched }));
        }
    }, [rooms, selectedRoom]);

    useEffect(() => {
        if (!socket) return;

        const handleRoomUpdated = (data) => {
            console.log('[ChatPage] room-updated event received:', data);

            // Use functional update to avoid dependency on selectedRoom
            setRooms(prevRooms => {
                let roomFound = false;
                const updatedRooms = prevRooms.map(room => {
                    if (room.store_id === data.storeId && room.buyer_id === data.buyerId) {
                        roomFound = true;

                        // Check if this room is currently selected by comparing IDs using ref
                        const currentlySelected = selectedRoomRef.current;
                        const isCurrentlySelected = currentlySelected?.store_id === data.storeId && currentlySelected?.buyer_id === data.buyerId;
                        const isOwnMessage = data.senderId === user?.user_id;

                        return {
                            ...room,
                            last_message_content: data.lastMessage,
                            last_message_at: data.lastMessageAt,
                            // Only increment unread count if:
                            // 1. Room is not currently selected
                            // 2. Message is not from current user
                            // Ensure unread_count is always a number
                            unread_count: isCurrentlySelected || isOwnMessage
                                ? parseInt(room.unread_count) || 0
                                : (parseInt(room.unread_count) || 0) + 1
                        };
                    }
                    return room;
                });

                if (!roomFound) {
                    console.log('[ChatPage] Room not found in sidebar, fetching rooms...');
                    fetchRooms();
                    return prevRooms;
                }

                // Sort by last_message_at (newest first)
                const sortedRooms = updatedRooms.sort((a, b) => {
                    const timeA = new Date(a.last_message_at || 0).getTime();
                    const timeB = new Date(b.last_message_at || 0).getTime();
                    return timeB - timeA;
                });
                console.log('[ChatPage] Rooms sorted, newest first:', sortedRooms.map(r => ({
                    store: r.store_name || r.buyer_name,
                    time: r.last_message_at
                })));
                return sortedRooms;
            });
        };

        const handleNewMessage = (data) => {
            // This is now primarily for handling sender_id info
            if (data.sender_id) {
                handleRoomUpdated({
                    storeId: data.storeId,
                    buyerId: data.buyerId,
                    lastMessage: data.content,
                    lastMessageAt: data.created_at,
                    senderId: data.sender_id
                });
            }
        };

        const handleMessagesRead = (data) => {
            // When recipient reads messages, update the sidebar for sender
            console.log('[ChatPage] messages-read event received:', data);
            if (data.storeId && data.buyerId) {
                // No need to update anything in sidebar for read status
                // Just log for debugging
            }
        };

        socket.on('room-updated', handleRoomUpdated);
        socket.on('new-message', handleNewMessage);
        socket.on('messages-read', handleMessagesRead);

        return () => {
            socket.off('room-updated', handleRoomUpdated);
            socket.off('new-message', handleNewMessage);
            socket.off('messages-read', handleMessagesRead);
        };
    }, [socket, fetchRooms, user]);

    const handleSelectRoom = (room) => {
        setSelectedRoom(room);

        // Reset unread count for the selected room immediately
        setRooms(prevRooms =>
            prevRooms.map(r =>
                r.store_id === room.store_id && r.buyer_id === room.buyer_id
                    ? { ...r, unread_count: 0 }
                    : r
            )
        );

        if (user && user.role === 'BUYER') {
            setSearchParams({ store_id: room.store_id });
        }
    };

    if (!user) {
        return (
            <div className="chat-loading">
                <div className="spinner"></div>
                <p>Memuat...</p>
            </div>
        );
    }

    return (
        <>
            <Navbar 
                userRole={user?.role || 'BUYER'} 
                user={user}
                cartCount={cartCount}
                balance={balance}
                onLogout={handleLogout}
            />
            <div className="chat-page">
            {!isConnected && (
                <div className="chat-connection-status">
                    <div className="connection-warning">
                        <span className="warning-icon">⚠</span>
                        Koneksi terputus. Mencoba menghubungkan kembali...
                    </div>
                </div>
            )}
            <div className={`chat-container ${selectedRoom ? 'room-selected' : ''}`}>
                <ChatSidebar
                    user={user}
                    rooms={rooms}
                    selectedRoom={selectedRoom}
                    onSelectRoom={handleSelectRoom}
                    searchQuery={searchQuery}
                    onSearchChange={setSearchQuery}
                    loading={loading}
                    onRefresh={fetchRooms}
                />
                <ChatRoom
                    user={user}
                    room={selectedRoom}
                    socket={socket}
                    connected={isConnected}
                    onBack={() => setSelectedRoom(null)}
                />
            </div>
        </div>
        </>
    );
};

export default ChatPage;
