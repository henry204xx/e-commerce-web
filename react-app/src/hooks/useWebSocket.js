import { useEffect, useState, useRef } from 'react';
import { io } from 'socket.io-client';

const resolveSocketConfig = () => {
    const raw = import.meta.env.VITE_WS_URL;
    const defaultPath = '/ws';

    if (raw) {
        const trimmed = raw.trim();
        const isAbsolute = trimmed.startsWith('http://') || trimmed.startsWith('https://');
        if (isAbsolute) {
            return { url: trimmed, path: defaultPath };
        }
        return { url: undefined, path: trimmed.startsWith('/') ? trimmed : defaultPath };
    }

    if (typeof window !== 'undefined') {
        const { protocol, hostname, port } = window.location;
        const isStandardPort = !port || port === '80' || port === '443';
        if (!isStandardPort) {
            return { url: `${protocol}//${hostname}`, path: defaultPath };
        }
    }

    return { url: undefined, path: defaultPath };
};

const useWebSocket = () => {
    const [connected, setConnected] = useState(false);
    const [socket, setSocket] = useState(null);
    const socketRef = useRef(null);

    useEffect(() => {
        const { url, path } = resolveSocketConfig();
        console.log('[useWebSocket] Connecting to:', url || 'current origin', 'path:', path);

        const socketConfig = {
            path,
            withCredentials: true,
            transports: ['websocket', 'polling'],
            reconnection: true,              // Enable auto-reconnect (default: true)
            reconnectionAttempts: Infinity,  // Infinite retries (default)
            reconnectionDelay: 1000,         // Start with 1 second delay
            reconnectionDelayMax: 5000,      // Max 5 seconds between retries
            timeout: 20000,                  // Connection timeout
        };

        const socketInstance = url ? io(url, socketConfig) : io(socketConfig);

        socketRef.current = socketInstance;
        setSocket(socketInstance);

        const handleConnect = () => {
            console.log('[useWebSocket] Connected:', socketInstance.id);
            setConnected(true);
        };

        const handleDisconnect = (reason) => {
            console.log('[useWebSocket] Disconnected:', reason);
            setConnected(false);
        };

        socketInstance.on('connect', handleConnect);
        socketInstance.on('disconnect', handleDisconnect);
        socketInstance.on('connect_error', (error) => {
            console.error('[useWebSocket] Connection error:', error.message);
            setConnected(false);
        });

        // Reconnection event listeners
        socketInstance.on('reconnect', (attemptNumber) => {
            console.log('[useWebSocket] Reconnected after', attemptNumber, 'attempts');
            setConnected(true);
        });

        socketInstance.on('reconnect_attempt', (attemptNumber) => {
            console.log('[useWebSocket] Reconnection attempt:', attemptNumber);
        });

        socketInstance.on('reconnect_error', (error) => {
            console.error('[useWebSocket] Reconnection error:', error.message);
        });

        socketInstance.on('reconnect_failed', () => {
            console.error('[useWebSocket] Reconnection failed - max attempts reached');
        });

        return () => {
            socketInstance.off('connect', handleConnect);
            socketInstance.off('disconnect', handleDisconnect);
            socketInstance.off('connect_error');
            socketInstance.off('reconnect');
            socketInstance.off('reconnect_attempt');
            socketInstance.off('reconnect_error');
            socketInstance.off('reconnect_failed');
            socketInstance.disconnect();
            socketRef.current = null;
            setSocket(null);
            setConnected(false);
        };
    }, []);

    return { socket, isConnected: connected };
};

// Hook to listen to socket events
export const useSocketEvent = (socket, eventName, callback) => {
    useEffect(() => {
        if (!socket) return;

        console.log(`[useSocketEvent] Listening to event: ${eventName}`);
        socket.on(eventName, callback);

        return () => {
            console.log(`[useSocketEvent] Removing listener: ${eventName}`);
            socket.off(eventName, callback);
        };
    }, [socket, eventName, callback]);
};

export default useWebSocket;
