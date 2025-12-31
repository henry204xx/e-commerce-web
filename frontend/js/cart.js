// cart.js
(function () {
  'use strict';

  const backendBaseUrl = API_BASE_URL.replace(/\/api$/, '');

  const elements = {
    // States
    loadingState: document.getElementById('loadingState'),
    emptyState: document.getElementById('emptyState'),
    guestState: document.getElementById('guestState'),
    cartContent: document.getElementById('cartContent'),
    
    // Cart content
    cartStores: document.getElementById('cartStores'),
    cartCount: document.getElementById('cartCount'),
    
    // Summary
    summaryItemCount: document.getElementById('summaryItemCount'),
    summaryStoreCount: document.getElementById('summaryStoreCount'),
    summaryGrandTotal: document.getElementById('summaryGrandTotal'),
    checkoutBtn: document.getElementById('checkoutBtn'),
    
    // Modal
    deleteModal: document.getElementById('deleteModal'),
    deleteProductName: document.getElementById('deleteProductName'),
    closeDeleteModal: document.getElementById('closeDeleteModal'),
    cancelDelete: document.getElementById('cancelDelete'),
    confirmDelete: document.getElementById('confirmDelete'),
    
    // Toast
    toast: document.getElementById('toast'),
    toastMessage: document.getElementById('toastMessage'),
    
    cartItemTemplate: document.getElementById('cartItemTemplate'),
    storeGroupTemplate: document.getElementById('storeGroupTemplate')
  };

  let currentUser = null;
  let cartData = null;
  let isUpdating = false;
  let pendingDeleteItem = null;

  // Debounce utility
  function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
      const later = () => {
        clearTimeout(timeout);
        func(...args);
      };
      clearTimeout(timeout);
      timeout = setTimeout(later, wait);
    };
  }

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
    elements.emptyState.classList.add('hidden');
    elements.guestState.classList.add('hidden');
    elements.cartContent.classList.add('hidden');
  }

  // Show empty state
  function showEmptyState() {
    elements.loadingState.classList.add('hidden');
    elements.emptyState.classList.remove('hidden');
    elements.guestState.classList.add('hidden');
    elements.cartContent.classList.add('hidden');
  }

  // Show guest state
  function showGuestState() {
    elements.loadingState.classList.add('hidden');
    elements.emptyState.classList.add('hidden');
    elements.guestState.classList.remove('hidden');
    elements.cartContent.classList.add('hidden');
  }

  // Show cart content
  function showCartContent() {
    elements.loadingState.classList.add('hidden');
    elements.emptyState.classList.add('hidden');
    elements.guestState.classList.add('hidden');
    elements.cartContent.classList.remove('hidden');
  }

  // Update cart count
  function updateCartCount(count) {
    if (elements.cartCount) {
      elements.cartCount.textContent = count || 0;
    }
    
    // Update navbar badge if available
    if (window.navbar && window.navbar.updateCartBadge) {
      window.navbar.updateCartBadge(count || 0);
    }
  }

  // Update cart summary
  function updateCartSummary(summary) {
    elements.summaryItemCount.textContent = summary.total_items || 0;
    elements.summaryStoreCount.textContent = summary.store_count || 0;
    elements.summaryGrandTotal.textContent = formatPrice(summary.grand_total || 0);
    
    // Enable/disable checkout button
    elements.checkoutBtn.disabled = (summary.total_items || 0) === 0;
    
    updateCartCount(summary.total_items);
  }


  function createCartItem(item, storeId) {
    const template = elements.cartItemTemplate.content.cloneNode(true);
    const cartItem = template.querySelector('.cart-item');
    
    // Set data attributes
    cartItem.setAttribute('data-cart-item-id', item.cart_item_id);
    cartItem.setAttribute('data-product-id', item.product_id);
    
    // Set image
    const imageUrl = item.main_image_path ? backendBaseUrl + item.main_image_path : '/public/images/placeholder.jpg';
    const img = template.querySelector('[data-cart-field="image"]');
    img.src = imageUrl;
    img.alt = item.product_name;
    img.onerror = function() { this.src = '/public/images/placeholder.jpg'; };
    
    // Set item details
    template.querySelector('[data-cart-field="name"]').textContent = item.product_name;
    template.querySelector('[data-cart-field="price"]').textContent = formatPrice(item.price);
    template.querySelector('[data-cart-field="stock"]').textContent = `Stok: ${item.stock}`;
    
    // Set quantity controls
    const decreaseBtn = template.querySelector('[data-cart-field="decreaseBtn"]');
    decreaseBtn.setAttribute('data-cart-item-id', item.cart_item_id);
    decreaseBtn.disabled = item.quantity <= 1;
    
    const quantityInput = template.querySelector('[data-cart-field="quantityInput"]');
    quantityInput.value = item.quantity;
    quantityInput.max = item.stock;
    quantityInput.setAttribute('data-cart-item-id', item.cart_item_id);
    
    const increaseBtn = template.querySelector('[data-cart-field="increaseBtn"]');
    increaseBtn.setAttribute('data-cart-item-id', item.cart_item_id);
    increaseBtn.disabled = item.quantity >= item.stock;
    
    // Set subtotal
    template.querySelector('[data-cart-field="subtotal"]').textContent = formatPrice(item.subtotal);
    
    // Set remove button
    const removeBtn = template.querySelector('[data-cart-field="removeBtn"]');
    removeBtn.setAttribute('data-cart-item-id', item.cart_item_id);
    removeBtn.setAttribute('data-product-name', item.product_name);
    
    return template;
  }

  function createStoreGroup(store) {
    const template = elements.storeGroupTemplate.content.cloneNode(true);
    const storeGroup = template.querySelector('.store-group');
    
    // Set data attribute
    storeGroup.setAttribute('data-store-id', store.store_id);
    
    // Set store name and link
    const nameLink = template.querySelector('[data-store-field="nameLink"]');
    nameLink.href = `/store-detail.html?id=${store.store_id}`;
    nameLink.textContent = store.store_name;
    
    // Set store total
    template.querySelector('[data-store-field="total"]').textContent = `Total: ${formatPrice(store.store_total)}`;
    
    // Add items
    const itemsContainer = template.querySelector('[data-store-field="itemsContainer"]');
    store.items.forEach(item => {
      const cartItem = createCartItem(item, store.store_id);
      itemsContainer.appendChild(cartItem);
    });
    
    return template;
  }

  // Render cart items
  function renderCartItems(data) {
    if (!data.stores || data.stores.length === 0) {
      showEmptyState();
      return;
    }

    // Clear existing content
    elements.cartStores.innerHTML = '';
    
    // Append each store group
    data.stores.forEach(store => {
      const storeGroup = createStoreGroup(store);
      elements.cartStores.appendChild(storeGroup);
    });
    
    updateCartSummary(data.summary);
    showCartContent();
    
    // Attach event listeners
    attachItemEventListeners();
  }

  // Attach event listeners to cart items
  function attachItemEventListeners() {
    // Quantity controls
    document.querySelectorAll('.decrease-qty').forEach(btn => {
      btn.addEventListener('click', handleQuantityDecrease);
    });
    
    document.querySelectorAll('.increase-qty').forEach(btn => {
      btn.addEventListener('click', handleQuantityIncrease);
    });
    
    document.querySelectorAll('.qty-input').forEach(input => {
      input.addEventListener('change', debouncedQuantityChange);
      input.addEventListener('input', validateQuantityInput);
    });
    
    // Remove buttons
    document.querySelectorAll('.remove-btn').forEach(btn => {
      btn.addEventListener('click', handleRemoveClick);
    });
  }

  // Handle quantity decrease
  function handleQuantityDecrease(e) {
    const cartItemId = e.currentTarget.dataset.cartItemId;
    const input = document.querySelector(`.qty-input[data-cart-item-id="${cartItemId}"]`);
    const currentValue = parseInt(input.value);
    
    if (currentValue > 1) {
      input.value = currentValue - 1;
      updateQuantity(cartItemId, currentValue - 1);
    }
  }

  // Handle quantity increase
  function handleQuantityIncrease(e) {
    const cartItemId = e.currentTarget.dataset.cartItemId;
    const input = document.querySelector(`.qty-input[data-cart-item-id="${cartItemId}"]`);
    const currentValue = parseInt(input.value);
    const maxValue = parseInt(input.max);
    
    if (currentValue < maxValue) {
      input.value = currentValue + 1;
      updateQuantity(cartItemId, currentValue + 1);
    }
  }

  // Validate quantity input
  function validateQuantityInput(e) {
    const input = e.target;
    const value = parseInt(input.value);
    const min = parseInt(input.min);
    const max = parseInt(input.max);
    
    if (value < min) {
      input.value = min;
    } else if (value > max) {
      input.value = max;
    }
  }

  const debouncedQuantityChange = debounce((e) => {
    const input = e.target;
    const cartItemId = input.dataset.cartItemId;
    const quantity = parseInt(input.value);
    
    if (quantity >= 1) {
      updateQuantity(cartItemId, quantity);
    }
  }, 500);

  // Update quantity via API
  async function updateQuantity(cartItemId, quantity) {
    if (isUpdating) return;
    
    try {
      isUpdating = true;
      
      // Add updating class to item
      const cartItem = document.querySelector(`[data-cart-item-id="${cartItemId}"]`);
      cartItem.classList.add('updating');
      
      const response = await AjaxUtils.put(`${API_BASE_URL}/cart`, {
        cart_item_id: parseInt(cartItemId),
        quantity: quantity
      }, {
        credentials: true
      });
      
      if (response.data && response.data.success) {
        // Reload cart to get updated data
        await loadCart();
        showToast('Berhasil memperbarui jumlah produk');
      } else {
        showToast(response.data?.message || 'Gagal memperbarui jumlah produk', 'error');
        await loadCart(); // Reload to reset UI
      }
      
    } catch (error) {
      console.error('Error updating quantity:', error);
      showToast('Gagal memperbarui jumlah produk', 'error');
      await loadCart(); // Reload to reset UI
    } finally {
      isUpdating = false;
    }
  }

  // Handle remove click
  function handleRemoveClick(e) {
    const cartItemId = e.currentTarget.dataset.cartItemId;
    const productName = e.currentTarget.dataset.productName;
    
    pendingDeleteItem = cartItemId;
    elements.deleteProductName.textContent = productName;
    elements.deleteModal.classList.remove('hidden');
  }

  // Remove item from cart
  async function removeItem(cartItemId) {
    try {
      // Show loading state on confirm button
      const confirmBtn = elements.confirmDelete;
      const btnText = confirmBtn.querySelector('.btn-text');
      const btnLoading = confirmBtn.querySelector('.btn-loading');
      
      btnText.classList.add('hidden');
      btnLoading.classList.remove('hidden');
      confirmBtn.disabled = true;
      
      const response = await AjaxUtils.ajax({
        url: `${API_BASE_URL}/cart`,
        method: 'DELETE',
        data: {
          cart_item_id: parseInt(cartItemId)
        },
        credentials: true
      });
      
      if (response.data && response.data.success) {
        // Close modal
        elements.deleteModal.classList.add('hidden');
        
        // Reload cart
        await loadCart();
        showToast('Produk berhasil dihapus dari keranjang');
      } else {
        showToast(response.data?.message || 'Gagal menghapus produk', 'error');
      }
      
    } catch (error) {
      console.error('Error removing item:', error);
      showToast('Gagal menghapus produk', 'error');
    } finally {
      // Reset button state
      const confirmBtn = elements.confirmDelete;
      const btnText = confirmBtn.querySelector('.btn-text');
      const btnLoading = confirmBtn.querySelector('.btn-loading');
      
      btnText.classList.remove('hidden');
      btnLoading.classList.add('hidden');
      confirmBtn.disabled = false;
      pendingDeleteItem = null;
    }
  }

  // Load cart data
  async function loadCart() {
    try {
      showLoadingState();
      
      const response = await AjaxUtils.get(`${API_BASE_URL}/cart`, {
        credentials: true
      });
      
      if (response.data && response.data.success) {
        cartData = response.data.data;
        renderCartItems(cartData);
      } else {
        showToast('Gagal memuat keranjang belanja', 'error');
        showEmptyState();
      }
      
    } catch (error) {
      console.error('Error loading cart:', error);
      if (error.status === 401) {
        showGuestState();
      } else {
        showToast('Gagal memuat keranjang belanja', 'error');
        showEmptyState();
      }
    }
  }

  // Handle checkout
  async function handleCheckout() {
    if (!cartData || !cartData.stores || cartData.stores.length === 0) {
      showToast('Keranjang belanja kosong', 'error');
      return;
    }

    // Check if checkout is enabled
    try {
      const response = await AjaxUtils.get(API_BASE_URL + '/user/feature-flags', {
        credentials: true
      });

      if (response.data.success && response.data.data) {
        const flags = response.data.data.flags;
        const checkoutEnabled = typeof flags.checkout_enabled === 'object'
          ? flags.checkout_enabled.enabled
          : flags.checkout_enabled;

        if (!checkoutEnabled) {
          window.location.href = '/feature-disabled?feature=checkout_enabled';
          return;
        }
      }
    } catch (error) {
      console.error('Error checking feature flags:', error);
    }

    // Redirect to checkout page
    window.location.href = '/checkout';
  }

  // Modal event listeners
  function setupModalListeners() {
    // Close modal handlers
    elements.closeDeleteModal.addEventListener('click', () => {
      elements.deleteModal.classList.add('hidden');
      pendingDeleteItem = null;
    });
    
    elements.cancelDelete.addEventListener('click', () => {
      elements.deleteModal.classList.add('hidden');
      pendingDeleteItem = null;
    });
    
    // Confirm delete
    elements.confirmDelete.addEventListener('click', () => {
      if (pendingDeleteItem) {
        removeItem(pendingDeleteItem);
      }
    });
    
    // Close modal on backdrop click
    elements.deleteModal.addEventListener('click', (e) => {
      if (e.target === elements.deleteModal || e.target.classList.contains('modal-backdrop')) {
        elements.deleteModal.classList.add('hidden');
        pendingDeleteItem = null;
      }
    });
    
    // Close modal on ESC key
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !elements.deleteModal.classList.contains('hidden')) {
        elements.deleteModal.classList.add('hidden');
        pendingDeleteItem = null;
      }
    });
  }

  // Initialize cart page
  async function init() {
    showLoadingState();

    // Check authentication
    try {
      currentUser = await checkAuth();

      // Check if user is a buyer
      if (currentUser && currentUser.role !== 'BUYER') {
        // Redirect sellers to their dashboard
        window.location.href = '/seller-dashboard';
        return;
      }

      // Check if checkout feature is enabled for authenticated users
      if (currentUser) {
        try {
          const response = await AjaxUtils.get(API_BASE_URL + '/user/feature-flags', {
            credentials: true
          });

          if (response.data.success && response.data.data) {
            const flags = response.data.data.flags;
            const checkoutEnabled = typeof flags.checkout_enabled === 'object'
              ? flags.checkout_enabled.enabled
              : flags.checkout_enabled;

            if (!checkoutEnabled) {
              window.location.href = '/feature-disabled?feature=checkout_enabled';
              return;
            }
          }
        } catch (error) {
          console.error('Error checking feature flags:', error);
        }
      }

      if (currentUser) {
        // Load cart data
        await loadCart();
      } else {
        showGuestState();
      }

    } catch (error) {
      console.error('Auth check failed:', error);
      showGuestState();
    }

    setupModalListeners();
    elements.checkoutBtn.addEventListener('click', handleCheckout);
  }

  // Start the application
  init();

  window.cartManager = {
    loadCart,
    updateCartCount
  };

})();