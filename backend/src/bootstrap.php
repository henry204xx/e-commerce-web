<?php
require_once __DIR__ . '/vendor/autoload.php';

use Dotenv\Dotenv;

// Load .env from parent directory
// In Docker: /var/www/html/.env (mounted from project root)
// In local dev: project-root/.env
$envPath = __DIR__;
if (file_exists(__DIR__ . '/.env')) {
    // Running in Docker container where .env is mounted to /var/www/html/
    $envPath = __DIR__;
} elseif (file_exists(dirname(dirname(__DIR__)) . '/.env')) {
    // Running locally where .env is in project root
    $envPath = dirname(dirname(__DIR__));
}

$dotenv = Dotenv::createImmutable($envPath);
$dotenv->safeLoad(); // Use safeLoad to avoid errors if .env already loaded

date_default_timezone_set('Asia/Jakarta');

spl_autoload_register(function ($class) {
    $paths = [
        __DIR__ . '/config/',
        __DIR__ . '/core/',
        __DIR__ . '/controllers/',
        __DIR__ . '/models/',
        __DIR__ . '/helpers/',
        __DIR__ . '/middleware/'
    ];
    
    foreach ($paths as $path) {
        $file = $path . str_replace('\\', '/', $class) . '.php';
        if (file_exists($file)) {
            require_once $file;
            return;
        }
    }
});
?>