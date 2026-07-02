import { Router } from 'express';
import authRoutes from '../modules/auth/auth.routes.js';
import userRoutes from '../modules/users/user.routes.js';
import clientRoutes from '../modules/clients/client.routes.js';
import productRoutes from '../modules/products/product.routes.js';
import invoiceRoutes from '../modules/invoices/invoice.routes.js';
import paymentRoutes from '../modules/payments/payment.routes.js';

const router = Router();

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/clients', clientRoutes);
router.use('/products', productRoutes);
router.use('/invoices', invoiceRoutes);
router.use('/payments', paymentRoutes);

export default router;
