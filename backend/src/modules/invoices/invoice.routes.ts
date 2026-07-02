import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth.js';
import { validate } from '../../middleware/validate.js';
import {
  createInvoiceSchema,
  invoiceIdSchema,
  listInvoicesSchema,
  updateInvoiceSchema,
} from './invoice.schema.js';
import * as controller from './invoice.controller.js';
import { createInvoicePaymentLink } from '../payments/payment.controller.js';

const router = Router();

router.use(requireAuth);

router.post('/', validate(createInvoiceSchema), controller.create);
router.get('/', validate(listInvoicesSchema, 'query'), controller.list);
router.get('/:id', validate(invoiceIdSchema, 'params'), controller.getById);
router.get('/:id/pdf', validate(invoiceIdSchema, 'params'), controller.downloadPdf);
router.patch('/:id', validate(invoiceIdSchema, 'params'), validate(updateInvoiceSchema), controller.update);
router.post('/:id/send', validate(invoiceIdSchema, 'params'), controller.send);
router.post('/:id/payment-link', validate(invoiceIdSchema, 'params'), createInvoicePaymentLink);
router.post('/:id/void', validate(invoiceIdSchema, 'params'), controller.voidHandler);
router.delete('/:id', validate(invoiceIdSchema, 'params'), controller.remove);

export default router;
