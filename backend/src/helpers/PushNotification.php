<?php
class PushNotification {

    private const NODE_BACKEND_URL = 'http://backend-node:3111';

    
    public static function sendOrderNotification($userId, $orderId, $status) {
        try {
            $url = self::NODE_BACKEND_URL . '/api/push-internal/send-order';
            
            $data = [
                'userId' => $userId,
                'orderId' => $orderId,
                'status' => $status
            ];

            $options = [
                'http' => [
                    'header'  => "Content-Type: application/json\r\n",
                    'method'  => 'POST',
                    'content' => json_encode($data),
                    'timeout' => 5,
                    'ignore_errors' => true
                ]
            ];

            $context = stream_context_create($options);
            $result = @file_get_contents($url, false, $context);

            if ($result === false) {
                error_log("[PushNotification] Failed to send order notification to user {$userId} for order {$orderId}: Connection failed");
                return false;
            }

            $response = json_decode($result, true);
            
            if (isset($response['success']) && $response['success']) {
                error_log("[PushNotification] Successfully sent order notification to user {$userId} for order {$orderId}, status: {$status}");
                return true;
            } else {
                error_log("[PushNotification] Failed to send order notification: " . ($response['message'] ?? 'Unknown error'));
                return false;
            }
        } catch (Exception $e) {
            error_log("[PushNotification] Exception sending order notification: " . $e->getMessage());
            return false;
        }
    }
}
?>
