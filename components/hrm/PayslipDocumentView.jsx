"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { ArrowLeft, Printer, RefreshCw, FileDown } from "lucide-react";
import { SkeletonPayslip } from "@/components/shared/Skeleton";

// Number to Words INR converter helper
function numberToWords(num) {
  const val = Math.floor(Number(num) || 0);
  if (!val) return "Zero Rupees Only";

  const a = [
    "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
    "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"
  ];
  const b = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

  const convert = (n) => {
    if (n < 20) return a[n];
    if (n < 100) return b[Math.floor(n / 10)] + (n % 10 !== 0 ? " " + a[n % 10] : "");
    if (n < 1000) {
      const hundreds = Math.floor(n / 100);
      const remaining = n % 100;
      return a[hundreds] + " Hundred" + (remaining !== 0 ? " and " + convert(remaining) : "");
    }
    return "";
  };

  let words = "";
  let n = val;

  if (n >= 10000000) {
    words += convert(Math.floor(n / 10000000)) + " Crore ";
    n %= 10000000;
  }
  if (n >= 100000) {
    words += convert(Math.floor(n / 100000)) + " Lakh ";
    n %= 100000;
  }
  if (n >= 1000) {
    words += convert(Math.floor(n / 1000)) + " Thousand ";
    n %= 1000;
  }
  if (n > 0) {
    words += convert(n);
  }

  return words.trim() + " Rupees Only";
}

