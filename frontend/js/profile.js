// profile.js - Profile management functionality
(function() {
    'use strict';

    const backendBaseUrl = API_BASE_URL.replace(/\/api$/, '');

    let currentUser = null;
    let pendingAction = null;

    // Password validation regex
    const passwordRegex = {
        length: /.{8,}/,
        uppercase: /[A-Z]/,
        lowercase: /[a-z]/,
        number: /[0-9]/,
        symbol: /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/
    };

    // Initialize profile page
    function init() {
        // Register Service Worker for push notifications
        registerServiceWorker();

        // Check authentication
        checkAuth().then(function(user) {
            if (!user) {
                window.location.href = '/login';
                return;
            }

            // Check if buyer
            if (user.role !== 'BUYER') {
                // Redirect sellers to their dashboard
                window.location.href = '/seller-dashboard';
                return;
            }

            currentUser = user;
            // Ensure form posts to backend origin
            const profileForm = document.getElementById('profileForm');
            if (profileForm) {
                profileForm.action = backendBaseUrl + '/profile/update';
            }
            loadUserProfile();
            setupEventListeners();
        }).catch(function() {
            window.location.href = '/login';
        });
    }

    // Register Service Worker
    function registerServiceWorker() {
        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.register('/sw.js', { scope: '/' })
                .then(function(registration) {
                    console.log('[Profile] Service Worker registered:', registration.scope);
                })
                .catch(function(error) {
                    console.error('[Profile] Service Worker registration failed:', error);
                });
        }
    }

    // Load user profile data
    function loadUserProfile() {
        document.getElementById('name').value = currentUser.name || '';
        document.getElementById('email').value = currentUser.email || '';
        document.getElementById('address').value = currentUser.address || '';

        // Load push notification preferences from Node.js backend
        AjaxUtils.get('/api/node/push/preferences', {
            credentials: true
        })
        .then(function(response) {
            if (response.data.success && response.data.data) {
                const prefs = response.data.data;
                document.getElementById('notifChat').checked = prefs.chat_enabled === true;
                document.getElementById('notifAuction').checked = prefs.auction_enabled === true;
                document.getElementById('notifOrder').checked = prefs.order_enabled === true;
            } else {
                // Default to all enabled if no preferences found
                document.getElementById('notifChat').checked = true;
                document.getElementById('notifAuction').checked = true;
                document.getElementById('notifOrder').checked = true;
            }

            // Check if user needs to enable browser permission
            checkNotificationPermissionStatus();
        })
        .catch(function(error) {
            console.error('Error loading push preferences:', error);
            // Default to all enabled on error
            document.getElementById('notifChat').checked = true;
            document.getElementById('notifAuction').checked = true;
            document.getElementById('notifOrder').checked = true;

            // Check if user needs to enable browser permission
            checkNotificationPermissionStatus();
        });
    }

    // Setup event listeners
    function setupEventListeners() {
        // Profile form submit
        const profileForm = document.getElementById('profileForm');
        if (profileForm) {
            profileForm.addEventListener('submit', handleProfileSubmit);
        }

        // Password form submit
        const passwordForm = document.getElementById('passwordForm');
        if (passwordForm) {
            passwordForm.addEventListener('submit', handlePasswordSubmit);
        }
        
        // Notification form submit
        const notificationForm = document.getElementById('notificationForm');
        if (notificationForm) {
            notificationForm.addEventListener('submit', handleNotificationSubmit);
        }

        // Password visibility toggles
        const passwordToggles = document.querySelectorAll('.password-toggle');
        passwordToggles.forEach(function(toggle) {
            toggle.addEventListener('click', function() {
                togglePasswordVisibility(this);
            });
        });

        // Password validation on input
        const newPasswordInput = document.getElementById('newPassword');
        if (newPasswordInput) {
            newPasswordInput.addEventListener('input', function() {
                validatePasswordRequirements(this.value);
            });
        }

        // Confirm password validation
        const confirmPasswordInput = document.getElementById('confirmPassword');
        if (confirmPasswordInput) {
            confirmPasswordInput.addEventListener('input', function() {
                validatePasswordMatch();
            });
        }
    }

    // Toggle password visibility
    function togglePasswordVisibility(button) {
        const targetId = button.dataset.target;
        const input = document.getElementById(targetId);
        const eyeIcon = button.querySelector('.eye-icon');
        const eyeOffIcon = button.querySelector('.eye-off-icon');

        if (input.type === 'password') {
            input.type = 'text';
            eyeIcon.classList.add('hidden');
            eyeOffIcon.classList.remove('hidden');
        } else {
            input.type = 'password';
            eyeIcon.classList.remove('hidden');
            eyeOffIcon.classList.add('hidden');
        }
    }

    // Validate password requirements
    function validatePasswordRequirements(password) {
        const requirements = {
            length: passwordRegex.length.test(password),
            uppercase: passwordRegex.uppercase.test(password),
            lowercase: passwordRegex.lowercase.test(password),
            number: passwordRegex.number.test(password),
            symbol: passwordRegex.symbol.test(password)
        };

        // Update UI for each requirement
        Object.keys(requirements).forEach(function(key) {
            const element = document.getElementById('req-' + key);
            if (element) {
                if (requirements[key]) {
                    element.classList.add('valid');
                } else {
                    element.classList.remove('valid');
                }
            }
        });

        return Object.values(requirements).every(function(val) { return val; });
    }

    // Validate password match
    function validatePasswordMatch() {
        const newPassword = document.getElementById('newPassword').value;
        const confirmPassword = document.getElementById('confirmPassword').value;
        const confirmPasswordError = document.getElementById('confirmPasswordError');
        const confirmPasswordInput = document.getElementById('confirmPassword');

        if (confirmPassword && newPassword !== confirmPassword) {
            confirmPasswordError.textContent = 'Password tidak cocok';
            confirmPasswordError.classList.add('show');
            confirmPasswordInput.classList.add('error');
            return false;
        } else {
            confirmPasswordError.classList.remove('show');
            confirmPasswordInput.classList.remove('error');
            return true;
        }
    }

    // Handle profile form submit
    function handleProfileSubmit(e) {
        e.preventDefault();

        // Clear previous errors
        clearErrors();

        const formData = {
            name: document.getElementById('name').value.trim(),
            address: document.getElementById('address').value.trim()
        };

        // Validate
        let hasError = false;

        if (!formData.name) {
            showFieldError('name', 'Nama harus diisi');
            hasError = true;
        }

        if (!formData.address) {
            showFieldError('address', 'Alamat harus diisi');
            hasError = true;
        }

        if (hasError) return;

        // Show confirmation modal
        showConfirmModal(
            'Konfirmasi Perubahan',
            'Apakah Anda yakin ingin menyimpan perubahan profil?',
            function() {
                saveProfile(formData);
            }
        );
    }

    // Save profile
    function saveProfile(formData) {
        const submitBtn = document.getElementById('saveProfileBtn');
        const btnText = submitBtn.querySelector('.btn-text');
        const btnLoading = submitBtn.querySelector('.btn-loading');
        const confirmBtn = document.getElementById('confirmModalBtn');
        const confirmBtnText = confirmBtn.querySelector('.btn-text');
        const confirmBtnLoading = confirmBtn.querySelector('.btn-loading');

        // Loading states
        submitBtn.disabled = true;
        confirmBtn.disabled = true;
        btnText.classList.add('hidden');
        btnLoading.classList.remove('hidden');
        confirmBtnText.classList.add('hidden');
        confirmBtnLoading.classList.remove('hidden');

        // Submit the form normally
        const form = document.getElementById('profileForm');
        // Ensure values are set
        form.querySelector('#name').value = formData.name;
        form.querySelector('#address').value = formData.address;

        form.submit();
    }

    // Handle password form submit
    function handlePasswordSubmit(e) {
        e.preventDefault();

        // Clear previous errors
        clearErrors();

        const formData = {
            oldPassword: document.getElementById('oldPassword').value,
            newPassword: document.getElementById('newPassword').value,
            confirmPassword: document.getElementById('confirmPassword').value
        };

        // Validate
        let hasError = false;

        if (!formData.oldPassword) {
            showFieldError('oldPassword', 'Password lama harus diisi');
            hasError = true;
        }

        if (!formData.newPassword) {
            showFieldError('newPassword', 'Password baru harus diisi');
            hasError = true;
        } else if (!validatePasswordRequirements(formData.newPassword)) {
            showFieldError('newPassword', 'Password tidak memenuhi persyaratan');
            hasError = true;
        }

        if (!formData.confirmPassword) {
            showFieldError('confirmPassword', 'Konfirmasi password harus diisi');
            hasError = true;
        } else if (!validatePasswordMatch()) {
            hasError = true;
        }

        if (hasError) return;

        // Show confirmation modal
        showConfirmModal(
            'Konfirmasi Ubah Password',
            'Apakah Anda yakin ingin mengubah password? Anda akan diminta login ulang setelah perubahan berhasil.',
            function() {
                changePassword(formData);
            }
        );
    }
    
    async function handleNotificationSubmit(e) {
        e.preventDefault();

        const formData = {
            notif_chat: document.getElementById('notifChat').checked,
            notif_auction: document.getElementById('notifAuction').checked,
            notif_order: document.getElementById('notifOrder').checked
        };

        const saveBtn = document.getElementById('saveNotificationBtn');
        const btnText = saveBtn.querySelector('.btn-text');
        const btnLoading = saveBtn.querySelector('.btn-loading');

        saveBtn.disabled = true;
        btnText.classList.add('hidden');
        btnLoading.classList.remove('hidden');

        try {
            // Check if any notification is being enabled
            const anyEnabled = formData.notif_chat || formData.notif_auction || formData.notif_order;

            if (anyEnabled) {
                // Check if already subscribed to push
                const isSubscribed = await checkPushSubscription();

                if (!isSubscribed) {
                    // Request browser notification permission
                    const hasPermission = await requestNotificationPermission();

                    if (!hasPermission) {
                        showToast('Anda harus mengizinkan notifikasi di browser untuk mengaktifkan fitur ini', 'error');
                        // Reset checkboxes
                        document.getElementById('notifChat').checked = false;
                        document.getElementById('notifAuction').checked = false;
                        document.getElementById('notifOrder').checked = false;
                        saveBtn.disabled = false;
                        btnText.classList.remove('hidden');
                        btnLoading.classList.add('hidden');
                        return;
                    }

                    // Subscribe to push notifications
                    await subscribeToPushNotifications();
                }
            }

            // Save to Node.js backend
            const response = await AjaxUtils.put('/api/node/push/preferences', {
                chat_enabled: formData.notif_chat,
                auction_enabled: formData.notif_auction,
                order_enabled: formData.notif_order
            }, {
                credentials: true
            });

            if (response.data.success) {
                currentUser.notif_chat = formData.notif_chat;
                currentUser.notif_auction = formData.notif_auction;
                currentUser.notif_order = formData.notif_order;

                showToast('Pengaturan notifikasi berhasil disimpan', 'success');
            } else {
                showToast(response.data.message || 'Gagal menyimpan pengaturan notifikasi', 'error');
            }
        } catch (error) {
            console.error('Error saving notification settings:', error);
            showToast('Gagal menyimpan pengaturan notifikasi', 'error');
        } finally {
            saveBtn.disabled = false;
            btnText.classList.remove('hidden');
            btnLoading.classList.add('hidden');
        }
    }

    // Check if user is already subscribed to push notifications
    async function checkPushSubscription() {
        try {
            if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
                return false;
            }

            const registration = await navigator.serviceWorker.ready;
            const subscription = await registration.pushManager.getSubscription();
            return subscription !== null;
        } catch (error) {
            console.error('Error checking push subscription:', error);
            return false;
        }
    }

    // Check notification permission status and show warning if needed
    async function checkNotificationPermissionStatus() {
        // Check if any notification preference is enabled (from database)
        const notifChat = document.getElementById('notifChat').checked;
        const notifAuction = document.getElementById('notifAuction').checked;
        const notifOrder = document.getElementById('notifOrder').checked;
        const anyEnabled = notifChat || notifAuction || notifOrder;

        console.log('[Profile] Checking notification status...');
        console.log('[Profile] Preferences enabled:', { chat: notifChat, auction: notifAuction, order: notifOrder });

        if (!anyEnabled) {
            console.log('[Profile] No notification preferences enabled, skipping setup.');
            return; // No need to check if all disabled
        }

        // Check if browser supports notifications
        if (!('Notification' in window)) {
            console.log('[Profile] Browser does not support notifications.');
            return;
        }

        // Check permission status
        const permission = Notification.permission;
        const isSubscribed = await checkPushSubscription();

        console.log('[Profile] Browser permission:', permission);
        console.log('[Profile] Push subscription:', isSubscribed ? 'subscribed' : 'not subscribed');

        // If preferences enabled in DB but not subscribed to browser push
        if (!isSubscribed && permission === 'granted') {
            // Permission granted but not subscribed - subscribe silently
            console.log('[Profile] Permission already granted but not subscribed. Auto-subscribing...');
            try {
                await subscribeToPushNotifications();
                showToast('Notifikasi browser berhasil diaktifkan!', 'success');
            } catch (error) {
                console.error('[Profile] Auto-subscribe failed:', error);
                showNotificationWarningBanner();
            }
        } else if (!isSubscribed || permission !== 'granted') {
            // Not subscribed - show banner (user can enable manually)
            console.log('[Profile] Not subscribed. Showing banner.');
            showNotificationWarningBanner();
        } else {
            console.log('[Profile] All good! Notifications already set up.');
        }
    }

    // Auto-setup push notifications on first visit
    async function autoSetupPushNotifications() {
        try {
            console.log('[Profile] Auto-setting up push notifications...');

            // Request permission
            const hasPermission = await requestNotificationPermission();

            if (hasPermission) {
                // Subscribe to push
                await subscribeToPushNotifications();
                console.log('[Profile] Auto-setup successful!');

                // Show success message
                showToast('Notifikasi browser berhasil diaktifkan!', 'success');
            } else {
                // User denied - show banner for future reference
                showNotificationWarningBanner();
            }
        } catch (error) {
            console.error('[Profile] Auto-setup failed:', error);
            // Show banner if auto-setup fails
            showNotificationWarningBanner();
        }
    }

    // Show warning banner for notification activation
    function showNotificationWarningBanner() {
        // Check if banner already exists
        let banner = document.getElementById('notificationWarningBanner');
        if (banner) {
            return; // Already showing
        }

        // Create banner element
        banner = document.createElement('div');
        banner.id = 'notificationWarningBanner';
        banner.className = 'notification-warning-banner';
        banner.innerHTML = `
            <div class="banner-content">
                <svg class="banner-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                          d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9">
                    </path>
                </svg>
                <div class="banner-text">
                    <strong>Aktifkan Notifikasi Browser</strong>
                    <p>Anda memiliki preferensi notifikasi aktif, tetapi belum mengizinkan notifikasi di browser.
                       Klik "Simpan Pengaturan Notifikasi" di bawah untuk mengaktifkan.</p>
                </div>
                <button class="banner-close" onclick="this.parentElement.parentElement.remove()">
                    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
                    </svg>
                </button>
            </div>
        `;

        // Insert banner before notification form
        const notificationForm = document.getElementById('notificationForm');
        if (notificationForm) {
            notificationForm.parentNode.insertBefore(banner, notificationForm);
        }
    }

    // Request browser notification permission
    async function requestNotificationPermission() {
        if (!('Notification' in window)) {
            console.error('Browser tidak mendukung notifikasi');
            return false;
        }

        // Check current permission
        if (Notification.permission === 'granted') {
            return true;
        }

        if (Notification.permission === 'denied') {
            alert('Anda telah memblokir notifikasi untuk website ini. Silakan ubah pengaturan browser Anda untuk mengaktifkan notifikasi.');
            return false;
        }

        // Request permission
        try {
            const permission = await Notification.requestPermission();
            return permission === 'granted';
        } catch (error) {
            console.error('Error requesting notification permission:', error);
            return false;
        }
    }

    // Subscribe to push notifications
    async function subscribeToPushNotifications() {
        try {
            // Check if service worker is supported
            if (!('serviceWorker' in navigator)) {
                throw new Error('Service Worker tidak didukung');
            }

            // Get service worker registration
            const registration = await navigator.serviceWorker.ready;

            // Check if already subscribed
            let subscription = await registration.pushManager.getSubscription();

            if (!subscription) {
                // Get VAPID public key
                const vapidResponse = await fetch('/api/node/push/vapid-public-key', {
                    credentials: 'include'
                });

                if (!vapidResponse.ok) {
                    throw new Error('Gagal mendapatkan VAPID key');
                }

                const vapidData = await vapidResponse.json();
                const vapidPublicKey = vapidData.data.publicKey;

                // Subscribe to push
                subscription = await registration.pushManager.subscribe({
                    userVisibleOnly: true,
                    applicationServerKey: vapidPublicKey
                });

                // Send subscription to backend
                const subscribeResponse = await fetch('/api/node/push/subscribe', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    credentials: 'include',
                    body: JSON.stringify({
                        subscription: subscription.toJSON()
                    })
                });

                if (!subscribeResponse.ok) {
                    throw new Error('Gagal menyimpan subscription');
                }

                console.log('Successfully subscribed to push notifications');
            }
        } catch (error) {
            console.error('Error subscribing to push notifications:', error);
            throw error;
        }
    }

    // Change password
    function changePassword(formData) {
        const submitBtn = document.getElementById('savePasswordBtn');
        const btnText = submitBtn.querySelector('.btn-text');
        const btnLoading = submitBtn.querySelector('.btn-loading');
        const confirmBtn = document.getElementById('confirmModalBtn');
        const confirmBtnText = confirmBtn.querySelector('.btn-text');
        const confirmBtnLoading = confirmBtn.querySelector('.btn-loading');

        submitBtn.disabled = true;
        confirmBtn.disabled = true;
        btnText.classList.add('hidden');
        btnLoading.classList.remove('hidden');
        confirmBtnText.classList.add('hidden');
        confirmBtnLoading.classList.remove('hidden');

        AjaxUtils.post(API_BASE_URL + '/user/change-password', {
            old_password: formData.oldPassword,
            new_password: formData.newPassword,
            confirm_password: formData.confirmPassword
        }, {
            credentials: true
        })
        .then(function(response) {
            if (response.data.success) {
                closeConfirmModal();
                showToast('Password berhasil diubah. Silakan login kembali.', 'success');
                
                // Redirect to login after 2 seconds
                setTimeout(function() {
                    window.location.href = '/login';
                }, 2000);
            } else {
                closeConfirmModal();
                showToast(response.data.message || 'Gagal mengubah password', 'error');
            }
        })
        .catch(function(error) {
            closeConfirmModal();
            if (error.status === 401) {
                showFieldError('oldPassword', 'Password lama tidak sesuai');
            } else {
                showToast(error.data?.message || 'Terjadi kesalahan', 'error');
            }
        })
        .finally(function() {
            submitBtn.disabled = false;
            confirmBtn.disabled = false;
            btnText.classList.remove('hidden');
            btnLoading.classList.add('hidden');
            confirmBtnText.classList.remove('hidden');
            confirmBtnLoading.classList.add('hidden');
        });
    }

    // Show confirmation modal
    function showConfirmModal(title, message, onConfirm) {
        const modal = document.getElementById('confirmModal');
        const modalTitle = document.getElementById('confirmModalTitle');
        const modalMessage = document.getElementById('confirmModalMessage');
        const confirmBtn = document.getElementById('confirmModalBtn');

        modalTitle.textContent = title;
        modalMessage.textContent = message;
        
        // Store the callback
        pendingAction = onConfirm;

        // Setup confirm button click
        confirmBtn.onclick = function() {
            if (pendingAction) {
                pendingAction();
            }
        };

        modal.classList.remove('hidden');
    }

    // Close confirmation modal
    window.closeConfirmModal = function() {
        const modal = document.getElementById('confirmModal');
        modal.classList.add('hidden');
        pendingAction = null;
    };

    // Show field error
    function showFieldError(fieldName, message) {
        const errorElement = document.getElementById(fieldName + 'Error');
        const inputElement = document.getElementById(fieldName);
        
        if (errorElement) {
            errorElement.textContent = message;
            errorElement.classList.add('show');
        }
        
        if (inputElement) {
            inputElement.classList.add('error');
        }
    }

    // Clear all errors
    function clearErrors() {
        const errorMessages = document.querySelectorAll('.error-message');
        errorMessages.forEach(function(error) {
            error.classList.remove('show');
        });

        const errorInputs = document.querySelectorAll('.form-input.error, .form-textarea.error');
        errorInputs.forEach(function(input) {
            input.classList.remove('error');
        });
    }

    // Show toast notification
    function showToast(message, type) {
        const toast = document.createElement('div');
        toast.className = 'toast-profile ' + (type || 'success');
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

    // Handle toast from server redirects via query params
    function handleServerFeedback() {
        const params = new URLSearchParams(window.location.search);
        const status = params.get('profile');
        const message = params.get('message');
        if (status === 'success') {
            showToast('Profil berhasil diperbarui', 'success');
            // Clean URL
            history.replaceState({}, document.title, window.location.pathname);
        } else if (status === 'error') {
            showToast(decodeURIComponent(message || 'Gagal memperbarui profil'), 'error');
            history.replaceState({}, document.title, window.location.pathname);
        }
    }

    // Auto-initialize
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function() { init(); handleServerFeedback(); });
    } else {
        init();
        handleServerFeedback();
    }
})();