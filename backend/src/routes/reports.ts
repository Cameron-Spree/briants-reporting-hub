import { Router } from 'express';
import PDFDocument from 'pdfkit';
import { authenticateToken } from '../middleware/auth';
import { asyncHandler } from '../middleware/errorHandler';
import { getAllRows, getRow } from '../utils/database';

const router = Router();

// Get list of all available monthly reports
router.get('/list', authenticateToken, asyncHandler(async (req, res) => {
  const reports = await getAllRows(
    `SELECT mr.id, mr.month, mr.year, mr.total_sales, mr.total_orders, 
            mr.average_order_value, mr.created_at,
            u.first_name, u.last_name
     FROM monthly_reports mr
     JOIN users u ON mr.created_by = u.id
     ORDER BY mr.year DESC, mr.month DESC`
  );

  res.json({
    reports: reports.map(report => ({
      id: report.id,
      month: report.month,
      year: report.year,
      totalSales: report.total_sales,
      totalOrders: report.total_orders,
      averageOrderValue: report.average_order_value,
      createdBy: `${report.first_name} ${report.last_name}`,
      createdAt: report.created_at
    }))
  });
}));

// Get report summary for dashboard
router.get('/summary', authenticateToken, asyncHandler(async (req, res) => {
  // Get latest report
  const latestReport = await getRow(
    `SELECT mr.*, u.first_name, u.last_name 
     FROM monthly_reports mr
     JOIN users u ON mr.created_by = u.id
     ORDER BY mr.year DESC, mr.month DESC
     LIMIT 1`
  );

  if (!latestReport) {
    return res.json({
      hasData: false,
      message: 'No reports available'
    });
  }

  // Get total reports count
  const totalReports = await getRow(
    'SELECT COUNT(*) as count FROM monthly_reports'
  );

  // Get total sales across all reports
  const totalSales = await getRow(
    'SELECT SUM(total_sales) as total FROM monthly_reports'
  );

  // Get average monthly sales
  const avgMonthlySales = await getRow(
    'SELECT AVG(total_sales) as average FROM monthly_reports'
  );

  res.json({
    hasData: true,
    latestReport: {
      month: latestReport.month,
      year: latestReport.year,
      totalSales: latestReport.total_sales,
      totalOrders: latestReport.total_orders,
      averageOrderValue: latestReport.average_order_value,
      createdBy: `${latestReport.first_name} ${latestReport.last_name}`,
      createdAt: latestReport.created_at
    },
    summary: {
      totalReports: totalReports.count,
      totalSales: totalSales.total || 0,
      averageMonthlySales: avgMonthlySales.average || 0
    }
  });
}));

