import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth.js';
import { validate } from '../../middleware/validate.js';
import {
  clientIdSchema,
  createClientSchema,
  listClientsSchema,
  updateClientSchema,
} from './client.schema.js';
import * as controller from './client.controller.js';

const router = Router();

router.use(requireAuth);

router.post('/', validate(createClientSchema), controller.create);
router.get('/', validate(listClientsSchema, 'query'), controller.list);
router.get('/:id', validate(clientIdSchema, 'params'), controller.getById);
router.patch('/:id', validate(clientIdSchema, 'params'), validate(updateClientSchema), controller.update);
router.delete('/:id', validate(clientIdSchema, 'params'), controller.remove);

export default router;
