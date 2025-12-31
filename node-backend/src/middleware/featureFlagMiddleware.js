const pool = require('../config/database');

/**
 * Middleware to check if a feature flag is enabled for the user
 * @param {string} featureName - Name of the feature (e.g., 'chat_enabled', 'auction_enabled')
 */
const checkFeatureFlag = (featureName) => {
  return async (req, res, next) => {
    try {
      // User should be authenticated at this point
      if (!req.user || !req.user.user_id) {
        return res.status(401).json({
          success: false,
          message: 'Unauthorized. Please login.'
        });
      }

      const userId = req.user.user_id;

      // PRIORITY: Check global flag first (global has higher priority)
      const globalFlagResult = await pool.query(
        'SELECT is_enabled, reason FROM user_feature_access WHERE user_id IS NULL AND feature_name = $1 LIMIT 1',
        [featureName]
      );

      if (globalFlagResult.rows.length > 0) {
        const globalFlag = globalFlagResult.rows[0];
        if (!globalFlag.is_enabled) {
          // Global flag is disabled - block access with global reason
          const featureDisplayName = featureName.replace('_enabled', '').replace('_', ' ');
          return res.status(403).json({
            success: false,
            message: `Fitur ${featureDisplayName} saat ini tidak tersedia.${globalFlag.reason ? ` Alasan: ${globalFlag.reason}` : ''}`,
            feature: featureName,
            reason: globalFlag.reason,
            isGlobal: true
          });
        }
        // Global flag is enabled, continue to check user-specific flag
      }

      // Check user-specific flag (only matters if global is enabled or doesn't exist)
      const userFlagResult = await pool.query(
        'SELECT is_enabled, reason FROM user_feature_access WHERE user_id = $1 AND feature_name = $2 LIMIT 1',
        [userId, featureName]
      );

      if (userFlagResult.rows.length > 0) {
        const userFlag = userFlagResult.rows[0];
        if (!userFlag.is_enabled) {
          // User-specific flag is disabled - block access with user-specific reason
          const featureDisplayName = featureName.replace('_enabled', '').replace('_', ' ');
          return res.status(403).json({
            success: false,
            message: `Fitur ${featureDisplayName} saat ini tidak tersedia untuk Anda.${userFlag.reason ? ` Alasan: ${userFlag.reason}` : ''}`,
            feature: featureName,
            reason: userFlag.reason,
            isGlobal: false
          });
        }
      }

      // No flag found or all flags are enabled, allow access
      next();
    } catch (error) {
      console.error('[FeatureFlagMiddleware] Error checking feature flag:', error);
      // On error, allow access (fail open) to prevent breaking the system
      next();
    }
  };
};

// Export middleware functions that will be called on each request
const checkChatEnabled = (req, res, next) => {
  return checkFeatureFlag('chat_enabled')(req, res, next);
};

const checkAuctionEnabled = (req, res, next) => {
  return checkFeatureFlag('auction_enabled')(req, res, next);
};

const checkCheckoutEnabled = (req, res, next) => {
  return checkFeatureFlag('checkout_enabled')(req, res, next);
};

module.exports = {
  checkFeatureFlag,
  checkChatEnabled,
  checkAuctionEnabled,
  checkCheckoutEnabled
};