// Generate PDF report
router.get('/pdf/:month/:year', authenticateToken, asyncHandler(async (req, res) => {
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

  // Create PDF document
  const doc = new PDFDocument({
    size: 'A4',
    margins: {
      top: 50,
      bottom: 50,
      left: 50,
      right: 50
    }
  });

  // Set response headers
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="briants-report-${month}-${year}.pdf"`);

  // Pipe PDF to response
  doc.pipe(res);

  // Add company header
  doc.fontSize(24)
     .font('Helvetica-Bold')
     .text('Briants Intelligence Hub', { align: 'center' });
  
  doc.moveDown(0.5);
  doc.fontSize(16)
     .font('Helvetica')
     .text(`Monthly Sales Report - ${getMonthName(month)} ${year}`, { align: 'center' });
  
  doc.moveDown(2);

  // Add report metadata
  doc.fontSize(12)
     .font('Helvetica-Bold')
     .text('Report Information');
  
  doc.fontSize(10)
     .font('Helvetica')
     .text(`Generated: ${new Date().toLocaleDateString('en-GB')}`)
     .text(`Created by: ${report.first_name} ${report.last_name}`)
     .text(`Report period: ${getMonthName(month)} ${year}`);
  
  doc.moveDown(1);

  // Add key metrics
  doc.fontSize(14)
     .font('Helvetica-Bold')
     .text('Key Performance Indicators');
  
  doc.fontSize(10)
     .font('Helvetica')
     .text(`Total Sales: £${report.total_sales.toLocaleString('en-GB', { minimumFractionDigits: 2 })}`)
     .text(`Total Orders: ${report.total_orders.toLocaleString('en-GB')}`)
     .text(`Average Order Value: £${report.average_order_value.toLocaleString('en-GB', { minimumFractionDigits: 2 })}`)
     .text(`Total Shipping Charges: £${report.total_shipping_charges.toLocaleString('en-GB', { minimumFractionDigits: 2 })}`)
     .text(`Paid Delivery Orders: ${report.paid_delivery_count.toLocaleString('en-GB')}`)
     .text(`Free Delivery Orders: ${report.free_delivery_count.toLocaleString('en-GB')}`);
  
  doc.moveDown(1);

  // Add product performance table
  if (products.length > 0) {
    doc.fontSize(14)
       .font('Helvetica-Bold')
       .text('Top Products by Revenue');
    
    doc.moveDown(0.5);

    // Table header
    const tableTop = doc.y;
    let tableLeft = 50;
    
    doc.fontSize(9)
       .font('Helvetica-Bold')
       .text('Rank', tableLeft, tableTop)
       .text('Product Name', tableLeft + 40, tableTop)
       .text('SKU', tableLeft + 200, tableTop)
       .text('Revenue', tableLeft + 280, tableTop)
       .text('Quantity', tableLeft + 350, tableTop);

    // Table rows
    let currentY = tableTop + 20;
    products.slice(0, 15).forEach((product, index) => {
      if (currentY > 700) { // Check if we need a new page
        doc.addPage();
        currentY = 50;
      }

      doc.fontSize(8)
         .font('Helvetica')
         .text((index + 1).toString(), tableLeft, currentY)
         .text(product.product_name.substring(0, 30), tableLeft + 40, currentY)
         .text(product.product_sku || '-', tableLeft + 200, currentY)
         .text(`£${product.net_revenue.toLocaleString('en-GB', { minimumFractionDigits: 2 })}`, tableLeft + 280, currentY)
         .text(product.quantity_sold.toString(), tableLeft + 350, currentY);

      currentY += 15;
    });

    doc.moveDown(2);
  }

  // Add geographic summary
  if (geographic.length > 0) {
    doc.fontSize(14)
       .font('Helvetica-Bold')
       .text('Geographic Distribution (Top 10 Areas)');
    
    doc.moveDown(0.5);

    let geoY = doc.y;
    let geoLeft = 50;
    
    doc.fontSize(9)
       .font('Helvetica-Bold')
       .text('Postcode Area', geoLeft, geoY)
       .text('Orders', geoLeft + 100, geoY)
       .text('Total Value', geoLeft + 180, geoY);

    geographic.slice(0, 10).forEach((geo, index) => {
      geoY += 15;
      
      doc.fontSize(8)
         .font('Helvetica')
         .text(geo.outward_code, geoLeft, geoY)
         .text(geo.order_count.toString(), geoLeft + 100, geoY)
         .text(`£${geo.total_value.toLocaleString('en-GB', { minimumFractionDigits: 2 })}`, geoLeft + 180, geoY);
    });
  }

  // Add footer
  doc.fontSize(8)
     .font('Helvetica')
     .text('Generated by Briants Intelligence Hub', 50, 750, { align: 'center' });

  // Finalize PDF
  doc.end();
}));

// Get available months and years for filtering
router.get('/filters', authenticateToken, asyncHandler(async (req, res) => {
  const months = await getAllRows(
    'SELECT DISTINCT month FROM monthly_reports ORDER BY month'
  );

  const years = await getAllRows(
    'SELECT DISTINCT year FROM monthly_reports ORDER BY year DESC'
  );

  res.json({
    months: months.map(m => m.month),
    years: years.map(y => y.year)
  });
}));

// Get report comparison data
router.get('/compare', authenticateToken, asyncHandler(async (req, res) => {
  const { months, years } = req.query;

  if (!months || !years) {
    return res.status(400).json({
      error: 'Missing parameters',
      message: 'Both months and years are required'
    });
  }

  const monthArray = Array.isArray(months) ? months : [months];
  const yearArray = Array.isArray(years) ? years : [years];

  const reports = await getAllRows(
    `SELECT month, year, total_sales, total_orders, average_order_value
     FROM monthly_reports 
     WHERE month IN (${monthArray.map(() => '?').join(',')}) 
     AND year IN (${yearArray.map(() => '?').join(',')})
     ORDER BY year DESC, month DESC`,
    [...monthArray, ...yearArray]
  );

  res.json({
    reports: reports.map(report => ({
      month: report.month,
      year: report.year,
      totalSales: report.total_sales,
      totalOrders: report.total_orders,
      averageOrderValue: report.average_order_value
    }))
  });
}));

// Helper function to get month name
function getMonthName(month: number): string {
  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  return months[month - 1] || 'Unknown';
}

export default router;
