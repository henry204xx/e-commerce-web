<?php

class CartController extends Controller {
    
    /**
     * Get all cart items for the authenticated user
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
            
            $query = "
                SELECT 
                    ci.cart_item_id,
                    ci.quantity,
                    ci.created_at,
                    ci.updated_at,
                    p.product_id,
                    p.product_name,
                    p.description as product_description,
                    p.price,
                    p.stock,
                    p.main_image_path,
                    s.store_id,
                    s.store_name,
                    s.store_description,
                    (ci.quantity * p.price) as subtotal
                FROM cart_items ci
                JOIN products p ON ci.product_id = p.product_id
                JOIN stores s ON p.store_id = s.store_id
                WHERE ci.buyer_id = ? AND p.deleted_at IS NULL
                ORDER BY s.store_name, p.product_name
            ";
            
            $stmt = Database::getConnection()->prepare($query);
            $stmt->execute([$userId]);
            $cartItems = $stmt->fetchAll(PDO::FETCH_ASSOC);
            
            // Group items by store
            $groupedItems = [];
            $totalItems = 0;
            $grandTotal = 0;
            
            foreach ($cartItems as $item) {
                $storeId = $item['store_id'];
                
                if (!isset($groupedItems[$storeId])) {
                    $groupedItems[$storeId] = [
                        'store_id' => $storeId,
                        'store_name' => $item['store_name'],
                        'store_description' => $item['store_description'],
                        'items' => [],
                        'store_total' => 0
                    ];
                }
                
                $groupedItems[$storeId]['items'][] = [
                    'cart_item_id' => $item['cart_item_id'],
                    'product_id' => $item['product_id'],
                    'product_name' => $item['product_name'],
                    'product_description' => $item['product_description'],
                    'price' => $item['price'],
                    'stock' => $item['stock'],
                    'main_image_path' => $item['main_image_path'],
                    'quantity' => $item['quantity'],
                    'subtotal' => $item['subtotal'],
                    'created_at' => $item['created_at'],
                    'updated_at' => $item['updated_at']
                ];
                
                $groupedItems[$storeId]['store_total'] += $item['subtotal'];
                $totalItems += $item['quantity'];
                $grandTotal += $item['subtotal'];
            }
            
            Response::json([
                'success' => true,
                'data' => [
                    'stores' => array_values($groupedItems),
                    'summary' => [
                        'total_items' => $totalItems,
                        'grand_total' => $grandTotal,
                        'store_count' => count($groupedItems)
                    ]
                ]
            ]);
            
        } catch (Exception $e) {
            Response::json([
                'success' => false,
                'message' => 'Failed to fetch cart items'
            ], 500);
        }
    }
    
    /**
     * Add item to cart
     */
    public function store() {
        try {
            if (!isset($_SESSION['user_id'])) {
                Response::json([
                    'success' => false,
                    'message' => 'Unauthorized'
                ], 401);
                return;
            }
            
            $data = json_decode(file_get_contents('php://input'), true);
            
            if (!$data || !isset($data['product_id']) || !isset($data['quantity'])) {
                Response::json([
                    'success' => false,
                    'message' => 'Product ID and quantity are required'
                ], 400);
                return;
            }
            
            $userId = $_SESSION['user_id'];
            $productId = $data['product_id'];
            $quantity = (int)$data['quantity'];
            
            if ($quantity <= 0) {
                Response::json([
                    'success' => false,
                    'message' => 'Quantity must be greater than 0'
                ], 400);
                return;
            }
            
            // Check if product exists and get stock
            $productQuery = "SELECT product_id, price, stock, product_name FROM products WHERE product_id = ? AND deleted_at IS NULL";
            $stmt = Database::getConnection()->prepare($productQuery);
            $stmt->execute([$productId]);
            $product = $stmt->fetch(PDO::FETCH_ASSOC);
            
            if (!$product) {
                Response::json([
                    'success' => false,
                    'message' => 'Product not found'
                ], 404);
                return;
            }
            
            // Check if item already exists in cart
            $existingQuery = "SELECT cart_item_id, quantity FROM cart_items WHERE buyer_id = ? AND product_id = ?";
            $stmt = Database::getConnection()->prepare($existingQuery);
            $stmt->execute([$userId, $productId]);
            $existingItem = $stmt->fetch(PDO::FETCH_ASSOC);
            
            if ($existingItem) {
                // Update existing item (auto-increment)
                $newQuantity = $existingItem['quantity'] + $quantity;
                
                if ($newQuantity > $product['stock']) {
                    Response::json([
                        'success' => false,
                        'message' => 'Not enough stock available. Available: ' . $product['stock']
                    ], 400);
                    return;
                }
                
                $updateQuery = "UPDATE cart_items SET quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE cart_item_id = ?";
                $stmt = Database::getConnection()->prepare($updateQuery);
                $stmt->execute([$newQuantity, $existingItem['cart_item_id']]);
                
                Response::json([
                    'success' => true,
                    'message' => 'Cart updated successfully',
                    'data' => [
                        'cart_item_id' => $existingItem['cart_item_id'],
                        'product_name' => $product['product_name'],
                        'quantity' => $newQuantity,
                        'action' => 'updated'
                    ]
                ]);
                
            } else {
                // Check stock availability
                if ($quantity > $product['stock']) {
                    Response::json([
                        'success' => false,
                        'message' => 'Not enough stock available. Available: ' . $product['stock']
                    ], 400);
                    return;
                }
                
                // Create new cart item
                $insertQuery = "INSERT INTO cart_items (buyer_id, product_id, quantity) VALUES (?, ?, ?)";
                $stmt = Database::getConnection()->prepare($insertQuery);
                $stmt->execute([$userId, $productId, $quantity]);
                
                $cartItemId = Database::getConnection()->lastInsertId();
                
                Response::json([
                    'success' => true,
                    'message' => 'Item added to cart successfully',
                    'data' => [
                        'cart_item_id' => $cartItemId,
                        'product_name' => $product['product_name'],
                        'quantity' => $quantity,
                        'action' => 'added'
                    ]
                ]);
            }
            
        } catch (Exception $e) {
            Response::json([
                'success' => false,
                'message' => 'Failed to add item to cart'
            ], 500);
        }
    }
    
