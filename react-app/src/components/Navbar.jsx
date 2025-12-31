import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import useWebSocket, { useSocketEvent } from '../hooks/useWebSocket';
import NotificationSettingsModal from './NotificationSettingsModal';
import '../styles/Navbar.css';

const Navbar = ({ userRole = 'guest', user = null, cartCount = 0, balance = 0, onLogout }) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isTopupModalOpen, setIsTopupModalOpen] = useState(false);
  const [topupAmount, setTopupAmount] = useState('');
  const [isNotificationModalOpen, setIsNotificationModalOpen] = useState(false);
  const [featureFlags, setFeatureFlags] = useState({
    checkout_enabled: true,
    chat_enabled: true,
    auction_enabled: true
  });
  const menuRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();
  const { socket } = useWebSocket();

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setIsMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Fetch feature flags on mount
  useEffect(() => {
    if (userRole !== 'guest') {
      fetchFeatureFlags();
    }
  }, [userRole]);

  // Real-time feature flag updates via WebSocket
  useSocketEvent(socket, 'feature-flags-updated', (data) => {
    console.log('[Navbar] Received feature-flags-updated:', data);

    // Fetch updated flags from server
    fetchFeatureFlags().then(() => {
      // Check if current page should be blocked
      checkPageAccess();
    });
  });

  // Check page access based on feature flags
  const checkPageAccess = () => {
    if (userRole === 'guest') return;

    const pathname = location.pathname;

    // Check if user is on auction pages and auction is disabled
    if (!featureFlags.auction_enabled && (pathname === '/auctions' || pathname.startsWith('/auction'))) {
      window.location.href = '/feature-disabled?feature=auction_enabled';
      return;
    }

    // Check if user is on chat pages and chat is disabled
    if (!featureFlags.chat_enabled && pathname.startsWith('/chat')) {
      window.location.href = '/feature-disabled?feature=chat_enabled';
      return;
    }

    // Check if user is on checkout/cart pages and checkout is disabled
    if (!featureFlags.checkout_enabled && (pathname === '/checkout' || pathname === '/cart')) {
      window.location.href = '/feature-disabled?feature=checkout_enabled';
      return;
    }
  };

  useEffect(() => {
    if (userRole !== 'guest' && featureFlags.auction_enabled !== undefined) {
      checkPageAccess();
    }
  }, [userRole, featureFlags, location.pathname]);

  const fetchFeatureFlags = async () => {
    try {
      const response = await fetch('/api/user/feature-flags', {
        credentials: 'include'
      });

      if (response.ok) {
        const data = await response.json();
        console.log('[Navbar] Feature flags response:', data);
        if (data.success && data.data && data.data.flags) {
          const rawFlags = data.data.flags;
          const flags = {};
          for (const key in rawFlags) {
            if (rawFlags.hasOwnProperty(key)) {
              flags[key] = typeof rawFlags[key] === 'object' ? rawFlags[key].enabled : rawFlags[key];
            }
          }
          console.log('[Navbar] Processed feature flags:', flags);
          setFeatureFlags(flags);
        } else {
          // If no flags returned from DB, enable all features by default
          console.log('[Navbar] No flags in response, using defaults (all enabled)');
          setFeatureFlags({
            checkout_enabled: true,
            chat_enabled: true,
            auction_enabled: true
          });
        }
      } else {
        // If API fails, enable all features by default
        console.log('[Navbar] API response not OK, using defaults (all enabled)');
        setFeatureFlags({
          checkout_enabled: true,
          chat_enabled: true,
          auction_enabled: true
        });
      }
    } catch (error) {
      console.error('[Navbar] Error fetching feature flags:', error);
      // If error occurs, enable all features by default
      setFeatureFlags({
        checkout_enabled: true,
        chat_enabled: true,
        auction_enabled: true
      });
    }
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(amount);
  };

  const handleTopup = async () => {
    if (!topupAmount || topupAmount < 10000) {
      alert('Minimal top-up adalah Rp 10.000');
      return;
    }

    try {
      const response = await fetch('/api/user/topup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ amount: parseInt(topupAmount) })
      });

      const data = await response.json();
      if (data.success) {
        setIsTopupModalOpen(false);
        setTopupAmount('');
        window.location.reload();
      } else {
        alert(data.message || 'Gagal melakukan top-up');
      }
    } catch (error) {
      console.error('Top-up error:', error);
      alert('Terjadi kesalahan saat melakukan top-up');
    }
  };

  const handleLogout = () => {
    if (onLogout) {
      onLogout();
    } else {
      window.location.href = '/login';
    }
  };

  // Guest Navbar
  if (userRole === 'guest') {
    return (
      <header className="site-header">
        <div className="container">
          <div className="header-content">
            <div className="brand-logo">
              <Link to="/products" aria-label="Nimonspedia Home">
                <h1>Nimonspedia</h1>
              </Link>
            </div>
            
            <div className="header-actions">
              <a href="/login" className="btn-secondary">Login</a>
              <a href="/register" className="btn-primary">Daftar</a>
            </div>
          </div>
        </div>
      </header>
    );
  }

  // Buyer Navbar
  if (userRole === 'BUYER') {
    return (
      <>
        <header className="site-header">
          <div className="container">
            <div className="header-content">
              <div className="brand-logo">
                <a href="/products" aria-label="Nimonspedia Home">
                  <h1>Nimonspedia</h1>
                </a>
              </div>
              
              <div className="header-actions">
                {featureFlags.auction_enabled && (
                  <Link to="/auctions" className="nav-link">Lelang</Link>
                )}
                {featureFlags.chat_enabled && (
                  <Link to="/chat" className="nav-link">Chat</Link>
                )}

                {featureFlags.checkout_enabled && (
                  <a href="/cart" className="cart-link" aria-label="Keranjang Belanja">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                      <path d="M3 3H5L5.4 5M7 13H17L21 5H5.4M7 13L5.4 5M7 13L4.7 15.3C4.3 15.7 4.6 16.4 5.2 16.4H17M17 13V16.4M9 19C9 19.6 8.6 20 8 20C7.4 20 7 19.6 7 19C7 18.4 7.4 18 8 18C8.6 18 9 18.4 9 19ZM17 19C17 19.6 16.6 20 16 20C15.4 20 15 19.6 15 19C15 18.4 15.4 18 16 18C16.6 18 17 18.4 17 19Z" stroke="currentColor" strokeWidth="2"/>
                    </svg>
                    {cartCount > 0 && (
                      <span className="cart-badge show">{cartCount > 99 ? '99+' : cartCount}</span>
                    )}
                  </a>
                )}

                <div className="balance-display" onClick={() => setIsTopupModalOpen(true)}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                    <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm.31-8.86c-1.77-.45-2.34-.94-2.34-1.67 0-.84.79-1.43 2.1-1.43 1.38 0 1.9.66 1.94 1.64h1.71c-.05-1.34-.87-2.57-2.49-2.97V5H10.9v1.69c-1.51.32-2.72 1.3-2.72 2.81 0 1.79 1.49 2.69 3.66 3.21 1.95.46 2.34 1.15 2.34 1.87 0 .53-.39 1.39-2.1 1.39-1.6 0-2.23-.72-2.32-1.64H8.04c.1 1.7 1.36 2.66 2.86 2.97V19h2.34v-1.67c1.52-.29 2.72-1.16 2.73-2.77-.01-2.2-1.9-2.96-3.66-3.42z" fill="currentColor"/>
                  </svg>
                  <span>{formatCurrency(balance)}</span>
                </div>
                
                <div className="user-menu" ref={menuRef}>
                  <button 
                    className="user-menu-btn" 
                    onClick={() => setIsMenuOpen(!isMenuOpen)}
                    aria-label="Menu pengguna"
                  >
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                      <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" fill="currentColor"/>
                    </svg>
                    <span>{user?.name || 'User'}</span>
                    <svg className="dropdown-icon" width="16" height="16" viewBox="0 0 24 24" fill="none">
                      <path d="M7 10l5 5 5-5z" fill="currentColor"/>
                    </svg>
                  </button>
                  <div className={`user-menu-dropdown ${isMenuOpen ? 'show' : ''}`}>
                    <a href="/profile">Profil Saya</a>
                    <a href="/order-history">Riwayat Pesanan</a>
                    <button onClick={handleLogout}>Logout</button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Top-up Modal */}
        {isTopupModalOpen && (
          <div className="modal">
            <div className="modal-backdrop" onClick={() => setIsTopupModalOpen(false)}></div>
            <div className="modal-content">
              <div className="modal-header">
                <h2>Top-up Saldo</h2>
                <button className="modal-close" onClick={() => setIsTopupModalOpen(false)}>&times;</button>
              </div>
              <div className="modal-body">
                <div className="form-group">
                  <label htmlFor="topupAmount">Jumlah Top-up</label>
                  <input 
                    type="number" 
                    id="topupAmount" 
                    className="form-input" 
                    placeholder="Minimal Rp 10.000" 
                    min="10000" 
                    max="10000000" 
                    step="10000"
                    value={topupAmount}
                    onChange={(e) => setTopupAmount(e.target.value)}
                  />
                </div>
                <div className="quick-amounts">
                  <button className="quick-amount-btn" onClick={() => setTopupAmount('50000')}>Rp 50.000</button>
                  <button className="quick-amount-btn" onClick={() => setTopupAmount('100000')}>Rp 100.000</button>
                  <button className="quick-amount-btn" onClick={() => setTopupAmount('200000')}>Rp 200.000</button>
                  <button className="quick-amount-btn" onClick={() => setTopupAmount('500000')}>Rp 500.000</button>
                </div>
              </div>
              <div className="modal-footer">
                <button className="btn-secondary" onClick={() => setIsTopupModalOpen(false)}>Batal</button>
                <button className="btn-primary" onClick={handleTopup}>Top-up</button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  // Seller Navbar
  if (userRole === 'SELLER') {
    return (
      <>
        <header className="site-header seller-nav">
        <div className="container">
          <div className="header-content">
            <div className="brand-logo">
              <a href="/seller-dashboard" aria-label="Nimonspedia Dashboard">
                <h1>Nimonspedia</h1>
              </a>
            </div>

            <nav className="nav-menu">
              <a href="/seller-dashboard" className={`nav-link ${location.pathname === '/seller-dashboard' ? 'active' : ''}`}>
                Dashboard
              </a>
              <a href="/seller-products" className={`nav-link ${location.pathname === '/seller-products' ? 'active' : ''}`}>
                Produk
              </a>
              <a href="/seller-orders" className={`nav-link ${location.pathname === '/seller-orders' ? 'active' : ''}`}>
                Orders
              </a>
              {featureFlags.auction_enabled && (
                <Link to="/auctions" className={`nav-link ${location.pathname === '/auctions' || location.pathname.startsWith('/auction') ? 'active' : ''}`}>
                  Lelang
                </Link>
              )}
              {featureFlags.chat_enabled && (
                <Link to="/chat" className={`nav-link ${location.pathname === '/chat' ? 'active' : ''}`}>
                  Chat
                </Link>
              )}
            </nav>

            <div className="header-actions">
              <div className="balance-display readonly">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                  <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm.31-8.86c-1.77-.45-2.34-.94-2.34-1.67 0-.84.79-1.43 2.1-1.43 1.38 0 1.9.66 1.94 1.64h1.71c-.05-1.34-.87-2.57-2.49-2.97V5H10.9v1.69c-1.51.32-2.72 1.3-2.72 2.81 0 1.79 1.49 2.69 3.66 3.21 1.95.46 2.34 1.15 2.34 1.87 0 .53-.39 1.39-2.1 1.39-1.6 0-2.23-.72-2.32-1.64H8.04c.1 1.7 1.36 2.66 2.86 2.97V19h2.34v-1.67c1.52-.29 2.72-1.16 2.73-2.77-.01-2.2-1.9-2.96-3.66-3.42z" fill="currentColor"/>
                </svg>
                <span>{formatCurrency(balance)}</span>
              </div>
              
              <div className="user-menu" ref={menuRef}>
                <button 
                  className="user-menu-btn" 
                  onClick={() => setIsMenuOpen(!isMenuOpen)}
                  aria-label="Menu pengguna"
                >
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                    <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" fill="currentColor"/>
                  </svg>
                  <span>{user?.name || 'Seller'}</span>
                  <svg className="dropdown-icon" width="16" height="16" viewBox="0 0 24 24" fill="none">
                    <path d="M7 10l5 5 5-5z" fill="currentColor"/>
                  </svg>
                </button>
                <div className={`user-menu-dropdown ${isMenuOpen ? 'show' : ''}`}>
                  <button onClick={() => setIsNotificationModalOpen(true)}>
                    Pengaturan Notifikasi
                  </button>
                  <button onClick={handleLogout}>Logout</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </header>
      <NotificationSettingsModal
        isOpen={isNotificationModalOpen}
        onClose={() => setIsNotificationModalOpen(false)}
        user={user}
      />
      </>
    );
  }

  return null;
};

export default Navbar;
