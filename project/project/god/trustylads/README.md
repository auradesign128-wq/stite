# TrustyLads E-commerce Platform

Streetwear that screams YOU. Premium collection for the bold and confident.

## 🚀 Quick Start

### Prerequisites
- Node.js 18+ 
- MongoDB
- Redis (optional)

### Installation

1. Clone the repository
```bash
git clone <repository-url>
cd trustylads
```

2. Install dependencies
```bash
# Install backend dependencies
cd backend && npm install

# Install frontend dependencies  
cd ../frontend && npm install
```

3. Environment Setup
```bash
# Backend - create .env file in backend directory
cp backend/.env.example backend/.env

# Frontend - create .env file in frontend directory  
cp frontend/.env.example frontend/.env
```

4. Start Development Servers
```bash
# Start backend (from backend directory)
cd backend && npm run dev

# Start frontend (from frontend directory)
cd frontend && npm run dev
```

## 📁 Project Structure

```
trustylads/
├── backend/          # Express.js API server
│   ├── src/
│   │   ├── models/   # MongoDB models
│   │   ├── routes/   # API routes
│   │   ├── middleware/
│   │   ├── services/
│   │   └── utils/
│   └── package.json
├── frontend/         # React.js client
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── hooks/
│   │   ├── store/
│   │   └── utils/
│   └── package.json
└── docker/          # Docker configuration
```

## 🛠 Tech Stack

### Backend
- **Framework**: Express.js
- **Database**: MongoDB with Mongoose
- **Authentication**: JWT
- **Payment**: Razorpay
- **File Upload**: Cloudinary
- **Email**: Nodemailer
- **Cache**: Redis
- **Validation**: Express Validator

### Frontend  
- **Framework**: React 18 with TypeScript
- **Routing**: React Router v6
- **State Management**: Zustand
- **UI**: Tailwind CSS
- **Animations**: Framer Motion
- **HTTP Client**: Axios with React Query
- **Forms**: React Hook Form
- **Icons**: Lucide React

## 🔧 Environment Variables

### Backend (.env)
```
NODE_ENV=development
PORT=5000
MONGODB_URI=mongodb://localhost:27017/trustylads
JWT_SECRET=your-jwt-secret
JWT_EXPIRES_IN=24h
JWT_REFRESH_SECRET=your-refresh-secret
JWT_REFRESH_EXPIRES_IN=7d

# Razorpay
RAZORPAY_KEY_ID=your-razorpay-key-id
RAZORPAY_KEY_SECRET=your-razorpay-key-secret
RAZORPAY_WEBHOOK_SECRET=your-webhook-secret

# Cloudinary
CLOUDINARY_CLOUD_NAME=your-cloud-name
CLOUDINARY_API_KEY=your-api-key
CLOUDINARY_API_SECRET=your-api-secret

# Email
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password

# Redis (optional)
REDIS_URL=redis://localhost:6379

# Admin
ADMIN_EMAIL=admin@trustylads.com
ADMIN_PASSWORD=admin123

# Frontend URL
FRONTEND_URL=http://localhost:3000
```

### Frontend (.env)
```
VITE_API_URL=http://localhost:5000
VITE_RAZORPAY_KEY_ID=your-razorpay-key-id
VITE_GA_MEASUREMENT_ID=your-ga-id
```

## 📦 Features

- **Product Management**: CRUD operations for products
- **Order Management**: Complete order lifecycle
- **Payment Integration**: Razorpay payment gateway
- **Admin Panel**: Dashboard for managing orders and products
- **Cart & Checkout**: Shopping cart with persistent storage
- **Order Tracking**: Real-time order status updates
- **Responsive Design**: Mobile-first approach
- **Authentication**: JWT-based admin authentication
- **File Upload**: Image upload with Cloudinary
- **Email Notifications**: Order confirmations and updates

## 🚀 Deployment

### Backend Deployment
1. Build the application: `npm run build`
2. Set production environment variables
3. Deploy to your preferred platform (Heroku, Railway, etc.)

### Frontend Deployment  
1. Build the application: `npm run build`
2. Deploy the `dist` folder to Netlify, Vercel, or similar

## 📝 API Documentation

The API follows RESTful conventions:

- `GET /api/products` - Get all products
- `GET /api/products/:id` - Get single product
- `POST /api/orders` - Create new order
- `GET /api/orders/:orderId` - Get order details
- `POST /api/admin/login` - Admin login
- `GET /api/admin/stats` - Dashboard statistics

## 🤝 Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the MIT License.

## 📞 Support

For support, email support@trustylads.com or join our WhatsApp support.