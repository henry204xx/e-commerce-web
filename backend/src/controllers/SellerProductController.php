<?php
class SellerProductController extends Controller {
    private const MAX_INT_32 = 2147483647;
    private $storeModel;
    private $productModel;
    private $categoryModel;

    public function __construct() {
        $this->storeModel = new SellerStore();
        $this->productModel = new Product();
        $this->categoryModel = new Category();
    }

    private function validateDescription($rawDescription) {
        if (is_array($rawDescription)) {
            return 'Deskripsi tidak valid.';
        }

        $plainDescription = trim(strip_tags($rawDescription ?? ''));
        $length = function_exists('mb_strlen') ? mb_strlen($plainDescription) : strlen($plainDescription);

        if ($plainDescription === '') {
            return 'Deskripsi wajib diisi.';
        }

        if ($length > 1000) {
            return 'Deskripsi tidak boleh lebih dari 1000 karakter.';
        }

        return null;
    }

    private function resolveStore() {
        $userId = $_SESSION['user_id'] ?? null;
        if (!$userId) {
            Response::error('Unauthorized', 401);
            return null;
        }
        $store = $this->storeModel->findByUserId($userId);
        if (!$store) {
            Response::error('Store not found', 404);
            return null;
        }
        return $store;
    }

    public function index() {
        $store = $this->resolveStore();
        if (!$store) {
            return;
        }

        $query = $_GET ?? [];
        $tab = isset($query['tab']) ? trim($query['tab']) : 'all';

        $filters = [
            'search' => isset($query['search']) ? trim($query['search']) : '',
            'category_id' => isset($query['category_id']) ? (int)$query['category_id'] : null,
            'tab' => $tab,
            'sort_by' => isset($query['sort_by']) ? trim($query['sort_by']) : 'product_name',
            'sort_order' => isset($query['sort_order']) ? trim($query['sort_order']) : 'ASC',
            'page' => isset($query['page']) ? (int)$query['page'] : 1,
            'per_page' => isset($query['per_page']) ? (int)$query['per_page'] : 10
        ];

        // For history tab, use auction-centric query
        if ($tab === 'history') {
            $result = $this->productModel->getAuctionHistoryByStore($store['store_id'], $filters);

            $products = array_map(function ($auction) {
                $categoryNames = [];
                if ($auction['categories']) {
                    $categoryNames = array_map(function ($name) {
                        return InputSanitizer::sanitizeText($name);
                    }, explode(', ', $auction['categories']));
                }
                return [
                    'product_id' => (int)$auction['product_id'],
                    'product_name' => InputSanitizer::sanitizeText($auction['product_name']),
                    'price' => (int)$auction['price'],
                    'stock' => (int)$auction['stock'],
                    'status' => $auction['status'],
                    'main_image_path' => $auction['main_image_path'],
                    'categories' => $categoryNames,
                    'has_auction' => false,
                    'has_active_auction' => false,
                    'seller_has_active_auction' => false,
                    'auction_id' => (int)$auction['auction_id'],
                    'latest_auction_id' => (int)$auction['auction_id'],
                    'latest_auction_status' => $auction['auction_status']
                ];
            }, $result['auctions']);
        } else {
            // For other tabs, use product-centric query
            $result = $this->productModel->getProductsByStore($store['store_id'], $filters);

            $products = array_map(function ($product) {
                $categoryNames = [];
                if ($product['categories']) {
                    $categoryNames = array_map(function ($name) {
                        return InputSanitizer::sanitizeText($name);
                    }, explode(', ', $product['categories']));
                }
                return [
                    'product_id' => (int)$product['product_id'],
                    'product_name' => InputSanitizer::sanitizeText($product['product_name']),
                    'price' => (int)$product['price'],
                    'stock' => (int)$product['stock'],
                    'status' => $product['status'],
                    'main_image_path' => $product['main_image_path'],
                    'categories' => $categoryNames,
                    'has_auction' => (bool)$product['has_auction'],
                    'has_active_auction' => (bool)$product['has_active_auction'],
                    'seller_has_active_auction' => (bool)$product['seller_has_active_auction'],
                    'auction_id' => $product['auction_id'] ? (int)$product['auction_id'] : null,
                    'latest_auction_id' => $product['latest_auction_id'] ? (int)$product['latest_auction_id'] : null,
                    'latest_auction_status' => $product['latest_auction_status'] ?? null
                ];
            }, $result['products']);
        }

        Response::success('Products fetched', [
            'products' => $products,
            'pagination' => $result['pagination']
        ]);
    }

