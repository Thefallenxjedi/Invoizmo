import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth.js';
import { validate } from '../../middleware/validate.js';
import {
  createProductSchema,
  listProductsSchema,
  productIdSchema,
  updateProductSchema,
} from './product.schema.js';
import * as controller from './product.controller.js';

const router = Router();

router.use(requireAuth);

router.post('/', validate(createProductSchema), controller.create);
router.get('/', validate(listProductsSchema, 'query'), controller.list);
router.get('/:id', validate(productIdSchema, 'params'), controller.getById);
router.patch('/:id', validate(productIdSchema, 'params'), validate(updateProductSchema), controller.update);
router.delete('/:id', validate(productIdSchema, 'params'), controller.remove);

export default router;
