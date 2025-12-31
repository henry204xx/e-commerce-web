<?php
class UserController extends Controller {
    private $userModel;

    public function __construct() {
        $this->userModel = new User();
    }

    public function me() {
        // Allow guest access - return null user if not logged in
        if (!isset($_SESSION['user_id'])) {
            Response::success('Guest user', ['user' => null]);
            return;
        }

        $user = $this->userModel->findById($_SESSION['user_id']);

        if (!$user) {
            Response::error('User not found', 404);
            return;
        }

        unset($user['password']);
        Response::success('User data', ['user' => $user]);
    }
    
    /**
     * Top-up user balance
     */
    public function topup() {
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
            if (!isset($data['amount']) || !is_numeric($data['amount'])) {
                Response::json([
                    'success' => false,
                    'message' => 'Jumlah top-up tidak valid'
                ], 422);
                return;
            }
            
            $amount = (int)$data['amount'];
            
            if ($amount < 10000) {
                Response::json([
                    'success' => false,
                    'message' => 'Jumlah top-up minimal Rp 10.000'
                ], 422);
                return;
            }
            
            if ($amount > 10000000) {
                Response::json([
                    'success' => false,
                    'message' => 'Jumlah top-up maksimal Rp 10.000.000'
                ], 422);
                return;
            }
            
            $db = Database::getConnection();
            
            // Update balance
            $stmt = $db->prepare("
                UPDATE users 
                SET balance = balance + ?, updated_at = CURRENT_TIMESTAMP 
                WHERE user_id = ?
                RETURNING balance
            ");
            
            $stmt->execute([$amount, $userId]);
            $result = $stmt->fetch(PDO::FETCH_ASSOC);
            
            if (!$result) {
                Response::json([
                    'success' => false,
                    'message' => 'Gagal melakukan top-up'
                ], 500);
                return;
            }
            
            Response::json([
                'success' => true,
                'message' => 'Top-up berhasil',
                'data' => [
                    'amount' => $amount,
                    'new_balance' => $result['balance']
                ]
            ]);
            
        } catch (Exception $e) {
            Response::json([
                'success' => false,
                'message' => 'Gagal melakukan top-up'
            ], 500);
        }
    }