export default function PayslipDocumentView({ slipId }) {
  const [payslip, setPayslip] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchPayslip = async () => {
    if (!slipId) return;
    try {
      setLoading(true);
      const res = await fetch(`/api/v1/hr/payslips/${slipId}`);
      if (res.ok) {
        const data = await res.json();
        setPayslip(data.payslip);
      }
    } catch (err) {
      console.error("Failed to load payslip:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPayslip();
  }, [slipId]);

  const handlePrint = () => {
    if (typeof window !== "undefined") {
      window.print();
    }
  };

  if (loading) {
    return <SkeletonPayslip />;
  }

  if (!payslip) {
    return (
      <div className="p-8 text-center bg-white border border-[#E6E9F0] rounded-[6px] max-w-lg mx-auto m-8">
        <h3 className="text-[16px] font-semibold text-[#1B2030]">Payslip Not Found</h3>
        <p className="text-[13px] text-[#667085] mt-1 mb-4">The requested payslip record does not exist.</p>
        <Link href="/admin/hr/payslips" className="btn-cta inline-flex">
          Back to Payroll
        </Link>
      </div>
    );
  }

  const staff = payslip.staff || {};
  const prof = staff.profile || {};
  const org = (payslip.institute && payslip.institute.name !== "Default Institute") ? payslip.institute : { name: "Quantech Infosystem LLP" };
  const rawEarnings = payslip.earnings || [];
  const basic = payslip.basicSalary || 0;
  const hasBasicInEarnings = rawEarnings.some(e => (e.componentName || e.title || e.name || "").toLowerCase().includes("basic"));
  const earnings = hasBasicInEarnings ? rawEarnings : [{ componentName: "Basic Salary", amount: basic }, ...rawEarnings];
  const deductions = payslip.deductions || [];
  const gross = payslip.grossSalary || earnings.reduce((s, e) => s + (e.amount || 0), 0);
  const totalDed = payslip.deductionsTotal || deductions.reduce((s, d) => s + (d.amount || 0), 0);
  const net = payslip.netSalary || (gross - totalDed);

  return (
    <div className="p-4 sm:p-8 space-y-6">
      {/* Top Action Bar (no-print) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 max-w-[794px] mx-auto print:hidden">
        <Link
          href="/admin/hr/payslips"
          className="inline-flex items-center gap-2 text-[14px] font-semibold text-[#667085] hover:text-[#1B2030] transition-colors"
        >
          <ArrowLeft size={16} />
          <span>Back to Manage Payroll</span>
        </Link>

        <div className="flex items-center gap-2.5">
          <a
            href={`/api/v1/hr/payslips/${payslip._id}/pdf`}
            download
            className="h-[40px] px-4 rounded-[6px] bg-[#7A2FB0] hover:bg-[#662396] text-white text-[14px] font-semibold flex items-center gap-2 transition-colors"
          >
            <FileDown size={16} />
            <span>Download PDF</span>
          </a>
          <button
            type="button"
            onClick={handlePrint}
            className="h-[40px] px-4 rounded-[6px] bg-white border border-[#D5DAE5] text-[#1B2030] text-[14px] font-semibold flex items-center gap-2 hover:bg-[#F3F4F8] transition-colors cursor-pointer"
          >
            <Printer size={16} />
            <span>Print Payslip</span>
          </button>
        </div>
      </div>

      {/* A4 Document Container */}
      <div
        id="payslip-document"
        className="w-full max-w-[794px] mx-auto bg-white border border-[#E6E9F0] rounded-[4px] p-8 sm:p-12 shadow-sm text-[#1B2030] print:border-none print:shadow-none print:p-0"
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b-2 border-[#1B2030] pb-6 mb-6">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <div className="w-8 h-8 rounded-[4px] bg-gradient-to-tr from-[#9B51E0] to-[#FD6D8E] flex items-center justify-center text-white font-extrabold text-[16px]">
                V
              </div>
              <span className="text-[20px] font-bold tracking-tight text-[#1B2030]">
                {org.name}
              </span>
            </div>
            <p className="text-[12px] text-[#667085]">Software Solutions · HRMS · Automation</p>
          </div>

          <div className="text-right">
            <h2 className="text-[18px] font-bold text-[#1B2030] uppercase tracking-wide">
              Payslip
            </h2>
            <p className="text-[13px] font-medium text-[#7A2FB0] mt-0.5">
              Month: {payslip.month} / {payslip.year}
            </p>
          </div>
        </div>

        {/* Employee Details Strip */}
        <div className="bg-[#F7F8FB] rounded-[4px] p-4 grid grid-cols-2 sm:grid-cols-4 gap-4 text-[12px] mb-6 border border-[#E3E5EA]">
          <div>
            <span className="text-[#667085] block">Employee Name</span>
            <strong className="text-[#1B2030] text-[13px]">{`${prof.firstName || ""} ${prof.lastName || ""}`.trim() || staff.email}</strong>
          </div>
          <div>
            <span className="text-[#667085] block">Employee ID</span>
            <strong className="text-[#1B2030] text-[13px] font-mono">{staff.enrollmentNumber || "EMP-001"}</strong>
          </div>
          <div>
            <span className="text-[#667085] block">Designation</span>
            <strong className="text-[#1B2030] text-[13px]">{staff.hrDetails?.designation?.name || "Staff Member"}</strong>
          </div>
          <div>
            <span className="text-[#667085] block">Payment Status</span>
            <strong className={`text-[13px] uppercase font-bold ${
              payslip.paymentStatus === "paid"
                ? "text-[#3F7D1F]"
                : payslip.paymentStatus === "partial"
                ? "text-[#D97706]"
                : "text-[#DC2626]"
            }`}>{payslip.paymentStatus || "Unpaid"}</strong>
          </div>
        </div>

        {/* 2-Column Earnings & Deductions Table */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mb-6">
          {/* Earnings */}
          <div className="border border-[#E6E9F0] rounded-[4px] overflow-hidden">
            <div className="bg-[#F7F8FB] px-4 py-2 font-semibold text-[13px] border-b border-[#E6E9F0] flex justify-between text-[#3F7D1F]">
              <span>Earnings</span>
              <span>Amount (₹)</span>
            </div>
            <div className="divide-y divide-[#F0F2F6] text-[12px]">
              {earnings.map((e, idx) => (
                <div key={idx} className="px-4 py-2.5 flex justify-between gap-3">
                  <span className="text-[#4F586D]">{e.componentName || e.title || e.name || "Allowance"}</span>
                  <span className="font-medium text-[#1B2030] tabular-nums whitespace-nowrap shrink-0">
                    ₹{(e.amount || 0).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Deductions */}
          <div className="border border-[#E6E9F0] rounded-[4px] overflow-hidden">
            <div className="bg-[#F7F8FB] px-4 py-2 font-semibold text-[13px] border-b border-[#E6E9F0] flex justify-between text-[#EF4444]">
              <span>Deductions</span>
              <span>Amount (₹)</span>
            </div>
            <div className="divide-y divide-[#F0F2F6] text-[12px]">
              {deductions.length > 0 ? (
                deductions.map((d, idx) => (
                  <div key={idx} className="px-4 py-2.5 flex justify-between gap-3">
                    <span className="text-[#4F586D]">{d.componentName || d.title || d.name || "Deduction"}</span>
                    <span className="font-medium text-[#EF4444] tabular-nums whitespace-nowrap shrink-0">
                      -₹{(d.amount || 0).toLocaleString()}
                    </span>
                  </div>
                ))
              ) : (
                <div className="px-4 py-6 text-center text-[#667085]">No deductions applied</div>
              )}
            </div>
          </div>
        </div>

        {/* Totals Summary */}
        <div className="border-t-2 border-[#1B2030] pt-4 space-y-2 mb-6 text-[13px]">
          <div className="flex justify-between font-medium">
            <span className="text-[#667085]">Gross Earnings:</span>
            <span className="tabular-nums font-bold text-[#1B2030]">₹{gross.toLocaleString()}</span>
          </div>
          <div className="flex justify-between font-medium">
            <span className="text-[#667085]">Total Deductions:</span>
            <span className="tabular-nums font-bold text-[#EF4444]">-₹{totalDed.toLocaleString()}</span>
          </div>
          <div className="flex justify-between text-[16px] font-extrabold pt-2 border-t border-[#E6E9F0]">
            <span className="text-[#1B2030]">Net Payable:</span>
            <span className="tabular-nums text-[#3F7D1F]">₹{net.toLocaleString()}</span>
          </div>
        </div>

        {/* Amount in words */}
        <div className="bg-[#F7F8FB] p-3 rounded-[4px] border border-[#E3E5EA] text-[12px] mb-8">
          <span className="text-[#667085]">Amount in Words: </span>
          <strong className="text-[#1B2030] italic">{numberToWords(net)}</strong>
        </div>

        {/* Signature Row */}
        <div className="pt-12 flex items-end justify-between text-[12px] text-[#667085]">
          <div className="text-center">
            <div className="w-36 border-b border-[#1B2030] mb-1.5" />
            <span>Employee Signature</span>
          </div>
          <div className="text-center">
            <div className="w-36 border-b border-[#1B2030] mb-1.5" />
            <span>Authorized Signatory</span>
          </div>
        </div>
      </div>
    </div>
  );
}
