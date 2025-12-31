<?php

class CheckoutFeatureFlagMiddleware extends Middleware {
    public function handle() {
        if (!isset($_SESSION['user_id'])) {
            Response::error('Unauthorized. Please login first.', 401);
            return false;
        }
        
        $userId = $_SESSION['user_id'];
        
        $isEnabled = FeatureFlag::isEnabled($userId, 'checkout_enabled');
        
        if (!$isEnabled) {
            $reason = FeatureFlag::getDisabledReason($userId, 'checkout_enabled');
            
            $message = "Fitur Checkout saat ini tidak tersedia.";
            
            if ($reason) {
                $message .= " Alasan: {$reason}";
            }
            
            Response::error($message, 403, [
                'feature' => 'checkout_enabled',
                'reason' => $reason
            ]);
            
            return false;
        }
        
        return true;
    }
}
?>
