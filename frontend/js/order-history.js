// order-history.js
(function () {
  'use strict';

  const backendBaseUrl = API_BASE_URL.replace(/\/api$/, '');

  const elements = {
    // States
    loadingState: document.getElementById('loadingState'),
    emptyState: document.getElementById('emptyState'),
    ordersContent: document.getElementById('ordersContent'),
    ordersList: document.getElementById('ordersList'),
    
    // Filters
    filterControls: document.getElementById('filterControls'),
    statusFilter: document.getElementById('statusFilter'),
    sortOrder: document.getElementById('sortOrder'),
    
    // Modal
    orderModal: document.getElementById('orderModal'),
    orderDetails: document.getElementById('orderDetails'),
    
    // Confirmation Modal
    confirmModal: document.getElementById('confirmModal'),
    confirmOk: document.getElementById('confirmOk'),
    confirmCancel: document.getElementById('confirmCancel'),
    
    // Toast
    toast: document.getElementById('toast'),
    toastMessage: document.getElementById('toastMessage'),
    
    orderCardTemplate: document.getElementById('orderCardTemplate'),
    productThumbnailTemplate: document.getElementById('productThumbnailTemplate'),
    orderDetailTemplate: document.getElementById('orderDetailTemplate'),
    orderItemTemplate: document.getElementById('orderItemTemplate')
  };

  let currentUser = null;
  let allOrders = [];
  let currentFilters = {
    status: 'all',
    sort: 'newest'
  };

  // Format price
  const formatPrice = (price) =>
    new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(price);

  // Format date
  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(date);
  };

  // Get status label and class
  const getStatusInfo = (status) => {
    const statusMap = {
      'waiting_approval': { label: 'Menunggu Konfirmasi', class: 'waiting_approval' },
      'approved': { label: 'Disetujui', class: 'approved' },
      'rejected': { label: 'Ditolak', class: 'rejected' },
      'on_delivery': { label: 'Dalam Pengiriman', class: 'on_delivery' },
      'received': { label: 'Diterima', class: 'received' }
    };
    return statusMap[status] || { label: status, class: status };
  };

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
    elements.ordersContent.classList.add('hidden');
    elements.filterControls.classList.add('hidden');
  }

  // Show empty state
  function showEmptyState(hasOrders = false) {
    elements.loadingState.classList.add('hidden');
    elements.emptyState.classList.remove('hidden');
    elements.ordersContent.classList.add('hidden');
    // Always show filter controls so user can reset filter
    elements.filterControls.classList.remove('hidden');
  }

  // Show orders content
  function showOrdersContent() {
    elements.loadingState.classList.add('hidden');
    elements.emptyState.classList.add('hidden');
    elements.ordersContent.classList.remove('hidden');
    elements.filterControls.classList.remove('hidden');
  }

  function createProductThumbnails(products) {
    if (!products || products.length === 0) return null;

    const container = document.createElement('div');
    
    products.forEach(product => {
      const template = elements.productThumbnailTemplate.content.cloneNode(true);
      const imageUrl = product.main_image_path ? backendBaseUrl + product.main_image_path : '/public/images/placeholder.jpg';
      
      const img = template.querySelector('[data-product-field="image"]');
      img.src = imageUrl;
      img.alt = product.product_name;
      
      template.querySelector('[data-product-field="name"]').textContent = product.product_name;
      template.querySelector('[data-product-field="quantity"]').textContent = `x${product.quantity}`;
      
      container.appendChild(template);
    });
    
    return container;
  }

  function createOrderCard(order) {
    const statusInfo = getStatusInfo(order.status);
    const template = elements.orderCardTemplate.content.cloneNode(true);
    
    // Set order ID and date
    template.querySelector('[data-order-field="orderId"]').textContent = `Order #${order.order_id}`;
    template.querySelector('[data-order-field="date"]').textContent = formatDate(order.created_at);
    
    // Set status badge
    const statusBadge = template.querySelector('[data-order-field="statusBadge"]');
    statusBadge.textContent = statusInfo.label;
    statusBadge.classList.add(statusInfo.class);
    
    // Set store link
    const storeLink = template.querySelector('[data-order-field="storeLink"]');
    storeLink.href = `/store-detail.html?id=${order.store_id}`;
    storeLink.textContent = order.store_name;
    
    // Set products
    const productsContainer = template.querySelector('[data-order-field="products"]');
    const productsElements = createProductThumbnails(order.products);
    if (productsElements) {
      while (productsElements.firstChild) {
        productsContainer.appendChild(productsElements.firstChild);
      }
    }
    
    // Set item count and total
    template.querySelector('[data-order-field="itemCount"]').textContent = `${order.item_count} item`;
    template.querySelector('[data-order-field="totalPrice"]').textContent = `Total: ${formatPrice(order.total_price)}`;
    
    // Handle delivery info
    const deliveryInfo = template.querySelector('[data-order-field="deliveryInfo"]');
    if (order.status === 'on_delivery' && order.delivery_time) {
      deliveryInfo.classList.remove('hidden');
      deliveryInfo.querySelector('[data-order-field="deliveryTime"]').textContent = `Estimasi tiba: ${formatDate(order.delivery_time)}`;
    }
    
    // Handle reject info
    const rejectInfo = template.querySelector('[data-order-field="rejectInfo"]');
    if (order.status === 'rejected' && order.reject_reason) {
      rejectInfo.classList.remove('hidden');
      rejectInfo.querySelector('[data-order-field="refundAmount"]').textContent = `Dana dikembalikan: ${formatPrice(order.total_price)}`;
      rejectInfo.querySelector('[data-order-field="rejectReason"]').textContent = order.reject_reason;
    }
    
    // Set detail button
    const detailBtn = template.querySelector('[data-order-field="detailBtn"]');
    detailBtn.addEventListener('click', () => showOrderDetail(order.order_id));
    
    // Handle confirm button
    const confirmBtn = template.querySelector('[data-order-field="confirmBtn"]');
    if (order.needs_confirmation) {
      confirmBtn.classList.remove('hidden');
      confirmBtn.addEventListener('click', () => confirmOrderReceipt(order.order_id));
    }
    
    return template;
  }

  // Render orders
  function renderOrders(orders) {
    if (!orders || orders.length === 0) {

      const hasOrdersInGeneral = allOrders && allOrders.length > 0;
      
      // Update empty state message based on context
      if (hasOrdersInGeneral) {
        // Filtered but no results
        elements.emptyState.querySelector('h2').textContent = 'Tidak Ada Pesanan';
        elements.emptyState.querySelector('p').textContent = 'Tidak ada pesanan yang sesuai dengan filter yang dipilih';
        // Hide the "Mulai Belanja" button when filtering
        const shopButton = elements.emptyState.querySelector('.btn-primary');
        if (shopButton) {
          shopButton.classList.add('display-none');
          shopButton.classList.remove('display-inline-block');
        }
      } else {
        // No orders at all
        elements.emptyState.querySelector('h2').textContent = 'Belum Ada Pesanan';
        elements.emptyState.querySelector('p').textContent = 'Anda belum melakukan pemesanan apapun';
        // Show the "Mulai Belanja" button when no orders at all
        const shopButton = elements.emptyState.querySelector('.btn-primary');
        if (shopButton) {
          shopButton.classList.add('display-inline-block');
          shopButton.classList.remove('display-none');
        }
      }
      
      showEmptyState(hasOrdersInGeneral);
      return;
    }

    // Clear existing orders
    elements.ordersList.innerHTML = '';
    
    // Append each order card
    orders.forEach(order => {
      const orderCard = createOrderCard(order);
      elements.ordersList.appendChild(orderCard);
    });
    
    showOrdersContent();
  }

  // Load orders with filters
  async function loadOrders() {
    try {
      showLoadingState();

      const params = new URLSearchParams();
      if (currentFilters.status !== 'all') {
        params.append('status', currentFilters.status);
      }
      params.append('sort', currentFilters.sort);

      const response = await AjaxUtils.get(`${API_BASE_URL}/orders?${params.toString()}`, {
        credentials: true
      });

      if (response.data && response.data.success) {
        allOrders = response.data.data.orders;
        renderOrders(allOrders);
      } else {
        showToast('Gagal memuat riwayat pesanan', 'error');
        showEmptyState();
      }
    } catch (error) {
      console.error('Error loading orders:', error);
      showToast('Gagal memuat riwayat pesanan', 'error');
      showEmptyState();
    }
  }

  // Show order detail in modal
  async function showOrderDetail(orderId) {
    try {
      const response = await AjaxUtils.get(`${API_BASE_URL}/orders/${orderId}`, {
        credentials: true
      });

      if (response.data && response.data.success) {
        const order = response.data.data.order;
        renderOrderDetail(order);
        elements.orderModal.classList.remove('hidden');
      } else {
        showToast('Gagal memuat detail pesanan', 'error');
      }
    } catch (error) {
      console.error('Error loading order detail:', error);
      showToast('Gagal memuat detail pesanan', 'error');
    }
  }

  function renderOrderDetail(order) {
    const statusInfo = getStatusInfo(order.status);
    const template = elements.orderDetailTemplate.content.cloneNode(true);
    
    // Set order ID and date
    template.querySelector('[data-detail-field="orderId"]').textContent = `Order #${order.order_id}`;
    template.querySelector('[data-detail-field="date"]').textContent = formatDate(order.created_at);
    
    // Set status badge
    const statusBadge = template.querySelector('[data-detail-field="statusBadge"]');
    statusBadge.textContent = statusInfo.label;
    statusBadge.classList.add(statusInfo.class);
    
    // Set store info
    const storeLink = template.querySelector('[data-detail-field="storeLink"]');
    storeLink.href = `/store-detail.html?id=${order.store_id}`;
    storeLink.textContent = order.store_name;
    
    const storeDescription = template.querySelector('[data-detail-field="storeDescription"]');
    if (order.store_description) {
      storeDescription.textContent = order.store_description;
    } else {
      storeDescription.remove();
    }
    
    // Set order items
    const itemsContainer = template.querySelector('[data-detail-field="items"]');
    order.items.forEach(item => {
      const itemTemplate = elements.orderItemTemplate.content.cloneNode(true);
      const imageUrl = item.main_image_path ? backendBaseUrl + item.main_image_path : '/public/images/placeholder.jpg';
      
      const img = itemTemplate.querySelector('[data-item-field="image"]');
      img.src = imageUrl;
      img.alt = item.product_name;
      
      itemTemplate.querySelector('[data-item-field="name"]').textContent = item.product_name;
      
      const description = itemTemplate.querySelector('[data-item-field="description"]');
      if (item.description) {
        description.textContent = item.description;
      } else {
        description.remove();
      }
      
      itemTemplate.querySelector('[data-item-field="priceQty"]').textContent = `${item.quantity} x ${formatPrice(item.price_at_order)}`;
      itemTemplate.querySelector('[data-item-field="subtotal"]').textContent = formatPrice(item.subtotal);
      
      itemsContainer.appendChild(itemTemplate);
    });
    
    // Set total price
    template.querySelector('[data-detail-field="totalPrice"]').textContent = formatPrice(order.total_price);
    
    // Set shipping address
    const shippingAddress = template.querySelector('[data-detail-field="shippingAddress"]');
    shippingAddress.innerHTML = order.shipping_address.replace(/\n/g, '<br>');
    
    // Handle delivery section
    const deliverySection = template.querySelector('[data-detail-field="deliverySection"]');
    if (order.status === 'on_delivery' && order.delivery_time) {
      deliverySection.classList.remove('hidden');
      template.querySelector('[data-detail-field="deliveryTime"]').textContent = formatDate(order.delivery_time);
      
      const confirmationNote = template.querySelector('[data-detail-field="confirmationNote"]');
      if (order.needs_confirmation) {
        confirmationNote.classList.remove('hidden');
      }
    }
    
    // Handle reject section
    const rejectSection = template.querySelector('[data-detail-field="rejectSection"]');
    if (order.status === 'rejected' && order.reject_reason) {
      rejectSection.classList.remove('hidden');
      template.querySelector('[data-detail-field="refundAmount"]').textContent = formatPrice(order.total_price);
      template.querySelector('[data-detail-field="rejectReason"]').textContent = order.reject_reason;
    }
    
    // Handle confirm button
    const confirmBtn = template.querySelector('[data-detail-field="confirmBtn"]');
    if (order.needs_confirmation) {
      confirmBtn.classList.remove('hidden');
      confirmBtn.addEventListener('click', () => confirmOrderReceipt(order.order_id));
    }
    
    // Clear and append to modal
    elements.orderDetails.innerHTML = '';
    elements.orderDetails.appendChild(template);
  }

  // Show confirmation modal
  function showConfirmModal(orderId) {
    return new Promise((resolve) => {
      // Show modal
      elements.confirmModal.classList.remove('hidden');

      // Setup handlers
      const handleConfirm = () => {
        cleanup();
        resolve(true);
      };

      const handleCancel = () => {
        cleanup();
        resolve(false);
      };

      const cleanup = () => {
        elements.confirmOk.removeEventListener('click', handleConfirm);
        elements.confirmCancel.removeEventListener('click', handleCancel);
        elements.confirmModal.classList.add('hidden');
      };

      // Add event listeners
      elements.confirmOk.addEventListener('click', handleConfirm);
      elements.confirmCancel.addEventListener('click', handleCancel);
      
      // Close on overlay click
      const overlay = elements.confirmModal.querySelector('.modal-overlay');
      const closeBtn = elements.confirmModal.querySelector('.modal-close');
      
      const handleOverlayClick = () => {
        cleanup();
        resolve(false);
      };
      
      overlay.addEventListener('click', handleOverlayClick, { once: true });
      closeBtn.addEventListener('click', handleOverlayClick, { once: true });
    });
  }

  // Confirm order receipt
  async function confirmOrderReceipt(orderId) {
    const confirmed = await showConfirmModal(orderId);
    
    if (!confirmed) {
      return;
    }

    try {
      const response = await AjaxUtils.post(
        `${API_BASE_URL}/orders/${orderId}/confirm-receipt`,
        {},
        { credentials: true }
      );

      if (response.data && response.data.success) {
        showToast('Pesanan berhasil dikonfirmasi');
        elements.orderModal.classList.add('hidden');
        await loadOrders();
      } else {
        showToast(response.data?.message || 'Gagal mengkonfirmasi pesanan', 'error');
      }
    } catch (error) {
      console.error('Error confirming order:', error);
      showToast('Gagal mengkonfirmasi pesanan', 'error');
    }
  }

  // Close modal
  function setupModalHandlers() {
    const modalClose = document.querySelector('.modal-close');
    const modalOverlay = document.querySelector('.modal-overlay');
    
    if (modalClose) {
      modalClose.addEventListener('click', () => {
        elements.orderModal.classList.add('hidden');
      });
    }
    
    if (modalOverlay) {
      modalOverlay.addEventListener('click', () => {
        elements.orderModal.classList.add('hidden');
      });
    }
  }

  // Setup filter handlers
  function setupFilterHandlers() {
    elements.statusFilter.addEventListener('change', (e) => {
      currentFilters.status = e.target.value;
      loadOrders();
    });
    
    elements.sortOrder.addEventListener('change', (e) => {
      currentFilters.sort = e.target.value;
      loadOrders();
    });
  }

  // Initialize page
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

      // Setup handlers
      setupModalHandlers();
      setupFilterHandlers();

      // Load orders
      await loadOrders();

      // Show success message if coming from checkout
      const urlParams = new URLSearchParams(window.location.search);
      if (urlParams.get('checkout') === 'success') {
        showToast('Checkout berhasil! Pesanan Anda sedang menunggu konfirmasi dari penjual.');
      }

    } catch (error) {
      console.error('Error initializing order history:', error);
      window.location.href = '/login';
    }
  }

  // Start the application
  init();

})();