    /**
     * Update user profile (name and address)
     */
    public function updateProfile() {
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
            $errors = Validator::validate($data, [
                'name' => ['required'],
                'address' => ['required']
            ]);

            if (!empty($errors)) {
                Response::json([
                    'success' => false,
                    'message' => 'Validation failed',
                    'errors' => $errors
                ], 422);
                return;
            }

            // Sanitize input
            $name = InputSanitizer::sanitizeText($data['name']);
            $address = InputSanitizer::sanitizeText($data['address']);

            // Update user
            $updated = $this->userModel->update($userId, [
                'name' => $name,
                'address' => $address
            ]);

            if (!$updated) {
                Response::json([
                    'success' => false,
                    'message' => 'Gagal memperbarui profil'
                ], 500);
                return;
            }

            // Update session
            $_SESSION['name'] = $name;

            Response::json([
                'success' => true,
                'message' => 'Profil berhasil diperbarui',
                'data' => [
                    'name' => $name,
                    'address' => $address
                ]
            ]);

        } catch (Exception $e) {
            Response::json([
                'success' => false,
                'message' => 'Gagal memperbarui profil'
            ], 500);
        }
    }

    /**
     * Change user password
     */
    public function changePassword() {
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
            $errors = Validator::validate($data, [
                'old_password' => ['required'],
                'new_password' => ['required', 'password'],
                'confirm_password' => ['required', 'same:new_password']
            ]);

            if (!empty($errors)) {
                Response::json([
                    'success' => false,
                    'message' => 'Validation failed',
                    'errors' => $errors
                ], 422);
                return;
            }

            // Get current user
            $user = $this->userModel->findById($userId);
            
            if (!$user) {
                Response::json([
                    'success' => false,
                    'message' => 'User not found'
                ], 404);
                return;
            }

            // Verify old password
            if (!password_verify($data['old_password'], $user['password'])) {
                Response::json([
                    'success' => false,
                    'message' => 'Password lama tidak sesuai'
                ], 401);
                return;
            }

            // Hash new password
            $hashedPassword = password_hash($data['new_password'], PASSWORD_BCRYPT);

            // Update password
            $updated = $this->userModel->update($userId, [
                'password' => $hashedPassword
            ]);

            if (!$updated) {
                Response::json([
                    'success' => false,
                    'message' => 'Gagal mengubah password'
                ], 500);
                return;
            }

            // Invalidate session (force re-login)
            session_destroy();

            Response::json([
                'success' => true,
                'message' => 'Password berhasil diubah. Silakan login kembali.'
            ]);

        } catch (Exception $e) {
            Response::json([
                'success' => false,
                'message' => 'Gagal mengubah password'
            ], 500);
        }
    }

    /**
     * form submission for updating profile 
     */
    public function updateProfileForm() {
        try {
            if (!isset($_SESSION['user_id'])) {
                $frontendUrls = Config::getInstance()->get('frontend_urls');
                if (!is_array($frontendUrls) || empty($frontendUrls)) {
                    $fallback = Config::getInstance()->get('frontend_url') ?: 'http://localhost';
                    $frontendUrls = [$fallback];
                }
                $base = rtrim($frontendUrls[0], '/');
                Response::redirect($base . '/login');
                return;
            }

            $userId = $_SESSION['user_id'];

            // Read form data
            $name = isset($_POST['name']) ? trim($_POST['name']) : '';
            $address = isset($_POST['address']) ? trim($_POST['address']) : '';

            // Validate input
            $errors = Validator::validate([
                'name' => $name,
                'address' => $address
            ], [
                'name' => ['required'],
                'address' => ['required']
            ]);

            if (!empty($errors)) {
                $message = 'Validasi gagal';
                $frontendUrls = Config::getInstance()->get('frontend_urls');
                if (!is_array($frontendUrls) || empty($frontendUrls)) {
                    $fallback = Config::getInstance()->get('frontend_url') ?: 'http://localhost';
                    $frontendUrls = [$fallback];
                }
                $base = rtrim($frontendUrls[0], '/');
                Response::redirect($base . '/profile?profile=error&message=' . urlencode($message));
            }

            // Sanitize input
            $name = InputSanitizer::sanitizeText($name);
            $address = InputSanitizer::sanitizeText($address);

            // Update user
            $updated = $this->userModel->update($userId, [
                'name' => $name,
                'address' => $address
            ]);

            if (!$updated) {
                $frontendUrls = Config::getInstance()->get('frontend_urls');
                if (!is_array($frontendUrls) || empty($frontendUrls)) {
                    $fallback = Config::getInstance()->get('frontend_url') ?: 'http://localhost';
                    $frontendUrls = [$fallback];
                }
                $base = rtrim($frontendUrls[0], '/');
                Response::redirect($base . '/profile?profile=error&message=' . urlencode('Gagal memperbarui profil'));
            }

            // Update session display name
            $_SESSION['name'] = $name;

            // Redirect back with success flag to frontend
            $frontendUrls = Config::getInstance()->get('frontend_urls');
            if (!is_array($frontendUrls) || empty($frontendUrls)) {
                $fallback = Config::getInstance()->get('frontend_url') ?: 'http://localhost';
                $frontendUrls = [$fallback];
            }
            $base = rtrim($frontendUrls[0], '/');
            Response::redirect($base . '/profile?profile=success');

        } catch (Exception $e) {
            $frontendUrls = Config::getInstance()->get('frontend_urls');
            if (!is_array($frontendUrls) || empty($frontendUrls)) {
                $fallback = Config::getInstance()->get('frontend_url') ?: 'http://localhost';
                $frontendUrls = [$fallback];
            }
            $base = rtrim($frontendUrls[0], '/');
            Response::redirect($base . '/profile?profile=error&message=' . urlencode('Terjadi kesalahan'));
        }
    }

    public function getFeatureFlags() {
        try {
            if (!isset($_SESSION['user_id'])) {
                Response::json([
                    'success' => false,
                    'message' => 'Unauthorized'
                ], 401);
                return;
            }

            $userId = $_SESSION['user_id'];
            $flags = FeatureFlag::getUserFlags($userId);

            Response::json([
                'success' => true,
                'data' => [
                    'flags' => $flags
                ]
            ]);

        } catch (Exception $e) {
            error_log('Get feature flags error: ' . $e->getMessage());
            Response::json([
                'success' => false,
                'message' => 'Terjadi kesalahan saat mengambil feature flags'
            ], 500);
        }
    }
}
?>