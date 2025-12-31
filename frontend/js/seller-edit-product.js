(function() {
    'use strict';
    const MAX_NAME_LENGTH = 100;
    const MAX_DESCRIPTION_LENGTH = 1000;
    const MAX_INT_VALUE = 2147483647;
    const numberFormatter = typeof Intl !== 'undefined' && typeof Intl.NumberFormat === 'function'
        ? new Intl.NumberFormat('id-ID')
        : null;
    const MAX_INT_DISPLAY = numberFormatter ? numberFormatter.format(MAX_INT_VALUE) : MAX_INT_VALUE.toString();
    let quill;
    let productId;
    const backendBaseUrl = API_BASE_URL.replace(/\/api$/, '');
    const elements = {};
    const state = {
        isLoading: false,
        hasNewFile: false 
    };

    document.addEventListener('DOMContentLoaded', init);

    function init() {
        const urlParams = new URLSearchParams(window.location.search);
        productId = urlParams.get('id');
        if (!productId) {
            alert('ID Produk tidak ditemukan.');
            window.location.href = '/seller-products';
            return;
        }
        
        cacheElements();
        initQuill();
        bindEvents();
        initializeUser();
    }

    function cacheElements() {
        elements.form = document.getElementById('editProductForm');
        elements.formLoading = document.getElementById('formLoading');
        elements.saveButton = document.getElementById('saveButton');
        elements.cancelButton = document.getElementById('cancelButton');
        elements.navBalance = document.getElementById('storeBalance');
        elements.categorySelect = document.getElementById('category_id');
        elements.imageInput = document.getElementById('product_image');
        elements.imagePreview = document.getElementById('imagePreview');
        elements.imagePreviewContainer = document.getElementById('imagePreviewContainer');
        elements.imageUploadBox = document.getElementById('imageUploadBox');
        elements.changeImageButton = document.getElementById('changeImageButton');
        elements.descriptionHiddenInput = document.getElementById('description');
        elements.formAlert = document.getElementById('formAlert');
        elements.toast = document.getElementById('toastNotification');

        // Modal elements
        elements.confirmModalBackdrop = document.getElementById('confirmModalBackdrop');
        elements.confirmModal = document.getElementById('confirmModal');
        elements.closeConfirmModal = document.getElementById('closeConfirmModal');
        elements.cancelConfirmButton = document.getElementById('cancelConfirmButton');
        elements.confirmSaveButton = document.getElementById('confirmSaveButton');

        elements.inputs = {
            product_name: document.getElementById('product_name'),
            category_id: document.getElementById('category_id'),
            price: document.getElementById('price'),
            stock: document.getElementById('stock'),
            product_image: document.getElementById('product_image'),
            description: document.getElementById('descriptionEditor')
        };
    }

    function initQuill() {
        if (typeof Quill !== 'undefined') {
            quill = new Quill('#descriptionEditor', {
                theme: 'snow',
                modules: { toolbar: [
                    ['bold', 'italic', 'underline'],
                    [{ 'list': 'ordered'}, { 'list': 'bullet' }],
                    ['link'], ['clean']
                ]},
                placeholder: 'Masukkan deskripsi lengkap produk...'
            });
            
            setTimeout(() => {
                const toolbar = quill.getModule('toolbar').container;
                const boldBtn = toolbar.querySelector('.ql-bold');
                const italicBtn = toolbar.querySelector('.ql-italic');
                const underlineBtn = toolbar.querySelector('.ql-underline');
                const linkBtn = toolbar.querySelector('.ql-link');
                const cleanBtn = toolbar.querySelector('.ql-clean');
                const listBtns = toolbar.querySelectorAll('.ql-list');
                
                if (boldBtn) boldBtn.setAttribute('aria-label', 'Tebal');
                if (italicBtn) italicBtn.setAttribute('aria-label', 'Miring');
                if (underlineBtn) underlineBtn.setAttribute('aria-label', 'Garis bawah');
                if (linkBtn) linkBtn.setAttribute('aria-label', 'Sisipkan tautan');
                if (cleanBtn) cleanBtn.setAttribute('aria-label', 'Hapus format');
                if (listBtns[0]) listBtns[0].setAttribute('aria-label', 'Daftar bernomor');
                if (listBtns[1]) listBtns[1].setAttribute('aria-label', 'Daftar bullet');
            }, 0);
        }
    }

    function bindEvents() {
        elements.form.addEventListener('submit', handleSubmit);

        elements.cancelButton.addEventListener('click', () => window.location.href = '/seller-products');
        elements.changeImageButton.addEventListener('click', () => {
            elements.imagePreviewContainer.classList.add('seller-hidden');
            elements.imageUploadBox.classList.remove('seller-hidden');
            elements.imageInput.click();
        });
        elements.imageInput.addEventListener('change', handleImagePreview);

        // Modal events
        elements.confirmSaveButton.addEventListener('click', handleConfirmSave);
        elements.cancelConfirmButton.addEventListener('click', closeConfirmModal);
        elements.closeConfirmModal.addEventListener('click', closeConfirmModal);
        elements.confirmModalBackdrop.addEventListener('click', (e) => {
            if (e.target === elements.confirmModalBackdrop) {
                closeConfirmModal();
            }
        });
    }

    function initializeUser() {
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
            loadPageData();
        }).catch(() => {
            window.location.href = '/login';
        });
    }
    
    function fetchStoreBalance() {
        AjaxUtils.get(API_BASE_URL + '/seller/dashboard', { credentials: true })
            .then(response => {
                if (response.data.success) {
                    const balance = response.data.data.store.balance || 0;
                    elements.navBalance.textContent = 'Balance: ' + formatCurrency(balance);
                }
            }).catch(console.error);
    }

    function loadPageData() {
        AjaxUtils.get(API_BASE_URL + '/seller/products/' + productId, { credentials: true })
            .then(productResponse => {
                if (!productResponse.data.success) {
                    throw new Error(productResponse.data.message || 'Gagal memuat data produk');
                }

                return AjaxUtils.get(API_BASE_URL + '/seller/categories', { credentials: true })
                    .then(categoriesResponse => {
                        if (categoriesResponse.data.success) {
                            const categories = categoriesResponse.data.data.categories;
                            elements.categorySelect.innerHTML = '<option value="">Pilih Kategori</option>';
                            categories.forEach(cat => {
                                const option = document.createElement('option');
                                option.value = cat.category_id;
                                option.textContent = cat.name;
                                elements.categorySelect.appendChild(option);
                            });
                        }

                        populateForm(productResponse.data.data);
                        elements.formLoading.classList.add('seller-hidden');
                        elements.form.classList.remove('seller-hidden');
                    });
            })
            .catch(error => {
                // Immediately redirect on 404 or product not found, before showing any error
                if (error.status === 404 || (error.data && error.data.message && error.data.message.toLowerCase().includes('tidak ditemukan'))) {
                    window.location.replace('/404');
                    return;
                }

                // For network errors or other issues, also redirect to avoid confusion
                if (!error.status || error.message === 'Network error occurred') {
                    window.location.replace('/404');
                    return;
                }

                elements.formLoading.classList.add('seller-hidden');
                showFormAlert(getErrorMessage(error), 'error');
            });
    }
    
    function populateForm(product) {
        elements.inputs.product_name.value = product.product_name;
        elements.inputs.price.value = product.price;
        elements.inputs.stock.value = product.stock;
        if (product.category_id) {
            elements.inputs.category_id.value = product.category_id;
        }
        if (product.description) {
            quill.root.innerHTML = product.description;
        }
        if (product.main_image_path) {
            elements.imagePreview.src = backendBaseUrl + product.main_image_path;
        } else {
            elements.imagePreviewContainer.classList.add('seller-hidden');
            elements.imageUploadBox.classList.remove('seller-hidden');
        }
    }

    function handleImagePreview(event) {
        const file = event.target.files[0];
        if (file) {
            if (file.size > 2 * 1024 * 1024) {
                markFieldAsError('product_image');
                showToast('Ukuran file tidak boleh lebih dari 2MB.', 'error');
                event.target.value = '';
                state.hasNewFile = false;
                return;
            }

            state.hasNewFile = true;
            const reader = new FileReader();
            reader.onload = (e) => {
                elements.imagePreview.src = e.target.result;
                elements.imagePreviewContainer.classList.remove('seller-hidden'); 
                elements.imageUploadBox.classList.add('seller-hidden');
                clearFieldError('product_image');
            };
            reader.readAsDataURL(file);
        }
    }

    function validateForm() {
        clearAllErrors();
        let isValid = true;
        let firstErrorMessage = null;
        let firstErrorField = null;

        const nameValue = elements.inputs.product_name.value.trim();
        const priceRaw = elements.inputs.price.value.trim();
        const stockRaw = elements.inputs.stock.value.trim();
        let sanitizedPriceValue = null;
        let sanitizedStockValue = null;

        const registerError = (field, message) => {
            markFieldAsError(field);
            if (!firstErrorMessage) {
                firstErrorMessage = message;
                firstErrorField = field;
            }
            isValid = false;
        };

        if (!nameValue) {
            registerError('product_name', 'Nama produk wajib diisi.');
        } else if (nameValue.length > MAX_NAME_LENGTH) {
            registerError('product_name', 'Nama produk tidak boleh lebih dari ' + MAX_NAME_LENGTH + ' karakter.');
        }

        if (!elements.inputs.category_id.value) {
            registerError('category_id', 'Kategori wajib dipilih.');
        }

        if (priceRaw === '') {
            registerError('price', 'Harga wajib diisi.');
        } else if (!/^\d+$/.test(priceRaw)) {
            registerError('price', 'Harga harus berupa angka bulat.');
        } else {
            const priceValue = parseInt(priceRaw, 10);
            if (priceValue < 1000) {
                registerError('price', 'Harga minimal Rp 1.000.');
            } else if (priceValue > MAX_INT_VALUE) {
                registerError('price', 'Harga maksimal ' + MAX_INT_DISPLAY + '.');
            } else {
                sanitizedPriceValue = priceValue.toString();
            }
        }

        if (stockRaw === '') {
            registerError('stock', 'Stok wajib diisi.');
        } else if (!/^\d+$/.test(stockRaw)) {
            registerError('stock', 'Stok harus berupa angka bulat.');
        } else {
            const stockValue = parseInt(stockRaw, 10);
            if (stockValue < 0) {
                registerError('stock', 'Stok minimal 0.');
            } else if (stockValue > MAX_INT_VALUE) {
                registerError('stock', 'Stok maksimal ' + MAX_INT_DISPLAY + '.');
            } else {
                sanitizedStockValue = stockValue.toString();
            }
        }

        const descriptionText = quill.getText().trim();
        const descLength = descriptionText.length;
        if (descLength === 0) {
            registerError('description', 'Deskripsi wajib diisi.');
        } else if (descLength > MAX_DESCRIPTION_LENGTH) {
            registerError('description', 'Deskripsi tidak boleh lebih dari ' + MAX_DESCRIPTION_LENGTH + ' karakter.');
        }

        if (state.hasNewFile && !elements.inputs.product_image.files[0]) {
            registerError('product_image', 'File baru tidak valid atau batal dipilih.');
        }

        if (!isValid) {
            if (firstErrorMessage) {
                showToast(firstErrorMessage, 'error');
            }
            focusField(firstErrorField);
            return false;
        }

        elements.inputs.product_name.value = nameValue;
        if (sanitizedPriceValue !== null) {
            elements.inputs.price.value = sanitizedPriceValue;
        }
        if (sanitizedStockValue !== null) {
            elements.inputs.stock.value = sanitizedStockValue;
        }

        return true;
    }

    function handleSubmit(event) {
        event.preventDefault();
        if (state.isLoading || !validateForm()) {
            return;
        }

        // Show confirmation modal instead of directly saving
        openConfirmModal();
    }

    function openConfirmModal() {
        elements.confirmModalBackdrop.classList.remove('seller-hidden');
        elements.confirmModal.classList.remove('seller-hidden');
    }

    function closeConfirmModal() {
        elements.confirmModalBackdrop.classList.add('seller-hidden');
        elements.confirmModal.classList.add('seller-hidden');
        if (elements.confirmSaveButton) {
            elements.confirmSaveButton.disabled = false;
            elements.confirmSaveButton.textContent = 'Setujui Perubahan';
        }
    }

    function handleConfirmSave() {
        closeConfirmModal();
        saveProduct();
    }

    function saveProduct() {
        setLoading(true);
        elements.descriptionHiddenInput.value = quill.root.innerHTML;
        const formData = new FormData(elements.form);
        if (!state.hasNewFile) {
            formData.delete('product_image');
        }
        AjaxUtils.post(API_BASE_URL + '/seller/products/' + productId, formData, { credentials: true })
            .then(response => {
                if (response.data.success) {
                    showToast('Produk berhasil diupdate!', 'success');
                    setTimeout(() => {
                        window.location.href = '/seller-products';
                    }, 1500);
                } else {
                    showFormAlert(response.data.message || 'Terjadi kesalahan', 'error');
                    setLoading(false);
                }
            })
            .catch(error => {
                const message = getErrorMessage(error);
                showFormAlert(message, 'error');
                if (error.data && error.data.data && error.data.data.errors) {
                    handleServerErrors(error.data.data.errors);
                }
                setLoading(false);
            });
    }

    function setLoading(isLoading) {
        state.isLoading = isLoading;
        elements.saveButton.disabled = isLoading;
        elements.cancelButton.disabled = isLoading;
        elements.saveButton.querySelector('.btn-text').classList.toggle('seller-hidden', isLoading);
        elements.saveButton.querySelector('.btn-loading').classList.toggle('seller-hidden', !isLoading);
    }
    function getFieldElement(field) {
        switch (field) {
            case 'product_image':
                return elements.imageUploadBox;
            case 'description':
                return elements.inputs.description;
            default:
                return elements.inputs[field];
        }
    }

    function markFieldAsError(field) {
        const target = getFieldElement(field);
        if (target && target.classList) {
            target.classList.add('input-error');
        }
        const messageEl = document.getElementById(`error_${field}`);
        if (messageEl) {
            messageEl.textContent = '';
        }
    }

    function clearFieldError(field) {
        const target = getFieldElement(field);
        if (target && target.classList) {
            target.classList.remove('input-error');
        }
        const messageEl = document.getElementById(`error_${field}`);
        if (messageEl) {
            messageEl.textContent = '';
        }
    }

    function clearAllErrors() {
        Object.keys(elements.inputs).forEach(field => {
            clearFieldError(field);
        });
        if (elements.imageUploadBox) {
            elements.imageUploadBox.classList.remove('input-error');
        }
        if (elements.formAlert) {
            elements.formAlert.classList.add('seller-hidden');
            elements.formAlert.textContent = '';
        }
    }

    function focusField(field) {
        if (!field) {
            return;
        }
        if (field === 'description') {
            if (quill) {
                quill.focus();
                return;
            }
            const editor = elements.inputs.description;
            if (editor && typeof editor.focus === 'function') {
                editor.focus();
            }
            return;
        }
        const input = elements.inputs[field];
        if (input && typeof input.focus === 'function') {
            input.focus();
            return;
        }
        if (field === 'product_image' && elements.imageInput && typeof elements.imageInput.focus === 'function') {
            elements.imageInput.focus();
        }
    }

    function handleServerErrors(errors) {
        if (!errors || typeof errors !== 'object') {
            return;
        }

        let firstMessage = null;
        Object.keys(errors).forEach(key => {
            const message = Array.isArray(errors[key]) ? errors[key][0] : errors[key];
            markFieldAsError(key);
            if (!firstMessage && message) {
                firstMessage = message;
            }
        });

        if (firstMessage) {
            showToast(firstMessage, 'error');
        }
    }

    function showFormAlert(message, type = 'error') {
        showToast(message, type === 'success' ? 'success' : 'error');
    }
    function showToast(message, type = 'success') {
        elements.toast.textContent = message;
        elements.toast.className = `toast ${type}`;
        elements.toast.classList.remove('seller-hidden');
        setTimeout(() => {
            elements.toast.classList.add('seller-hidden');
        }, 3000);
    }
    function getErrorMessage(error) {
        if (!error) return 'Terjadi kesalahan tak terduga';
        if (typeof error === 'string') return error;
        if (error.data && error.data.message) return error.data.message;
        if (error.message) return error.message;
        return 'Terjadi kesalahan koneksi.';
    }
    function formatCurrency(value) {
        try {
            return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(value || 0);
        } catch (e) {
            return 'Rp' + (value || 0);
        }
    }
})();