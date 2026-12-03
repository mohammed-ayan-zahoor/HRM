import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import LeaveRequest from "@/models/LeaveRequest";
import mongoose from "mongoose";
import { getAuthScope, requireRole } from "@/lib/getAuthScope";
import { markLeaveAttendance } from "@/lib/leaveAttendance";

export async function PATCH(req, { params }) {
    try {
        const scope = await getAuthScope();
        const denied = requireRole(scope);
        if (denied) return denied;
        const { instituteId, user, session } = scope;
        const role = user?.role || 'admin';
        const userId = user?.id || user?._id;

        const { id } = await params;
        const body = await req.json();
        const { status, adminComment } = body;

        if (!status || !['APPROVED', 'REJECTED', 'CANCELLED'].includes(status)) {
            return NextResponse.json({ error: "Invalid status value" }, { status: 400 });
        }

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return NextResponse.json({ error: "Leave request not found" }, { status: 404 });
        }

        await connectDB();

        const updateFields = {
            status,
            approvedAt: new Date(),
        };
        if (userId && mongoose.Types.ObjectId.isValid(userId)) {
            updateFields.approvedBy = new mongoose.Types.ObjectId(userId);
        }
        if (adminComment !== undefined) {
            updateFields.adminComment = adminComment.trim();
        }

        // Atomic transition guard: only a PENDING request can be approved/rejected/cancelled
        const leave = await LeaveRequest.findOneAndUpdate(
            { _id: id, institute: instituteId, status: "PENDING" },
            { $set: updateFields },
            { returnDocument: "after" }
        );
        if (!leave) {
            const exists = await LeaveRequest.exists({ _id: id, institute: instituteId });
            if (!exists) {
                return NextResponse.json({ error: "Leave request not found" }, { status: 404 });
            }
            return NextResponse.json({ error: "Leave request has already been processed" }, { status: 409 });
        }

            // If APPROVED, auto-mark Staff Attendance as 'on_leave'
            if (status === 'APPROVED') {
                await markLeaveAttendance({
                    instituteId,
                    staffId: leave.user,
                    startDate: leave.startDate,
                    endDate: leave.endDate,
                    markedBy: user?.id || user?._id || session?.user?.id,
                    reason: leave.reason,
                });
            }

            // Trigger Notification and Pusher Beams push notification to applicant
            try {
                const Notification = (await import("@/models/Notification")).default;
                const notifTitle = `Leave Request ${status === 'APPROVED' ? 'Approved' : 'Rejected'}`;
                const notifBody = `Your leave request has been ${status.toLowerCase()}.${leave.adminComment ? ` Remark: ${leave.adminComment}` : ''}`;

                await Notification.create({
                    institute: instituteId,
                    recipient: leave.user,
                    recipientRole: "instructor",
                    title: notifTitle,
                    message: notifBody,
                    type: "LEAVE_STATUS",
                    metadata: {
                        leaveId: leave._id.toString(),
                        status: status,
                        startDate: leave.startDate,
                        endDate: leave.endDate
                    },
                    link: "/leaves"
                });

                const { getBeamsInstance, getPusherInstance } = await import("@/lib/pusher");
                const beamsClient = await getBeamsInstance(instituteId);
                if (beamsClient && leave.user) {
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
                                type: "leave",
                                status: status,
                                leaveId: leave._id.toString(),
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
                    const pushRes = await beamsClient.publishToUsers([leave.user.toString()], payload);
                    console.log(`[Leave Push] Dispatched push notification for user ${leave.user}:`, pushRes);
                }

                try {
                    const pusher = await getPusherInstance(instituteId);
                    if (pusher && leave.user) {
                        await pusher.trigger(`user-${leave.user.toString()}`, 'leave-status-updated', {
                            leaveId: leave._id.toString(),
                            status: status,
                            title: notifTitle,
                            message: notifBody
                        });
                    }
                } catch (chErr) {
                    console.error("[Leave Push] Pusher channel trigger error:", chErr);
                }
            } catch (notifErr) {
                console.error("[Leave Push] Error creating notification or push:", notifErr);
            }

        return NextResponse.json({ success: true, leaveRequest: leave });
    } catch (error) {
        console.error("PATCH /api/v1/hr/leave-requests/[id] error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
