<?php
class Config {
    private static $instance = null;
    private $config = [];

    private function __construct() {
        $frontendUrlsEnv = $_ENV['FRONTEND_URLS'] ?? getenv('FRONTEND_URLS');
        if (!$frontendUrlsEnv) {
            $frontendUrlsEnv = $_ENV['FRONTEND_URL'] ?? getenv('FRONTEND_URL');
        }
        if (!$frontendUrlsEnv) {
            $frontendUrlsEnv = 'http://localhost';
        }

        $frontendUrls = array_values(array_filter(array_map('trim', explode(',', $frontendUrlsEnv))));
        if (empty($frontendUrls)) {
            $frontendUrls = ['http://localhost'];
        }

        $this->config = [
            'db' => [
                'host' => $_ENV['DB_HOST'] ?? getenv('DB_HOST') ?: 'db',
                'port' => $_ENV['DB_PORT'] ?? getenv('DB_PORT') ?: '5432',
                'name' => $_ENV['DB_NAME'] ?? getenv('DB_NAME') ?: 'nimonspedia',
                'user' => $_ENV['DB_USER'] ?? getenv('DB_USER') ?: 'postgres',
                'password' => $_ENV['DB_PASSWORD'] ?? getenv('DB_PASSWORD') ?: 'postgres'
            ],
            'upload_path' => dirname(__DIR__) . '/uploads/',
            'max_upload_size' => 2097152,
            'frontend_url' => $frontendUrls[0],
            'frontend_urls' => $frontendUrls
        ];
    }

    public static function getInstance() {
        if (self::$instance === null) {
            self::$instance = new self();
        }
        return self::$instance;
    }

    public function get($key) {
        $keys = explode('.', $key);
        $value = $this->config;
        
        foreach ($keys as $k) {
            if (!isset($value[$k])) {
                return null;
            }
            $value = $value[$k];
        }
        
        return $value;
    }
}
?>
