import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';

const AdminLogin = () => {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    email: '',
    password: ''
  });
  const [errors, setErrors] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [toast, setToast] = useState({ show: false, message: '', type: '' });

  // Check if already logged in
  useEffect(() => {
    let isMounted = true;
    const token = localStorage.getItem('adminToken');

    if (token) {
      // Verify token
      axios.get('/api/node/admin/verify', {
        headers: { Authorization: `Bearer ${token}` }
      })
      .then(() => {
        if (isMounted) {
          navigate('/admin');
        }
      })
      .catch(() => {
        if (isMounted) {
          localStorage.removeItem('adminToken');
        }
      });
    }

    // Cleanup function to prevent state updates on unmounted component
    return () => {
      isMounted = false;
    };
  }, [navigate]);

  const showToast = (message, type = 'error') => {
    setToast({ show: true, message, type });
    const timeoutId = setTimeout(() => {
      setToast({ show: false, message: '', type: '' });
    }, 5000);

    // Store timeout ID for potential cleanup
    return timeoutId;
  };

  const isValidEmail = (email) => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  };

  const isValidPassword = (password) => {
    const minLength = password.length >= 8;
    const hasUpperCase = /[A-Z]/.test(password);
    const hasLowerCase = /[a-z]/.test(password);
    const hasNumber = /[0-9]/.test(password);
    const hasSymbol = /[^A-Za-z0-9]/.test(password);

    return minLength && hasUpperCase && hasLowerCase && hasNumber && hasSymbol;
  };

  const validateField = (name, value) => {
    let error = '';

    if (name === 'email') {
      if (value === '') {
        error = 'Email wajib diisi';
      } else if (value.length > 255) {
        error = 'Email terlalu panjang (maksimal 255 karakter)';
      } else if (!isValidEmail(value)) {
        error = 'Format email tidak valid';
      }
    }

    if (name === 'password') {
      if (value === '') {
        error = 'Password wajib diisi';
      } else if (value.length > 255) {
        error = 'Password terlalu panjang (maksimal 255 karakter)';
      } else if (!isValidPassword(value)) {
        error = 'Password harus minimal 8 karakter dengan huruf besar, huruf kecil, angka, dan simbol';
      }
    }

    return error;
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));

    // Clear error when user starts typing (don't re-validate until blur)
    if (errors[name] && value.length > 0) {
      setErrors(prev => ({ ...prev, [name]: '' }));
    }
  };

  const handleBlur = (e) => {
    const { name, value } = e.target;
    const error = validateField(name, value);
    setErrors(prev => ({ ...prev, [name]: error }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Validate all fields
    const newErrors = {};
    newErrors.email = validateField('email', formData.email);
    newErrors.password = validateField('password', formData.password);

    setErrors(newErrors);

    if (newErrors.email || newErrors.password) {
      showToast('Periksa kembali data yang Anda masukkan', 'error');
      return;
    }

    setIsLoading(true);

    try {
      const response = await axios.post('/api/node/admin/login', {
        email: formData.email,
        password: formData.password
      });

      if (response.data.success && response.data.data.token) {
        // Store JWT in localStorage
        localStorage.setItem('adminToken', response.data.data.token);

        showToast('Login berhasil! Mengalihkan...', 'success');

        setTimeout(() => {
          navigate('/admin');
        }, 1000);
      } else {
        showToast('Login gagal. Silakan coba lagi.', 'error');
        setIsLoading(false);
      }
    } catch (error) {
      console.error('Login error:', error);

      let errorMessage = 'Terjadi kesalahan saat login. Silakan coba lagi.';

      if (error.response?.data?.message) {
        errorMessage = error.response.data.message;
      } else if (error.response?.status === 401) {
        errorMessage = 'Email atau password yang Anda masukkan salah.';
      }

      showToast(errorMessage, 'error');
      setIsLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-white p-3 sm:p-5 md:p-6 lg:p-8">
      <div className="max-w-[1100px] mx-auto">
        {/* Page Brand - Centered at top */}
        <div className="text-center mb-4 sm:mb-6 md:mb-8">
          <div className="inline-block">
            <h1
              className="text-[#42b549] text-2xl sm:text-3xl md:text-4xl font-extrabold m-0"
              style={{ fontFamily: "var(--font-primary)" }}
            >
              Nimonspedia
            </h1>
          </div>
        </div>

        {/* Login Container */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-10 items-center min-h-[calc(100vh-120px)] sm:min-h-[calc(100vh-80px)]">
          {/* Left Side - Illustration */}
          <aside className="hidden lg:flex flex-col gap-6 md:gap-10 p-4 md:p-10">
            <div className="text-center">
              <img
                src="/images/ado.jpeg"
                alt="Ilustrasi Admin Login - Selamat Datang di Nimonspedia Admin Dashboard"
                width="400"
                height="400"
                loading="eager"
                className="w-full max-w-[280px] md:max-w-[400px] h-auto mx-auto mb-6 md:mb-8 rounded-xl object-cover"
              />
              <h2
                className="text-xl md:text-[1.75rem] text-[#333] mb-2 md:mb-3 font-bold"
                style={{ fontFamily: "var(--font-primary)" }}
              >
                Selamat Datang Admin!
              </h2>
              <p
                className="text-base md:text-lg text-[#666] leading-relaxed"
                style={{ fontFamily: "var(--font-secondary)" }}
              >
                Kelola pengguna dan fitur Nimonspedia dengan mudah
              </p>
            </div>
          </aside>

          {/* Right Side - Form Container */}
          <section
            className="bg-white rounded-xl sm:rounded-2xl shadow-[0_4px_16px_rgba(0,0,0,0.08),0_1px_4px_rgba(0,0,0,0.04)] sm:shadow-[0_8px_36px_rgba(0,0,0,0.10),0_2px_8px_rgba(0,0,0,0.04)] overflow-hidden"
            role="region"
            aria-label="Form Login Admin"
          >
            <div className="p-6 sm:p-8 md:p-10 lg:p-12">
              {/* Header */}
              <header className="mb-6 md:mb-8">
                <h2
                  className="text-xl sm:text-2xl md:text-[1.875rem] text-[#333] mb-2 font-bold"
                  style={{ fontFamily: "var(--font-primary)" }}
                >
                  Masuk
                </h2>
                <p
                  className="text-sm sm:text-[0.9375rem] text-[#666]"
                  style={{ fontFamily: "var(--font-secondary)" }}
                >
                  Masuk ke Admin Dashboard Nimonspedia
                </p>
              </header>

              {/* Form */}
              <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-6" noValidate>
                {/* Email Field */}
                <div className="mb-4 sm:mb-6">
                  <label
                    htmlFor="email"
                    className="block text-sm font-semibold text-[#333] mb-2"
                    style={{ fontFamily: "var(--font-secondary)" }}
                  >
                    Email <span className="text-red-500" aria-label="required">*</span>
                  </label>
                  <input
                    type="email"
                    id="email"
                    name="email"
                    value={formData.email}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    placeholder="Contoh: admin@nimonspedia.com"
                    autoComplete="email"
                    maxLength="255"
                    required
                    aria-required="true"
                    aria-invalid={errors.email ? "true" : "false"}
                    aria-describedby={errors.email ? "email-error" : undefined}
                    className={`w-full px-3 sm:px-4 py-2.5 sm:py-3 border-2 rounded-lg text-sm sm:text-[0.9375rem] transition-all bg-[#fafafa] ${
                      errors.email
                        ? 'border-[#e74c3c] bg-[#fff5f5]'
                        : formData.email && !errors.email
                        ? 'border-[#42b549] bg-[#f4fff6]'
                        : 'border-[#e0e0e0] focus:border-[#42b549] focus:bg-white focus:shadow-[0_0_0_4px_rgba(66,181,73,0.1)] focus:outline-none'
                    }`}
                  />
                  {errors.email && (
                    <p id="email-error" className="mt-1.5 text-xs sm:text-[0.8125rem] text-[#dc2626] font-medium" role="alert">
                      {errors.email}
                    </p>
                  )}
                  {formData.email && !errors.email && (
                    <p className="mt-1.5 text-xs sm:text-[0.8125rem] text-[#42b549] font-medium" aria-live="polite">
                      ✓ Email valid
                    </p>
                  )}
                </div>

                {/* Password Field */}
                <div className="mb-4 sm:mb-6">
                  <label
                    htmlFor="password"
                    className="block text-sm font-semibold text-[#333] mb-2"
                    style={{ fontFamily: "var(--font-secondary)" }}
                  >
                    Kata Sandi <span className="text-red-500" aria-label="required">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      id="password"
                      name="password"
                      value={formData.password}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      placeholder="Minimal 8 karakter"
                      autoComplete="current-password"
                      maxLength="255"
                      required
                      aria-required="true"
                      aria-invalid={errors.password ? "true" : "false"}
                      aria-describedby={errors.password ? "password-error" : "password-hint"}
                      className={`w-full px-3 sm:px-4 py-2.5 sm:py-3 pr-10 sm:pr-12 border-2 rounded-lg text-sm sm:text-[0.9375rem] transition-all bg-[#fafafa] ${
                        errors.password
                          ? 'border-[#e74c3c] bg-[#fff5f5]'
                          : formData.password && !errors.password
                          ? 'border-[#42b549] bg-[#f4fff6]'
                          : 'border-[#e0e0e0] focus:border-[#42b549] focus:bg-white focus:shadow-[0_0_0_4px_rgba(66,181,73,0.1)] focus:outline-none'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                      className="absolute right-2 sm:right-3 top-1/2 -translate-y-1/2 text-[#666] hover:text-[#42b549] hover:bg-[#f0f0f0] p-1.5 rounded transition-all"
                      tabIndex="-1"
                    >
                      {showPassword ? (
                        <svg className="w-4 h-4 sm:w-5 sm:h-5" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
                          <path d="M10 4c5 0 8.27 3.11 9 6-0.18 0.71-0.55 1.58-1.09 2.5l-1.42-1.42C16.82 10.42 17 9.75 17 10c-0.73 2.89-4 6-9 6-1.35 0-2.62-0.26-3.77-0.72l-1.48-1.48C3.5 12.62 4 11.35 4 10c0.73-2.89 4-6 9-6m0 10c0.37 0 0.72-0.07 1.05-0.18l-1.42-1.42c-0.88 0.22-1.77-0.22-2.12-1.05l-1.42-1.42C5.93 9.28 6 9.63 6 10c0 2.21 1.79 4 4 4M2 1.27l2.28 2.28C3.08 4.42 2.12 5.64 1 10c0.73 2.89 4 6 9 6 1.55 0 3.03-0.3 4.38-0.84l0.42 0.42L17.73 19 19 17.73 3.27 2 2 1.27z"/>
                        </svg>
                      ) : (
                        <svg className="w-4 h-4 sm:w-5 sm:h-5" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
                          <path d="M10 4C5 4 1.73 7.11 1 10c.73 2.89 4 6 9 6s8.27-3.11 9-6c-.73-2.89-4-6-9-6zm0 10c-2.21 0-4-1.79-4-4s1.79-4 4-4 4 1.79 4 4-1.79 4-4 4zm0-6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/>
                        </svg>
                      )}
                    </button>
                  </div>
                  <p id="password-hint" className="mt-1 text-xs text-[#666]" style={{ fontFamily: "var(--font-secondary)" }}>
                    Harus mengandung huruf besar, kecil, angka, dan simbol
                  </p>
                  {errors.password && (
                    <p id="password-error" className="mt-1.5 text-xs sm:text-[0.8125rem] text-[#dc2626] font-medium" role="alert">
                      {errors.password}
                    </p>
                  )}
                  {formData.password && !errors.password && (
                    <p className="mt-1.5 text-xs sm:text-[0.8125rem] text-[#42b549] font-medium" aria-live="polite">
                      ✓ Password valid
                    </p>
                  )}
                </div>

                {/* Submit Button */}
                <button
                  type="submit"
                  disabled={isLoading}
                  aria-busy={isLoading}
                  className={`w-full py-3 sm:py-3.5 px-4 sm:px-6 rounded-[10px] text-sm sm:text-base font-semibold text-white transition-all flex items-center justify-center gap-2 mt-2 ${
                    isLoading
                      ? 'bg-[#d0d0d0] cursor-not-allowed opacity-60'
                      : 'bg-[#42b549] hover:bg-[#359c3d] shadow-[0_4px_12px_rgba(66,181,73,0.25)] hover:shadow-[0_6px_20px_rgba(66,181,73,0.4)] hover:-translate-y-0.5 active:translate-y-0 focus:outline-none focus:ring-2 focus:ring-[#42b549] focus:ring-offset-2'
                  }`}
                  style={{ fontFamily: "var(--font-secondary)" }}
                >
                  {isLoading && (
                    <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" aria-hidden="true">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                  )}
                  <span>{isLoading ? 'Memproses...' : 'Masuk'}</span>
                </button>
              </form>

              {/* Footer */}
              <footer className="mt-4 sm:mt-6 pt-4 sm:pt-6 border-t border-[#e8e8e8] text-center">
                <p className="text-xs sm:text-sm text-[#666]" style={{ fontFamily: "var(--font-secondary)" }}>
                  Belum punya akun?{' '}
                  <a
                    href="/register"
                    className="text-[#42b549] no-underline font-semibold transition-colors hover:text-[#359c3d] hover:underline focus:outline-none focus:ring-2 focus:ring-[#42b549] focus:ring-offset-2 rounded"
                  >
                    Daftar Di Sini
                  </a>
                </p>
              </footer>
            </div>
          </section>
        </div>
      </div>

      {/* Site Footer */}
      <footer className="text-center py-4 sm:py-5 text-xs sm:text-sm text-[#666] mt-6 sm:mt-8" style={{ fontFamily: "var(--font-secondary)" }}>
        © 2025, Nimonspedia LLC. All rights reserved.
      </footer>

      {/* Toast Notification */}
      {toast.show && (
        <div
          className="fixed top-4 right-4 left-4 sm:left-auto z-50 animate-slide-in"
          role="alert"
          aria-live="assertive"
          aria-atomic="true"
        >
          <div
            className={`px-4 sm:px-6 py-3 sm:py-4 rounded-lg shadow-lg ${
              toast.type === 'success' ? 'bg-[#42b549]' : 'bg-[#e74c3c]'
            } text-white max-w-md mx-auto sm:mx-0 flex items-start gap-3`}
            style={{ fontFamily: "var(--font-secondary)" }}
          >
            {toast.type === 'success' ? (
              <svg className="w-5 h-5 flex-shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
              </svg>
            ) : (
              <svg className="w-5 h-5 flex-shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
              </svg>
            )}
            <span className="text-sm sm:text-base">{toast.message}</span>
          </div>
        </div>
      )}
    </main>
  );
};

export default AdminLogin;
