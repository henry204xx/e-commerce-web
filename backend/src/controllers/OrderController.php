<?php

class OrderController extends Controller {
    private $orderModel;

    public function __construct() {
        $this->orderModel = new Order();
    }
    
    /**
     * Process checkout and create orders
     */
    public function checkout() {
        try {
            if (!isset($_SESSION['user_id'])) {
                Response::json([
                    'success' => false,
                    'message' => 'Unauthorized'
                ], 401);
                return;
            }

            $userId = $_SESSION['user_id'];

            $data = json_decode(file_get_contents('php://input'), true);
            
            // Validate input
            $errors = [];
            if (empty($data['shipping_name'])) {
                $errors['shipping_name'] = 'Nama penerima harus diisi';
            }
            if (empty($data['shipping_address'])) {
                $errors['shipping_address'] = 'Alamat pengiriman harus diisi';
            }
            
            if (!empty($errors)) {
                Response::json([
                    'success' => false,
                    'message' => 'Validasi gagal',
                    'errors' => $errors
                ], 422);
                return;
            }
            
            $shippingAddress = $data['shipping_name'] . "\n" . $data['shipping_address'];
            
            $db = Database::getConnection();
            
            // Start transaction
            $db->beginTransaction();
            
            try {
                // Get cart items grouped by store
                $query = "
                    SELECT 
                        ci.cart_item_id,
                        ci.quantity,
                        p.product_id,
                        p.product_name,
                        p.price,
                        p.stock,
                        p.deleted_at,
                        s.store_id,
                        s.store_name,
                        (ci.quantity * p.price) as subtotal
                    FROM cart_items ci
                    JOIN products p ON ci.product_id = p.product_id
                    JOIN stores s ON p.store_id = s.store_id
                    WHERE ci.buyer_id = ?
                    ORDER BY s.store_id
                ";
                
                $stmt = $db->prepare($query);
                $stmt->execute([$userId]);
                $cartItems = $stmt->fetchAll(PDO::FETCH_ASSOC);
                
                if (empty($cartItems)) {
                    throw new Exception('Keranjang belanja kosong');
                }
                
                // Group items by store
                $storeOrders = [];
                $grandTotal = 0;
                
                foreach ($cartItems as $item) {
                    // Check if product is deleted
                    if ($item['deleted_at'] !== null) {
                        throw new Exception("Produk '{$item['product_name']}' sudah tidak tersedia");
                    }
                    
                    // Check stock
                    if ($item['quantity'] > $item['stock']) {
                        throw new Exception("Stok produk '{$item['product_name']}' tidak mencukupi (tersedia: {$item['stock']})");
                    }
                    
                    $storeId = $item['store_id'];
                    
                    if (!isset($storeOrders[$storeId])) {
                        $storeOrders[$storeId] = [
                            'store_id' => $storeId,
                            'store_name' => $item['store_name'],
                            'items' => [],
                            'total' => 0
                        ];
                    }
                    
                    $storeOrders[$storeId]['items'][] = $item;
                    $storeOrders[$storeId]['total'] += $item['subtotal'];
                    $grandTotal += $item['subtotal'];
                }
                
                // Get buyer balance
                $stmt = $db->prepare("SELECT balance FROM users WHERE user_id = ?");
                $stmt->execute([$userId]);
                $buyer = $stmt->fetch(PDO::FETCH_ASSOC);
                
                if (!$buyer) {
                    throw new Exception('User tidak ditemukan');
                }
                
                // Check if balance is sufficient
                if ($buyer['balance'] < $grandTotal) {
                    throw new Exception('Saldo tidak mencukupi untuk melakukan checkout');
                }
                
                // Hold balance (deduct from buyer)
                $stmt = $db->prepare("
                    UPDATE users 
                    SET balance = balance - ?, updated_at = CURRENT_TIMESTAMP 
                    WHERE user_id = ?
                ");
                $stmt->execute([$grandTotal, $userId]);
                
                $createdOrders = [];
                
                // Create orders for each store
                foreach ($storeOrders as $storeOrder) {
                    // Create order
                    $stmt = $db->prepare("
                        INSERT INTO orders (buyer_id, store_id, total_price, shipping_address, status, created_at)
                        VALUES (?, ?, ?, ?, 'waiting_approval', CURRENT_TIMESTAMP)
                        RETURNING order_id
                    ");
                    
                    $stmt->execute([
                        $userId,
                        $storeOrder['store_id'],
                        $storeOrder['total'],
                        $shippingAddress
                    ]);
                    
                    $result = $stmt->fetch(PDO::FETCH_ASSOC);
                    $orderId = $result['order_id'];
                    
                    // Create order items and reduce stock
                    foreach ($storeOrder['items'] as $item) {
                        // Insert order item
                        $stmt = $db->prepare("
                            INSERT INTO order_items (order_id, product_id, quantity, price_at_order, subtotal)
                            VALUES (?, ?, ?, ?, ?)
                        ");
                        
                        $stmt->execute([
                            $orderId,
                            $item['product_id'],
                            $item['quantity'],
                            $item['price'],
                            $item['subtotal']
                        ]);
                        
                        // Reduce product stock
                        $stmt = $db->prepare("
                            UPDATE products 
                            SET stock = stock - ?, updated_at = CURRENT_TIMESTAMP 
                            WHERE product_id = ?
                        ");
                        $stmt->execute([$item['quantity'], $item['product_id']]);
                    }
                    
                    $createdOrders[] = [
                        'order_id' => $orderId,
                        'store_name' => $storeOrder['store_name'],
                        'total' => $storeOrder['total']
                    ];
                }
                
                // Clear cart items
                $stmt = $db->prepare("DELETE FROM cart_items WHERE buyer_id = ?");
                $stmt->execute([$userId]);
                
                // Commit transaction
                $db->commit();
                
                Response::json([
                    'success' => true,
                    'message' => 'Checkout berhasil',
                    'data' => [
                        'orders' => $createdOrders,
                        'total_orders' => count($createdOrders),
                        'grand_total' => $grandTotal
                    ]
                ]);
                
            } catch (Exception $e) {
                $db->rollBack();
                throw $e;
            }
            
        } catch (Exception $e) {
            Response::json([
                'success' => false,
                'message' => $e->getMessage()
            ], 400);
        }
    }

    /**
     * form submission for checkout 
     */
    public function checkoutForm() {
        try {
            if (!isset($_SESSION['user_id'])) {
                $frontendUrls = Config::getInstance()->get('frontend_urls');
                if (!is_array($frontendUrls) || empty($frontendUrls)) {
                    $fallback = Config::getInstance()->get('frontend_url') ?: 'http://localhost';
                    $frontendUrls = [$fallback];
                }
                $base = rtrim($frontendUrls[0], '/');
                Response::redirect($base . '/login');
            }

            $userId = $_SESSION['user_id'];

            // Read form data
            $shippingName = isset($_POST['shipping_name']) ? trim($_POST['shipping_name']) : '';
            $shippingAddressRaw = isset($_POST['shipping_address']) ? trim($_POST['shipping_address']) : '';

            // Validate
            $errors = [];
            if ($shippingName === '') {
                $errors['shipping_name'] = 'Nama penerima harus diisi';
            }
            if ($shippingAddressRaw === '') {
                $errors['shipping_address'] = 'Alamat pengiriman harus diisi';
            }

            if (!empty($errors)) {
                $frontendUrls = Config::getInstance()->get('frontend_urls');
                if (!is_array($frontendUrls) || empty($frontendUrls)) {
                    $fallback = Config::getInstance()->get('frontend_url') ?: 'http://localhost';
                    $frontendUrls = [$fallback];
                }
                $base = rtrim($frontendUrls[0], '/');
                Response::redirect($base . '/checkout?error=' . urlencode('Validasi gagal'));
            }

            $shippingAddress = $shippingName . "\n" . $shippingAddressRaw;

            $db = Database::getConnection();
            $db->beginTransaction();

            try {
                // Get cart items grouped by store
                $query = "
                    SELECT 
                        ci.cart_item_id,
                        ci.quantity,
                        p.product_id,
                        p.product_name,
                        p.price,
                        p.stock,
                        p.deleted_at,
                        s.store_id,
                        s.store_name,
                        (ci.quantity * p.price) as subtotal
                    FROM cart_items ci
                    JOIN products p ON ci.product_id = p.product_id
                    JOIN stores s ON p.store_id = s.store_id
                    WHERE ci.buyer_id = ?
                    ORDER BY s.store_id
                ";

                $stmt = $db->prepare($query);
                $stmt->execute([$userId]);
                $cartItems = $stmt->fetchAll(PDO::FETCH_ASSOC);

                if (empty($cartItems)) {
                    throw new Exception('Keranjang belanja kosong');
                }

                // Group items by store
                $storeOrders = [];
                $grandTotal = 0;

                foreach ($cartItems as $item) {
                    if ($item['deleted_at'] !== null) {
                        throw new Exception("Produk '{$item['product_name']}' sudah tidak tersedia");
                    }
                    if ($item['quantity'] > $item['stock']) {
                        throw new Exception("Stok produk '{$item['product_name']}' tidak mencukupi (tersedia: {$item['stock']})");
                    }

                    $storeId = $item['store_id'];
                    if (!isset($storeOrders[$storeId])) {
                        $storeOrders[$storeId] = [
                            'store_id' => $storeId,
                            'store_name' => $item['store_name'],
                            'items' => [],
                            'total' => 0
                        ];
                    }
                    $storeOrders[$storeId]['items'][] = $item;
                    $storeOrders[$storeId]['total'] += $item['subtotal'];
                    $grandTotal += $item['subtotal'];
                }

                // Get buyer balance
                $stmt = $db->prepare("SELECT balance FROM users WHERE user_id = ?");
                $stmt->execute([$userId]);
                $buyer = $stmt->fetch(PDO::FETCH_ASSOC);

                if (!$buyer) {
                    throw new Exception('User tidak ditemukan');
                }

                if ($buyer['balance'] < $grandTotal) {
                    throw new Exception('Saldo tidak mencukupi untuk melakukan checkout');
                }

                // Deduct buyer balance (hold)
                $stmt = $db->prepare("
                    UPDATE users 
                    SET balance = balance - ?, updated_at = CURRENT_TIMESTAMP 
                    WHERE user_id = ?
                ");
                $stmt->execute([$grandTotal, $userId]);

                $createdOrders = [];
                foreach ($storeOrders as $storeOrder) {
                    // Create order
                    $stmt = $db->prepare("
                        INSERT INTO orders (buyer_id, store_id, total_price, shipping_address, status, created_at)
                        VALUES (?, ?, ?, ?, 'waiting_approval', CURRENT_TIMESTAMP)
                        RETURNING order_id
                    ");
                    $stmt->execute([
                        $userId,
                        $storeOrder['store_id'],
                        $storeOrder['total'],
                        $shippingAddress
                    ]);
                    $result = $stmt->fetch(PDO::FETCH_ASSOC);
                    $orderId = $result['order_id'];

                    foreach ($storeOrder['items'] as $item) {
                        // Insert order item
                        $stmt = $db->prepare("
                            INSERT INTO order_items (order_id, product_id, quantity, price_at_order, subtotal)
                            VALUES (?, ?, ?, ?, ?)
                        ");
                        $stmt->execute([
                            $orderId,
                            $item['product_id'],
                            $item['quantity'],
                            $item['price'],
                            $item['subtotal']
                        ]);

                        // Reduce product stock
                        $stmt = $db->prepare("
                            UPDATE products 
                            SET stock = stock - ?, updated_at = CURRENT_TIMESTAMP 
                            WHERE product_id = ?
                        ");
                        $stmt->execute([$item['quantity'], $item['product_id']]);
                    }

                    $createdOrders[] = $orderId;
                }

                // Clear cart
                $stmt = $db->prepare("DELETE FROM cart_items WHERE buyer_id = ?");
                $stmt->execute([$userId]);

                $db->commit();

                // Redirect to order history (frontend)
                $frontendUrls = Config::getInstance()->get('frontend_urls');
                if (!is_array($frontendUrls) || empty($frontendUrls)) {
                    $fallback = Config::getInstance()->get('frontend_url') ?: 'http://localhost';
                    $frontendUrls = [$fallback];
                }
                $base = rtrim($frontendUrls[0], '/');
                Response::redirect($base . '/order-history?checkout=success');

            } catch (Exception $e) {
                $db->rollBack();
                throw $e;
            }

        } catch (Exception $e) {
            $frontendUrls = Config::getInstance()->get('frontend_urls');
            if (!is_array($frontendUrls) || empty($frontendUrls)) {
                $fallback = Config::getInstance()->get('frontend_url') ?: 'http://localhost';
                $frontendUrls = [$fallback];
            }
            $base = rtrim($frontendUrls[0], '/');
            Response::redirect($base . '/checkout?error=' . urlencode($e->getMessage()));
        }
    }
    
    /**
     * Get all orders for buyer
     */
    public function index() {
        try {
            if (!isset($_SESSION['user_id'])) {
                Response::json([
                    'success' => false,
                    'message' => 'Unauthorized'
                ], 401);
                return;
            }

            $userId = $_SESSION['user_id'];

            // Get filter and sort parameters
            $status = isset($_GET['status']) ? $_GET['status'] : 'all';
            $sortBy = isset($_GET['sort']) ? $_GET['sort'] : 'newest';
            
            // Build the WHERE clause for filtering
            $whereClause = "WHERE o.buyer_id = ?";
            $params = [$userId];
            
            if ($status !== 'all') {
                $whereClause .= " AND o.status = ?";
                $params[] = $status;
            }
            
            // Build the ORDER BY clause for sorting
            $orderClause = "ORDER BY o.created_at DESC"; // Default: newest first
            if ($sortBy === 'oldest') {
                $orderClause = "ORDER BY o.created_at ASC";
            }
            
            $query = "
                SELECT 
                    o.order_id,
                    o.total_price,
                    o.shipping_address,
                    o.status,
                    o.reject_reason,
                    o.created_at,
                    o.confirmed_at,
                    o.delivery_time,
                    o.received_at,
                    s.store_id,
                    s.store_name,
                    COUNT(oi.order_item_id) as item_count
                FROM orders o
                JOIN stores s ON o.store_id = s.store_id
                LEFT JOIN order_items oi ON o.order_id = oi.order_id
                $whereClause
                GROUP BY o.order_id, s.store_id, s.store_name
                $orderClause
            ";
            
            $stmt = Database::getConnection()->prepare($query);
            $stmt->execute($params);
            $orders = $stmt->fetchAll(PDO::FETCH_ASSOC);
            
            $db = Database::getConnection();
            foreach ($orders as &$order) {
                // Get product items with thumbnails
                $itemQuery = "
                    SELECT 
                        p.product_id,
                        p.product_name,
                        p.main_image_path,
                        oi.quantity,
                        oi.price_at_order
                    FROM order_items oi
                    JOIN products p ON oi.product_id = p.product_id
                    WHERE oi.order_id = ?
                    LIMIT 3
                ";
                
                $itemStmt = $db->prepare($itemQuery);
                $itemStmt->execute([$order['order_id']]);
                $order['products'] = $itemStmt->fetchAll(PDO::FETCH_ASSOC);
                
                // Check if confirmation is needed (on_delivery and past delivery_time)
                $order['needs_confirmation'] = false;
                if ($order['status'] === 'on_delivery' && $order['delivery_time']) {
                    $deliveryTime = new DateTime($order['delivery_time']);
                    $now = new DateTime();
                    if ($now >= $deliveryTime) {
                        $order['needs_confirmation'] = true;
                    }
                }
            }
            
            Response::json([
                'success' => true,
                'data' => [
                    'orders' => $orders
                ]
            ]);
            
        } catch (Exception $e) {
            Response::json([
                'success' => false,
                'message' => 'Failed to fetch orders'
            ], 500);
        }
    }
    
    /**
     * Get order details
     */
    public function show($id) {
        try {
            if (!isset($_SESSION['user_id'])) {
                Response::json([
                    'success' => false,
                    'message' => 'Unauthorized'
                ], 401);
                return;
            }

            $userId = $_SESSION['user_id'];
            
            // Get order
            $query = "
                SELECT 
                    o.order_id,
                    o.total_price,
                    o.shipping_address,
                    o.status,
                    o.reject_reason,
                    o.created_at,
                    o.confirmed_at,
                    o.delivery_time,
                    o.received_at,
                    s.store_id,
                    s.store_name,
                    s.store_description
                FROM orders o
                JOIN stores s ON o.store_id = s.store_id
                WHERE o.order_id = ? AND o.buyer_id = ?
            ";
            
            $stmt = Database::getConnection()->prepare($query);
            $stmt->execute([$id, $userId]);
            $order = $stmt->fetch(PDO::FETCH_ASSOC);
            
            if (!$order) {
                Response::json([
                    'success' => false,
                    'message' => 'Order not found'
                ], 404);
                return;
            }
            
            // Get order items
            $query = "
                SELECT 
                    oi.order_item_id,
                    oi.quantity,
                    oi.price_at_order,
                    oi.subtotal,
                    p.product_id,
                    p.product_name,
                    p.description,
                    p.main_image_path
                FROM order_items oi
                JOIN products p ON oi.product_id = p.product_id
                WHERE oi.order_id = ?
            ";
            
            $stmt = Database::getConnection()->prepare($query);
            $stmt->execute([$id]);
            $items = $stmt->fetchAll(PDO::FETCH_ASSOC);
            
            $order['items'] = $items;
            
            // Check if confirmation is needed
            $order['needs_confirmation'] = false;
            if ($order['status'] === 'on_delivery' && $order['delivery_time']) {
                $deliveryTime = new DateTime($order['delivery_time']);
                $now = new DateTime();
                if ($now >= $deliveryTime) {
                    $order['needs_confirmation'] = true;
                }
            }
            
            Response::json([
                'success' => true,
                'data' => [
                    'order' => $order
                ]
            ]);
            
        } catch (Exception $e) {
            Response::json([
                'success' => false,
                'message' => 'Failed to fetch order details'
            ], 500);
        }
    }
    
    public function confirmReceipt($id) {
        try {
            if (!isset($_SESSION['user_id'])) {
                Response::json([
                    'success' => false,
                    'message' => 'Unauthorized'
                ], 401);
                return;
            }
            
            $userId = $_SESSION['user_id'];
            $db = Database::getConnection();
            
            // Start transaction
            $db->beginTransaction();
            
            try {
                // Get order details
                $query = "
                    SELECT o.*, s.user_id as seller_id
                    FROM orders o
                    JOIN stores s ON o.store_id = s.store_id
                    WHERE o.order_id = ? AND o.buyer_id = ?
                ";
                
                $stmt = $db->prepare($query);
                $stmt->execute([$id, $userId]);
                $order = $stmt->fetch(PDO::FETCH_ASSOC);
                
                if (!$order) {
                    throw new Exception('Order not found');
                }
                
                if ($order['status'] !== 'on_delivery') {
                    throw new Exception('Order is not in delivery status');
                }
                
                // Check if delivery time has passed
                if (!$order['delivery_time']) {
                    throw new Exception('Delivery time not set');
                }
                
                $deliveryTime = new DateTime($order['delivery_time']);
                $now = new DateTime();
                
                if ($now < $deliveryTime) {
                    throw new Exception('Delivery time has not been reached yet');
                }
                
                // Update order status to received
                $stmt = $db->prepare("
                    UPDATE orders 
                    SET status = 'received', received_at = CURRENT_TIMESTAMP 
                    WHERE order_id = ?
                ");
                $stmt->execute([$id]);
                
                // Transfer money from held balance to seller's store balance
                $stmt = $db->prepare("
                    UPDATE stores 
                    SET balance = balance + ?, updated_at = CURRENT_TIMESTAMP 
                    WHERE store_id = ?
                ");
                $stmt->execute([$order['total_price'], $order['store_id']]);
                
                // Commit transaction
                $db->commit();
                
                Response::json([
                    'success' => true,
                    'message' => 'Order confirmed as received'
                ]);
                
            } catch (Exception $e) {
                $db->rollBack();
                throw $e;
            }
            
        } catch (Exception $e) {
            Response::json([
                'success' => false,
                'message' => $e->getMessage()
            ], 400);
        }
    }
}
?>