    public function categories() {
        $store = $this->resolveStore();
        if (!$store) {
            return;
        }

        $categories = $this->categoryModel->getAll();
        $data = array_map(function ($category) {
            return [
                'category_id' => (int)$category['category_id'],
                'name' => InputSanitizer::sanitizeText($category['name'])
            ];
        }, $categories);

        Response::success('Categories fetched', [
            'categories' => $data
        ]);
    }

    public function create() {
        $store = $this->resolveStore();
        if (!$store) {
            return;
        }
        $storeId = $store['store_id'];
        $data = $_POST;
        $file = $_FILES['product_image'] ?? null;
        $rules = [
            'product_name' => ['required', 'max:200'],
            'description' => ['required'],
            'category_id' => ['required', 'numeric'],
            'price' => ['required', 'numeric', 'min:1000', 'max_value:' . self::MAX_INT_32],
            'stock' => ['required', 'numeric', 'min:0', 'max_value:' . self::MAX_INT_32],
        ];

        $errors = Validator::validate($data, $rules);
        $descriptionError = $this->validateDescription($data['description'] ?? '');
        if ($descriptionError !== null) {
            $errors['description'] = $descriptionError;
        }
        if (!isset($errors['category_id'])) {
            if (!$this->categoryModel->exists((int)$data['category_id'])) {
                $errors['category_id'] = 'Kategori yang dipilih tidak valid.';
            }
        }

        # Validasi file upload image
        if (!$file || $file['error'] !== UPLOAD_ERR_OK) {
            $errors['product_image'] = 'Foto produk wajib diisi.';
        } else {
            $maxSizeConfig = Config::getInstance()->get('max_upload_size');
            $maxSize = $maxSizeConfig ? (int)$maxSizeConfig : 2097152; // Default 2MB
            $allowedTypes = ['jpg', 'jpeg', 'png', 'webp'];
            $fileValidation = Validator::validateFile($file, ['image'], $maxSize, $allowedTypes);
            
            if (!$fileValidation['valid']) {
                $errors['product_image'] = $fileValidation['message'];
            }
        }

        if (!empty($errors)) {
            Response::error('Validasi gagal', 422, ['errors' => $errors]);
            return;
        }

        $db = Database::getInstance()->getConnection();
        try {
            $db->beginTransaction();
            $imagePath = null;

            // Process image upload dengan resize dan compress
            $config = Config::getInstance();
            $baseDirConfig = $config->get('upload_path');
            $baseDir = $baseDirConfig ? $baseDirConfig : dirname(__DIR__, 2) . '/public/uploads/';
            $folder = 'products';
            $uploadPath = $baseDir . $folder . '/';
            if (!file_exists($uploadPath)) {
                if (!mkdir($uploadPath, 0755, true)) {
                    throw new Exception('Gagal membuat direktori upload.');
                }
            }

            // Validasi bahwa file benar-benar image
            if (!ImageProcessor::isValidImage($file)) {
                throw new Exception('File yang diupload bukan image yang valid.');
            }

            // Generate nama file yang unik dan aman
            $uniqueFilename = ImageProcessor::generateUniqueFilename($file['name'], 'prod');
            $tempDestination = $uploadPath . 'temp_' . $uniqueFilename;
            $finalDestination = $uploadPath . $uniqueFilename;

            // Upload file ke temporary location
            if (!move_uploaded_file($file['tmp_name'], $tempDestination)) {
                throw new Exception('Gagal memindahkan file yang diupload.');
            }

            // Resize dan compress image (max 1200px untuk product images)
            $processed = ImageProcessor::resizeAndCompress(
                $tempDestination,
                $finalDestination,
                1200,  // Max width untuk product image
                1200,  // Max height untuk product image
                85     // Quality
            );

            // Hapus temporary file
            if (file_exists($tempDestination)) {
                @unlink($tempDestination);
            }

            if (!$processed) {
                throw new Exception('Gagal memproses image. Pastikan file adalah gambar yang valid.');
            }

            $imagePath = '/uploads/' . $folder . '/' . $uniqueFilename;

            $productData = [
                'store_id' => $storeId,
                'product_name' => InputSanitizer::sanitizeText($data['product_name']),
                'description' => HTMLSanitizer::sanitize($data['description']),
                'price' => (int)$data['price'],
                'stock' => (int)$data['stock'],
                'main_image_path' => $imagePath
            ];

            $productId = $this->productModel->insertProduct($productData);
            if (!$productId) {
                throw new Exception('Gagal menyimpan produk ke database.');
            }
            $this->productModel->addProductCategory($productId, (int)$data['category_id']);
            $db->commit();
            Response::success('Produk berhasil ditambahkan', ['product_id' => $productId], 201);

        } catch (Exception $e) {
            $db->rollBack();
            // Cleanup uploaded files on error
            if (isset($finalDestination) && file_exists($finalDestination)) {
                @unlink($finalDestination);
            }
            if (isset($tempDestination) && file_exists($tempDestination)) {
                @unlink($tempDestination);
            }

            // Return user-friendly error message
            $errorMsg = $e->getMessage();
            if (strpos($errorMsg, 'upload') !== false || strpos($errorMsg, 'image') !== false) {
                Response::error($errorMsg, 422);
            } else {
                Response::error('Terjadi kesalahan saat menyimpan produk. Silakan coba lagi.', 500);
            }
        }
    }

