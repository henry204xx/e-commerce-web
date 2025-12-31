import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useDebounce } from '../../hooks/useDebounce';

const AdminDashboard = () => {
  const navigate = useNavigate();
  const [adminInfo, setAdminInfo] = useState(null);
  const [users, setUsers] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [toast, setToast] = useState({ show: false, message: '', type: '' });
  const [globalFlags, setGlobalFlags] = useState({
    auction_enabled: true,
    chat_enabled: true,
    checkout_enabled: true
  });
  const [selectedUser, setSelectedUser] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [showGlobalModal, setShowGlobalModal] = useState(false);
  const [userFlags, setUserFlags] = useState({});
  const [originalUserFlags, setOriginalUserFlags] = useState({});
  const [flagReason, setFlagReason] = useState('');
  const [globalReason, setGlobalReason] = useState('');
  const [pendingGlobalFlags, setPendingGlobalFlags] = useState({});

  const itemsPerPage = 10;
  const debouncedSearch = useDebounce(searchQuery, 300);

  useEffect(() => {
    verifyAuth();
  }, []);

  useEffect(() => {
    if (adminInfo) {
      fetchGlobalFlags();
    }
  }, [adminInfo]);

  useEffect(() => {
    if (adminInfo) {
      fetchUsers({
        page: currentPage,
        search: debouncedSearch,
        role: roleFilter
      });
    }
  }, [adminInfo, debouncedSearch, roleFilter, currentPage]);

  const verifyAuth = async () => {
    const token = localStorage.getItem('adminToken');
    if (!token) {
      navigate('/admin/login');
      return;
    }

    try {
      const response = await axios.get('/api/node/admin/verify', {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (response.data.success && response.data.data.admin) {
        setAdminInfo(response.data.data.admin);
      } else {
        localStorage.removeItem('adminToken');
        navigate('/admin/login');
      }
    } catch (error) {
      console.error('Auth verification error:', error);
      localStorage.removeItem('adminToken');
      navigate('/admin/login');
    }
  };

  const fetchUsers = async ({
    page = currentPage,
    search = debouncedSearch,
    role = roleFilter
  } = {}) => {
    setIsLoading(true);
    try {
      const token = localStorage.getItem('adminToken');
      const params = new URLSearchParams();
      params.set('page', page);
      params.set('limit', itemsPerPage);

      const trimmedSearch = search?.trim();
      if (trimmedSearch) {
        params.set('search', trimmedSearch);
      }

      if (role && role !== 'all') {
        params.set('role', role);
      }

      const response = await axios.get(`/api/node/admin/users?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (response.data.success) {
        setUsers(response.data.data.users || []);
        const total = response.data.data?.pagination?.totalPages ?? 1;
        setTotalPages(Math.max(1, total));
      }
    } catch (error) {
      console.error('Fetch users error:', error);
      showToast('Gagal memuat data pengguna', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const fetchGlobalFlags = async () => {
    try {
      const token = localStorage.getItem('adminToken');
      const response = await axios.get('/api/node/admin/global-flags', {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (response.data.success) {
        setGlobalFlags(response.data.data.flags);
      }
    } catch (error) {
      console.error('Fetch global flags error:', error);
    }
  };

  const fetchUserFlags = async (userId) => {
    try {
      const token = localStorage.getItem('adminToken');
      const response = await axios.get(`/api/node/admin/users/${userId}/flags`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (response.data.success) {
        setUserFlags(response.data.data.flags);
        setOriginalUserFlags(response.data.data.flags);
      }
    } catch (error) {
      console.error('Fetch user flags error:', error);
      showToast('Gagal memuat feature flags pengguna', 'error');
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('adminToken');
    showToast('Logout berhasil', 'success');
    setTimeout(() => {
      navigate('/admin/login');
    }, 1000);
  };

  const showToast = (message, type = 'error') => {
    setToast({ show: true, message, type });
    setTimeout(() => {
      setToast({ show: false, message: '', type: '' });
    }, 4500);
  };

  const handleSearchChange = (e) => {
    setSearchQuery(e.target.value);
    setCurrentPage(1);
  };

  const handleManageFlags = async (user) => {
    setSelectedUser(user);
    setFlagReason('');
    await fetchUserFlags(user.user_id);
    setShowModal(true);
  };

  const handleSaveUserFlags = async () => {
    if (!selectedUser) return;

    // Check if user is actively disabling any flag (changing from true to false)
    const isDisablingFlag = Object.entries(userFlags).some(
      ([flagName, newValue]) => !newValue && originalUserFlags[flagName] === true
    );
    if (isDisablingFlag && flagReason.length < 10) {
      showToast('Alasan wajib diisi minimal 10 karakter saat menonaktifkan fitur', 'error');
      return;
    }

    try {
      const token = localStorage.getItem('adminToken');
      const response = await axios.put(
        `/api/node/admin/users/${selectedUser.user_id}/flags`,
        {
          flags: userFlags,
          reason: flagReason || null
        },
        {
          headers: { Authorization: `Bearer ${token}` }
        }
      );

      if (response.data.success) {
        showToast('Feature flags berhasil diperbarui', 'success');
        setShowModal(false);
        fetchUsers();
      }
    } catch (error) {
      console.error('Save user flags error:', error);
      showToast('Gagal menyimpan feature flags', 'error');
    }
  };

  const handleGlobalFlagToggle = (flagName) => {
    setPendingGlobalFlags(prev => {
      const nextValue = Object.prototype.hasOwnProperty.call(prev, flagName)
        ? !prev[flagName]
        : !globalFlags[flagName];
      return {
        ...prev,
        [flagName]: nextValue
      };
    });
    setGlobalReason('');
    setShowGlobalModal(true);
  };

  const handleSaveGlobalFlags = async () => {
    // Check if user is actively disabling any flag (changing from true to false)
    const isDisablingFlag = Object.entries(pendingGlobalFlags).some(
      ([flagName, newValue]) => !newValue && globalFlags[flagName] === true
    );
    if (isDisablingFlag && globalReason.length < 20) {
      showToast('Alasan wajib diisi minimal 20 karakter saat menonaktifkan fitur global', 'error');
      return;
    }

    try {
      const token = localStorage.getItem('adminToken');
      const response = await axios.put(
        '/api/node/admin/global-flags',
        {
          flags: { ...globalFlags, ...pendingGlobalFlags },
          reason: globalReason || null
        },
        {
          headers: { Authorization: `Bearer ${token}` }
        }
      );

      if (response.data.success) {
        showToast('Global feature flags berhasil diperbarui', 'success');
        setShowGlobalModal(false);
        setGlobalReason('');
        setPendingGlobalFlags({});
        fetchGlobalFlags();
      }
    } catch (error) {
      console.error('Save global flags error:', error);
      showToast('Gagal menyimpan global feature flags', 'error');
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return '-';
    const date = new Date(dateString);
    return date.toLocaleDateString('id-ID', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };

  if (!adminInfo) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="inline-block h-12 w-12 rounded-full border-4 border-gray-200 border-t-green-600 animate-spin"></div>
          <p className="mt-4 text-gray-600">Memverifikasi akses...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Admin Dashboard</h1>
              <p className="text-sm text-gray-600">Selamat datang kembali, {adminInfo.name}</p>
            </div>
            <button
              onClick={handleLogout}
              className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-200"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Global Feature Flags Section */}
        <section className="bg-white rounded-lg shadow-sm border border-gray-100 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-xl font-semibold text-gray-900">Global Feature Flags</h2>
              <p className="text-sm text-gray-600">Pengaturan ini berlaku untuk seluruh pengguna.</p>
            </div>
          </div>
          <div className="bg-yellow-50 border border-yellow-200 rounded-md p-4 mb-4">
            <p className="text-sm text-yellow-800">
              Perubahan pada flag global akan mempengaruhi semua pengguna, pastikan alasannya jelas.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {Object.entries(globalFlags).map(([key, value]) => (
              <div key={key} className="border border-gray-200 rounded-lg p-4">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-gray-900 capitalize">
                    {key.replace('_enabled', '').replace('_', ' ')}
                  </span>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-semibold ${
                      value ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                    }`}
                  >
                    {value ? 'Aktif' : 'Nonaktif'}
                  </span>
                </div>
                <p className="text-sm text-gray-600 mt-2">Status akan diterapkan ke seluruh pengguna.</p>
                <button
                  onClick={() => handleGlobalFlagToggle(key)}
                  className={`mt-4 w-full px-4 py-2 rounded-lg font-medium transition-colors focus:outline-none focus:ring-2 ${
                    value
                      ? 'bg-red-100 text-red-700 hover:bg-red-200 focus:ring-red-200'
                      : 'bg-green-100 text-green-700 hover:bg-green-200 focus:ring-green-200'
                  }`}
                >
                  {value ? 'Nonaktifkan' : 'Aktifkan'}
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* User Management Section */}
        <section className="bg-white rounded-lg shadow-sm border border-gray-100 p-6">
          <div className="mb-4">
            <h2 className="text-xl font-semibold text-gray-900">User Management</h2>
            <p className="text-sm text-gray-600">Cari pengguna dan kelola feature flags secara individual.</p>
          </div>

          {/* Search and Filter */}
          <div className="mb-4 flex flex-col md:flex-row gap-4">
            <div className="flex-1">
              <label htmlFor="userSearch" className="sr-only">Cari berdasarkan nama atau email</label>
              <input
                id="userSearch"
                type="text"
                placeholder="Cari berdasarkan nama atau email..."
                value={searchQuery}
                onChange={handleSearchChange}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500"
              />
            </div>
            <div>
              <label htmlFor="roleFilter" className="sr-only">Filter role</label>
              <select
                id="roleFilter"
                value={roleFilter}
                onChange={(e) => {
                  setRoleFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500"
              >
                <option value="all">Semua Role</option>
                <option value="BUYER">Buyer</option>
                <option value="SELLER">Seller</option>
              </select>
            </div>
          </div>

          {/* User Table */}
          {isLoading ? (
            <div className="text-center py-8 text-green-700">
              <div className="inline-block h-8 w-8 rounded-full border-4 border-green-200 border-t-green-600 animate-spin"></div>
              <p className="mt-2">Memuat data pengguna...</p>
            </div>
          ) : users.length === 0 ? (
            <div className="text-center py-8 text-gray-600">
              Tidak ada pengguna ditemukan
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">ID</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Nama</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Email</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Role</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Balance</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Tanggal Daftar</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {users.map((user) => {
                      const balance = Number(user.balance) || 0;
                      return (
                        <tr key={user.user_id}>
                          <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-gray-900">{user.user_id}</td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{user.name}</td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{user.email}</td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <span
                              className={`px-2 py-1 text-xs font-medium rounded-full ${
                                user.role === 'BUYER' ? 'bg-blue-100 text-blue-800' : 'bg-purple-100 text-purple-800'
                              }`}
                            >
                              {user.role}
                            </span>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-gray-900">
                            Rp {balance.toLocaleString('id-ID')}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
                            {formatDate(user.created_at)}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm">
                            <button
                              onClick={() => handleManageFlags(user)}
                              className="px-3 py-1 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
                            >
                              Kelola Flags
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="mt-4 flex justify-center gap-2 text-gray-700">
                  <button
                    onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                    disabled={currentPage === 1}
                    className="px-4 py-2 border rounded-lg disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
                    aria-label="Halaman sebelumnya"
                  >
                    Previous
                  </button>
                  <span className="px-4 py-2 text-sm font-medium">
                    Halaman {currentPage} dari {totalPages}
                  </span>
                  <button
                    onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                    disabled={currentPage === totalPages}
                    className="px-4 py-2 border rounded-lg disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
                    aria-label="Halaman berikutnya"
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      </main>

      {/* User Flags Modal */}
      {showModal && selectedUser && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div
            className="bg-white rounded-lg max-w-md w-full p-6"
            role="dialog"
            aria-modal="true"
            aria-labelledby="user-flag-modal-title"
          >
            <h3 id="user-flag-modal-title" className="text-xl font-bold text-gray-900 mb-4">
              Kelola Feature Flags - {selectedUser.name}
            </h3>

            <div className="space-y-4 mb-4">
              {Object.entries(userFlags).map(([key, value]) => (
                <div key={key} className="flex items-center justify-between p-3 border rounded-lg">
                  <span className="font-medium capitalize text-gray-800">
                    {key.replace('_enabled', '').replace('_', ' ')}
                  </span>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={value}
                      onChange={(e) => setUserFlags(prev => ({ ...prev, [key]: e.target.checked }))}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-green-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-green-600"></div>
                  </label>
                </div>
              ))}
            </div>

            {Object.values(userFlags).some(flag => !flag) && (
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Alasan (min. 10 karakter) <span className="text-red-500">*</span>
                </label>
                <textarea
                  value={flagReason}
                  onChange={(e) => setFlagReason(e.target.value)}
                  placeholder="Jelaskan alasan menonaktifkan fitur..."
                  rows="3"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500"
                />
              </div>
            )}

            <div className="flex gap-2">
              <button
                onClick={() => setShowModal(false)}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Batal
              </button>
              <button
                onClick={handleSaveUserFlags}
                className="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
              >
                Simpan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Global Flags Confirmation Modal */}
      {showGlobalModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div
            className="bg-white rounded-lg max-w-md w-full p-6"
            role="dialog"
            aria-modal="true"
            aria-labelledby="global-flag-modal-title"
          >
            <h3 id="global-flag-modal-title" className="text-xl font-bold text-gray-900 mb-4">
              Konfirmasi Perubahan Global Flags
            </h3>

            <div className="bg-red-50 border-l-4 border-red-400 p-4 mb-4">
              <p className="text-sm text-red-700">
                Perubahan ini akan mempengaruhi SEMUA pengguna!
              </p>
            </div>

            {Object.values(pendingGlobalFlags).some(flag => !flag) && (
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Alasan (min. 20 karakter) <span className="text-red-500">*</span>
                </label>
                <textarea
                  value={globalReason}
                  onChange={(e) => setGlobalReason(e.target.value)}
                  placeholder="Jelaskan alasan menonaktifkan fitur global..."
                  rows="3"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500"
                />
              </div>
            )}

            <div className="flex gap-2">
              <button
                onClick={() => {
                  setShowGlobalModal(false);
                  setPendingGlobalFlags({});
                  setGlobalReason('');
                }}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Batal
              </button>
              <button
                onClick={handleSaveGlobalFlags}
                className="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
              >
                Simpan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast.show && (
        <div className="fixed top-4 right-4 z-50 animate-fade-in" role="alert" aria-live="assertive">
          <div
            className={`px-6 py-4 rounded-lg shadow-lg ${
              toast.type === 'success' ? 'bg-green-600' : 'bg-red-600'
            } text-white max-w-md`}
          >
            {toast.message}
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminDashboard;
