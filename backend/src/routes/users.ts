import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import { authenticateToken, requireAnalyst } from '../middleware/auth';
import { asyncHandler } from '../middleware/errorHandler';
import { getAllRows, getRow, runQuery } from '../utils/database';

const router = Router();

// Get all users (analysts only)
router.get('/', authenticateToken, requireAnalyst, asyncHandler(async (req, res) => {
  const users = await getAllRows(
    `SELECT id, email, role, first_name, last_name, created_at, updated_at
     FROM users
     ORDER BY created_at DESC`
  );

  res.json({
    users: users.map(user => ({
      id: user.id,
      email: user.email,
      role: user.role,
      firstName: user.first_name,
      lastName: user.last_name,
      createdAt: user.created_at,
      updatedAt: user.updated_at
    }))
  });
}));

// Get user by ID (analysts only, or own profile)
router.get('/:id', authenticateToken, asyncHandler(async (req, res) => {
  const userId = parseInt(req.params.id);

  // Users can only view their own profile unless they're an analyst
  if (req.user!.role !== 'analyst' && req.user!.id !== userId) {
    return res.status(403).json({
      error: 'Insufficient permissions',
      message: 'You can only view your own profile'
    });
  }

  const user = await getRow(
    `SELECT id, email, role, first_name, last_name, created_at, updated_at
     FROM users
     WHERE id = ?`,
    [userId]
  );

  if (!user) {
    return res.status(404).json({
      error: 'User not found',
      message: 'User does not exist'
    });
  }

  res.json({
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
      firstName: user.first_name,
      lastName: user.last_name,
      createdAt: user.created_at,
      updatedAt: user.updated_at
    }
  });
}));

// Update user (analysts can update any user, users can update their own profile)
router.put('/:id', authenticateToken, [
  body('firstName').optional().trim().isLength({ min: 2 }).withMessage('First name must be at least 2 characters'),
  body('lastName').optional().trim().isLength({ min: 2 }).withMessage('Last name must be at least 2 characters'),
  body('role').optional().isIn(['analyst', 'executive']).withMessage('Role must be either analyst or executive')
], asyncHandler(async (req, res) => {
  const userId = parseInt(req.params.id);
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Validation failed',
      details: errors.array()
    });
  }

  // Check permissions
  if (req.user!.role !== 'analyst' && req.user!.id !== userId) {
    return res.status(403).json({
      error: 'Insufficient permissions',
      message: 'You can only update your own profile'
    });
  }

  // Users cannot change their own role
  if (req.user!.role !== 'analyst' && req.body.role) {
    return res.status(403).json({
      error: 'Insufficient permissions',
      message: 'You cannot change your own role'
    });
  }

  const { firstName, lastName, role } = req.body;
  const updates: string[] = [];
  const params: any[] = [];

  if (firstName) {
    updates.push('first_name = ?');
    params.push(firstName);
  }

  if (lastName) {
    updates.push('last_name = ?');
    params.push(lastName);
  }

  if (role && req.user!.role === 'analyst') {
    updates.push('role = ?');
    params.push(role);
  }

  if (updates.length === 0) {
    return res.status(400).json({
      error: 'No updates provided',
      message: 'Please provide at least one field to update'
    });
  }

  params.push(userId);

  await runQuery(
    `UPDATE users SET ${updates.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
    params
  );

  // Get updated user
  const updatedUser = await getRow(
    `SELECT id, email, role, first_name, last_name, created_at, updated_at
     FROM users WHERE id = ?`,
    [userId]
  );

  res.json({
    message: 'User updated successfully',
    user: {
      id: updatedUser.id,
      email: updatedUser.email,
      role: updatedUser.role,
      firstName: updatedUser.first_name,
      lastName: updatedUser.last_name,
      createdAt: updatedUser.created_at,
      updatedAt: updatedUser.updated_at
    }
  });
}));

// Delete user (analysts only, cannot delete themselves)
router.delete('/:id', authenticateToken, requireAnalyst, asyncHandler(async (req, res) => {
  const userId = parseInt(req.params.id);

  // Prevent analysts from deleting themselves
  if (req.user!.id === userId) {
    return res.status(400).json({
      error: 'Cannot delete self',
      message: 'You cannot delete your own account'
    });
  }

  // Check if user exists
  const user = await getRow(
    'SELECT id, email FROM users WHERE id = ?',
    [userId]
  );

  if (!user) {
    return res.status(404).json({
      error: 'User not found',
      message: 'User does not exist'
    });
  }

  // Check if user has created any reports
  const reportsCount = await getRow(
    'SELECT COUNT(*) as count FROM monthly_reports WHERE created_by = ?',
    [userId]
  );

  if (reportsCount.count > 0) {
    return res.status(400).json({
      error: 'Cannot delete user',
      message: 'This user has created reports and cannot be deleted. Consider changing their role instead.'
    });
  }

  // Delete user
  await runQuery('DELETE FROM users WHERE id = ?', [userId]);

  res.json({
    message: 'User deleted successfully'
  });
}));

// Get user statistics (analysts only)
router.get('/stats/overview', authenticateToken, requireAnalyst, asyncHandler(async (req, res) => {
  // Get total user count
  const totalUsers = await getRow('SELECT COUNT(*) as count FROM users');
  
  // Get users by role
  const usersByRole = await getAllRows(
    'SELECT role, COUNT(*) as count FROM users GROUP BY role'
  );

  // Get recent user activity
  const recentUsers = await getAllRows(
    `SELECT u.first_name, u.last_name, u.role, u.created_at,
            COUNT(mr.id) as reports_created
     FROM users u
     LEFT JOIN monthly_reports mr ON u.id = mr.created_by
     GROUP BY u.id
     ORDER BY u.created_at DESC
     LIMIT 10`
  );

  // Get user activity summary
  const userActivity = await getRow(
    `SELECT 
       COUNT(DISTINCT u.id) as total_users,
       COUNT(DISTINCT mr.created_by) as active_users,
       COUNT(mr.id) as total_reports
     FROM users u
     LEFT JOIN monthly_reports mr ON u.id = mr.created_by`
  );

  res.json({
    overview: {
      totalUsers: totalUsers.count,
      usersByRole: usersByRole.reduce((acc: any, curr: any) => {
        acc[curr.role] = curr.count;
        return acc;
      }, {}),
      totalReports: userActivity.total_reports,
      activeUsers: userActivity.active_users
    },
    recentUsers: recentUsers.map(user => ({
      firstName: user.first_name,
      lastName: user.last_name,
      role: user.role,
      createdAt: user.created_at,
      reportsCreated: user.reports_created
    }))
  });
}));

// Search users (analysts only)
router.get('/search/:query', authenticateToken, requireAnalyst, asyncHandler(async (req, res) => {
  const query = req.params.query;
  const searchTerm = `%${query}%`;

  const users = await getAllRows(
    `SELECT id, email, role, first_name, last_name, created_at
     FROM users
     WHERE email LIKE ? OR first_name LIKE ? OR last_name LIKE ?
     ORDER BY created_at DESC`,
    [searchTerm, searchTerm, searchTerm]
  );

  res.json({
    users: users.map(user => ({
      id: user.id,
      email: user.email,
      role: user.role,
      firstName: user.first_name,
      lastName: user.last_name,
      createdAt: user.created_at
    }))
  });
}));

export default router;
