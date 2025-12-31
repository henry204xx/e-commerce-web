<?php
class AuthController extends Controller {
    private $userModel;

    public function __construct() {
        $this->userModel = new User();
    }

    public function login() {
        $data = json_decode(file_get_contents('php://input'), true);

        $errors = Validator::validate($data, [
            'email' => ['required', 'email', 'max:255'],
            'password' => ['required', 'max:255']
        ]);

        if (!empty($errors)) {
            Response::error('Validation failed', 422, ['errors' => $errors]);
            return;
        }

        $email = InputSanitizer::sanitizeEmail($data['email'] ?? '');
        $user = $this->userModel->findByEmail($email);

        if (!$user || !password_verify($data['password'], $user['password'])) {
            Response::error('Invalid credentials', 401);
            return;
        }

        if ($user['role'] === 'ADMIN') {
            Response::error('Invalid credentials', 401);
            return;
        }

        // Regenerate session ID for security
        SessionManager::regenerate();

        $_SESSION['user_id'] = $user['user_id'];
        $_SESSION['role'] = $user['role'];
        $_SESSION['name'] = InputSanitizer::sanitizeText($user['name']);
        $_SESSION['email'] = InputSanitizer::sanitizeEmail($user['email']);

        Response::success('Login successful', [
            'user' => [
                'user_id' => $user['user_id'],
                'name' => $user['name'],
                'email' => InputSanitizer::sanitizeEmail($user['email']),
                'role' => $user['role']
            ]
        ]);
    }

    /**
     * Basic form handling for login
     */
    public function loginForm() {
        try {
            // Read form data - don't trim password (preserve exact input)
            $email = isset($_POST['email']) ? trim($_POST['email']) : '';
            $password = isset($_POST['password']) ? $_POST['password'] : '';

            // Enhanced validation with password rules
            $errors = Validator::validate([
                'email' => $email,
                'password' => $password
            ], [
                'email' => ['required', 'email', 'max:255'],
                'password' => ['required', 'password', 'max:255']
            ]);

            if (!empty($errors)) {
                $frontendUrls = Config::getInstance()->get('frontend_urls');
                if (!is_array($frontendUrls) || empty($frontendUrls)) {
                    $fallback = Config::getInstance()->get('frontend_url') ?: 'http://localhost';
                    $frontendUrls = [$fallback];
                }
                $base = rtrim($frontendUrls[0], '/');

                // Generic error message - don't expose specific validation failures
                Response::redirect($base . '/login?error=' . urlencode('Data yang Anda masukkan tidak valid'));
                return;
            }

            // Additional security checks for length
            if (strlen($email) > 255 || strlen($password) > 255) {
                $frontendUrls = Config::getInstance()->get('frontend_urls');
                if (!is_array($frontendUrls) || empty($frontendUrls)) {
                    $fallback = Config::getInstance()->get('frontend_url') ?: 'http://localhost';
                    $frontendUrls = [$fallback];
                }
                $base = rtrim($frontendUrls[0], '/');
                Response::redirect($base . '/login?error=' . urlencode('Data yang Anda masukkan tidak valid'));
                return;
            }

            // Sanitize and find user
            $email = InputSanitizer::sanitizeEmail($email);
            $user = $this->userModel->findByEmail($email);

            if (!$user || !password_verify($password, $user['password'])) {
                $frontendUrls = Config::getInstance()->get('frontend_urls');
                if (!is_array($frontendUrls) || empty($frontendUrls)) {
                    $fallback = Config::getInstance()->get('frontend_url') ?: 'http://localhost';
                    $frontendUrls = [$fallback];
                }
                $base = rtrim($frontendUrls[0], '/');

                // Generic error - don't indicate whether email or password is wrong
                Response::redirect($base . '/login?error=' . urlencode('Email atau password yang Anda masukkan salah'));
                return;
            }

            if ($user['role'] === 'ADMIN') {
                $frontendUrls = Config::getInstance()->get('frontend_urls');
                if (!is_array($frontendUrls) || empty($frontendUrls)) {
                    $fallback = Config::getInstance()->get('frontend_url') ?: 'http://localhost';
                    $frontendUrls = [$fallback];
                }
                $base = rtrim($frontendUrls[0], '/');

                Response::redirect($base . '/login?error=' . urlencode('Email atau password yang Anda masukkan salah'));
                return;
            }

            // Regenerate session ID for security
            SessionManager::regenerate();

            $_SESSION['user_id'] = $user['user_id'];
            $_SESSION['role'] = $user['role'];
            $_SESSION['name'] = InputSanitizer::sanitizeText($user['name']);
            $_SESSION['email'] = InputSanitizer::sanitizeEmail($user['email']);

            // Redirect based on role
            $frontendUrls = Config::getInstance()->get('frontend_urls');
            if (!is_array($frontendUrls) || empty($frontendUrls)) {
                $fallback = Config::getInstance()->get('frontend_url') ?: 'http://localhost';
                $frontendUrls = [$fallback];
            }
            $base = rtrim($frontendUrls[0], '/');

            if ($user['role'] === 'SELLER') {
                Response::redirect($base . '/seller-dashboard');
            } else {
                Response::redirect($base . '/index');
            }

        } catch (Exception $e) {
            error_log("Login form error: " . $e->getMessage());
            $frontendUrls = Config::getInstance()->get('frontend_urls');
            if (!is_array($frontendUrls) || empty($frontendUrls)) {
                $fallback = Config::getInstance()->get('frontend_url') ?: 'http://localhost';
                $frontendUrls = [$fallback];
            }
            $base = rtrim($frontendUrls[0], '/');
            Response::redirect($base . '/login?error=' . urlencode('Terjadi kesalahan saat login'));
        }
    }

