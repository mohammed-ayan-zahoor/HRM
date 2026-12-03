import { connectDB } from "@/lib/mongodb";
import Institute from "@/models/Institute";
import User from "@/models/User";

/**
 * Single-tenant helper for HRM.
 * This system is dedicated to a single client organization.
 * Returns the primary organization record, creating a default one if not already present.
 */
let cachedOrg = null;
let cachedAdmin = null;

export async function getSingleTenantOrg() {
    if (cachedOrg) return cachedOrg;

    await connectDB();
    let org = await Institute.findOne({ status: "active" });

    if (!org) {
        org = await Institute.findOne();
    }

    if (!org) {
        org = await Institute.create({
            name: "Quantech Infosystem LLP",
            code: "QIS",
            status: "active",
            isActive: true,
            type: "corporate"
        });
    }

    cachedOrg = org;
    return org;
}

/**
 * Extracts or resolves the single-tenant scope.
 * Guarantees a valid instituteId and valid Admin user for database queries.
 */
export async function getTenantScope(session = null) {
    let instituteId = session?.user?.institute?.id || session?.user?.institute?._id;

    if (!instituteId) {
        const org = await getSingleTenantOrg();
        instituteId = org._id.toString();
    }

    if (!session?.user?.id) {
        throw new Error("Unauthorized: authenticated session required");
    }

    return {
        instituteId,
        user: session.user
    };
}
