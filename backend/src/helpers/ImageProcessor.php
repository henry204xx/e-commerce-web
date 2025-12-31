<?php
/**
 * ImageProcessor - Utility untuk memproses, resize, compress, dan sanitasi upload image
 */
class ImageProcessor {
    // Konstanta konfigurasi
    private const MAX_FILENAME_LENGTH = 100;
    private const DEFAULT_QUALITY = 85;
    private const MAX_WIDTH = 1920;
    private const MAX_HEIGHT = 1920;

    /**
     * Sanitasi nama file untuk keamanan
     * - Menghapus karakter berbahaya
     * - Membatasi panjang nama file
     * - Mengubah ke lowercase
     *
     * @param string $filename Nama file asli
     * @return string Nama file yang sudah disanitasi
     */
    public static function sanitizeFilename($filename) {
        // Hapus path directory untuk keamanan (path traversal attack)
        $filename = basename($filename);

        // Pisahkan nama dan ekstensi
        $pathinfo = pathinfo($filename);
        $basename = $pathinfo['filename'] ?? 'file';
        $extension = isset($pathinfo['extension']) ? strtolower($pathinfo['extension']) : '';

        // Hapus karakter berbahaya dan tidak valid untuk filesystem
        // Hanya izinkan alphanumeric, dash, underscore
        $basename = preg_replace('/[^a-zA-Z0-9_-]/', '_', $basename);

        // Hapus multiple underscore berturut-turut
        $basename = preg_replace('/_+/', '_', $basename);

        // Trim underscore di awal dan akhir
        $basename = trim($basename, '_');

        // Jika kosong setelah sanitasi, gunakan default
        if (empty($basename)) {
            $basename = 'file';
        }

        // Batasi panjang nama file (tanpa ekstensi)
        if (strlen($basename) > self::MAX_FILENAME_LENGTH) {
            $basename = substr($basename, 0, self::MAX_FILENAME_LENGTH);
        }

        // Gabungkan kembali dengan ekstensi
        $sanitized = !empty($extension) ? $basename . '.' . $extension : $basename;

        return strtolower($sanitized);
    }

    /**
     * Generate nama file yang unik dan aman
     *
     * @param string $originalFilename Nama file asli
     * @param string $prefix Prefix untuk nama file (opsional)
     * @return string Nama file yang unik
     */
    public static function generateUniqueFilename($originalFilename, $prefix = '') {
        $pathinfo = pathinfo($originalFilename);
        $extension = isset($pathinfo['extension']) ? strtolower($pathinfo['extension']) : 'jpg';

        // Sanitasi prefix jika ada
        if (!empty($prefix)) {
            $prefix = preg_replace('/[^a-zA-Z0-9]/', '', $prefix);
            $prefix = substr($prefix, 0, 20); // Batasi panjang prefix
            $prefix .= '_';
        }

        // Generate nama unik: prefix + uniqid + timestamp + extension
        $uniqueName = $prefix . uniqid('img_', true) . '_' . time() . '.' . $extension;

        return $uniqueName;
    }

    /**
     * Resize dan compress image
     *
     * @param string $sourcePath Path file sumber
     * @param string $destPath Path file tujuan
     * @param int $maxWidth Lebar maksimal (default 1920px)
     * @param int $maxHeight Tinggi maksimal (default 1920px)
     * @param int $quality Kualitas kompresi 0-100 (default 85)
     * @return bool Success status
     */
    public static function resizeAndCompress($sourcePath, $destPath, $maxWidth = null, $maxHeight = null, $quality = null) {
        if (!file_exists($sourcePath)) {
            error_log("ImageProcessor: Source file not found: $sourcePath");
            return false;
        }

        $maxWidth = $maxWidth ?? self::MAX_WIDTH;
        $maxHeight = $maxHeight ?? self::MAX_HEIGHT;
        $quality = $quality ?? self::DEFAULT_QUALITY;

        // Validasi parameter
        if ($maxWidth <= 0 || $maxHeight <= 0) {
            error_log("ImageProcessor: Invalid dimensions");
            return false;
        }

        if ($quality < 0 || $quality > 100) {
            $quality = self::DEFAULT_QUALITY;
        }

        // Dapatkan informasi image
        $imageInfo = @getimagesize($sourcePath);
        if (!$imageInfo) {
            error_log("ImageProcessor: Failed to get image info for: $sourcePath");
            return false;
        }

        list($originalWidth, $originalHeight, $imageType) = $imageInfo;

        // Load image berdasarkan tipe
        $sourceImage = self::loadImage($sourcePath, $imageType);
        if (!$sourceImage) {
            error_log("ImageProcessor: Failed to load image: $sourcePath");
            return false;
        }

        // Hitung dimensi baru dengan mempertahankan aspect ratio
        $dimensions = self::calculateDimensions($originalWidth, $originalHeight, $maxWidth, $maxHeight);
        $newWidth = $dimensions['width'];
        $newHeight = $dimensions['height'];

        // Jika tidak perlu resize (ukuran sudah kecil), tetap compress
        if ($newWidth === $originalWidth && $newHeight === $originalHeight) {
            // Langsung compress tanpa resize
            $result = self::saveImage($sourceImage, $destPath, $imageType, $quality);
            imagedestroy($sourceImage);
            return $result;
        }

        // Create new image dengan dimensi baru
        $newImage = imagecreatetruecolor($newWidth, $newHeight);
        if (!$newImage) {
            imagedestroy($sourceImage);
            error_log("ImageProcessor: Failed to create new image");
            return false;
        }

        // Preserve transparency untuk PNG dan GIF
        if ($imageType === IMAGETYPE_PNG || $imageType === IMAGETYPE_GIF) {
            imagealphablending($newImage, false);
            imagesavealpha($newImage, true);
            $transparent = imagecolorallocatealpha($newImage, 255, 255, 255, 127);
            imagefilledrectangle($newImage, 0, 0, $newWidth, $newHeight, $transparent);
        }

        // Resize image dengan resampling (kualitas lebih baik)
        $resized = imagecopyresampled(
            $newImage, $sourceImage,
            0, 0, 0, 0,
            $newWidth, $newHeight,
            $originalWidth, $originalHeight
        );

        if (!$resized) {
            imagedestroy($sourceImage);
            imagedestroy($newImage);
            error_log("ImageProcessor: Failed to resize image");
            return false;
        }

        // Save image dengan kompresi
        $result = self::saveImage($newImage, $destPath, $imageType, $quality);

        // Cleanup
        imagedestroy($sourceImage);
        imagedestroy($newImage);

        if ($result) {
            error_log("ImageProcessor: Successfully processed image: $sourcePath -> $destPath");
        }

        return $result;
    }