    public function register() {
        $contentType = $_SERVER['CONTENT_TYPE'] ?? '';
        
        if (strpos($contentType, 'multipart/form-data') !== false) {
            $data = $_POST;
            $file = $_FILES['store_logo'] ?? null;
        } else {
            $data = json_decode(file_get_contents('php://input'), true);
            $file = null;
        }

        $rules = [
            'email' => ['required', 'email', 'max:255'],
            'password' => ['required', 'password', 'max:255'],
            'confirm_password' => ['required', 'same:password', 'max:255'],
            'name' => ['required', 'max:255'],
            'address' => ['required'],
            'role' => ['required', 'in:BUYER,SELLER']
        ];

        if ($data['role'] === 'SELLER') {
            $rules['store_name'] = ['required', 'max:100'];
            $rules['store_description'] = ['required'];
        }

        $errors = Validator::validate($data, $rules);

        if ($data['role'] === 'SELLER') {
            if (!isset($errors['store_description'])) {
                $rawDescription = $data['store_description'] ?? '';
                if (is_array($rawDescription)) {
                    $errors['store_description'] = 'Deskripsi toko tidak valid.';
                } else {
                    $plainDescription = trim(strip_tags($rawDescription));
                    $descriptionLength = function_exists('mb_strlen')
                        ? mb_strlen($plainDescription)
                        : strlen($plainDescription);

                    if ($plainDescription === '') {
                        $errors['store_description'] = 'Deskripsi toko wajib diisi.';
                    } elseif ($descriptionLength > 1000) {
                        $errors['store_description'] = 'Deskripsi toko tidak boleh lebih dari 1000 karakter.';
                    }
                }
            }

            if (!isset($errors['store_name']) && isset($data['store_name'])) {
                $storeName = trim((string)$data['store_name']);
                $storeNameLength = function_exists('mb_strlen')
                    ? mb_strlen($storeName)
                    : strlen($storeName);

                if ($storeNameLength > 100) {
                    $errors['store_name'] = 'Nama toko tidak boleh lebih dari 100 karakter.';
                }
            }
        }

        if (!empty($errors)) {
            Response::error('Validation failed', 422, ['errors' => $errors]);
            return;
        }

        $sanitizedEmail = InputSanitizer::sanitizeEmail($data['email'] ?? '');
        $sanitizedEmail = strtolower(trim($sanitizedEmail));

        // Check if email already exists
        if ($this->userModel->findByEmail($sanitizedEmail)) {
            Response::error('Email sudah terdaftar. Silakan gunakan email lain.', 422, ['errors' => ['email' => 'Email sudah terdaftar']]);
            return;
        }

        if ($data['role'] === 'SELLER') {
            if ($this->userModel->findStoreByName($data['store_name'])) {
                Response::error('Store name already exists', 422);
                return;
            }
        }

        $logoPath = null;
        if ($data['role'] === 'SELLER') {
            if (!$file || $file['error'] === UPLOAD_ERR_NO_FILE) {
                Response::error('Logo toko wajib diunggah untuk pendaftaran seller', 422, ['errors' => ['store_logo' => 'Logo toko wajib diunggah']]);
                return;
            }

            $config = Config::getInstance();
            $validation = Validator::validateFile(
                $file,
                ['image'],
                $config->get('max_upload_size'),
                ['jpg', 'jpeg', 'png', 'webp']
            );

            if (!$validation['valid']) {
                Response::error('Invalid file', 422, ['errors' => ['store_logo' => $validation['message']]]);
                return;
            }
            
            $logoPath = $this->uploadFile($file, 'stores');
            if (!$logoPath) {
                Response::error('Failed to upload file', 500);
                return;
            }
        }

        try {
            error_log("Starting user creation for email: $sanitizedEmail, role: {$data['role']}");

            $userId = $this->userModel->create([
                'email' => $sanitizedEmail,
                'password' => password_hash($data['password'], PASSWORD_BCRYPT),
                'role' => $data['role'],
                'name' => InputSanitizer::sanitizeText($data['name']),
                'address' => InputSanitizer::sanitizeText($data['address'])
            ]);

            error_log("User created successfully with ID: $userId");

            if ($data['role'] === 'SELLER') {
                error_log("Processing seller store creation with logo: $logoPath");

                $sanitizedDescription = HTMLSanitizer::sanitize($data['store_description']);
                error_log("Store description sanitized, length: " . strlen($sanitizedDescription));

                $this->userModel->createStore([
                    'user_id' => $userId,
                    'store_name' => InputSanitizer::sanitizeText($data['store_name']),
                    'store_description' => $sanitizedDescription,
                    'store_logo_path' => $logoPath
                ]);

                error_log("Store created successfully for user ID: $userId");
            }

            // Regenerate session ID for security
            SessionManager::regenerate();

            $_SESSION['user_id'] = $userId;
            $_SESSION['role'] = $data['role'];
            $_SESSION['name'] = InputSanitizer::sanitizeText($data['name']);
            $_SESSION['email'] = $sanitizedEmail;

            error_log("Registration completed successfully for user ID: $userId");

            Response::success('Registration successful', [
                'user' => [
                    'user_id' => $userId,
                    'name' => $data['name'],
                    'email' => $sanitizedEmail,
                    'role' => $data['role']
                ]
            ]);
        } catch (Exception $e) {
            error_log("Registration failed: " . $e->getMessage());
            error_log("Stack trace: " . $e->getTraceAsString());

            // Clean up uploaded file if exists
            if ($logoPath) {
                $storedPath = dirname(__DIR__) . $logoPath;
                if (file_exists($storedPath)) {
                    error_log("Cleaning up uploaded file: $storedPath");
                    unlink($storedPath);
                }
            }

            // Check if it's a duplicate email error
            if (strpos($e->getMessage(), 'Email already exists') !== false) {
                Response::error('Email sudah terdaftar. Silakan gunakan email lain.', 422, ['errors' => ['email' => 'Email sudah terdaftar']]);
            } else {
                Response::error('Registration failed: ' . $e->getMessage(), 500);
            }
        }
    }

