<?php
class Store {
    private $db;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
    }

    /**
     * Get store by ID with details
     */
    public function getStoreById($storeId) {
        $sql = "SELECT s.store_id, s.store_name, s.store_description, s.store_logo_path, 
                       s.balance, s.created_at, s.updated_at,
                       u.user_id, u.name as owner_name, u.email as owner_email
                FROM stores s
                JOIN users u ON s.user_id = u.user_id
                WHERE s.store_id = :store_id";

        $stmt = $this->db->prepare($sql);
        $stmt->bindValue(':store_id', $storeId, PDO::PARAM_INT);
        $stmt->execute();
        
        $store = $stmt->fetch();
        
        if (!$store) {
            return null;
        }

        return [
            'store_id' => (int)$store['store_id'],
            'store_name' => $store['store_name'],
            'store_description' => $store['store_description'],
            'store_logo_path' => $store['store_logo_path'],
            'balance' => (int)$store['balance'],
            'created_at' => $store['created_at'],
            'updated_at' => $store['updated_at'],
            'owner' => [
                'user_id' => (int)$store['user_id'],
                'name' => $store['owner_name'],
                'email' => $store['owner_email']
            ]
        ];
    }

    /**
     * Get products from a specific store with filters and pagination
     */
    public function getStoreProducts($storeId, $filters = []) {
        $q = isset($filters['q']) ? trim($filters['q']) : '';
        $category = isset($filters['category']) ? trim($filters['category']) : '';
        $price_min = isset($filters['price_min']) && $filters['price_min'] !== '' ? (int)$filters['price_min'] : null;
        $price_max = isset($filters['price_max']) && $filters['price_max'] !== '' ? (int)$filters['price_max'] : null;
        $page = isset($filters['page']) && (int)$filters['page'] > 0 ? (int)$filters['page'] : 1;
        $per_page = isset($filters['per_page']) && (int)$filters['per_page'] > 0 ? (int)$filters['per_page'] : 12;

        $where = ['p.deleted_at IS NULL', 'p.store_id = :store_id'];
        $params = [':store_id' => $storeId];

        if ($q !== '') {
            $where[] = 'p.product_name ILIKE :q';
            $params[':q'] = '%' . $q . '%';
        }

        if ($price_min !== null) {
            $where[] = 'p.price >= :price_min';
            $params[':price_min'] = $price_min;
        }

        if ($price_max !== null) {
            $where[] = 'p.price <= :price_max';
            $params[':price_max'] = $price_max;
        }

        $joinCategory = false;
        if ($category !== '') {
            $joinCategory = true;
            $where[] = 'c.name = :category';
            $params[':category'] = $category;
        }

        $whereSql = 'WHERE ' . implode(' AND ', $where);

        // total count
        if ($joinCategory) {
            $countSql = "SELECT COUNT(DISTINCT p.product_id) AS cnt
                FROM products p
                JOIN category_items ci ON p.product_id = ci.product_id
                JOIN categories c ON ci.category_id = c.category_id
                $whereSql";
        } else {
            $countSql = "SELECT COUNT(DISTINCT p.product_id) AS cnt
                FROM products p
                $whereSql";
        }

        $stmt = $this->db->prepare($countSql);
        foreach ($params as $k => $v) {
            $stmt->bindValue($k, $v);
        }
        $stmt->execute();
        $total = (int)$stmt->fetchColumn();

        $offset = ($page - 1) * $per_page;

        // select products with categories aggregated
        $selectSql = "SELECT p.product_id, p.product_name, p.description, p.price, p.stock, p.main_image_path,
            p.store_id,
            COALESCE(string_agg(DISTINCT c.name, ', '), '') AS categories
            FROM products p
            LEFT JOIN category_items ci ON p.product_id = ci.product_id
            LEFT JOIN categories c ON ci.category_id = c.category_id
            $whereSql
            GROUP BY p.product_id
            ORDER BY p.created_at DESC
            LIMIT :limit OFFSET :offset";

        $stmt2 = $this->db->prepare($selectSql);
        foreach ($params as $k => $v) {
            $stmt2->bindValue($k, $v);
        }
        $stmt2->bindValue(':limit', (int)$per_page, PDO::PARAM_INT);
        $stmt2->bindValue(':offset', (int)$offset, PDO::PARAM_INT);
        $stmt2->execute();
        $items = $stmt2->fetchAll();

        // Normalize result shape
        $results = [];
        foreach ($items as $row) {
            $results[] = [
                'product_id' => (int)$row['product_id'],
                'product_name' => $row['product_name'],
                'description' => $row['description'],
                'price' => (int)$row['price'],
                'stock' => (int)$row['stock'],
                'main_image_path' => $row['main_image_path'],
                'store_id' => (int)$row['store_id'],
                'categories' => $row['categories']
            ];
        }

        $totalPages = $per_page > 0 ? ceil($total / $per_page) : 1;

        return [
            'items' => $results,
            'total' => $total,
            'page' => $page,
            'per_page' => $per_page,
            'total_pages' => $totalPages
        ];
    }

    /**
     * Get all stores
     */
    public function getAllStores() {
        $sql = "SELECT s.store_id, s.store_name, s.store_description, s.store_logo_path, 
                       s.created_at, COUNT(p.product_id) as product_count
                FROM stores s
                LEFT JOIN products p ON s.store_id = p.store_id AND p.deleted_at IS NULL
                GROUP BY s.store_id
                ORDER BY s.created_at DESC";

        $stmt = $this->db->prepare($sql);
        $stmt->execute();
        $stores = $stmt->fetchAll();

        $results = [];
        foreach ($stores as $row) {
            $results[] = [
                'store_id' => (int)$row['store_id'],
                'store_name' => $row['store_name'],
                'store_description' => $row['store_description'],
                'store_logo_path' => $row['store_logo_path'],
                'created_at' => $row['created_at'],
                'product_count' => (int)$row['product_count']
            ];
        }

        return $results;
    }
}
