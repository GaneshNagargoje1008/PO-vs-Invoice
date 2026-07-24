import React from "react";
import { 
  CheckCircle2, 
  AlertTriangle, 
  XCircle, 
  ArrowRight, 
  FileText, 
  IndianRupee, 
  Calendar, 
  User, 
  Briefcase, 
  Clock,
  AlertCircle,
  TrendingDown,
  TrendingUp,
  HelpCircle,
  Database,
  Layers
} from "lucide-react";
import { ComparisonResult } from "../types";

interface ComparisonAnalyticsProps {
  result: ComparisonResult;
}

export const ComparisonAnalytics: React.FC<ComparisonAnalyticsProps> = ({ result }) => {
  const {
    invoiceSummary,
    poSummary,
    discrepanciesCount,
    verdict,
    auditComments,
    recommendations,
    lineItemsComparison,
    fieldDiscrepancies,
    unrelatedInvoices = [],
    cumulativeInvoices = [],
    cumulativeTotalAmount,
    poTotalAmount,
    remainingBudget,
    fulfillmentPercentage = 100
  } = result;

  // Format currency helper
  const formatCurrency = (val: number | undefined): string => {
    if (val === undefined || isNaN(val)) return "Rs. 0.00";
    const formatted = new Intl.NumberFormat("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(val);
    return `Rs. ${formatted}`;
  };

  // Verdict style configurator
  const verdictConfig = {
    APPROVED: {
      bg: "bg-emerald-50 border-emerald-200",
      text: "text-emerald-800",
      icon: <CheckCircle2 className="w-8 h-8 text-emerald-600 shrink-0" />,
      badge: "bg-emerald-100 text-emerald-800 border-emerald-200",
      label: "Audit Passed (Approved)",
      desc: "This invoice aligns with the generated purchase order. Ready for payment processing."
    },
    FLAGGED_FOR_REVIEW: {
      bg: "bg-amber-50 border-amber-200",
      text: "text-amber-800",
      icon: <AlertTriangle className="w-8 h-8 text-amber-600 shrink-0" />,
      badge: "bg-amber-100 text-amber-800 border-amber-200",
      label: "Flagged For Review",
      desc: "Minor discrepancies or payment terms differences require manual real estate property manager approval."
    },
    REJECTED: {
      bg: "bg-rose-50 border-rose-200",
      text: "text-rose-800",
      icon: <XCircle className="w-8 h-8 text-rose-600 shrink-0" />,
      badge: "bg-rose-100 text-rose-800 border-rose-200",
      label: "Invoice Discrepancies (Rejected)",
      desc: "Significant pricing, quantity, or vendor mismatches detected. Requires immediate correction."
    }
  }[verdict] || {
    bg: "bg-gray-50 border-gray-200",
    text: "text-gray-800",
    icon: <HelpCircle className="w-8 h-8 text-gray-500 shrink-0" />,
    badge: "bg-gray-100 text-gray-800 border-gray-200",
    label: "Under Evaluation",
    desc: "Awaiting final analysis."
  };

  // Line item status badge helper
  const getLineItemStatusBadge = (status: string) => {
    const configs: Record<string, { label: string; bg: string }> = {
      MATCH: { label: "Perfect Match", bg: "bg-emerald-50 text-emerald-700 border-emerald-100" },
      MISMATCH_QTY: { label: "Qty Mismatch", bg: "bg-amber-50 text-amber-700 border-amber-150" },
      MISMATCH_PRICE: { label: "Price Mismatch", bg: "bg-amber-50 text-amber-700 border-amber-150" },
      MISMATCH_BOTH: { label: "Price & Qty Mismatch", bg: "bg-rose-50 text-rose-700 border-rose-100" },
      MISSING_IN_PO: { label: "Scope Creep (Unapproved on PO)", bg: "bg-purple-50 text-purple-700 border-purple-100" },
      MISSING_IN_INVOICE: { label: "Incomplete Billing (Not on Invoice)", bg: "bg-gray-50 text-gray-600 border-gray-200" }
    };
    const c = configs[status] || { label: status, bg: "bg-gray-100 text-gray-800 border-gray-200" };
    return <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border ${c.bg}`}>{c.label}</span>;
  };

  // Severity badge helper
  const getSeverityBadge = (severity: string) => {
    const configs: Record<string, string> = {
      HIGH: "bg-rose-100 text-rose-800 border-rose-200",
      MEDIUM: "bg-amber-100 text-amber-800 border-amber-200",
      LOW: "bg-sky-100 text-sky-800 border-sky-200"
    };
    return (
      <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold border uppercase ${configs[severity] || "bg-gray-100 text-gray-800"}`}>
        {severity}
      </span>
    );
  };

  // Calculate some fun indicators
  const financialDelta = invoiceSummary.totalAmount - poSummary.totalAmount;
  const isOverbilling = financialDelta > 0;
  const matchVendor = invoiceSummary.vendorName?.toLowerCase() === poSummary.vendorName?.toLowerCase();

  return (
    <div id="comparison-analytics-dashboard" className="space-y-6 animate-fade-in select-none">
      
      {/* Unrelated Documents / PO ID Mismatch Warning Banner */}
      {unrelatedInvoices && unrelatedInvoices.length > 0 && (
        <div id="unrelated-documents-warning" className="bg-rose-50 border-2 border-rose-300 rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-rose-100 text-rose-700 rounded-xl shrink-0 border border-rose-200">
              <XCircle className="w-6 h-6" />
            </div>
            <div>
              <h5 className="font-display font-bold text-base text-rose-950">
                {unrelatedInvoices.length} Document(s) NOT Related to PO #{poSummary.poNumber || "Target PO"}
              </h5>
              <p className="text-xs text-rose-800 font-medium">
                The following uploaded document(s) reference a different PO ID and were excluded from cumulative line item audit:
              </p>
            </div>
          </div>
          <div className="space-y-2 pt-1">
            {unrelatedInvoices.map((un, idx) => (
              <div key={idx} className="bg-white p-3.5 rounded-xl border border-rose-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-slate-800">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-rose-900 font-mono">📄 {un.fileName || un.invoiceNumber || `Invoice Document #${idx + 1}`}</span>
                  {un.referencedPoNumber && (
                    <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-bold border border-rose-200 font-mono text-[11px]">
                      Found PO ID: {un.referencedPoNumber}
                    </span>
                  )}
                </div>
                <span className="text-rose-700 font-medium text-[11px]">{un.reason}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Verdict & General Summary Banner */}
      <div id="verdict-banner" className={`border rounded-xl p-5 md:p-6 shadow-sm flex flex-col md:flex-row items-start gap-4 ${verdictConfig.bg}`}>
        {verdictConfig.icon}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="font-display font-bold text-lg md:text-xl tracking-tight text-slate-900">
              {verdictConfig.label}
            </h4>
            <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider border ${verdictConfig.badge}`}>
              {verdict}
            </span>
          </div>
          <p className="text-slate-700 text-sm md:text-base font-medium leading-relaxed">
            {auditComments}
          </p>
          <p className="text-xs text-slate-400 font-normal">
            {verdictConfig.desc}
          </p>
        </div>
      </div>

      {/* Quick Summary KPIs */}
      <div id="quick-kpis" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Discrepancy Count */}
        <div className="bg-white border border-slate-200 p-5 rounded-xl shadow-sm">
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Discrepancies Identified</p>
          <div className="flex items-baseline gap-2 mt-1">
            <span className={`text-3xl font-display font-bold ${discrepanciesCount > 0 ? "text-amber-600" : "text-emerald-600"}`}>
              {discrepanciesCount}
            </span>
            <span className="text-xs text-slate-500 font-medium">unresolved points</span>
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
            <AlertCircle className="w-3.5 h-3.5" />
            <span>Requires verification</span>
          </div>
        </div>

        {/* Financial Delta */}
        <div className="bg-white border border-slate-200 p-5 rounded-xl shadow-sm">
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Financial Variance</p>
          <div className="flex items-baseline gap-2 mt-1">
            <span className={`text-3xl font-display font-bold ${isOverbilling ? "text-rose-600" : financialDelta < 0 ? "text-emerald-600" : "text-slate-800"}`}>
              {isOverbilling ? "+" : ""}{formatCurrency(financialDelta)}
            </span>
            <span className="text-xs text-slate-500 font-medium">variance</span>
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
            {isOverbilling ? (
              <span className="text-rose-600 flex items-center gap-1 font-semibold">
                <TrendingUp className="w-3.5 h-3.5" /> Invoice is higher than PO
              </span>
            ) : financialDelta < 0 ? (
              <span className="text-emerald-600 flex items-center gap-1 font-semibold">
                <TrendingDown className="w-3.5 h-3.5" /> Invoice is below budget
              </span>
            ) : (
              <span className="text-emerald-600 flex items-center gap-1 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" /> Amounts match perfectly
              </span>
            )}
          </div>
        </div>

        {/* Vendor Alignment */}
        <div className="bg-white border border-slate-200 p-5 rounded-xl shadow-sm">
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Vendor Status</p>
          <div className="flex items-baseline gap-2 mt-1">
            <span className={`text-xl font-display font-bold truncate block max-w-full ${matchVendor ? "text-emerald-600" : "text-rose-600"}`}>
              {matchVendor ? "Vendor Confirmed" : "Vendor Mismatch"}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-2 truncate font-medium">
            Billable Party: {invoiceSummary.vendorName || "Unknown"}
          </p>
        </div>
      </div>

      {/* Cumulative PO Invoices Ledger (Filtering by PO ID) */}
      <div id="cumulative-po-ledger" className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
        <div className="px-5 py-4 bg-slate-900 text-white flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-indigo-500/20 text-indigo-400 rounded-lg border border-indigo-500/30">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h5 className="font-display font-bold text-base text-white flex items-center gap-2">
                Cumulative Audit History for PO #{poSummary.poNumber || "N/A"}
              </h5>
              <p className="text-xs text-slate-400">
                Filtered from Database by PO ID • Combines all historical invoices + current upload
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 self-stretch md:self-auto justify-between">
            <div className="text-right">
              <p className="text-[10px] uppercase font-mono text-slate-400">PO Authorized Budget</p>
              <p className="text-sm font-bold text-emerald-400">{formatCurrency(poTotalAmount || poSummary.totalAmount)}</p>
            </div>
            <div className="text-right">
              <p className="text-[10px] uppercase font-mono text-slate-400">Cumulative Billed</p>
              <p className={`text-sm font-bold ${(cumulativeTotalAmount || invoiceSummary.totalAmount) > (poTotalAmount || poSummary.totalAmount) ? "text-rose-400" : "text-indigo-300"}`}>
                {formatCurrency(cumulativeTotalAmount || invoiceSummary.totalAmount)}
              </p>
            </div>
          </div>
        </div>

        {/* PO Budget Utilization Progress Bar */}
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-150 flex flex-col sm:flex-row items-center gap-4">
          <div className="flex-1 w-full">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1">
              <span>PO Budget Fulfillment Progress</span>
              <span>{fulfillmentPercentage}% utilized</span>
            </div>
            <div className="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden">
              <div 
                className={`h-full transition-all duration-500 ${
                  fulfillmentPercentage > 100 
                    ? "bg-rose-500" 
                    : fulfillmentPercentage >= 90 
                    ? "bg-amber-500" 
                    : "bg-indigo-600"
                }`}
                style={{ width: `${Math.min(fulfillmentPercentage, 100)}%` }}
              ></div>
            </div>
          </div>
          <div className="text-xs font-mono font-bold shrink-0">
            {remainingBudget !== undefined && remainingBudget < 0 ? (
              <span className="text-rose-600 bg-rose-50 px-2 py-1 rounded border border-rose-200">
                Over-budget by {formatCurrency(Math.abs(remainingBudget))}
              </span>
            ) : (
              <span className="text-emerald-700 bg-emerald-50 px-2 py-1 rounded border border-emerald-200">
                Remaining Balance: {formatCurrency(remainingBudget ?? ((poSummary.totalAmount || 0) - (invoiceSummary.totalAmount || 0)))}
              </span>
            )}
          </div>
        </div>

        {/* List of Invoices Filtered by PO ID */}
        <div className="p-5">
          <h6 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-indigo-600" />
            Invoices On Record for PO #{poSummary.poNumber || "4402"} ({cumulativeInvoices.length > 0 ? cumulativeInvoices.length : 1} total)
          </h6>
          
          <div className="space-y-2">
            {cumulativeInvoices.length > 0 ? (
              cumulativeInvoices.map((inv, idx) => (
                <div 
                  key={inv.id || idx}
                  className={`p-3 rounded-lg border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs transition-colors ${
                    inv.isCurrentUpload 
                      ? "bg-indigo-50/60 border-indigo-200 shadow-xs" 
                      : "bg-white border-slate-200"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className={`px-2 py-1 rounded text-[10px] font-mono font-bold uppercase border ${
                      inv.isCurrentUpload 
                        ? "bg-indigo-600 text-white border-indigo-600" 
                        : "bg-slate-100 text-slate-600 border-slate-200"
                    }`}>
                      {inv.isCurrentUpload ? "Current Upload" : "Database Record"}
                    </span>
                    <div>
                      <p className="font-bold text-slate-800 text-sm">
                        Invoice #{inv.invoiceNumber}
                      </p>
                      <p className="text-slate-400 font-mono text-[11px]">
                        File: {inv.fileName} {inv.date ? `• Date: ${inv.date}` : ""}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 self-end sm:self-center">
                    <span className="font-mono font-bold text-slate-800 text-sm">
                      {formatCurrency(inv.totalAmount)}
                    </span>
                  </div>
                </div>
              ))
            ) : (
              <div className="p-3 rounded-lg border border-indigo-200 bg-indigo-50/50 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-indigo-600 text-white uppercase">Current Upload</span>
                  <span className="font-bold text-slate-800">Invoice #{invoiceSummary.invoiceNumber || "Current"}</span>
                </div>
                <span className="font-mono font-bold text-slate-800">{formatCurrency(invoiceSummary.totalAmount)}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Side-by-Side Metadata Alignments */}
      <div id="side-by-side-cards" className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Invoice Summary Card */}
        <div id="invoice-alignment-card" className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
          <div className="px-5 py-4 bg-indigo-50/40 border-b border-slate-100 flex items-center justify-between">
            <h5 className="font-display font-bold text-slate-800 flex items-center gap-2">
              <FileText className="w-4 h-4 text-indigo-600" />
              Invoice Document Key Info
            </h5>
            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-indigo-50 border border-indigo-100 text-indigo-700 uppercase">Received Invoice</span>
          </div>
          <div className="p-5 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-slate-400 font-medium flex items-center gap-1">
                  <Briefcase className="w-3.5 h-3.5 shrink-0" /> Vendor Name
                </p>
                <p className={`text-sm font-semibold truncate ${matchVendor ? "text-slate-800" : "text-rose-600"}`} title={invoiceSummary.vendorName}>
                  {invoiceSummary.vendorName || "Not Found"}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400 font-medium flex items-center gap-1">
                  <FileText className="w-3.5 h-3.5 shrink-0" /> Invoice Number
                </p>
                <p className="text-sm font-bold text-slate-800">
                  {invoiceSummary.invoiceNumber || "Not Found"}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-slate-400 font-medium flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 shrink-0" /> Document Date
                </p>
                <p className="text-sm font-semibold text-slate-800">
                  {invoiceSummary.date || "Not Found"}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400 font-medium flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 shrink-0" /> Payment Due Date
                </p>
                <p className="text-sm font-semibold text-slate-800">
                  {invoiceSummary.dueDate || "Not Found"}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-slate-400 font-medium flex items-center gap-1">
                  <User className="w-3.5 h-3.5 shrink-0" /> Bill To / Site
                </p>
                <p className="text-sm font-semibold text-slate-800 truncate" title={invoiceSummary.billTo}>
                  {invoiceSummary.billTo || "Not Found"}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400 font-medium flex items-center gap-1">
                  <IndianRupee className="w-3.5 h-3.5 shrink-0" /> Total Invoiced Amount
                </p>
                <p className="text-base font-bold text-slate-900">
                  {formatCurrency(invoiceSummary.totalAmount)}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* PO Summary Card */}
        <div id="po-alignment-card" className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
          <div className="px-5 py-4 bg-emerald-50/20 border-b border-slate-100 flex items-center justify-between">
            <h5 className="font-display font-bold text-slate-800 flex items-center gap-2">
              <FileText className="w-4 h-4 text-emerald-600" />
              Purchase Order Key Info
            </h5>
            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-50 border border-emerald-100 text-emerald-800 uppercase">Generated PO</span>
          </div>
          <div className="p-5 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-slate-400 font-medium flex items-center gap-1">
                  <Briefcase className="w-3.5 h-3.5 shrink-0" /> Vendor Name
                </p>
                <p className={`text-sm font-semibold truncate ${matchVendor ? "text-slate-800" : "text-rose-600"}`} title={poSummary.vendorName}>
                  {poSummary.vendorName || "Not Found"}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400 font-medium flex items-center gap-1">
                  <FileText className="w-3.5 h-3.5 shrink-0" /> Purchase Order #
                </p>
                <p className="text-sm font-bold text-slate-800">
                  {poSummary.poNumber || "Not Found"}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-slate-400 font-medium flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 shrink-0" /> Document Date
                </p>
                <p className="text-sm font-semibold text-slate-800">
                  {poSummary.date || "Not Found"}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400 font-medium flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 shrink-0" /> Authorized Terms
                </p>
                <p className="text-sm font-semibold text-slate-800">
                  {poSummary.terms || "Not Found"}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-slate-400 font-medium flex items-center gap-1">
                  <User className="w-3.5 h-3.5 shrink-0" /> Buyer / Issuer
                </p>
                <p className="text-sm font-semibold text-slate-800 truncate" title={poSummary.buyer}>
                  {poSummary.buyer || "Not Found"}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400 font-medium flex items-center gap-1">
                  <IndianRupee className="w-3.5 h-3.5 shrink-0" /> Approved Budget Amount
                </p>
                <p className="text-base font-bold text-slate-900">
                  {formatCurrency(poSummary.totalAmount)}
                </p>
              </div>
            </div>
          </div>
        </div>

      </div>

      {/* Field Level Discrepancies Table */}
      {fieldDiscrepancies.length > 0 && (
        <div id="field-discrepancies-section" className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
          <div className="px-5 py-4 border-b border-slate-100 bg-rose-50/10">
            <h5 className="font-display font-bold text-rose-800 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-500" />
              Document Field Discrepancies ({fieldDiscrepancies.length})
            </h5>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-55 border-b border-slate-100 text-xs text-slate-400 uppercase font-mono tracking-wider">
                  <th className="px-5 py-3.5 font-semibold">Audited Field</th>
                  <th className="px-5 py-3.5 font-semibold">PO Value</th>
                  <th className="px-5 py-3.5 font-semibold">Invoice Value</th>
                  <th className="px-5 py-3.5 font-semibold text-center">Severity</th>
                  <th className="px-5 py-3.5 font-semibold">Detailed Description</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {fieldDiscrepancies.map((disc, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-5 py-3.5 font-bold text-slate-700">{disc.field}</td>
                    <td className="px-5 py-3.5 text-slate-600 font-mono text-xs">{disc.poValue || "—"}</td>
                    <td className="px-5 py-3.5 text-slate-600 font-mono text-xs">{disc.invoiceValue || "—"}</td>
                    <td className="px-5 py-3.5 text-center">{getSeverityBadge(disc.severity)}</td>
                    <td className="px-5 py-3.5 text-slate-500 text-xs leading-relaxed">{disc.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Detailed Line Items Grid / Reconciliation */}
      <div id="line-items-section" className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
        <div className="px-5 py-4 border-b border-slate-150 bg-slate-50 flex items-center justify-between">
          <h5 className="font-display font-bold text-slate-800 flex items-center gap-2">
            <FileText className="w-4 h-4 text-indigo-600" />
            Line Items Reconciliation Engine
          </h5>
          <span className="text-xs text-slate-400 font-bold uppercase tracking-wider">Automatic Aligned matching</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-white border-b border-slate-100 text-xs text-slate-400 uppercase font-semibold tracking-wider">
                <th className="px-5 py-4">FIELD / ITEM</th>
                <th className="px-5 py-4 text-right">PO VALUE</th>
                <th className="px-5 py-4 text-right">INVOICE VALUE</th>
                <th className="px-5 py-4 text-right">DIFFERENCE</th>
                <th className="px-5 py-4 text-center">STATUS</th>
                <th className="px-5 py-4">NOTES / CORRECTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50 text-sm">
              {lineItemsComparison.map((item, idx) => {
                const diff = (item.invoiceTotal || 0) - (item.poTotal || 0);
                const isFlagged = item.status.includes("MISMATCH") || item.status.includes("MISSING");
                return (
                  <tr key={idx} className={`transition-colors ${isFlagged ? "bg-red-50/20" : "hover:bg-slate-50/50"}`}>
                    <td className="px-5 py-4">
                      <div className="font-semibold text-slate-700">
                        {item.invoiceItemName || item.poItemName || "Unnamed Line Item"}
                      </div>
                      {item.invoiceItemName && item.poItemName && item.invoiceItemName !== item.poItemName && (
                        <div className="text-[10px] text-slate-400 mt-1 font-mono">
                          Aligned from PO Name: {item.poItemName}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-4 text-right font-mono text-xs text-slate-600">
                      {item.poQuantity !== undefined ? (
                        <div className="space-y-0.5">
                          <div>{formatCurrency(item.poTotal)}</div>
                          <div className="text-[10px] text-slate-400">({item.poQuantity} × {formatCurrency(item.poUnitPrice || 0)})</div>
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-5 py-4 text-right font-mono text-xs text-slate-600">
                      {item.invoiceQuantity !== undefined ? (
                        <div className="space-y-0.5">
                          <div className={diff !== 0 ? "font-bold text-red-600" : ""}>{formatCurrency(item.invoiceTotal)}</div>
                          <div className="text-[10px] text-slate-400">({item.invoiceQuantity} × {formatCurrency(item.invoiceUnitPrice || 0)})</div>
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-5 py-4 text-right font-mono text-xs font-semibold">
                      {diff !== 0 ? (
                        <span className="text-red-600 font-bold">
                          {diff > 0 ? "+" : ""}{formatCurrency(diff)}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-5 py-4 text-center">
                      {getLineItemStatusBadge(item.status)}
                    </td>
                    <td className="px-5 py-4 text-xs text-slate-500 max-w-xs whitespace-normal leading-relaxed">
                      {item.notes}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Actionable Next Steps */}
      <div id="actionable-steps" className="bg-white border border-slate-200 rounded-xl p-5 md:p-6 shadow-sm">
        <h5 className="font-display font-bold text-slate-800 text-base mb-4 flex items-center gap-2">
          <ArrowRight className="w-5 h-5 text-indigo-600 shrink-0" />
          Auditor Action Plan & Recommendations
        </h5>
        <ul className="space-y-3">
          {recommendations.map((rec, idx) => (
            <li key={idx} className="flex items-start gap-3 text-sm text-slate-600">
              <span className="w-5 h-5 rounded-full bg-indigo-50 border border-indigo-150 text-indigo-600 flex items-center justify-center font-mono font-bold text-xs shrink-0 mt-0.5">
                {idx + 1}
              </span>
              <span className="flex-1 leading-relaxed select-text">{rec}</span>
            </li>
          ))}
        </ul>
      </div>

    </div>
  );
};
