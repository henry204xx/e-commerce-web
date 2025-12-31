
// product-detail.js
(function () {
  'use strict';

  const backendBaseUrl = API_BASE_URL.replace(/\/api$/, '');

  const elements = {
    // Product elements
    mainImage: document.getElementById('mainImage'),
    productName: document.getElementById('productName'),
    productPrice: document.getElementById('productPrice'),
    stockStatus: document.getElementById('stockStatus'),
    productCategories: document.getElementById('productCategories'),
    productDescription: document.getElementById('productDescription'),
    breadcrumbProduct: document.getElementById('breadcrumbProduct'),
    
    // Store elements
    storeName: document.getElementById('storeName'),
    storeDescription: document.getElementById('storeDescription'),
    storeLink: document.getElementById('storeLink'),
    startChatBtn: document.getElementById('startChatBtn'),
    
    auctionSection: document.getElementById('auctionSection'),
    goToAuctionBtn: document.getElementById('goToAuctionBtn'),
    
    // Cart elements
    quantity: document.getElementById('quantity'),
    decreaseQty: document.getElementById('decreaseQty'),
    increaseQty: document.getElementById('increaseQty'),
    maxStock: document.getElementById('maxStock'),
    addToCartBtn: document.getElementById('addToCartBtn'),
    addToCartSection: document.getElementById('addToCartSection'),
    guestMessage: document.getElementById('guestMessage'),
    
    // Toast
    toast: document.getElementById('toast'),
    toastMessage: document.getElementById('toastMessage')
  };

  let currentProduct = null;
  let isGuest = true;
  let currentUser = null;
  let checkoutEnabled = true;

    function getProductId() {
    const params = new URLSearchParams(window.location.search);
    return parseInt(params.get("id"));
    }


  // Format price
  const formatPrice = (v) =>
    new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
    }).format(v);

  // Show toast notification
  function showToast(message, type = 'success') {
    elements.toastMessage.textContent = message;

    // Update toast background based on type
    const toastContent = elements.toast.querySelector('.toast-content');
    if (type === 'error') {
      toastContent.classList.add('error');
    } else {
      toastContent.classList.remove('error');
    }

    elements.toast.classList.remove('hidden');

    setTimeout(() => {
      elements.toast.classList.add('hidden');
    }, 3000);
  }

  // Update quantity controls
  function updateQuantityControls(maxStock) {
    const currentQty = parseInt(elements.quantity.value) || 1;
    const max = Math.max(1, maxStock);
    
    elements.quantity.max = max;
    elements.maxStock.textContent = max;
    
    elements.decreaseQty.disabled = currentQty <= 1;
    elements.increaseQty.disabled = currentQty >= max;
    
    elements.addToCartBtn.disabled = maxStock === 0 || currentQty < 1 || currentQty > max || !checkoutEnabled;
  }

  // Load product data
  function loadProduct() {
    const productId = getProductId();
    if (!productId) {
      showToast('Produk tidak ditemukan', 'error');
      return;
    }

    // Show loading state
    elements.productName.textContent = 'Memuat...';
    elements.productPrice.textContent = '-';
    elements.stockStatus.textContent = 'Memuat stok...';
    elements.productCategories.textContent = '-';
    elements.storeName.textContent = 'Memuat...';
    elements.storeDescription.textContent = '-';

    const url = `${API_BASE_URL}/products/${productId}`;
    
    AjaxUtils.get(url, { timeout: 15000 })
      .then(response => {
        const product = response.data?.data || response.data;
        if (!product) {
          throw new Error('Produk tidak ditemukan');
        }
        
        currentProduct = product;
        renderProduct(product);
      })
      .catch(error => {
        console.error('Error loading product:', error);
        showToast('Gagal memuat detail produk', 'error');
        
        // Show error state
        elements.productName.textContent = 'Produk Tidak Ditemukan';
        elements.productPrice.textContent = '-';
        elements.stockStatus.textContent = 'Error';
        elements.productDescription.textContent = 'Terjadi kesalahan saat memuat detail produk.';
      });
  }

  // Render product data
  function renderProduct(product) {
    // Update product info
    elements.productName.textContent = product.name || product.product_name;
    elements.productPrice.textContent = formatPrice(product.price);
    elements.breadcrumbProduct.textContent = product.name || product.product_name;
    
    // Update stock status
    const stock = product.stock || 0;
    let stockText = '';
    let stockClass = '';
    
    if (stock === 0) {
      stockText = 'Stok Habis';
      stockClass = 'out-of-stock';
    } else if (stock <= 5) {
      stockText = `Stok Terbatas (${stock} tersedia)`;
      stockClass = 'low-stock';
    } else {
      stockText = `Tersedia (${stock} stok)`;
      stockClass = 'in-stock';
    }
    
    elements.stockStatus.textContent = stockText;
    elements.stockStatus.className = `stock-status ${stockClass}`;
    
    // Update categories
    const categories = product.categories || product.category || 'Tidak ada kategori';
    elements.productCategories.textContent = categories;
    
    // Update description (already sanitized by backend HTMLPurifier)
    if (product.description) {
      elements.productDescription.innerHTML = product.description;
    } else {
      elements.productDescription.textContent = 'Tidak ada deskripsi produk.';
    }
    
    // Update image
    if (product.image || product.main_image_path) {
      const imageUrl = product.image || product.main_image_path;
      elements.mainImage.src = imageUrl.startsWith('http') ? imageUrl : backendBaseUrl + imageUrl;
      elements.mainImage.alt = product.name || product.product_name;
    }
    
    // Update store info
    if (product.store) {
      elements.storeName.textContent = product.store.name || product.store.store_name;

      if (product.store.description) {
        elements.storeDescription.innerHTML = product.store.description;
      } else {
        elements.storeDescription.textContent = 'Tidak ada deskripsi toko.';
      }

      elements.storeLink.href = `/store-detail?id=${product.store.id || product.store.store_id}`;

      // Check feature flags before showing chat button
      if (!isGuest && elements.startChatBtn) {
        checkFeatureFlagsForButtons();
      }
    }

    checkProductAuction(product.id || product.product_id);
    
    // Update cart section based on auth status
    if (!isGuest) {
      elements.addToCartSection.classList.remove('hidden');
      elements.guestMessage.classList.add('hidden');
      updateQuantityControls(stock);
    } else {
      elements.addToCartSection.classList.add('hidden');
      elements.guestMessage.classList.remove('hidden');
    }
  }

  let currentAuction = null;

  // Check feature flags and show/hide buttons accordingly
  async function checkFeatureFlagsForButtons() {
    try {
      const response = await AjaxUtils.get(API_BASE_URL + '/user/feature-flags', {
        credentials: true
      });

      if (response.data.success && response.data.data) {
        const flags = response.data.data.flags;

        // Check chat_enabled
        const chatEnabled = typeof flags.chat_enabled === 'object'
          ? flags.chat_enabled.enabled
          : flags.chat_enabled;

        if (elements.startChatBtn) {
          elements.startChatBtn.style.display = chatEnabled ? 'flex' : 'none';
        }

        // Check auction_enabled for auction button
        const auctionEnabled = typeof flags.auction_enabled === 'object'
          ? flags.auction_enabled.enabled
          : flags.auction_enabled;

        if (elements.goToAuctionBtn && currentAuction) {
          elements.goToAuctionBtn.style.display = auctionEnabled ? 'flex' : 'none';
        }

        if (!auctionEnabled && elements.auctionSection) {
          elements.auctionSection.classList.add('hidden');
        }

        // Check checkout_enabled
        checkoutEnabled = typeof flags.checkout_enabled === 'object'
          ? flags.checkout_enabled.enabled
          : flags.checkout_enabled;

        if (elements.addToCartBtn) {
          elements.addToCartBtn.disabled = !checkoutEnabled;
        }
      }
    } catch (error) {
      console.error('Error checking feature flags:', error);
      // On error, show buttons (fail open for better UX)
      if (elements.startChatBtn) {
        elements.startChatBtn.style.display = 'flex';
      }
    }
  }

  function checkProductAuction(productId) {
    const url = `${API_BASE_URL}/auctions/product/${productId}`;

    AjaxUtils.get(url, { credentials: false })
      .then(response => {
        if (response.data && response.data.data) {
          const auctionData = response.data.data;

          if (auctionData.has_auction && elements.auctionSection) {
            currentAuction = auctionData.auction;
            elements.auctionSection.classList.remove('hidden');

            // Update auction button text based on status
            if (auctionData.auction.status === 'active') {
              elements.goToAuctionBtn.innerHTML = `
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" style="margin-right: 8px;">
                  <path d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
                Pergi ke Lelang (Aktif)
              `;
            } else if (auctionData.auction.status === 'scheduled') {
              elements.goToAuctionBtn.innerHTML = `
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" style="margin-right: 8px;">
                  <path d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
                Pergi ke Lelang (Segera)
              `;
            }

            // Check feature flags after auction section is shown
            checkFeatureFlagsForButtons();
          } else if (elements.auctionSection) {
            elements.auctionSection.classList.add('hidden');
            currentAuction = null;
          }
        } else if (elements.auctionSection) {
          elements.auctionSection.classList.add('hidden');
          currentAuction = null;
        }
      })
      .catch(error => {
        if (elements.auctionSection) {
          elements.auctionSection.classList.add('hidden');
          currentAuction = null;
        }
      });
  }

  // Add to cart functionality
  async function addToCart() {
    if (!currentProduct || !currentUser) return;

    // Check if checkout feature is enabled
    try {
      const flagResponse = await AjaxUtils.get(API_BASE_URL + '/user/feature-flags', {
        credentials: true
      });

      if (flagResponse.data.success && flagResponse.data.data) {
        const flags = flagResponse.data.data.flags;
        const checkoutEnabled = typeof flags.checkout_enabled === 'object'
          ? flags.checkout_enabled.enabled
          : flags.checkout_enabled;

        if (!checkoutEnabled) {
          showToast('Fitur checkout sedang tidak tersedia', 'error');
          return;
        }
      }
    } catch (error) {
      console.error('Error checking feature flags:', error);
    }

    const quantity = parseInt(elements.quantity.value) || 1;
    const productId = currentProduct.id || currentProduct.product_id;

    if (quantity < 1) {
      showToast('Jumlah produk tidak valid', 'error');
      return;
    }

    // Show loading state
    const btnText = elements.addToCartBtn.querySelector('.btn-text');
    const btnLoading = elements.addToCartBtn.querySelector('.btn-loading');

    btnText.classList.add('hidden');
    btnLoading.classList.remove('hidden');
    elements.addToCartBtn.disabled = true;

    const cartData = {
      product_id: productId,
      quantity: quantity
    };

    try {
      const response = await AjaxUtils.post(`${API_BASE_URL}/cart`, cartData, {
        credentials: true
      });
      
      if (response.data && response.data.success) {
        // Update cart count by fetching current count
        const countResponse = await AjaxUtils.get(`${API_BASE_URL}/cart/count`, {
          credentials: true
        });
        
        if (countResponse.data && countResponse.data.success) {
          updateCartCount(countResponse.data.data.count);
        }
        
        showToast(`Berhasil menambahkan ${quantity} produk ke keranjang`);
        
        // Reset quantity to 1 after successful add
        elements.quantity.value = 1;
        updateQuantityControls(currentProduct.stock);
      } else {
        showToast(response.data?.message || 'Gagal menambahkan produk ke keranjang', 'error');
      }
      
    } catch (error) {
      console.error('Error adding to cart:', error);
      showToast('Gagal menambahkan produk ke keranjang', 'error');
    } finally {
      btnText.classList.remove('hidden');
      btnLoading.classList.add('hidden');
      updateQuantityControls(currentProduct.stock);
    }
  }

  // Update cart count
  function updateCartCount(count) {
    if (elements.cartCount) {
      elements.cartCount.textContent = count;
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
      const response = await AjaxUtils.get(`${API_BASE_URL}/cart/count`, {
        credentials: true
      });
      
      if (response.data && response.data.success) {
        updateCartCount(response.data.data.count);
      } else {
        updateCartCount(0);
      }
    } catch (error) {
      // If error (like 401), just set to 0
      updateCartCount(0);
    }
  }

  // Initialize
  function init() {
    const productId = getProductId();
    if (!productId) {
      showToast('URL produk tidak valid', 'error');
      return;
    }

    // Check auth status
    checkAuth().then(user => {
      currentUser = user;
      isGuest = !user;
      
      if (user) {
        // Load cart count for logged in user
        loadCartCount();
        loadCartCount();
      }
      
      // Load product data
      loadProduct();
    });

    // Event listeners for quantity controls
    elements.decreaseQty.addEventListener('click', () => {
      const current = parseInt(elements.quantity.value) || 1;
      if (current > 1) {
        elements.quantity.value = current - 1;
        updateQuantityControls(currentProduct?.stock || 0);
      }
    });

    elements.increaseQty.addEventListener('click', () => {
      const current = parseInt(elements.quantity.value) || 1;
      const max = currentProduct?.stock || 0;
      if (current < max) {
        elements.quantity.value = current + 1;
        updateQuantityControls(max);
      }
    });

    elements.quantity.addEventListener('input', () => {
      updateQuantityControls(currentProduct?.stock || 0);
    });

    elements.quantity.addEventListener('change', () => {
      let value = parseInt(elements.quantity.value) || 1;
      const max = currentProduct?.stock || 0;
      
      if (value < 1) value = 1;
      if (value > max) value = max;
      
      elements.quantity.value = value;
      updateQuantityControls(max);
    });

    elements.addToCartBtn.addEventListener('click', addToCart);
    
    if (elements.startChatBtn) {
      elements.startChatBtn.addEventListener('click', async () => {
        if (currentProduct && currentProduct.store) {
          // Check if chat feature is enabled
          try {
            const flagResponse = await AjaxUtils.get(API_BASE_URL + '/user/feature-flags', {
              credentials: true
            });

            if (flagResponse.data.success && flagResponse.data.data) {
              const flags = flagResponse.data.data.flags;
              const chatEnabled = typeof flags.chat_enabled === 'object'
                ? flags.chat_enabled.enabled
                : flags.chat_enabled;

              if (!chatEnabled) {
                window.location.href = '/feature-disabled?feature=chat_enabled';
                return;
              }
            }
          } catch (error) {
            console.error('Error checking feature flags:', error);
          }

          const storeId = currentProduct.store.id || currentProduct.store.store_id;

          // Check if buyer already has chat room with this store, if not create one
          try {
            const nodeBackendUrl = (API_BASE_URL.replace(/\/api$/, '') || 'http://localhost:3000') + ':3111';
            const response = await AjaxUtils.post(nodeBackendUrl + '/api/node/chat/rooms', {
              store_id: storeId
            }, {
              credentials: true
            });

            if (response.data && response.data.success) {
              // Navigate to chat with this store
              window.location.href = `/chat?store_id=${storeId}`;
            } else {
              showToast('Gagal membuka chat', 'error');
            }
          } catch (error) {
            console.error('Error creating/checking chat room:', error);
            // Still redirect, React app will handle room creation
            window.location.href = `/chat?store_id=${storeId}`;
          }
        }
      });
    }

    if (elements.goToAuctionBtn) {
      elements.goToAuctionBtn.addEventListener('click', async () => {
        if (currentAuction) {
          // Check if auction feature is enabled
          try {
            const flagResponse = await AjaxUtils.get(API_BASE_URL + '/user/feature-flags', {
              credentials: true
            });

            if (flagResponse.data.success && flagResponse.data.data) {
              const flags = flagResponse.data.data.flags;
              const auctionEnabled = typeof flags.auction_enabled === 'object'
                ? flags.auction_enabled.enabled
                : flags.auction_enabled;

              if (!auctionEnabled) {
                window.location.href = '/feature-disabled?feature=auction_enabled';
                return;
              }
            }
          } catch (error) {
            console.error('Error checking feature flags:', error);
          }

          const auctionId = currentAuction.auction_id || currentAuction.id;
          // Redirect to React auction detail page
          window.location.href = `/auction/${auctionId}`;
        }
      });
    }
  }

  // Start the application
  document.addEventListener('DOMContentLoaded', init);
})();
