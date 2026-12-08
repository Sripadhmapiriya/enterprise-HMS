import { Router } from 'express';
import { prisma } from '@enterprise-hms/database';
import { authenticateToken } from '../middleware/auth';
import { requirePlatformTenant } from '../utils/platformTenant';

const router = Router();

router.use(authenticateToken);
router.use(requirePlatformTenant);

router.get('/', async (_req, res, next) => {
  try {
    const tenants = await prisma.tenant.findMany({
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: tenants });
  } catch (err) {
    next(err);
  }
});

export default router;
