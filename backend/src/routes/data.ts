import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import XLSX from 'xlsx';
import { body, validationResult } from 'express-validator';
import { getRow, runQuery, getAllRows } from '../utils/database';
import { asyncHandler } from '../middleware/errorHandler';
import { authenticateToken, requireAnalyst } from '../middleware/auth';
import { ValidationError } from '../middleware/errorHandler';

const router = Router();

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadPath = process.env.UPLOAD_PATH || './uploads';
    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, { recursive: true });
    }
    cb(null, uploadPath);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    cb(null, file.fieldname + '-' + uniqueSuffix + ext);
  }
});

const fileFilter = (req: any, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
  // Only allow Excel files
  if (file.mimetype === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
      file.mimetype === 'application/vnd.ms-excel') {
    cb(null, true);
  } else {
    cb(new ValidationError('Only Excel files (.xlsx, .xls) are allowed'));
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: parseInt(process.env.MAX_FILE_SIZE || '10485760'), // 10MB default
    files: 2 // Maximum 2 files
  }
});

// Upload monthly data files
router.post('/upload', authenticateToken, requireAnalyst, upload.fields([
  { name: 'productsFile', maxCount: 1 },
  { name: 'ordersFile', maxCount: 1 }
]), [
  body('month').isInt({ min: 1, max: 12 }).withMessage('Month must be between 1 and 12'),
  body('year').isInt({ min: 2020, max: 2030 }).withMessage('Year must be between 2020 and 2030')
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Validation failed',
      details: errors.array()
    });
  }

  const { month, year } = req.body;
  const files = req.files as { [fieldname: string]: Express.Multer.File[] };

  // Check if both files are uploaded
  if (!files.productsFile || !files.ordersFile) {
    return res.status(400).json({
      error: 'Missing files',
      message: 'Both products and orders files are required'
    });
  }

  const productsFile = files.productsFile[0];
  const ordersFile = files.ordersFile[0];

  // Check if report already exists for this month/year
  const existingReport = await getRow(
    'SELECT id FROM monthly_reports WHERE month = ? AND year = ?',
    [month, year]
  );

  if (existingReport) {
    return res.status(409).json({
      error: 'Report already exists',
      message: `A report for ${month}/${year} already exists. Please delete it first or use a different month/year.`
    });
  }

  try {
    // Process products file
    const productsData = await processProductsFile(productsFile.path);
    
    // Process orders file
    const ordersData = await processOrdersFile(ordersFile.path);

    // Calculate metrics
    const metrics = calculateMetrics(productsData, ordersData);

    // Create monthly report
    const reportResult = await runQuery(
      `INSERT INTO monthly_reports 
       (month, year, total_sales, total_orders, average_order_value, 
        total_shipping_charges, paid_delivery_count, free_delivery_count, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        month, year, metrics.totalSales, metrics.totalOrders, metrics.averageOrderValue,
        metrics.totalShippingCharges, metrics.paidDeliveryCount, metrics.freeDeliveryCount,
        req.user!.id
      ]
    );

    const reportId = reportResult.id;

    // Store product performance data
    for (const product of metrics.topProductsByRevenue) {
      await runQuery(
        `INSERT INTO product_performance 
         (report_id, product_name, product_sku, net_revenue, quantity_sold, rank_by_revenue, rank_by_quantity)
          VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          reportId, product.name, product.sku, product.revenue, product.quantity,
          product.rankByRevenue, product.rankByQuantity
        ]
      );
    }

    // Store geographic data
    for (const geo of metrics.geographicData) {
      await runQuery(
        `INSERT INTO geographic_data 
         (report_id, outward_code, order_count, total_value)
          VALUES (?, ?, ?, ?)`,
        [reportId, geo.outwardCode, geo.orderCount, geo.totalValue]
      );
    }

    // Store file upload records
    await runQuery(
      `INSERT INTO file_uploads 
       (report_id, file_type, original_filename, stored_filename, file_size)
        VALUES (?, ?, ?, ?, ?)`,
      [reportId, 'products', productsFile.originalname, productsFile.filename, productsFile.size]
    );

    await runQuery(
      `INSERT INTO file_uploads 
       (report_id, file_type, original_filename, stored_filename, file_size)
        VALUES (?, ?, ?, ?, ?)`,
      [reportId, 'orders', ordersFile.originalname, ordersFile.filename, ordersFile.size]
    );

    res.status(201).json({
      message: 'Monthly data uploaded and processed successfully',
      report: {
        id: reportId,
        month,
        year,
        metrics
      }
    });

  } catch (error) {
    // Clean up uploaded files on error
    if (productsFile) fs.unlinkSync(productsFile.path);
    if (ordersFile) fs.unlinkSync(ordersFile.path);
    
    throw error;
  }
}));

