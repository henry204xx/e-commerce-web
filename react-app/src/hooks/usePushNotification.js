import { useEffect, useState } from 'react';

/**
 * Custom hook for managing push notifications
 * Automatically registers Service Worker and subscribes to push notifications
 */
export function usePushNotification() {
  const [isSupported, setIsSupported] = useState(false);
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [permission, setPermission] = useState('default');
  const [error, setError] = useState(null);

  useEffect(() => {
    // Check if browser supports all required APIs
    const checkSupport = () => {
      const supported =
        'serviceWorker' in navigator &&
        'PushManager' in window &&
        'Notification' in window;

      setIsSupported(supported);
      setPermission(supported ? Notification.permission : 'denied');

      return supported;
    };

    if (!checkSupport()) {
      setError('Browser does not support push notifications');
      return;
    }

    // Subscribe helper function
    const doSubscribe = async () => {
      try {
        // Step 1: Request notification permission
        console.log('[Push] Requesting notification permission...');
        const permissionResult = await Notification.requestPermission();
        setPermission(permissionResult);

        if (permissionResult !== 'granted') {
          console.log('[Push] Notification permission denied');
          throw new Error('Notification permission denied');
        }

        // Step 2: Get Service Worker registration
        const registration = await navigator.serviceWorker.ready;

        // Step 3: Check if already subscribed
        const existingSubscription = await registration.pushManager.getSubscription();
        if (existingSubscription) {
          console.log('[Push] Already subscribed');
          setIsSubscribed(true);
          return { success: true, message: 'Already subscribed' };
        }

        // Step 4: Get VAPID public key from backend
        console.log('[Push] Fetching VAPID public key...');
        const vapidResponse = await fetch('/api/node/push/vapid-public-key', {
          credentials: 'include',
        });

        if (!vapidResponse.ok) {
          throw new Error('Failed to fetch VAPID public key');
        }

        const vapidData = await vapidResponse.json();
        const vapidPublicKey = vapidData.data.publicKey;

        // Step 5: Subscribe to push notifications
        console.log('[Push] Subscribing to push notifications...');
        const subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: vapidPublicKey,
        });

        // Step 6: Send subscription to backend
        console.log('[Push] Sending subscription to backend...');
        const subscribeResponse = await fetch('/api/node/push/subscribe', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          credentials: 'include',
          body: JSON.stringify({
            subscription: subscription.toJSON(),
          }),
        });

        if (!subscribeResponse.ok) {
          throw new Error('Failed to save subscription to backend');
        }

        const subscribeData = await subscribeResponse.json();
        console.log('[Push] Successfully subscribed:', subscribeData);
        setIsSubscribed(true);
        return { success: true, message: 'Successfully subscribed' };
      } catch (err) {
        console.error('[Push] Error subscribing to push notifications:', err);
        setError(err.message);
        return { success: false, message: err.message };
      }
    };

    // Initialize Service Worker and check subscription status
    const initializePush = async () => {
      try {
        // Step 1: Register Service Worker
        console.log('[Push] Registering Service Worker...');
        const registration = await navigator.serviceWorker.register('/sw.js', {
          scope: '/',
        });
        console.log('[Push] Service Worker registered');

        // Wait for Service Worker to be ready
        await navigator.serviceWorker.ready;

        // Step 2: Check if already subscribed to browser push
        const existingSubscription = await registration.pushManager.getSubscription();
        if (existingSubscription) {
          console.log('[Push] Found existing browser subscription, syncing with backend...');
          // Send existing subscription to backend to ensure it's stored
          try {
            const syncResponse = await fetch('/api/node/push/subscribe', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
              },
              credentials: 'include',
              body: JSON.stringify({
                subscription: existingSubscription.toJSON(),
              }),
            });

            if (syncResponse.ok) {
              console.log('[Push] Subscription synced with backend');
              setIsSubscribed(true);
            } else {
              console.error('[Push] Failed to sync subscription with backend');
            }
          } catch (syncError) {
            console.error('[Push] Error syncing subscription:', syncError);
          }
          return;
        }

        console.log('[Push] Not subscribed to browser push yet.');

        // Step 3: Check preferences from database
        try {
          const prefsResponse = await fetch('/api/node/push/preferences', {
            credentials: 'include',
          });

          if (prefsResponse.ok) {
            const prefsData = await prefsResponse.json();
            const prefs = prefsData.data;

            // Check if any preference is enabled
            const anyEnabled = prefs?.chat_enabled || prefs?.auction_enabled || prefs?.order_enabled;

            if (anyEnabled && Notification.permission === 'default') {
              // User has preferences enabled but not subscribed yet
              console.log('[Push] User has notification preferences enabled. Auto-requesting permission...');
              const result = await doSubscribe();
              if (result.success) {
                console.log('[Push] Auto-setup successful!');
              }
            } else if (anyEnabled && Notification.permission === 'granted') {
              // Permission granted but not subscribed - subscribe without asking
              console.log('[Push] Permission already granted, subscribing...');
              const result = await doSubscribe();
              if (result.success) {
                console.log('[Push] Auto-subscribed successfully!');
              }
            } else {
              console.log('[Push] No active notification preferences or permission denied.');
            }
          } else {
            console.log('[Push] Could not fetch preferences, skipping auto-setup.');
          }
        } catch (prefsError) {
          console.log('[Push] Error fetching preferences, skipping auto-setup:', prefsError);
        }
      } catch (err) {
        console.error('[Push] Error initializing Service Worker:', err);
        setError(err.message);
      }
    };

    // Initialize Service Worker and potentially auto-subscribe
    initializePush();
  }, []);

  /**
   * Subscribe to push notifications
   * Call this function when user enables push notifications from Profile
   */
  const subscribe = async () => {
    try {
      if (!isSupported) {
        throw new Error('Push notifications not supported');
      }

      // Step 1: Request notification permission
      console.log('[Push] Requesting notification permission...');
      const permissionResult = await Notification.requestPermission();
      setPermission(permissionResult);

      if (permissionResult !== 'granted') {
        console.log('[Push] Notification permission denied');
        throw new Error('Notification permission denied');
      }

      // Step 2: Get Service Worker registration
      const registration = await navigator.serviceWorker.ready;

      // Step 3: Check if already subscribed
      const existingSubscription = await registration.pushManager.getSubscription();
      if (existingSubscription) {
        console.log('[Push] Already subscribed');
        setIsSubscribed(true);
        return { success: true, message: 'Already subscribed' };
      }

      // Step 4: Get VAPID public key from backend
      console.log('[Push] Fetching VAPID public key...');
      const vapidResponse = await fetch('/api/node/push/vapid-public-key', {
        credentials: 'include',
      });

      if (!vapidResponse.ok) {
        throw new Error('Failed to fetch VAPID public key');
      }

      const vapidData = await vapidResponse.json();
      const vapidPublicKey = vapidData.data.publicKey;

      // Step 5: Subscribe to push notifications
      console.log('[Push] Subscribing to push notifications...');
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: vapidPublicKey,
      });

      // Step 6: Send subscription to backend
      console.log('[Push] Sending subscription to backend...');
      const subscribeResponse = await fetch('/api/node/push/subscribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          subscription: subscription.toJSON(),
        }),
      });

      if (!subscribeResponse.ok) {
        throw new Error('Failed to save subscription to backend');
      }

      const subscribeData = await subscribeResponse.json();
      console.log('[Push] Successfully subscribed:', subscribeData);
      setIsSubscribed(true);
      return { success: true, message: 'Successfully subscribed' };
    } catch (err) {
      console.error('[Push] Error subscribing to push notifications:', err);
      setError(err.message);
      return { success: false, message: err.message };
    }
  };

  /**
   * Unsubscribe from push notifications
   * Call this function when user disables push notifications from Profile
   */
  const unsubscribe = async () => {
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();

      if (subscription) {
        await subscription.unsubscribe();
        console.log('[Push] Successfully unsubscribed');
        setIsSubscribed(false);
        return { success: true, message: 'Successfully unsubscribed' };
      }

      return { success: true, message: 'Not subscribed' };
    } catch (err) {
      console.error('[Push] Error unsubscribing:', err);
      setError(err.message);
      return { success: false, message: err.message };
    }
  };

  return {
    isSupported,
    isSubscribed,
    permission,
    error,
    subscribe,
    unsubscribe,
  };
}

export default usePushNotification;
