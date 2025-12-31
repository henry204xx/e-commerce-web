<?php
class Category {
    private $db;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
    }

    public function getAll() {
        $stmt = $this->db->query("SELECT category_id, name FROM categories ORDER BY name ASC");
        return $stmt->fetchAll();
    }

    public function exists($categoryId) {
        $stmt = $this->db->prepare("SELECT 1 FROM categories WHERE category_id = ?");
        $stmt->execute([$categoryId]);
        return (bool)$stmt->fetch();
    }
}
?>
