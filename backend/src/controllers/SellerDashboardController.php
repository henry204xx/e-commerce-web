<?php
class SellerDashboardController extends Controller {
    private $storeModel;
    private $productModel;
    private $orderModel;

    public function __construct() {
        $this->storeModel = new SellerStore();
        $this->productModel = new Product();
        $this->orderModel = new Order();
    }

    private function validateStoreDescription($rawDescription) {
        if (is_array($rawDescription)) {
            return 'Deskripsi toko tidak valid.';
        }

        $plainDescription = trim(strip_tags($rawDescription ?? ''));
        $length = function_exists('mb_strlen') ? mb_strlen($plainDescription) : strlen($plainDescription);

        if ($plainDescription === '') {
            return 'Deskripsi toko wajib diisi.';
        }

        if ($length > 1000) {
            return 'Deskripsi toko tidak boleh lebih dari 1000 karakter.';
        }

        return null;
    }

    public function show() {
        $userId = $_SESSION['user_id'] ?? null;
        if (!$userId) {
            Response::error('Unauthorized', 401);
            return;
        }

        $store = $this->storeModel->findByUserId($userId);
        if (!$store) {
            Response::error('Store not found', 404);
            return;
        }

        $totalProducts = $this->productModel->countByStore($store['store_id']);
        $lowStockProducts = $this->productModel->countLowStockByStore($store['store_id']);
        $pendingOrders = $this->orderModel->countByStoreAndStatuses($store['store_id'], ['waiting_approval']);
        $totalRevenue = $this->orderModel->sumCompletedRevenue($store['store_id']);
        $lowStockList = $this->productModel->getLowStockProducts($store['store_id']);

        Response::success('Dashboard data', [
            'store' => [
                'store_id' => (int)$store['store_id'],
                'store_name' => InputSanitizer::sanitizeText($store['store_name']),
                'store_description' => $store['store_description'],
                'store_description_plain' => HTMLSanitizer::toPlainText($store['store_description']),
                'store_logo_path' => $store['store_logo_path'],
                'balance' => isset($store['balance']) ? (int)$store['balance'] : 0,
                'created_at' => $store['created_at']
            ],
            'stats' => [
                'total_products' => $totalProducts,
                'pending_orders' => $pendingOrders,
                'low_stock_products' => $lowStockProducts,
                'total_revenue' => $totalRevenue
            ],
            'low_stock_list' => array_map(function ($item) {
                return [
                    'product_id' => (int)$item['product_id'],
                    'product_name' => InputSanitizer::sanitizeText($item['product_name']),
                    'stock' => (int)$item['stock']
                ];
            }, $lowStockList)
        ]);
    }

