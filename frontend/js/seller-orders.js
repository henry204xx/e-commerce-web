(function() {
    'use strict';
    
    const backendBaseUrl = API_BASE_URL.replace(/\/api$/, '');
    const PER_PAGE_OPTIONS = [4, 8, 12, 20];
    const DEFAULT_PER_PAGE = PER_PAGE_OPTIONS[1];
    const elements = {};
    const state = {
        currentStatus: 'all',
        searchTerm: '',
        currentPage: 1,
        perPage: DEFAULT_PER_PAGE,
        totalPages: 1,
        totalItems: 0,
        isLoading: false,
        activeModal: null,
        activeOrderId: null,
        toastTimer: null
    };

    document.addEventListener('DOMContentLoaded', init);

    function init() {
        cacheElements();
        bindEvents();
        initializeUser();
    }

    function cacheElements() {
        elements.navBalance = document.getElementById('storeBalance');
        elements.statusTabs = document.getElementById('statusTabs');
        elements.searchInput = document.getElementById('searchInput');
        elements.loading = document.getElementById('orderLoading');
        elements.content = document.getElementById('orderContent');
        elements.tableBody = document.getElementById('orderTableBody');
        elements.emptyState = document.getElementById('orderEmptyState');
        elements.pagination = document.getElementById('orderPagination');
        elements.paginationInfo = document.getElementById('orderPaginationInfo');
        elements.pageStatus = document.getElementById('orderPageStatus');
        elements.prevPageButton = document.getElementById('orderPrevPageButton');
        elements.nextPageButton = document.getElementById('orderNextPageButton');
        elements.perPageSelect = document.getElementById('orderPerPageSelect');
        elements.alert = document.getElementById('orderAlert');
        elements.toast = document.getElementById('toastNotification');
        elements.toastMessage = document.getElementById('toastMessage');

        // Modals
        elements.modalBackdrop = document.getElementById('modalBackdrop');
        elements.modals = {
            detail: document.getElementById('detailModal'),
            approve: document.getElementById('approveModal'),
            reject: document.getElementById('rejectModal'),
            ship: document.getElementById('shipModal')
        };
        elements.rejectReasonInput = document.getElementById('rejectReason');
        elements.deliveryTimeInput = document.getElementById('deliveryTime');
        elements.confirmApproveButton = document.getElementById('confirmApproveButton');
        elements.confirmRejectButton = document.getElementById('confirmRejectButton');
        elements.confirmShipButton = document.getElementById('confirmShipButton');
    }

    function bindEvents() {
        // Filter Tab
        elements.statusTabs.addEventListener('click', e => {
            if (e.target.classList.contains('order-tab-btn')) {
                const status = e.target.dataset.status;
                if (status !== state.currentStatus) {
                    elements.statusTabs.querySelector('.active').classList.remove('active');
                    e.target.classList.add('active');
                    state.currentStatus = status;
                    state.currentPage = 1;
                    fetchOrders();
                }
            }
        });

        // Search
        elements.searchInput.addEventListener('input', debounce(e => {
            state.searchTerm = e.target.value;
            state.currentPage = 1;
            fetchOrders();
        }, 500));
        
        // Klik di dalam tabel (delegasi event)
        elements.tableBody.addEventListener('click', handleTableClick);
        
        // Modal close buttons
        document.querySelectorAll('.modal-close').forEach(btn => {
            btn.addEventListener('click', e => {
                const modalId = e.target.dataset.modalId;
                if (modalId) {
                    closeModal(elements.modals[modalId.replace('Modal', '')]);
                }
            });
        });

        // Close modal when clicking backdrop (outside modal)
        elements.modalBackdrop.addEventListener('click', e => {
            if (e.target === elements.modalBackdrop) {
                closeModal(state.activeModal);
            }
        });

        elements.confirmApproveButton.addEventListener('click', handleConfirmApprove);
        elements.confirmRejectButton.addEventListener('click', handleConfirmReject);
        elements.confirmShipButton.addEventListener('click', handleConfirmShip);

        if (elements.perPageSelect) {
            elements.perPageSelect.addEventListener('change', function(event) {
                const selectedValue = sanitizePerPage(event.target.value);
                if (selectedValue === state.perPage) {
                    return;
                }
                state.perPage = selectedValue;
                state.currentPage = 1;
                syncPerPageSelect();
                fetchOrders();
            });
        }

        if (elements.prevPageButton) {
            elements.prevPageButton.addEventListener('click', function() {
                if (elements.prevPageButton.disabled || state.currentPage <= 1) {
                    return;
                }
                state.currentPage -= 1;
                fetchOrders();
            });
        }

        if (elements.nextPageButton) {
            elements.nextPageButton.addEventListener('click', function() {
                if (elements.nextPageButton.disabled || state.currentPage >= state.totalPages) {
                    return;
                }
                state.currentPage += 1;
                fetchOrders();
            });
        }
    }

    function initializeUser() {
        setLoading(true);
        syncPerPageSelect();
        checkAuth().then(user => {
            if (!user) {
                window.location.href = '/login';
                return;
            }
            if (user.role !== 'SELLER') {
                // Redirect buyers to products page
                window.location.href = '/products';
                return;
            }
            fetchStoreBalance();
            fetchOrders();
        }).catch(() => {
            window.location.href = '/login';
        });
    }

    function fetchStoreBalance() {
        AjaxUtils.get(API_BASE_URL + '/seller/dashboard', { credentials: true })
            .then(res => {
                if(res.data.success) {
                    elements.navBalance.textContent = 'Balance: ' + formatCurrency(res.data.data.store.balance || 0);
                }
            }).catch(console.error);
    }

    function fetchOrders() {
        setLoading(true);
        clearAlert();
        applyPaginationState(true);

        const params = new URLSearchParams();
        params.append('status', state.currentStatus);
        params.append('page', state.currentPage);
        params.append('per_page', state.perPage);
        if (state.searchTerm) {
            params.append('search', state.searchTerm);
        }

        AjaxUtils.get(API_BASE_URL + '/seller/orders?' + params.toString(), { credentials: true })
            .then(res => {
                if (res.data && res.data.success) {
                    const payload = res.data.data || {};
                    const pagination = payload.pagination || {};

                    state.totalItems = typeof pagination.total === 'number' ? pagination.total : 0;
                    state.totalPages = typeof pagination.pages === 'number' ? pagination.pages : 0;
                    state.perPage = sanitizePerPage(typeof pagination.per_page === 'number' ? pagination.per_page : state.perPage);

                    const requestedPage = state.currentPage;
                    let normalizedPage = requestedPage;

                    if (state.totalPages > 0 && requestedPage > state.totalPages) {
                        normalizedPage = state.totalPages;
                    } else if (state.totalPages === 0 && requestedPage !== 1) {
                        normalizedPage = 1;
                    }

                    if (normalizedPage !== requestedPage) {
                        state.currentPage = normalizedPage;
                        setLoading(false);
                        applyPaginationState(false);
                        syncPerPageSelect();
                        fetchOrders();
                        return;
                    }

                    syncPerPageSelect();
                    renderOrders(payload.orders || []);
                    renderPagination(pagination);
                } else {
                    showAlert(res.data?.message || 'Gagal memuat pesanan', 'error');
                }
            })
            .catch(err => showAlert(getErrorMessage(err), 'error'))
            .finally(() => {
                setLoading(false);
                applyPaginationState(false);
                syncPerPageSelect();
            });
    }

    function renderOrders(orders) {
        elements.tableBody.innerHTML = '';
        if (orders.length === 0) {
            elements.emptyState.classList.remove('seller-hidden');
            return;
        }
        elements.emptyState.classList.add('seller-hidden');
        
        const statusMap = {
            waiting_approval: { text: 'Menunggu', class: 'status-waiting' },
            approved: { text: 'Disetujui', class: 'status-approved' },
            rejected: { text: 'Ditolak', class: 'status-rejected' },
            on_delivery: { text: 'Dikirim', class: 'status-delivery' },
            received: { text: 'Diterima', class: 'status-received' }
        };

        orders.forEach(order => {
            const row = document.createElement('tr');
            const status = statusMap[order.status] || { text: order.status, class: '' };
            
            let actions = `<button class="order-action-btn order-action-detail" data-action="detail" data-id="${order.order_id}">Detail</button>`;
            
            if (order.status === 'waiting_approval') {
                actions += `
                    <button class="order-action-btn order-action-approve" data-action="approve" data-id="${order.order_id}">Approve</button>
                    <button class="order-action-btn order-action-reject" data-action="reject" data-id="${order.order_id}">Reject</button>
                `;
            }
            if (order.status === 'approved') {
                actions += `
                    <button class="order-action-btn order-action-ship" data-action="ship" data-id="${order.order_id}">Kirim</button>
                `;
            }
            
            row.innerHTML = `
                <td>#${order.order_id}</td>
                <td>${new Date(order.created_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric'})}</td>
                <td>${order.buyer_name || 'N/A'}</td>
                <td>${formatCurrency(order.total_price)}</td>
                <td><span class="seller-badge ${status.class}">${status.text}</span></td>
                <td><div class="order-actions">${actions}</div></td>
            `;
            elements.tableBody.appendChild(row);
        });
    }
    
    function renderPagination(pagination) {
        if (!elements.paginationInfo || !elements.prevPageButton || !elements.nextPageButton) {
            return;
        }

        const totalItems = state.totalItems;
        const totalPages = state.totalPages > 0 ? state.totalPages : (totalItems > 0 ? 1 : 0);
        const currentPage = totalPages === 0 ? 1 : Math.min(state.currentPage, totalPages);

        let infoText = '';
        if (totalItems === 0) {
            infoText = 'Tidak ada pesanan untuk status ini.';
        } else {
            const pageLabel = totalPages === 0 ? 1 : totalPages;
            infoText = 'Menampilkan halaman ' + currentPage + ' dari ' + pageLabel + ' (' + totalItems + ' pesanan)';
        }
        elements.paginationInfo.textContent = infoText;

        if (elements.pageStatus) {
            elements.pageStatus.textContent = totalItems > 0 ? 'Halaman ' + currentPage + ' dari ' + totalPages : '';
        }

        elements.prevPageButton.disabled = currentPage <= 1 || totalItems === 0;
        elements.nextPageButton.disabled = totalItems === 0 || (totalPages !== 0 && currentPage >= totalPages);
    }
    
    function handleTableClick(e) {
        const target = e.target;
        if (!target.classList.contains('order-action-btn')) return;

        const action = target.dataset.action;
        const id = target.dataset.id;
        state.activeOrderId = id;

        if (action === 'approve') {
            document.getElementById('approveModalTitle').textContent = `Setujui Pesanan #${id}`;
            openModal(elements.modals.approve);
        } else if (action === 'reject') {
            document.getElementById('rejectModalTitle').textContent = `Tolak Pesanan #${id}`;
            elements.rejectReasonInput.value = '';
            clearFieldError('rejectReason');
            openModal(elements.modals.reject);
        } else if (action === 'ship') {
            document.getElementById('shipModalTitle').textContent = `Atur Pengiriman #${id}`;
            elements.deliveryTimeInput.value = '';
            clearFieldError('deliveryTime');
            openModal(elements.modals.ship);
        } else if (action === 'detail') {
            fetchOrderDetail(id);
        }
    }

    function handleConfirmApprove() {
        if (!state.activeOrderId) {
            showToast('Order tidak ditemukan. Silakan pilih ulang.', 'error');
            return;
        }
        console.log('Approving order:', state.activeOrderId);
        callApi(
            API_BASE_URL + `/seller/orders/${state.activeOrderId}/approve`,
            'POST',
            {},
            'Pesanan berhasil disetujui',
            elements.modals.approve
        ).catch(err => {
            console.error('Approve error:', err);
            const errorMsg = err && err.data && err.data.message ? err.data.message : getErrorMessage(err);
            showToast(errorMsg, 'error');
        });
    }
    
    function handleConfirmReject() {
        const reason = elements.rejectReasonInput.value.trim();
        if (!reason) {
            showFieldError('rejectReason', 'Alasan tidak boleh kosong.');
            return;
        }
        clearFieldError('rejectReason');
        if (!state.activeOrderId) {
            showToast('Order tidak ditemukan. Silakan pilih ulang.', 'error');
            return;
        }
        console.log('Rejecting order:', state.activeOrderId, 'Reason:', reason);
        callApi(
            API_BASE_URL + `/seller/orders/${state.activeOrderId}/reject`,
            'POST',
            { reason: reason },
            'Pesanan berhasil ditolak',
            elements.modals.reject
        ).catch(err => {
            console.error('Reject error:', err);
            if (err && err.status === 422) {
                const message = err.data?.message || 'Alasan penolakan wajib diisi.';
                showFieldError('rejectReason', message);
                showToast(message, 'error');
                return;
            }
            const errorMsg = err && err.data && err.data.message ? err.data.message : getErrorMessage(err);
            showToast(errorMsg, 'error');
        });
    }
    
    function handleConfirmShip() {
        const time = elements.deliveryTimeInput.value;
        if (!time) {
            showFieldError('deliveryTime', 'Waktu tidak boleh kosong.');
            return;
        }
        clearFieldError('deliveryTime');
        if (!state.activeOrderId) {
            showToast('Order tidak ditemukan. Silakan pilih ulang.', 'error');
            return;
        }
        callApi(
            API_BASE_URL + `/seller/orders/${state.activeOrderId}/ship`,
            'POST',
            { delivery_time: time },
            'Pesanan diatur untuk dikirim',
            elements.modals.ship
        ).catch(err => {
            if (err && err.status === 422) {
                const message = err.data?.message || 'Waktu pengiriman tidak valid.';
                showFieldError('deliveryTime', message);
                showToast(message, 'error');
                return;
            }
            const errorMsg = err && err.data && err.data.message ? err.data.message : getErrorMessage(err);
            showToast(errorMsg, 'error');
        });
    }
    
    function fetchOrderDetail(orderId) {
        AjaxUtils.get(API_BASE_URL + `/seller/orders/${orderId}`, { credentials: true })
            .then(res => {
                if (res.data.success) {
                    renderOrderDetail(res.data.data);
                    openModal(elements.modals.detail);
                } else {
                    showAlert(res.data.message, 'error');
                }
            })
            .catch(err => showAlert(getErrorMessage(err), 'error'));
    }
    
    function renderOrderDetail(order) {
        document.getElementById('detailModalTitle').textContent = `Detail Order #${order.order_id}`;
        const body = document.getElementById('detailModalBody');
        
        let itemsHtml = order.items.map(item => `
            <div class="order-item-detail">
                <img src="${item.main_image_path ? backendBaseUrl + item.main_image_path : '/public/images/placeholder.png'}" alt="${item.product_name}">
                <div>
                    <strong>${item.product_name}</strong>
                    <p>${item.quantity} x ${formatCurrency(item.price_at_order)} = ${formatCurrency(item.subtotal)}</p>
                </div>
            </div>
        `).join('');

        body.innerHTML = `
            <p><strong>Pembeli:</strong> ${order.buyer_name} (${order.buyer_email})</p>
            <p><strong>Alamat Kirim:</strong><br>${order.shipping_address.replace(/\n/g, '<br>')}</p>
            <p><strong>Total Pesanan:</strong> ${formatCurrency(order.total_price)}</p>
            <p><strong>Status:</strong> ${order.status}</p>
            ${order.status === 'rejected' ? `<p><strong>Alasan Ditolak:</strong> ${order.reject_reason}</p>` : ''}
            ${order.status === 'on_delivery' ? `<p><strong>Estimasi Tiba:</strong> ${new Date(order.delivery_time).toLocaleString('id-ID')}</p>` : ''}
            <hr>
            <strong>Item:</strong>
            ${itemsHtml}
        `;
    }

    // --- Helper Generik ---

    function callApi(url, method, data, successMsg, modalToClose = null) {
        return AjaxUtils.request({ url, method, data, credentials: true })
            .then(res => {
                if (res.data && res.data.success) {
                    showToast(successMsg, 'success');
                    if (modalToClose) closeModal(modalToClose);
                    fetchOrders(); // Refresh list
                    return res.data;
                }
                // If response is successful but data.success is false
                const error = {
                    data: res.data || { message: 'Permintaan gagal diproses.' },
                    status: res.status,
                    statusText: res.statusText
                };
                return Promise.reject(error);
            })
            .catch(err => {
                // Handle error - re-throw to be caught by specific handlers
                return Promise.reject(err);
            });
    }

    function handleApiError(err) {
        if (err && err.data && err.data.message) {
            showAlert(err.data.message, 'error');
        } else {
            showAlert(getErrorMessage(err), 'error');
        }
    }
    
    function openModal(modal) {
        elements.modalBackdrop.classList.remove('seller-hidden');
        modal.classList.remove('seller-hidden');
        state.activeModal = modal;
    }
    
    function closeModal(modal) {
        if (!modal) modal = state.activeModal;
        if (modal) {
            modal.classList.add('seller-hidden');
        }
        elements.modalBackdrop.classList.add('seller-hidden');
        state.activeModal = null;
        state.activeOrderId = null;
    }

    function setLoading(isLoading) {
        state.isLoading = isLoading;
        elements.loading.classList.toggle('seller-hidden', !isLoading);
        elements.content.classList.toggle('seller-hidden', isLoading);
    }
    
    function showAlert(message, type = 'error') {
        elements.alert.textContent = message;
        elements.alert.className = `seller-alert ${type === 'success' ? 'seller-alert-success' : 'seller-alert-error'}`;
        elements.alert.classList.remove('seller-hidden');
    }

    function clearAlert() {
        elements.alert.classList.add('seller-hidden');
    }

    function showToast(message, type = 'success') {
        if (state.toastTimer) {
            clearTimeout(state.toastTimer);
            state.toastTimer = null;
        }

        const toastType = type === 'error' ? 'error' : 'success';
        elements.toastMessage.textContent = message;
        elements.toast.className = `toast ${toastType}`;

        // Restart animation by forcing reflow
        void elements.toast.offsetHeight;

        state.toastTimer = setTimeout(() => {
            elements.toast.classList.add('hidden');
            state.toastTimer = null;
        }, 3500);
    }
    
    function showFieldError(field, message) {
        document.getElementById(`error_${field}`).textContent = message;
    }
    function clearFieldError(field) {
        document.getElementById(`error_${field}`).textContent = '';
    }

    function getErrorMessage(error) {
        if (error.data && error.data.message) return error.data.message;
        if (error.message) return error.message;
        return 'Terjadi kesalahan jaringan.';
    }

    function formatCurrency(value) {
        return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(value || 0);
    }
    
    function debounce(fn, delay) {
        let timeout;
        return function() {
            const args = arguments;
            clearTimeout(timeout);
            timeout = setTimeout(() => fn.apply(null, args), delay);
        };
    }

    function syncPerPageSelect() {
        if (!elements.perPageSelect) {
            return;
        }

        if (PER_PAGE_OPTIONS.indexOf(state.perPage) === -1) {
            state.perPage = DEFAULT_PER_PAGE;
        }

        const desiredValue = state.perPage.toString();
        if (elements.perPageSelect.value !== desiredValue) {
            elements.perPageSelect.value = desiredValue;
        }
    }

    function sanitizePerPage(value) {
        var numericValue = parseInt(value, 10);
        if (!Number.isNaN(numericValue) && PER_PAGE_OPTIONS.indexOf(numericValue) !== -1) {
            return numericValue;
        }
        return DEFAULT_PER_PAGE;
    }

    function applyPaginationState(isLoading) {
        if (!elements.perPageSelect || !elements.prevPageButton || !elements.nextPageButton) {
            return;
        }

        elements.perPageSelect.disabled = isLoading;

        if (isLoading) {
            elements.prevPageButton.disabled = true;
            elements.nextPageButton.disabled = true;
        }
    }
})();
