(function() {
    'use strict';

    const backendBaseUrl = API_BASE_URL.replace(/\/api$/, '');
    const state = {
        store: null,
        quillEditor: null,
        isExporting: false
    };

    const elements = {};

    document.addEventListener('DOMContentLoaded', init);

    function init() {
        cacheElements();
        initQuillEditor();
        bindEvents();
        initializeUser();
    }

    function initQuillEditor() {
        if (typeof Quill !== 'undefined') {
            const editorElement = document.getElementById('storeDescriptionEditor');
            if (editorElement) {
                state.quillEditor = new Quill(editorElement, {
                    theme: 'snow',
                    modules: {
                        toolbar: [
                            ['bold', 'italic', 'underline'],
                            [{ 'list': 'ordered'}, { 'list': 'bullet' }],
                            ['link'],
                            ['clean']
                        ]
                    },
                    placeholder: 'Masukkan deskripsi toko...'
                });

                // Add character counter for description
                state.quillEditor.on('text-change', function() {
                    updateDescriptionCharCount();
                });
            }
        }
    }

    function cacheElements() {
        elements.loading = document.getElementById('dashboardLoading');
        elements.content = document.getElementById('dashboardContent');
        elements.logout = document.getElementById('logoutButton');
        elements.mobileLogout = document.getElementById('mobileLogoutButton');
        elements.navBalance = document.getElementById('storeBalance');
        elements.storeName = document.getElementById('storeName');
        elements.storeDescription = document.getElementById('storeDescription');
        elements.storeBalanceCard = document.getElementById('storeBalanceCard');
        elements.storeSince = document.getElementById('storeSince');
        elements.storeLogoImage = document.getElementById('storeLogoImage');
        elements.storeLogoInitial = document.getElementById('storeLogoInitial');
        elements.toggleEdit = document.getElementById('toggleEditStore');
        elements.storeForm = document.getElementById('storeEditForm');
        elements.storeAlert = document.getElementById('storeAlert');
        elements.storeNameInput = document.getElementById('storeNameInput');
        elements.storeDescriptionInput = document.getElementById('storeDescriptionInput');
        elements.descriptionCharCount = document.getElementById('storeDescriptionCharCount');
        elements.storeLogoInput = document.getElementById('storeLogoInput');
        elements.storeLogoPreview = document.getElementById('storeLogoPreview');
        elements.cancelEdit = document.getElementById('cancelEditStore');
        elements.saveStore = document.getElementById('saveStoreButton');
        elements.statTotalProducts = document.getElementById('statTotalProducts');
        elements.statPendingOrders = document.getElementById('statPendingOrders');
        elements.statLowStock = document.getElementById('statLowStock');
        elements.statRevenue = document.getElementById('statRevenue');
        elements.lowStockList = document.getElementById('lowStockList');
        elements.manageProducts = document.getElementById('manageProductsButton');
        elements.viewOrders = document.getElementById('viewOrdersButton');
        elements.addProduct = document.getElementById('addProductButton');
        elements.exportButton = document.getElementById('exportPerformanceButton');
        elements.exportFormat = document.getElementById('exportFormatSelect');
        elements.toast = document.getElementById('toastNotification');
    }

    function bindEvents() {
        if (elements.logout) {
            elements.logout.addEventListener('click', function() {
                logout();
            });
        }

        if (elements.mobileLogout) {
            elements.mobileLogout.addEventListener('click', function() {
                logout();
            });
        }

        if (elements.toggleEdit) {
            elements.toggleEdit.addEventListener('click', function() {
                toggleEditMode(true);
            });
        }

        if (elements.cancelEdit) {
            elements.cancelEdit.addEventListener('click', function() {
                resetForm();
                toggleEditMode(false);
            });
        }

        if (elements.storeLogoInput) {
            elements.storeLogoInput.addEventListener('change', handleLogoPreview);
        }

        if (elements.storeForm) {
            elements.storeForm.addEventListener('submit', submitStoreForm);
        }

        if (elements.manageProducts) {
            elements.manageProducts.addEventListener('click', function() {
                window.location.href = '/seller-products';
            });
        }

        if (elements.viewOrders) {
            elements.viewOrders.addEventListener('click', function() {
                window.location.href = '/seller-orders';
            });
        }

        if (elements.addProduct) {
            elements.addProduct.addEventListener('click', function() {
                window.location.href = '/seller-add-product';
            });
        }

        if (elements.exportButton) {
            elements.exportButton.addEventListener('click', handleExportPerformance);
        }
    }

    function handleExportPerformance() {
        if (state.isExporting) {
            return;
        }

        if (!state.store) {
            showToast('Data toko belum siap untuk diekspor', 'error');
            return;
        }

        const selectedFormat = elements.exportFormat && elements.exportFormat.value && ['csv', 'excel'].indexOf(elements.exportFormat.value) !== -1
            ? elements.exportFormat.value
            : 'csv';

        setExportLoading(true);

        const xhr = new XMLHttpRequest();
        const url = API_BASE_URL + '/seller/dashboard/export?format=' + encodeURIComponent(selectedFormat);

        xhr.open('GET', url, true);
        xhr.responseType = 'blob';
        xhr.withCredentials = true;

        xhr.onload = function() {
            if (xhr.status >= 200 && xhr.status < 300) {
                const blob = xhr.response;
                const disposition = xhr.getResponseHeader('Content-Disposition');
                let filename = getFilenameFromDisposition(disposition);

                if (!filename) {
                    const extension = selectedFormat === 'excel' ? 'xls' : 'csv';
                    filename = 'store-performance-' + Date.now() + '.' + extension;
                }

                const downloadUrl = window.URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = downloadUrl;
                link.download = filename;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);

                setTimeout(function() {
                    window.URL.revokeObjectURL(downloadUrl);
                }, 2000);

                showToast('Data performa berhasil diekspor!', 'success');
            } else {
                const reader = new FileReader();
                reader.onload = function() {
                    let message = 'Gagal mengekspor data performa';
                    try {
                        const payload = JSON.parse(reader.result);
                        if (payload && payload.message) {
                            message = payload.message;
                        }
                    } catch (e) {
                        message = reader.result || message;
                    }
                    showToast(message, 'error');
                };
                reader.readAsText(xhr.response);
            }
            setExportLoading(false);
        };

        xhr.onerror = function() {
            showToast('Gagal mengekspor data performa', 'error');
            setExportLoading(false);
        };

        xhr.send();
    }

    function setExportLoading(isLoading) {
        if (!elements.exportButton) {
            return;
        }

        if (isLoading) {
            state.isExporting = true;
            elements.exportButton.disabled = true;
            if (!elements.exportButton.dataset.originalText) {
                elements.exportButton.dataset.originalText = elements.exportButton.textContent;
            }
            elements.exportButton.textContent = 'Menyiapkan...';
        } else {
            state.isExporting = false;
            elements.exportButton.disabled = false;
            if (elements.exportButton.dataset.originalText) {
                elements.exportButton.textContent = elements.exportButton.dataset.originalText;
            }
        }
    }

    function getFilenameFromDisposition(disposition) {
        if (!disposition || typeof disposition !== 'string') {
            return null;
        }

        const utf8Match = disposition.match(/filename\*=UTF-8''([^;]+)/i);
        if (utf8Match && utf8Match[1]) {
            try {
                return decodeURIComponent(utf8Match[1]);
            } catch (error) {
                return utf8Match[1];
            }
        }

        const regularMatch = disposition.match(/filename="?([^\";]+)"?/i);
        if (regularMatch && regularMatch[1]) {
            return regularMatch[1];
        }

        return null;
    }

    function initializeUser() {
        setLoading(true);
        checkAuth().then(function(user) {
            if (!user) {
                window.location.href = '/login';
                return;
            }
            if (user.role !== 'SELLER') {
                // Redirect buyers to products page
                window.location.href = '/products';
                return;
            }
            fetchDashboard();
        }).catch(function() {
            window.location.href = '/login';
        });
    }

    function fetchDashboard() {
        setLoading(true);
        AjaxUtils.get(API_BASE_URL + '/seller/dashboard', {
            credentials: true
        }).then(function(response) {
            if (response.data && response.data.success) {
                state.store = response.data.data.store;
                renderDashboard(response.data.data);
                toggleEditMode(false);
                setLoading(false);
            } else {
                showToast('Gagal memuat dashboard', 'error');
                setLoading(false);
            }
        }).catch(function(error) {
            showToast(getErrorMessage(error), 'error');
            setLoading(false);
        });
    }

    function renderDashboard(data) {
        if (!data || !state.store) {
            return;
        }

        const storeNameText = state.store.store_name || '';

        if (elements.storeName) {
            const truncatedName = truncateText(storeNameText, 60);
            elements.storeName.textContent = truncatedName;
            if (storeNameText) {
                elements.storeName.title = storeNameText;
            } else {
                elements.storeName.removeAttribute('title');
            }
        }

        if (elements.storeDescription) {
            const descriptionHtml = state.store.store_description || '';
            if (descriptionHtml) {
                elements.storeDescription.innerHTML = descriptionHtml;
                const plainDescription = extractPlainText(descriptionHtml);
                elements.storeDescription.title = plainDescription;
                elements.storeDescription.classList.remove('store-description-empty');
            } else {
                elements.storeDescription.textContent = 'Belum ada deskripsi toko';
                elements.storeDescription.classList.add('store-description-empty');
                elements.storeDescription.removeAttribute('title');
            }
        }

        if (elements.navBalance) {
            elements.navBalance.textContent = 'Balance: ' + formatCurrency(state.store.balance || 0);
        }

        if (elements.storeBalanceCard) {
            elements.storeBalanceCard.textContent = 'Saldo Toko: ' + formatCurrency(state.store.balance || 0);
        }

        if (elements.storeSince) {
            elements.storeSince.textContent = 'Bergabung: ' + formatDate(state.store.created_at);
        }

        if (state.store.store_logo_path) {
            elements.storeLogoImage.src = backendBaseUrl + state.store.store_logo_path;
            elements.storeLogoImage.classList.remove('seller-hidden');
            elements.storeLogoInitial.classList.add('seller-hidden');
        } else {
            elements.storeLogoImage.classList.add('seller-hidden');
            elements.storeLogoInitial.classList.remove('seller-hidden');
            elements.storeLogoInitial.textContent = (storeNameText || 'NT')[0].toUpperCase();
        }

        if (elements.statTotalProducts) {
            elements.statTotalProducts.textContent = data.stats.total_products;
        }

        if (elements.statPendingOrders) {
            elements.statPendingOrders.textContent = data.stats.pending_orders;
        }

        if (elements.statLowStock) {
            elements.statLowStock.textContent = data.stats.low_stock_products;
        }

        if (elements.statRevenue) {
            elements.statRevenue.textContent = formatCurrency(data.stats.total_revenue || 0);
        }

        renderLowStock(data.low_stock_list || []);
        resetForm();
    }

    function renderLowStock(items) {
        if (!elements.lowStockList) {
            return;
        }

        elements.lowStockList.innerHTML = '';

        if (!items.length) {
            const emptyDiv = document.createElement('div');
            emptyDiv.className = 'empty-low-stock';
            emptyDiv.textContent = 'Semua stok berada di level aman';
            elements.lowStockList.appendChild(emptyDiv);
            return;
        }

        items.forEach(function(item) {
            const row = document.createElement('div');
            row.className = 'low-stock-item';

            const name = document.createElement('span');
            name.className = 'low-stock-name';
            const productName = item && item.product_name ? item.product_name : '';
            const truncatedProductName = truncateText(productName, 48);
            name.textContent = truncatedProductName;
            if (productName) {
                name.title = productName;
            } else {
                name.removeAttribute('title');
            }

            const value = document.createElement('span');
            value.className = 'low-stock-value';
            value.textContent = item.stock + ' unit';

            row.appendChild(name);
            row.appendChild(value);
            elements.lowStockList.appendChild(row);
        });
    }

    function toggleEditMode(active) {
        if (!elements.storeForm) {
            return;
        }

        if (active) {
            elements.storeForm.classList.remove('seller-hidden');
            if (elements.toggleEdit) {
                elements.toggleEdit.classList.add('seller-hidden');
            }
        } else {
            elements.storeForm.classList.add('seller-hidden');
            if (elements.toggleEdit) {
                elements.toggleEdit.classList.remove('seller-hidden');
            }
            clearAlert();
        }
    }

    function resetForm() {
        if (!state.store) {
            return;
        }

        if (elements.storeNameInput) {
            elements.storeNameInput.value = state.store.store_name || '';
        }

        if (state.quillEditor) {
            const htmlContent = state.store.store_description || '';
            state.quillEditor.root.innerHTML = htmlContent;
            updateDescriptionCharCount();
        }

        if (elements.storeLogoPreview) {
            if (state.store.store_logo_path) {
                elements.storeLogoPreview.src = backendBaseUrl + state.store.store_logo_path;
            } else {
                elements.storeLogoPreview.src = '';
            }
        }

        if (elements.storeLogoInput) {
            elements.storeLogoInput.value = '';
        }
    }

    function updateDescriptionCharCount() {
        if (!state.quillEditor || !elements.descriptionCharCount) {
            return;
        }

        const htmlContent = state.quillEditor.root.innerHTML;
        const plainText = extractPlainText(htmlContent);
        const currentLength = plainText.length;
        const maxLength = 1000;

        elements.descriptionCharCount.textContent = currentLength + '/' + maxLength;

        if (currentLength > maxLength) {
            elements.descriptionCharCount.classList.add('char-count-error');
        } else {
            elements.descriptionCharCount.classList.remove('char-count-error');
        }
    }

    function handleLogoPreview(event) {
        const file = event.target.files && event.target.files[0];
        if (!file) {
            if (elements.storeLogoPreview && state.store && state.store.store_logo_path) {
                elements.storeLogoPreview.src = backendBaseUrl + state.store.store_logo_path;
            }
            return;
        }

        const reader = new FileReader();
        reader.onload = function(e) {
            if (elements.storeLogoPreview) {
                elements.storeLogoPreview.src = e.target.result;
            }
        };
        reader.readAsDataURL(file);
    }

    function submitStoreForm(event) {
        event.preventDefault();
        if (!elements.storeForm || state.isExporting) {
            return;
        }

        const storeNameValue = elements.storeNameInput ? elements.storeNameInput.value.trim() : '';
        if (elements.storeNameInput) {
            elements.storeNameInput.value = storeNameValue;
        }

        let descriptionHtml = '';
        let plainDescription = '';

        if (state.quillEditor) {
            descriptionHtml = state.quillEditor.root.innerHTML;
            plainDescription = extractPlainText(descriptionHtml);
        } else if (elements.storeDescriptionInput) {
            descriptionHtml = elements.storeDescriptionInput.value || '';
            plainDescription = extractPlainText(descriptionHtml);
        }

        if (elements.storeDescriptionInput) {
            elements.storeDescriptionInput.value = descriptionHtml;
        }

        if (storeNameValue.length === 0) {
            showToast('Nama toko wajib diisi.', 'error');
            return;
        }

        if (storeNameValue.length > 100) {
            showToast('Nama toko maksimal 100 karakter.', 'error');
            return;
        }

        if (plainDescription.length === 0) {
            showToast('Deskripsi toko wajib diisi.', 'error');
            return;
        }

        if (plainDescription.length > 1000) {
            showToast('Deskripsi toko maksimal 1000 karakter.', 'error');
            return;
        }

        setButtonLoading(true);

        const formData = new FormData(elements.storeForm);

        AjaxUtils.post(API_BASE_URL + '/seller/store', formData, {
            credentials: true
        }).then(function(response) {
            if (response.data && response.data.success) {
                state.store = response.data.data.store;
                renderDashboard({
                    stats: {
                        total_products: elements.statTotalProducts ? parseInt(elements.statTotalProducts.textContent, 10) || 0 : 0,
                        pending_orders: elements.statPendingOrders ? parseInt(elements.statPendingOrders.textContent, 10) || 0 : 0,
                        low_stock_products: elements.statLowStock ? parseInt(elements.statLowStock.textContent, 10) || 0 : 0,
                        total_revenue: state.store ? state.store.total_revenue : 0
                    },
                    low_stock_list: []
                });
                toggleEditMode(false);
                showToast('Profil toko berhasil diperbarui!', 'success');
                fetchDashboard();
            } else {
                showToast('Gagal menyimpan perubahan', 'error');
            }
            setButtonLoading(false);
        }).catch(function(error) {
            console.error('Store update error:', error);
            showToast(getErrorMessage(error), 'error');
            setButtonLoading(false);
        });
    }

    function setLoading(isLoading) {
        if (elements.loading) {
            elements.loading.classList.toggle('seller-hidden', !isLoading);
        }
        if (elements.content) {
            elements.content.classList.toggle('seller-hidden', isLoading);
        }
    }

    function setButtonLoading(isLoading) {
        if (!elements.saveStore) {
            return;
        }
        if (isLoading) {
            elements.saveStore.disabled = true;
            elements.saveStore.dataset.original = elements.saveStore.textContent;
            elements.saveStore.textContent = 'Menyimpan...';
        } else {
            elements.saveStore.disabled = false;
            if (elements.saveStore.dataset.original) {
                elements.saveStore.textContent = elements.saveStore.dataset.original;
            }
        }
    }

    function clearAlert() {
        if (!elements.storeAlert) {
            return;
        }
        elements.storeAlert.classList.add('seller-hidden');
        elements.storeAlert.textContent = '';
        elements.storeAlert.classList.remove('seller-alert-success', 'seller-alert-error');
    }

    function getErrorMessage(error) {
        if (!error) {
            return 'Terjadi kesalahan tak terduga';
        }
        if (typeof error === 'string') {
            return error;
        }
        if (error.data && error.data.data && error.data.data.errors) {
            const errors = error.data.data.errors;
            const firstKey = Object.keys(errors)[0];
            if (firstKey && errors[firstKey]) {
                return errors[firstKey];
            }
        }
        if (error.data && error.data.message) {
            return error.data.message;
        }
        if (error.message) {
            return error.message;
        }
        return 'Terjadi kesalahan tak terduga';
    }

    function truncateText(value, maxLength) {
        if (!value || typeof value !== 'string') {
            return '';
        }
        if (typeof maxLength !== 'number' || maxLength <= 0) {
            return value.trim();
        }
        const trimmed = value.trim();
        if (trimmed.length <= maxLength) {
            return trimmed;
        }
        const sliceLength = Math.max(0, maxLength - 3);
        return trimmed.slice(0, sliceLength).trimEnd() + '...';
    }

    function extractPlainText(html) {
        if (!html || typeof html !== 'string') {
            return '';
        }
        const temp = document.createElement('div');
        temp.innerHTML = html;
        return (temp.textContent || temp.innerText || '').trim();
    }

    function formatCurrency(value) {
        try {
            return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(value || 0);
        } catch (e) {
            return 'Rp' + (value || 0);
        }
    }

    function formatDate(value) {
        if (!value) {
            return '-';
        }
        try {
            const date = new Date(value);
            return date.toLocaleDateString('id-ID', {
                day: '2-digit',
                month: 'long',
                year: 'numeric'
            });
        } catch (e) {
            return value;
        }
    }

    function showToast(message, type) {
        if (window.AppToast && typeof window.AppToast.show === 'function') {
            window.AppToast.show(message, type === 'error' ? 'error' : 'success');
            return;
        }

        if (!elements.toast) {
            return;
        }
        elements.toast.textContent = message;
        elements.toast.className = 'toast ' + (type || 'success');
        elements.toast.classList.remove('seller-hidden');

        setTimeout(function() {
            elements.toast.classList.add('seller-hidden');
        }, 3000);
    }
})();
