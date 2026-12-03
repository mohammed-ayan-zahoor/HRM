import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import GatePass from "@/models/GatePass";
import { getAuthScope, requireRole } from "@/lib/getAuthScope";

export async function GET(req) {
    try {
        const { instituteId, user, session } = await getAuthScope();
        const role = user.role || 'admin';

        const { searchParams } = new URL(req.url);
        const status = searchParams.get('status');
        const recipientType = searchParams.get('recipientType');
        const date = searchParams.get('date');

        await connectDB();

        const query = { institute: instituteId };

        if (role === 'instructor') {
            query.$or = [
                { requestedBy: session.user.id },
                { user: session.user.id }
            ];
        } else if (!['admin', 'super_admin', 'staff'].includes(role)) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }

        if (status && status !== 'ALL') {
            query.status = status;
        }

        if (recipientType && recipientType !== 'ALL') {
            query.recipientType = recipientType;
        }

        if (date) {
            const startOfDay = new Date(date);
            startOfDay.setHours(0, 0, 0, 0);
            const endOfDay = new Date(date);
            endOfDay.setHours(23, 59, 59, 999);
            query.requestDate = { $gte: startOfDay, $lte: endOfDay };
        }

        const permissions = await GatePass.find(query)
            .populate('requestedBy', 'profile.firstName profile.lastName email role')
            .populate('approvedBy', 'profile.firstName profile.lastName email role')
            .populate('user', 'profile.firstName profile.lastName email profile.phone profile.avatar')
            .sort({ createdAt: -1 });

        return NextResponse.json({ success: true, permissions });
    } catch (error) {
        console.error("GET /api/v1/hr/permissions error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

export async function POST(req) {
    try {
        const scope = await getAuthScope();
        const denied = requireRole(scope);
        if (denied) return denied;
        const { instituteId, user, session } = scope;
        const role = user.role || 'admin';

        if (!['instructor', 'staff', 'admin', 'super_admin'].includes(role)) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }

        const body = await req.json();
        const {
            recipientType = 'staff',
            userId,
            studentId,
            recipientName,
            recipientDetails = {},
            requestDate,
            departureTime,
            expectedReturnTime,
            durationHours = "1 hour",
            category = 'personal_errand',
            reason,
            autoApprove = false
        } = body;

        if (!recipientName?.trim() || !departureTime || !expectedReturnTime || !reason?.trim()) {
            return NextResponse.json({ error: "Recipient name, departure time, expected return time, and reason are required." }, { status: 400 });
        }

        await connectDB();

        // Generate unique pass number: GP-YYYY-XXXXX
        const year = new Date().getFullYear();
        const randomSuffix = Math.floor(1000 + Math.random() * 9000);
        const passNumber = `GP-${year}-${Date.now().toString().slice(-4)}${randomSuffix.toString().slice(-2)}`;

        const isAdmin = ['admin', 'super_admin'].includes(role);
        const shouldAutoApprove = autoApprove && isAdmin;

        const gatePass = await GatePass.create({
            passNumber,
            institute: instituteId,
            recipientType,
            user: userId || (recipientType === 'staff' && !isAdmin ? session.user.id : undefined),
            student: studentId || undefined,
            recipientName: recipientName.trim(),
            recipientDetails,
            requestDate: requestDate ? new Date(requestDate) : new Date(),
            departureTime,
            expectedReturnTime,
            durationHours,
            category,
            reason: reason.trim(),
            status: shouldAutoApprove ? 'APPROVED' : 'PENDING',
            requestedBy: session.user.id,
            approvedBy: shouldAutoApprove ? session.user.id : undefined,
            approvedAt: shouldAutoApprove ? new Date() : undefined,
            adminComment: shouldAutoApprove ? "Directly authorized by Admin" : undefined
        });

        // Trigger notification for admin if submitted as pending
        if (!shouldAutoApprove) {
            try {
                const Notification = (await import("@/models/Notification")).default;
                const requesterName = session.user.name || session.user.email || "Staff Member";
                await Notification.create({
                    institute: instituteId,
                    recipientRole: "admin",
                    title: "New Out-Pass / Permission Request",
                    message: `${requesterName} requested permission for ${recipientName} (${durationHours})`,
                    type: "PERMISSION",
                    metadata: {
                        gatePassId: gatePass._id.toString(),
                        departureTime,
                        expectedReturnTime,
                        durationHours
                    },
                    link: "/admin/hr/leave-requests"
                });

                // Dispatch push notification to institute admins
                try {
                    const User = (await import("@/models/User")).default;
                    const adminUsers = await User.find({
                        institute: instituteId,
                        role: { $in: ['admin', 'super_admin'] },
                        deletedAt: null
                    }).select('_id');
                    const adminIds = adminUsers.map(a => a._id.toString());
                    if (adminIds.length > 0) {
                        const { getBeamsInstance, getPusherInstance } = await import("@/lib/pusher");
                        const beamsClient = await getBeamsInstance(instituteId);
                        if (beamsClient) {
                            const adminPayload = {
                                apns: {
                                    aps: {
                                        alert: { title: "New Out-Pass Request", body: `${requesterName} requested out-pass (${durationHours})` },
                                        sound: "default"
                                    }
                                },
                                fcm: {
                                    notification: {
                                        title: "New Out-Pass Request",
                                        body: `${requesterName} requested out-pass (${durationHours})`,
                                        channel_id: "high_importance_channel",
                                        sound: "default"
                                    },
                                    data: {
                                        title: "New Out-Pass Request",
                                        body: `${requesterName} requested out-pass (${durationHours})`,
                                        type: "permission",
                                        gatePassId: gatePass._id.toString(),
                                        instituteId: instituteId.toString()
                                    },
                                    priority: "high"
                                }
                            };
                            await beamsClient.publishToUsers(adminIds, adminPayload);
                        }

                        // Broadcast live WebSocket event to open admin dashboards
                        const pusher = await getPusherInstance(instituteId);
                        if (pusher) {
                            await pusher.trigger(`institute-${instituteId}-admin`, 'new-permission-request', {
                                title: "New Out-Pass Request",
                                message: `${requesterName} requested out-pass (${durationHours})`,
                                gatePassId: gatePass._id.toString(),
                                link: "/admin/hr/leave-requests"
                            }).catch(() => {});
                        }
                    }
                } catch (adminPushErr) {
                    console.error("[Permission Apply Push] Error notifying admins:", adminPushErr);
                }
            } catch (nErr) {
                console.error("Failed to create permission notification", nErr);
            }
        }

        return NextResponse.json({ success: true, permission: gatePass }, { status: 201 });
    } catch (error) {
        console.error("POST /api/v1/hr/permissions error:", error);
        return NextResponse.json({ error: error.message || "Internal Server Error" }, { status: 500 });
    }
}
