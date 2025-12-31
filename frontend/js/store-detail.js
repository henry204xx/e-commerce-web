// store-detail.js
(function () {
  'use strict';

  const backendBaseUrl = API_BASE_URL.replace(/\/api$/, '');

  const elements = {
    // Store elements
    storeLogo: document.getElementById('storeLogo'),
    storeName: document.getElementById('storeName'),
    storeDescription: document.getElementById('storeDescription'),
    productCount: document.getElementById('productCount'),
    storeCreated: document.getElementById('storeCreated'),
    breadcrumbStore: document.getElementById('breadcrumbStore'),
    
    // Search & Filter elements
    searchInput: document.getElementById('searchInput'),
    categoryFilter: document.getElementById('categoryFilter'),
    priceMin: document.getElementById('priceMin'),
    priceMax: document.getElementById('priceMax'),
    applyFilters: document.getElementById('applyFilters'),
    resetFilters: document.getElementById('resetFilters'),
    itemsPerPage: document.getElementById('itemsPerPage'),
    
    // Products elements
    productsContainer: document.getElementById('productsContainer'),
    productsCount: document.getElementById('productsCount'),
    pagination: document.getElementById('pagination'),
    loadingState: document.getElementById('loadingState'),
    emptyState: document.getElementById('emptyState'),
    emptyMessage: document.getElementById('emptyMessage'),
    
    // Toast
    toast: document.getElementById('toast'),
    toastMessage: document.getElementById('toastMessage'),
    
    // Templates
    productCardTemplate: document.getElementById('productCardTemplate')
  };

  let currentStore = null;
  let currentProducts = null;
  let currentPage = 1;
  let totalPages = 1;
  let itemsPerPage = 12;
  let isGuest = true;
  let currentUser = null;

  // Get store ID from URL
  function getStoreId() {
    const params = new URLSearchParams(window.location.search);
    return parseInt(params.get("id"));
  }

  // Format price
  const formatPrice = (v) =>
    new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(v);

  // Format date
  function formatDate(dateString) {
    const date = new Date(dateString);
    const options = { year: 'numeric', month: 'long' };
    return date.toLocaleDateString('id-ID', options);
  }

  // Show toast notification
  function showToast(message, type = 'success') {
    elements.toastMessage.textContent = message;

    const toastContent = elements.toast.querySelector('.toast-content');
    if (type === 'error') {
      toastContent.classList.add('error-toast');
      toastContent.classList.remove('success-toast');
    } else {
      toastContent.classList.add('success-toast');
      toastContent.classList.remove('error-toast');
    }

    elements.toast.classList.remove('hidden');

    setTimeout(() => {
      elements.toast.classList.add('hidden');
    }, 3000);
  }

  // Show/hide loading state
  function setLoadingState(isLoading) {
    if (isLoading) {
      elements.loadingState.classList.remove('hidden');
      elements.emptyState.classList.add('hidden');
      elements.productsContainer.innerHTML = '';
      elements.pagination.innerHTML = '';
    } else {
      elements.loadingState.classList.add('hidden');
    }
  }

  // Load store data
  function loadStore() {
    const storeId = getStoreId();
    if (!storeId) {
      showToast('Toko tidak ditemukan', 'error');
      setTimeout(() => window.location.href = '/products', 2000);
      return;
    }

    const url = `${API_BASE_URL}/stores/${storeId}`;

    AjaxUtils.get(url, { credentials: true })
      .then(response => {
        if (response.data && response.data.data) {
          currentStore = response.data.data;
          renderStoreInfo();
          loadProducts();
        } else {
          throw new Error('Toko tidak ditemukan');
        }
      })
      .catch(err => {
        console.error('Error loading store:', err);
        showToast('Gagal memuat data toko', 'error');
        setTimeout(() => window.location.href = '/products', 2000);
      });
  }

  // Render store info
  function renderStoreInfo() {
    if (!currentStore) return;

    elements.storeName.textContent = currentStore.store_name;

    if (currentStore.store_description) {
      elements.storeDescription.innerHTML = currentStore.store_description;
    } else {
      elements.storeDescription.textContent = 'Tidak ada deskripsi';
    }

    elements.breadcrumbStore.textContent = currentStore.store_name;
    
    if (currentStore.store_logo_path) {
      elements.storeLogo.src = backendBaseUrl + currentStore.store_logo_path;
      elements.storeLogo.alt = `Logo ${currentStore.store_name}`;
    } else {
      elements.storeLogo.src = '/public/images/default-store.png';
      elements.storeLogo.alt = 'Logo toko default';
    }

    if (currentStore.created_at) {
      elements.storeCreated.textContent = `Bergabung ${formatDate(currentStore.created_at)}`;
    }

    document.title = `${currentStore.store_name} - Nimonspedia`;
  }

  // Load products from store
  function loadProducts(page = 1) {
    const storeId = getStoreId();
    if (!storeId) return;

    setLoadingState(true);
    currentPage = page;

    const filters = {
      q: elements.searchInput.value.trim(),
      category: elements.categoryFilter.value,
      price_min: elements.priceMin.value,
      price_max: elements.priceMax.value,
      page: page,
      per_page: itemsPerPage
    };

    const queryParams = new URLSearchParams();
    Object.keys(filters).forEach(key => {
      if (filters[key]) {
        queryParams.append(key, filters[key]);
      }
    });

    const url = `${API_BASE_URL}/stores/${storeId}/products?${queryParams.toString()}`;

    AjaxUtils.get(url, { credentials: true })
      .then(response => {
        if (response.data && response.data.data) {
          currentProducts = response.data.data;
          renderProducts();
          renderPagination();
          updateProductCount();
        } else {
          throw new Error('Gagal memuat produk');
        }
      })
      .catch(err => {
        console.error('Error loading products:', err);
        showToast('Gagal memuat produk', 'error');
        elements.emptyState.classList.remove('hidden');
        elements.emptyMessage.textContent = 'Gagal memuat produk. Silakan coba lagi.';
      })
      .finally(() => {
        setLoadingState(false);
      });
  }

  // Update product count display
  function updateProductCount() {
    if (!currentProducts) return;

    const count = currentProducts.total || 0;
    elements.productCount.textContent = `${count} produk`;
    elements.productsCount.textContent = `${count} produk`;
  }

  // Render products grid
  function renderProducts() {

    elements.loadingState.classList.add('hidden');

    if (!currentProducts || !currentProducts.items || currentProducts.items.length === 0) {
      elements.emptyState.classList.remove('hidden');
      elements.emptyMessage.textContent = 'Tidak ada produk yang sesuai dengan filter Anda';
      elements.productsContainer.innerHTML = '';
      elements.pagination.innerHTML = '';
      return;
    }

    elements.emptyState.classList.add('hidden');

    // Clear existing products
    elements.productsContainer.innerHTML = '';

    currentProducts.items.forEach(product => {
      const template = elements.productCardTemplate.content.cloneNode(true);
      const imageUrl = product.main_image_path ? backendBaseUrl + product.main_image_path : '/public/images/default-product.png';
      
      // Set product link
      const link = template.querySelector('[data-product-field="link"]');
      link.href = `/product-detail?id=${product.product_id}`;
      
      // Set image
      const img = template.querySelector('[data-product-field="image"]');
      img.src = imageUrl;
      img.alt = product.product_name;
      
      // Show out of stock badge if needed
      if (product.stock === 0) {
        template.querySelector('[data-product-field="outOfStockBadge"]').classList.remove('hidden');
      }
      
      // Set product details
      template.querySelector('[data-product-field="title"]').textContent = product.product_name;
      template.querySelector('[data-product-field="price"]').textContent = formatPrice(product.price);
      
      // Set categories
      const categoriesEl = template.querySelector('[data-product-field="categories"]');
      if (product.categories) {
        categoriesEl.textContent = product.categories;
      } else {
        categoriesEl.remove();
      }
      
      // Set stock
      const stockEl = template.querySelector('[data-product-field="stock"]');
      if (product.stock > 0) {
        stockEl.textContent = `Stok: ${product.stock}`;
        stockEl.classList.add('in-stock');
      } else {
        stockEl.textContent = 'Habis';
        stockEl.classList.add('out-of-stock');
      }
      
      elements.productsContainer.appendChild(template);
    });
  }

  // Render pagination using DOM creation
  function renderPagination() {
    if (!currentProducts) return;

    totalPages = currentProducts.total_pages || 1;
    
    if (totalPages <= 1) {
      elements.pagination.innerHTML = '';
      return;
    }

    // Clear existing pagination
    elements.pagination.innerHTML = '';

    // Helper to create page button
    const createPageButton = (text, page, isActive = false) => {
      const btn = document.createElement('button');
      btn.className = 'page-btn';
      btn.textContent = text;
      btn.setAttribute('data-page', page);
      if (isActive) btn.classList.add('active');
      btn.addEventListener('click', () => {
        loadProducts(page);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
      return btn;
    };

    // Helper to create ellipsis
    const createEllipsis = () => {
      const span = document.createElement('span');
      span.className = 'page-ellipsis';
      span.textContent = '...';
      return span;
    };

    // Previous button
    if (currentPage > 1) {
      elements.pagination.appendChild(createPageButton('« Sebelumnya', currentPage - 1));
    }

    // Page numbers
    const maxVisiblePages = 5;
    let startPage = Math.max(1, currentPage - Math.floor(maxVisiblePages / 2));
    let endPage = Math.min(totalPages, startPage + maxVisiblePages - 1);

    if (endPage - startPage < maxVisiblePages - 1) {
      startPage = Math.max(1, endPage - maxVisiblePages + 1);
    }

    if (startPage > 1) {
      elements.pagination.appendChild(createPageButton('1', 1));
      if (startPage > 2) {
        elements.pagination.appendChild(createEllipsis());
      }
    }

    for (let i = startPage; i <= endPage; i++) {
      elements.pagination.appendChild(createPageButton(String(i), i, i === currentPage));
    }

    if (endPage < totalPages) {
      if (endPage < totalPages - 1) {
        elements.pagination.appendChild(createEllipsis());
      }
      elements.pagination.appendChild(createPageButton(String(totalPages), totalPages));
    }

    // Next button
    if (currentPage < totalPages) {
      elements.pagination.appendChild(createPageButton('Berikutnya »', currentPage + 1));
    }
  }

  // Apply filters
  function applyFilters() {
    loadProducts(1);
  }

  // Reset filters
  function resetFilters() {
    elements.searchInput.value = '';
    elements.categoryFilter.value = '';
    elements.priceMin.value = '';
    elements.priceMax.value = '';
    loadProducts(1);
  }

  // Load categories for filter
  function loadCategories() {
    const url = `${API_BASE_URL}/products/categories`;
    
    AjaxUtils.get(url, { credentials: true })
      .then(response => {
        if (response.data && response.data.data && response.data.data.categories) {
          const categories = response.data.data.categories;
          
          // Clear existing options except the first one (Semua Kategori)
          elements.categoryFilter.innerHTML = '<option value="">Semua Kategori</option>';
          
          categories.forEach(cat => {
            const option = document.createElement('option');
            option.value = cat.name;
            option.textContent = cat.name;
            elements.categoryFilter.appendChild(option);
          });
        }
      })
      .catch(err => {
        console.error('Error loading categories:', err);
      });
  }

  // Check authentication status
  function checkAuth() {
    const url = `${API_BASE_URL}/user/me`;

    AjaxUtils.get(url, { credentials: true })
      .then(response => {
        if (response.data && response.data.data && response.data.data.user) {
          isGuest = false;
          currentUser = response.data.data.user;
          loadCartCount();
        } else {
          isGuest = true;
          updateCartCount(0);
        }
      })
      .catch(() => {
        isGuest = true;
        updateCartCount(0);
      });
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

  // Load cart count from API
  async function loadCartCount() {
    if (!currentUser) {
      updateCartCount(0);
      return;
    }
    
    try {
      const url = `${API_BASE_URL}/cart/count`;
      const response = await AjaxUtils.get(url, { credentials: true });
      
      if (response.data && response.data.data) {
        updateCartCount(response.data.data.count);
      } else {
        updateCartCount(0);
      }
    } catch (error) {
      // If error (like 401), just set to 0
      updateCartCount(0);
    }
  }

  // Handle logout
  function handleLogout() {
    const url = `${API_BASE_URL}/auth/logout`;

    AjaxUtils.post(url, null, { credentials: true })
      .then(response => {
        if (response.data) {
          showToast('Berhasil logout', 'success');
          setTimeout(() => {
            window.location.reload();
          }, 1000);
        }
      })
      .catch(err => {
        console.error('Logout error:', err);
        showToast('Gagal logout', 'error');
      });
  }

  // Initialize search with debounce
  let searchTimeout;
  elements.searchInput.addEventListener('input', () => {
    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(() => {
      loadProducts(1);
    }, 500);
  });

  // Event listeners
  elements.applyFilters.addEventListener('click', applyFilters);
  elements.resetFilters.addEventListener('click', resetFilters);

  // Items per page selector
  elements.itemsPerPage.addEventListener('change', (e) => {
    itemsPerPage = parseInt(e.target.value);
    loadProducts(1); // Reset to page 1 when changing items per page
  });

  // Enter key on filters
  [elements.priceMin, elements.priceMax].forEach(input => {
    input.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        applyFilters();
      }
    });
  });

  elements.categoryFilter.addEventListener('change', () => {
    loadProducts(1);
  });

  // Initialize
  checkAuth();
  loadStore();
  loadCategories();
})();
