<?php
class Database {
    private static $instance = null;
    private $connection;

    private function __construct() {
        $config = Config::getInstance();
        $host = $config->get('db.host');
        $port = $config->get('db.port');
        $dbname = $config->get('db.name');
        $user = $config->get('db.user');
        $password = $config->get('db.password');

        try {
            $dsn = "pgsql:host=$host;port=$port;dbname=$dbname";
            $this->connection = new PDO($dsn, $user, $password, [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES => false
            ]);
            
            $this->connection->exec("SET TIME ZONE 'Asia/Jakarta'");
        } catch (PDOException $e) {
            Response::error('Database connection failed', 500);
            exit;
        }
    }

    public static function getInstance() {
        if (self::$instance === null) {
            self::$instance = new self();
        }
        return self::$instance;
    }

    public static function getConnection() {
        return self::getInstance()->connection;
    }
}
?>