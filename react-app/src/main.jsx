import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { ToastProvider } from './components/Toast'
import './index.css'
import './styles/fonts.css'

// Admin Pages
import AdminLogin from './pages/admin/AdminLogin'
import AdminDashboard from './pages/admin/AdminDashboard'

// Auction Pages
import AuctionList from './pages/Auction/AuctionList'
import AuctionDetail from './pages/Auction/AuctionDetail'

// Chat Page
import ChatPage from './pages/Chat/ChatPage'

// Feature Disabled Page
import FeatureDisabled from './pages/FeatureDisabled'

// Push Notification Hook
import { usePushNotification } from './hooks/usePushNotification'

const App = () => {
  // Initialize push notifications with auto-setup
  const pushNotification = usePushNotification();

  // Log push notification status (optional, for debugging)
  React.useEffect(() => {
    if (pushNotification.error) {
      console.warn('[App] Push notification error:', pushNotification.error);
    } else if (pushNotification.isSubscribed) {
      console.log('[App] Push notifications enabled and subscribed');
    }
  }, [pushNotification.isSubscribed, pushNotification.error]);

  return (
    <ToastProvider>
      <BrowserRouter>
        <Routes>
          {/* Admin Routes */}
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/admin" element={<AdminDashboard />} />

          {/* Feature Disabled Route */}
          <Route path="/feature-disabled" element={<FeatureDisabled />} />

          {/* Chat Routes (Placeholder) */}
          <Route path="/chat" element={<ChatPage />} />

          {/* Auction Routes */}
          <Route path="/auction" element={<AuctionList />} />
          <Route path="/auctions" element={<AuctionList />} />
          <Route path="/auction/:auctionId" element={<AuctionDetail />} />

          {/* Default redirect */}
          <Route path="*" element={<Navigate to="/admin/login" replace />} />
        </Routes>
      </BrowserRouter>
    </ToastProvider>
  )
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
