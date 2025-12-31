<?php
$router->post('/api/auth/login', [AuthController::class, 'login'], [GuestMiddleware::class]);
$router->post('/login', [AuthController::class, 'loginForm'], [GuestMiddleware::class]);
$router->post('/api/auth/register', [AuthController::class, 'register'], [GuestMiddleware::class]);
$router->get('/api/auth/check-email', [AuthController::class, 'checkEmail']);
$router->get('/api/auth/check', [AuthController::class, 'checkSession'], [AuthMiddleware::class]);
$router->post('/api/auth/logout', [AuthController::class, 'logout'], [AuthMiddleware::class]);
$router->get('/api/user/me', [UserController::class, 'me']);
$router->get('/api/user/feature-flags', [UserController::class, 'getFeatureFlags'], [AuthMiddleware::class]);
$router->post('/api/user/topup', [UserController::class, 'topup'], [AuthMiddleware::class, BuyerMiddleware::class]);
$router->put('/api/user/profile', [UserController::class, 'updateProfile'], [AuthMiddleware::class]);
$router->post('/api/user/change-password', [UserController::class, 'changePassword'], [AuthMiddleware::class]);
$router->get('/api/products', [ProductController::class, 'index']);
$router->get('/api/products/categories', [ProductController::class, 'categories']);
$router->get('/api/products/{id}', [ProductController::class, 'show']);
$router->get('/api/stores', [StoreController::class, 'index']);
$router->get('/api/stores/{id}', [StoreController::class, 'show']);
$router->get('/api/stores/{id}/products', [StoreController::class, 'products']);

// Cart routes (require buyer authentication + checkout feature flag)
$router->get('/api/cart', [CartController::class, 'index'], [AuthMiddleware::class, BuyerMiddleware::class, CheckoutFeatureFlagMiddleware::class]);
$router->post('/api/cart', [CartController::class, 'store'], [AuthMiddleware::class, BuyerMiddleware::class, CheckoutFeatureFlagMiddleware::class]);
$router->put('/api/cart', [CartController::class, 'update'], [AuthMiddleware::class, BuyerMiddleware::class, CheckoutFeatureFlagMiddleware::class]);
$router->delete('/api/cart', [CartController::class, 'destroy'], [AuthMiddleware::class, BuyerMiddleware::class, CheckoutFeatureFlagMiddleware::class]);
$router->get('/api/cart/count', [CartController::class, 'count'], [AuthMiddleware::class, BuyerMiddleware::class, CheckoutFeatureFlagMiddleware::class]);
$router->delete('/api/cart/clear', [CartController::class, 'clear'], [AuthMiddleware::class, BuyerMiddleware::class, CheckoutFeatureFlagMiddleware::class]);

$router->post('/api/checkout', [OrderController::class, 'checkout'], [AuthMiddleware::class, BuyerMiddleware::class, CheckoutFeatureFlagMiddleware::class]);
$router->get('/api/orders', [OrderController::class, 'index'], [AuthMiddleware::class, BuyerMiddleware::class]);
$router->get('/api/orders/{id}', [OrderController::class, 'show'], [AuthMiddleware::class, BuyerMiddleware::class]);
$router->post('/api/orders/{id}/confirm-receipt', [OrderController::class, 'confirmReceipt'], [AuthMiddleware::class, BuyerMiddleware::class]);

$router->get('/api/seller/dashboard', [SellerDashboardController::class, 'show'], [AuthMiddleware::class, SellerMiddleware::class]);
$router->get('/api/seller/dashboard/export', [SellerDashboardController::class, 'export'], [AuthMiddleware::class, SellerMiddleware::class]);
$router->put('/api/seller/store', [SellerDashboardController::class, 'update'], [AuthMiddleware::class, SellerMiddleware::class]);
$router->post('/api/seller/store', [SellerDashboardController::class, 'update'], [AuthMiddleware::class, SellerMiddleware::class]);
$router->get('/api/seller/products', [SellerProductController::class, 'index'], [AuthMiddleware::class, SellerMiddleware::class]);
$router->get('/api/seller/categories', [SellerProductController::class, 'categories'], [AuthMiddleware::class, SellerMiddleware::class]);
$router->delete('/api/seller/products/{productId}', [SellerProductController::class, 'delete'], [AuthMiddleware::class, SellerMiddleware::class]);
$router->post('/api/seller/products', [SellerProductController::class, 'create'], [AuthMiddleware::class, SellerMiddleware::class]);
$router->get('/api/seller/products/{productId}', [SellerProductController::class, 'show'], [AuthMiddleware::class, SellerMiddleware::class]);
$router->post('/api/seller/products/{productId}', [SellerProductController::class, 'update'], [AuthMiddleware::class, SellerMiddleware::class]);
$router->get('/api/seller/orders', [SellerOrderController::class, 'index'], [AuthMiddleware::class, SellerMiddleware::class]);
$router->get('/api/seller/orders/{orderId}', [SellerOrderController::class, 'show'], [AuthMiddleware::class, SellerMiddleware::class]);
$router->post('/api/seller/orders/{orderId}/approve', [SellerOrderController::class, 'approve'], [AuthMiddleware::class, SellerMiddleware::class]);
$router->post('/api/seller/orders/{orderId}/reject', [SellerOrderController::class, 'reject'], [AuthMiddleware::class, SellerMiddleware::class]);
$router->post('/api/seller/orders/{orderId}/ship', [SellerOrderController::class, 'ship'], [AuthMiddleware::class, SellerMiddleware::class]);

$router->get('/api/push-preferences', [PushPreferenceController::class, 'show'], [AuthMiddleware::class]);
$router->put('/api/push-preferences', [PushPreferenceController::class, 'update'], [AuthMiddleware::class]);

// Upload routes
$router->post('/api/upload/chat-image', [UploadController::class, 'uploadChatImage'], [AuthMiddleware::class]);
$router->post('/api/upload/product-image', [UploadController::class, 'uploadProductImage'], [AuthMiddleware::class, SellerMiddleware::class]);

$router->get('/api/auctions', [AuctionController::class, 'index'], [AuctionFeatureFlagMiddleware::class]);
$router->post('/api/seller/auctions', [AuctionController::class, 'create'], [AuthMiddleware::class, SellerMiddleware::class, AuctionFeatureFlagMiddleware::class]);
$router->get('/api/auctions/product/{productId}', [AuctionController::class, 'getByProduct'], [AuctionFeatureFlagMiddleware::class]);

$router->post('/profile/update', [UserController::class, 'updateProfileForm'], [AuthMiddleware::class, BuyerMiddleware::class]);
$router->post('/checkout', [OrderController::class, 'checkoutForm'], [AuthMiddleware::class, BuyerMiddleware::class, CheckoutFeatureFlagMiddleware::class]);
?>
