const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('../config/database');

// Login Admin
const loginAdmin = async (req, res) => {
  try {
    const { email, password } = req.body;

    // Validate input
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email dan password wajib diisi'
      });
    }

    // Find user by email first (don't filter by role yet)
    const result = await pool.query(
      'SELECT user_id, email, password, role, name, address, created_at FROM users WHERE email = $1',
      [email]
    );

    // If user not found, return generic error
    if (result.rows.length === 0) {
      return res.status(401).json({
        success: false,
        message: 'Email atau password salah'
      });
    }

    const user = result.rows[0];

    // Verify password first
    const isPasswordValid = await bcrypt.compare(password, user.password);

    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'Email atau password salah'
      });
    }

    // SECURITY: Only allow ADMIN role to login via admin dashboard
    // Return same generic error to not expose user's actual role
    if (user.role !== 'ADMIN') {
      return res.status(401).json({
        success: false,
        message: 'Email atau password salah'
      });
    }

    const admin = user;

    // Generate JWT
    const jwtSecret = process.env.JWT_SECRET || 'your-super-secret-jwt-key-change-this-in-production';
    const jwtExpiresIn = process.env.JWT_EXPIRES_IN || '1h';

    const token = jwt.sign(
      {
        user_id: admin.user_id,
        email: admin.email,
        role: admin.role,
        name: admin.name
      },
      jwtSecret,
      { expiresIn: jwtExpiresIn }
    );

    return res.status(200).json({
      success: true,
      message: 'Login berhasil',
      data: {
        token,
        admin: {
          user_id: admin.user_id,
          email: admin.email,
          name: admin.name,
          role: admin.role
        }
      }
    });
  } catch (error) {
    console.error('Login admin error:', error);
    return res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan saat login'
    });
  }
};

// Verify Admin Token
const verifyAdmin = async (req, res) => {
  try {
    // req.admin already set by middleware
    return res.status(200).json({
      success: true,
      data: {
        admin: {
          user_id: req.admin.user_id,
          email: req.admin.email,
          name: req.admin.name,
          role: req.admin.role
        }
      }
    });
  } catch (error) {
    console.error('Verify admin error:', error);
    return res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan saat memverifikasi admin'
    });
  }
};

