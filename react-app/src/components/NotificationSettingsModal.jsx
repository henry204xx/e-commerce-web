import React, { useState, useEffect } from 'react';
import axios from 'axios';

const NotificationSettingsModal = ({ isOpen, onClose, user }) => {
  const [preferences, setPreferences] = useState({
    chat_enabled: true,
    auction_enabled: true,
    order_enabled: true
  });
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isOpen && user) {
      loadPreferences();
    }
  }, [isOpen, user]);

  const loadPreferences = async () => {
    setIsLoading(true);
    try {
      const response = await axios.get('/api/push-preferences', {
        withCredentials: true
      });

      if (response.data.success && response.data.data) {
        const prefs = response.data.data;
        setPreferences({
          chat_enabled: prefs.chat_enabled === true,
          auction_enabled: prefs.auction_enabled === true,
          order_enabled: prefs.order_enabled === true
        });
      }
    } catch (error) {
      console.error('Failed to load notification preferences:', error);
      // Default to all enabled if error
      setPreferences({
        chat_enabled: true,
        auction_enabled: true,
        order_enabled: true
      });
    } finally {
      setIsLoading(false);
    }
  };

  const savePreferences = async () => {
    setIsSaving(true);
    try {
      await axios.put('/api/push-preferences', {
        chat_enabled: preferences.chat_enabled,
        auction_enabled: preferences.auction_enabled,
        order_enabled: preferences.order_enabled
      }, {
        withCredentials: true
      });

      // Show success toast notification
      showToast('Pengaturan notifikasi berhasil disimpan', 'success');
      onClose();
    } catch (error) {
      console.error('Failed to save notification preferences:', error);
      showToast('Gagal menyimpan pengaturan notifikasi', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handlePreferenceChange = (key, value) => {
    setPreferences(prev => ({
      ...prev,
      [key]: value
    }));
  };

  // Toast notification function
  const showToast = (message, type = 'success') => {
    const toast = document.createElement('div');
    toast.className = `toast-notification-nav ${type}`;
    toast.textContent = message;

    document.body.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('slide-out-to-top');
      setTimeout(() => {
        if (document.body.contains(toast)) {
          document.body.removeChild(toast);
        }
      }, 300);
    }, 4000);
  };

  if (!isOpen) return null;

  return (
    <div className="modal">
      <div className="modal-backdrop"></div>
      <div className="modal-content">
        <div className="modal-header">
          <h2>Pengaturan Notifikasi</h2>
          <button className="modal-close" onClick={onClose}>&times;</button>
        </div>
        <div className="modal-body">
          <form id="sellerNotificationForm">
            <div className="notification-settings">
              <div className="notification-item">
                <div className="notification-info">
                  <label className="notification-label" htmlFor="sellerNotifChat">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" style={{marginRight: '8px'}}>
                      <path d="M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                    Notifikasi Chat
                  </label>
                  <p className="notification-description">Dapatkan notifikasi saat ada pesan baru dari pembeli</p>
                </div>
                <label className="toggle-switch">
                  <input
                    type="checkbox"
                    id="sellerNotifChat"
                    name="notif_chat"
                    checked={preferences.chat_enabled}
                    onChange={(e) => handlePreferenceChange('chat_enabled', e.target.checked)}
                  />
                  <span className="toggle-slider"></span>
                </label>
              </div>

              <div className="notification-item">
                <div className="notification-info">
                  <label className="notification-label" htmlFor="sellerNotifAuction">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" style={{marginRight: '8px'}}>
                      <path d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                    Notifikasi Lelang
                  </label>
                  <p className="notification-description">Dapatkan notifikasi tentang lelang produk Anda</p>
                </div>
                <label className="toggle-switch">
                  <input
                    type="checkbox"
                    id="sellerNotifAuction"
                    name="notif_auction"
                    checked={preferences.auction_enabled}
                    onChange={(e) => handlePreferenceChange('auction_enabled', e.target.checked)}
                  />
                  <span className="toggle-slider"></span>
                </label>
              </div>

              <div className="notification-item">
                <div className="notification-info">
                  <label className="notification-label" htmlFor="sellerNotifOrder">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" style={{marginRight: '8px'}}>
                      <path d="M9 11l3 3L22 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                      <path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                    Notifikasi Pesanan
                  </label>
                  <p className="notification-description">Dapatkan notifikasi tentang pesanan masuk</p>
                </div>
                <label className="toggle-switch">
                  <input
                    type="checkbox"
                    id="sellerNotifOrder"
                    name="notif_order"
                    checked={preferences.order_enabled}
                    onChange={(e) => handlePreferenceChange('order_enabled', e.target.checked)}
                  />
                  <span className="toggle-slider"></span>
                </label>
              </div>
            </div>
          </form>
        </div>
        <div className="modal-footer">
          <button className="btn-secondary" onClick={onClose}>Batal</button>
          <button
            id="saveSellerNotificationBtn"
            className="btn-primary"
            onClick={savePreferences}
            disabled={isSaving}
          >
            <span className="btn-text">{isSaving ? 'Menyimpan...' : 'Simpan'}</span>
            {isSaving && <span className="btn-loading">
              <div className="loading-spinner"></div>
            </span>}
          </button>
        </div>
      </div>
    </div>
  );
};

export default NotificationSettingsModal;