    /**
     * Update cart item quantity
     */
    public function update() {
        try {
            if (!isset($_SESSION['user_id'])) {
                Response::json([
                    'success' => false,
                    'message' => 'Unauthorized'
                ], 401);
                return;
            }
            
            $data = json_decode(file_get_contents('php://input'), true);
            
            if (!$data || !isset($data['cart_item_id']) || !isset($data['quantity'])) {
                Response::json([
                    'success' => false,
                    'message' => 'Cart item ID and quantity are required'
                ], 400);
                return;
            }
            
            $userId = $_SESSION['user_id'];
            $cartItemId = $data['cart_item_id'];
            $quantity = (int)$data['quantity'];
            
            if ($quantity <= 0) {
                Response::json([
                    'success' => false,
                    'message' => 'Quantity must be greater than 0'
                ], 400);
                return;
            }
            
            // Check if cart item belongs to current user and get product info
            $query = "
                SELECT ci.cart_item_id, ci.quantity, p.product_id, p.stock, p.product_name
                FROM cart_items ci
                JOIN products p ON ci.product_id = p.product_id
                WHERE ci.cart_item_id = ? AND ci.buyer_id = ? AND p.deleted_at IS NULL
            ";
            $stmt = Database::getConnection()->prepare($query);
            $stmt->execute([$cartItemId, $userId]);
            $cartItem = $stmt->fetch(PDO::FETCH_ASSOC);
            
            if (!$cartItem) {
                Response::json([
                    'success' => false,
                    'message' => 'Cart item not found'
                ], 404);
                return;
            }
            
            // Check stock availability
            if ($quantity > $cartItem['stock']) {
                Response::json([
                    'success' => false,
                    'message' => 'Not enough stock available. Available: ' . $cartItem['stock']
                ], 400);
                return;
            }
            
            // Update quantity
            $updateQuery = "UPDATE cart_items SET quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE cart_item_id = ?";
            $stmt = Database::getConnection()->prepare($updateQuery);
            $stmt->execute([$quantity, $cartItemId]);
            
            Response::json([
                'success' => true,
                'message' => 'Cart item updated successfully',
                'data' => [
                    'cart_item_id' => $cartItemId,
                    'product_name' => $cartItem['product_name'],
                    'quantity' => $quantity
                ]
            ]);
            
        } catch (Exception $e) {
            Response::json([
                'success' => false,
                'message' => 'Failed to update cart item'
            ], 500);
        }
    }
    
