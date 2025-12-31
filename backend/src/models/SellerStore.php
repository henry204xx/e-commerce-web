<?php
class SellerStore {
    private $db;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
    }

    public function findByUserId($userId) {
        $stmt = $this->db->prepare("SELECT * FROM stores WHERE user_id = ?");
        $stmt->execute([$userId]);
        return $stmt->fetch();
    }

    public function findById($storeId) {
        $stmt = $this->db->prepare("SELECT * FROM stores WHERE store_id = ?");
        $stmt->execute([$storeId]);
        return $stmt->fetch();
    }

    public function updateStore($storeId, $data) {
        $fields = [];
        $values = [];

        foreach ($data as $key => $value) {
            $fields[] = "$key = ?";
            $values[] = $value;
        }

        if (empty($fields)) {
            return false;
        }

        $values[] = $storeId;
        $sql = "UPDATE stores SET " . implode(', ', $fields) . ", updated_at = CURRENT_TIMESTAMP WHERE store_id = ?";
        $stmt = $this->db->prepare($sql);

        try {
            return $stmt->execute($values);
        } catch (PDOException $e) {
            // Check for unique constraint violation (duplicate store name)
            $errorInfo = $e->errorInfo;
            if ($e->getCode() == '23000' || (isset($errorInfo[0]) && $errorInfo[0] == '23505')) {
                if (strpos($e->getMessage(), 'store_name') !== false || strpos($e->getMessage(), 'stores_store_name_key') !== false) {
                    throw new Exception('Nama toko sudah digunakan oleh toko lain.');
                }
            }
            throw $e;
        }
    }
}
?>
