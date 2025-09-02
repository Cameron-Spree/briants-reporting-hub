# Briants Monthly Sales & Logistics Intelligence Hub

A comprehensive web application for automating monthly sales performance reporting, providing interactive visualizations and data-driven insights for Briants' ecommerce operations.

## 🎯 Project Overview

This application replaces manual Excel-based reporting with an automated, secure, and interactive web platform that processes WooCommerce exports to deliver actionable business intelligence.

## ✨ Key Features

- **Secure Authentication** - Role-based access control (Analyst/Executive)
- **Automated Data Processing** - Excel file ingestion and calculation engine
- **Interactive Dashboard** - Real-time KPIs, product performance, and geographic analysis
- **Postcode Heatmap** - Visual representation of order concentration by area
- **Report Archive** - Historical data access and PDF export functionality
- **Responsive Design** - Modern, professional interface optimized for all devices

## 🏗️ Architecture

- **Frontend**: React 18 + TypeScript + Tailwind CSS
- **Backend**: Node.js + Express + TypeScript
- **Database**: SQLite (can be upgraded to PostgreSQL/MySQL)
- **Authentication**: JWT-based with bcrypt password hashing
- **File Processing**: Excel parsing with xlsx library
- **Maps**: Leaflet.js for interactive postcode visualization

## 🚀 Quick Start

### Prerequisites
- Node.js 18+ 
- npm or yarn

### Installation

1. **Clone and setup:**
```bash
git clone <repository-url>
cd briants-intelligence-hub
```

2. **Install dependencies:**
```bash
# Install backend dependencies
cd backend
npm install

# Install frontend dependencies
cd ../frontend
npm install
```

3. **Environment setup:**
```bash
# Backend
cd backend
cp .env.example .env
# Edit .env with your configuration

# Frontend
cd ../frontend
cp .env.example .env
# Edit .env with your configuration
```

4. **Start development servers:**
```bash
# Terminal 1 - Backend
cd backend
npm run dev

# Terminal 2 - Frontend
cd frontend
npm start
```

5. **Access the application:**
- Frontend: http://localhost:3000
- Backend API: http://localhost:5000

## 📊 Data Requirements

The application expects two Excel files for monthly processing:

1. **Products Export** (.xlsx) - Contains product performance data
2. **Orders Export** (.xlsx) - Contains order and delivery information

Required columns include:
- Order Total
- Shipping Postcode
- Product details
- Delivery charges

## 👥 User Roles

### Analyst
- Full application access
- Data upload and processing
- Report generation and management
- Historical data access

### Executive
- Read-only dashboard access
- Report viewing and export
- Historical report access

## 🔧 Development

### Backend Structure
```
backend/
├── src/
│   ├── controllers/    # Route handlers
│   ├── middleware/     # Authentication, validation
│   ├── models/         # Data models
│   ├── routes/         # API endpoints
│   ├── services/       # Business logic
│   └── utils/          # Helper functions
├── uploads/            # File upload directory
└── database/           # SQLite database files
```

### Frontend Structure
```
frontend/
├── src/
│   ├── components/     # Reusable UI components
│   ├── pages/          # Page components
│   ├── hooks/          # Custom React hooks
│   ├── services/       # API calls
│   ├── types/          # TypeScript definitions
│   └── utils/          # Helper functions
```

## 📈 Business Intelligence Features

- **Sales Metrics**: Total revenue, order count, AOV
- **Delivery Analysis**: Paid vs. free delivery insights
- **Product Performance**: Top 15 by revenue and quantity
- **Geographic Intelligence**: Postcode-based order concentration
- **Historical Trends**: Month-over-month performance comparison

## 🔒 Security Features

- JWT-based authentication
- Role-based access control
- Secure file upload validation
- Input sanitization and validation
- CORS protection

## 🚀 Deployment

### Production Build
```bash
# Frontend
cd frontend
npm run build

# Backend
cd backend
npm run build
npm start
```

### Environment Variables
- `JWT_SECRET`: Secret key for JWT tokens
- `PORT`: Server port (default: 5000)
- `NODE_ENV`: Environment (development/production)

## 📝 License

Proprietary - Briants/Lawsons Group

## 🤝 Support

For technical support or feature requests, contact the development team.

---

**Built for Briants - Empowering data-driven decisions in fencing, garden machinery, and outdoor supplies.**
