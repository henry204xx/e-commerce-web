const Auth = (function() {
    'use strict';

    /**
     * Clear session data from client side
     */
    function clearSession() {
        // Clear any session-related data from localStorage/sessionStorage
        try {
            localStorage.removeItem('user');
            sessionStorage.clear();
        } catch (e) {
            console.error('Failed to clear session storage:', e);
        }
    }

    /**
     * Check if user is logged in by making a request to check session
     */
    function checkSession() {
        return AjaxUtils.get('/api/auth/check', {
            credentials: true
        }).then(function(response) {
            return response.data;
        }).catch(function(error) {
            if (error.status === 401) {
                clearSession();
                return null;
            }
            throw error;
        });
    }

    /**
     * Redirect to login page with optional message
     */
    function redirectToLogin(message) {
        if (message) {
            sessionStorage.setItem('login_message', message);
        }
        window.location.href = '/login';
    }

    return {
        clearSession: clearSession,
        checkSession: checkSession,
        redirectToLogin: redirectToLogin
    };
})();
