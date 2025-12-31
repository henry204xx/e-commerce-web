// products.js
(function () {
  'use strict';

  // ────────────────────────────────────────────────────────────────
  //  Constants & Elements
  // ────────────────────────────────────────────────────────────────
  const PER_PAGE = 12;
  const backendBaseUrl = API_BASE_URL.replace(/\/api$/, '');

  const elements = {
    container: document.getElementById('productsContainer'),
    pagination: document.getElementById('pagination'),
    search: document.getElementById('searchInput'),
    category: document.getElementById('categoryFilter'),
    priceMin: document.getElementById('priceMin'),
    priceMax: document.getElementById('priceMax'),
    applyBtn: document.getElementById('applyFilters'),
    emptyState: document.getElementById('emptyState'),
    itemsPerPage: document.getElementById('itemsPerPage'),
    productsCount: document.getElementById('productsCount'),
    productCardTemplate: document.getElementById('productCardTemplate'),
    skeletonCardTemplate: document.getElementById('skeletonCardTemplate')
  };

  let isFetching = false;
  let isGuest = true;
  let itemsPerPage = 12;
  let checkoutEnabled = true;

  // ────────────────────────────────────────────────────────────────
  // Utility Functions
  // ────────────────────────────────────────────────────────────────
  const parseParams = () => {
    const params = new URLSearchParams(window.location.search);
    return {
      q: params.get('q') || '',
      category: params.get('category') || '',
      price_min: params.get('price_min') || '',
      price_max: params.get('price_max') || '',
      page: parseInt(params.get('page') || '1', 10),
    };
  };

  const updateUrl = (params) => {
    const url = new URL(window.location.href);
    Object.entries(params).forEach(([key, value]) => {
      if (!value) url.searchParams.delete(key);
      else url.searchParams.set(key, value);
    });
    history.replaceState({}, '', url.toString());
  };

  const debounce = (fn, delay) => {
    let timeout;
    return (...args) => {
      clearTimeout(timeout);
      timeout = setTimeout(() => fn(...args), delay);
    };
  };

  const escapeHtml = (s) =>
    s
      ? String(s).replace(/[&<>"']/g, (c) => ({
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#39;',
        })[c])
      : '';

  const formatPrice = (v) =>
    new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
    }).format(v);

  function renderSkeletons(count) {
    elements.container.innerHTML = '';
    for (let i = 0; i < count; i++) {
      const skeleton = elements.skeletonCardTemplate.content.cloneNode(true);
      elements.container.appendChild(skeleton);
    }
  }

  async function checkFeatureFlags() {
    if (isGuest) return;
    try {
      const response = await AjaxUtils.get(API_BASE_URL + '/user/feature-flags', {
        credentials: true
      });

      if (response.data.success && response.data.data) {
        const flags = response.data.data.flags;
        checkoutEnabled = typeof flags.checkout_enabled === 'object'
          ? flags.checkout_enabled.enabled
          : flags.checkout_enabled;
      }
    } catch (error) {
      console.error('Error checking feature flags:', error);
    }
  }

  function renderPagination(current, total) {
    elements.pagination.innerHTML = '';

    const createButton = (label, page, active = false, disabled = false) => {
      const btn = document.createElement('button');
      btn.textContent = label;
      if (active) btn.classList.add('active');
      if (disabled) btn.disabled = true;
      btn.addEventListener('click', () => loadProducts({ page }));
      return btn;
    };

    elements.pagination.appendChild(
      createButton('Prev', Math.max(1, current - 1), false, current === 1)
    );

    const start = Math.max(1, current - 2);
    const end = Math.min(total, current + 2);

    for (let p = start; p <= end; p++) {
      elements.pagination.appendChild(createButton(String(p), p, p === current));
    }

    elements.pagination.appendChild(
      createButton('Next', Math.min(total, current + 1), false, current === total)
    );
  }

  function renderProducts(items, page, perPage, total) {
    const container = elements.container;
    container.innerHTML = '';
    elements.emptyState.classList.add('hidden');

    if (!items?.length) {
      elements.emptyState.classList.remove('hidden');
      elements.pagination.innerHTML = '';
      return;
    }

    items.forEach((item) => {
      const template = elements.productCardTemplate.content.cloneNode(true);
      const card = template.querySelector('.product-card');
      
      // Add out-of-stock class if needed
      if (item.stock === 0) {
        card.classList.add('out-of-stock');
      }
      
      // Set product link and image
      const imageUrl = item.image || item.main_image_path;
      const fullImageUrl = imageUrl ? (imageUrl.startsWith('http') ? imageUrl : backendBaseUrl + imageUrl) : '/public/images/placeholder.jpg';
      
      const productLink = template.querySelector('[data-product-field="link"]');
      productLink.href = `/product-detail?id=${item.id}`;
      productLink.setAttribute('aria-label', `Lihat ${item.name}`);
      
      const img = template.querySelector('[data-product-field="image"]');
      img.setAttribute('data-src', fullImageUrl);
      img.alt = item.name;
      
      // Set product details
      template.querySelector('[data-product-field="name"]').textContent = item.name;
      template.querySelector('[data-product-field="price"]').textContent = formatPrice(item.price);
      
      const storeLink = template.querySelector('[data-product-field="storeLink"]');
      storeLink.href = `/store-detail?id=${item.store?.id || ''}`;
      storeLink.textContent = item.store?.name || 'Toko';
      storeLink.setAttribute('data-store-id', item.store?.id || '');
      storeLink.addEventListener('click', (e) => e.stopPropagation());
      
      // Set add to cart button
      const addBtn = template.querySelector('[data-product-field="addBtn"]');
      addBtn.setAttribute('data-id', item.id);
      
      if (item.stock === 0) {
        addBtn.disabled = true;
      } else if (isGuest) {
        addBtn.disabled = true;
        addBtn.title = 'Silakan login untuk menambahkan ke keranjang';
      } else if (!checkoutEnabled) {
        addBtn.disabled = true;
        addBtn.title = 'Fitur checkout sedang tidak tersedia';
      } else {
        addBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          handleAddToCart(item.id, item.name, addBtn);
        });
      }

      container.appendChild(template);
    });

    // Lazy load images
    const imgs = container.querySelectorAll('img[data-src]');
    const observer = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const img = entry.target;
            img.src = img.dataset.src;
            img.removeAttribute('data-src');
            obs.unobserve(img);
          }
        });
      },
      { rootMargin: '200px' }
    );
    imgs.forEach((img) => observer.observe(img));

    const totalPages = Math.max(1, Math.ceil(total / perPage));
    renderPagination(page, totalPages);
  }

  function loadCategories() {
    AjaxUtils.get(`${API_BASE_URL}/products/categories`, { timeout: 10000 })
      .then((response) => {
        const res = response.data;
        if (res?.data?.categories && Array.isArray(res.data.categories)) {
          const categories = res.data.categories;
          elements.category.innerHTML =
            '<option value="">Semua Kategori</option>' +
            categories.map((cat) => `<option value="${escapeHtml(cat.name)}">${escapeHtml(cat.name)}</option>`).join('');
          
          // Restore selected category from URL params
          const params = parseParams();
          if (params.category) {
            elements.category.value = params.category;
          }
        }
      })
      .catch(() => {
        // Keep default "Semua Kategori" on error
        console.warn('Failed to load categories');
      });
  }

  function applyFilterOptionsFromData(items) {
  }

  function loadProducts(overrideParams = {}) {
    if (isFetching) return;
    isFetching = true;
    renderSkeletons(8);

    const params = { ...parseParams(), ...overrideParams };
    updateUrl(params);
    
    const url = new URL(`${API_BASE_URL}/products`);
    Object.entries({
      q: params.q,
      category: params.category,
      price_min: params.price_min,
      price_max: params.price_max,
      page: params.page || 1,
      per_page: itemsPerPage,
    }).forEach(([k, v]) => v && url.searchParams.set(k, v));

    AjaxUtils.get(url.toString(), { timeout: 20000 })
      .then((response) => {
        const res = response.data;
        let items = [];
        let total = 0;
        let page = params.page || 1;

        if (Array.isArray(res?.data?.items)) {
          items = res.data.items;
          total = res.data.total || items.length;
          page = res.data.page || page;
          
          // Update product count display
          if (elements.productsCount) {
            elements.productsCount.textContent = `${total} produk`;
          }
        } else if (Array.isArray(res)) {
          items = res;
          total = items.length;
        } else if (Array.isArray(res?.items)) {
          items = res.items;
          total = res.total || items.length;
        }

        applyFilterOptionsFromData(items);
        renderProducts(items, page, itemsPerPage, total);
      })
      .catch(() => {
        // On error, show empty state
        applyFilterOptionsFromData([]);
        renderProducts([], 1, itemsPerPage, 0);
        
        // Update product count display
        if (elements.productsCount) {
          elements.productsCount.textContent = `0 produk`;
        }
      })
      .finally(() => {
        isFetching = false;
      });
  }


  function updateCartCount(count) {
    
    // Update navbar badge if available
    if (window.navbar && window.navbar.updateCartBadge) {
      window.navbar.updateCartBadge(count || 0);
    }
  }

  async function loadCartCount(user) {
    if (!user || !elements.cartCount) {
      updateCartCount(0);
      return;
    }
    
    try {
      const response = await AjaxUtils.get(`${API_BASE_URL}/cart/count`, {
        credentials: true
      });
      
      if (response.data && response.data.success) {
        updateCartCount(response.data.data.count);
      } else {
        updateCartCount(0);
      }
    } catch (error) {
      console.error('Error loading cart count:', error);
      updateCartCount(0);
    }
  }

  async function handleAddToCart(productId, productName, button) {
    if (!productId || isGuest) return;
    
    try {
      const flagResponse = await AjaxUtils.get(API_BASE_URL + '/user/feature-flags', {
        credentials: true
      });

      if (flagResponse.data.success && flagResponse.data.data) {
        const flags = flagResponse.data.data.flags;
        const checkoutEnabledCheck = typeof flags.checkout_enabled === 'object'
          ? flags.checkout_enabled.enabled
          : flags.checkout_enabled;

        if (!checkoutEnabledCheck) {
          showToast('Fitur checkout sedang tidak tersedia', 'error');
          return;
        }
      }
    } catch (error) {
      console.error('Error checking feature flags:', error);
    }
    
    // Store original button state
    const originalText = button.textContent;
    
    try {
      // Show loading state
      button.disabled = true;
      button.textContent = 'Menambahkan...';
      
      const response = await AjaxUtils.post(`${API_BASE_URL}/cart`, {
        product_id: productId,
        quantity: 1
      }, {
        credentials: true
      });
      
      if (response.data && response.data.success) {
        // Update button temporarily
        button.textContent = '✓ Ditambahkan';
        button.classList.add('success-state');

        // Update cart count
        await loadCartCount({ id: true }); 

        // Show toast notification
        showToast(`${productName} berhasil ditambahkan ke keranjang`);

        // Reset button after 2 seconds
        setTimeout(() => {
          button.textContent = originalText;
          button.classList.remove('success-state');
          button.disabled = false;
        }, 2000);
      } else {
        throw new Error(response.data?.message || 'Gagal menambahkan ke keranjang');
      }
    } catch (error) {
      console.error('Error adding to cart:', error);
      showToast(error.message || 'Gagal menambahkan ke keranjang', 'error');
      
      // Reset button
      button.textContent = originalText;
      button.disabled = false;
    }
  }
  
  // Show toast notification
  function showToast(message, type = 'success') {
    const toast = document.createElement('div');
    toast.className = `toast-notification ${type}`;
    toast.textContent = message;

    document.body.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('slide-out');
      setTimeout(() => toast.remove(), 300);
    }, 3000);
  }


  checkAuth().then((user) => {
    // Allow guest and buyers, but not sellers
    if (user && user.role === 'SELLER') {
      // Redirect sellers to their dashboard
      window.location.href = '/seller-dashboard';
      return;
    }

    // Guest or buyer can access this page
    isGuest = !user;
    
    // Load cart count
    loadCartCount(user);
    
    checkFeatureFlags();
    
    // Load categories
    loadCategories();
    
    const params = parseParams();

    // Prefill controls
    elements.search.value = params.q || '';
    elements.priceMin.value = params.price_min || '';
    elements.priceMax.value = params.price_max || '';

    // Event handlers
    const debouncedSearch = debounce(() => {
      loadProducts({ page: 1, q: elements.search.value.trim() });
    }, 500);

    elements.search.addEventListener('input', debouncedSearch);
    elements.search.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        loadProducts({ page: 1, q: elements.search.value.trim() });
      }
    });

    elements.applyBtn.addEventListener('click', () => {
      loadProducts({
        page: 1,
        category: elements.category.value,
        price_min: elements.priceMin.value,
        price_max: elements.priceMax.value,
      });
    });

    // Items per page selector
    elements.itemsPerPage.addEventListener('change', (e) => {
      itemsPerPage = parseInt(e.target.value);
      loadProducts({ page: 1 }); // Reset to page 1 when changing items per page
    });

    // Initial load
    loadProducts({ page: params.page || 1 });
  });
})();
