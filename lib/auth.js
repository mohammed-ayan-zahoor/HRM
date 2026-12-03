import CredentialsProvider from "next-auth/providers/credentials";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";
import bcrypt from "bcryptjs";
import AuditLog from "@/models/AuditLog";
import { getSingleTenantOrg } from "@/lib/tenant";

export const authOptions = {
    providers: [
        CredentialsProvider({
            name: "Credentials",
            credentials: {
                email: { label: "Email", type: "email" },
                password: { label: "Password", type: "password" }
            },
            async authorize(credentials) {
                const email = credentials?.email?.toLowerCase().trim() || "";
                const password = credentials?.password || "";

                if (!email || !password) {
                    return null;
                }

                try {
                    await connectDB();

                    const user = await User.findOne({
                        email: email,
                        deletedAt: null
                    }).select("+passwordHash");

                    if (!user) {
                        return null;
                    }

                    if (user.allowLogin === false) {
                        throw new Error("This profile is for payroll records only and does not have login access.");
                    }

                    const dummyHash = "$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy";
                    const targetHash = user?.passwordHash || dummyHash;
                    const isValid = await bcrypt.compare(password, targetHash);

                    if (!isValid) {
                        return null;
                    }

                    // Single tenant: Get the dedicated organization
                    const activeInstitute = await getSingleTenantOrg();

                    // Audit Log (Successful Auth)
                    try {
                        await AuditLog.create({
                            action: "user.login",
                            actor: user._id,
                            target: { resourceString: "Auth" },
                            institute: activeInstitute._id,
                            status: "success",
                            details: {
                                method: "credentials",
                                actorSnapshot: {
                                    name: user.fullName || `${user.profile?.firstName || ""} ${user.profile?.lastName || ""}`.trim(),
                                    role: user.role,
                                    ip: "local"
                                }
                            }
                        });
                    } catch (_) {}

                    try {
                        await User.findByIdAndUpdate(user._id, { lastLogin: new Date() });
                    } catch (_) {}

                    return {
                        id: user._id.toString(),
                        email: user.email,
                        name: user.fullName || `${user.profile?.firstName || ""} ${user.profile?.lastName || ""}`.trim() || user.email,
                        role: user.role || "admin",
                        profile: {
                            avatar: user.profile?.avatar || null,
                            firstName: user.profile?.firstName || "",
                            lastName: user.profile?.lastName || "",
                            phone: user.profile?.phone || "",
                            gender: user.profile?.gender || ""
                        },
                        permissions: user.permissions || [],
                        institute: {
                            id: activeInstitute._id.toString(),
                            _id: activeInstitute._id.toString(),
                            name: activeInstitute.name,
                            code: activeInstitute.code
                        }
                    };
                } catch (error) {
                    console.error("Auth authorize error:", error);
                    return null;
                }
            }
        })
    ],
    callbacks: {
        async jwt({ token, user, trigger, session }) {
            if (user) {
                token.id = user.id;
                token.role = user.role;
                token.name = user.name;
                token.email = user.email;
                token.institute = user.institute;
                token.profile = user.profile;
            }
            if (trigger === "update" && session) {
                if (session.name !== undefined) token.name = session.name;
                if (session.email !== undefined) token.email = session.email;
                if (session.profile !== undefined) {
                    token.profile = { ...(token.profile || {}), ...session.profile };
                }
            }
            return token;
        },
        async session({ session, token }) {
            if (token) {
                session.user.id = token.id;
                session.user.role = token.role || "admin";
                session.user.name = token.name;
                session.user.email = token.email;
                session.user.institute = token.institute;
                session.user.instituteId = token.institute?.id || token.institute?._id;
                session.user.profile = token.profile;
            }
            return session;
        }
    },
    pages: {
        signIn: "/login",
        error: "/login"
    },
    session: {
        strategy: "jwt",
        maxAge: 30 * 24 * 60 * 60 // 30 days
    },
    secret: process.env.NEXTAUTH_SECRET || (process.env.NODE_ENV === "production" ? undefined : "default_hrm_secret_key_12345")
};
