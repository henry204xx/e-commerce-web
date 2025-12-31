<?php
class Validator {
    public static function validate($data, $rules) {
        $errors = [];

        foreach ($rules as $field => $fieldRules) {
            $value = $data[$field] ?? null;

            foreach ($fieldRules as $rule) {
                if (strpos($rule, ':') !== false) {
                    list($ruleName, $ruleValue) = explode(':', $rule);
                } else {
                    $ruleName = $rule;
                    $ruleValue = null;
                }

                $error = self::applyRule($field, $value, $ruleName, $ruleValue, $data);
                if ($error) {
                    $errors[$field] = $error;
                    break;
                }
            }
        }

        return $errors;
    }

    private static function applyRule($field, $value, $rule, $ruleValue, $allData) {
        switch ($rule) {
            case 'required':
                if (empty($value) && $value !== '0') {
                    return "$field is required";
                }
                break;

            case 'email':
                if (!filter_var($value, FILTER_VALIDATE_EMAIL)) {
                    return "$field must be a valid email";
                }
                break;

            case 'password':
                if (strlen($value) < 8) {
                    return "$field must be at least 8 characters";
                }
                if (!preg_match('/[A-Z]/', $value)) {
                    return "$field must contain uppercase letter";
                }
                if (!preg_match('/[a-z]/', $value)) {
                    return "$field must contain lowercase letter";
                }
                if (!preg_match('/[0-9]/', $value)) {
                    return "$field must contain number";
                }
                if (!preg_match('/[^A-Za-z0-9]/', $value)) {
                    return "$field must contain symbol";
                }
                break;

            case 'same':
                if ($value !== ($allData[$ruleValue] ?? null)) {
                    return "$field must match $ruleValue";
                }
                break;

            case 'max':
                if (strlen($value) > (int)$ruleValue) {
                    return "$field must not exceed $ruleValue characters";
                }
                break;

            case 'numeric':
                $numericValue = is_string($value) ? trim($value) : $value;
                if ($numericValue === '' || filter_var($numericValue, FILTER_VALIDATE_INT) === false) {
                    return "$field must be numeric";
                }
                break;

            case 'min':
                $minValue = is_string($value) ? trim($value) : $value;
                if (is_numeric($minValue)) {
                    if ((float)$minValue < (float)$ruleValue) {
                        return "$field must be at least $ruleValue";
                    }
                } elseif (is_string($value) && strlen($value) < (int)$ruleValue) {
                    return "$field must be at least $ruleValue characters";
                }
                break;

            case 'max_value':
                $maxValue = is_string($value) ? trim($value) : $value;
                if ($maxValue !== '' && is_numeric($maxValue) && (float)$maxValue > (float)$ruleValue) {
                    return "$field must not exceed $ruleValue";
                }
                break;

            case 'in':
                $allowed = explode(',', $ruleValue);
                if (!in_array($value, $allowed)) {
                    return "$field must be one of: " . implode(', ', $allowed);
                }
                break;
        }

        return null;
    }

    public static function validateFile($file, $allowedTypes = [], $maxSize = 2097152, $allowedExtensions = []) {
        if ($file['error'] !== UPLOAD_ERR_OK) {
            return ['valid' => false, 'message' => 'File upload failed'];
        }

        if ($file['size'] > $maxSize) {
            return ['valid' => false, 'message' => 'File size exceeds 2MB'];
        }

        if (!empty($allowedExtensions)) {
            $normalizedExtensions = array_map('strtolower', $allowedExtensions);
            $extension = strtolower(pathinfo($file['name'], PATHINFO_EXTENSION));

            if (!in_array($extension, $normalizedExtensions, true)) {
                return [
                    'valid' => false,
                    'message' => 'Invalid file extension. Allowed extensions: ' . implode(', ', $normalizedExtensions)
                ];
            }
        }

        $finfo = finfo_open(FILEINFO_MIME_TYPE);
        $mimeType = finfo_file($finfo, $file['tmp_name']);
        finfo_close($finfo);

        $allowedMimes = [];
        if (in_array('image', $allowedTypes)) {
            $allowedMimes = array_merge($allowedMimes, ['image/jpeg', 'image/png', 'image/jpg', 'image/webp']);
        }

        if (!in_array($mimeType, $allowedMimes)) {
            return ['valid' => false, 'message' => 'Invalid file type'];
        }

        return ['valid' => true];
    }
}
?>
