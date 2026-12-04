import express, { Request, Response } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import bodyParser from 'body-parser';
import { initLoginJournal } from './services/loginJournal';
import { testConnection } from './config/database';
import passport from './config/passport';

// Routes
import authRoutes from './routes/authRoutes';
import creditRoutes from './routes/creditRoutes';
import paymentRoutes, { webhookRouter } from './routes/paymentRoutes';
import adminRoutes from './routes/adminRoutes';
import yapayZekaRoutes from './routes/yapayZekaRoutes';
import { initHizSiniri } from './services/hizSiniri';
import { initYapayZekaIsleri } from './services/yapayZeka/isler';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  credentials: true,
}));

// Önemli: Stripe webhook route'u ÖNCE tanımlanmalı çünkü raw body gerekiyor
app.use('/api', webhookRouter);

// Yapay zekâ uçları kendi gövde sınırıyla, genel JSON ayrıştırıcıdan önce bağlanır
app.use('/api/ai', yapayZekaRoutes);

// Diğer JSON parsing middleware'leri
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Not: Stripe webhook raw body parsing, paymentRoutes.ts'de route-specific olarak yapılıyor

// Passport middleware
app.use(passport.initialize());

// Health check
app.get('/health', (req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// API routes health check
app.get('/api', (req: Request, res: Response) => {
  res.json({ 
    message: 'API çalışıyor',
    routes: [
      '/api/auth - Authentication',
      '/api/credits - Credit management',
      '/api/payments - Payments',
      '/api/admin - Admin panel',
      '/api/ai - Korumalı görsel ve video üretimi'
    ]
  });
});

// API Routes
app.use('/api', paymentRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/credits', creditRoutes);
app.use('/api/admin', adminRoutes);

// 404 handler
app.use((req: Request, res: Response) => {
  res.status(404).json({ error: 'Endpoint bulunamadı' });
});

// Error handler
app.use((err: any, req: Request, res: Response, next: any) => {
  console.error('Global error handler:', err);
  res.status(err.status || 500).json({
    error: err.message || 'Sunucu hatası',
  });
});

// Start server
async function startServer() {
  const connected = await testConnection();
  
  if (connected) {
    await initLoginJournal();
    await initHizSiniri();
    await initYapayZekaIsleri();
    app.listen(PORT, () => {
      console.log(`🚀 Server ${PORT} portunda çalışıyor`);
      console.log(`📍 Health check: http://localhost:${PORT}/health`);
      console.log(`🔗 API: http://localhost:${PORT}/api`);
    });
  } else {
    console.error('❌ Veritabanı bağlantısı başarısız. Server başlatılamadı.');
    process.exit(1);
  }
}

startServer();
