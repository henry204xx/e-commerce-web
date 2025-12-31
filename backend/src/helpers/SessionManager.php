<?php
class SessionManager {
    // Session timeout in seconds (30 minutes)
    private static $timeout = 1800;

    // Maximum session lifetime in seconds (24 hours)
    private static $maxLifetime = 86400;

    /**
     * Initialize session with timeout settings
     */
    public static function init() {
        if (session_status() !== PHP_SESSION_ACTIVE) {
            $sessionName = $_ENV['SESSION_COOKIE_NAME'] ?? 'NIMONSPEDIA_SESSION';
            session_name($sessionName);
            session_start();
        }

        // Set initial timestamps if not exists
        if (!isset($_SESSION['created_at'])) {
            $_SESSION['created_at'] = time();
        }

        if (!isset($_SESSION['last_activity'])) {
            $_SESSION['last_activity'] = time();
        }
    }

    /**
     * Check if session is valid (not expired)
     * @return bool
     */
    public static function isValid() {
        if (!isset($_SESSION['user_id'])) {
            return false;
        }

        $currentTime = time();

        // Check if session has been created too long ago (max lifetime)
        if (isset($_SESSION['created_at'])) {
            $sessionAge = $currentTime - $_SESSION['created_at'];
            if ($sessionAge > self::$maxLifetime) {
                error_log("Session expired: max lifetime exceeded for user " . ($_SESSION['user_id'] ?? 'unknown'));
                self::destroy();
                return false;
            }
        }

        // Check if user has been inactive too long (idle timeout)
        if (isset($_SESSION['last_activity'])) {
            $inactiveTime = $currentTime - $_SESSION['last_activity'];
            if ($inactiveTime > self::$timeout) {
                error_log("Session expired: idle timeout for user " . ($_SESSION['user_id'] ?? 'unknown'));
                self::destroy();
                return false;
            }
        }

        // Update last activity timestamp
        self::updateActivity();

        return true;
    }

    /**
     * Update last activity timestamp
     */
    public static function updateActivity() {
        $_SESSION['last_activity'] = time();
    }

    /**
     * Destroy session and clear all data
     */
    public static function destroy() {
        $_SESSION = array();

        // Delete session cookie
        if (isset($_COOKIE[session_name()])) {
            $params = session_get_cookie_params();
            setcookie(
                session_name(),
                '',
                time() - 42000,
                $params['path'],
                $params['domain'],
                $params['secure'],
                $params['httponly']
            );
        }

        session_destroy();
    }

    /**
     * Regenerate session ID (for security after login)
     */
    public static function regenerate() {
        if (session_status() === PHP_SESSION_ACTIVE) {
            session_regenerate_id(true);
            $_SESSION['created_at'] = time();
            $_SESSION['last_activity'] = time();
        }
    }

    /**
     * Set custom timeout (in seconds)
     */
    public static function setTimeout($seconds) {
        self::$timeout = $seconds;
    }

    /**
     * Set custom max lifetime (in seconds)
     */
    public static function setMaxLifetime($seconds) {
        self::$maxLifetime = $seconds;
    }

    /**
     * Get remaining time before timeout (in seconds)
     * @return int
     */
    public static function getTimeRemaining() {
        if (!isset($_SESSION['last_activity'])) {
            return 0;
        }

        $elapsed = time() - $_SESSION['last_activity'];
        $remaining = self::$timeout - $elapsed;

        return max(0, $remaining);
    }

    /**
     * Check if session is about to expire (within 5 minutes)
     * @return bool
     */
    public static function isAboutToExpire() {
        return self::getTimeRemaining() <= 300; // 5 minutes
    }
}
?>
