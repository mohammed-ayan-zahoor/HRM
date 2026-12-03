import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getSingleTenantOrg } from '@/lib/tenant';

/**
 * Middleware for single-tenant HRM data scoping.
 * Returns the single organization's ID for all queries.
 */
export async function getInstituteScope(req) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
        throw new Error('Unauthorized');
    }

    const org = await getSingleTenantOrg();
    const instituteId = org._id.toString();
    const role = String(session.user.role || '').toLowerCase();

    return {
        user: session.user,
        instituteId,
        isSuperAdmin: role === 'super_admin' || role === 'admin'
    };
}
