
(function() {
    'use strict';

    // WebSocket connection for real-time updates
    let socket = null;

    // Initialize WebSocket connection
    function initSocket() {
        if (typeof io === 'undefined') {
            console.warn('[Navbar] Socket.io not loaded, real-time updates disabled');
            return;
        }

        try {
            socket = io({
                path: '/ws',
                withCredentials: true,
                transports: ['websocket', 'polling']
            });

            socket.on('connect', function() {
                console.log('[Navbar] WebSocket connected:', socket.id);
            });

            socket.on('disconnect', function(reason) {
                console.log('[Navbar] WebSocket disconnected:', reason);
            });

            socket.on('feature-flags-updated', function(data) {
                console.log('[Navbar] Received feature-flags-updated at', new Date().toISOString(), ':', data);
                console.log('[Navbar] Timestamp from server:', data.timestamp);
                console.log('[Navbar] Triggering re-fetch and navbar update...');
                handleFeatureFlagUpdate();
            });

            socket.on('connect_error', function(error) {
                console.error('[Navbar] WebSocket connection error:', error.message);
            });
        } catch (error) {
            console.error('[Navbar] Error initializing WebSocket:', error);
        }
    }

    // Handle feature flag update
    function handleFeatureFlagUpdate() {
        console.log('[Navbar] handleFeatureFlagUpdate called - starting re-fetch...');
        // Re-fetch feature flags and re-render navbar
        getFeatureFlags().then(function(featureFlags) {
            console.log('[Navbar] Re-fetched flags:', featureFlags);
            enforcePageAccess(featureFlags);
            // Re-initialize navbar with new flags
            console.log('[Navbar] Calling initNavbar to re-render...');
            initNavbar();
            console.log('[Navbar] Navbar update complete!');
        }).catch(function(error) {
            console.error('[Navbar] Error in handleFeatureFlagUpdate:', error);
        });
    }

    // Format currency
    const formatCurrency = (amount) => {
        return new Intl.NumberFormat('id-ID', {
            style: 'currency',
            currency: 'IDR',
            minimumFractionDigits: 0,
            maximumFractionDigits: 0
        }).format(amount);
    };

    // Get cart count
    function getCartCount() {
        return AjaxUtils.get(API_BASE_URL + '/cart', {
            credentials: true
        })
        .then(function(response) {
            if (response.data.success && response.data.data) {
                const stores = response.data.data.stores || [];
                let uniqueItems = 0;
                stores.forEach(function(store) {
                    uniqueItems += store.items.length;
                });
                return uniqueItems;
            }
            return 0;
        })
        .catch(function() {
            return 0;
        });
    }

    // Update cart badge
    function updateCartBadge(count) {
        const targets = [
            document.getElementById('cartBadge'),
            document.getElementById('cartBadgeMobile')
        ];
        const parsedCount = parseInt(count, 10);
        const normalizedCount = Number.isFinite(parsedCount) ? Math.max(0, parsedCount) : 0;
        const text = normalizedCount > 99 ? '99+' : String(normalizedCount);

        targets.forEach(function(badge) {
            if (!badge) return;
            badge.textContent = text;
            if (normalizedCount > 0) {
                badge.classList.add('show');
            } else {
                badge.classList.remove('show');
            }
        });
    }

    // Show top-up modal
    function showTopupModal() {
        const modal = document.getElementById('topupModal');
        if (modal) {
            modal.classList.remove('hidden');
            document.getElementById('topupAmount').value = '';
        }
    }

    // Close top-up modal
    function closeTopupModal() {
        const modal = document.getElementById('topupModal');
        if (modal) {
            modal.classList.add('hidden');
        }
    }

    // Handle quick amount click
    function handleQuickAmount(event) {
        if (event.target.classList.contains('quick-amount-btn')) {
            const amount = event.target.dataset.amount;
            document.getElementById('topupAmount').value = amount;
        }
    }

    // Handle top-up
    function handleTopup() {
        const amountInput = document.getElementById('topupAmount');
        const submitBtn = document.getElementById('topupSubmitBtn');
        
        const amount = parseInt(amountInput.value);
        
        if (!amount || isNaN(amount)) {
            showTopupToast('Masukkan jumlah yang valid', 'error');
            return;
        }
        
        if (amount < 10000) {
            showTopupToast('Jumlah top-up minimal Rp 10.000', 'error');
            return;
        }
        
        if (amount > 10000000) {
            showTopupToast('Jumlah top-up maksimal Rp 10.000.000', 'error');
            return;
        }
        
        submitBtn.disabled = true;
        const btnText = submitBtn.querySelector('.btn-text');
        const btnLoading = submitBtn.querySelector('.btn-loading');
        if (btnText) btnText.classList.add('hidden');
        if (btnLoading) btnLoading.classList.remove('hidden');
        
        AjaxUtils.post(API_BASE_URL + '/user/topup', { amount: amount }, {
            credentials: true
        })
        .then(function(response) {
            if (response.data.success) {
                closeTopupModal();
                // Update balance display
                const newBalance = response.data.data.new_balance;
                const balanceDisplay = document.getElementById('userBalance');
                if (balanceDisplay) {
                    balanceDisplay.textContent = formatCurrency(newBalance);
                }
                // Trigger custom event for other pages to listen
                window.dispatchEvent(new CustomEvent('balanceUpdated', { detail: { balance: newBalance } }));
                // Show success toast notification
                showTopupToast('Top-up berhasil! Saldo baru: ' + formatCurrency(newBalance));
            } else {
                showTopupToast(response.data.message || 'Top-up gagal', 'error');
            }
        })
        .catch(function(error) {
            showTopupToast(error.data?.message || 'Terjadi kesalahan', 'error');
        })
        .finally(function() {
            submitBtn.disabled = false;
            if (btnText) btnText.classList.remove('hidden');
            if (btnLoading) btnLoading.classList.add('hidden');
        });
    }

    function getFeatureFlags() {
        return AjaxUtils.get(API_BASE_URL + '/user/feature-flags', {
            credentials: true
        })
        .then(function(response) {
            console.log('[Feature Flags] Raw response:', response);
            if (response.data.success && response.data.data) {
                var rawFlags = response.data.data.flags;
                console.log('[Feature Flags] Raw flags:', rawFlags);
                var flags = {};
                for (var key in rawFlags) {
                    if (rawFlags.hasOwnProperty(key)) {
                        flags[key] = typeof rawFlags[key] === 'object' ? rawFlags[key].enabled : rawFlags[key];
                        console.log('[Feature Flags] ' + key + ':', rawFlags[key], '->', flags[key]);
                    }
                }
                console.log('[Feature Flags] Processed flags:', flags);
                return flags;
            }
            console.log('[Feature Flags] No data, returning defaults');
            return {
                checkout_enabled: true,
                chat_enabled: true,
                auction_enabled: true
            };
        })
        .catch(function(error) {
            console.error('[Feature Flags] Error:', error);
            return {
                checkout_enabled: true,
                chat_enabled: true,
                auction_enabled: true
            };
        });
    }

    // Sync push subscription with backend
    function syncPushSubscription() {
        // Check if browser supports push notifications
        if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
            console.log('[Push] Push notifications not supported');
            return Promise.resolve();
        }

        return navigator.serviceWorker.ready.then(function(registration) {
            return registration.pushManager.getSubscription();
        }).then(function(existingSubscription) {
            if (existingSubscription) {
                // Send existing subscription to backend to ensure it's stored
                console.log('[Push] Found existing subscription, syncing with backend...');
                return fetch('/api/node/push/subscribe', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    credentials: 'include',
                    body: JSON.stringify({
                        subscription: existingSubscription.toJSON(),
                    }),
                }).then(function(response) {
                    if (response.ok) {
                        console.log('[Push] Subscription synced with backend');
                    } else {
                        console.error('[Push] Failed to sync subscription with backend');
                    }
                }).catch(function(error) {
                    console.error('[Push] Error syncing subscription:', error);
                });
            } else {
                // No existing subscription, check if user has preferences enabled for auto-subscribe
                console.log('[Push] No existing subscription, checking preferences...');
                return fetch('/api/node/push/preferences', {
                    credentials: 'include',
                }).then(function(prefsResponse) {
                    if (prefsResponse.ok) {
                        return prefsResponse.json();
                    }
                    throw new Error('Failed to fetch preferences');
                }).then(function(prefsData) {
                    const prefs = prefsData.data;
                    const anyEnabled = prefs?.chat_enabled || prefs?.auction_enabled || prefs?.order_enabled;

                    if (anyEnabled && Notification.permission === 'default') {
                        // Auto-request permission and subscribe
                        console.log('[Push] Auto-requesting permission...');
                        return Notification.requestPermission().then(function(permission) {
                            if (permission === 'granted') {
                                return subscribeToPush();
                            }
                        });
                    } else if (anyEnabled && Notification.permission === 'granted') {
                        // Permission granted, subscribe
                        console.log('[Push] Permission granted, subscribing...');
                        return subscribeToPush();
                    }
                }).catch(function(error) {
                    console.log('[Push] Error checking preferences:', error);
                });
            }
        }).catch(function(error) {
            console.error('[Push] Error in syncPushSubscription:', error);
        });
    }

    // Subscribe to push notifications
    function subscribeToPush() {
        return navigator.serviceWorker.ready.then(function(registration) {
            return fetch('/api/node/push/vapid-public-key', {
                credentials: 'include',
            });
        }).then(function(vapidResponse) {
            if (!vapidResponse.ok) {
                throw new Error('Failed to fetch VAPID public key');
            }
            return vapidResponse.json();
        }).then(function(vapidData) {
            const vapidPublicKey = vapidData.data.publicKey;
            return navigator.serviceWorker.ready.then(function(registration) {
                return registration.pushManager.subscribe({
                    userVisibleOnly: true,
                    applicationServerKey: vapidPublicKey,
                });
            });
        }).then(function(subscription) {
            return fetch('/api/node/push/subscribe', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                credentials: 'include',
                body: JSON.stringify({
                    subscription: subscription.toJSON(),
                }),
            });
        }).then(function(subscribeResponse) {
            if (subscribeResponse.ok) {
                console.log('[Push] Successfully subscribed');
            } else {
                console.error('[Push] Failed to save subscription');
            }
        }).catch(function(error) {
            console.error('[Push] Error subscribing:', error);
        });
    }

    function enforcePageAccess(featureFlags) {
        const pathname = window.location.pathname;

        console.log('[Page Access] Checking access for:', pathname, 'with flags:', featureFlags);

        if (!featureFlags.checkout_enabled && pathname === '/checkout') {
            console.log('[Page Access] Blocking checkout page access');
            window.location.href = '/feature-disabled?feature=checkout_enabled';
            return;
        }

        if (!featureFlags.auction_enabled && (pathname === '/auctions' || pathname.startsWith('/auction'))) {
            console.log('[Page Access] Blocking auction page access');
            window.location.href = '/feature-disabled?feature=auction_enabled';
            return;
        }

        if (!featureFlags.chat_enabled && pathname.startsWith('/chat')) {
            console.log('[Page Access] Blocking chat page access');
            window.location.href = '/feature-disabled?feature=chat_enabled';
            return;
        }
    }

    // Show toast notification for top-up success
    function showTopupToast(message, type = 'success') {
        const toast = document.createElement('div');
        toast.className = `toast-notification-nav ${type}`;
        toast.textContent = message;

        document.body.appendChild(toast);

        setTimeout(function() {
            toast.classList.add('slide-out-to-top');
            setTimeout(function() {
                if (document.body.contains(toast)) {
                    document.body.removeChild(toast);
                }
            }, 300);
        }, 4000);
    }

    // Render Guest Navbar
    function renderGuestNavbar() {
        const template = document.getElementById('guestNavbarTemplate');
        if (!template) return;
        return template.content.cloneNode(true);
    }

    // Render Buyer Navbar
    function renderBuyerNavbar(user, cartCount, featureFlags) {
        const template = document.getElementById('buyerNavbarTemplate');
        if (!template) return;

        const clone = template.content.cloneNode(true);

        console.log('[Buyer Navbar] Feature flags received:', featureFlags);

        if (featureFlags && !featureFlags.auction_enabled) {
            console.log('[Buyer Navbar] Hiding auction link');
            const auctionLink = clone.querySelector('a[href="/auctions"]');
            if (auctionLink) {
                auctionLink.style.display = 'none';
                console.log('[Buyer Navbar] Auction link hidden successfully');
            } else {
                console.warn('[Buyer Navbar] Auction link not found in template');
            }
        }

        if (featureFlags && !featureFlags.chat_enabled) {
            console.log('[Buyer Navbar] Hiding chat link');
            const chatLink = clone.querySelector('a[href="/chat"]');
            if (chatLink) {
                chatLink.style.display = 'none';
                console.log('[Buyer Navbar] Chat link hidden successfully');
            } else {
                console.warn('[Buyer Navbar] Chat link not found in template');
            }
        }

        if (featureFlags && !featureFlags.checkout_enabled) {
            console.log('[Buyer Navbar] Hiding checkout and cart links');
            // Hide cart link (desktop)
            const cartLink = clone.querySelector('a[href="/cart"]');
            if (cartLink) {
                cartLink.style.display = 'none';
                console.log('[Buyer Navbar] Cart link hidden');
            }
            // Hide checkout link (desktop)
            const checkoutLink = clone.querySelector('a[href="/checkout"]');
            if (checkoutLink) {
                checkoutLink.style.display = 'none';
                console.log('[Buyer Navbar] Checkout link hidden');
            }
            // Hide mobile cart button
            const mobileCartBtn = clone.querySelector('.buyer-mobile-fab[data-action="open-cart"]');
            if (mobileCartBtn) {
                mobileCartBtn.style.display = 'none';
                console.log('[Buyer Navbar] Mobile cart button hidden');
            }
            // Hide mobile checkout nav item
            const mobileCheckoutLink = clone.querySelector('.buyer-mobile-nav-item[data-nav-target="checkout"]');
            if (mobileCheckoutLink) {
                mobileCheckoutLink.style.display = 'none';
                console.log('[Buyer Navbar] Mobile checkout link hidden');
            }
            // Hide mobile cart nav item
            const mobileCartLink = clone.querySelector('.buyer-mobile-nav-item[data-nav-target="cart"]');
            if (mobileCartLink) {
                mobileCartLink.style.display = 'none';
                console.log('[Buyer Navbar] Mobile cart nav item hidden');
            }
        }
        
        // Set cart badge
        const cartBadge = clone.getElementById('cartBadge');
        if (cartBadge) {
            cartBadge.textContent = cartCount;
            if (cartCount > 0) {
                cartBadge.classList.add('show');
            }
        }
        
        // Set balance
        const balanceDisplay = clone.querySelector('[data-balance]');
        if (balanceDisplay) {
            balanceDisplay.textContent = formatCurrency(user.balance || 0);
        }
        
        // Set user name
        const userName = clone.querySelector('[data-user-name]');
        if (userName) {
            userName.textContent = user.name;
        }
        
        // Setup event listeners
        setTimeout(function() {
            setupBuyerNavbarListeners();
        }, 0);
        
        return clone;
    }

    // Setup event listeners for buyer navbar
    function setupBuyerNavbarListeners() {
        // Topup modal trigger
        const balanceDisplay = document.querySelector('.balance-display[data-action="topup"]');
        if (balanceDisplay) {
            balanceDisplay.addEventListener('click', showTopupModal);
        }
        
        // User menu toggle
        const menuBtn = document.querySelector('[data-action="toggle-menu"]');
        if (menuBtn) {
            menuBtn.addEventListener('click', toggleUserMenu);
        }
        
        // Modal close buttons
        const closeButtons = document.querySelectorAll('[data-action="close-modal"]');
        closeButtons.forEach(function(btn) {
            btn.addEventListener('click', closeTopupModal);
        });
        
        // Topup submit
        const submitBtn = document.querySelector('[data-action="submit-topup"]');
        if (submitBtn) {
            submitBtn.addEventListener('click', handleTopup);
        }
        
        // Logout button in dropdown
        const logoutBtn = document.querySelector('.user-menu-dropdown [data-action="logout"]');
        if (logoutBtn) {
            logoutBtn.addEventListener('click', logout);
        }

        const mobileCartBtn = document.querySelector('.buyer-mobile-fab[data-action="open-cart"]');
        if (mobileCartBtn) {
            mobileCartBtn.addEventListener('click', function() {
                window.location.href = '/cart';
            });
        }
    }

    function determineBuyerMobileNavTarget(pathname) {
        if (!pathname || pathname === '/') {
            return 'products';
        }

        if (pathname.startsWith('/cart')) {
            return 'cart';
        }

        if (pathname.startsWith('/checkout')) {
            return 'checkout';
        }

        if (pathname.startsWith('/order-history')) {
            return 'order-history';
        }

        if (pathname.startsWith('/profile')) {
            return 'profile';
        }

        if (pathname.startsWith('/products') || pathname.startsWith('/product-detail') || pathname.startsWith('/store-detail')) {
            return 'products';
        }

        return 'products';
    }

    function setActiveBuyerMobileNav() {
        const navItems = document.querySelectorAll('[data-nav-target]');
        if (!navItems.length) {
            return;
        }

        const activeTarget = determineBuyerMobileNavTarget(window.location.pathname);

        navItems.forEach(function(item) {
            const target = item.getAttribute('data-nav-target');
            if (!target) return;

            const isActive = target === activeTarget && activeTarget;

            if (isActive) {
                item.classList.add('active');
                if (item.tagName === 'A') {
                    item.setAttribute('aria-current', 'page');
                }
            } else {
                item.classList.remove('active');
                if (item.tagName === 'A') {
                    item.removeAttribute('aria-current');
                }
            }

            if (target === 'cart' && item.tagName === 'BUTTON') {
                item.setAttribute('aria-pressed', isActive ? 'true' : 'false');
            }
        });
    }

    function setupBuyerMobileLayout(cartCount) {
        updateCartBadge(cartCount);

        const mobileNav = document.querySelector('.buyer-mobile-bottom-nav');
        if (!mobileNav) {
            return;
        }

        if (document.body) {
            document.body.classList.add('with-mobile-nav');
        }

        setActiveBuyerMobileNav();
    }

    // Render Seller Navbar
    function renderSellerNavbar(user, featureFlags) {
        const template = document.getElementById('sellerNavbarTemplate');
        if (!template) return;

        const clone = template.content.cloneNode(true);

        console.log('[Seller Navbar] Feature flags received:', featureFlags);

        if (featureFlags && !featureFlags.auction_enabled) {
            console.log('[Seller Navbar] Hiding auction link');
            const auctionLink = clone.querySelector('a[href="/auctions"]');
            if (auctionLink) {
                auctionLink.style.display = 'none';
                console.log('[Seller Navbar] Auction link hidden successfully');
            } else {
                console.warn('[Seller Navbar] Auction link not found in template');
            }
        }

        if (featureFlags && !featureFlags.chat_enabled) {
            console.log('[Seller Navbar] Hiding chat link');
            const chatLink = clone.querySelector('a[href="/chat"]');
            if (chatLink) {
                chatLink.style.display = 'none';
                console.log('[Seller Navbar] Chat link hidden successfully');
            } else {
                console.warn('[Seller Navbar] Chat link not found in template');
            }
        }
        
        // Set balance
        // Set balance
        const balanceDisplay = clone.querySelector('[data-balance]');
        if (balanceDisplay) {
            balanceDisplay.textContent = formatCurrency(user.balance || 0);
        }
 
        const userName = clone.querySelector('[data-user-name]');
        if (userName) {
            userName.textContent = user.name || 'Seller';
        }
        
        setTimeout(function() {
            const menuBtn = document.querySelector('.seller-nav .user-menu-btn[data-action="toggle-menu"]');
            if (menuBtn) {
                menuBtn.addEventListener('click', toggleSellerMenu);
            }
            
            const notifBtn = document.querySelector('[data-action="open-notification-settings"]');
            if (notifBtn) {
                notifBtn.addEventListener('click', function() {
                    openSellerNotificationModal(user);
                });
            }
            
            const logoutBtn = document.querySelector('#sellerMenuDropdown [data-action="logout"]');
            if (logoutBtn) {
                logoutBtn.addEventListener('click', logout);
            }
        }, 0);
        
        return clone;
    }
    
    function toggleSellerMenu() {
        const dropdown = document.getElementById('sellerMenuDropdown');
        if (dropdown) {
            dropdown.classList.toggle('show');
        }
    }
    
    function openSellerNotificationModal(user) {
        const dropdown = document.getElementById('sellerMenuDropdown');
        if (dropdown) {
            dropdown.classList.remove('show');
        }
        
        let modal = document.getElementById('notificationModal');
        if (!modal) {
            const template = document.getElementById('notificationSettingsModalTemplate');
            if (template) {
                const clone = template.content.cloneNode(true);
                document.body.appendChild(clone);
                modal = document.getElementById('notificationModal');
            }
        }
        
        if (modal) {
            // Load push notification preferences from PHP backend
            AjaxUtils.get(API_BASE_URL + '/push-preferences', {
                credentials: true
            })
            .then(function(response) {
                if (response.data.success && response.data.data) {
                    const prefs = response.data.data;
                    document.getElementById('sellerNotifChat').checked = prefs.chat_enabled === true;
                    document.getElementById('sellerNotifAuction').checked = prefs.auction_enabled === true;
                    document.getElementById('sellerNotifOrder').checked = prefs.order_enabled === true;
                } else {
                    // Default to all enabled if no preferences found
                    document.getElementById('sellerNotifChat').checked = true;
                    document.getElementById('sellerNotifAuction').checked = true;
                    document.getElementById('sellerNotifOrder').checked = true;
                }
            })
            .catch(function() {
                document.getElementById('sellerNotifChat').checked = true;
                document.getElementById('sellerNotifAuction').checked = true;
                document.getElementById('sellerNotifOrder').checked = true;
            });
            
            modal.classList.remove('hidden');
            
            const closeButtons = modal.querySelectorAll('[data-action="close-notification-modal"]');
            closeButtons.forEach(function(btn) {
                btn.addEventListener('click', closeSellerNotificationModal);
            });
            
            const saveBtn = modal.querySelector('[data-action="save-seller-notifications"]');
            if (saveBtn) {
                saveBtn.addEventListener('click', saveSellerNotifications);
            }
        }
    }

    function closeSellerNotificationModal() {
        const modal = document.getElementById('notificationModal');
        if (modal) {
            modal.classList.add('hidden');
        }
    }

    function saveSellerNotifications() {
        const formData = {
            notif_chat: document.getElementById('sellerNotifChat').checked,
            notif_auction: document.getElementById('sellerNotifAuction').checked,
            notif_order: document.getElementById('sellerNotifOrder').checked
        };

        const saveBtn = document.getElementById('saveSellerNotificationBtn');
        const btnText = saveBtn.querySelector('.btn-text');
        const btnLoading = saveBtn.querySelector('.btn-loading');

        saveBtn.disabled = true;
        btnText.classList.add('hidden');
        btnLoading.classList.remove('hidden');

        // Save to PHP backend
        AjaxUtils.put(API_BASE_URL + '/push-preferences', {
            chat_enabled: formData.notif_chat,
            auction_enabled: formData.notif_auction,
            order_enabled: formData.notif_order
        }, {
            credentials: true
        })
            .then(function(response) {
                if (response.data.success) {
                    showTopupToast('Pengaturan notifikasi berhasil disimpan', 'success');
                    closeSellerNotificationModal();
                } else {
                    showTopupToast(response.data.message || 'Gagal menyimpan pengaturan notifikasi', 'error');
                }
            })
            .catch(function(error) {
                showTopupToast('Gagal menyimpan pengaturan notifikasi', 'error');
            })
            .finally(function() {
                saveBtn.disabled = false;
                btnText.classList.remove('hidden');
                btnLoading.classList.add('hidden');
            });
    }

    // Toggle user menu
    function toggleUserMenu() {
        const dropdown = document.getElementById('userMenuDropdown');
        if (dropdown) {
            dropdown.classList.toggle('show');
        }
    }

    document.addEventListener('click', function(event) {
        const buyerUserMenu = document.querySelector('.buyer-mobile-bottom-nav') ? null : document.querySelector('.user-menu');
        const sellerUserMenu = document.querySelector('.seller-nav .user-menu');
        const buyerDropdown = document.getElementById('userMenuDropdown');
        const sellerDropdown = document.getElementById('sellerMenuDropdown');
        
        if (buyerDropdown && buyerUserMenu && !buyerUserMenu.contains(event.target)) {
            buyerDropdown.classList.remove('show');
        }
        
        if (sellerDropdown && sellerUserMenu && !sellerUserMenu.contains(event.target)) {
            sellerDropdown.classList.remove('show');
        }
    });

    // Logout function
    function logout() {
        AjaxUtils.post(API_BASE_URL + '/auth/logout', null, {
            credentials: true
        })
        .then(function() {
            window.location.href = '/login';
        })
        .catch(function() {
            window.location.href = '/login';
        });
    }

    // Initialize navbar
    function initNavbar() {
        checkAuth().then(function(user) {
            const navbarContainer = document.getElementById('navbarContainer');
            if (document.body) {
                document.body.classList.remove('with-mobile-nav');
            }
            if (!navbarContainer) return;

            // Clear existing content
            navbarContainer.innerHTML = '';

            // Initialize WebSocket for authenticated users
            if (user && !socket) {
                initSocket();
            }

            // Sync push subscription for authenticated users
            if (user) {
                syncPushSubscription();
            }

            if (user) {
                if (user.role === 'BUYER') {
                    // Get feature flags first to avoid unnecessary API calls
                    getFeatureFlags().then(function(featureFlags) {
                        // Only fetch cart count if checkout is enabled
                        if (featureFlags.checkout_enabled) {
                            getCartCount().then(function(count) {
                                const navbar = renderBuyerNavbar(user, count, featureFlags);
                                if (navbar) {
                                    navbarContainer.appendChild(navbar);
                                }
                                setupBuyerMobileLayout(count);
                                enforcePageAccess(featureFlags);
                            });
                        } else {
                            // Checkout disabled, cart count is 0
                            const navbar = renderBuyerNavbar(user, 0, featureFlags);
                            if (navbar) {
                                navbarContainer.appendChild(navbar);
                            }
                            setupBuyerMobileLayout(0);
                            enforcePageAccess(featureFlags);
                        }
                    });
                } else if (user.role === 'SELLER') {
                    getFeatureFlags().then(function(featureFlags) {
                        const navbar = renderSellerNavbar(user, featureFlags);
                        if (navbar) {
                            navbarContainer.appendChild(navbar);
                        }
                        enforcePageAccess(featureFlags);
                    });
                }
            } else {
                const navbar = renderGuestNavbar();
                if (navbar) {
                    navbarContainer.appendChild(navbar);
                }
            }
        }).catch(function() {
            const navbarContainer = document.getElementById('navbarContainer');
            if (document.body) {
                document.body.classList.remove('with-mobile-nav');
            }
            if (!navbarContainer) return;
            navbarContainer.innerHTML = renderGuestNavbar();
        });
    }

    window.addEventListener('popstate', setActiveBuyerMobileNav);

    // Export functions to window
    window.navbar = {
        init: initNavbar,
        updateCartBadge: updateCartBadge,
        showTopupModal: showTopupModal,
        closeTopupModal: closeTopupModal,
        handleTopup: handleTopup,
        handleQuickAmount: handleQuickAmount,
        toggleUserMenu: toggleUserMenu,
        logout: logout
    };

    // Wait for templates to be loaded before initializing
    var templatesLoaded = false;
    var domReady = document.readyState !== 'loading';
    
    function tryInitialize() {
        if (templatesLoaded && domReady) {
            initNavbar();
            // Setup quick amounts event listener
            document.addEventListener('click', function(e) {
                if (e.target.classList.contains('quick-amount-btn')) {
                    handleQuickAmount(e);
                }
            });
        }
    }
    
    window.addEventListener('navbarTemplatesLoaded', function() {
        templatesLoaded = true;
        tryInitialize();
    });
    
    if (!domReady) {
        document.addEventListener('DOMContentLoaded', function() {
            domReady = true;
            tryInitialize();
        });
    } else {
        tryInitialize();
    }
})();
