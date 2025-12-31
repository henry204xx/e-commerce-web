<?php
class Order {
    private $db;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
    }

    public function countByStoreAndStatuses($storeId, $statuses) {
        if (empty($statuses)) {
            return 0;
        }
        $placeholders = implode(',', array_fill(0, count($statuses), '?'));
        $params = array_merge([$storeId], $statuses);
        $stmt = $this->db->prepare("SELECT COUNT(*) AS total FROM orders WHERE store_id = ? AND status IN ($placeholders)");
        $stmt->execute($params);
        $row = $stmt->fetch();
        return (int)$row['total'];
    }

    public function sumCompletedRevenue($storeId) {
        $stmt = $this->db->prepare("SELECT COALESCE(SUM(total_price), 0) AS total FROM orders WHERE store_id = ? AND status = 'received'");
        $stmt->execute([$storeId]);
        $row = $stmt->fetch();
        return (int)$row['total'];
    }

    public function getOrdersByStore($storeId, $filters) {
        $status = $filters['status'] ?? 'all';
        $search = $filters['search'] ?? '';
        $page = max(1, (int)($filters['page'] ?? 1));
        $perPage = max(1, min(50, (int)($filters['per_page'] ?? 10)));
        $offset = ($page - 1) * $perPage;
        $conditions = ["o.store_id = :storeId"];
        $params = ['storeId' => $storeId];

        if ($status !== 'all') {
            $conditions[] = "o.status = :status";
            $params['status'] = $status;
        }

        if ($search !== '') {
            if (is_numeric($search)) {
                $conditions[] = "o.order_id = :searchOrderId";
                $params['searchOrderId'] = (int)$search;
            } else {
                $conditions[] = "LOWER(u.name) LIKE :searchName";
                $params['searchName'] = '%' . strtolower($search) . '%';
            }
        }

        $whereClause = implode(' AND ', $conditions);
        // Hitung total
        $countSql = "SELECT COUNT(o.order_id) AS total 
                     FROM orders o
                     JOIN users u ON o.buyer_id = u.user_id
                     WHERE $whereClause";
        $stmt = $this->db->prepare($countSql);
        $this->bindParams($stmt, $params);
        $stmt->execute();
        $total = (int)$stmt->fetch()['total'];

        $sql = "
            SELECT 
                o.order_id, o.created_at, o.total_price, o.status,
                u.name AS buyer_name,
                (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.order_id) AS item_count
            FROM orders o
            JOIN users u ON o.buyer_id = u.user_id
            WHERE $whereClause
            ORDER BY o.created_at DESC
            LIMIT :limit OFFSET :offset
        ";
        
        $stmt = $this->db->prepare($sql);
        $this->bindParams($stmt, $params);
        $stmt->bindValue(':limit', $perPage, PDO::PARAM_INT);
        $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
        $stmt->execute();
        $orders = $stmt->fetchAll();

        return [
            'orders' => $orders,
            'pagination' => [
                'total' => $total,
                'page' => $page,
                'per_page' => $perPage,
                'pages' => $perPage > 0 ? (int)ceil($total / $perPage) : 0
            ]
        ];
    }

    public function getOrderDetails($storeId, $orderId) {
        $sqlOrder = "
            SELECT o.*, u.name AS buyer_name, u.email AS buyer_email
            FROM orders o
            JOIN users u ON o.buyer_id = u.user_id
            WHERE o.store_id = ? AND o.order_id = ?
        ";
        $stmtOrder = $this->db->prepare($sqlOrder);
        $stmtOrder->execute([$storeId, $orderId]);
        $order = $stmtOrder->fetch();

        if (!$order) {
            return null;
        }
        $sqlItems = "
            SELECT oi.*, p.product_name, p.main_image_path
            FROM order_items oi
            JOIN products p ON oi.product_id = p.product_id
            WHERE oi.order_id = ?
        ";
        $stmtItems = $this->db->prepare($sqlItems);
        $stmtItems->execute([$orderId]);
        $order['items'] = $stmtItems->fetchAll();
        return $order;
    }

    public function findOrderForUpdate($storeId, $orderId) {
        $stmt = $this->db->prepare("
            SELECT * FROM orders 
            WHERE store_id = ? AND order_id = ?
        ");
        $stmt->execute([$storeId, $orderId]);
        return $stmt->fetch();
    }

    public function updateOrderStatus($orderId, $newStatus, $deliveryTime = null, $buyerId = null) {
        try {
            error_log("updateOrderStatus called: orderId={$orderId}, newStatus={$newStatus}");

            $this->db->beginTransaction();
            error_log("Transaction started for order {$orderId}");

            if ($newStatus === 'approved') {
                // Validate current status before updating
                $sql = "UPDATE orders SET status = 'approved', confirmed_at = CURRENT_TIMESTAMP WHERE order_id = ? AND status = 'waiting_approval'";
                $stmt = $this->db->prepare($sql);
                $result = $stmt->execute([$orderId]);

                $rowCount = $stmt->rowCount();
                error_log("UPDATE executed: result={$result}, rowCount={$rowCount}");

                if (!$result || $rowCount === 0) {
                    throw new Exception("Failed to update order status to approved - no rows affected or order not in waiting_approval status");
                }

                $this->db->commit();
                error_log("Transaction committed successfully for order {$orderId}");
                
                // Send push notification
                if ($buyerId) {
                    PushNotification::sendOrderNotification($buyerId, $orderId, 'approved');
                }
                
                return true;
            }

            if ($newStatus === 'on_delivery' && $deliveryTime) {
                // Validate current status before updating
                $sql = "UPDATE orders SET status = 'on_delivery', delivery_time = ? WHERE order_id = ? AND status = 'approved'";
                $stmt = $this->db->prepare($sql);
                $result = $stmt->execute([$deliveryTime, $orderId]);

                $rowCount = $stmt->rowCount();
                error_log("UPDATE executed: result={$result}, rowCount={$rowCount}");

                if (!$result || $rowCount === 0) {
                    throw new Exception("Failed to update order status to on_delivery - no rows affected or order not in approved status");
                }

                $this->db->commit();
                error_log("Transaction committed successfully for order {$orderId}");
                
                // Send push notification
                if ($buyerId) {
                    PushNotification::sendOrderNotification($buyerId, $orderId, 'on_delivery');
                }
                
                return true;
            }

            // Invalid status or missing parameters
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            error_log("updateOrderStatus failed: invalid status or parameters");
            return false;
        } catch (Exception $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
                error_log("Transaction rolled back for order {$orderId}");
            }
            error_log("Failed to update order status: " . $e->getMessage());
            return false;
        }
    }

    public function rejectOrder($orderId, $buyerId, $totalPrice, $reason) {
        $productModel = new Product();
        try {
            error_log("rejectOrder called: orderId={$orderId}, buyerId={$buyerId}, totalPrice={$totalPrice}");

            $this->db->beginTransaction();
            error_log("Transaction started for reject order {$orderId}");

            // Update order status to rejected
            $sqlOrder = "UPDATE orders SET status = 'rejected', confirmed_at = CURRENT_TIMESTAMP, reject_reason = ? WHERE order_id = ?";
            $stmtOrder = $this->db->prepare($sqlOrder);
            $stmtOrder->execute([$reason, $orderId]);

            $orderRowCount = $stmtOrder->rowCount();
            error_log("Order status updated: rowCount={$orderRowCount}");

            if ($orderRowCount === 0) {
                throw new Exception("No order found with ID {$orderId}");
            }

            // Mengembalikan stok - MENGGUNAKAN KONEKSI DATABASE YANG SAMA
            $sqlItems = "SELECT product_id, quantity FROM order_items WHERE order_id = ?";
            $stmtItems = $this->db->prepare($sqlItems);
            $stmtItems->execute([$orderId]);
            $items = $stmtItems->fetchAll();

            error_log("Found " . count($items) . " items to return stock");

            foreach ($items as $item) {
                // Pass database connection untuk memastikan dalam transaction yang sama
                $stockReturned = $productModel->returnStock($item['product_id'], $item['quantity'], $this->db);
                error_log("Stock returned for product {$item['product_id']}: quantity={$item['quantity']}, result={$stockReturned}");
            }

            // Mengembalikan uang ke buyer
            $sqlUser = "UPDATE users SET balance = balance + ? WHERE user_id = ?";
            $stmtUser = $this->db->prepare($sqlUser);
            $stmtUser->execute([$totalPrice, $buyerId]);

            $userRowCount = $stmtUser->rowCount();
            error_log("Balance refunded: buyerId={$buyerId}, amount={$totalPrice}, rowCount={$userRowCount}");

            if ($userRowCount === 0) {
                throw new Exception("Failed to refund buyer {$buyerId}");
            }

            $this->db->commit();
            error_log("Transaction committed successfully for reject order {$orderId}");
            
            // Send push notification
            PushNotification::sendOrderNotification($buyerId, $orderId, 'rejected');
            
            return true;
        } catch (Exception $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
                error_log("Transaction rolled back for reject order {$orderId}");
            }
            error_log("Gagal me-reject order: " . $e->getMessage());
            return false;
        }
    }

    public function completeDueDeliveries($storeId = null, $buyerId = null) {
        if ($storeId === null && $buyerId === null) {
            return 0;
        }

        try {
            $this->db->beginTransaction();

            $conditions = [
                "status = 'on_delivery'",
                "delivery_time IS NOT NULL",
                "delivery_time <= (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')"
            ];
            $params = [];

            if ($storeId !== null) {
                $conditions[] = "store_id = ?";
                $params[] = $storeId;
            }

            if ($buyerId !== null) {
                $conditions[] = "buyer_id = ?";
                $params[] = $buyerId;
            }

            $whereClause = implode(' AND ', $conditions);
            $selectSql = "SELECT order_id, store_id, total_price FROM orders WHERE {$whereClause} FOR UPDATE";
            $selectStmt = $this->db->prepare($selectSql);
            $selectStmt->execute($params);
            $orders = $selectStmt->fetchAll();

            if (empty($orders)) {
                $this->db->commit();
                return 0;
            }

            $updateOrderStmt = $this->db->prepare("
                UPDATE orders
                SET status = 'received',
                    received_at = CURRENT_TIMESTAMP
                WHERE order_id = ? AND status = 'on_delivery'
            ");

            $updateStoreStmt = $this->db->prepare("
                UPDATE stores
                SET balance = balance + ?, updated_at = CURRENT_TIMESTAMP
                WHERE store_id = ?
            ");

            $completed = 0;
            foreach ($orders as $order) {
                $updateOrderStmt->execute([$order['order_id']]);
                if ($updateOrderStmt->rowCount() > 0) {
                    $updateStoreStmt->execute([$order['total_price'], $order['store_id']]);
                    $completed++;
                }
            }

            $this->db->commit();
            error_log("Auto-completed {$completed} deliveries" . ($storeId !== null ? " for store {$storeId}" : '') . ($buyerId !== null ? " for buyer {$buyerId}" : ''));
            return $completed;
        } catch (Exception $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            error_log("Failed to auto-complete deliveries: " . $e->getMessage());
            return 0;
        }
    }

    public function getPerformanceSummary($storeId, $filters = []) {
        $statuses = $filters['statuses'] ?? ['received'];
        $dateFrom = $filters['date_from'] ?? null;
        $dateTo = $filters['date_to'] ?? null;
        $useDateType = $filters['date_type'] ?? 'received';

        $params = [
            ':storeId' => $storeId
        ];

        $statusCondition = '';
        if (!empty($statuses)) {
            $statusPlaceholders = [];
            foreach ($statuses as $index => $status) {
                $placeholder = ':status' . $index;
                $statusPlaceholders[] = $placeholder;
                $params[$placeholder] = $status;
            }
            $statusCondition .= ' AND o.status IN (' . implode(', ', $statusPlaceholders) . ')';
        }

        // Use received_at for date filtering when status is 'received'
        $dateColumn = (in_array('received', $statuses) && $useDateType === 'received') ? 'o.received_at' : 'o.created_at';

        if ($dateFrom) {
            $params[':dateFrom'] = $dateFrom;
            $statusCondition .= " AND {$dateColumn} >= :dateFrom";
        }

        if ($dateTo) {
            $params[':dateTo'] = $dateTo;
            $statusCondition .= " AND {$dateColumn} <= :dateTo";
        }

        // Use received_at for last order date when filtering by received status
        $lastOrderColumn = (in_array('received', $statuses) && $useDateType === 'received') ? 'o.received_at' : 'o.created_at';

        $sql = "
            SELECT
                p.product_id,
                p.product_name,
                p.price,
                p.stock,
                p.status,
                COALESCE(COUNT(DISTINCT o.order_id), 0) AS total_orders,
                COALESCE(SUM(oi.quantity), 0) AS total_quantity,
                COALESCE(SUM(oi.subtotal), 0) AS total_revenue,
                MAX({$lastOrderColumn}) AS last_order_at
            FROM products p
            LEFT JOIN order_items oi ON oi.product_id = p.product_id
            LEFT JOIN orders o ON oi.order_id = o.order_id AND o.store_id = p.store_id
                $statusCondition
            WHERE p.store_id = :storeId AND p.deleted_at IS NULL
            GROUP BY p.product_id, p.product_name, p.price, p.stock, p.status
            ORDER BY total_revenue DESC, total_quantity DESC, p.product_name ASC
        ";

        $stmt = $this->db->prepare($sql);
        foreach ($params as $placeholder => $value) {
            $type = PDO::PARAM_STR;
            if (is_int($value)) {
                $type = PDO::PARAM_INT;
            }
            $stmt->bindValue($placeholder, $value, $type);
        }
        $stmt->execute();

        $results = $stmt->fetchAll(PDO::FETCH_ASSOC);

        return array_map(function ($row) {
            return [
                'product_id' => isset($row['product_id']) ? (int)$row['product_id'] : null,
                'product_name' => $row['product_name'] ?? '',
                'price' => isset($row['price']) ? (int)$row['price'] : 0,
                'stock' => isset($row['stock']) ? (int)$row['stock'] : 0,
                'status' => $row['status'] ?? '',
                'total_orders' => isset($row['total_orders']) ? (int)$row['total_orders'] : 0,
                'total_quantity' => isset($row['total_quantity']) ? (int)$row['total_quantity'] : 0,
                'total_revenue' => isset($row['total_revenue']) ? (int)$row['total_revenue'] : 0,
                'last_order_at' => $row['last_order_at']
            ];
        }, $results);
    }

    private function bindParams($stmt, $params) {
        foreach ($params as $key => $value) {
            $type = PDO::PARAM_STR;
            if (is_int($value)) {
                $type = PDO::PARAM_INT;
            }
            $stmt->bindValue(':' . $key, $value, $type);
        }
    }
}
?>
