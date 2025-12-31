<?php
class GuestMiddleware extends Middleware {
    public function handle() {
        if (isset($_SESSION['user_id'])) {
            Response::error('Already authenticated', 403);
            return false;
        }
        return true;
    }
}
?>