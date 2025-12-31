<?php
class Product {
    private $db;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
    }

    public function countByStore($storeId) {
        $stmt = $this->db->prepare("SELECT COUNT(*) AS total FROM products WHERE store_id = ? AND deleted_at IS NULL");
        $stmt->execute([$storeId]);
        $row = $stmt->fetch();
        return (int)$row['total'];
    }

    public function countLowStockByStore($storeId, $threshold = 10) {
        $stmt = $this->db->prepare("SELECT COUNT(*) AS total FROM products WHERE store_id = ? AND deleted_at IS NULL AND stock < ?");
        $stmt->execute([$storeId, $threshold]);
        $row = $stmt->fetch();
        return (int)$row['total'];
    }

    public function hasActiveOrderDependency($productId) {
        $stmt = $this->db->prepare("
            SELECT COUNT(*) AS total
            FROM order_items oi
            JOIN orders o ON oi.order_id = o.order_id
            WHERE oi.product_id = ? AND o.status IN ('waiting_approval', 'approved', 'on_delivery')
        ");
        $stmt->execute([$productId]);
        $row = $stmt->fetch();
        return (int)$row['total'] > 0;
    }

    public function hasActiveAuction($productId) {
        $stmt = $this->db->prepare("
            SELECT COUNT(*) AS total
            FROM auctions
            WHERE product_id = ? AND status IN ('scheduled', 'active')
        ");
        $stmt->execute([$productId]);
        $row = $stmt->fetch();
        return (int)$row['total'] > 0;
    }

    public function softDelete($productId) {
        $stmt = $this->db->prepare("
            UPDATE products
            SET status = 'INACTIVE', deleted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
            WHERE product_id = ? AND deleted_at IS NULL
        ");
        return $stmt->execute([$productId]);
    }

    public function getProductsByStore($storeId, $filters) {
        $search = $filters['search'] ?? '';
        $categoryId = $filters['category_id'] ?? null;
        $tab = $filters['tab'] ?? 'all';
        $sortBy = $filters['sort_by'] ?? 'product_name';
        $sortOrder = strtoupper($filters['sort_order'] ?? 'ASC');
        $page = max(1, (int)($filters['page'] ?? 1));
        $perPage = max(1, min(50, (int)($filters['per_page'] ?? 10)));
        $offset = ($page - 1) * $perPage;

        $allowedSort = ['product_name', 'price', 'stock'];
        if (!in_array($sortBy, $allowedSort)) {
            $sortBy = 'product_name';
        }

        if (!in_array($sortOrder, ['ASC', 'DESC'])) {
            $sortOrder = 'ASC';
        }

        $conditions = ["p.store_id = :storeId", "p.deleted_at IS NULL"];
        $params = ['storeId' => $storeId];

        // Filter by tab
        if ($tab === 'auctioned') {
            $conditions[] = "EXISTS (SELECT 1 FROM auctions a WHERE a.product_id = p.product_id AND a.status IN ('scheduled', 'active'))";
        }

        if ($search !== '') {
            $conditions[] = "LOWER(p.product_name) LIKE :search";
            $params['search'] = '%' . strtolower($search) . '%';
        }

        if ($categoryId) {
            $conditions[] = "EXISTS (SELECT 1 FROM category_items ci WHERE ci.product_id = p.product_id AND ci.category_id = :categoryId)";
            $params['categoryId'] = $categoryId;
        }

        $whereClause = implode(' AND ', $conditions);

        $countSql = "SELECT COUNT(DISTINCT p.product_id) AS total FROM products p WHERE $whereClause";
        $stmt = $this->db->prepare($countSql);
        $stmt->execute($params);
        $total = (int)$stmt->fetch()['total'];

        $sql = "
            SELECT
                p.product_id,
                p.product_name,
                p.price,
                p.stock,
                p.status,
                p.main_image_path,
                STRING_AGG(DISTINCT c.name, ', ') AS categories,
                CASE WHEN a.auction_id IS NOT NULL THEN true ELSE false END AS has_auction,
                a.auction_id,
                CASE WHEN active_auction.auction_id IS NOT NULL THEN true ELSE false END AS has_active_auction,
                CASE WHEN EXISTS (
                    SELECT 1 FROM auctions seller_auction
                    JOIN products seller_product ON seller_auction.product_id = seller_product.product_id
                    WHERE seller_product.store_id = p.store_id AND seller_auction.status IN ('scheduled', 'active')
                ) THEN true ELSE false END AS seller_has_active_auction,
                latest_auction.auction_id AS latest_auction_id,
                latest_auction.status AS latest_auction_status
            FROM products p
            LEFT JOIN category_items ci ON p.product_id = ci.product_id
            LEFT JOIN categories c ON ci.category_id = c.category_id
            LEFT JOIN (
                SELECT DISTINCT ON (product_id) product_id, auction_id
                FROM auctions
                WHERE status IN ('scheduled', 'active')
                ORDER BY product_id, created_at DESC
            ) a ON p.product_id = a.product_id
            LEFT JOIN auctions active_auction ON p.product_id = active_auction.product_id AND active_auction.status IN ('scheduled', 'active')
            LEFT JOIN (
                SELECT DISTINCT ON (product_id) product_id, auction_id, status
                FROM auctions
                ORDER BY product_id, created_at DESC
            ) latest_auction ON p.product_id = latest_auction.product_id
            WHERE $whereClause
            GROUP BY p.product_id, a.auction_id, active_auction.auction_id, latest_auction.auction_id, latest_auction.status
            ORDER BY $sortBy $sortOrder, p.product_id ASC
            LIMIT :limit OFFSET :offset
        ";

        $stmt = $this->db->prepare($sql);
        foreach ($params as $key => $value) {
            if ($key === 'storeId' || $key === 'categoryId') {
                $stmt->bindValue(':' . $key, $value, PDO::PARAM_INT);
            } else {
                $stmt->bindValue(':' . $key, $value, PDO::PARAM_STR);
            }
        }
        $stmt->bindValue(':limit', $perPage, PDO::PARAM_INT);
        $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
        $stmt->execute();
        $products = $stmt->fetchAll();

        return [
            'products' => $products,
            'pagination' => [
                'total' => $total,
                'page' => $page,
                'per_page' => $perPage,
                'pages' => $perPage > 0 ? (int)ceil($total / $perPage) : 0
            ]
        ];
    }

    public function getLowStockProducts($storeId, $threshold = 10, $limit = 5) {
        $stmt = $this->db->prepare("
            SELECT product_id, product_name, stock
            FROM products
            WHERE store_id = ? AND deleted_at IS NULL AND stock < ?
            ORDER BY stock ASC, product_name ASC
            LIMIT ?
        ");
        $stmt->bindValue(1, $storeId, PDO::PARAM_INT);
        $stmt->bindValue(2, $threshold, PDO::PARAM_INT);
        $stmt->bindValue(3, $limit, PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll();
    }

    /**
     * Get products with filters and pagination.
     * $filters: [q, category, price_min, price_max, page, per_page]
     */
    public function getProducts($filters = []) {
        $q = isset($filters['q']) ? trim($filters['q']) : '';
        $category = isset($filters['category']) ? trim($filters['category']) : '';
        $price_min = isset($filters['price_min']) && $filters['price_min'] !== '' ? (int)$filters['price_min'] : null;
        $price_max = isset($filters['price_max']) && $filters['price_max'] !== '' ? (int)$filters['price_max'] : null;
        $page = isset($filters['page']) && (int)$filters['page'] > 0 ? (int)$filters['page'] : 1;
        $per_page = isset($filters['per_page']) && (int)$filters['per_page'] > 0 ? (int)$filters['per_page'] : 12;

        $where = ['p.deleted_at IS NULL'];
        $params = [];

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

        $whereSql = '';
        if (count($where) > 0) {
            $whereSql = 'WHERE ' . implode(' AND ', $where);
        }

        // total count
        if ($joinCategory) {
            $countSql = "SELECT COUNT(DISTINCT p.product_id) AS cnt
                FROM products p
                JOIN category_items ci ON p.product_id = ci.product_id
                JOIN categories c ON ci.category_id = c.category_id
                JOIN stores s ON p.store_id = s.store_id
                $whereSql";
        } else {
            $countSql = "SELECT COUNT(DISTINCT p.product_id) AS cnt
                FROM products p
                JOIN stores s ON p.store_id = s.store_id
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
            s.store_id, s.store_name,
            COALESCE(string_agg(DISTINCT c.name, ', '), '') AS categories
            FROM products p
            JOIN stores s ON p.store_id = s.store_id
            LEFT JOIN category_items ci ON p.product_id = ci.product_id
            LEFT JOIN categories c ON ci.category_id = c.category_id
            $whereSql
            GROUP BY p.product_id, s.store_id, s.store_name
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
                'id' => $row['product_id'],
                'name' => $row['product_name'],
                'description' => $row['description'],
                'price' => (int)$row['price'],
                'stock' => (int)$row['stock'],
                'image' => $row['main_image_path'],
                'store' => [ 'id' => $row['store_id'], 'name' => $row['store_name'] ],
                'category' => $row['categories']
            ];
        }

        return [
            'items' => $results,
            'total' => $total,
            'page' => $page,
            'per_page' => $per_page
        ];
    }

    public function getProductById($productId) {
        $sql = "SELECT p.product_id, p.product_name, p.description, p.price, p.stock, p.main_image_path,
                    s.store_id, s.store_name, s.store_description AS store_description,
                    COALESCE(string_agg(DISTINCT c.name, ', '), '') AS categories
                FROM products p
                JOIN stores s ON p.store_id = s.store_id
                LEFT JOIN category_items ci ON p.product_id = ci.product_id
                LEFT JOIN categories c ON ci.category_id = c.category_id
                WHERE p.product_id = :product_id AND p.deleted_at IS NULL
                GROUP BY p.product_id, s.store_id, s.store_name, s.store_description";


        $stmt = $this->db->prepare($sql);
        $stmt->bindValue(':product_id', $productId, PDO::PARAM_INT);
        $stmt->execute();

        $product = $stmt->fetch();

        if (!$product) {
            return null;
        }

        return [
            'id' => $product['product_id'],
            'name' => $product['product_name'],
            'description' => $product['description'],
            'price' => (int)$product['price'],
            'stock' => (int)$product['stock'],
            'image' => $product['main_image_path'],
            'store' => [
                'id' => $product['store_id'],
                'name' => $product['store_name'],
                'description' => $product['store_description']
            ],
            'categories' => $product['categories']
        ];
    }
    
    public function insertProduct($data) {
        $fields = ['store_id', 'product_name', 'description', 'price', 'stock', 'main_image_path'];
        $placeholders = ['?', '?', '?', '?', '?', '?'];
        $values = [
            $data['store_id'],
            $data['product_name'],
            $data['description'],
            $data['price'],
            $data['stock'],
            $data['main_image_path']
        ];

        $sql = "INSERT INTO products (" . implode(', ', $fields) . ", created_at, updated_at) 
                VALUES (" . implode(', ', $placeholders) . ", CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                RETURNING product_id";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($values);
        $result = $stmt->fetch(PDO::FETCH_ASSOC);
        return (int)$result['product_id'];
    }

    public function addProductCategory($productId, $categoryId) {
        $sql = "INSERT INTO category_items (category_id, product_id) VALUES (?, ?)";
        $stmt = $this->db->prepare($sql);
        return $stmt->execute([$categoryId, $productId]);
    }

    public function findByIdAndStore($storeId, $productId) {
        $sql = "
            SELECT p.*, ci.category_id
            FROM products p
            LEFT JOIN category_items ci ON p.product_id = ci.product_id
            WHERE p.store_id = ? AND p.product_id = ? AND p.deleted_at IS NULL
        ";
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$storeId, $productId]);
        return $stmt->fetch();
    }

    public function updateProduct($productId, $data) {
        $fields = [];
        $values = [];
        foreach ($data as $key => $value) {
            $fields[] = "$key = ?";
            $values[] = $value;
        }
        $values[] = $productId; 
        $sql = "UPDATE products SET " . implode(', ', $fields) . ", updated_at = CURRENT_TIMESTAMP WHERE product_id = ?";
        $stmt = $this->db->prepare($sql);
        return $stmt->execute($values);
    }

    public function updateProductCategory($productId, $newCategoryId) {
        $stmtDelete = $this->db->prepare("DELETE FROM category_items WHERE product_id = ?");
        $stmtDelete->execute([$productId]);

        $stmtInsert = $this->db->prepare("INSERT INTO category_items (category_id, product_id) VALUES (?, ?)");
        return $stmtInsert->execute([$newCategoryId, $productId]);
    }

    public function returnStock($productId, $quantity, $externalDb = null) {
    /**
     * Mengembalikan stok ke produk (misalnya saat order di-reject).
     * @param int $productId - ID produk
     * @param int $quantity - Jumlah stok yang dikembalikan
     * @param PDO|null $externalDb - Database connection eksternal untuk transaction support
     */
        $db = $externalDb ?? $this->db;
        $sql = "UPDATE products
                SET stock = stock + ?, updated_at = CURRENT_TIMESTAMP
                WHERE product_id = ?";
        $stmt = $db->prepare($sql);
        return $stmt->execute([$quantity, $productId]);
    }

    public function getAuctionHistoryByStore($storeId, $filters) {
        $search = $filters['search'] ?? '';
        $page = max(1, (int)($filters['page'] ?? 1));
        $perPage = max(1, min(50, (int)($filters['per_page'] ?? 10)));
        $offset = ($page - 1) * $perPage;

        $conditions = ["p.store_id = :storeId", "p.deleted_at IS NULL", "a.status IN ('ended', 'cancelled')"];
        $params = ['storeId' => $storeId];

        if ($search !== '') {
            $conditions[] = "LOWER(p.product_name) LIKE :search";
            $params['search'] = '%' . strtolower($search) . '%';
        }

        $whereClause = implode(' AND ', $conditions);

        // Count total auctions
        $countSql = "SELECT COUNT(a.auction_id) AS total
                     FROM auctions a
                     JOIN products p ON a.product_id = p.product_id
                     WHERE $whereClause";
        $stmt = $this->db->prepare($countSql);
        foreach ($params as $key => $value) {
            $stmt->bindValue(':' . $key, $value);
        }
        $stmt->execute();
        $total = (int)$stmt->fetch()['total'];

        // Get auction history
        $sql = "
            SELECT
                a.auction_id,
                a.status AS auction_status,
                p.product_id,
                p.product_name,
                p.price,
                p.stock,
                p.status,
                p.main_image_path,
                STRING_AGG(DISTINCT c.name, ', ') AS categories
            FROM auctions a
            JOIN products p ON a.product_id = p.product_id
            LEFT JOIN category_items ci ON p.product_id = ci.product_id
            LEFT JOIN categories c ON ci.category_id = c.category_id
            WHERE $whereClause
            GROUP BY a.auction_id, a.status, a.created_at, p.product_id, p.product_name, p.price, p.stock, p.status, p.main_image_path
            ORDER BY a.created_at DESC
            LIMIT :limit OFFSET :offset
        ";

        $stmt = $this->db->prepare($sql);
        foreach ($params as $key => $value) {
            $stmt->bindValue(':' . $key, $value);
        }
        $stmt->bindValue(':limit', $perPage, PDO::PARAM_INT);
        $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
        $stmt->execute();
        $auctions = $stmt->fetchAll();

        return [
            'auctions' => $auctions,
            'pagination' => [
                'total' => $total,
                'page' => $page,
                'per_page' => $perPage,
                'pages' => $perPage > 0 ? (int)ceil($total / $perPage) : 0
            ]
        ];
    }
}
?>