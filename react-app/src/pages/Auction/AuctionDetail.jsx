import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useToast } from '../../components/Toast';
import useWebSocket, { useSocketEvent } from '../../hooks/useWebSocket';
import Navbar from '../../components/Navbar';
import '../../styles/AuctionDetail.css';

const AuctionDetail = () => {
  const { auctionId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();

  // State management
  const [auction, setAuction] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [bidAmount, setBidAmount] = useState('');
  const [bidHistory, setBidHistory] = useState([]);
  const [bidHistoryLoading, setBidHistoryLoading] = useState(false);
  const [bidHistoryPage, setBidHistoryPage] = useState(1);
  const [hasMoreBids, setHasMoreBids] = useState(true);
  const [currentUser, setCurrentUser] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(null);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cartCount, setCartCount] = useState(0);
  const [balance, setBalance] = useState(0);
  const [bidError, setBidError] = useState('');

  // WebSocket connection
  const { socket, isConnected } = useWebSocket();

  // Helper function to calculate minimum bid
  const getMinBid = (auction) => {
    if (!auction) return 0;
    const hasBids = (auction.bidCount || 0) > 0;
    return hasBids
      ? (auction.currentPrice || 0) + (auction.minIncrement || 0)
      : (auction.startingPrice || 0);
  };

  // Real-time validation for bid amount
  useEffect(() => {
    if (!bidAmount || !currentUser || !auction) {
      setBidError('');
      return;
    }

    const amount = parseInt(bidAmount);
    if (isNaN(amount)) {
      setBidError('Jumlah bid harus berupa angka');
      return;
    }

    const minBid = getMinBid(auction);
    if (amount < minBid) {
      setBidError(`Bid minimal adalah ${formatPrice(minBid)}`);
      return;
    }

    if (amount > currentUser.balance) {
      setBidError(`Saldo tidak mencukupi. Saldo Anda: ${formatPrice(currentUser.balance)}`);
      return;
    }

    setBidError('');
  }, [bidAmount, auction, currentUser]);

  // Handle logout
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

  // CountdownTimer component for AuctionDetail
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

            // Show MM:SS format for last 10 minutes
            if (currentRemainingSeconds <= 600) {
              const mins = Math.floor(currentRemainingSeconds / 60);
              const secs = currentRemainingSeconds % 60;
              setTimeLeft(`${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`);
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
        } else if (status === 'scheduled') {
          // For scheduled auctions - countdown to start
          const targetTime = new Date(startTime);
          const now = new Date();
          const difference = targetTime - now;

          if (difference <= 0) {
            setTimeLeft('Dimulai');
            return;
          }
        }

        // General calculation for both active and scheduled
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

    return timeLeft;
  };

  // Fetch current user from session
  useEffect(() => {
    // Check feature flag before loading auction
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
              return false;
            }
          }
        }
        return true;
      } catch (error) {
        console.error('Error checking feature access:', error);
        return true; // Fail open to avoid breaking UX
      }
    };

    const fetchCurrentUser = async () => {
      try {
        const response = await fetch('/api/user/me', {
          credentials: 'include'
        });
        if (response.ok) {
          const data = await response.json();
          if (data.success && data.data) {
            setCurrentUser(data.data.user);
            setBalance(data.data.user.balance || 0);
            // Fetch cart count after user is loaded
            fetchCartCount();
          } else {
            window.location.href = '/login';
          }
        } else {
          window.location.href = '/login';
        }
      } catch (error) {
        console.error('Error fetching current user:', error);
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
            let uniqueItems = 0;
            stores.forEach(store => {
              uniqueItems += store.items.length;
            });
            setCartCount(uniqueItems);
          }
        }
      } catch (error) {
        console.error('Error fetching cart count:', error);
      }
    };

    const init = async () => {
      const hasAccess = await checkFeatureAccess();
      if (hasAccess) {
        fetchCurrentUser();
      }
    };

    init();
  }, [navigate]);

  // Fetch auction details
  const fetchAuction = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const response = await fetch(`/api/node/auctions/${auctionId}`, {
        credentials: 'include'
      });

      if (!response.ok) {
        if (response.status === 404) {
          throw new Error('Lelang tidak ditemukan');
        }
        throw new Error('Gagal mengambil data lelang');
      }

      const result = await response.json();
      setAuction(result.data);
      setRemainingSeconds(result.data.remainingSeconds);

      // Set initial bid amount to minimum bid
      const minBid = getMinBid(result.data);
      setBidAmount(minBid.toString());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [auctionId]);

  // Fetch bid history
  const fetchBidHistory = useCallback(async (page = 1, append = false) => {
    try {
      setBidHistoryLoading(true);
      const limit = 10;
      const offset = (page - 1) * limit;

      const response = await fetch(
        `/api/node/auctions/${auctionId}/bids?limit=${limit}&offset=${offset}`,
        { credentials: 'include' }
      );

      if (response.ok) {
        const result = await response.json();
        const newBids = result.data;

        if (append) {
          setBidHistory(prev => [...prev, ...newBids]);
        } else {
          setBidHistory(newBids);
        }

        setHasMoreBids(newBids.length === limit);
      }
    } catch (error) {
      console.error('Error fetching bid history:', error);
    } finally {
      setBidHistoryLoading(false);
    }
  }, [auctionId]);

  // Load auction and bid history on mount
  useEffect(() => {
    fetchAuction();
    fetchBidHistory();
  }, [fetchAuction, fetchBidHistory]);

  // Join auction room via WebSocket
  useEffect(() => {
    if (socket && isConnected) {
      socket.emit('join-auction', { auctionId: parseInt(auctionId) });

      return () => {
        socket.emit('leave-auction', { auctionId: parseInt(auctionId) });
      };
    }
  }, [socket, isConnected, auctionId]);

  // Listen to feature flag updates (real-time)
  useSocketEvent(socket, 'feature-flags-updated', async (data) => {
    console.log('[AuctionDetail] Received feature-flags-updated:', data);

    // Check if auction is now disabled
    if (data.flags && data.flags.auction_enabled) {
      const isEnabled = typeof data.flags.auction_enabled === 'object'
        ? data.flags.auction_enabled.enabled
        : data.flags.auction_enabled;

      if (isEnabled === false) {
        console.log('[AuctionDetail] Auction feature disabled, redirecting...');
        navigate('/feature-disabled?feature=auction_enabled');
      }
    }
  });

  // Listen to auction state updates
  useSocketEvent(socket, 'auction-state', (data) => {
    setAuction(data.auction);
    setRemainingSeconds(data.remainingSeconds);
    setBidHistory([]); // Clear and reload
    fetchBidHistory();
  });

  // Listen to auction started (scheduled -> active transition)
  useSocketEvent(socket, 'auction-started', (data) => {
    console.log('[AuctionDetail] Received auction-started event:', data);
    if (data.auctionId === parseInt(auctionId)) {
      setAuction(prev => ({
        ...prev,
        status: 'active',
        startTime: data.startTime,
      }));
      setRemainingSeconds(data.remainingSeconds);
      toast.info('Lelang telah dimulai!', 3000);
    }
  });

  // Listen to new bids
  useSocketEvent(socket, 'new-bid', (data) => {
    if (data.auctionId === parseInt(auctionId)) {
      setAuction(prev => ({
        ...prev,
        currentPrice: data.currentPrice,
        bidCount: data.bidCount,
      }));
      setRemainingSeconds(data.remainingSeconds);

      // Add bid to history
      setBidHistory(prev => [{
        bid_id: data.bidId,
        bidder_id: data.bidderId,
        bidder_name: data.bidderName,
        bid_amount: data.bidAmount,
        bid_time: data.bidTime,
      }, ...prev]);

      // Update minimum bid (since there are now bids, use current price + increment)
      const minBid = (data.currentPrice || 0) + (auction?.minIncrement || 0);
      setBidAmount(minBid.toString());
    }
  });

  // Listen to auction ended
  useSocketEvent(socket, 'auction-ended', (data) => {
    console.log('[AuctionDetail] Received auction-ended event:', data);
    if (data.auctionId === parseInt(auctionId)) {
      setAuction(prev => ({
        ...prev,
        status: 'ended',
        winnerId: data.winnerId,
        endTime: data.endTime,
      }));
      setRemainingSeconds(0);
    }
  });

  // Listen to auction cancelled
  useSocketEvent(socket, 'auction-cancelled', (data) => {
    if (data.auctionId === parseInt(auctionId)) {
      setAuction(prev => ({
        ...prev,
        status: 'cancelled',
      }));

      // If user had a bid, refund their balance
      if (data.refundedBids && currentUser) {
        const userRefund = data.refundedBids.find(r => r.bidderId === currentUser.user_id);
        if (userRefund) {
          setCurrentUser(prev => ({
            ...prev,
            balance: prev.balance + userRefund.amount,
          }));
          setBalance(prev => prev + userRefund.amount);
        }
      }
    }
  });

  // Listen to outbid notification
  useSocketEvent(socket, 'outbid', (data) => {
    if (data.auctionId === parseInt(auctionId)) {
      // Update balance - refund the previous bid amount
      setCurrentUser(prev => ({
        ...prev,
        balance: prev.balance + data.previousBid,
      }));

      // Only show toast if outbid by another user (not by yourself)
      if (currentUser && data.newBidderId !== currentUser.user_id) {
        toast.warning(`Anda telah di-outbid oleh ${data.bidderName}! Bid baru: ${formatPrice(data.newBid)}`, 5000);
      }
    }
  });

  // Countdown timer effect
  useEffect(() => {
    if (remainingSeconds === null || remainingSeconds <= 0) {
      return;
    }

    const timer = setInterval(() => {
      setRemainingSeconds(prev => {
        const newValue = prev - 1;
        // Don't immediately change status - wait for server confirmation via WebSocket
        return Math.max(0, newValue);
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [remainingSeconds]);

  // Server synchronization effect (every 30 seconds)
  useEffect(() => {
    if (!auction || auction.status !== 'active') {
      return;
    }

    const syncTimer = setInterval(async () => {
      try {
        const response = await fetch(`/api/node/auctions/${auctionId}/remaining-time`, {
          credentials: 'include'
        });

        if (response.ok) {
          const result = await response.json();
          if (result.success && result.data.remainingSeconds !== undefined) {
            setRemainingSeconds(result.data.remainingSeconds);
          }
        }
      } catch (error) {
        console.error('Error syncing remaining time:', error);
      }
    }, 30000); // Sync every 30 seconds

    return () => clearInterval(syncTimer);
  }, [auction, auctionId]);

  // Handle place bid
  const handlePlaceBid = async (e) => {
    e.preventDefault();

    if (!currentUser || currentUser.role !== 'BUYER') {
      toast.error('Hanya pembeli yang dapat melakukan bid');
      return;
    }

    const amount = parseInt(bidAmount);
    if (isNaN(amount) || amount <= 0) {
      toast.error('Jumlah bid tidak valid');
      return;
    }

    // Calculate minimum bid: if no bids yet, use starting price; otherwise current price + increment
    const hasBids = (auction?.bidCount || 0) > 0;
    const minBid = hasBids 
      ? (auction?.currentPrice || 0) + (auction?.minIncrement || 0)
      : (auction?.startingPrice || 0);
    
    if (amount < minBid) {
      toast.error(`Bid minimal adalah ${formatPrice(minBid)}`);
      return;
    }

    if (amount > currentUser.balance) {
      toast.error('Saldo tidak mencukupi');
      return;
    }

    try {
      setSubmitting(true);

      const response = await fetch(`/api/node/auctions/${auctionId}/bids`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ bidAmount: amount }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Gagal melakukan bid');
      }

      // Success - update user balance optimistically
      setCurrentUser(prev => ({
        ...prev,
        balance: prev.balance - amount,
      }));

      toast.success('Bid berhasil ditempatkan!');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Handle cancel auction
  const handleCancelAuction = async () => {
    try {
      const response = await fetch(`/api/node/auctions/${auctionId}/cancel`, {
        method: 'POST',
        credentials: 'include',
      });

      if (!response.ok) {
        if (response.status === 401) {
          // Session expired, redirect to login
          window.location.href = '/login';
          return;
        }
        const result = await response.json();
        throw new Error(result.message || 'Gagal membatalkan lelang');
      }

      const result = await response.json();
      toast.success('Lelang berhasil dibatalkan');
      setShowCancelModal(false);
      window.location.href = '/seller-products';
    } catch (error) {
      toast.error(error.message);
    }
  };

  // Handle stop auction
  const handleStopAuction = async () => {
    try {
      const response = await fetch(`/api/node/auctions/${auctionId}/stop`, {
        method: 'POST',
        credentials: 'include',
      });

      if (!response.ok) {
        if (response.status === 401) {
          // Session expired, redirect to login
          window.location.href = '/login';
          return;
        }
        const result = await response.json();
        throw new Error(result.message || 'Gagal menghentikan lelang');
      }

      const result = await response.json();
      toast.success('Lelang berhasil dihentikan');
      window.location.href = '/seller-products';
    } catch (error) {
      toast.error(error.message);
    }
  };

  // Helper functions
  const formatPrice = (price) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0,
    }).format(price);
  };

  const formatTimeRemaining = (seconds) => {
    if (seconds === null || seconds < 0) return '--:--';
    if (seconds === 0) return 'Berakhir';

    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const formatDateTime = (dateString) => {
    return new Date(dateString).toLocaleString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatTimeAgo = (dateString) => {
    const now = new Date();
    const past = new Date(dateString);
    const diffMs = now - past;
    const diffSecs = Math.floor(diffMs / 1000);
    const diffMins = Math.floor(diffSecs / 60);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffSecs < 60) return `${diffSecs} detik lalu`;
    if (diffMins < 60) return `${diffMins} menit lalu`;
    if (diffHours < 24) return `${diffHours} jam lalu`;
    return `${diffDays} hari lalu`;
  };

  const isSeller = currentUser && auction && auction.sellerId === currentUser.user_id;
  const canBid = currentUser && currentUser.role === 'BUYER' && auction?.status === 'active' && !isSeller;
  const canCancel = isSeller && auction?.status !== 'ended' && auction?.status !== 'cancelled' && (auction?.bidCount || 0) === 0;
  const canStop = isSeller && auction?.status === 'active';

  // Render loading state
  if (loading) {
    return (
      <div className="auction-detail-page">
        <div className="container">
          <div className="skeleton-detail">
            <div className="skeleton skeleton-image"></div>
            <div className="skeleton-info">
              <div className="skeleton skeleton-text" style={{ width: '80%' }}></div>
              <div className="skeleton skeleton-text" style={{ width: '60%' }}></div>
              <div className="skeleton skeleton-text" style={{ width: '40%' }}></div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Render error state
  if (error) {
    return (
      <div className="auction-detail-page">
        <div className="container">
          <div className="error-state">
            <h2>❌ {error}</h2>
            <button onClick={() => navigate('/auction')} className="btn-primary">
              Kembali ke Daftar Lelang
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!auction) {
    return null;
  }

  return (
    <>
      <Navbar 
        userRole={currentUser?.role || 'BUYER'} 
        user={currentUser}
        cartCount={cartCount}
        balance={currentUser?.balance || 0}
        onLogout={handleLogout}
      />
      <div className="auction-detail-page">
        <div className="container">
        {/* Breadcrumb */}
        <div className="breadcrumb">
          <Link to="/auction">Lelang</Link>
          <span> / </span>
          <span>{auction.productName}</span>
        </div>

        {/* Status Banner */}
        {auction.status === 'scheduled' && (
          <div className="status-banner scheduled">
            ⏰ Lelang akan dimulai pada {formatDateTime(auction.startTime)}
          </div>
        )}
        {auction.status === 'ended' && (
          <div className="status-banner ended">
            {auction.winnerId ? `🎉 Lelang telah berakhir. Pemenang: ${auction.winnerId === currentUser?.user_id ? 'Anda' : 'Pembeli lain'}` : '⏹️ Lelang telah berakhir tanpa pemenang'}
          </div>
        )}
        {auction.status === 'cancelled' && (
          <div className="status-banner cancelled">
            Lelang telah dibatalkan
          </div>
        )}

        <div className="auction-detail-grid">
          {/* Left Column - Product Info */}
          <div className="auction-detail-left">
            {/* Product Image */}
            <div className="product-image-section">
              <img
                src={auction.productImage || '/placeholder.jpg'}
                alt={auction.productName}
              />
            </div>

            {/* Product Information */}
            <div className="product-info-section">
              <h1 className="product-title">{auction.productName}</h1>

              <a href={`/store-detail?id=${auction.store_id}`} className="store-link">
                <div className="store-badge">
                  <span className="store-icon">🏪</span>
                  <span className="store-name">{auction.storeName}</span>
                </div>
              </a>

              <div className="info-grid">
                <div className="info-item">
                  <span className="info-label">Kuantitas</span>
                  <span className="info-value">{auction.quantity} item</span>
                </div>
                <div className="info-item">
                  <span className="info-label">Harga Awal</span>
                  <span className="info-value">{formatPrice(auction.startingPrice)}</span>
                </div>
                <div className="info-item">
                  <span className="info-label">Min. Kenaikan</span>
                  <span className="info-value">{formatPrice(auction.minIncrement)}</span>
                </div>
                <div className="info-item">
                  <span className="info-label">Total Bidder</span>
                  <span className="info-value">{auction.bidCount || 0} orang</span>
                </div>
              </div>

              <div className="product-description">
                <h3>Deskripsi Produk</h3>
                <div dangerouslySetInnerHTML={{ __html: auction.productDescription }}></div>
              </div>
            </div>
          </div>

          {/* Right Column - Auction Info & Bidding */}
          <div className="auction-detail-right">
            {/* Current Bid Section */}
            <div className="auction-card-sticky">
              <div className="current-bid-section">
                <div className="bid-label">
                  {auction.status === 'scheduled' ? 'Harga Awal' : 'Bid Saat Ini'}
                </div>
                <div className="bid-amount">
                  {formatPrice(auction.status === 'scheduled' ? auction.startingPrice : auction.currentPrice)}
                </div>

                {(auction.status === 'active' || auction.status === 'scheduled') && (
                  <div className="countdown-section">
                    <div className="countdown-label">
                      {auction.status === 'scheduled' ? 'Waktu Mulai' : 'Waktu Tersisa'}
                    </div>
                    <div className={`countdown-value ${auction.status === 'active' && remainingSeconds && remainingSeconds <= 10 ? 'urgent' : ''}`}>
                      <CountdownTimer 
                        endTime={auction.endTime}
                        startTime={auction.startTime}
                        status={auction.status}
                        remainingSeconds={remainingSeconds}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Bid Input Form (Buyer Only) */}
              {canBid && (
                <form className="bid-form" onSubmit={handlePlaceBid}>
                  <div className="form-group">
                    <label htmlFor="bidAmount">Jumlah Bid</label>
                    <div className="input-with-currency">
                      <span className="currency-prefix">Rp</span>
                      <input
                        type="number"
                        id="bidAmount"
                        value={bidAmount}
                        onChange={(e) => setBidAmount(e.target.value)}
                        min={getMinBid(auction)}
                        step={auction?.minIncrement || 1}
                        required
                        disabled={submitting}
                      />
                    </div>
                    <div className="input-hint">
                      Minimum bid: {formatPrice(getMinBid(auction))}
                    </div>
                    {bidError && (
                      <div className="input-error" style={{ color: '#dc2626', fontSize: '0.875rem', marginTop: '0.5rem' }}>
                        {bidError}
                      </div>
                    )}
                  </div>

                  <div className="balance-info">
                    <span>Saldo Anda:</span>
                    <span className="balance-amount">{formatPrice(currentUser?.balance || 0)}</span>
                  </div>

                  <button
                    type="submit"
                    className="btn-bid"
                    disabled={submitting || !!bidError || !bidAmount}
                  >
                    {submitting ? 'Memproses...' : 'Tempatkan Bid'}
                  </button>
                </form>
              )}

              {/* Seller Actions */}
              {isSeller && (
                <div className="seller-actions">
                  {canCancel && (
                    <button
                      className="btn-cancel"
                      onClick={() => setShowCancelModal(true)}
                    >
                      Batalkan Lelang
                    </button>
                  )}
                  {canStop && (
                    <button
                      className="btn-stop"
                      onClick={handleStopAuction}
                    >
                      Hentikan Lelang
                    </button>
                  )}
                  {!canCancel && !canStop && (
                    <div className="seller-info">
                      <p>Anda adalah pemilik lelang ini</p>
                    </div>
                  )}
                </div>
              )}

              {/* Not Logged In */}
              {!currentUser && (
                <div className="login-prompt">
                  <p>Silakan login untuk melakukan bid</p>
                  <button onClick={() => window.location.href = '/login'} className="btn-primary">
                    Login
                  </button>
                </div>
              )}

              {/* Scheduled */}
              {auction.status === 'scheduled' && (
                <div className="scheduled-info">
                  <p>Lelang belum dimulai</p>
                  <p className="scheduled-time">Mulai: {formatDateTime(auction.start_time)}</p>
                </div>
              )}
            </div>

            {/* Bid History */}
            <div className="bid-history-section">
              <h3>Riwayat Bid</h3>
              {bidHistory.length === 0 ? (
                <div className="empty-bids">
                  <p>Belum ada bid untuk lelang ini</p>
                </div>
              ) : (
                <>
                  <div className="bid-history-list">
                    {bidHistory.map((bid) => (
                      <div
                        key={bid.bid_id}
                        className={`bid-item ${bid.bidder_id === currentUser?.user_id ? 'my-bid' : ''}`}
                      >
                        <div className="bid-bidder">
                          {bid.bidder_id === currentUser?.user_id ? (
                            <span className="bidder-name-highlight">Anda</span>
                          ) : (
                            <span className="bidder-name">Bidder#{bid.bidder_id}</span>
                          )}
                        </div>
                        <div className="bid-amount">{formatPrice(bid.bid_amount)}</div>
                        <div className="bid-time">{formatTimeAgo(bid.bid_time)}</div>
                      </div>
                    ))}
                  </div>

                  {hasMoreBids && (
                    <button
                      className="btn-load-more"
                      onClick={() => {
                        const nextPage = bidHistoryPage + 1;
                        setBidHistoryPage(nextPage);
                        fetchBidHistory(nextPage, true);
                      }}
                      disabled={bidHistoryLoading}
                    >
                      {bidHistoryLoading ? 'Memuat...' : 'Muat Lebih Banyak'}
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Cancel Modal */}
      {showCancelModal && (
        <div className="modal-overlay" onClick={() => setShowCancelModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h3>Batalkan Lelang?</h3>
            <p>Apakah Anda yakin ingin membatalkan lelang ini? Tindakan ini tidak dapat dibatalkan.</p>
            <div className="modal-actions">
              <button className="btn-secondary" onClick={() => setShowCancelModal(false)}>
                Batal
              </button>
              <button className="btn-danger" onClick={handleCancelAuction}>
                Ya, Batalkan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
    </>
  );
};

export default AuctionDetail;
