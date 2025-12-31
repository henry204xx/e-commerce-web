(function() {
    'use strict';
    const backendBaseUrl = API_BASE_URL.replace(/\/api$/, '');
    const PER_PAGE_OPTIONS = [4, 8, 12, 20];
    const DEFAULT_PER_PAGE = PER_PAGE_OPTIONS[1];
    const state = {
        page: 1,
        perPage: DEFAULT_PER_PAGE,
        totalPages: 1,
        totalItems: 0,
        search: '',
        categoryId: '',
        sortBy: 'product_name',
        sortOrder: 'ASC',
        deleteTarget: null,
        categories: [],
        isFetching: false,
        socket: null,
        isSocketConnected: false,
        activeTab: 'all' // 'all', 'auctioned', 'history'
    };

    const elements = {};
    document.addEventListener('DOMContentLoaded', init);

    function init() {
        cacheElements();
        bindEvents();
        handleViewportChange();
        initializeUser();
        initializeWebSocket();
    }

    function cacheElements() {
        elements.loading = document.getElementById('productLoading');
        elements.content = document.getElementById('productContent');
        elements.navBalance = document.getElementById('storeBalance');
        elements.logout = document.getElementById('logoutButton');
        elements.mobileLogout = document.getElementById('mobileLogoutButton');
        elements.searchInput = document.getElementById('searchInput');
        elements.categoryFilter = document.getElementById('categoryFilter');
        elements.sortFilter = document.getElementById('sortFilter');
        elements.perPageSelect = document.getElementById('perPageSelect');
        elements.tableBody = document.getElementById('productTableBody');
        elements.mobileContainer = document.getElementById('productTableMobile');
        elements.emptyState = document.getElementById('productEmptyState');
        elements.emptyStateMessage = elements.emptyState ? elements.emptyState.querySelector('span') : null;
        elements.errorState = document.getElementById('productErrorState');
        elements.retryButton = document.getElementById('retryButton');
        elements.addButton = document.getElementById('addProductButton');
        elements.emptyAddButton = document.getElementById('emptyAddButton');
        elements.pagination = document.getElementById('productPagination');
        elements.paginationInfo = document.getElementById('paginationInfo');
        elements.prevPageButton = document.getElementById('prevPageButton');
        elements.nextPageButton = document.getElementById('nextPageButton');
        elements.alert = document.getElementById('productAlert');
        elements.modal = document.getElementById('deleteModal');
        elements.modalText = document.getElementById('deleteModalText');
        elements.modalCancel = document.getElementById('cancelDeleteButton');
        elements.modalConfirm = document.getElementById('confirmDeleteButton');
        elements.tableContainer = document.querySelector('.product-table-container');
        elements.toolbar = document.querySelector('.product-toolbar');
        elements.filtersContainer = document.querySelector('.product-filters');
        elements.mobileFilterBackdrop = document.getElementById('mobileFilterBackdrop');
        
        elements.auctionModal = document.getElementById('auctionModal');
        elements.auctionForm = document.getElementById('auctionForm');
        elements.cancelAuctionButton = document.getElementById('cancelAuctionButton');
        elements.confirmAuctionButton = document.getElementById('confirmAuctionButton');

        // Tab elements
        elements.tabAll = document.getElementById('tabAll');
        elements.tabAuctioned = document.getElementById('tabAuctioned');
        elements.tabHistory = document.getElementById('tabHistory');
    }

    function bindEvents() {
        // Tab switching
        if (elements.tabAll) {
            elements.tabAll.addEventListener('click', function() {
                switchTab('all');
            });
        }
        if (elements.tabAuctioned) {
            elements.tabAuctioned.addEventListener('click', function() {
                switchTab('auctioned');
            });
        }
        if (elements.tabHistory) {
            elements.tabHistory.addEventListener('click', function() {
                switchTab('history');
            });
        }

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

        if (elements.searchInput) {
            elements.searchInput.addEventListener('input', debounce(function(event) {
                state.search = event.target.value;
                state.page = 1;
                fetchProducts();
            }, 400));
        }

        if (elements.categoryFilter) {
            elements.categoryFilter.addEventListener('change', function(event) {
                state.categoryId = event.target.value;
                state.page = 1;
                fetchProducts();
            });
        }

        if (elements.sortFilter) {
            elements.sortFilter.addEventListener('change', function(event) {
                const parts = event.target.value.split('|');
                state.sortBy = parts[0];
                state.sortOrder = parts[1];
                state.page = 1;
                fetchProducts();
            });
        }

        if (elements.perPageSelect) {
            elements.perPageSelect.addEventListener('change', function(event) {
                const selectedValue = sanitizePerPage(event.target.value);
                if (selectedValue === state.perPage) {
                    return;
                }
                state.perPage = selectedValue;
                state.page = 1;
                syncPerPageSelect();
                fetchProducts();
            });
        }

        if (elements.prevPageButton) {
            elements.prevPageButton.addEventListener('click', function() {
                if (state.page > 1) {
                    state.page -= 1;
                    fetchProducts();
                }
            });
        }

        if (elements.nextPageButton) {
            elements.nextPageButton.addEventListener('click', function() {
                if (state.page < state.totalPages) {
                    state.page += 1;
                    fetchProducts();
                }
            });
        }

        if (elements.retryButton) {
            elements.retryButton.addEventListener('click', function() {
                fetchProducts();
            });
        }

        if (elements.addButton) {
            elements.addButton.addEventListener('click', function() {
                window.location.href = '/seller-add-product';
            });
        }

        if (elements.emptyAddButton) {
            elements.emptyAddButton.addEventListener('click', function() {
                window.location.href = '/seller-add-product';
            });
        }

        if (elements.modalCancel) {
            elements.modalCancel.addEventListener('click', closeModal);
        }

        if (elements.modalConfirm) {
            elements.modalConfirm.addEventListener('click', confirmDelete);
        }
        
        if (elements.cancelAuctionButton) {
            elements.cancelAuctionButton.addEventListener('click', closeAuctionModal);
        }
        
        if (elements.auctionForm) {
            elements.auctionForm.addEventListener('submit', handleAuctionSubmit);
        }

        window.addEventListener('resize', handleViewportChange);
    }

    function initializeUser() {
        setLoading(true);
        syncPerPageSelect();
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
            fetchStoreBalance();
            fetchCategories();
            fetchProducts();
        }).catch(function() {
            window.location.href = '/login';
        });
    }

    function fetchStoreBalance() {
        AjaxUtils.get(API_BASE_URL + '/seller/dashboard', {
            credentials: true
        }).then(function(response) {
            if (response.data && response.data.success && response.data.data.store) {
                const balance = response.data.data.store.balance || 0;
                if (elements.navBalance) {
                    elements.navBalance.textContent = 'Balance: ' + formatCurrency(balance);
                }
            }
        }).catch(function() {
            if (elements.navBalance) {
                elements.navBalance.textContent = 'Balance: Rp 0';
            }
        });
    }

    function fetchCategories() {
        AjaxUtils.get(API_BASE_URL + '/seller/categories', {
            credentials: true
        }).then(function(response) {
            if (response.data && response.data.success) {
                state.categories = response.data.data.categories || [];
                renderCategories();
            }
        }).catch(function() {
            state.categories = [];
            renderCategories();
        });
    }

    function renderCategories() {
        if (!elements.categoryFilter) {
            return;
        }
        elements.categoryFilter.innerHTML = '<option value="">Semua Kategori</option>';
        state.categories.forEach(function(category) {
            const option = document.createElement('option');
            option.value = category.category_id;
            option.textContent = category.name;
            elements.categoryFilter.appendChild(option);
        });
    }

    function hasActiveFilters() {
        return (state.search && state.search.trim() !== '') || !!state.categoryId;
    }

    function switchTab(tabName) {
        // Update active tab
        state.activeTab = tabName;
        state.page = 1; // Reset to first page

        // Update UI - toggle active class
        const allTabs = [elements.tabAll, elements.tabAuctioned, elements.tabHistory];
        allTabs.forEach(function(tab) {
            if (tab) {
                tab.classList.remove('active');
            }
        });

        if (tabName === 'all' && elements.tabAll) {
            elements.tabAll.classList.add('active');
        } else if (tabName === 'auctioned' && elements.tabAuctioned) {
            elements.tabAuctioned.classList.add('active');
        } else if (tabName === 'history' && elements.tabHistory) {
            elements.tabHistory.classList.add('active');
        }

        // Show/hide "Tambah Produk" buttons based on active tab
        if (elements.addButton) {
            if (tabName === 'all') {
                elements.addButton.style.display = 'inline-flex';
            } else {
                elements.addButton.style.display = 'none';
            }
        }

        if (elements.emptyAddButton) {
            if (tabName === 'all') {
                elements.emptyAddButton.style.display = 'inline-block';
            } else {
                elements.emptyAddButton.style.display = 'none';
            }
        }

        // Fetch products with new filter
        fetchProducts();
    }

    function fetchProducts() {
        if (state.isFetching) {
            return;
        }

        lockInteractions(true);
        setLoading(true);
        clearAlert();

        const params = new URLSearchParams();
        params.append('page', state.page);
        params.append('per_page', state.perPage);
        params.append('sort_by', state.sortBy);
        params.append('sort_order', state.sortOrder);
        params.append('tab', state.activeTab); // Send active tab to backend
        if (state.search) {
            params.append('search', state.search);
        }
        if (state.categoryId) {
            params.append('category_id', state.categoryId);
        }

        AjaxUtils.get(API_BASE_URL + '/seller/products?' + params.toString(), {
            credentials: true
        }).then(function(response) {
            if (response.data && response.data.success) {
                const payload = response.data.data;
                const pagination = payload.pagination || {};

                state.totalItems = typeof pagination.total === 'number' ? pagination.total : 0;
                state.totalPages = typeof pagination.pages === 'number' ? pagination.pages : 0;
                state.perPage = sanitizePerPage(typeof pagination.per_page === 'number' ? pagination.per_page : state.perPage);

                const requestedPage = state.page;
                let normalizedPage = requestedPage;

                if (state.totalPages > 0 && requestedPage > state.totalPages) {
                    normalizedPage = state.totalPages;
                } else if (state.totalPages === 0 && requestedPage !== 1) {
                    normalizedPage = 1;
                }

                if (normalizedPage !== requestedPage) {
                    lockInteractions(false);
                    setLoading(false);
                    state.page = normalizedPage;
                    fetchProducts();
                    return;
                }

                const pageToApply = state.totalPages === 0 ? 1 : requestedPage;
                state.page = pageToApply;
                syncPerPageSelect();
                const viewState = renderProducts(payload.products);
                showContentState(viewState);
                lockInteractions(false);
                renderPagination();
                setLoading(false);
            } else {
                showContentState('error');
                lockInteractions(false);
                setLoading(false);
            }
        }).catch(function(error) {
            showAlert(getErrorMessage(error), false);
            showContentState('error');
            lockInteractions(false);
            setLoading(false);
        });
    }

    function renderProducts(products) {
        if (!elements.tableBody || !elements.mobileContainer) {
            return 'data';
        }

        elements.tableBody.innerHTML = '';
        elements.mobileContainer.innerHTML = '';

        // Backend already filters products based on tab, no need for client-side filtering
        const filteredProducts = products;

        const hasFilters = hasActiveFilters();
        if (!filteredProducts || !filteredProducts.length) {
            if (hasFilters) {
                const emptyRow = document.createElement('tr');
                emptyRow.className = 'product-empty-row';
                const emptyCell = document.createElement('td');
                emptyCell.colSpan = 6;
                emptyCell.textContent = 'Tidak ada produk yang cocok dengan filter yang diterapkan.';
                emptyRow.appendChild(emptyCell);
                elements.tableBody.appendChild(emptyRow);

                const emptyCard = document.createElement('div');
                emptyCard.className = 'product-empty-card';
                emptyCard.textContent = 'Tidak ada produk yang cocok dengan filter yang diterapkan.';
                elements.mobileContainer.appendChild(emptyCard);
                return 'data';
            }

            updateEmptyStateMessage();
            return 'empty';
        }

        filteredProducts.forEach(function(product) {
            const row = document.createElement('tr');
            const productCell = document.createElement('td');
            const productWrapper = document.createElement('div');
            productWrapper.className = 'product-name-cell';
        const productHeader = document.createElement('div');
        productHeader.className = 'product-header';
        if (product.main_image_path) {
            const img = document.createElement('img');
            img.src = backendBaseUrl + product.main_image_path;
                img.alt = product.product_name;
                img.className = 'product-thumb';
                productHeader.appendChild(img);
            } else {
                const placeholder = document.createElement('div');
                placeholder.className = 'product-thumb-placeholder';
                placeholder.textContent = product.product_name.charAt(0).toUpperCase();
                productHeader.appendChild(placeholder);
            }

        const nameText = document.createElement('span');
        nameText.textContent = product.product_name;
        nameText.title = product.product_name;
        nameText.className = 'product-name-text';
        productHeader.appendChild(nameText);
        productWrapper.appendChild(productHeader);
        productCell.appendChild(productWrapper);
        row.appendChild(productCell);
            const categoryCell = document.createElement('td');
            const categoryWrapper = document.createElement('div');
            categoryWrapper.className = 'product-category-tags';
            if (product.categories && product.categories.length) {
                product.categories.forEach(function(categoryName) {
                    const badge = document.createElement('span');
                    badge.className = 'product-category-tag';
                    badge.textContent = categoryName;
                    categoryWrapper.appendChild(badge);
                });
            } else {
                const emptyBadge = document.createElement('span');
                emptyBadge.textContent = '-';
                categoryWrapper.appendChild(emptyBadge);
            }
            categoryCell.appendChild(categoryWrapper);
            row.appendChild(categoryCell);

            // Price column (always show)
            const priceCell = document.createElement('td');
            priceCell.textContent = formatCurrency(product.price);
            row.appendChild(priceCell);

            // Stock column (always show)
            const stockCell = document.createElement('td');
            stockCell.textContent = product.stock;
            if (product.stock < 10) {
                stockCell.innerHTML = '<span class="seller-badge seller-badge-warning">' + product.stock + '</span>';
            }
            row.appendChild(stockCell);

            // Status column - changes based on tab and auction status
            const statusCell = document.createElement('td');

            // For history tab, show auction end status
            if (state.activeTab === 'history') {
                const statusBadge = document.createElement('span');
                statusBadge.className = 'seller-badge';
                if (product.latest_auction_status === 'ended') {
                    statusBadge.classList.add('seller-badge-success');
                    statusBadge.textContent = 'SELESAI';
                } else if (product.latest_auction_status === 'cancelled') {
                    statusBadge.classList.add('seller-badge-danger');
                    statusBadge.textContent = 'DIBATALKAN';
                }
                statusCell.appendChild(statusBadge);
            }
            // For auctioned tab, show active auction status
            else if (state.activeTab === 'auctioned') {
                const auctionBadge = document.createElement('span');
                auctionBadge.className = 'seller-badge seller-badge-info';
                auctionBadge.textContent = 'SEDANG DILELANG';
                auctionBadge.style.backgroundColor = '#03ac0e';
                auctionBadge.style.color = 'white';
                statusCell.appendChild(auctionBadge);
            }
            // For all tab, show stock status or active auction
            else {
                if (product.has_active_auction) {
                    const auctionBadge = document.createElement('span');
                    auctionBadge.className = 'seller-badge seller-badge-info';
                    auctionBadge.textContent = 'DALAM LELANG';
                    auctionBadge.style.backgroundColor = '#03ac0e';
                    auctionBadge.style.color = 'white';
                    statusCell.appendChild(auctionBadge);
                } else {
                    const statusBadge = document.createElement('span');
                    let statusClass = 'seller-badge-success';
                    let statusText = 'Aman';

                    if (product.stock === 0) {
                        statusClass = 'seller-badge-danger';
                        statusText = 'Habis';
                    } else if (product.stock < 10) {
                        statusClass = 'seller-badge-warning';
                        statusText = 'Menipis';
                    }

                    statusBadge.className = 'seller-badge ' + statusClass;
                    statusBadge.textContent = statusText;
                    statusCell.appendChild(statusBadge);
                }
            }
            row.appendChild(statusCell);
            const actionCell = document.createElement('td');
            const actionWrapper = document.createElement('div');
            actionWrapper.className = 'product-actions';

            const hasActiveAuction = product.has_active_auction;
            const isAuctionTab = state.activeTab === 'auctioned' || state.activeTab === 'history';

            // In auction tabs, only show "Lihat Lelang" button (read-only)
            if (isAuctionTab) {
                // Determine which auction_id to use based on tab
                var auctionIdToView = null;
                if (state.activeTab === 'auctioned' && product.auction_id) {
                    auctionIdToView = product.auction_id;
                } else if (state.activeTab === 'history' && product.latest_auction_id) {
                    auctionIdToView = product.latest_auction_id;
                }

                if (auctionIdToView) {
                    const viewAuctionBtn = document.createElement('button');
                    viewAuctionBtn.type = 'button';
                    viewAuctionBtn.className = 'product-action-btn product-action-view-auction';
                    viewAuctionBtn.textContent = 'Lihat Lelang';
                    viewAuctionBtn.style.backgroundColor = '#03ac0e';
                    viewAuctionBtn.style.color = 'white';
                    viewAuctionBtn.addEventListener('click', async function() {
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

                        window.location.href = '/auction/' + auctionIdToView;
                    });
                    actionWrapper.appendChild(viewAuctionBtn);
                }
            } else {
                // In "all" tab, show full CRUD buttons
                const editBtn = document.createElement('button');
                editBtn.type = 'button';
                editBtn.className = 'product-action-btn product-action-edit';
                editBtn.textContent = 'Edit';
                if (hasActiveAuction) {
                    editBtn.disabled = true;
                    editBtn.title = 'Tidak dapat edit produk yang sedang dilelang';
                    editBtn.style.opacity = '0.5';
                    editBtn.style.cursor = 'not-allowed';
                } else {
                    editBtn.addEventListener('click', function() {
                        window.location.href = '/seller-edit-product?id=' + product.product_id;
                    });
                }

                const deleteBtn = document.createElement('button');
                deleteBtn.type = 'button';
                deleteBtn.className = 'product-action-btn product-action-delete';
                deleteBtn.textContent = 'Hapus';
                if (hasActiveAuction) {
                    deleteBtn.disabled = true;
                    deleteBtn.title = 'Tidak dapat hapus produk yang sedang dilelang';
                    deleteBtn.style.opacity = '0.5';
                    deleteBtn.style.cursor = 'not-allowed';
                } else {
                    deleteBtn.addEventListener('click', function() {
                        openDeleteModal(product);
                    });
                }

                if (product.has_auction) {
                    // Show "Lihat Lelang" button if product has any auction (past or present)
                    const viewAuctionBtn = document.createElement('button');
                    viewAuctionBtn.type = 'button';
                    viewAuctionBtn.className = 'product-action-btn product-action-view-auction';
                    viewAuctionBtn.textContent = 'Lihat Lelang';
                    viewAuctionBtn.style.backgroundColor = '#03ac0e';
                    viewAuctionBtn.style.color = 'white';
                    viewAuctionBtn.addEventListener('click', async function() {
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

                        // Redirect to React auction detail page
                        window.location.href = '/auction/' + product.auction_id;
                    });
                    actionWrapper.appendChild(viewAuctionBtn);
                } else {
                    // Show "Jadikan Lelang" button
                    const auctionBtn = document.createElement('button');
                    auctionBtn.type = 'button';
                    auctionBtn.className = 'product-action-btn product-action-auction';
                    auctionBtn.textContent = 'Jadikan Lelang';
                    if (product.seller_has_active_auction) {
                        auctionBtn.disabled = true;
                        auctionBtn.title = 'Tidak dapat membuat lelang karena sudah ada lelang aktif atau terjadwal dari toko ini';
                        auctionBtn.style.opacity = '0.5';
                        auctionBtn.style.cursor = 'not-allowed';
                    } else {
                        auctionBtn.addEventListener('click', function() {
                            openAuctionModal(product);
                        });
                    }
                    actionWrapper.appendChild(auctionBtn);
                }

                actionWrapper.appendChild(editBtn);
                actionWrapper.appendChild(deleteBtn);
            }
            actionCell.appendChild(actionWrapper);
            row.appendChild(actionCell);
            elements.tableBody.appendChild(row);
            const card = document.createElement('div');
            card.className = 'product-card';
            const cardHeader = document.createElement('div');
            cardHeader.className = 'product-card-header';
            if (product.main_image_path) {
                const imgMobile = document.createElement('img');
                imgMobile.src = backendBaseUrl + product.main_image_path;
                imgMobile.alt = product.product_name;
                imgMobile.className = 'product-thumb';
                cardHeader.appendChild(imgMobile);
            } else {
                const placeholderMobile = document.createElement('div');
                placeholderMobile.className = 'product-thumb-placeholder';
                placeholderMobile.textContent = product.product_name.charAt(0).toUpperCase();
                cardHeader.appendChild(placeholderMobile);
            }

        const cardTitle = document.createElement('div');
        cardTitle.className = 'product-card-title';
        const titleText = document.createElement('span');
        titleText.textContent = product.product_name;
        titleText.title = product.product_name;
        titleText.className = 'product-card-title-text';
        cardTitle.appendChild(titleText);

            const cardStatus = document.createElement('span');

            // Status badge changes based on tab (mobile)
            if (state.activeTab === 'history') {
                // Show auction end status
                cardStatus.className = 'seller-badge';
                if (product.latest_auction_status === 'ended') {
                    cardStatus.classList.add('seller-badge-success');
                    cardStatus.textContent = 'SELESAI';
                } else if (product.latest_auction_status === 'cancelled') {
                    cardStatus.classList.add('seller-badge-danger');
                    cardStatus.textContent = 'DIBATALKAN';
                }
            } else if (state.activeTab === 'auctioned') {
                // Show active auction status
                cardStatus.className = 'seller-badge seller-badge-info';
                cardStatus.textContent = 'SEDANG DILELANG';
                cardStatus.style.backgroundColor = '#03ac0e';
                cardStatus.style.color = 'white';
            } else {
                // Show stock status or active auction for 'all' tab
                if (product.has_active_auction) {
                    cardStatus.className = 'seller-badge seller-badge-info';
                    cardStatus.textContent = 'DALAM LELANG';
                    cardStatus.style.backgroundColor = '#03ac0e';
                    cardStatus.style.color = 'white';
                } else {
                    let cardStatusClass = 'seller-badge-success';
                    let cardStatusText = 'Aman';

                    if (product.stock === 0) {
                        cardStatusClass = 'seller-badge-danger';
                        cardStatusText = 'Habis';
                    } else if (product.stock < 10) {
                        cardStatusClass = 'seller-badge-warning';
                        cardStatusText = 'Menipis';
                    }

                    cardStatus.className = 'seller-badge ' + cardStatusClass;
                    cardStatus.textContent = cardStatusText;
                }
            }

            cardTitle.appendChild(cardStatus);

            cardHeader.appendChild(cardTitle);
            card.appendChild(cardHeader);

            const cardBody = document.createElement('div');
            cardBody.className = 'product-card-body';

            // Always show price and stock (mobile)
            const priceText = document.createElement('span');
            priceText.textContent = 'Harga: ' + formatCurrency(product.price);
            cardBody.appendChild(priceText);

            const stockText = document.createElement('span');
            stockText.textContent = 'Stok: ' + product.stock;
            cardBody.appendChild(stockText);

            const categoriesText = document.createElement('span');
            categoriesText.className = 'product-card-categories';
            categoriesText.textContent = 'Kategori: ' + (product.categories && product.categories.length ? product.categories.join(', ') : '-');
            cardBody.appendChild(categoriesText);

            card.appendChild(cardBody);

            const cardActions = document.createElement('div');
            cardActions.className = 'product-card-actions';

            // In auction tabs, only show "Lihat Lelang" button (read-only) for mobile
            if (isAuctionTab) {
                // Determine which auction_id to use based on tab (mobile)
                if (auctionIdToView) {
                    const viewAuctionMobile = document.createElement('button');
                    viewAuctionMobile.type = 'button';
                    viewAuctionMobile.className = 'product-action-btn product-action-view-auction';
                    viewAuctionMobile.textContent = 'Lihat Lelang';
                    viewAuctionMobile.style.backgroundColor = '#03ac0e';
                    viewAuctionMobile.style.color = 'white';
                    viewAuctionMobile.addEventListener('click', function() {
                        window.location.href = '/auction/' + auctionIdToView;
                    });
                    cardActions.appendChild(viewAuctionMobile);
                }
            } else {
                // In "all" tab, show full CRUD buttons for mobile
                const editMobile = document.createElement('button');
                editMobile.type = 'button';
                editMobile.className = 'product-action-btn product-action-edit';
                editMobile.textContent = 'Edit';
                if (product.has_active_auction) {
                    editMobile.disabled = true;
                    editMobile.title = 'Tidak dapat edit produk yang sedang dilelang';
                    editMobile.style.opacity = '0.5';
                    editMobile.style.cursor = 'not-allowed';
                } else {
                    editMobile.addEventListener('click', function() {
                        window.location.href = '/seller-edit-product?id=' + product.product_id;
                    });
                }

                const deleteMobile = document.createElement('button');
                deleteMobile.type = 'button';
                deleteMobile.className = 'product-action-btn product-action-delete';
                deleteMobile.textContent = 'Hapus';
                if (product.has_active_auction) {
                    deleteMobile.disabled = true;
                    deleteMobile.title = 'Tidak dapat hapus produk yang sedang dilelang';
                    deleteMobile.style.opacity = '0.5';
                    deleteMobile.style.cursor = 'not-allowed';
                } else {
                    deleteMobile.addEventListener('click', function() {
                        openDeleteModal(product);
                    });
                }

                const auctionMobile = document.createElement('button');
                auctionMobile.type = 'button';
                auctionMobile.className = 'product-action-btn product-action-auction';
                auctionMobile.textContent = 'Jadikan Lelang';
                if (product.has_auction) {
                    // If product has auction, show view button instead
                    const viewAuctionMobile = document.createElement('button');
                    viewAuctionMobile.type = 'button';
                    viewAuctionMobile.className = 'product-action-btn product-action-view-auction';
                    viewAuctionMobile.textContent = 'Lihat Lelang';
                    viewAuctionMobile.addEventListener('click', function() {
                        // Redirect to React auction detail page
                        window.location.href = '/auction/' + product.auction_id;
                    });
                    cardActions.appendChild(viewAuctionMobile);
                } else if (product.seller_has_active_auction) {
                    auctionMobile.disabled = true;
                    auctionMobile.title = 'Tidak dapat membuat lelang karena sudah ada lelang aktif atau terjadwal dari toko ini';
                    auctionMobile.style.opacity = '0.5';
                    auctionMobile.style.cursor = 'not-allowed';
                    cardActions.appendChild(auctionMobile);
                } else {
                    auctionMobile.addEventListener('click', function() {
                        openAuctionModal(product);
                    });
                    cardActions.appendChild(auctionMobile);
                }

                cardActions.appendChild(editMobile);
                cardActions.appendChild(deleteMobile);
            }

            card.appendChild(cardActions);
            elements.mobileContainer.appendChild(card);
        });

        return 'data';
    }

    function updateEmptyStateMessage() {
        if (!elements.emptyStateMessage) {
            return;
        }

        var message = 'Belum ada produk untuk ditampilkan.';

        // Different messages based on active tab
        if (state.activeTab === 'auctioned') {
            if (state.search && state.search.trim() !== '') {
                message = 'Tidak ada produk yang sedang dilelang dengan pencarian tersebut.';
            } else {
                message = 'Belum ada produk yang sedang dilelang saat ini.';
            }
        } else if (state.activeTab === 'history') {
            if (state.search && state.search.trim() !== '') {
                message = 'Tidak ada riwayat lelang dengan pencarian tersebut.';
            } else {
                message = 'Belum ada riwayat lelang.';
            }
        } else {
            // Tab "all"
            if (state.categoryId) {
                message = 'Belum ada produk dalam kategori yang dipilih.';
            } else if (state.search && state.search.trim() !== '') {
                message = 'Tidak ada produk yang cocok dengan pencarian Anda.';
            } else {
                message = 'Belum ada produk di semua kategori. Tambahkan produk pertama Anda.';
            }
        }

        elements.emptyStateMessage.textContent = message;
    }

    function renderPagination() {
        if (!elements.pagination || !elements.paginationInfo) {
            return;
        }

        const hasFilters = hasActiveFilters();
        const totalItems = state.totalItems;
        const totalPages = state.totalPages > 0 ? state.totalPages : (totalItems > 0 ? 1 : 0);
        const currentPage = totalPages === 0 ? 1 : Math.min(state.page, totalPages);

        let infoText = '';
        if (totalItems === 0) {
            infoText = hasFilters ? 'Tidak ada produk yang cocok dengan filter.' : 'Belum ada produk untuk ditampilkan.';
        } else {
            const pageLabel = totalPages === 0 ? 1 : totalPages;
            infoText = 'Menampilkan halaman ' + currentPage + ' dari ' + pageLabel + ' (' + totalItems + ' produk)';
        }
        elements.paginationInfo.textContent = infoText;

        if (elements.prevPageButton) {
            elements.prevPageButton.disabled = currentPage <= 1 || totalItems === 0;
        }
        if (elements.nextPageButton) {
            elements.nextPageButton.disabled = totalItems === 0 || (totalPages !== 0 && currentPage >= totalPages);
        }

    }

    function openDeleteModal(product) {
        state.deleteTarget = product;
        if (elements.modalText) {
            elements.modalText.textContent = 'Anda yakin ingin menghapus "' + product.product_name + '"?';
        }
        if (elements.modal) {
            elements.modal.classList.remove('seller-hidden');
        }
    }

    function closeModal() {
        state.deleteTarget = null;
        if (elements.modal) {
            elements.modal.classList.add('seller-hidden');
        }
        if (elements.modalConfirm) {
            elements.modalConfirm.disabled = false;
            elements.modalConfirm.textContent = 'Hapus';
        }
    }

    function confirmDelete() {
        if (!state.deleteTarget || !elements.modalConfirm) {
            return;
        }

        elements.modalConfirm.disabled = true;
        elements.modalConfirm.textContent = 'Menghapus...';
        AjaxUtils.delete(API_BASE_URL + '/seller/products/' + state.deleteTarget.product_id, {
            credentials: true
        }).then(function(response) {
            if (response.data && response.data.success) {
                closeModal();
                showAlert('Produk berhasil dihapus', true);
                fetchProducts();
            } else {
                closeModal();
                showAlert('Gagal menghapus produk', false);
            }
        }).catch(function(error) {
            closeModal();
            showAlert(getErrorMessage(error), false);
        });
    }

    function showContentState(stateName) {
        if (elements.emptyState) {
            elements.emptyState.classList.toggle('seller-hidden', stateName !== 'empty');
        }
        if (elements.errorState) {
            elements.errorState.classList.toggle('seller-hidden', stateName !== 'error');
        }
        if (elements.tableBody) {
            elements.tableBody.parentElement.classList.toggle('seller-hidden', stateName !== 'data');
        }
        if (elements.mobileContainer) {
            elements.mobileContainer.classList.toggle('seller-hidden', stateName !== 'data');
        }
        if (elements.pagination) {
            const shouldHidePagination = stateName === 'error';
            elements.pagination.classList.toggle('seller-hidden', shouldHidePagination);
        }
    }

    function lockInteractions(shouldLock) {
        state.isFetching = shouldLock;

        const method = shouldLock ? 'add' : 'remove';
        [elements.tableContainer, elements.mobileContainer, elements.pagination, elements.toolbar].forEach(function(el) {
            if (el) {
                el.classList[method]('is-loading-interactions');
            }
        });

        [
            elements.addButton,
            elements.emptyAddButton,
            elements.retryButton,
            elements.categoryFilter,
            elements.sortFilter,
            elements.searchInput
        ].forEach(function(control) {
            if (control) {
                control.disabled = shouldLock;
            }
        });

        if (elements.perPageSelect) {
            elements.perPageSelect.disabled = shouldLock;
        }

        if (shouldLock) {
            if (elements.prevPageButton) {
                elements.prevPageButton.disabled = true;
            }
            if (elements.nextPageButton) {
                elements.nextPageButton.disabled = true;
            }
        }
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

    function setLoading(isLoading) {
        if (elements.loading) {
            elements.loading.classList.toggle('seller-hidden', !isLoading && state.totalItems >= 0);
        }
        if (elements.content) {
            elements.content.classList.toggle('seller-hidden', isLoading && state.totalItems === 0);
        }
    }

    function showAlert(message, isSuccess) {
        if (elements.alert) {
            elements.alert.classList.add('seller-hidden');
            elements.alert.textContent = '';
            elements.alert.classList.remove('seller-alert-success', 'seller-alert-error');
        }

        if (window.AppToast && typeof window.AppToast.show === 'function') {
            window.AppToast.show(message, isSuccess ? 'success' : 'error');
        }
    }

    function clearAlert() {
        if (!elements.alert) {
            return;
        }
        elements.alert.classList.add('seller-hidden');
        elements.alert.textContent = '';
        elements.alert.classList.remove('seller-alert-success', 'seller-alert-error');

        if (window.AppToast && typeof window.AppToast.hide === 'function') {
            window.AppToast.hide();
        }
    }

    function handleViewportChange() {
        // No longer needed for mobile filters
    }

    function getErrorMessage(error) {
        if (!error) {
            return 'Terjadi kesalahan tak terduga';
        }
        if (typeof error === 'string') {
            return error;
        }
        if (error.data && error.data.message) {
            return error.data.message;
        }
        if (error.message) {
            return error.message;
        }
        return 'Terjadi kesalahan tak terduga';
    }

    function formatCurrency(value) {
        try {
            return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(value || 0);
        } catch (e) {
            return 'Rp' + (value || 0);
        }
    }

    function debounce(fn, delay) {
        let timeout;
        return function() {
            const args = arguments;
            clearTimeout(timeout);
            timeout = setTimeout(function() {
                fn.apply(null, args);
            }, delay);
        };
    }
    
    // Auction Modal Functions
    let currentAuctionProduct = null;
    
    function openAuctionModal(product) {
        currentAuctionProduct = product;
        
        if (elements.auctionModal) {
            elements.auctionModal.classList.remove('seller-hidden');
            
            if (elements.auctionForm) {
                elements.auctionForm.reset();
                
                const now = new Date();
                const minDateTime = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
                const startTimeInput = document.getElementById('auctionStartTime');
                if (startTimeInput) {
                    startTimeInput.min = minDateTime;
                }
                
                const quantityInput = document.getElementById('auctionQuantity');
                if (quantityInput && product.stock) {
                    quantityInput.max = product.stock;
                    quantityInput.placeholder = 'Maks: ' + product.stock;
                }
            }
        }
    }
    
    function closeAuctionModal() {
        currentAuctionProduct = null;
        if (elements.auctionModal) {
            elements.auctionModal.classList.add('seller-hidden');
        }
        if (elements.auctionForm) {
            elements.auctionForm.reset();
        }
    }
    
    function handleAuctionSubmit(event) {
        event.preventDefault();
        
        if (!currentAuctionProduct) {
            showAlert('Produk tidak ditemukan', false);
            return;
        }
        
        const formData = {
            product_id: currentAuctionProduct.product_id,
            start_time: document.getElementById('auctionStartTime').value,
            quantity: parseInt(document.getElementById('auctionQuantity').value),
            min_increment: parseInt(document.getElementById('auctionMinIncrement').value),
            starting_price: parseInt(document.getElementById('auctionStartPrice').value)
        };
        
        // Validate
        if (!formData.start_time) {
            showAlert('Jam mulai lelang harus diisi', false);
            return;
        }
        
        if (!formData.quantity || isNaN(formData.quantity)) {
            showAlert('Kuantitas barang harus diisi dengan angka', false);
            return;
        }
        
        if (!formData.min_increment || isNaN(formData.min_increment)) {
            showAlert('Minimum increment harus diisi dengan angka', false);
            return;
        }
        
        if (!formData.starting_price || isNaN(formData.starting_price)) {
            showAlert('Starting price harus diisi dengan angka', false);
            return;
        }
        
        if (formData.quantity > currentAuctionProduct.stock) {
            showAlert('Kuantitas melebihi stok yang tersedia', false);
            return;
        }
        
        if (elements.confirmAuctionButton) {
            elements.confirmAuctionButton.disabled = true;
            elements.confirmAuctionButton.textContent = 'Memproses...';
        }
        
        AjaxUtils.post(API_BASE_URL + '/node/auctions', formData)
            .then(function(response) {
                console.log('Auction created successfully:', response);
                showAlert('Lelang berhasil dibuat!', true);
                closeAuctionModal();
                fetchProducts();
            })
            .catch(function(error) {
                showAlert(getErrorMessage(error), false);
            })
            .finally(function() {
                if (elements.confirmAuctionButton) {
                    elements.confirmAuctionButton.disabled = false;
                    elements.confirmAuctionButton.textContent = 'Mulai Lelang';
                }
            });
    }

    // Initialize WebSocket connection for real-time updates
    function initializeWebSocket() {
        if (typeof io === 'undefined') {
            console.warn('Socket.io not loaded, real-time updates disabled');
            return;
        }

        try {
            // Connect to WebSocket server
            const wsUrl = window.location.origin + '/ws';
            state.socket = io(wsUrl, {
                transports: ['websocket', 'polling'],
                withCredentials: true
            });

            // Connection event handlers
            state.socket.on('connect', function() {
                console.log('WebSocket connected');
                state.isSocketConnected = true;
            });

            state.socket.on('disconnect', function() {
                console.log('WebSocket disconnected');
                state.isSocketConnected = false;
            });

            state.socket.on('connect_error', function(error) {
                console.error('WebSocket connection error:', error);
                state.isSocketConnected = false;
            });

            // Listen for auction-created event
            state.socket.on('auction-created', function(data) {
                console.log('Auction created event received:', data);
                // Refresh product list to show updated auction status
                fetchProducts();
            });

            // Listen for auction-started event
            state.socket.on('auction-started', function(data) {
                console.log('Auction started event received:', data);
                // Refresh to update badge status from scheduled to active
                fetchProducts();
            });

            // Listen for auction-ended event
            state.socket.on('auction-ended', function(data) {
                console.log('Auction ended event received:', data);
                // Refresh to show auction has ended
                fetchProducts();
            });

            // Listen for auction-cancelled event
            state.socket.on('auction-cancelled', function(data) {
                console.log('Auction cancelled event received:', data);
                // Refresh to re-enable "Jadikan Lelang" button
                fetchProducts();
            });

        } catch (error) {
            console.error('Error initializing WebSocket:', error);
        }
    }
})();
