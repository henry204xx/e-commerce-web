<?php
require_once __DIR__ . '/bootstrap.php';

set_error_handler(function($errno, $errstr, $errfile, $errline) {
    error_log("PHP Error [$errno]: $errstr in $errfile on line $errline");
    ErrorHandler::render(500, 'Terjadi kesalahan pada server. Silakan coba lagi nanti.');
});

set_exception_handler(function($exception) {
    error_log("Uncaught Exception: " . $exception->getMessage() . " in " . $exception->getFile() . " on line " . $exception->getLine());
    error_log("Stack trace: " . $exception->getTraceAsString());
    ErrorHandler::render(500, 'Terjadi kesalahan pada server. Silakan coba lagi nanti.');
});

register_shutdown_function(function() {
    $error = error_get_last();
    if ($error !== null && in_array($error['type'], [E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR])) {
        error_log("Fatal Error [{$error['type']}]: {$error['message']} in {$error['file']} on line {$error['line']}");
        ErrorHandler::render(500, 'Terjadi kesalahan pada server. Silakan coba lagi nanti.');
    }
});

$config = Config::getInstance();
$frontendUrls = $config->get('frontend_urls');
if (!is_array($frontendUrls) || empty($frontendUrls)) {
    $fallbackFrontend = $config->get('frontend_url') ?: 'http://localhost';
    $frontendUrls = [$fallbackFrontend];
}

$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
$allowedOrigin = '';

if ($origin !== '') {
    if (in_array($origin, $frontendUrls, true)) {
        $allowedOrigin = $origin;
    } elseif ($origin === 'null') {
        $allowedOrigin = 'null';
    } elseif (preg_match('/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/', $origin)) {
        $allowedOrigin = $origin;
    }
}

if ($allowedOrigin === '') {
    $allowedOrigin = $frontendUrls[0];
}

header('Vary: Origin');
header("Access-Control-Allow-Origin: $allowedOrigin");
header('Access-Control-Allow-Credentials: true');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With, Accept, Origin');
header('Access-Control-Max-Age: 600');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

// Initialize session with timeout management
SessionManager::init();

$router = new Router();
require_once __DIR__ . '/routes/api.php';

$uri = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$method = $_SERVER['REQUEST_METHOD'];

$router->dispatch($uri, $method);
?>