    /**
     * Load image berdasarkan tipe
     *
     * @param string $path Path file
     * @param int $imageType Tipe image (IMAGETYPE_*)
     * @return resource|false Image resource atau false
     */
    private static function loadImage($path, $imageType) {
        switch ($imageType) {
            case IMAGETYPE_JPEG:
                return @imagecreatefromjpeg($path);
            case IMAGETYPE_PNG:
                return @imagecreatefrompng($path);
            case IMAGETYPE_GIF:
                return @imagecreatefromgif($path);
            case IMAGETYPE_WEBP:
                // WebP support (PHP >= 7.0)
                if (function_exists('imagecreatefromwebp')) {
                    return @imagecreatefromwebp($path);
                }
                error_log("ImageProcessor: WebP not supported");
                return false;
            default:
                error_log("ImageProcessor: Unsupported image type: $imageType");
                return false;
        }
    }

    /**
     * Save image dengan kompresi
     *
     * @param resource $image Image resource
     * @param string $path Path tujuan
     * @param int $imageType Tipe image
     * @param int $quality Kualitas kompresi
     * @return bool Success status
     */
    private static function saveImage($image, $path, $imageType, $quality) {
        // Ensure directory exists
        $dir = dirname($path);
        if (!file_exists($dir)) {
            if (!mkdir($dir, 0755, true)) {
                error_log("ImageProcessor: Failed to create directory: $dir");
                return false;
            }
        }

        switch ($imageType) {
            case IMAGETYPE_JPEG:
                return @imagejpeg($image, $path, $quality);

            case IMAGETYPE_PNG:
                // PNG quality: 0 (no compression) to 9 (max compression)
                // Convert JPEG quality (0-100) to PNG compression (0-9)
                $pngQuality = (int)((100 - $quality) / 11.11);
                $pngQuality = max(0, min(9, $pngQuality));
                return @imagepng($image, $path, $pngQuality);

            case IMAGETYPE_GIF:
                return @imagegif($image, $path);

            case IMAGETYPE_WEBP:
                if (function_exists('imagewebp')) {
                    return @imagewebp($image, $path, $quality);
                }
                // Fallback ke JPEG jika WebP tidak didukung
                error_log("ImageProcessor: WebP not supported, saving as JPEG");
                $path = preg_replace('/\.webp$/i', '.jpg', $path);
                return @imagejpeg($image, $path, $quality);

            default:
                error_log("ImageProcessor: Cannot save unsupported image type: $imageType");
                return false;
        }
    }

    /**
     * Hitung dimensi baru dengan mempertahankan aspect ratio
     *
     * @param int $originalWidth Lebar asli
     * @param int $originalHeight Tinggi asli
     * @param int $maxWidth Lebar maksimal
     * @param int $maxHeight Tinggi maksimal
     * @return array ['width' => int, 'height' => int]
     */
    private static function calculateDimensions($originalWidth, $originalHeight, $maxWidth, $maxHeight) {
        // Jika image sudah kecil dari max, tidak perlu resize
        if ($originalWidth <= $maxWidth && $originalHeight <= $maxHeight) {
            return [
                'width' => $originalWidth,
                'height' => $originalHeight
            ];
        }

        // Hitung ratio
        $widthRatio = $maxWidth / $originalWidth;
        $heightRatio = $maxHeight / $originalHeight;

        // Gunakan ratio yang lebih kecil untuk memastikan tidak melebihi batas
        $ratio = min($widthRatio, $heightRatio);

        return [
            'width' => (int)round($originalWidth * $ratio),
            'height' => (int)round($originalHeight * $ratio)
        ];
    }

    /**
     * Validasi file upload adalah image yang valid
     *
     * @param array $file File dari $_FILES
     * @return bool True jika valid
     */
    public static function isValidImage($file) {
        if (!isset($file['tmp_name']) || !file_exists($file['tmp_name'])) {
            return false;
        }

        // Cek dengan getimagesize (lebih aman dari cek mime type saja)
        $imageInfo = @getimagesize($file['tmp_name']);
        if (!$imageInfo) {
            return false;
        }

        $allowedTypes = [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_GIF, IMAGETYPE_WEBP];
        return in_array($imageInfo[2], $allowedTypes, true);
    }

    /**
     * Dapatkan ukuran file dalam bytes setelah diproses
     *
     * @param string $path Path file
     * @return int|false Ukuran file atau false jika gagal
     */
    public static function getFileSize($path) {
        if (!file_exists($path)) {
            return false;
        }
        return @filesize($path);
    }
}
?>