    public function logout() {
        SessionManager::destroy();
        Response::success('Logout successful');
    }

    public function checkSession() {
        // If middleware passed, session is valid
        Response::success('Session is valid', [
            'user' => [
                'user_id' => $_SESSION['user_id'],
                'name' => $_SESSION['name'],
                'email' => $_SESSION['email'],
                'role' => $_SESSION['role']
            ],
            'time_remaining' => SessionManager::getTimeRemaining()
        ]);
    }

    public function checkEmail() {
        $email = $_GET['email'] ?? '';
        $email = trim($email);

        if ($email === '') {
            Response::error('Email parameter is required', 400);
            return;
        }

        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            Response::error('Invalid email format', 422);
            return;
        }

        $sanitizedEmail = InputSanitizer::sanitizeEmail($email);
        $sanitizedEmail = strtolower(trim($sanitizedEmail));

        $exists = $this->userModel->findByEmail($sanitizedEmail) ? true : false;

        Response::success('Email availability checked', [
            'available' => !$exists
        ]);
    }

    private function uploadFile($file, $folder) {
        $config = Config::getInstance();
        $uploadPath = $config->get('upload_path') . $folder . '/';

        if (!file_exists($uploadPath)) {
            if (!mkdir($uploadPath, 0755, true)) {
                error_log("Failed to create upload directory: $uploadPath");
                return null;
            }
        }

        // Validasi bahwa file benar-benar image
        if (!ImageProcessor::isValidImage($file)) {
            error_log("Invalid image file detected in upload");
            return null;
        }

        // Generate nama file yang unik dan aman
        $uniqueFilename = ImageProcessor::generateUniqueFilename($file['name'], 'store');
        $tempDestination = $uploadPath . 'temp_' . $uniqueFilename;
        $finalDestination = $uploadPath . $uniqueFilename;

        // Upload file ke temporary location
        if (!move_uploaded_file($file['tmp_name'], $tempDestination)) {
            error_log("Failed to move uploaded file");
            return null;
        }

        // Resize dan compress image
        $processed = ImageProcessor::resizeAndCompress(
            $tempDestination,
            $finalDestination,
            800,  // Max width untuk store logo
            800,  // Max height untuk store logo
            85    // Quality
        );

        // Hapus temporary file
        if (file_exists($tempDestination)) {
            @unlink($tempDestination);
        }

        if (!$processed) {
            error_log("Failed to process image");
            if (file_exists($finalDestination)) {
                @unlink($finalDestination);
            }
            return null;
        }

        return '/uploads/' . $folder . '/' . $uniqueFilename;
    }
}
?>
