import sqlite3 from 'sqlite3';
import path from 'path';
import fs from 'fs';

const dbPath = process.env.DB_PATH || './database/briants.db';

// Ensure database directory exists
const dbDir = path.dirname(dbPath);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

// Create database connection
export const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Error opening database:', err.message);
  } else {
    console.log('Connected to SQLite database');
  }
});

// Initialize database tables
export async function initializeDatabase(): Promise<void> {
  return new Promise((resolve, reject) => {
    db.serialize(() => {
      // Users table
      db.run(`
        CREATE TABLE IF NOT EXISTS users (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          email TEXT UNIQUE NOT NULL,
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL CHECK(role IN ('analyst', 'executive')),
          first_name TEXT NOT NULL,
          last_name TEXT NOT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // Monthly reports table
      db.run(`
        CREATE TABLE IF NOT EXISTS monthly_reports (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          month INTEGER NOT NULL,
          year INTEGER NOT NULL,
          total_sales DECIMAL(15,2) NOT NULL,
          total_orders INTEGER NOT NULL,
          average_order_value DECIMAL(10,2) NOT NULL,
          total_shipping_charges DECIMAL(10,2) NOT NULL,
          paid_delivery_count INTEGER NOT NULL,
          free_delivery_count INTEGER NOT NULL,
          created_by INTEGER NOT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (created_by) REFERENCES users (id),
          UNIQUE(month, year)
        )
      `);

      // Product performance table
      db.run(`
        CREATE TABLE IF NOT EXISTS product_performance (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          report_id INTEGER NOT NULL,
          product_name TEXT NOT NULL,
          product_sku TEXT,
          net_revenue DECIMAL(15,2) NOT NULL,
          quantity_sold INTEGER NOT NULL,
          rank_by_revenue INTEGER,
          rank_by_quantity INTEGER,
          FOREIGN KEY (report_id) REFERENCES monthly_reports (id)
        )
      `);

      // Geographic data table
      db.run(`
        CREATE TABLE IF NOT EXISTS geographic_data (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          report_id INTEGER NOT NULL,
          outward_code TEXT NOT NULL,
          order_count INTEGER NOT NULL,
          total_value DECIMAL(15,2) NOT NULL,
          FOREIGN KEY (report_id) REFERENCES monthly_reports (id)
        )
      `);

      // File uploads table
      db.run(`
        CREATE TABLE IF NOT EXISTS file_uploads (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          report_id INTEGER NOT NULL,
          file_type TEXT NOT NULL CHECK(file_type IN ('products', 'orders')),
          original_filename TEXT NOT NULL,
          stored_filename TEXT NOT NULL,
          file_size INTEGER NOT NULL,
          upload_date DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (report_id) REFERENCES monthly_reports (id)
        )
      `);

      // Create indexes for better performance
      db.run('CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)');
      db.run('CREATE INDEX IF NOT EXISTS idx_reports_month_year ON monthly_reports(month, year)');
      db.run('CREATE INDEX IF NOT EXISTS idx_products_report_id ON product_performance(report_id)');
      db.run('CREATE INDEX IF NOT EXISTS idx_geographic_report_id ON geographic_data(report_id)');
      db.run('CREATE INDEX IF NOT EXISTS idx_geographic_outward_code ON geographic_data(outward_code)');

      // Insert default admin user if no users exist
      db.get('SELECT COUNT(*) as count FROM users', (err, row: any) => {
        if (err) {
          console.error('Error checking users:', err.message);
          reject(err);
          return;
        }

        if (row.count === 0) {
          const bcrypt = require('bcryptjs');
          const defaultPassword = 'admin123'; // Change in production
          const hashedPassword = bcrypt.hashSync(defaultPassword, 12);
          
          db.run(`
            INSERT INTO users (email, password_hash, role, first_name, last_name)
            VALUES (?, ?, ?, ?, ?)
          `, ['admin@briants.co.uk', hashedPassword, 'analyst', 'Admin', 'User'], (err) => {
            if (err) {
              console.error('Error creating default user:', err.message);
            } else {
              console.log('✅ Default admin user created (admin@briants.co.uk / admin123)');
            }
            resolve();
          });
        } else {
          resolve();
        }
      });
    });
  });
}

// Close database connection
export function closeDatabase(): void {
  db.close((err) => {
    if (err) {
      console.error('Error closing database:', err.message);
    } else {
      console.log('Database connection closed');
    }
  });
}

// Helper function to run queries with promises
export function runQuery(sql: string, params: any[] = []): Promise<any> {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function(err) {
      if (err) {
        reject(err);
      } else {
        resolve({ id: this.lastID, changes: this.changes });
      }
    });
  });
}

// Helper function to get single row
export function getRow(sql: string, params: any[] = []): Promise<any> {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) {
        reject(err);
      } else {
        resolve(row);
      }
    });
  });
}

// Helper function to get multiple rows
export function getAllRows(sql: string, params: any[] = []): Promise<any[]> {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) {
        reject(err);
      } else {
        resolve(rows);
      }
    });
  });
}