    /**
     * Remove item from cart
     */
    public function destroy() {
        try {
            if (!isset($_SESSION['user_id'])) {
                Response::json([
                    'success' => false,
                    'message' => 'Unauthorized'
                ], 401);
                return;
            }
            
            $data = json_decode(file_get_contents('php://input'), true);
            
            if (!$data || !isset($data['cart_item_id'])) {
                Response::json([
                    'success' => false,
                    'message' => 'Cart item ID is required'
                ], 400);
                return;
            }
            
            $userId = $_SESSION['user_id'];
            $cartItemId = $data['cart_item_id'];
            
            // Check if cart item belongs to current user
            $checkQuery = "
                SELECT ci.cart_item_id, p.product_name
                FROM cart_items ci
                JOIN products p ON ci.product_id = p.product_id
                WHERE ci.cart_item_id = ? AND ci.buyer_id = ?
            ";
            $stmt = Database::getConnection()->prepare($checkQuery);
            $stmt->execute([$cartItemId, $userId]);
            $cartItem = $stmt->fetch(PDO::FETCH_ASSOC);
            
            if (!$cartItem) {
                Response::json([
                    'success' => false,
                    'message' => 'Cart item not found'
                ], 404);
                return;
            }
            
            // Delete cart item
            $deleteQuery = "DELETE FROM cart_items WHERE cart_item_id = ?";
            $stmt = Database::getConnection()->prepare($deleteQuery);
            $stmt->execute([$cartItemId]);
            
            Response::json([
                'success' => true,
                'message' => 'Item removed from cart successfully',
                'data' => [
                    'cart_item_id' => $cartItemId,
                    'product_name' => $cartItem['product_name']
                ]
            ]);
            
        } catch (Exception $e) {
            Response::json([
                'success' => false,
                'message' => 'Failed to remove item from cart'
            ], 500);
        }
    }
    
    /**
     * Get cart count for current user
     */
    public function count() {
        try {
            if (!isset($_SESSION['user_id'])) {
                Response::json([
                    'success' => false,
                    'message' => 'Unauthorized'
                ], 401);
                return;
            }
            
            $userId = $_SESSION['user_id'];
            
            $query = "
                SELECT COALESCE(SUM(ci.quantity), 0) as total_items
                FROM cart_items ci
                JOIN products p ON ci.product_id = p.product_id
                WHERE ci.buyer_id = ? AND p.deleted_at IS NULL
            ";
            $stmt = Database::getConnection()->prepare($query);
            $stmt->execute([$userId]);
            $result = $stmt->fetch(PDO::FETCH_ASSOC);
            
            Response::json([
                'success' => true,
                'data' => [
                    'count' => (int)$result['total_items']
                ]
            ]);
            
        } catch (Exception $e) {
            Response::json([
                'success' => false,
                'message' => 'Failed to get cart count'
            ], 500);
        }
    }
    
    /**
     * Clear all cart items for current user
     */
    public function clear() {
        try {
            if (!isset($_SESSION['user_id'])) {
                Response::json([
                    'success' => false,
                    'message' => 'Unauthorized'
                ], 401);
                return;
            }
            
            $userId = $_SESSION['user_id'];
            
            $deleteQuery = "DELETE FROM cart_items WHERE buyer_id = ?";
            $stmt = Database::getConnection()->prepare($deleteQuery);
            $stmt->execute([$userId]);
            
            Response::json([
                'success' => true,
                'message' => 'Cart cleared successfully'
            ]);
            
        } catch (Exception $e) {
            Response::json([
                'success' => false,
                'message' => 'Failed to clear cart'
            ], 500);
        }
    }
}