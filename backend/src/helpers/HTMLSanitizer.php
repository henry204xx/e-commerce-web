<?php

class HTMLSanitizer {

    private static $purifier = null;

    private static function getPurifier() {
        if (self::$purifier === null) {
            $config = HTMLPurifier_Config::createDefault();

            // Try to use /tmp directory first (always writable)
            $cachePath = rtrim(sys_get_temp_dir(), DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . 'htmlpurifier-cache';

            // Create cache directory if it doesn't exist
            if (!is_dir($cachePath)) {
                @mkdir($cachePath, 0775, true);
            }

            // Fallback: disable cache if we can't write
            if (!is_dir($cachePath) || !is_writable($cachePath)) {
                error_log('HTMLPurifier cache directory not writable, disabling cache');
                $config->set('Cache.DefinitionImpl', null);
            } else {
                $config->set('Cache.SerializerPath', $cachePath);
            }

            $config->set('HTML.Allowed', 'p,br,strong,em,u,s,blockquote,pre,code,ol,ul,li,h1,h2,h3,a[href|title],span[class]');

            $config->set('URI.AllowedSchemes', [
                'http' => true,
                'https' => true,
                'mailto' => true,
                'tel' => true
            ]);

            $config->set('URI.DisableExternalResources', false);
            $config->set('URI.DisableResources', true);

            $config->set('Core.Encoding', 'UTF-8');

            $config->set('AutoFormat.AutoParagraph', false);

            $config->set('AutoFormat.RemoveEmpty', true);

            self::$purifier = new HTMLPurifier($config);
        }

        return self::$purifier;
    }

    public static function sanitize($html) {
        if (empty($html)) {
            return '';
        }

        try {
            $purifier = self::getPurifier();
        } catch (Throwable $e) {
            error_log('HTMLSanitizer init failed: ' . $e->getMessage());
            return strip_tags($html);
        }

        ob_start();

        $cleanHtml = '';
        try {
            $cleanHtml = $purifier->purify($html);
        } catch (Throwable $e) {
            error_log('HTMLSanitizer sanitize failed: ' . $e->getMessage());
            $cleanHtml = strip_tags($html);
        } finally {
            $purifierOutput = ob_get_clean();
            if (!empty($purifierOutput)) {
                error_log('HTMLSanitizer output suppressed: ' . trim($purifierOutput));
            }
        }

        return trim($cleanHtml);
    }

    public static function sanitizeForDisplay($html) {
        return self::sanitize($html);
    }

    public static function toPlainText($html) {
        $clean = self::sanitize($html);
        return strip_tags($clean);
    }

    public static function getExcerpt($html, $length = 200) {
        $text = self::toPlainText($html);

        if (mb_strlen($text) <= $length) {
            return $text;
        }

        return mb_substr($text, 0, $length) . '...';
    }
}
?>
