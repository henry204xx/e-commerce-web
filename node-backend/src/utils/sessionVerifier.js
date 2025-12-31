const redisClient = require('../config/redis');
const pool = require('../config/database');

/**
 * Verify PHP session from cookie and get user data
 * @param {string} sessionCookie - Session cookie value (NIMONSPEDIA_SESSION)
 * @returns {Promise<Object|null>} User data if session valid, null otherwise
 */
async function verifySession(sessionCookie) {
  if (!sessionCookie) {
    return null;
  }

  try {
    // Get session data from Redis
    // PHP stores sessions with prefix 'PHPREDIS_SESSION:'
    const sessionKey = `PHPREDIS_SESSION:${sessionCookie}`;
    const sessionData = await redisClient.get(sessionKey);

    if (!sessionData) {
      return null;
    }

    // Parse PHP session data
    // PHP session format: user_id|i:1;role|s:5:"BUYER";...
    const userId = parsePhpSessionValue(sessionData, 'user_id');

    if (!userId) {
      return null;
    }

    // Get full user data from database
    const result = await pool.query(
      'SELECT user_id, email, role, name, address, balance FROM users WHERE user_id = $1',
      [userId]
    );

    if (result.rows.length === 0) {
      return null;
    }

    return result.rows[0];
  } catch (error) {
    console.error('[SessionVerifier] Error:', error);
    return null;
  }
}

/**
 * Parse PHP session data to extract a value
 * @param {string} sessionData - Raw PHP session string
 * @param {string} key - Key to extract
 * @returns {any} Extracted value
 */
function parsePhpSessionValue(sessionData, key) {
  // Simple parser for PHP session format
  // Format: key|type:length:value;
  // Example: user_id|i:1; (integer)
  // Example: role|s:5:"BUYER"; (string)

  const regex = new RegExp(`${key}\\|([^;]+);`);
  const match = sessionData.match(regex);

  if (!match) {
    return null;
  }

  const value = match[1];

  // Parse integer: i:123
  if (value.startsWith('i:')) {
    return parseInt(value.substring(2));
  }

  // Parse string: s:5:"BUYER"
  if (value.startsWith('s:')) {
    const stringMatch = value.match(/s:\d+:"([^"]+)"/);
    return stringMatch ? stringMatch[1] : null;
  }

  // Parse boolean: b:1 or b:0
  if (value.startsWith('b:')) {
    return value.substring(2) === '1';
  }

  return null;
}

/**
 * Extract session cookie from socket handshake
 * @param {Object} socket - Socket.io socket instance
 * @returns {string|null} Session cookie value
 */
function extractSessionCookie(socket) {
  const cookies = socket.handshake.headers.cookie;

  if (!cookies) {
    return null;
  }

  const cookieName = process.env.SESSION_COOKIE_NAME || 'NIMONSPEDIA_SESSION';
  const cookieRegex = new RegExp(`${cookieName}=([^;]+)`);
  const match = cookies.match(cookieRegex);

  return match ? match[1] : null;
}

module.exports = {
  verifySession,
  extractSessionCookie,
};