    public function export() {
        $userId = $_SESSION['user_id'] ?? null;
        if (!$userId) {
            Response::error('Unauthorized', 401);
            return;
        }

        $store = $this->storeModel->findByUserId($userId);
        if (!$store) {
            Response::error('Store not found', 404);
            return;
        }

        $formatParam = strtolower($_GET['format'] ?? 'csv');
        $format = 'csv';
        if (in_array($formatParam, ['excel', 'xls', 'xlsx'], true)) {
            $format = 'excel';
        } elseif ($formatParam !== 'csv') {
            Response::error('Format file tidak didukung', 422);
            return;
        }

        $filters = [
            'statuses' => ['received'],
            'date_type' => 'received'
        ];

        $dateFromRaw = $_GET['date_from'] ?? null;
        $dateToRaw = $_GET['date_to'] ?? null;
        $periodLabel = 'Semua riwayat order';

        try {
            $timezone = new DateTimeZone('Asia/Jakarta');
            $dateFrom = null;
            $dateTo = null;

            if ($dateFromRaw) {
                $dateFrom = DateTime::createFromFormat('Y-m-d', $dateFromRaw, $timezone);
                if (!$dateFrom) {
                    throw new InvalidArgumentException('Tanggal mulai tidak valid');
                }
                $dateFrom->setTime(0, 0, 0);
                $filters['date_from'] = $dateFrom->format('Y-m-d H:i:s');
            }

            if ($dateToRaw) {
                $dateTo = DateTime::createFromFormat('Y-m-d', $dateToRaw, $timezone);
                if (!$dateTo) {
                    throw new InvalidArgumentException('Tanggal selesai tidak valid');
                }
                $dateTo->setTime(23, 59, 59);
                $filters['date_to'] = $dateTo->format('Y-m-d H:i:s');
            }

            if ($dateFrom && $dateTo && $dateFrom > $dateTo) {
                throw new InvalidArgumentException('Rentang tanggal tidak valid');
            }

            if ($dateFrom && $dateTo) {
                $periodLabel = $dateFrom->format('d M Y') . ' - ' . $dateTo->format('d M Y');
            } elseif ($dateFrom) {
                $periodLabel = 'Sejak ' . $dateFrom->format('d M Y');
            } elseif ($dateTo) {
                $periodLabel = 'Hingga ' . $dateTo->format('d M Y');
            }
        } catch (InvalidArgumentException $exception) {
            Response::error($exception->getMessage(), 422);
            return;
        }

        $performance = $this->orderModel->getPerformanceSummary($store['store_id'], $filters);

        $totalOrders = 0;
        $totalQuantity = 0;
        $totalRevenue = 0;
        $totalInventoryValue = 0;
        $totalProducts = count($performance);
        $productsWithOrders = 0;
        $storeBalance = isset($store['balance']) ? (int)$store['balance'] : 0;

        $topRevenueProduct = null;
        $topQuantityProduct = null;

        $rows = [];

        $handle = fopen('php://temp', 'w+');
        if (!$handle) {
            Response::error('Gagal menyiapkan file ekspor', 500);
            return;
        }

        fwrite($handle, "\xEF\xBB\xBF");

        $exportTime = new DateTime('now', new DateTimeZone('Asia/Jakarta'));
        fputcsv($handle, ['Nama Toko', InputSanitizer::sanitizeText($store['store_name'])]);
        fputcsv($handle, ['Periode Data (Tanggal Diterima)', $periodLabel]);
        fputcsv($handle, ['Status Order', 'Hanya order yang diterima (RECEIVED)']);
        fputcsv($handle, ['Diekspor Pada', $exportTime->format('d M Y H:i:s T')]);
        fputcsv($handle, []);

        fputcsv($handle, [
            'ID Produk',
            'Nama Produk',
            'Status Produk',
            'Harga (IDR)',
            'Stok Saat Ini',
            'Nilai Persediaan (IDR)',
            'Total Order Diterima',
            'Total Produk Terjual (Diterima)',
            'Rata-rata Item per Order',
            'Total Pendapatan Diterima (IDR)',
            'Pendapatan per Order (IDR)',
            'Kontribusi Pendapatan (%)',
            'Order Terakhir Diterima'
        ]);

        foreach ($performance as $row) {
            $totalOrders += $row['total_orders'];
            $totalQuantity += $row['total_quantity'];
            $totalRevenue += $row['total_revenue'];

            if ($row['total_orders'] > 0) {
                $productsWithOrders++;
            }

            $inventoryValue = (int)$row['price'] * (int)$row['stock'];
            $totalInventoryValue += $inventoryValue;

            $averageItemsPerOrder = $row['total_orders'] > 0 ? $row['total_quantity'] / $row['total_orders'] : 0;
            $revenuePerOrder = $row['total_orders'] > 0 ? $row['total_revenue'] / $row['total_orders'] : 0;

            $lastOrderDate = '-';
            if (!empty($row['last_order_at'])) {
                try {
                    $lastOrder = new DateTime($row['last_order_at']);
                    $lastOrder->setTimezone(new DateTimeZone('Asia/Jakarta'));
                    $lastOrderDate = $lastOrder->format('d M Y H:i');
                } catch (Exception $e) {
                    $lastOrderDate = $row['last_order_at'];
                }
            }

            $statusLabel = $row['status'] === 'ACTIVE' ? 'Aktif' : 'Nonaktif';

            if ($topRevenueProduct === null || $row['total_revenue'] > $topRevenueProduct['total_revenue']) {
                $topRevenueProduct = $row;
            }

            if ($topQuantityProduct === null || $row['total_quantity'] > $topQuantityProduct['total_quantity']) {
                $topQuantityProduct = $row;
            }

            $rows[] = [
                'product_id' => $row['product_id'],
                'product_name' => InputSanitizer::sanitizeText($row['product_name']),
                'status_label' => $statusLabel,
                'price' => (int)$row['price'],
                'stock' => (int)$row['stock'],
                'inventory_value' => $inventoryValue,
                'total_orders' => (int)$row['total_orders'],
                'total_quantity' => (int)$row['total_quantity'],
                'average_items' => $averageItemsPerOrder,
                'total_revenue' => (int)$row['total_revenue'],
                'revenue_per_order' => $revenuePerOrder,
                'last_order' => $lastOrderDate
            ];
        }

        $averageOrderValue = $totalOrders > 0 ? $totalRevenue / $totalOrders : 0;
        $aggregateAverageItems = $totalOrders > 0 ? $totalQuantity / $totalOrders : 0;
        $productsWithoutOrders = max(0, $totalProducts - $productsWithOrders);

        foreach ($rows as &$row) {
            $row['revenue_share'] = $totalRevenue > 0 ? ($row['total_revenue'] / $totalRevenue) * 100 : 0;
        }
        unset($row);

        foreach ($rows as $row) {
            fputcsv($handle, [
                $row['product_id'],
                $row['product_name'],
                $row['status_label'],
                number_format($row['price'], 0, ',', '.'),
                $row['stock'],
                number_format($row['inventory_value'], 0, ',', '.'),
                $row['total_orders'],
                $row['total_quantity'],
                number_format($row['average_items'], 2, ',', '.'),
                number_format($row['total_revenue'], 0, ',', '.'),
                number_format($row['revenue_per_order'], 0, ',', '.'),
                number_format($row['revenue_share'], 2, ',', '.') . '%',
                $row['last_order']
            ]);
        }

        fputcsv($handle, []);
        fputcsv($handle, [
            'TOTAL',
            '',
            '',
            '',
            '',
            number_format($totalInventoryValue, 0, ',', '.'),
            $totalOrders,
            $totalQuantity,
            number_format($aggregateAverageItems, 2, ',', '.'),
            number_format($totalRevenue, 0, ',', '.'),
            number_format($averageOrderValue, 0, ',', '.'),
            $totalRevenue > 0 ? '100%' : '0%',
            ''
        ]);

        fputcsv($handle, []);
        fputcsv($handle, ['Ringkasan Insight (Hanya Order RECEIVED)', 'Nilai']);
        fputcsv($handle, ['Total Produk Dianalisis', $totalProducts]);
        fputcsv($handle, ['Produk Memiliki Order Diterima', $productsWithOrders]);
        fputcsv($handle, ['Produk Tanpa Order Diterima', $productsWithoutOrders]);
        fputcsv($handle, ['Total Order Diterima', $totalOrders]);
        fputcsv($handle, ['Total Unit Terjual (Diterima)', $totalQuantity]);
        fputcsv($handle, ['Total Pendapatan Diterima (Masuk ke Saldo)', number_format($totalRevenue, 0, ',', '.')]);
        fputcsv($handle, ['Saldo Toko Saat Ini', number_format($storeBalance, 0, ',', '.')]);
        fputcsv($handle, ['Nilai Persediaan Saat Ini', number_format($totalInventoryValue, 0, ',', '.')]);
        fputcsv($handle, ['Average Order Value (Order Diterima)', number_format($averageOrderValue, 0, ',', '.')]);
        fputcsv($handle, ['Rata-rata Unit per Order (Order Diterima)', number_format($aggregateAverageItems, 2, ',', '.')]);

        if ($topRevenueProduct && $topRevenueProduct['total_revenue'] > 0) {
            $topRevenueShare = $totalRevenue > 0 ? ($topRevenueProduct['total_revenue'] / $totalRevenue) * 100 : 0;
            fputcsv($handle, [
                'Produk Pendapatan Tertinggi',
                InputSanitizer::sanitizeText($topRevenueProduct['product_name'])
                    . ' (Rp' . number_format($topRevenueProduct['total_revenue'], 0, ',', '.')
                    . ', ' . number_format($topRevenueShare, 2, ',', '.') . '% dari total)'
            ]);
        }

        if ($topQuantityProduct && $topQuantityProduct['total_quantity'] > 0) {
            fputcsv($handle, [
                'Produk Terjual Terbanyak',
                InputSanitizer::sanitizeText($topQuantityProduct['product_name'])
                    . ' (' . $topQuantityProduct['total_quantity'] . ' unit)'
            ]);
        }

        rewind($handle);
        $csvContent = stream_get_contents($handle);
        fclose($handle);

        $slug = strtolower(preg_replace('/[^a-zA-Z0-9]+/', '-', InputSanitizer::sanitizeText($store['store_name'])));
        $slug = trim($slug, '-');
        if ($slug === '') {
            $slug = 'store';
        }

        $extension = $format === 'excel' ? '.xls' : '.csv';
        $filename = 'store-performance-' . $slug . '-' . $exportTime->format('Ymd-His') . $extension;
        $contentType = $format === 'excel' ? 'application/vnd.ms-excel; charset=utf-8' : 'text/csv; charset=utf-8';

        Response::download($filename, $csvContent, $contentType);
    }