// Get monthly report data
router.get('/report/:month/:year', authenticateToken, asyncHandler(async (req, res) => {
  const { month, year } = req.params;

  // Get report data
  const report = await getRow(
    `SELECT mr.*, u.first_name, u.last_name 
     FROM monthly_reports mr 
     JOIN users u ON mr.created_by = u.id 
     WHERE mr.month = ? AND mr.year = ?`,
    [month, year]
  );

  if (!report) {
    return res.status(404).json({
      error: 'Report not found',
      message: `No report found for ${month}/${year}`
    });
  }

  // Get product performance data
  const products = await getAllRows(
    `SELECT product_name, product_sku, net_revenue, quantity_sold, 
            rank_by_revenue, rank_by_quantity
     FROM product_performance 
     WHERE report_id = ?
     ORDER BY rank_by_revenue ASC`,
    [report.id]
  );

  // Get geographic data
  const geographic = await getAllRows(
    `SELECT outward_code, order_count, total_value
     FROM geographic_data 
     WHERE report_id = ?
     ORDER BY order_count DESC`,
    [report.id]
  );

  res.json({
    report: {
      id: report.id,
      month: report.month,
      year: report.year,
      totalSales: report.total_sales,
      totalOrders: report.total_orders,
      averageOrderValue: report.average_order_value,
      totalShippingCharges: report.total_shipping_charges,
      paidDeliveryCount: report.paid_delivery_count,
      freeDeliveryCount: report.free_delivery_count,
      createdBy: `${report.first_name} ${report.last_name}`,
      createdAt: report.created_at
    },
    products,
    geographic
  });
}));

// Delete monthly report (only analysts)
router.delete('/report/:month/:year', authenticateToken, requireAnalyst, asyncHandler(async (req, res) => {
  const { month, year } = req.params;

  // Get report and associated files
  const report = await getRow(
    'SELECT id FROM monthly_reports WHERE month = ? AND year = ?',
    [month, year]
  );

  if (!report) {
    return res.status(404).json({
      error: 'Report not found',
      message: `No report found for ${month}/${year}`
    });
  }

  // Get file uploads to delete physical files
  const fileUploads = await getAllRows(
    'SELECT stored_filename FROM file_uploads WHERE report_id = ?',
    [report.id]
  );

  // Delete physical files
  const uploadPath = process.env.UPLOAD_PATH || './uploads';
  for (const file of fileUploads) {
    const filePath = path.join(uploadPath, file.stored_filename);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  }

  // Delete database records (cascade will handle related tables)
  await runQuery('DELETE FROM monthly_reports WHERE id = ?', [report.id]);

  res.json({
    message: `Report for ${month}/${year} deleted successfully`
  });
}));

// Helper function to process products Excel file
async function processProductsFile(filePath: string): Promise<any[]> {
  try {
    const workbook = XLSX.readFile(filePath);
    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];
    const data = XLSX.utils.sheet_to_json(worksheet);

    if (!data || data.length === 0) {
      throw new ValidationError('Products file is empty or invalid');
    }

    // Validate required columns
    const firstRow = data[0] as any;
    const requiredColumns = ['Product Name', 'SKU', 'Net Revenue', 'Quantity Sold'];
    
    for (const col of requiredColumns) {
      if (!(col in firstRow)) {
        throw new ValidationError(`Products file missing required column: ${col}`);
      }
    }

    return data;
  } catch (error) {
    if (error instanceof ValidationError) {
      throw error;
    }
    throw new ValidationError('Failed to process products file');
  }
}

