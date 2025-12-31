<?php
class StoreController {
    /**
     * Get store details by ID
     */
    public function show($storeId) {
        try {
            $storeModel = new Store();
            $store = $storeModel->getStoreById($storeId);

            if (!$store) {
                Response::error('Store not found', 404);
            }

            Response::json(['data' => $store]);

        } catch (PDOException $e) {
            error_log('Database error: ' . $e->getMessage());
            Response::error('Database error: ' . $e->getMessage(), 500);
        } catch (Exception $e) {
            error_log('Server error: ' . $e->getMessage());
            Response::error('Server error: ' . $e->getMessage(), 500);
        }
    }

    /**
     * Get products from a specific store
     */
    public function products($storeId) {
        try {
            // Collect filters from GET request
            $filters = [
                'q' => $_GET['q'] ?? '',
                'category' => $_GET['category'] ?? '',
                'price_min' => isset($_GET['price_min']) ? (int)$_GET['price_min'] : null,
                'price_max' => isset($_GET['price_max']) ? (int)$_GET['price_max'] : null,
                'page' => isset($_GET['page']) ? max(1, (int)$_GET['page']) : 1,
                'per_page' => isset($_GET['per_page']) ? max(1, (int)$_GET['per_page']) : 12
            ];

            // Use the Store model to get store products
            $storeModel = new Store();
            
            // First verify store exists
            $store = $storeModel->getStoreById($storeId);
            if (!$store) {
                Response::error('Store not found', 404);
            }

            $result = $storeModel->getStoreProducts($storeId, $filters);

            // Return JSON response
            Response::success('Products retrieved successfully', $result);

        } catch (PDOException $e) {
            error_log('Database error: ' . $e->getMessage());
            Response::error('Database error: ' . $e->getMessage(), 500);
        } catch (Exception $e) {
            error_log('Server error: ' . $e->getMessage());
            Response::error('Server error: ' . $e->getMessage(), 500);
        }
    }

    /**
     * Get all stores
     */
    public function index() {
        try {
            $storeModel = new Store();
            $stores = $storeModel->getAllStores();

            Response::json(['data' => $stores]);

        } catch (PDOException $e) {
            error_log('Database error: ' . $e->getMessage());
            Response::error('Database error: ' . $e->getMessage(), 500);
        } catch (Exception $e) {
            error_log('Server error: ' . $e->getMessage());
            Response::error('Server error: ' . $e->getMessage(), 500);
        }
    }
}
