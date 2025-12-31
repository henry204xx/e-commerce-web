<?php

class PushPreferenceController extends Controller {
    private $pushPreferenceModel;

    public function __construct() {
        $this->pushPreferenceModel = new PushPreference();
    }


    public function show() {
        try {
            $userId = $_SESSION['user_id'] ?? null;
            if (!$userId) {
                $this->json([
                    'success' => false,
                    'message' => 'User not authenticated'
                ], 401);
                return;
            }

            $preferences = $this->pushPreferenceModel->findByUserId($userId);

            if (!$preferences) {
                $preferences = [
                    'user_id' => $userId,
                    'chat_enabled' => true,
                    'auction_enabled' => true,
                    'order_enabled' => true
                ];
            } else {
                $preferences['chat_enabled'] = ($preferences['chat_enabled'] === 'true' || $preferences['chat_enabled'] === true);
                $preferences['auction_enabled'] = ($preferences['auction_enabled'] === 'true' || $preferences['auction_enabled'] === true);
                $preferences['order_enabled'] = ($preferences['order_enabled'] === 'true' || $preferences['order_enabled'] === true);
            }

            $this->json([
                'success' => true,
                'data' => $preferences
            ]);

        } catch (Exception $e) {
            error_log('Error in PushPreferenceController::show: ' . $e->getMessage());
            $this->json([
                'success' => false,
                'message' => 'An error occurred while fetching preferences'
            ], 500);
        }
    }

    public function update() {
        try {
            $userId = $_SESSION['user_id'] ?? null;
            if (!$userId) {
                $this->json([
                    'success' => false,
                    'message' => 'User not authenticated'
                ], 401);
                return;
            }

            $data = json_decode(file_get_contents('php://input'), true);

            if (!isset($data['chat_enabled']) && !isset($data['auction_enabled']) && !isset($data['order_enabled'])) {
                $this->json([
                    'success' => false,
                    'message' => 'At least one preference must be provided'
                ], 400);
                return;
            }

            $existingPreferences = $this->pushPreferenceModel->findByUserId($userId);

            $preferenceData = [
                'user_id' => $userId,
                'chat_enabled' => isset($data['chat_enabled']) ? (bool)$data['chat_enabled'] : true,
                'auction_enabled' => isset($data['auction_enabled']) ? (bool)$data['auction_enabled'] : true,
                'order_enabled' => isset($data['order_enabled']) ? (bool)$data['order_enabled'] : true
            ];

            if ($existingPreferences) {
                $success = $this->pushPreferenceModel->update($userId, $preferenceData);
            } else {
                $success = $this->pushPreferenceModel->create($preferenceData);
            }

            if ($success) {
                $this->json([
                    'success' => true,
                    'message' => 'Push preferences updated successfully',
                    'data' => $preferenceData
                ]);
            } else {
                $this->json([
                    'success' => false,
                    'message' => 'Failed to update push preferences'
                ], 500);
            }

        } catch (Exception $e) {
            error_log('Error in PushPreferenceController::update: ' . $e->getMessage());
            $this->json([
                'success' => false,
                'message' => 'An error occurred while updating preferences'
            ], 500);
        }
    }
}
