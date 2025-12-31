<?php

class UploadController
{
    /**
     * Upload chat image
     * POST /api/upload/chat-image
     */
    public function uploadChatImage()
    {
        try {
            // Validate user is authenticated
            if (!isset($_SESSION['user_id'])) {
                http_response_code(401);
                echo json_encode([
                    'success' => false,
                    'message' => 'Unauthorized'
                ]);
                return;
            }

            // Validate file upload
            if (!isset($_FILES['image']) || $_FILES['image']['error'] !== UPLOAD_ERR_OK) {
                http_response_code(400);
                echo json_encode([
                    'success' => false,
                    'message' => 'No image file uploaded or upload error'
                ]);
                return;
            }

            $file = $_FILES['image'];

            // Validate file type
            $allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
            $imageInfo = getimagesize($file['tmp_name']);
            if ($imageInfo === false) {
                error_log('[UploadController] getimagesize failed for file: ' . $file['name']);
                http_response_code(400);
                echo json_encode([
                    'success' => false,
                    'message' => 'Invalid file type. Only images are allowed.'
                ]);
                return;
            }
            $mimeType = $imageInfo['mime'];
            error_log('[UploadController] Detected MIME type: ' . $mimeType);
            if (!in_array($mimeType, $allowedTypes)) {
                http_response_code(400);
                echo json_encode([
                    'success' => false,
                    'message' => 'Invalid file type. Only images are allowed.'
                ]);
                return;
            }

            // Validate file size (max 5MB)
            $maxSize = 5 * 1024 * 1024; // 5MB
            if ($file['size'] > $maxSize) {
                http_response_code(400);
                echo json_encode([
                    'success' => false,
                    'message' => 'File size exceeds 5MB limit'
                ]);
                return;
            }

            // Generate unique filename
            $extension = pathinfo($file['name'], PATHINFO_EXTENSION);
            $filename = 'chat_' . uniqid() . '_' . time() . '.' . $extension;

            // Create upload directory if it doesn't exist
            $uploadDir = __DIR__ . '/../uploads/';
            if (!is_dir($uploadDir)) {
                mkdir($uploadDir, 0755, true);
            }

            $uploadPath = $uploadDir . $filename;
            error_log('[UploadController] Upload path: ' . $uploadPath);

            // Move uploaded file
            if (!move_uploaded_file($file['tmp_name'], $uploadPath)) {
                http_response_code(500);
                echo json_encode([
                    'success' => false,
                    'message' => 'Failed to save uploaded file'
                ]);
                return;
            }

            // Return success response with file path
            http_response_code(200);
            echo json_encode([
                'success' => true,
                'message' => 'Image uploaded successfully',
                'data' => [
                    'path' => 'uploads/' . $filename,
                    'filename' => $filename,
                    'size' => $file['size'],
                    'type' => $mimeType
                ]
            ]);

        } catch (Exception $e) {
            error_log('Upload error: ' . $e->getMessage());
            http_response_code(500);
            echo json_encode([
                'success' => false,
                'message' => 'Server error during upload: ' . $e->getMessage()
            ]);
        }
    }

    /**
     * Upload product image (for seller)
     * POST /api/upload/product-image
     */
    public function uploadProductImage()
    {
        try {
            // Validate user is authenticated and is a seller
            if (!isset($_SESSION['user_id']) || $_SESSION['role'] !== 'SELLER') {
                http_response_code(403);
                echo json_encode([
                    'success' => false,
                    'message' => 'Only sellers can upload product images'
                ]);
                return;
            }

            // Validate file upload
            if (!isset($_FILES['image']) || $_FILES['image']['error'] !== UPLOAD_ERR_OK) {
                http_response_code(400);
                echo json_encode([
                    'success' => false,
                    'message' => 'No image file uploaded or upload error'
                ]);
                return;
            }

            $file = $_FILES['image'];

            // Validate file type
            $allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
            $imageInfo = getimagesize($file['tmp_name']);
            if ($imageInfo === false) {
                http_response_code(400);
                echo json_encode([
                    'success' => false,
                    'message' => 'Invalid file type. Only JPEG, PNG, and WebP images are allowed.'
                ]);
                return;
            }
            $mimeType = $imageInfo['mime'];
            if (!in_array($mimeType, $allowedTypes)) {
                http_response_code(400);
                echo json_encode([
                    'success' => false,
                    'message' => 'Invalid file type. Only JPEG, PNG, and WebP images are allowed.'
                ]);
                return;
            }

            // Validate file size (max 5MB)
            $maxSize = 5 * 1024 * 1024;
            if ($file['size'] > $maxSize) {
                http_response_code(400);
                echo json_encode([
                    'success' => false,
                    'message' => 'File size exceeds 5MB limit'
                ]);
                return;
            }

            // Generate unique filename
            $extension = pathinfo($file['name'], PATHINFO_EXTENSION);
            $filename = 'product_' . uniqid() . '_' . time() . '.' . $extension;

            // Create upload directory if it doesn't exist
            $uploadDir = __DIR__ . '/../uploads/';
            if (!is_dir($uploadDir)) {
                mkdir($uploadDir, 0755, true);
            }

            $uploadPath = $uploadDir . $filename;

            // Move uploaded file
            if (!move_uploaded_file($file['tmp_name'], $uploadPath)) {
                http_response_code(500);
                echo json_encode([
                    'success' => false,
                    'message' => 'Failed to save uploaded file'
                ]);
                return;
            }

            // Return success response
            http_response_code(200);
            echo json_encode([
                'success' => true,
                'message' => 'Product image uploaded successfully',
                'data' => [
                    'path' => 'uploads/' . $filename,
                    'filename' => $filename,
                    'size' => $file['size'],
                    'type' => $mimeType
                ]
            ]);

        } catch (Exception $e) {
            error_log('Upload error: ' . $e->getMessage());
            http_response_code(500);
            echo json_encode([
                'success' => false,
                'message' => 'Server error during upload: ' . $e->getMessage()
            ]);
        }
    }
}
?>
