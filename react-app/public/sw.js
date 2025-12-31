// Service Worker for Push Notifications
// Nimonspedia - Auction & Chat Notifications

const CACHE_NAME = 'nimonspedia-v1';
const urlsToCache = [
  '/',
  '/index.html',
  '/favicon.ico',
];

// Install event - cache static assets
self.addEventListener('install', (event) => {
  console.log('[SW] Installing service worker...');
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log('[SW] Caching app shell');
      return cache.addAll(urlsToCache);
    })
  );
  self.skipWaiting();
});

// Activate event - clean old caches
self.addEventListener('activate', (event) => {
  console.log('[SW] Activating service worker...');
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== CACHE_NAME) {
            console.log('[SW] Deleting old cache:', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
  return self.clients.claim();
});

// Fetch event - serve from cache when offline
self.addEventListener('fetch', (event) => {
  event.respondWith(
    caches.match(event.request).then((response) => {
      return response || fetch(event.request);
    })
  );
});

// Push event - handle incoming push notifications
self.addEventListener('push', (event) => {
  console.log('[SW] Push notification received:', event);
  console.log('[SW] Push event.data:', event.data);

  let notification = {
    title: 'Nimonspedia',
    body: 'You have a new notification',
    icon: '/favicon.ico',
    badge: '/favicon.ico',
    vibrate: [200, 100, 200],
    tag: 'nimonspedia-notification',
    requireInteraction: false,
  };

  if (event.data) {
    try {
      const data = event.data.json();
      console.log('[SW] Parsed push data:', data);

      notification = {
        ...notification,
        title: data.title || notification.title,
        body: data.body || notification.body,
        icon: data.icon || notification.icon,
        tag: data.tag || notification.tag,
        data: data.data || {},
      };

      console.log('[SW] Final notification object:', notification);

      // Add action buttons based on notification type
      if (data.type === 'auction') {
        // Auction notifications auto-close after 10 seconds
        notification.actions = [
          { action: 'view', title: 'Lihat Lelang', icon: '/favicon.ico' },
          { action: 'close', title: 'Tutup' },
        ];
      } else if (data.type === 'chat') {
        // Chat notifications auto-close after 5 seconds
        notification.actions = [
          { action: 'view', title: 'Buka Chat', icon: '/favicon.ico' },
          { action: 'close', title: 'Tutup' },
        ];
      } else if (data.type === 'order') {
        // Order notifications auto-close after 8 seconds
        notification.actions = [
          { action: 'view', title: 'Lihat Order', icon: '/favicon.ico' },
          { action: 'close', title: 'Tutup' },
        ];
      }
    } catch (error) {
      console.error('[SW] Error parsing push data:', error);
    }
  }

  console.log('[SW] About to call showNotification with:', notification.title, notification);

  event.waitUntil(
    self.registration.showNotification(notification.title, notification)
      .then(() => {
        console.log('[SW] showNotification() completed successfully');
      })
      .catch((error) => {
        console.error('[SW] showNotification() failed:', error);
      })
  );
});

// Notification click event - handle user interaction
self.addEventListener('notificationclick', (event) => {
  console.log('[SW] Notification clicked:', event.action, event.notification.tag);

  event.notification.close();

  if (event.action === 'close') {
    return;
  }

  // Handle "view" action or notification click
  const urlToOpen = getUrlFromNotification(event.notification);

  event.waitUntil(
    clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        // Check if there's already a window open
        for (const client of clientList) {
          if (client.url === urlToOpen && 'focus' in client) {
            return client.focus();
          }
        }
        // Open new window if no matching window found
        if (clients.openWindow) {
          return clients.openWindow(urlToOpen);
        }
      })
  );
});

// Helper function to get URL from notification data
function getUrlFromNotification(notification) {
  const data = notification.data || {};
  const baseUrl = self.location.origin;

  if (data.type === 'auction' && data.auctionId) {
    return `${baseUrl}/auction/${data.auctionId}`;
  } else if (data.type === 'chat' && data.storeId) {
    return `${baseUrl}/chat?store_id=${data.storeId}`;
  } else if (data.type === 'order' && data.orderId) {
    return `${baseUrl}/order-history`;
  } else if (data.url) {
    return `${baseUrl}${data.url}`;
  }

  return baseUrl;
}

// Background sync for offline actions (optional enhancement)
self.addEventListener('sync', (event) => {
  console.log('[SW] Background sync:', event.tag);
  if (event.tag === 'sync-notifications') {
    event.waitUntil(syncNotifications());
  }
});

async function syncNotifications() {
  try {
    // Implement background sync logic if needed
    console.log('[SW] Syncing notifications...');
  } catch (error) {
    console.error('[SW] Error syncing notifications:', error);
  }
}
