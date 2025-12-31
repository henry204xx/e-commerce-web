<?php

class AuctionController extends Controller {
    private $auctionModel;
    private $productModel;

    public function __construct() {
        $this->auctionModel = new Auction();
        $this->productModel = new Product();
    }

    public function index() {
        try {
          
            $status = $_GET['status'] ?? null;
            $search = $_GET['search'] ?? null;
            $page = isset($_GET['page']) ? max(1, intval($_GET['page'])) : 1;
            $limit = isset($_GET['limit']) ? max(1, min(100, intval($_GET['limit']))) : 12;

            if ($status && !in_array($status, ['active', 'scheduled', 'ended'])) {
                Response::error('Invalid status parameter', 400);
                return;
            }

            $result = $this->auctionModel->getAll($status, $search, $page, $limit);

            Response::success('Auctions retrieved successfully', $result);

        } catch (Exception $e) {
            error_log('Error in AuctionController::index: ' . $e->getMessage());
            Response::error('An error occurred while fetching auctions', 500);
        }
    }

    public function create() {
        try {
            $data = json_decode(file_get_contents('php://input'), true);
            
            // Get user ID from session
            $userId = $_SESSION['user_id'] ?? null;
            if (!$userId) {
                Response::error('User not authenticated', 401);
                return;
            }

            // Validate required fields
            if (empty($data['product_id'])) {
                Response::error('Product ID is required', 422);
                return;
            }

            if (empty($data['start_time'])) {
                Response::error('Start time is required', 422);
                return;
            }

            if (empty($data['quantity']) || !is_numeric($data['quantity'])) {
                Response::error('Quantity is required and must be a number', 422);
                return;
            }

            if (empty($data['min_increment']) || !is_numeric($data['min_increment'])) {
                Response::error('Minimum increment is required and must be a number', 422);
                return;
            }

            if (empty($data['starting_price']) || !is_numeric($data['starting_price'])) {
                Response::error('Starting price is required and must be a number', 422);
                return;
            }

            // Verify product belongs to seller
            $product = $this->productModel->getProductById((int)$data['product_id']);
            
            if (!$product) {
                Response::error('Product not found', 404);
                return;
            }

            $storeModel = new SellerStore();
            $store = $storeModel->findById($product['store']['id']);
            
            if (!$store) {
                Response::error('Store not found', 404);
                return;
            }

            if ($store['user_id'] != $userId) {
                Response::error('You do not have permission to create auction for this product', 403);
                return;
            }

            $existingAuction = $this->auctionModel->findByProductId((int)$data['product_id']);
            if ($existingAuction) {
                Response::error('An active auction already exists for this product', 409);
                return;
            }

            $startingPrice = (int)$data['starting_price'];
            $minIncrement = (int)$data['min_increment'];
            $quantity = (int)$data['quantity'];

            if ($startingPrice <= 0) {
                Response::error('Starting price must be greater than 0', 422);
                return;
            }

            if ($minIncrement <= 0) {
                Response::error('Minimum increment must be greater than 0', 422);
                return;
            }

            if ($quantity <= 0) {
                Response::error('Quantity must be greater than 0', 422);
                return;
            }

            if ($quantity > $product['stock']) {
                Response::error('Quantity exceeds available stock', 422);
                return;
            }

            $timezone = new DateTimeZone('Asia/Jakarta');
            $startTime = $data['start_time'];
            

            $date = DateTime::createFromFormat('Y-m-d\TH:i', $startTime, $timezone);
            if (!$date) {
                $date = DateTime::createFromFormat('Y-m-d\TH:i:s', $startTime, $timezone);
            }
            
            if (!$date) {
                Response::error('Invalid start time format', 422);
                return;
            }

            $formattedStartTime = $date->format('Y-m-d H:i:s');

            if ($date <= new DateTime('now', $timezone)) {
                Response::error('Start time must be in the future', 422);
                return;
            }

            $auctionId = $this->auctionModel->create(
                (int)$data['product_id'],
                $startingPrice,
                $minIncrement,
                $quantity,
                $formattedStartTime
            );

            if ($auctionId) {
                error_log("Auction #{$auctionId} successfully created for product #{$data['product_id']} by seller #{$userId}");
                Response::success('Auction created successfully', ['auction_id' => $auctionId]);
            } else {
                error_log("Failed to create auction for product #{$data['product_id']} by seller #{$userId}");
                Response::error('Failed to create auction', 500);
            }

        } catch (Exception $e) {
            error_log('Exception in AuctionController::create: ' . $e->getMessage());
            Response::error('An error occurred while creating the auction', 500);
        }
    }

    public function getByProduct($productId) {
        try {
            $auction = $this->auctionModel->findByProductId($productId);

            if ($auction) {
                Response::success('Auction found', [
                    'has_auction' => true,
                    'auction' => $auction
                ]);
            } else {
                Response::success('No auction found', [
                    'has_auction' => false,
                    'auction' => null
                ]);
            }

        } catch (Exception $e) {
            error_log('Error in AuctionController::getByProduct: ' . $e->getMessage());
            Response::error('An error occurred while fetching the auction', 500);
        }
    }
}
