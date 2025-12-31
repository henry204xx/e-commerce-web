<?php

class Auction {
    private $db;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
    }

    public function create($productId, $startingPrice, $minIncrement, $quantity, $startTime) {
        try {
            $sql = "INSERT INTO auctions 
                    (product_id, starting_price, current_price, min_increment, quantity, start_time, status) 
                    VALUES (:product_id, :starting_price, :current_price, :min_increment, :quantity, :start_time, :status)
                    RETURNING auction_id";
            
            $stmt = $this->db->prepare($sql);
            $success = $stmt->execute([
                ':product_id' => $productId,
                ':starting_price' => $startingPrice,
                ':current_price' => $startingPrice,
                ':min_increment' => $minIncrement,
                ':quantity' => $quantity,
                ':start_time' => $startTime,
                ':status' => 'scheduled'
            ]);

            if ($success) {
                $result = $stmt->fetch(PDO::FETCH_ASSOC);
                return $result ? $result['auction_id'] : false;
            }
            
            return false;

        } catch (PDOException $e) {
            error_log('Error creating auction: ' . $e->getMessage());
            error_log('PDO Error Info: ' . print_r($stmt->errorInfo(), true));
            return false;
        }
    }

    public function findByProductId($productId) {
        try {
            $sql = "SELECT * FROM auctions 
                    WHERE product_id = :product_id 
                    AND status IN ('scheduled', 'active')
                    ORDER BY created_at DESC 
                    LIMIT 1";
            
            $stmt = $this->db->prepare($sql);
            $stmt->execute([':product_id' => $productId]);
            
            return $stmt->fetch(PDO::FETCH_ASSOC);

        } catch (PDOException $e) {
            error_log('Error finding auction: ' . $e->getMessage());
            return null;
        }
    }

    public function findById($auctionId) {
        try {
            $sql = "SELECT * FROM auctions WHERE auction_id = :auction_id";
            
            $stmt = $this->db->prepare($sql);
            $stmt->execute([':auction_id' => $auctionId]);
            
            return $stmt->fetch(PDO::FETCH_ASSOC);

        } catch (PDOException $e) {
            error_log('Error finding auction by ID: ' . $e->getMessage());
            return null;
        }
    }

    public function updateStatus($auctionId, $status) {
        try {
            $sql = "UPDATE auctions SET status = :status WHERE auction_id = :auction_id";
            
            $stmt = $this->db->prepare($sql);
            return $stmt->execute([
                ':status' => $status,
                ':auction_id' => $auctionId
            ]);

        } catch (PDOException $e) {
            error_log('Error updating auction status: ' . $e->getMessage());
            return false;
        }
    }

    public function getAll($status = null, $search = null, $page = 1, $limit = 12) {
        try {
            $offset = ($page - 1) * $limit;
            
            $where = [];
            $params = [];
            
            if ($status) {
                $where[] = "a.status = :status";
                $params[':status'] = $status;
            } else {
                $where[] = "a.status IN ('scheduled', 'active')";
            }
            
            if ($search) {
                $where[] = "(p.product_name LIKE :search OR s.store_name LIKE :search)";
                $params[':search'] = '%' . $search . '%';
            }
            
            $whereClause = implode(' AND ', $where);
            
            $countSql = "SELECT COUNT(*) as total 
                        FROM auctions a
                        INNER JOIN products p ON a.product_id = p.product_id
                        INNER JOIN stores s ON p.store_id = s.store_id
                        WHERE $whereClause";
            
            $countStmt = $this->db->prepare($countSql);
            $countStmt->execute($params);
            $total = $countStmt->fetch(PDO::FETCH_ASSOC)['total'];
            
            $sql = "SELECT 
                        a.auction_id as id,
                        a.product_id,
                        a.starting_price as \"startingPrice\",
                        a.current_price as \"currentPrice\",
                        a.min_increment as \"minIncrement\",
                        a.quantity,
                        a.start_time as \"startTime\",
                        a.end_time as \"endTime\",
                        a.status,
                        p.product_name as \"productName\",
                        p.main_image_path as \"productImage\",
                        s.store_id,
                        s.store_name as \"storeName\",
                        COALESCE(
                            (SELECT COUNT(DISTINCT bidder_id) 
                             FROM auction_bids 
                             WHERE auction_id = a.auction_id),
                            0
                        ) as \"bidderCount\",
                        COALESCE(
                            (SELECT MAX(bid_amount) 
                             FROM auction_bids 
                             WHERE auction_id = a.auction_id),
                            a.starting_price
                        ) as \"currentBid\"
                    FROM auctions a
                    INNER JOIN products p ON a.product_id = p.product_id
                    INNER JOIN stores s ON p.store_id = s.store_id
                    WHERE $whereClause
                    ORDER BY 
                        CASE WHEN a.status = 'active' THEN 1 ELSE 2 END,
                        a.start_time ASC
                    LIMIT :limit OFFSET :offset";
            
            $stmt = $this->db->prepare($sql);
            
            foreach ($params as $key => $value) {
                $stmt->bindValue($key, $value);
            }
            $stmt->bindValue(':limit', $limit, PDO::PARAM_INT);
            $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
            
            $stmt->execute();
            $auctions = $stmt->fetchAll(PDO::FETCH_ASSOC);
            
            return [
                'auctions' => $auctions,
                'total' => $total,
                'page' => $page,
                'totalPages' => ceil($total / $limit)
            ];

        } catch (PDOException $e) {
            error_log('Error getting auctions: ' . $e->getMessage());
            return [
                'auctions' => [],
                'total' => 0,
                'page' => 1,
                'totalPages' => 0
            ];
        }
    }
}
