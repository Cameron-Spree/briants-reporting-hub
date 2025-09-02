import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { getRow } from '../utils/database';

// Extend Express Request interface to include user
declare global {
  namespace Express {
    interface Request {
      user?: {
        id: number;
        email: string;
        role: 'analyst' | 'executive';
        firstName: string;
        lastName: string;
      };
    }
  }
}

export interface JWTPayload {
  id: number;
  email: string;
  role: 'analyst' | 'executive';
}

// Verify JWT token middleware
export const authenticateToken = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

  if (!token) {
    res.status(401).json({ 
      error: 'Access token required',
      message: 'Please provide a valid authentication token'
    });
    return;
  }

  try {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new Error('JWT_SECRET not configured');
    }

    const decoded = jwt.verify(token, secret) as JWTPayload;
    
    // Verify user still exists in database
    const user = await getRow(
      'SELECT id, email, role, first_name, last_name FROM users WHERE id = ?',
      [decoded.id]
    );

    if (!user) {
      res.status(401).json({ 
        error: 'Invalid token',
        message: 'User no longer exists'
      });
      return;
    }

    // Attach user info to request
    req.user = {
      id: user.id,
      email: user.email,
      role: user.role,
      firstName: user.first_name,
      lastName: user.last_name
    };

    next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      res.status(401).json({ 
        error: 'Invalid token',
        message: 'Token is malformed or expired'
      });
    } else if (error instanceof jwt.TokenExpiredError) {
      res.status(401).json({ 
        error: 'Token expired',
        message: 'Please log in again'
      });
    } else {
      console.error('JWT verification error:', error);
      res.status(500).json({ 
        error: 'Authentication error',
        message: 'Internal server error during authentication'
      });
    }
  }
};

// Role-based access control middleware
export const requireRole = (allowedRoles: ('analyst' | 'executive')[]) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ 
        error: 'Authentication required',
        message: 'Please log in to access this resource'
      });
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({ 
        error: 'Insufficient permissions',
        message: `This resource requires one of the following roles: ${allowedRoles.join(', ')}`
      });
      return;
    }

    next();
  };
};

// Require analyst role (full access)
export const requireAnalyst = requireRole(['analyst']);

// Require any authenticated user (analyst or executive)
export const requireAuth = requireRole(['analyst', 'executive']);

// Optional authentication (for endpoints that work with or without auth)
export const optionalAuth = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    // No token provided, continue without user
    next();
    return;
  }

  try {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      next();
      return;
    }

    const decoded = jwt.verify(token, secret) as JWTPayload;
    
    const user = await getRow(
      'SELECT id, email, role, first_name, last_name FROM users WHERE id = ?',
      [decoded.id]
    );

    if (user) {
      req.user = {
        id: user.id,
        email: user.email,
        role: user.role,
        firstName: user.first_name,
        lastName: user.last_name
      };
    }

    next();
  } catch (error) {
    // Token invalid, continue without user
    next();
  }
};
