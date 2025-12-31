<?php
class ErrorHandler {
    public static function render($statusCode, $message) {
        if (!headers_sent()) {
            header_remove();
            http_response_code($statusCode);

            $accept = $_SERVER['HTTP_ACCEPT'] ?? '';
            $uri = $_SERVER['REQUEST_URI'] ?? '';

            if (strpos($accept, 'application/json') !== false || strpos($uri, '/api/') === 0) {
                header('Content-Type: application/json');
                echo json_encode([
                    'success' => false,
                    'message' => $message,
                    'data' => []
                ]);
                exit;
            }

            header('Content-Type: text/html; charset=utf-8');
            $title = self::getTitle($statusCode);
            echo self::renderHTML($statusCode, $title, $message);
            exit;
        }
    }

    private static function getTitle($statusCode) {
        $titles = [
            400 => 'Bad Request',
            401 => 'Unauthorized',
            403 => 'Forbidden',
            404 => 'Not Found',
            405 => 'Method Not Allowed',
            500 => 'Internal Server Error',
            503 => 'Service Unavailable'
        ];
        return $titles[$statusCode] ?? 'Error';
    }

    private static function renderHTML($code, $title, $message) {
        return <<<HTML
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{$code} - {$title}</title>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }

        body {
            font-family: Helvetica, Arial, sans-serif;
            background-color: #f5f5f5;
            display: flex;
            justify-content: center;
            align-items: center;
            min-height: 100vh;
            padding: 20px;
        }

        .error-container {
            background-color: white;
            border-radius: 8px;
            box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
            padding: 60px 80px;
            text-align: center;
            max-width: 600px;
            width: 100%;
        }

        .error-code {
            font-size: 120px;
            font-weight: bold;
            color: #03ac0e;
            line-height: 1;
            margin-bottom: 20px;
        }

        .error-title {
            font-size: 32px;
            font-weight: bold;
            color: #333;
            margin-bottom: 15px;
        }

        .error-message {
            font-size: 18px;
            color: #666;
            line-height: 1.6;
            margin-bottom: 30px;
        }

        .error-link {
            display: inline-block;
            background-color: #03ac0e;
            color: white;
            text-decoration: none;
            padding: 12px 32px;
            border-radius: 6px;
            font-size: 16px;
            font-weight: bold;
            transition: background-color 0.2s;
        }

        .error-link:hover {
            background-color: #02a00d;
        }

        @media (max-width: 768px) {
            .error-container {
                padding: 40px 30px;
            }

            .error-code {
                font-size: 80px;
            }

            .error-title {
                font-size: 24px;
            }

            .error-message {
                font-size: 16px;
            }
        }
    </style>
</head>
<body>
    <div class="error-container">
        <div class="error-code">{$code}</div>
        <div class="error-title">{$title}</div>
        <div class="error-message">{$message}</div>
        <a href="/" class="error-link">Kembali ke Beranda</a>
    </div>
</body>
</html>
HTML;
    }
}
?>
