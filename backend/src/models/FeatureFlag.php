<?php

class FeatureFlag {
    public static function isEnabled($userId, $featureName) {
        try {
            $db = Database::getConnection();

            // PRIORITY: Check global flag first (global has higher priority)
            $stmt = $db->prepare("
                SELECT is_enabled
                FROM user_feature_access
                WHERE user_id IS NULL AND feature_name = ?
                LIMIT 1
            ");
            $stmt->execute([$featureName]);
            $globalFlag = $stmt->fetch(PDO::FETCH_ASSOC);

            // If global flag is disabled, return false immediately
            if ($globalFlag !== false && !$globalFlag['is_enabled']) {
                return false;
            }

            // Global is enabled or doesn't exist, check user-specific flag
            $stmt = $db->prepare("
                SELECT is_enabled
                FROM user_feature_access
                WHERE user_id = ? AND feature_name = ?
                LIMIT 1
            ");
            $stmt->execute([$userId, $featureName]);
            $userFlag = $stmt->fetch(PDO::FETCH_ASSOC);

            if ($userFlag !== false) {
                return (bool) $userFlag['is_enabled'];
            }

            // No flags found or all enabled, return true by default
            return true;

        } catch (Exception $e) {
            error_log("FeatureFlag::isEnabled error: " . $e->getMessage());
            return true;
        }
    }
    
    public static function getDisabledReason($userId, $featureName) {
        try {
            $db = Database::getConnection();

            // PRIORITY: Check global flag first (global has higher priority)
            $stmt = $db->prepare("
                SELECT is_enabled, reason
                FROM user_feature_access
                WHERE user_id IS NULL AND feature_name = ?
                LIMIT 1
            ");
            $stmt->execute([$featureName]);
            $globalFlag = $stmt->fetch(PDO::FETCH_ASSOC);

            // If global flag is disabled, return global reason
            if ($globalFlag !== false && !$globalFlag['is_enabled']) {
                return $globalFlag['reason'];
            }

            // Global is enabled or doesn't exist, check user-specific flag
            $stmt = $db->prepare("
                SELECT is_enabled, reason
                FROM user_feature_access
                WHERE user_id = ? AND feature_name = ?
                LIMIT 1
            ");
            $stmt->execute([$userId, $featureName]);
            $userFlag = $stmt->fetch(PDO::FETCH_ASSOC);

            if ($userFlag !== false && !$userFlag['is_enabled']) {
                return $userFlag['reason'];
            }

            return null;

        } catch (Exception $e) {
            error_log("FeatureFlag::getDisabledReason error: " . $e->getMessage());
            return null;
        }
    }
    
    public static function getUserFlags($userId) {
        try {
            $db = Database::getConnection();

            // Default flags (all enabled)
            $flags = [
                'checkout_enabled' => ['enabled' => true, 'reason' => null],
                'chat_enabled' => ['enabled' => true, 'reason' => null],
                'auction_enabled' => ['enabled' => true, 'reason' => null]
            ];

            // PRIORITY: Get global flags first
            $stmt = $db->prepare("
                SELECT feature_name, is_enabled, reason
                FROM user_feature_access
                WHERE user_id IS NULL
            ");
            $stmt->execute();
            $globalFlags = $stmt->fetchAll(PDO::FETCH_ASSOC);

            $globalFlagsMap = [];
            foreach ($globalFlags as $flag) {
                $globalFlagsMap[$flag['feature_name']] = [
                    'enabled' => (bool) $flag['is_enabled'],
                    'reason' => $flag['reason']
                ];
            }

            // Get user-specific flags
            $stmt = $db->prepare("
                SELECT feature_name, is_enabled, reason
                FROM user_feature_access
                WHERE user_id = ?
            ");
            $stmt->execute([$userId]);
            $userFlags = $stmt->fetchAll(PDO::FETCH_ASSOC);

            $userFlagsMap = [];
            foreach ($userFlags as $flag) {
                $userFlagsMap[$flag['feature_name']] = [
                    'enabled' => (bool) $flag['is_enabled'],
                    'reason' => $flag['reason']
                ];
            }

            // Apply priority logic: Check disabled first (global then user), then check enabled
            foreach (array_keys($flags) as $featureName) {
                $hasGlobal = isset($globalFlagsMap[$featureName]);
                $hasUser = isset($userFlagsMap[$featureName]);

                // PRIORITY 1: If global flag is disabled, use global (blocks everyone)
                if ($hasGlobal && !$globalFlagsMap[$featureName]['enabled']) {
                    $flags[$featureName] = $globalFlagsMap[$featureName];
                    continue;
                }

                // PRIORITY 2: Global is enabled or doesn't exist
                // Check user-specific flag if it exists
                if ($hasUser) {
                    // If user flag is disabled, block this specific user
                    if (!$userFlagsMap[$featureName]['enabled']) {
                        $flags[$featureName] = $userFlagsMap[$featureName];
                        continue;
                    }
                    // User flag is enabled, allow (don't use it if global exists and is also enabled)
                }

                // PRIORITY 3: Use global if it exists and is enabled
                if ($hasGlobal && $globalFlagsMap[$featureName]['enabled']) {
                    $flags[$featureName] = $globalFlagsMap[$featureName];
                    continue;
                }

                // PRIORITY 4: No global, use user if enabled
                if ($hasUser && $userFlagsMap[$featureName]['enabled']) {
                    $flags[$featureName] = $userFlagsMap[$featureName];
                    continue;
                }

                // Otherwise use default (already set - all enabled)
            }

            return $flags;

        } catch (Exception $e) {
            error_log("FeatureFlag::getUserFlags error: " . $e->getMessage());
            return [
                'checkout_enabled' => ['enabled' => true, 'reason' => null],
                'chat_enabled' => ['enabled' => true, 'reason' => null],
                'auction_enabled' => ['enabled' => true, 'reason' => null]
            ];
        }
    }
}
?>
