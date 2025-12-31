<?php
class SellerOrderController extends Controller {
    private $storeModel;
    private $orderModel;

    public function __construct() {
        $this->storeModel = new SellerStore();
        $this->orderModel = new Order();
    }

    private function resolveStore() {
        $userId = $_SESSION['user_id'] ?? null;
        if (!$userId) {
            Response::error('Unauthorized', 401);
            return null;
        }
        $store = $this->storeModel->findByUserId($userId);
        if (!$store) {
            Response::error('Store tidak ditemukan', 404);
            return null;
        }
        return $store;
    }

    public function index() {
        $store = $this->resolveStore();
        if (!$store) return;

        $filters = [
            'status' => $_GET['status'] ?? 'all',
            'search' => $_GET['search'] ?? '',
            'page' => $_GET['page'] ?? 1,
            'per_page' => $_GET['per_page'] ?? 10
        ];
        $result = $this->orderModel->getOrdersByStore($store['store_id'], $filters);
        Response::success('Orders diambil', $result);
    }

    public function show($orderId) {
        $store = $this->resolveStore();
        if (!$store) return;

        $order = $this->orderModel->getOrderDetails($store['store_id'], (int)$orderId);
        if (!$order) {
            Response::error('Order tidak ditemukan', 404);
            return;
        }
        $order['buyer_name'] = InputSanitizer::sanitizeText($order['buyer_name']);
        foreach ($order['items'] as &$item) {
            $item['product_name'] = InputSanitizer::sanitizeText($item['product_name']);
        }
        Response::success('Order details diambil', $order);
    }

    public function approve($orderId) {
        $store = $this->resolveStore();
        if (!$store) return;

        try {
            $order = $this->orderModel->findOrderForUpdate($store['store_id'], (int)$orderId);
            if (!$order) {
                Response::error('Order tidak ditemukan', 404);
                return;
            }

            if ($order['status'] !== 'waiting_approval') {
                Response::error('Order tidak bisa di-approved', 409);
                return;
            }

            // Update order status dengan transaction support
            $result = $this->orderModel->updateOrderStatus((int)$orderId, 'approved', null, $order['buyer_id']);

            if ($result) {
                error_log("Order #{$orderId} successfully approved by store #{$store['store_id']}");
                Response::success('Order approved');
            } else {
                error_log("Failed to approve order #{$orderId} for store #{$store['store_id']}");
                Response::error('Gagal approve order', 500);
            }
        } catch (Exception $e) {
            error_log("Exception in approve order #{$orderId}: " . $e->getMessage());
            Response::error('Terjadi kesalahan saat approve order', 500);
        }
    }

    /**
     * (POST) Menolak order.
     */
    public function reject($orderId) {
        $store = $this->resolveStore();
        if (!$store) return;

        try {
            $data = json_decode(file_get_contents('php://input'), true);
            $reason = $data['reason'] ?? '';

            if (empty($reason)) {
                Response::error('Alasan penolakan wajib diisi', 422);
                return;
            }

            $order = $this->orderModel->findOrderForUpdate($store['store_id'], (int)$orderId);
            if (!$order) {
                Response::error('Order tidak ditemukan', 404);
                return;
            }

            if ($order['status'] !== 'waiting_approval') {
                Response::error('Order tidak bisa di-rejected', 409);
                return;
            }

            // Reject order dengan refund otomatis
            $success = $this->orderModel->rejectOrder(
                (int)$orderId,
                $order['buyer_id'],
                $order['total_price'],
                InputSanitizer::sanitizeText($reason)
            );

            if ($success) {
                error_log("Order #{$orderId} successfully rejected by store #{$store['store_id']}. Refunded {$order['total_price']} to buyer #{$order['buyer_id']}");
                Response::success('Order rejected');
            } else {
                error_log("Failed to reject order #{$orderId} for store #{$store['store_id']}");
                Response::error('Gagal reject order', 500);
            }
        } catch (Exception $e) {
            error_log("Exception in reject order #{$orderId}: " . $e->getMessage());
            Response::error('Terjadi kesalahan saat reject order', 500);
        }
    }

    public function ship($orderId) {
        $store = $this->resolveStore();
        if (!$store) return;

        try {
            $data = json_decode(file_get_contents('php://input'), true);
            $deliveryTime = $data['delivery_time'] ?? ''; // Format: YYYY-MM-DD HH:MM:SS

            if (empty($deliveryTime) || !strtotime($deliveryTime)) {
                Response::error('Waktu pengiriman tidak valid', 422);
                return;
            }

            $order = $this->orderModel->findOrderForUpdate($store['store_id'], (int)$orderId);
            if (!$order) {
                Response::error('Order tidak ditemukan', 404);
                return;
            }

            if ($order['status'] !== 'approved') {
                Response::error('Order tidak dalam status approved', 409);
                return;
            }

            $timezone = new DateTimeZone('Asia/Jakarta');
            $date = DateTime::createFromFormat('Y-m-d\TH:i', $deliveryTime, $timezone);
            if (!$date) {
                $date = DateTime::createFromFormat('Y-m-d\TH:i:s', $deliveryTime, $timezone);
            }
            if (!$date) {
                Response::error('Format waktu pengiriman tidak valid', 422);
                return;
            }
            $formattedDeliveryTime = $date->format('Y-m-d H:i:s');

            if ($date <= new DateTime('now', $timezone)) {
                Response::error('Estimasi tiba harus lebih besar dari waktu saat ini', 422);
                return;
            }

            // Update order status dengan transaction support
            $result = $this->orderModel->updateOrderStatus((int)$orderId, 'on_delivery', $formattedDeliveryTime, $order['buyer_id']);

            if ($result) {
                error_log("Order #{$orderId} successfully shipped by store #{$store['store_id']} with delivery time: {$deliveryTime}");
                Response::success('Status order update ke on_delivery');
            } else {
                error_log("Failed to ship order #{$orderId} for store #{$store['store_id']}");
                Response::error('Gagal melakukan ship order', 500);
            }
        } catch (Exception $e) {
            error_log("Exception in ship order #{$orderId}: " . $e->getMessage());
            Response::error('Terjadi kesalahan saat ship order', 500);
        }
    }
}
?>
