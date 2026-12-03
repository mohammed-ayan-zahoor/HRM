const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const UAN_RE = /^\d{12}$/;
const ESI_RE = /^\d{17}$/;
const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const PHONE_RE = /^[+\d\s()-]{7,20}$/;
const EMAIL_RE = /^\S+@\S+\.\S+$/;

export function validateStaffFields(body) {
  if (body.email !== undefined && body.email !== null && String(body.email).trim() !== "") {
    if (!EMAIL_RE.test(String(body.email).trim().toLowerCase())) {
      return "Please enter a valid email address";
    }
  }
  if (body.phone !== undefined && body.phone !== null && String(body.phone).trim() !== "") {
    if (!PHONE_RE.test(String(body.phone).trim())) {
      return "Please enter a valid phone number";
    }
  }
  if (body.panNumber !== undefined && body.panNumber !== null && String(body.panNumber).trim() !== "") {
    if (!PAN_RE.test(String(body.panNumber).trim().toUpperCase())) {
      return "Invalid PAN format (expected 10 characters, e.g. ABCDE1234F)";
    }
  }
  if (body.uanNumber !== undefined && body.uanNumber !== null && String(body.uanNumber).trim() !== "") {
    if (!UAN_RE.test(String(body.uanNumber).trim())) {
      return "Invalid UAN format (expected 12 digits)";
    }
  }
  if (body.esiNumber !== undefined && body.esiNumber !== null && String(body.esiNumber).trim() !== "") {
    if (!ESI_RE.test(String(body.esiNumber).trim())) {
      return "Invalid ESI format (expected 17 digits)";
    }
  }
  if (body.bankDetails?.ifscCode && String(body.bankDetails.ifscCode).trim() !== "") {
    if (!IFSC_RE.test(String(body.bankDetails.ifscCode).trim().toUpperCase())) {
      return "Invalid IFSC code format (e.g. HDFC0001234)";
    }
  }
  if (body.basicSalary !== undefined && body.basicSalary !== null && body.basicSalary !== "") {
    const sal = Number(body.basicSalary);
    if (isNaN(sal) || sal < 0) {
      return "Basic salary must be 0 or greater";
    }
  }
  if (body.emergencyContact?.phone && String(body.emergencyContact.phone).trim() !== "") {
    if (!PHONE_RE.test(String(body.emergencyContact.phone).trim())) {
      return "Please enter a valid emergency contact phone number";
    }
  }
  if (body.employmentType !== undefined && body.employmentType !== null && body.employmentType !== "") {
    if (!["full_time", "part_time", "contract", "intern"].includes(body.employmentType)) {
      return "Invalid employment type";
    }
  }
  if (body.employmentStatus !== undefined && body.employmentStatus !== null && body.employmentStatus !== "") {
    if (!["active", "probation", "resigned", "terminated", "archived"].includes(body.employmentStatus)) {
      return "Invalid employment status";
    }
  }
  return null;
}

export function validateComponentInput({ calculationType, value }) {
  const num = Number(value);
  if (isNaN(num) || num < 0) {
    return "Amount or percentage must be 0 or greater";
  }
  if (calculationType === "percentage" && num > 100) {
    return "Percentage must be between 0 and 100";
  }
  return null;
}

export function maskSensitiveStaffData(staffDoc, role) {
  if (role === "admin" || role === "super_admin" || !staffDoc) {
    return staffDoc;
  }
  const obj = typeof staffDoc.toObject === "function" ? staffDoc.toObject() : { ...staffDoc };
  if (obj.profile?.dateOfBirth) {
    obj.profile = { ...obj.profile, dateOfBirth: null, dateOfBirthMasked: "••/••/••••" };
  }
  if (obj.hrDetails) {
    const hr = { ...obj.hrDetails };
    if (hr.panNumber) {
      hr.panNumber = `******${String(hr.panNumber).slice(-4)}`;
    }
    if (hr.bankDetails?.accountNumber) {
      hr.bankDetails = {
        ...hr.bankDetails,
        accountNumber: `******${String(hr.bankDetails.accountNumber).slice(-4)}`,
      };
    }
    if (hr.basicSalary !== undefined) {
      hr.basicSalary = null;
      hr.salaryMasked = true;
    }
    obj.hrDetails = hr;
  }
  obj.sensitiveMasked = true;
  return obj;
}
