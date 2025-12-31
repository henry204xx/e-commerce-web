<?php
class AuthMiddleware extends Middleware {
    public function handle() {
        // Check if session exists and is still valid
        if (!SessionManager::isValid()) {
            Response::error('Session expired. Please login again.', 401, [
                'reason' => 'session_expired'
            ]);
            return false;
        }
        return true;
    }
}
?>