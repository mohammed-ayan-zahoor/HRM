import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import BiometricDevice from "@/models/BiometricDevice";
import BiometricRawEvent from "@/models/BiometricRawEvent";
import { triggerBiometricProcessor } from "@/services/biometricProcessor";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function textResponse(content, status = 200) {
    const buf = Buffer.from(content, "utf-8");
    return new NextResponse(buf, {
        status,
        headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Content-Length": buf.byteLength.toString(),
            "Connection": "close"
        }
    });
}

// ── GET: Device Handshake & Heartbeat ──────────────────────────────────────────
export async function GET(req, { params }) {
    const resolvedParams = await (params instanceof Promise ? params : Promise.resolve(params));
    const slugList = resolvedParams?.slug || [];
    const seg = (slugList[0] || "").toLowerCase().replace(/\.aspx$/, "");

    const { searchParams } = new URL(req.url);
    const sn = searchParams.get("SN")?.trim();

    if (!sn) return textResponse("Missing SN\n", 400);

    await connectDB();
    const device = await BiometricDevice.findOne({ serial: sn });

    if (!device || device.status !== "active" || device.transport !== "adms") {
        return textResponse("Unauthorized Device\n", 401);
    }

    // 1. Heartbeat / Command Polling: /iclock/getrequest
    if (seg === "getrequest") {
        const clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip");
        const now = new Date();
        if (!device.lastSeenAt || (now.getTime() - new Date(device.lastSeenAt).getTime()) > 60000) {
            await BiometricDevice.updateOne({ _id: device._id }, { $set: { lastSeenAt: now, lastIp: clientIp } });
        }
        return textResponse("OK\n");
    }

    // 2. Initialization Handshake: /iclock/cdata
    if (seg === "cdata") {
        const stamp = device.attlogStamp ? `ATTLOGStamp=${device.attlogStamp}` : "ATTLOGStamp=None";
        const responseBody = [
            `GET OPTION FROM: ${sn}`,
            stamp,
            "ErrorDelay=30",
            "Delay=10",
            "TransInterval=1",
            "TransFlag=TransData AttLog",
            "Realtime=1"
        ].join("\n") + "\n";

        return textResponse(responseBody);
    }

    // Quarantine unrecognized GET paths
    console.warn(`[Biometric Quarantine GET] Path: /iclock/${slugList.join("/")}?${searchParams.toString()}`);
    return textResponse("Not Found\n", 404);
}

// ── POST: Attendance Punch Push ───────────────────────────────────────────────
export async function POST(req, { params }) {
    const resolvedParams = await (params instanceof Promise ? params : Promise.resolve(params));
    const slugList = resolvedParams?.slug || [];
    const seg = (slugList[0] || "").toLowerCase().replace(/\.aspx$/, "");

    const { searchParams } = new URL(req.url);
    const sn = searchParams.get("SN")?.trim();
    const table = searchParams.get("table");

    if (!sn) return textResponse("Missing SN\n", 400);

    await connectDB();
    const device = await BiometricDevice.findOne({ serial: sn });

    if (!device || device.status !== "active" || device.transport !== "adms") {
        return textResponse("Unauthorized Device\n", 401);
    }

    if (seg === "cdata") {
        // Non-ATTLOG tables (OPERLOG, USERINFO, etc.) are ignored safely without storing
        if (table !== "ATTLOG") {
            return textResponse("OK: 0\n");
        }

        const rawBody = await req.text();
        const lines = rawBody.split(/\r?\n/).filter(line => line.trim().length > 0);
        const validEvents = [];
        const rejectedEvents = [];
        let newestLocalTime = null;

        for (const line of lines) {
            const parts = line.split("\t");
            if (parts.length >= 2) {
                const pin = parts[0].trim();
                const localTimeStr = parts[1].trim(); // "YYYY-MM-DD HH:mm:ss"

                // Explicit timezone normalization using fixed IST (+05:30)
                const occurredAt = new Date(`${localTimeStr.replace(" ", "T")}+05:30`);

                if (!isNaN(occurredAt.getTime())) {
                    const isHistorical = occurredAt < new Date(device.ingestFrom);
                    validEvents.push({
                        deviceId: sn,
                        pin,
                        occurredAt,
                        deviceLocalTime: localTimeStr,
                        status: parts[2] || "0",
                        verifyMode: parts[3] || "1",
                        source: "adms",
                        rawLine: line,
                        state: isHistorical ? "historical" : "pending"
                    });

                    if (!newestLocalTime || localTimeStr > newestLocalTime) {
                        newestLocalTime = localTimeStr;
                    }
                } else {
                    rejectedEvents.push({
                        deviceId: sn,
                        pin: pin || "UNKNOWN",
                        occurredAt: new Date(),
                        deviceLocalTime: localTimeStr,
                        source: "adms",
                        rawLine: line,
                        state: "rejected",
                        error: "Invalid date format"
                    });
                }
            } else {
                rejectedEvents.push({
                    deviceId: sn,
                    pin: "UNKNOWN",
                    occurredAt: new Date(),
                    deviceLocalTime: "UNKNOWN",
                    source: "adms",
                    rawLine: line,
                    state: "rejected",
                    error: "Malformed TSV line"
                });
            }
        }

        const allToInsert = [...validEvents, ...rejectedEvents];

        if (allToInsert.length > 0) {
            try {
                await BiometricRawEvent.insertMany(allToInsert, { ordered: false });
            } catch (err) {
                // Bulk write errors: inspect if all write errors were duplicate key (code 11000)
                const writeErrors = err.writeErrors || (err.code === 11000 ? [{ code: 11000 }] : []);
                const hasInfraError = writeErrors.some(e => e.code !== 11000);

                if (hasInfraError || (!err.writeErrors && err.code !== 11000)) {
                    console.error("[Biometric Ingest Critical Failure]", err);
                    // HTTP 503 forces the hardware terminal to retain its internal buffer and retry
                    return textResponse("Service Unavailable\n", 503);
                }
            }

            // Update device cursor and last punch time
            const updateFields = { lastPunchAt: new Date() };
            if (newestLocalTime) updateFields.attlogStamp = newestLocalTime;
            await BiometricDevice.updateOne({ _id: device._id }, { $set: updateFields });

            // Trigger non-blocking asynchronous event processor
            triggerBiometricProcessor();
        }

        // Return received count (OK: N) per ZKTeco push specifications
        return textResponse(`OK: ${lines.length}\n`);
    }

    // Quarantine unrecognized POST paths
    console.warn(`[Biometric Quarantine POST] Path: /iclock/${slugList.join("/")}?${searchParams.toString()}`);
    return textResponse("Not Found\n", 404);
}
