<?php
class BuyerMiddleware extends Middleware {
    public function handle() {
        if (!isset($_SESSION['user_id'])) {
            Response::error('Unauthorized. Please login first.', 401);
            return false;
        }

        if (!isset($_SESSION['role']) || $_SESSION['role'] !== 'BUYER') {
            Response::error('Forbidden. This endpoint is for buyers only.', 403);
            return false;
        }

        return true;
    }
}
?>
