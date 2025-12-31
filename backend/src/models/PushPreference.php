<?php

class PushPreference {
    private $db;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
    }

    public function findByUserId($userId) {
        try {
            $sql = "SELECT user_id, chat_enabled, auction_enabled, order_enabled, updated_at 
                    FROM push_preferences 
                    WHERE user_id = :user_id";
            
            $stmt = $this->db->prepare($sql);
            $stmt->execute([':user_id' => $userId]);
            
            return $stmt->fetch(PDO::FETCH_ASSOC);

        } catch (PDOException $e) {
            error_log('Error finding push preferences: ' . $e->getMessage());
            return null;
        }
    }

    public function create($data) {
        try {
            $sql = "INSERT INTO push_preferences 
                    (user_id, chat_enabled, auction_enabled, order_enabled, updated_at) 
                    VALUES (:user_id, :chat_enabled, :auction_enabled, :order_enabled, NOW())";
            
            $stmt = $this->db->prepare($sql);
            return $stmt->execute([
                ':user_id' => $data['user_id'],
                ':chat_enabled' => $data['chat_enabled'] ? 'true' : 'false',
                ':auction_enabled' => $data['auction_enabled'] ? 'true' : 'false',
                ':order_enabled' => $data['order_enabled'] ? 'true' : 'false'
            ]);

        } catch (PDOException $e) {
            error_log('Error creating push preferences: ' . $e->getMessage());
            return false;
        }
    }

  
    public function update($userId, $data) {
        try {
            $sql = "UPDATE push_preferences 
                    SET chat_enabled = :chat_enabled,
                        auction_enabled = :auction_enabled,
                        order_enabled = :order_enabled,
                        updated_at = NOW()
                    WHERE user_id = :user_id";
            
            $stmt = $this->db->prepare($sql);
            return $stmt->execute([
                ':user_id' => $userId,
                ':chat_enabled' => $data['chat_enabled'] ? 'true' : 'false',
                ':auction_enabled' => $data['auction_enabled'] ? 'true' : 'false',
                ':order_enabled' => $data['order_enabled'] ? 'true' : 'false'
            ]);

        } catch (PDOException $e) {
            error_log('Error updating push preferences: ' . $e->getMessage());
            return false;
        }
    }
}
