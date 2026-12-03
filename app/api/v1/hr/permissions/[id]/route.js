import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import GatePass from "@/models/GatePass";
import mongoose from "mongoose";
import { getAuthScope, requireRole } from "@/lib/getAuthScope";

export async function PATCH(req, { params }) {
    try {
        const scope = await getAuthScope();
        const denied = requireRole(scope);
        if (denied) return denied;
        const { instituteId, user, session } = scope;
        const role = user.role || 'admin';

        const resolvedParams = await params;
        const { id } = resolvedParams;
        const body = await req.json();
        const { status, adminComment, securityNotes } = body;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return NextResponse.json({ error: "Permission request not found" }, { status: 404 });
        }

        await connectDB();

        const gatePass = await GatePass.findOne({ _id: id, institute: instituteId });
        if (!gatePass) {
            return NextResponse.json({ error: "Gate pass not found" }, { status: 404 });
        }

        const isAdmin = ['admin', 'super_admin'].includes(role);

        if (status === 'CANCELLED') {
            // Requester or admin can cancel if pending
            const isOwner = gatePass.requestedBy?.toString() === session.user.id || gatePass.user?.toString() === session.user.id;
            if (!isAdmin && !isOwner) {
                return NextResponse.json({ error: "Forbidden: Not your permission request" }, { status: 403 });
            }
            if (gatePass.status !== 'PENDING' && !isAdmin) {
                return NextResponse.json({ error: "Only pending requests can be cancelled" }, { status: 400 });
            }
            gatePass.status = 'CANCELLED';
            if (adminComment) gatePass.adminComment = adminComment;
        } else if (['APPROVED', 'REJECTED'].includes(status)) {
            if (!isAdmin) {
                return NextResponse.json({ error: "Only administrators and HODs can approve or reject permissions" }, { status: 403 });
            }
            gatePass.status = status;
            gatePass.approvedBy = session.user.id;
            gatePass.approvedAt = new Date();
            if (adminComment !== undefined) gatePass.adminComment = adminComment;

            // Trigger Notification and Pusher Beams push notification to applicant
            try {
                const targetUserId = gatePass.user?.toString() || gatePass.requestedBy?.toString();
                if (targetUserId) {
                    const Notification = (await import("@/models/Notification")).default;
                    const notifTitle = `Out-Pass Permission ${status === 'APPROVED' ? 'Approved' : 'Rejected'}`;
                    const notifBody = `Your out-pass permission (${gatePass.durationHours || 'short leave'}) has been ${status.toLowerCase()}.${gatePass.adminComment ? ` Note: ${gatePass.adminComment}` : ''}`;

                    await Notification.create({
                        institute: instituteId,
                        recipient: targetUserId,
                        recipientRole: gatePass.recipientType === 'student' ? 'student' : 'instructor',
                        title: notifTitle,
                        message: notifBody,
                        type: "PERMISSION",
                        metadata: {
                            gatePassId: gatePass._id.toString(),
                            status: status,
                            category: gatePass.category,
                            departureTime: gatePass.departureTime,
                            expectedReturnTime: gatePass.expectedReturnTime
                        },
                        link: "/leaves"
                    });

                    const { getBeamsInstance, getPusherInstance } = await import("@/lib/pusher");
                    const beamsClient = await getBeamsInstance(instituteId);
                    if (beamsClient) {
                        const payload = {
                            apns: {
                                aps: {
                                    alert: { title: notifTitle, body: notifBody },
                                    sound: "default"
                                }
                            },
                            fcm: {
                                notification: {
                                    title: notifTitle,
                                    body: notifBody,
                                    channel_id: "high_importance_channel",
                                    sound: "default"
                                },
                                data: {
                                    title: notifTitle,
                                    body: notifBody,
                                    type: "permission",
                                    status: status,
                                    gatePassId: gatePass._id.toString(),
                                    instituteId: instituteId.toString()
                                },
                                priority: "high"
                            },
                            web: {
                                notification: {
                                    title: notifTitle,
                                    body: notifBody,
                                    deep_link: `${process.env.NEXT_PUBLIC_APP_URL || "https://imsportal.3ftech.in"}/leaves`
                                }
                            }
                        };
                        const pushRes = await beamsClient.publishToUsers([targetUserId], payload);
                        console.log(`[Permission Push] Dispatched push notification for user ${targetUserId}:`, pushRes);
                    }

                    try {
                        const pusher = await getPusherInstance(instituteId);
                        if (pusher) {
                            await pusher.trigger(`user-${targetUserId}`, 'permission-status-updated', {
                                gatePassId: gatePass._id.toString(),
                                status: status,
                                title: notifTitle,
                                message: notifBody
                            });
                        }
                    } catch (chErr) {
                        console.error("[Permission Push] Pusher channel trigger error:", chErr);
                    }
                }
            } catch (notifErr) {
                console.error("[Permission Push] Error creating notification or push:", notifErr);
            }
        } else if (['DEPARTED', 'COMPLETED'].includes(status)) {
            // Marking exit or return (by admin, staff, gatekeeper, or the teacher themselves)
            const isOwner = gatePass.user?.toString() === session.user.id || gatePass.requestedBy?.toString() === session.user.id;
            const canUpdateGate = isAdmin || ['staff', 'instructor'].includes(role) || isOwner;
            if (!canUpdateGate) {
                return NextResponse.json({ error: "Forbidden: Cannot update gate status" }, { status: 403 });
            }
            gatePass.status = status;
            if (status === 'DEPARTED') {
                gatePass.departedAt = new Date();
            }
            if (status === 'COMPLETED') {
                gatePass.returnedAt = new Date();
                if (gatePass.departedAt) {
                    const diffMs = gatePass.returnedAt.getTime() - new Date(gatePass.departedAt).getTime();
                    gatePass.actualDurationMinutes = Math.max(1, Math.round(diffMs / 60000));
                }
            }
            if (securityNotes !== undefined) gatePass.securityNotes = securityNotes;
        } else {
            return NextResponse.json({ error: "Invalid status" }, { status: 400 });
        }

        await gatePass.save();

        const populated = await GatePass.findById(gatePass._id)
            .populate('requestedBy', 'profile.firstName profile.lastName email role')
            .populate('approvedBy', 'profile.firstName profile.lastName email role')
            .populate('user', 'profile.firstName profile.lastName email profile.phone profile.avatar');

        return NextResponse.json({ success: true, permission: populated });
    } catch (error) {
        console.error("PATCH /api/v1/hr/permissions/[id] error:", error);
        return NextResponse.json({ error: error.message || "Internal Server Error" }, { status: 500 });
    }
}

export async function DELETE(req, { params }) {
    try {
        const scope = await getAuthScope();
        const denied = requireRole(scope);
        if (denied) return denied;
        const { instituteId, user, session } = scope;
        const role = user.role || 'admin';

        const resolvedParams = await params;
        const { id } = resolvedParams;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return NextResponse.json({ error: "Permission request not found" }, { status: 404 });
        }

        await connectDB();

        const gatePass = await GatePass.findOne({ _id: id, institute: instituteId });
        if (!gatePass) {
            return NextResponse.json({ error: "Gate pass not found" }, { status: 404 });
        }

        const isAdmin = ['admin', 'super_admin'].includes(role);
        const isOwner = gatePass.requestedBy?.toString() === session.user.id;

        if (!isAdmin && (!isOwner || gatePass.status !== 'PENDING')) {
            return NextResponse.json({ error: "Cannot delete this permission request" }, { status: 403 });
        }

        await GatePass.findByIdAndDelete(id);
        return NextResponse.json({ success: true, message: "Permission request deleted" });
    } catch (error) {
        console.error("DELETE /api/v1/hr/permissions/[id] error:", error);
        return NextResponse.json({ error: error.message || "Internal Server Error" }, { status: 500 });
    }
}
