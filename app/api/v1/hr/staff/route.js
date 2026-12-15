import { NextResponse } from "next/server";
import { getAuthScope, requireRole } from "@/lib/getAuthScope";
import { validateStaffFields, maskSensitiveStaffData } from "@/lib/hrValidation";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";
import Department from "@/models/Department";
import Designation from "@/models/Designation";
import SalaryComponent from "@/models/SalaryComponent";
import { createAuditLog } from "@/services/auditService";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import mongoose from "mongoose";

export async function GET(req) {
    try {
        const scope = await getAuthScope();
        const { instituteId } = scope;
        const { searchParams } = new URL(req.url);
        const roleFilter = searchParams.get('role');
        const designationFilter = searchParams.get('designation');
        const departmentFilter = searchParams.get('department');
        const archivedParam = searchParams.get('archived') === 'true';
        const search = searchParams.get('search')?.trim();

        if (archivedParam) {
            const denied = requireRole(scope);
            if (denied) return denied;
        }

        await connectDB();

        const query = {
            institute: instituteId,
            role: { $in: ['admin', 'instructor', 'staff'] },
            email: { $ne: 'admin@hrm.local' },
            deletedAt: archivedParam ? { $ne: null } : null
        };

        if (roleFilter && roleFilter !== 'all') {
            if (roleFilter === 'office_staff') {
                query.role = 'staff';
                query.allowLogin = true;
            } else if (roleFilter === 'support_staff') {
                query.role = 'staff';
                query.allowLogin = false;
            } else {
                query.role = roleFilter;
            }
        }

        if (designationFilter && mongoose.Types.ObjectId.isValid(designationFilter)) {
            query['hrDetails.designation'] = designationFilter;
        }

        if (departmentFilter && mongoose.Types.ObjectId.isValid(departmentFilter)) {
            query.department = new mongoose.Types.ObjectId(departmentFilter);
        }

        if (search) {
            const safeSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            query.$or = [
                { 'profile.firstName': { $regex: safeSearch, $options: 'i' } },
                { 'profile.lastName': { $regex: safeSearch, $options: 'i' } },
                { email: { $regex: safeSearch, $options: 'i' } },
                { 'profile.phone': { $regex: safeSearch, $options: 'i' } },
                { employeeCode: { $regex: safeSearch, $options: 'i' } },
                { enrollmentNumber: { $regex: safeSearch, $options: 'i' } }
            ];
        }

        const pageParam = parseInt(searchParams.get('page') || '0', 10);
        const limitParam = parseInt(searchParams.get('limit') || '0', 10);
        const limit = limitParam > 0 ? Math.min(limitParam, 500) : 0;
        const skip = pageParam > 0 && limit > 0 ? (pageParam - 1) * limit : 0;

        let staffQuery = User.find(query)
            .populate('department', 'name code shiftTimings')
            .populate('hrDetails.designation', 'name')
            .populate('hrDetails.reportingManager', 'profile.firstName profile.lastName employeeCode')
            .populate('hrDetails.earnings.component', 'name type')
            .populate('hrDetails.deductions.component', 'name type')
            .select('-passwordHash -faceDescriptor')
            .sort({ createdAt: -1 });

        if (limit > 0) {
            staffQuery = staffQuery.skip(skip).limit(limit);
        }

        const staffMembersRaw = await staffQuery;

        const staffMembers = staffMembersRaw.map((s) => maskSensitiveStaffData(s, scope.role));

        const allCounts = await User.aggregate([
            { $match: { institute: instituteId, deletedAt: null, role: { $in: ['admin', 'instructor', 'staff'] }, email: { $ne: 'admin@hrm.local' } } },
            { 
                $group: { 
                    _id: "$role",
                    count: { $sum: 1 } 
                } 
            }
        ]);

        const counts = { all: staffMembers.length };
        allCounts.forEach(c => {
            counts[c._id] = c.count;
        });

        return NextResponse.json({ staffMembers, counts });
    } catch (error) {
        console.error("Failed to fetch staff members:", error);
        return NextResponse.json({ error: "Failed to fetch staff members" }, { status: 500 });
    }
}

