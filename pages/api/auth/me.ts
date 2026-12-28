/**
 * GET /api/auth/me - The signed-in user, or 401
 */

import { withAuth } from '../../../lib/auth';

export default withAuth((_req, res, user) => res.status(200).json(user));
