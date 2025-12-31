import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import useWebSocket, { useSocketEvent } from '../hooks/useWebSocket';

function FeatureDisabled() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [featureInfo, setFeatureInfo] = useState({
    feature: '',
    reason: 'This feature is currently disabled',
    displayName: 'Feature'
  });
  const [userRole, setUserRole] = useState(null);
  const { socket } = useWebSocket();

  const featureDisplayNames = {
    'checkout_enabled': 'Checkout',
    'chat_enabled': 'Chat',
    'auction_enabled': 'Auction'
  };

  const featureDescriptions = {
    'checkout_enabled': 'The checkout and shopping cart features are currently unavailable.',
    'chat_enabled': 'The chat messaging feature is currently unavailable.',
    'auction_enabled': 'The auction bidding feature is currently unavailable.'
  };

  // Real-time feature flag updates via WebSocket
  useSocketEvent(socket, 'feature-flags-updated', (data) => {
    console.log('[FeatureDisabled] Received feature-flags-updated:', data);

    // Re-fetch feature info to check if it's re-enabled
    const feature = searchParams.get('feature');
    if (feature) {
      fetchFeatureInfo(feature);
    }
  });

  const fetchFeatureInfo = async (feature) => {
    try {
      const response = await fetch('/api/user/feature-flags', {
        credentials: 'include'
      });

      if (response.ok) {
        const data = await response.json();

        if (data.success && data.data && data.data.flags) {
          const flags = data.data.flags;
          const flagData = flags[feature];

          // Check if feature is re-enabled
          if (flagData && typeof flagData === 'object') {
            if (flagData.enabled === true) {
              // Feature re-enabled, redirect back
              if (userRole === 'SELLER') {
                window.location.href = '/seller-dashboard';
              } else {
                window.location.href = '/products';
              }
              return;
            } else if (flagData.enabled === false) {
              setFeatureInfo({
                feature: feature,
                displayName: featureDisplayNames[feature] || feature.replace(/_/g, ' '),
                reason: flagData.reason || featureDescriptions[feature] || 'This feature is currently disabled for your account'
              });
            }
          } else {
            setFeatureInfo({
              feature: feature,
              displayName: featureDisplayNames[feature] || feature.replace(/_/g, ' '),
              reason: featureDescriptions[feature] || 'This feature is currently disabled'
            });
          }
        }
      }
    } catch (error) {
      console.error('Error fetching feature info:', error);
    }
  };

  useEffect(() => {
    const feature = searchParams.get('feature');

    if (!feature) {
      navigate('/products');
      return;
    }

    const displayName = featureDisplayNames[feature] || feature.replace(/_/g, ' ');

    const fetchUserInfo = async () => {
      try {
        const response = await fetch('/api/user/me', {
          credentials: 'include'
        });

        if (response.ok) {
          const data = await response.json();
          if (data.success && data.data && data.data.user) {
            setUserRole(data.data.user.role);
          } else {
            window.location.href = '/login';
            return;
          }
        } else {
          window.location.href = '/login';
          return;
        }
      } catch (error) {
        console.error('Error fetching user info:', error);
        window.location.href = '/login';
        return;
      }
    };

    fetchUserInfo();
    fetchFeatureInfo(feature);
  }, [searchParams, navigate]);

  return (
    <div style={{
      fontFamily: "'Helvetica Neue', Helvetica, Arial, sans-serif",
      backgroundColor: '#ffffff',
      color: '#000000',
      minHeight: '100vh',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '20px',
      margin: 0
    }}>
      <div style={{
        fontSize: '120px',
        fontWeight: '300',
        letterSpacing: '-2px',
        marginBottom: '20px'
      }}>
        403
      </div>

      <h1 style={{
        fontSize: '24px',
        fontWeight: '400',
        marginBottom: '15px'
      }}>
        {featureInfo.displayName} Disabled
      </h1>

      <p style={{
        fontSize: '16px',
        fontWeight: '400',
        lineHeight: '1.6',
        marginBottom: '40px',
        color: '#666666',
        maxWidth: '500px',
        textAlign: 'center'
      }}>
        {featureInfo.reason}
      </p>

      <button
        onClick={() => {
          if (userRole === 'SELLER') {
            window.location.href = '/seller-dashboard';
          } else {
            window.location.href = '/products';
          }
        }}
        style={{
          color: '#000000',
          textDecoration: 'none',
          fontSize: '16px',
          borderBottom: '1px solid #000000',
          paddingBottom: '2px',
          transition: 'opacity 0.2s',
          background: 'none',
          border: 'none',
          borderBottom: '1px solid #000000',
          cursor: 'pointer',
          fontFamily: 'inherit'
        }}
        onMouseEnter={(e) => e.target.style.opacity = '0.6'}
        onMouseLeave={(e) => e.target.style.opacity = '1'}
      >
        Kembali ke beranda
      </button>
    </div>
  );
}

export default FeatureDisabled;
