import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDebounce } from '../../hooks/useDebounce';
import useWebSocket, { useSocketEvent } from '../../hooks/useWebSocket';
import Navbar from '../../components/Navbar';
import '../../styles/AuctionList.css';

const AuctionList = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('active'); // 'active' or 'scheduled'
  const [auctions, setAuctions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const debouncedSearch = useDebounce(searchTerm, 500);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(12);
  const [totalItems, setTotalItems] = useState(0);
  const [user, setUser] = useState(null);
  const [cartCount, setCartCount] = useState(0);
  const [balance, setBalance] = useState(0);
  
  // Check feature flag on mount and fetch user data
  useEffect(() => {
    const checkFeatureAccess = async () => {
      try {
        const response = await fetch('/api/user/feature-flags', {
          credentials: 'include'
        });
        
        if (response.ok) {
          const data = await response.json();
          if (data.success && data.data && data.data.flags) {
            const auctionFlag = data.data.flags.auction_enabled;
            const isEnabled = typeof auctionFlag === 'object' ? auctionFlag.enabled : auctionFlag;
            
            if (isEnabled === false) {
              navigate('/feature-disabled?feature=auction_enabled');
              return;
            }
          }
        }
      } catch (error) {
        console.error('Error checking feature access:', error);
      }
    };

    const fetchUserData = async () => {
      try {
        const response = await fetch('/api/user/me', {
          credentials: 'include'
        });
        
        if (response.ok) {
          const data = await response.json();
          if (data.success && data.data) {
            setUser(data.data.user);
            setBalance(data.data.user.balance || 0);
          } else {
            window.location.href = '/login';
          }
        } else {
          window.location.href = '/login';
        }
      } catch (error) {
        console.error('Error fetching user data:', error);
        window.location.href = '/login';
      }
    };

    const fetchCartCount = async () => {
      try {
        const response = await fetch('/api/cart', {
          credentials: 'include'
        });
        
        if (response.ok) {
          const data = await response.json();
          if (data.success && data.data) {
            const stores = data.data.stores || [];
            let count = 0;
            stores.forEach(store => {
              count += store.items.length;
            });
            setCartCount(count);
          }
        }
      } catch (error) {
        console.error('Error fetching cart:', error);
      }
    };
    
    checkFeatureAccess();
    fetchUserData();
    fetchCartCount();
  }, [navigate]);
  
  // WebSocket connection with auto-reconnect
  const { socket, isConnected } = useWebSocket();

  // Listen to feature flag updates (real-time)
  useSocketEvent(socket, 'feature-flags-updated', async (data) => {
    console.log('[AuctionList] Received feature-flags-updated:', data);

    // Check if auction is now disabled
    if (data.flags && data.flags.auction_enabled) {
      const isEnabled = typeof data.flags.auction_enabled === 'object'
        ? data.flags.auction_enabled.enabled
        : data.flags.auction_enabled;

      if (isEnabled === false) {
        console.log('[AuctionList] Auction feature disabled, redirecting...');
        navigate('/feature-disabled?feature=auction_enabled');
      }
    }
  });

  // Handle auction created event
  useSocketEvent(socket, 'auction-created', (data) => {
    console.log('auction-created received:', data);
    // Only add the auction if it matches the current tab status
    if (data.auction.status === activeTab) {
      setAuctions(prevAuctions => [data.auction, ...prevAuctions]);
      setTotalItems(prev => prev + 1);
    }
  });

  // Handle auction started event - auto-transition from scheduled to active
  useSocketEvent(socket, 'auction-started', (data) => {
    setAuctions(prevAuctions => {
      const existingIndex = prevAuctions.findIndex(auction => auction.id === data.auctionId);
      
      if (existingIndex >= 0) {
        // Update existing auction
        const updated = [...prevAuctions];
        updated[existingIndex] = { ...updated[existingIndex], status: 'active', startTime: data.startTime };
        return updated;
      } else if (activeTab === 'active') {
        // Add new active auction if we're on active tab
        return [data.auction, ...prevAuctions];
      }
      
      return prevAuctions;
    });
    
    // Update total items
    if (activeTab === 'active') {
      setTotalItems(prev => prev + 1);
    }
    
    // If we're on scheduled tab and auction started, remove it if it exists
    if (activeTab === 'scheduled') {
      setAuctions(prevAuctions => 
        prevAuctions.filter(auction => auction.id !== data.auctionId)
      );
      setTotalItems(prev => Math.max(0, prev - 1));
    }
  });

  // Handle auction ended event
  useSocketEvent(socket, 'auction-ended', (data) => {
    setAuctions(prevAuctions =>
      prevAuctions.filter(auction => auction.id !== data.auctionId)
    );
    setTotalItems(prev => Math.max(0, prev - 1));
  });

  // Handle auction cancelled event
  useSocketEvent(socket, 'auction-cancelled', (data) => {
    console.log('auction-cancelled received:', data);
    setAuctions(prevAuctions =>
      prevAuctions.filter(auction => auction.id !== data.auctionId)
    );
    setTotalItems(prev => Math.max(0, prev - 1));
  });

  // Handle new bid event
  useSocketEvent(socket, 'new-bid', (data) => {
    setAuctions(prevAuctions =>
      prevAuctions.map(auction => {
        if (auction.id === data.auctionId) {
          return {
            ...auction,
            currentBid: data.currentPrice,
            bidCount: data.bidCount,
            bidderCount: data.bidCount, // Keep both for compatibility
            remainingSeconds: data.remainingSeconds
          };
        }
        return auction;
      })
    );
  });

  // Reset to page 1 when search term changes
  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch]);

  const fetchAuctions = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        status: activeTab,
        page: currentPage,
        limit: itemsPerPage,
        search: debouncedSearch
      });

      // API goes through nginx to Node.js backend
      const response = await fetch(
        `/api/node/auctions?${params}`,
        {
          credentials: 'include'
        }
      );

      if (!response.ok) throw new Error('Failed to fetch auctions');

      const data = await response.json();
      setAuctions(Array.isArray(data.data.auctions) ? data.data.auctions : []);
      setTotalPages(data.data.totalPages || 1);
      setTotalItems(data.data.total || 0);
    } catch (error) {
      console.error('Error fetching auctions:', error);
      setAuctions([]);
      setTotalPages(1);
      setTotalItems(0);
    } finally {
      setLoading(false);
    }
  }, [activeTab, currentPage, itemsPerPage, debouncedSearch]);

  useEffect(() => {
    fetchAuctions();
  }, [fetchAuctions]);

  // Check for scheduled auctions that should become active (client-side check)
  useEffect(() => {
    const checkAuctionStatus = () => {
      const now = new Date();
      setAuctions(prevAuctions => {
        let hasChanges = false;
        const updated = prevAuctions.map(auction => {
          if (auction.status === 'scheduled' && new Date(auction.startTime) <= now) {
            hasChanges = true;
            return { ...auction, status: 'active' };
          }
          return auction;
        });
        
        // If we're on scheduled tab and an auction became active, remove it
        if (hasChanges && activeTab === 'scheduled') {
          return updated.filter(a => a.status === 'scheduled');
        }
        
        return hasChanges ? updated : prevAuctions;
      });
    };

    // Check every second for auction status changes
    const interval = setInterval(checkAuctionStatus, 1000);
    return () => clearInterval(interval);
  }, [activeTab]);

  const CountdownTimer = ({ endTime, startTime, status, remainingSeconds }) => {
    const [timeLeft, setTimeLeft] = useState('');
    const [currentRemainingSeconds, setCurrentRemainingSeconds] = useState(remainingSeconds);

    useEffect(() => {
      setCurrentRemainingSeconds(remainingSeconds);
    }, [remainingSeconds]);

    useEffect(() => {
      const calculateTimeLeft = () => {
        if (status === 'active') {
          if (currentRemainingSeconds !== undefined && currentRemainingSeconds !== null) {
            if (currentRemainingSeconds <= 0) {
              setTimeLeft('Berakhir');
              return;
            }

            const hours = Math.floor(currentRemainingSeconds / 3600);
            const minutes = Math.floor((currentRemainingSeconds % 3600) / 60);
            const seconds = currentRemainingSeconds % 60;

            if (hours > 0) {
              setTimeLeft(`${hours}j ${minutes}m ${seconds}d`);
            } else if (minutes > 0) {
              setTimeLeft(`${minutes}m ${seconds}d`);
            } else {
              setTimeLeft(`${seconds}d`);
            }
            return;
          }

          // Fallback to endTime calculation for active auctions
          if (!endTime) {
            setTimeLeft('Aktif');
            return;
          }
          const targetTime = new Date(endTime);
          const now = new Date();
          const difference = targetTime - now;

          if (difference <= 0) {
            setTimeLeft('Berakhir');
            return;
          }
        } else {
          // For scheduled auctions
          const targetTime = new Date(startTime);
          const now = new Date();
          const difference = targetTime - now;

          if (difference <= 0) {
            setTimeLeft('Dimulai');
            return;
          }
        }

        const targetTime = status === 'active' ? new Date(endTime) : new Date(startTime);
        const now = new Date();
        const difference = targetTime - now;

        const days = Math.floor(difference / (1000 * 60 * 60 * 24));
        const hours = Math.floor((difference / (1000 * 60 * 60)) % 24);
        const minutes = Math.floor((difference / 1000 / 60) % 60);
        const seconds = Math.floor((difference / 1000) % 60);

        if (days > 0) {
          setTimeLeft(`${days}h ${hours}j ${minutes}m`);
        } else if (hours > 0) {
          setTimeLeft(`${hours}j ${minutes}m ${seconds}d`);
        } else if (minutes > 0) {
          setTimeLeft(`${minutes}m ${seconds}d`);
        } else {
          setTimeLeft(`${seconds}d`);
        }
      };

      calculateTimeLeft();
      const timer = setInterval(() => {
        if (currentRemainingSeconds !== undefined && currentRemainingSeconds !== null && status === 'active') {
          setCurrentRemainingSeconds(prev => {
            const newValue = prev - 1;
            return Math.max(0, newValue);
          });
        } else {
          calculateTimeLeft();
        }
      }, 1000);

      return () => clearInterval(timer);
    }, [endTime, startTime, status, currentRemainingSeconds]);

    return (
      <div className={`countdown-timer ${status}`}>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
          <circle cx="8" cy="8" r="7" stroke="currentColor" strokeWidth="1.5"/>
          <path d="M8 4V8L11 11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
        </svg>
        <span>{timeLeft}</span>
      </div>
    );
  };

  const AuctionCard = ({ auction }) => {
    const formatPrice = (price) => {
      return new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        minimumFractionDigits: 0
      }).format(price);
    };

    return (
      <div 
        className="auction-card"
        onClick={() => navigate(`/auction/${auction.id}`)}
      >
        <div className="auction-card-image">
          <img 
            src={auction.productImage || '/placeholder.jpg'} 
            alt={auction.productName}
            loading="lazy"
          />
          {auction.status === 'active' && (
            <div className="status-badge active">Lelang Aktif</div>
          )}
          {auction.status === 'scheduled' && (
            <div className="status-badge scheduled">Akan Datang</div>
          )}
        </div>
        <div className="auction-card-content">
          <h3 className="auction-card-title">{auction.productName}</h3>
          <div className="auction-card-store">{auction.storeName}</div>
          
          <div className="auction-card-price">
            <span className="price-label">
              {auction.status === 'active' ? 'Bid Saat Ini' : 'Harga Awal'}
            </span>
            <span className="price-value">
              {formatPrice(auction.currentBid || auction.startingPrice)}
            </span>
          </div>

          <div className="auction-card-meta">
            <CountdownTimer 
              endTime={auction.endTime}
              startTime={auction.startTime}
              status={auction.status}
              remainingSeconds={auction.remainingSeconds}
            />
            <div className="bidder-count">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <path d="M8 8C10.21 8 12 6.21 12 4C12 1.79 10.21 0 8 0C5.79 0 4 1.79 4 4C4 6.21 5.79 8 8 8Z" fill="currentColor"/>
                <path d="M8 10C4.69 10 2 12.69 2 16H14C14 12.69 11.31 10 8 10Z" fill="currentColor"/>
              </svg>
              <span>{auction.bidderCount || 0} bidder</span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const Pagination = () => {
    const getPageNumbers = () => {
      const pages = [];
      const maxVisible = 5;
      
      if (!totalPages || totalPages <= 0) {
        return [1];
      }
      
      if (totalPages <= maxVisible) {
        for (let i = 1; i <= totalPages; i++) {
          pages.push(i);
        }
      } else {
        if (currentPage <= 3) {
          for (let i = 1; i <= 4; i++) pages.push(i);
          pages.push('...');
          pages.push(totalPages);
        } else if (currentPage >= totalPages - 2) {
          pages.push(1);
          pages.push('...');
          for (let i = totalPages - 3; i <= totalPages; i++) pages.push(i);
        } else {
          pages.push(1);
          pages.push('...');
          pages.push(currentPage - 1);
          pages.push(currentPage);
          pages.push(currentPage + 1);
          pages.push('...');
          pages.push(totalPages);
        }
      }
      return pages;
    };

    return (
      <div className="pagination">
        <button
          className="pagination-btn"
          onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
          disabled={currentPage === 1}
        >
          ‹ Sebelumnya
        </button>
        
        <div className="pagination-numbers">
          {getPageNumbers().map((page, index) => (
            page === '...' ? (
              <span key={`ellipsis-${index}`} className="pagination-ellipsis">...</span>
            ) : (
              <button
                key={page}
                className={`pagination-number ${currentPage === page ? 'active' : ''}`}
                onClick={() => setCurrentPage(page)}
              >
                {page}
              </button>
            )
          ))}
        </div>

        <button
          className="pagination-btn"
          onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
          disabled={currentPage === totalPages}
        >
          Selanjutnya ›
        </button>
      </div>
    );
  };

  const handleLogout = async () => {
    try {
      const response = await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include'
      });
      
      if (response.ok) {
        window.location.href = '/login';
      }
    } catch (error) {
      console.error('Logout error:', error);
      window.location.href = '/login';
    }
  };

  return (
    <>
      <Navbar 
        userRole={user?.role || 'BUYER'} 
        user={user}
        cartCount={cartCount}
        balance={balance}
        onLogout={handleLogout}
      />
      <div className="auction-list-page">
        <div className="container">
        {/* Tabs */}
        <section className="auction-tabs">
          <button
            className={`tab-btn ${activeTab === 'active' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('active');
              setCurrentPage(1);
            }}
          >
            <span className="tab-icon"> </span>
            Lelang Aktif
          </button>
          <button
            className={`tab-btn ${activeTab === 'scheduled' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('scheduled');
              setCurrentPage(1);
            }}
          >
            <span className="tab-icon"> </span>
            Lelang Akan Datang
          </button>
        </section>

        <section className="auction-controls">
          <div className="auction-search">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
              <circle cx="8.5" cy="8.5" r="6" stroke="#999" strokeWidth="1.5"/>
              <path d="M13 13L17 17" stroke="#999" strokeWidth="1.5" strokeLinecap="round"/>
            </svg>
            <input
              type="text"
              placeholder="Cari berdasarkan nama produk atau toko..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              aria-label="Cari lelang"
            />
          </div>
        </section>

        <section className="auctions-section">
          <div className="section-header">
            <div className="section-title-group">
              <h2>
                {activeTab === 'active' ? 'Lelang Aktif' : 'Lelang Akan Datang'}
              </h2>
              <span className="count-badge">{totalItems} lelang</span>
            </div>
            <div className="items-per-page">
              <label htmlFor="itemsPerPage">Tampilkan:</label>
              <select
                id="itemsPerPage"
                value={itemsPerPage}
                onChange={(e) => {
                  setItemsPerPage(Number(e.target.value));
                  setCurrentPage(1);
                }}
                aria-label="Jumlah item per halaman"
              >
                <option value="4">4</option>
                <option value="8">8</option>
                <option value="12">12</option>
                <option value="20">20</option>
              </select>
              <span>per halaman</span>
            </div>
          </div>

          {loading ? (
            <div className="auctions-grid">
              {[...Array(itemsPerPage)].map((_, i) => (
                <div key={i} className="auction-card skeleton-card">
                  <div className="skeleton skeleton-img"></div>
                  <div className="skeleton-content">
                    <div className="skeleton skeleton-text" style={{width: '80%'}}></div>
                    <div className="skeleton skeleton-text" style={{width: '60%'}}></div>
                    <div className="skeleton skeleton-text" style={{width: '40%'}}></div>
                  </div>
                </div>
              ))}
            </div>
          ) : auctions.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">
                <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
                  <path d="M22 22L42 42M42 22L22 42" stroke="#6d7588" strokeWidth="3" strokeLinecap="round"/>
                  <circle cx="32" cy="32" r="28" stroke="#6d7588" strokeWidth="3"/>
                </svg>
              </div>
              <h3>Tidak ada lelang {activeTab === 'active' ? 'aktif' : 'yang akan datang'}</h3>
              <p>
                {searchTerm 
                  ? 'Coba ubah kata kunci pencarian Anda'
                  : 'Belum ada lelang tersedia saat ini'}
              </p>
            </div>
          ) : (
            <>
              <div className="auctions-grid">
                {auctions.map(auction => (
                  <AuctionCard key={`auction-${auction.id}`} auction={auction} />
                ))}
              </div>
              
              {totalPages > 1 && <Pagination />}
            </>
          )}
        </section>
      </div>
    </div>
    </>
  );
};

export default AuctionList;
