// checkout.js
(function () {
  'use strict';

  const backendBaseUrl = API_BASE_URL.replace(/\/api$/, '');

  const elements = {
    // States
    loadingState: document.getElementById('loadingState'),
    errorState: document.getElementById('errorState'),
    errorMessage: document.getElementById('errorMessage'),
    checkoutContent: document.getElementById('checkoutContent'),
    
    // Address
    addressDisplay: document.getElementById('addressDisplay'),
    addressEdit: document.getElementById('addressEdit'),
    editAddressBtn: document.getElementById('editAddressBtn'),
    cancelAddressBtn: document.getElementById('cancelAddressBtn'),
    saveAddressBtn: document.getElementById('saveAddressBtn'),
    recipientName: document.getElementById('recipientName'),
    shippingAddress: document.getElementById('shippingAddress'),
    editName: document.getElementById('editName'),
    editAddress: document.getElementById('editAddress'),
    
    // Order items
    orderItems: document.getElementById('orderItems'),
    
    // Balance
    currentBalance: document.getElementById('currentBalance'),
    totalAmount: document.getElementById('totalAmount'),
    remainingBalance: document.getElementById('remainingBalance'),
    balanceWarning: document.getElementById('balanceWarning'),
    topupBtn: document.getElementById('topupBtn'),
    
    // Summary
    summaryItemCount: document.getElementById('summaryItemCount'),
    summaryStoreCount: document.getElementById('summaryStoreCount'),
    summaryGrandTotal: document.getElementById('summaryGrandTotal'),
    checkoutBtn: document.getElementById('checkoutBtn'),
    
    // Modals
    confirmModal: document.getElementById('confirmModal'),
    closeConfirmModal: document.getElementById('closeConfirmModal'),
    cancelConfirm: document.getElementById('cancelConfirm'),
    confirmCheckout: document.getElementById('confirmCheckout'),
    confirmItemCount: document.getElementById('confirmItemCount'),
    confirmStoreCount: document.getElementById('confirmStoreCount'),
    confirmTotal: document.getElementById('confirmTotal'),
    
    // Toast
    toast: document.getElementById('toast'),
    toastMessage: document.getElementById('toastMessage'),

    orderItemTemplate: document.getElementById('orderItemTemplate'),
    storeGroupTemplate: document.getElementById('storeGroupTemplate')
  };

  let currentUser = null;
  let cartData = null;
  let shippingInfo = {
    name: '',
    address: ''
  };

  // Format price
  const formatPrice = (price) =>
    new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(price);

  // Show toast notification
  function showToast(message, type = 'success') {
    elements.toastMessage.textContent = message;
    elements.toast.className = `toast ${type}`;
    elements.toast.classList.remove('hidden');

    setTimeout(() => {
      elements.toast.classList.add('hidden');
    }, 4000);
  }

  // Show loading state
  function showLoadingState() {
    elements.loadingState.classList.remove('hidden');
    elements.errorState.classList.add('hidden');
    elements.checkoutContent.classList.add('hidden');
  }

  // Show error state
  function showErrorState(message) {
    elements.errorMessage.textContent = message;
    elements.loadingState.classList.add('hidden');
    elements.errorState.classList.remove('hidden');
    elements.checkoutContent.classList.add('hidden');
  }

  // Show checkout content
  function showCheckoutContent() {
    elements.loadingState.classList.add('hidden');
    elements.errorState.classList.add('hidden');
    elements.checkoutContent.classList.remove('hidden');
  }

  // Load cart data
  async function loadCartData() {
    try {
      const response = await AjaxUtils.get(`${API_BASE_URL}/cart`, {
        credentials: true
      });

      if (response.data && response.data.success) {
        cartData = response.data.data;
        
        // Check if cart is empty
        if (!cartData.stores || cartData.stores.length === 0) {
          showErrorState('Keranjang belanja Anda kosong');
          return false;
        }
        
        return true;
      } else {
        showErrorState('Gagal memuat data keranjang');
        return false;
      }
    } catch (error) {
      console.error('Error loading cart:', error);
      showErrorState('Gagal memuat data keranjang');
      return false;
    }
  }

  // Update shipping address display
  function updateAddressDisplay() {
    elements.recipientName.textContent = shippingInfo.name;
    elements.shippingAddress.textContent = shippingInfo.address;
  }

  function renderOrderItems() {
    // Clear existing content
    elements.orderItems.innerHTML = '';
    
    cartData.stores.forEach(store => {
      const storeTemplate = elements.storeGroupTemplate.content.cloneNode(true);
      
      // Set store name and total
      storeTemplate.querySelector('[data-store-field="name"]').textContent = store.store_name;
      storeTemplate.querySelector('[data-store-field="total"]').textContent = `Subtotal: ${formatPrice(store.store_total)}`;
      
      // Add items
      const itemsContainer = storeTemplate.querySelector('[data-store-field="itemsContainer"]');
      store.items.forEach(item => {
        const itemTemplate = elements.orderItemTemplate.content.cloneNode(true);
        
        // Set image
        const imageUrl = item.main_image_path ? backendBaseUrl + item.main_image_path : '/public/images/placeholder.jpg';
        const img = itemTemplate.querySelector('[data-order-field="image"]');
        img.src = imageUrl;
        img.alt = item.product_name;
        img.onerror = function() { this.src = '/public/images/placeholder.jpg'; };
        
        // Set item details
        itemTemplate.querySelector('[data-order-field="name"]').textContent = item.product_name;
        itemTemplate.querySelector('[data-order-field="price"]').textContent = formatPrice(item.price);
        itemTemplate.querySelector('[data-order-field="quantity"]').textContent = `Jumlah: ${item.quantity}`;
        itemTemplate.querySelector('[data-order-field="subtotal"]').textContent = formatPrice(item.subtotal);
        
        itemsContainer.appendChild(itemTemplate);
      });
      
      elements.orderItems.appendChild(storeTemplate);
    });
  }

  // Update summary
  function updateSummary() {
    const summary = cartData.summary;
    elements.summaryItemCount.textContent = summary.total_items;
    elements.summaryStoreCount.textContent = summary.store_count;
    elements.summaryGrandTotal.textContent = formatPrice(summary.grand_total);
    elements.totalAmount.textContent = formatPrice(summary.grand_total);
  }

  // Update balance info
  function updateBalanceInfo() {
    const currentBal = currentUser.balance || 0;
    const total = cartData.summary.grand_total;
    const remaining = currentBal - total;

    elements.currentBalance.textContent = formatPrice(currentBal);
    elements.remainingBalance.textContent = formatPrice(remaining);

    // Show warning if insufficient balance
    if (remaining < 0) {
      elements.balanceWarning.classList.remove('hidden');
      elements.checkoutBtn.disabled = true;
      elements.remainingBalance.classList.add('insufficient');
      elements.remainingBalance.classList.remove('sufficient');
    } else {
      elements.balanceWarning.classList.add('hidden');
      elements.checkoutBtn.disabled = false;
      elements.remainingBalance.classList.add('sufficient');
      elements.remainingBalance.classList.remove('insufficient');
    }
  }

  // Handle edit address
  function handleEditAddress() {
    elements.addressDisplay.classList.add('hidden');
    elements.addressEdit.classList.remove('hidden');
    elements.editAddressBtn.classList.add('hidden');
    
    elements.editName.value = shippingInfo.name;
    elements.editAddress.value = shippingInfo.address;
  }

  // Handle cancel address edit
  function handleCancelAddressEdit() {
    elements.addressDisplay.classList.remove('hidden');
    elements.addressEdit.classList.add('hidden');
    elements.editAddressBtn.classList.remove('hidden');
  }

  // Handle save address
  function handleSaveAddress() {
    const name = elements.editName.value.trim();
    const address = elements.editAddress.value.trim();

    if (!name || !address) {
      showToast('Nama dan alamat harus diisi', 'error');
      return;
    }

    shippingInfo.name = name;
    shippingInfo.address = address;
    
    updateAddressDisplay();
    handleCancelAddressEdit();
    showToast('Alamat pengiriman berhasil diperbarui');
  }

  function openTopupModal() {
    if (window.navbar && window.navbar.showTopupModal) {
      window.navbar.showTopupModal();
    }
  }

  // Open confirmation modal
  function openConfirmModal() {
    elements.confirmItemCount.textContent = cartData.summary.total_items;
    elements.confirmStoreCount.textContent = cartData.summary.store_count;
    elements.confirmTotal.textContent = formatPrice(cartData.summary.grand_total);
    elements.confirmModal.classList.remove('hidden');
  }

  // Close confirmation modal
  function closeConfirmModal() {
    elements.confirmModal.classList.add('hidden');
  }

  // Process checkout
  async function processCheckout() {
    // Show loading
    const btnText = elements.confirmCheckout.querySelector('.btn-text');
    const btnLoading = elements.confirmCheckout.querySelector('.btn-loading');
    btnText.classList.add('hidden');
    btnLoading.classList.remove('hidden');
    elements.confirmCheckout.disabled = true;

    // Populate hidden form and submit
    const form = document.getElementById('checkoutForm');
    document.getElementById('shipping_name_input').value = shippingInfo.name;
    document.getElementById('shipping_address_input').value = shippingInfo.address;

    form.submit();
  }

  // Setup event listeners
  function setupEventListeners() {
    // Address
    elements.editAddressBtn.addEventListener('click', handleEditAddress);
    elements.cancelAddressBtn.addEventListener('click', handleCancelAddressEdit);
    elements.saveAddressBtn.addEventListener('click', handleSaveAddress);

    // Top-up (uses navbar modal)
    elements.topupBtn.addEventListener('click', openTopupModal);

    // Listen for balance updates from navbar
    window.addEventListener('balanceUpdated', (e) => {
      currentUser.balance = e.detail.balance;
      updateBalanceInfo();
    });

    // Checkout
    elements.checkoutBtn.addEventListener('click', openConfirmModal);
    elements.closeConfirmModal.addEventListener('click', closeConfirmModal);
    elements.cancelConfirm.addEventListener('click', closeConfirmModal);
    elements.confirmCheckout.addEventListener('click', processCheckout);

    // Close modals on backdrop click
    elements.confirmModal.addEventListener('click', (e) => {
      if (e.target === elements.confirmModal || e.target.classList.contains('modal-backdrop')) {
        closeConfirmModal();
      }
    });

    // ESC key to close modals
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!elements.confirmModal.classList.contains('hidden')) {
          closeConfirmModal();
        }
      }
    });
  }

  // Initialize checkout page
  async function init() {
    showLoadingState();

    try {
      // Check authentication
      currentUser = await checkAuth();
      
      if (!currentUser) {
        window.location.href = '/login';
        return;
      }

      // Check if user is a buyer
      if (currentUser.role !== 'BUYER') {
        // Redirect sellers to their dashboard
        window.location.href = '/seller-dashboard';
        return;
      }

      // Initialize shipping info from user profile
      shippingInfo.name = currentUser.name;
      shippingInfo.address = currentUser.address;
      updateAddressDisplay();

      // Load cart data
      const success = await loadCartData();
      if (!success) {
        return;
      }

      // Render UI
      renderOrderItems();
      updateSummary();
      updateBalanceInfo();
      showCheckoutContent();

      // Setup event listeners
      setupEventListeners();

      const checkoutForm = document.getElementById('checkoutForm');
      if (checkoutForm) {
        checkoutForm.action = backendBaseUrl + '/checkout';
      }

      const params = new URLSearchParams(window.location.search);
      const err = params.get('error');
      if (err) {
        showToast(decodeURIComponent(err), 'error');
        history.replaceState({}, document.title, window.location.pathname);
      }

    } catch (error) {
      console.error('Error initializing checkout:', error);
      showErrorState('Terjadi kesalahan saat memuat halaman');
    }
  }

  // Start the application
  init();

})();