    public function delete($productId) {
        $store = $this->resolveStore();
        if (!$store) {
            return;
        }

        $productId = (int)$productId;
        if ($productId <= 0) {
            Response::error('Invalid product id', 400);
            return;
        }

        $product = $this->productModel->findByIdAndStore($store['store_id'], $productId);
        if (!$product) {
            Response::error('Product not found', 404);
            return;
        }

        if ($this->productModel->hasActiveOrderDependency($productId)) {
            Response::error('Product is part of active orders', 409);
            return;
        }

        if ($this->productModel->hasActiveAuction($productId)) {
            Response::error('Product has active auction and cannot be deleted', 409);
            return;
        }

        $deleted = $this->productModel->softDelete($productId);
        if (!$deleted) {
            Response::error('Failed to delete product', 500);
            return;
        }

        Response::success('Product deleted');
    }

    public function show($productId) {
        $store = $this->resolveStore();
        if (!$store) {
            return;
        }
        $product = $this->productModel->findByIdAndStore($store['store_id'], (int)$productId);   
        if (!$product) {
            Response::error('Produk tidak ditemukan', 404);
            return;
        }      
        $product['product_name'] = InputSanitizer::sanitizeText($product['product_name']);
        Response::success('Produk ditemukan', $product);
    }

    public function update($productId) {
        $store = $this->resolveStore();
        if (!$store) {
            return;
        }
        $productId = (int)$productId;
        $oldProduct = $this->productModel->findByIdAndStore($store['store_id'], $productId);
        if (!$oldProduct) {
            Response::error('Produk tidak ditemukan', 404);
            return;
        }

        if ($this->productModel->hasActiveAuction($productId)) {
            Response::error('Product has active auction and cannot be edited', 409);
            return;
        }
        $data = $_POST;
        $file = $_FILES['product_image'] ?? null;

        // Validasi Input
        $rules = [
            'product_name' => ['required', 'max:200'],
            'description' => ['required'],
            'category_id' => ['required', 'numeric'],
            'price' => ['required', 'numeric', 'min:1000', 'max_value:' . self::MAX_INT_32],
            'stock' => ['required', 'numeric', 'min:0', 'max_value:' . self::MAX_INT_32],
        ];
        $errors = Validator::validate($data, $rules);
        $descriptionError = $this->validateDescription($data['description'] ?? '');
        if ($descriptionError !== null) {
            $errors['description'] = $descriptionError;
        }

        // Validasi Kategori
        if (!isset($errors['category_id']) && !$this->categoryModel->exists((int)$data['category_id'])) {
            $errors['category_id'] = 'Kategori yang dipilih tidak valid.';
        }

        // Validasi File 
        $newImagePath = $oldProduct['main_image_path']; // Default = path lama
        $newFileDestination = null; // Path server untuk file baru

        if ($file && $file['error'] === UPLOAD_ERR_OK) {
            $maxSizeConfig = Config::getInstance()->get('max_upload_size');
            $maxSize = $maxSizeConfig ? (int)$maxSizeConfig : 2097152; // 2MB
            $allowedTypes = ['jpg', 'jpeg', 'png', 'webp'];
            $fileValidation = Validator::validateFile($file, ['image'], $maxSize, $allowedTypes);
            
            if (!$fileValidation['valid']) {
                $errors['product_image'] = $fileValidation['message'];
            }
        }
        if (!empty($errors)) {
            Response::error('Validasi gagal', 422, ['errors' => $errors]);
            return;
        }
        $db = Database::getInstance()->getConnection();
        
        try {
            $db->beginTransaction();

            if ($file && $file['error'] === UPLOAD_ERR_OK) {
                // Validasi bahwa file benar-benar image
                if (!ImageProcessor::isValidImage($file)) {
                    throw new Exception('File yang diupload bukan image yang valid.');
                }

                $config = Config::getInstance();
                $baseDirConfig = $config->get('upload_path');
                $baseDir = $baseDirConfig ? $baseDirConfig : dirname(__DIR__, 2) . '/public/uploads/';
                $folder = 'products';
                $uploadPath = $baseDir . $folder . '/';
                if (!file_exists($uploadPath)) {
                    mkdir($uploadPath, 0755, true);
                }

                // Generate nama file yang unik dan aman
                $uniqueFilename = ImageProcessor::generateUniqueFilename($file['name'], 'prod');
                $tempDestination = $uploadPath . 'temp_' . $uniqueFilename;
                $newFileDestination = $uploadPath . $uniqueFilename;

                // Upload file ke temporary location
                if (!move_uploaded_file($file['tmp_name'], $tempDestination)) {
                    throw new Exception('Gagal memindahkan file yang diupload.');
                }

                // Resize dan compress image
                $processed = ImageProcessor::resizeAndCompress(
                    $tempDestination,
                    $newFileDestination,
                    1200,  // Max width untuk product image
                    1200,  // Max height untuk product image
                    85     // Quality
                );

                // Hapus temporary file
                if (file_exists($tempDestination)) {
                    @unlink($tempDestination);
                }

                if (!$processed) {
                    throw new Exception('Gagal memproses image. Pastikan file adalah gambar yang valid.');
                }

                $newImagePath = '/uploads/' . $folder . '/' . $uniqueFilename;
            }
            $productData = [
                'product_name' => InputSanitizer::sanitizeText($data['product_name']),
                'description' => HTMLSanitizer::sanitize($data['description']),
                'price' => (int)$data['price'],
                'stock' => (int)$data['stock'],
                'main_image_path' => $newImagePath // Path baru (jika ada) atau path lama
            ];
            // Update Produk
            $this->productModel->updateProduct($productId, $productData);

            // Update Kategori (jika berubah)
            $newCategoryId = (int)$data['category_id'];
            if ($newCategoryId !== (int)$oldProduct['category_id']) {
                $this->productModel->updateProductCategory($productId, $newCategoryId);
            }
            $db->commit();

            // Hapus file lama jika upload baru sukses
            if ($newFileDestination && $oldProduct['main_image_path']) {
                $oldServerPath = dirname(__DIR__, 2) . '/public' . $oldProduct['main_image_path'];
                if (file_exists($oldServerPath)) {
                    @unlink($oldServerPath);
                }
            }
            Response::success('Produk berhasil diupdate', ['product_id' => $productId]);

        } catch (Exception $e) {
            $db->rollBack();
            // Cleanup uploaded files on error
            if (isset($newFileDestination) && file_exists($newFileDestination)) {
                @unlink($newFileDestination);
            }
            if (isset($tempDestination) && file_exists($tempDestination)) {
                @unlink($tempDestination);
            }

            // Return user-friendly error message
            $errorMsg = $e->getMessage();
            if (strpos($errorMsg, 'upload') !== false || strpos($errorMsg, 'image') !== false) {
                Response::error($errorMsg, 422);
            } else {
                Response::error('Terjadi kesalahan saat mengupdate produk. Silakan coba lagi.', 500);
            }
        }
    }
}
?>