// Get All Users (with search, filter, pagination)
const getUsers = async (req, res) => {
  try {
    const { page = 1, limit = 10, search = '', role = '' } = req.query;

    const rawPage = parseInt(page, 10);
    const rawLimit = parseInt(limit, 10);
    const sanitizedPage = Number.isNaN(rawPage) || rawPage < 1 ? 1 : rawPage;
    const sanitizedLimit = Number.isNaN(rawLimit) ? 10 : Math.min(50, Math.max(1, rawLimit));
    const offset = (sanitizedPage - 1) * sanitizedLimit;
    const sanitizedSearch = typeof search === 'string' ? search.trim() : '';
    const sanitizedRole = typeof role === 'string' ? role.toUpperCase() : '';

    const selectColumns = 'user_id, email, role, name, address, balance, created_at, updated_at';
    const params = ['ADMIN'];
    const whereConditions = ['role != $1'];

    if (sanitizedSearch) {
      params.push(`%${sanitizedSearch}%`);
      const placeholder = `$${params.length}`;
      whereConditions.push(`(name ILIKE ${placeholder} OR email ILIKE ${placeholder})`);
    }

    if (['BUYER', 'SELLER'].includes(sanitizedRole)) {
      params.push(sanitizedRole);
      const placeholder = `$${params.length}`;
      whereConditions.push(`role = ${placeholder}`);
    }

    const whereClause = `WHERE ${whereConditions.join(' AND ')}`;
    const countQuery = `SELECT COUNT(*) FROM users ${whereClause}`;
    const countResult = await pool.query(countQuery, params);
    const totalUsers = parseInt(countResult.rows[0].count, 10) || 0;

    const dataQuery = `SELECT ${selectColumns} FROM users ${whereClause} ORDER BY created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
    const dataParams = [...params, sanitizedLimit, offset];
    const result = await pool.query(dataQuery, dataParams);

    const totalPages = Math.max(1, Math.ceil(totalUsers / sanitizedLimit) || 1);

    return res.status(200).json({
      success: true,
      data: {
        users: result.rows,
        pagination: {
          currentPage: sanitizedPage,
          totalPages,
          totalUsers,
          limit: sanitizedLimit
        }
      }
    });
  } catch (error) {
    console.error('Get users error:', error);
    return res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan saat mengambil data pengguna'
    });
  }
};

// Get User Feature Flags
const getUserFlags = async (req, res) => {
  try {
    const { userId } = req.params;

    // Check if user exists
    const userCheck = await pool.query(
      'SELECT user_id FROM users WHERE user_id = $1 AND role != $2',
      [userId, 'ADMIN']
    );

    if (userCheck.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Pengguna tidak ditemukan'
      });
    }

    // Get user-specific flags
    const flagsResult = await pool.query(
      'SELECT feature_name, is_enabled, reason FROM user_feature_access WHERE user_id = $1',
      [userId]
    );

    // Default flags
    const flags = {
      checkout_enabled: true,
      chat_enabled: true,
      auction_enabled: true
    };

    // Override with user-specific flags
    flagsResult.rows.forEach(row => {
      flags[row.feature_name] = row.is_enabled;
    });

    return res.status(200).json({
      success: true,
      data: {
        flags,
        reasons: flagsResult.rows.filter(r => !r.is_enabled).map(r => ({
          feature: r.feature_name,
          reason: r.reason
        }))
      }
    });
  } catch (error) {
    console.error('Get user flags error:', error);
    return res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan saat mengambil feature flags'
    });
  }
};

// Update User Feature Flags
const updateUserFlags = async (req, res) => {
  try {
    const { userId } = req.params;
    const { flags, reason } = req.body;

    // Validate flags
    if (!flags || typeof flags !== 'object') {
      return res.status(400).json({
        success: false,
        message: 'Flags tidak valid'
      });
    }

    // Check if user exists
    const userCheck = await pool.query(
      'SELECT user_id FROM users WHERE user_id = $1 AND role != $2',
      [userId, 'ADMIN']
    );

    if (userCheck.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Pengguna tidak ditemukan'
      });
    }

    // Validate reason if disabling any flag (check if transitioning from enabled to disabled)
    // First get current user flags
    const currentFlagsResult = await pool.query(
      'SELECT feature_name, is_enabled FROM user_feature_access WHERE user_id = $1',
      [userId]
    );
    const currentFlags = {
      auction_enabled: true,
      chat_enabled: true,
      checkout_enabled: true
    };
    currentFlagsResult.rows.forEach(row => {
      currentFlags[row.feature_name] = row.is_enabled;
    });

    // Check if user is actively disabling any flag (changing from true to false)
    const isDisablingFlag = Object.entries(flags).some(
      ([flagName, newValue]) => !newValue && currentFlags[flagName] === true
    );
    if (isDisablingFlag && (!reason || reason.length < 10)) {
      return res.status(400).json({
        success: false,
        message: 'Alasan wajib diisi minimal 10 karakter saat menonaktifkan fitur'
      });
    }

    // Update flags - only update flags that actually changed
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      for (const [featureName, newIsEnabled] of Object.entries(flags)) {
        if (['checkout_enabled', 'chat_enabled', 'auction_enabled'].includes(featureName)) {
          const currentValue = currentFlags[featureName];

          // Skip if the flag value hasn't changed
          if (currentValue === newIsEnabled) {
            continue;
          }

          // Check if flag exists
          const existingFlag = await client.query(
            'SELECT access_id FROM user_feature_access WHERE user_id = $1 AND feature_name = $2',
            [userId, featureName]
          );

          if (existingFlag.rows.length > 0) {
            // Update existing flag - only set reason if disabling
            await client.query(
              'UPDATE user_feature_access SET is_enabled = $1, reason = $2, updated_at = NOW() WHERE user_id = $3 AND feature_name = $4',
              [newIsEnabled, newIsEnabled ? null : reason, userId, featureName]
            );
          } else {
            // Insert new flag - only set reason if disabling
            await client.query(
              'INSERT INTO user_feature_access (user_id, feature_name, is_enabled, reason, updated_at) VALUES ($1, $2, $3, $4, NOW())',
              [userId, featureName, newIsEnabled, newIsEnabled ? null : reason]
            );
          }
        }
      }

      await client.query('COMMIT');

      // Emit WebSocket event to notify user of flag changes
      const io = req.app.get('io');
      if (io) {
        // Format only changed flags to match API response structure
        const formattedFlags = {};
        for (const [featureName, newIsEnabled] of Object.entries(flags)) {
          // Only include flags that actually changed
          if (currentFlags[featureName] !== newIsEnabled) {
            formattedFlags[featureName] = {
              enabled: newIsEnabled,
              reason: newIsEnabled ? null : reason
            };
          }
        }

        // Only emit if there are actual changes
        if (Object.keys(formattedFlags).length > 0) {
          io.to(`user-${userId}`).emit('feature-flags-updated', {
            userId,
            flags: formattedFlags,
            timestamp: Date.now()
          });
          console.log(`[Feature Flags] Emitted feature-flags-updated to user-${userId} with formatted flags:`, formattedFlags);
        }
      }

      return res.status(200).json({
        success: true,
        message: 'Feature flags berhasil diperbarui'
      });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('Update user flags error:', error);
    return res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan saat memperbarui feature flags'
    });
  }
};

// Get Global Feature Flags
const getGlobalFlags = async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT feature_name, is_enabled, reason FROM user_feature_access WHERE user_id IS NULL'
    );

    // Default global flags
    const flags = {
      auction_enabled: true,
      chat_enabled: true,
      checkout_enabled: true
    };

    // Override with database values
    result.rows.forEach(row => {
      flags[row.feature_name] = row.is_enabled;
    });

    return res.status(200).json({
      success: true,
      data: {
        flags,
        reasons: result.rows.filter(r => !r.is_enabled).map(r => ({
          feature: r.feature_name,
          reason: r.reason
        }))
      }
    });
  } catch (error) {
    console.error('Get global flags error:', error);
    return res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan saat mengambil global flags'
    });
  }
};

// Update Global Feature Flags
const updateGlobalFlags = async (req, res) => {
  try {
    const { flags, reason } = req.body;

    // Validate flags
    if (!flags || typeof flags !== 'object') {
      return res.status(400).json({
        success: false,
        message: 'Flags tidak valid'
      });
    }

    // Validate reason if disabling any flag (check if transitioning from enabled to disabled)
    // First get current global flags
    const currentFlagsResult = await pool.query(
      'SELECT feature_name, is_enabled FROM user_feature_access WHERE user_id IS NULL'
    );
    const currentFlags = {
      auction_enabled: true,
      chat_enabled: true,
      checkout_enabled: true
    };
    currentFlagsResult.rows.forEach(row => {
      currentFlags[row.feature_name] = row.is_enabled;
    });

    // Check if user is actively disabling any flag (changing from true to false)
    const isDisablingFlag = Object.entries(flags).some(
      ([flagName, newValue]) => !newValue && currentFlags[flagName] === true
    );
    if (isDisablingFlag && (!reason || reason.length < 20)) {
      return res.status(400).json({
        success: false,
        message: 'Alasan wajib diisi minimal 20 karakter saat menonaktifkan fitur global'
      });
    }

    // Update flags - only update flags that actually changed
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      for (const [featureName, newIsEnabled] of Object.entries(flags)) {
        if (['checkout_enabled', 'chat_enabled', 'auction_enabled'].includes(featureName)) {
          const currentValue = currentFlags[featureName];

          // Skip if the flag value hasn't changed
          if (currentValue === newIsEnabled) {
            continue;
          }

          // Check if global flag exists in database
          const existingFlag = await client.query(
            'SELECT access_id FROM user_feature_access WHERE user_id IS NULL AND feature_name = $1',
            [featureName]
          );

          if (existingFlag.rows.length > 0) {
            // Update existing flag - only set reason if disabling
            await client.query(
              'UPDATE user_feature_access SET is_enabled = $1, reason = $2, updated_at = NOW() WHERE user_id IS NULL AND feature_name = $3',
              [newIsEnabled, newIsEnabled ? null : reason, featureName]
            );
          } else {
            // Insert new flag - only set reason if disabling
            await client.query(
              'INSERT INTO user_feature_access (user_id, feature_name, is_enabled, reason, updated_at) VALUES (NULL, $1, $2, $3, NOW())',
              [featureName, newIsEnabled, newIsEnabled ? null : reason]
            );
          }
        }
      }

      await client.query('COMMIT');

      // Emit WebSocket event to notify all users of global flag changes
      const io = req.app.get('io');
      if (io) {
        // Format only changed flags to match API response structure
        const formattedFlags = {};
        for (const [featureName, newIsEnabled] of Object.entries(flags)) {
          // Only include flags that actually changed
          if (currentFlags[featureName] !== newIsEnabled) {
            formattedFlags[featureName] = {
              enabled: newIsEnabled,
              reason: newIsEnabled ? null : reason
            };
          }
        }

        // Only emit if there are actual changes
        if (Object.keys(formattedFlags).length > 0) {
          // Get all connected users and emit to them
          const usersResult = await pool.query(
            'SELECT user_id FROM users WHERE role != $1',
            ['ADMIN']
          );

          usersResult.rows.forEach(user => {
            io.to(`user-${user.user_id}`).emit('feature-flags-updated', {
              userId: user.user_id,
              flags: formattedFlags,
              isGlobal: true,
              timestamp: Date.now()
            });
          });

          console.log(`[Feature Flags] Emitted global feature-flags-updated to all users with formatted flags:`, formattedFlags);
        }
      }

      return res.status(200).json({
        success: true,
        message: 'Global feature flags berhasil diperbarui'
      });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('Update global flags error:', error);
    return res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan saat memperbarui global flags'
    });
  }
};

module.exports = {
  loginAdmin,
  verifyAdmin,
  getUsers,
  getUserFlags,
  updateUserFlags,
  getGlobalFlags,
  updateGlobalFlags
};