export async function POST(req) {
    try {
        const scope = await getAuthScope();
        const denied = requireRole(scope);
        if (denied) return denied;
        const { instituteId } = scope;
        const body = await req.json();
        const validationErr = validateStaffFields(body);
        if (validationErr) {
            return NextResponse.json({ error: validationErr }, { status: 400 });
        }

        let {
            firstName,
            lastName,
            name,
            phone,
            email,
            password,
            role,
            designation,
            department,
            qualification,
            joiningDate,
            dateHired,
            basicSalary,
            overtimeEligible = true,
            overtimeExemptReason,
            skillGrade,
            wageZone,
            hasDisability = false,
            allowLogin = true,
            gender,
            bloodGroup,
            dob,
            address,
            panNumber,
            uanNumber,
            esiNumber,
            bankDetails,
            biometricId,
            permissions,
            employeeId,
            employeeCode,
            avatar,
            emergencyContact,
            employmentType,
            employmentStatus,
            exitDate,
            probationEndDate,
            reportingManager,
            workLocation
        } = body;

        // Support full name splitting if firstName not provided
        if (!firstName && name) {
            const parts = name.trim().split(" ");
            firstName = parts[0];
            lastName = parts.slice(1).join(" ");
        }

        if (!firstName || !firstName.trim()) {
            return NextResponse.json({ error: "Name is required" }, { status: 400 });
        }

        let assignedRole = 'staff';
        let targetDesig = designation;

        if (role === 'admin' || role === 'super_admin') {
            assignedRole = 'admin';
        } else if (role && role !== 'staff' && !targetDesig) {
            targetDesig = role;
        }

        await connectDB();

        // Handle email and password
        if (overtimeEligible === false && !String(overtimeExemptReason || "").trim()) {
            return NextResponse.json(
                { error: "A documented exempt role or reason is required when disabling Overtime (OT) eligibility." },
                { status: 400 }
            );
        }

        let userEmail = email?.trim()?.toLowerCase();
        let userPassword = password || "Staff@123";

        if (!userEmail) {
            userEmail = `${firstName.toLowerCase().replace(/\s+/g, '')}.${Date.now()}@hrm.internal`;
        }

        const existingUser = await User.findOne({ email: userEmail, deletedAt: null });
        if (existingUser) {
            return NextResponse.json({ error: "A user with this email address already exists" }, { status: 400 });
        }

        // Validate Biometric ID uniqueness
        if (biometricId && biometricId.trim()) {
            const cleanBioId = biometricId.trim();
            const existingBio = await User.findOne({
                institute: instituteId,
                "hrDetails.biometricId": cleanBioId,
                deletedAt: null
            });
            if (existingBio) {
                return NextResponse.json({
                    error: `Biometric PIN ${cleanBioId} is already assigned to ${existingBio.fullName || existingBio.email}`
                }, { status: 400 });
            }
        }

        // Resolve Department (by ID or by name)
        let resolvedDeptId = null;
        if (department) {
            if (mongoose.Types.ObjectId.isValid(department)) {
                resolvedDeptId = new mongoose.Types.ObjectId(department);
            } else {
                let deptDoc = await Department.findOne({
                    institute: instituteId,
                    name: { $regex: new RegExp(`^${department.trim()}$`, "i") },
                    deletedAt: null
                });
                if (!deptDoc) {
                    deptDoc = await Department.create({
                        institute: instituteId,
                        name: department.trim(),
                        code: department.substring(0, 3).toUpperCase()
                    });
                }
                resolvedDeptId = deptDoc._id;
            }
        }

        // Resolve Designation (by ID or by name)
        let resolvedDesigId = null;
        if (targetDesig) {
            if (mongoose.Types.ObjectId.isValid(targetDesig)) {
                resolvedDesigId = new mongoose.Types.ObjectId(targetDesig);
            } else {
                const cleanDesig = targetDesig.trim();
                const escapedDesig = cleanDesig.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
                let desigDoc = await Designation.findOne({
                    institute: instituteId,
                    name: { $regex: new RegExp(`^${escapedDesig}$`, "i") }
                });
                if (desigDoc) {
                    if (desigDoc.deletedAt || !desigDoc.isActive) {
                        desigDoc.deletedAt = null;
                        desigDoc.isActive = true;
                        await desigDoc.save();
                    }
                } else {
                    desigDoc = await Designation.create({
                        institute: instituteId,
                        name: cleanDesig
                    });
                }
                resolvedDesigId = desigDoc._id;
            }
        }

        const customEmpCode = (employeeCode || employeeId || "").toString().trim().toUpperCase();
        if (customEmpCode) {
            const dupCode = await User.findOne({ institute: instituteId, employeeCode: customEmpCode, deletedAt: null });
            if (dupCode) {
                return NextResponse.json({ error: `Employee code ${customEmpCode} is already in use` }, { status: 400 });
            }
        }
        const passwordHash = await bcrypt.hash(userPassword, 10);

        // Parse date hired (supports YYYY-MM-DD and DD/MM/YYYY, anchored in IST)
        let parsedJoiningDate = new Date();
        if (joiningDate) {
            parsedJoiningDate = new Date(joiningDate);
        } else if (dateHired) {
            if (/^\d{4}-\d{2}-\d{2}$/.test(dateHired)) {
                parsedJoiningDate = new Date(`${dateHired}T00:00:00.000+05:30`);
            } else {
                const parts = dateHired.split("/");
                if (parts.length === 3) {
                    parsedJoiningDate = new Date(`${parts[2]}-${parts[1]}-${parts[0]}T00:00:00.000+05:30`);
                }
            }
        }

        const userPayload = {
            institute: instituteId,
            email: userEmail,
            passwordHash,
            role: assignedRole === 'admin' ? 'admin' : 'staff',
            allowLogin: !!allowLogin,
            permissions: Array.isArray(permissions) ? permissions : [],
            department: resolvedDeptId,
            ...(customEmpCode ? { employeeCode: customEmpCode } : {}),
            isActive: true,
            profile: {
                firstName: firstName.trim(),
                lastName: lastName?.trim() || "",
                phone: phone?.trim() || "",
                gender: gender || "",
                bloodGroup: bloodGroup || "",
                avatar: avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(userEmail)}`,
                dateOfBirth: dob ? new Date(dob) : undefined,
                address: address ? {
                    street: address.street || "",
                    city: address.city || "",
                    state: address.state || "",
                    pincode: address.pincode || ""
                } : undefined,
                emergencyContact: emergencyContact ? {
                    name: emergencyContact.name?.trim() || "",
                    phone: emergencyContact.phone?.trim() || "",
                    relation: emergencyContact.relation?.trim() || ""
                } : undefined
            },
            hrDetails: {
                biometricId: biometricId?.trim() || undefined,
                designation: resolvedDesigId,
                qualification: qualification?.trim() || "",
                joiningDate: parsedJoiningDate,
                exitDate: exitDate ? new Date(exitDate) : undefined,
                probationEndDate: probationEndDate ? new Date(probationEndDate) : undefined,
                employmentType: employmentType || "full_time",
                employmentStatus: employmentStatus || "active",
                reportingManager: (reportingManager && mongoose.Types.ObjectId.isValid(reportingManager)) ? new mongoose.Types.ObjectId(reportingManager) : null,
                workLocation: workLocation?.trim() || "",
                basicSalary: basicSalary !== undefined && basicSalary !== "" && !isNaN(Number(basicSalary)) ? parseFloat(basicSalary) : 0,
                overtimeEligible: overtimeEligible !== false,
                overtimeExemptReason: overtimeEligible === false ? String(overtimeExemptReason || "").trim() : "",
                skillGrade: skillGrade?.trim() || "",
                wageZone: wageZone?.trim() || "",
                hasDisability: Boolean(hasDisability),
                panNumber: panNumber?.trim()?.toUpperCase() || "",
                uanNumber: uanNumber?.trim() || "",
                esiNumber: esiNumber?.trim() || "",
                bankDetails: bankDetails ? {
                    accountName: bankDetails.accountName?.trim() || "",
                    accountNumber: bankDetails.accountNumber?.trim() || "",
                    bankName: bankDetails.bankName?.trim() || "",
                    ifscCode: bankDetails.ifscCode?.trim() || "",
                    branch: bankDetails.branch?.trim() || ""
                } : undefined,
                earnings: [],
                deductions: []
            }
        };

        const createdUser = await User.create(userPayload);

        return NextResponse.json({
            message: "Employee created successfully",
            staffMember: createdUser
        }, { status: 201 });
    } catch (error) {
        console.error("Failed to create employee:", error);
        return NextResponse.json({ error: error.message || "Failed to create employee" }, { status: 500 });
    }
}