// Helper function to process orders Excel file
async function processOrdersFile(filePath: string): Promise<any[]> {
  try {
    const workbook = XLSX.readFile(filePath);
    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];
    const data = XLSX.utils.sheet_to_json(worksheet);

    if (!data || data.length === 0) {
      throw new ValidationError('Orders file is empty or invalid');
    }

    // Validate required columns
    const firstRow = data[0] as any;
    const requiredColumns = ['Order Total', 'Shipping Postcode', 'Shipping Cost'];
    
    for (const col of requiredColumns) {
      if (!(col in firstRow)) {
        throw new ValidationError(`Orders file missing required column: ${col}`);
      }
    }

    return data;
  } catch (error) {
    if (error instanceof ValidationError) {
      throw error;
    }
    throw new ValidationError('Failed to process orders file');
  }
}

// Helper function to calculate metrics from processed data
function calculateMetrics(productsData: any[], ordersData: any[]): any {
  // Calculate total sales and orders
  const totalSales = ordersData.reduce((sum: number, order: any) => {
    return sum + (parseFloat(order['Order Total']) || 0);
  }, 0);

  const totalOrders = ordersData.length;
  const averageOrderValue = totalOrders > 0 ? totalSales / totalOrders : 0;

  // Calculate shipping metrics
  const shippingData = ordersData.reduce((acc: any, order: any) => {
    const shippingCost = parseFloat(order['Shipping Cost']) || 0;
    if (shippingCost > 0) {
      acc.paidDeliveryCount++;
      acc.totalShippingCharges += shippingCost;
    } else {
      acc.freeDeliveryCount++;
    }
    return acc;
  }, { paidDeliveryCount: 0, freeDeliveryCount: 0, totalShippingCharges: 0 });

  // Process product performance
  const productMap = new Map();
  
  for (const product of productsData) {
    const name = product['Product Name'];
    const sku = product['SKU'];
    const revenue = parseFloat(product['Net Revenue']) || 0;
    const quantity = parseInt(product['Quantity Sold']) || 0;

    if (productMap.has(name)) {
      const existing = productMap.get(name);
      existing.revenue += revenue;
      existing.quantity += quantity;
    } else {
      productMap.set(name, { name, sku, revenue, quantity });
    }
  }

  const products = Array.from(productMap.values());
  
  // Rank by revenue
  products.sort((a, b) => b.revenue - a.revenue);
  products.forEach((product, index) => {
    product.rankByRevenue = index + 1;
  });

  // Rank by quantity
  products.sort((a, b) => b.quantity - a.quantity);
  products.forEach((product, index) => {
    product.rankByQuantity = index + 1;
  });

  // Get top 15 by revenue
  const topProductsByRevenue = products
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 15);

  // Process geographic data
  const geoMap = new Map();
  
  for (const order of ordersData) {
    const postcode = order['Shipping Postcode'];
    const orderTotal = parseFloat(order['Order Total']) || 0;
    
    if (postcode) {
      const outwardCode = postcode.split(' ')[0]; // Extract outward code (e.g., "TN15" from "TN15 7RU")
      
      if (geoMap.has(outwardCode)) {
        const existing = geoMap.get(outwardCode);
        existing.orderCount++;
        existing.totalValue += orderTotal;
      } else {
        geoMap.set(outwardCode, { outwardCode, orderCount: 1, totalValue: orderTotal });
      }
    }
  }

  const geographicData = Array.from(geoMap.values())
    .sort((a, b) => b.orderCount - a.orderCount);

  return {
    totalSales,
    totalOrders,
    averageOrderValue,
    totalShippingCharges: shippingData.totalShippingCharges,
    paidDeliveryCount: shippingData.paidDeliveryCount,
    freeDeliveryCount: shippingData.freeDeliveryCount,
    topProductsByRevenue,
    geographicData
  };
}

export default router;