    public function update() {
        $userId = $_SESSION['user_id'] ?? null;
        if (!$userId) {
            Response::error('Unauthorized', 401);
            return;
        }

        $store = $this->storeModel->findByUserId($userId);
        if (!$store) {
            Response::error('Store not found', 404);
            return;
        }

        $contentType = $_SERVER['CONTENT_TYPE'] ?? '';
        if (strpos($contentType, 'multipart/form-data') !== false) {
            $data = $_POST;
            $file = $_FILES['store_logo'] ?? null;
        } else {
            $data = json_decode(file_get_contents('php://input'), true) ?? [];
            $file = null;
        }

        $rules = [
            'store_name' => ['required', 'max:100'],
            'store_description' => ['required']
        ];

        $errors = Validator::validate($data, $rules);

        if (!isset($errors['store_name']) && isset($data['store_name'])) {
            $storeName = trim((string)$data['store_name']);
            $storeNameLength = function_exists('mb_strlen') ? mb_strlen($storeName) : strlen($storeName);

            if ($storeNameLength > 100) {
                $errors['store_name'] = 'Nama toko tidak boleh lebih dari 100 karakter.';
            }
        }

        if (!isset($errors['store_description'])) {
            $descriptionError = $this->validateStoreDescription($data['store_description'] ?? '');
            if ($descriptionError !== null) {
                $errors['store_description'] = $descriptionError;
            }
        }

        if (!empty($errors)) {
            Response::error('Validation failed', 422, ['errors' => $errors]);
            return;
        }

        $logoPath = $store['store_logo_path'];
        if ($file && $file['error'] === UPLOAD_ERR_OK) {
            $validation = Validator::validateFile(
                $file,
                ['image'],
                Config::getInstance()->get('max_upload_size'),
                ['jpg', 'jpeg', 'png', 'webp']
            );
            if (!$validation['valid']) {
                Response::error('Invalid file', 422, ['errors' => ['store_logo' => $validation['message']]]);
                return;
            }
            $uploaded = $this->uploadFile($file, 'stores');
            if (!$uploaded) {
                Response::error('Failed to upload file', 500);
                return;
            }
            if ($logoPath) {
                $storedPath = dirname(__DIR__) . $logoPath;
                if (file_exists($storedPath)) {
                    unlink($storedPath);
                }
            }
            $logoPath = $uploaded;
        }

        try {
            $updated = $this->storeModel->updateStore($store['store_id'], [
                'store_name' => InputSanitizer::sanitizeText($data['store_name']),
                'store_description' => HTMLSanitizer::sanitize($data['store_description']),
                'store_logo_path' => $logoPath
            ]);

            if (!$updated) {
                Response::error('Failed to update store', 500);
                return;
            }
        } catch (Exception $e) {
            Response::error($e->getMessage(), 422);
            return;
        }

        $freshStore = $this->storeModel->findById($store['store_id']);

        Response::success('Store updated', [
            'store' => [
                'store_id' => (int)$freshStore['store_id'],
                'store_name' => InputSanitizer::sanitizeText($freshStore['store_name']),
                'store_description' => $freshStore['store_description'],
                'store_description_plain' => HTMLSanitizer::toPlainText($freshStore['store_description']),
                'store_logo_path' => $freshStore['store_logo_path'],
                'balance' => isset($freshStore['balance']) ? (int)$freshStore['balance'] : 0,
                'created_at' => $freshStore['created_at']
            ]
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
