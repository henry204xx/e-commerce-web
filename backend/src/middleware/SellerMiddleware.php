<?php
class SellerMiddleware extends Middleware {
    public function handle() {
        if (!isset($_SESSION['user_id'])) {
            Response::error('Unauthorized', 401);
            return false;
        }

        if (!isset($_SESSION['role']) || $_SESSION['role'] !== 'SELLER') {
            Response::error('Forbidden', 403);
            return false;
        }

        return true;
    }
}
?>
