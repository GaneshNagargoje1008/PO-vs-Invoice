import { useState, useEffect } from "react";
import { 
  Building2, 
  ArrowRightLeft, 
  RefreshCw, 
  AlertCircle, 
  TrendingUp, 
  CheckCircle,
  HelpCircle,
  FileSpreadsheet
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { UploadedFile, ComparisonResult, StoredInvoiceRecord } from "./types";
import { DocumentUploadBlock } from "./components/DocumentUploadBlock";
import { ComparisonAnalytics } from "./components/ComparisonAnalytics";

export default function App() {
  const [invoiceFiles, setInvoiceFiles] = useState<UploadedFile[]>([]);
  const [poFile, setPoFile] = useState<UploadedFile | null>(null);
  const [poNumber, setPoNumber] = useState<string>("");
  const [storedInvoices, setStoredInvoices] = useState<StoredInvoiceRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [comparisonResult, setComparisonResult] = useState<ComparisonResult | null>(null);
  const [loadingMessageIdx, setLoadingMessageIdx] = useState(0);

  // Informative steps for loading overlay
  const loadingSteps = [
    "Uploading secure document package...",
    "Extracting PO Number & filtering database for historical invoices...",
    "Retrieving past recorded invoices for this PO ID...",
    "Performing cumulative quantity and rate audit against PO limit...",
    "Verifying commercial Vendor & payment terms...",
    "Synthesizing cumulative auditor recommendations and verdict..."
  ];

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (loading) {
      setLoadingMessageIdx(0);
      interval = setInterval(() => {
        setLoadingMessageIdx((prev) => (prev + 1) % loadingSteps.length);
      }, 2500);
    }
    return () => clearInterval(interval);
  }, [loading]);

  // Fetch stored historical invoices for selected PO ID
  const fetchPoHistory = async (poNumToFetch: string) => {
    try {
      const res = await fetch(`/api/pos/${encodeURIComponent(poNumToFetch)}/invoices`);
      if (res.ok) {
        const data = await res.json();
        setStoredInvoices(data.invoices || []);
      } else {
        setStoredInvoices([]);
      }
    } catch {
      setStoredInvoices([]);
    }
  };

  useEffect(() => {
    if (poNumber) {
      fetchPoHistory(poNumber);
    }
  }, [poNumber]);

  const clearDocuments = () => {
    setInvoiceFiles([]);
    setPoFile(null);
    setComparisonResult(null);
    setError(null);
  };

  const clearPoHistoryInDb = async () => {
    if (!poNumber) return;
    try {
      await fetch(`/api/pos/${encodeURIComponent(poNumber)}/clear`, { method: "DELETE" });
      setStoredInvoices([]);
      if (comparisonResult) {
        setComparisonResult(null);
      }
    } catch (err) {
      console.error("Failed to clear PO history:", err);
    }
  };

  const handleCompare = async () => {
    if (invoiceFiles.length === 0 || !poFile) {
      setError("Please upload at least one Contractor Invoice and a Purchase Order first.");
      return;
    }

    if (!poNumber.trim()) {
      setError("Please enter the PO Number before running the audit.");
      return;
    }

    setLoading(true);
    setError(null);
    setComparisonResult(null);

    try {
      const response = await fetch("/api/compare", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          invoices: invoiceFiles.map((f) => ({
            mimeType: f.mimeType,
            data: f.data,
            name: f.name,
          })),
          invoice: {
            mimeType: invoiceFiles[0].mimeType,
            data: invoiceFiles[0].data,
            name: invoiceFiles[0].name,
          },
          purchaseOrder: {
            mimeType: poFile.mimeType,
            data: poFile.data,
            name: poFile.name,
          },
          poNumber: poNumber.trim().toUpperCase(),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "An unexpected error occurred during document auditing.");
      }

      setComparisonResult(data);
      // Refresh DB stored invoices for this PO
      if (data.poSummary?.poNumber) {
        setPoNumber(data.poSummary.poNumber);
        fetchPoHistory(data.poSummary.poNumber);
      } else {
        fetchPoHistory(poNumber);
      }
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Failed to parse and compare the documents. Please verify the file formats and try again.");
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (val: number) => {
    return `Rs. ${val.toLocaleString("en-IN", { minimumFractionDigits: 2 })}`;
  };

  return (
    <div id="main-application-hub" className="min-h-screen bg-slate-50/50 pb-16 text-slate-800">
      
      {/* Top Professional Header */}
      <header id="app-navigation-header" className="sticky top-0 z-10 bg-white border-b border-slate-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-indigo-600 rounded flex items-center justify-center text-white shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display font-bold text-slate-800 text-lg tracking-tight">
                PropLink <span className="font-normal text-slate-500">PO & Invoice Cumulative Auditor</span>
              </h1>
              <p className="text-[10px] text-slate-400 font-semibold tracking-wider uppercase">PORTFOLIO RECONCILIATION</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right hidden sm:block">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">AGENT PORTAL</p>
              <p className="text-sm font-semibold text-slate-700">Property Manager</p>
            </div>
            <div className="w-10 h-10 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center font-bold text-xs text-slate-600 shadow-inner">
              PM
            </div>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8 space-y-6">
        
        {/* Onboarding Intro Header */}
        <div id="intro-header" className="space-y-2 select-none pb-2">
          <h2 className="font-display font-bold text-2xl md:text-3xl tracking-tight text-slate-850">
            Real Estate Purchase Order vs. Invoice Audit Dashboard
          </h2>
          <p className="text-sm text-slate-500 max-w-3xl leading-relaxed">
            Automatically links contractor invoices to master Purchase Orders by <strong className="text-slate-700">PO ID</strong>. Every incoming invoice is analyzed cumulatively alongside past historical invoices stored in the database for that PO.
          </p>
        </div>

        {/* PO Number Entry Panel */}
        <div id="po-number-panel" className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-3">
          <div className="flex items-center gap-2 mb-1">
            <FileSpreadsheet className="w-4 h-4 text-indigo-600" />
            <h3 className="font-display font-bold text-slate-800 text-sm md:text-base">
              Purchase Order Number
            </h3>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">
            Enter the PO Number this invoice should be reconciled against. All historical invoices previously recorded against this PO ID will be included in the cumulative audit.
          </p>
          <input
            id="po-number-input"
            type="text"
            value={poNumber}
            onChange={(e) => setPoNumber(e.target.value.toUpperCase())}
            placeholder="e.g. PO-10432"
            className="w-full sm:w-72 px-3.5 py-2.5 text-sm font-mono font-semibold border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 text-slate-800 placeholder:text-slate-300 placeholder:font-normal"
          />
        </div>

        {/* Upload Blocks Workspace */}
        <div id="upload-workspace-grid" className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          
          {/* Invoice Upload Block (Multiple allowed) */}
          <DocumentUploadBlock
            id="invoice"
            title="1. Current Contractor Invoice(s)"
            subtitle="Upload received invoice document(s) against PO"
            accentColor="indigo"
            files={invoiceFiles}
            onFilesChange={(files) => {
              setInvoiceFiles(files);
            }}
            multiple={true}
          />

          {/* Single PO Upload Block */}
          <DocumentUploadBlock
            id="po"
            title="2. Authorized Purchase Order"
            subtitle="Upload matching generated PO or work order"
            accentColor="emerald"
            files={poFile ? [poFile] : []}
            onFilesChange={(files) => {
              setPoFile(files[0] || null);
            }}
            multiple={false}
          />

        </div>

        {/* Action Bar & Controls */}
        <div id="action-control-bar" className="flex flex-col sm:flex-row items-center justify-between p-5 bg-white border border-slate-200 rounded-2xl shadow-sm gap-4">
          <div className="flex flex-col sm:flex-row items-center gap-3.5 text-center sm:text-left">
            {invoiceFiles.length > 0 && poFile && poNumber.trim() ? (
              <div className="flex items-center gap-2 text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-100 text-xs font-semibold">
                <CheckCircle className="w-4 h-4 shrink-0 text-emerald-600" />
                <span>Ready to Audit: {invoiceFiles.length} Invoice{invoiceFiles.length > 1 ? "s" : ""} & 1 PO loaded ({storedInvoices.length} historical invoices in DB)</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-slate-500 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium">
                <HelpCircle className="w-4 h-4 shrink-0 text-slate-400" />
                <span>Enter a PO Number and upload both Invoice(s) and Purchase Order above to analyze</span>
              </div>
            )}
            
            {(invoiceFiles.length > 0 || poFile) && (
              <button
                id="btn-clear-docs"
                type="button"
                onClick={clearDocuments}
                className="text-xs font-bold text-slate-400 hover:text-rose-600 transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Clear workspace
              </button>
            )}
          </div>

          <button
            id="btn-perform-compare"
            type="button"
            disabled={invoiceFiles.length === 0 || !poFile || !poNumber.trim() || loading}
            onClick={handleCompare}
            className={`w-full sm:w-auto flex items-center justify-center gap-2 px-10 py-3.5 rounded-full font-display font-bold text-sm transition-all duration-200 cursor-pointer ${
              invoiceFiles.length > 0 && poFile && poNumber.trim() && !loading
                ? "bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg shadow-indigo-100 hover:shadow-indigo-200 hover:-translate-y-0.5 active:translate-y-0"
                : "bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200"
            }`}
          >
            {loading ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                Auditing Documents & Database...
              </>
            ) : (
              <>
                <span>Run Cumulative Audit</span>
                <ArrowRightLeft className="w-4 h-4" />
              </>
            )}
          </button>
        </div>

        {/* Loading Indicator Overlay */}
        <AnimatePresence>
          {loading && (
            <motion.div
              id="loading-stage-block"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="bg-white border border-slate-200 rounded-2xl p-8 shadow-sm flex flex-col items-center justify-center text-center space-y-4 max-w-lg mx-auto"
            >
              <div className="relative flex items-center justify-center w-16 h-16">
                <div className="absolute inset-0 rounded-full border-4 border-indigo-50 animate-pulse"></div>
                <div className="absolute inset-0 rounded-full border-4 border-indigo-600 border-t-transparent animate-spin"></div>
                <Building2 className="w-6 h-6 text-indigo-600" />
              </div>
              
              <div className="space-y-1">
                <h4 className="font-display font-bold text-slate-800">Cumulative Audit in Progress</h4>
                <p className="text-xs text-indigo-600 font-mono h-4 tracking-tight">
                  {loadingSteps[loadingMessageIdx]}
                </p>
                <p className="text-xs text-slate-400 max-w-xs mx-auto pt-1 leading-relaxed">
                  Filtering database by PO ID, summing past invoices + current invoice, and checking against PO authorized caps.
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Error Notification Alert */}
        <AnimatePresence>
          {error && (
            <motion.div
              id="error-block-alert"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="bg-rose-50 border border-rose-200 p-4 rounded-xl flex items-start gap-3 max-w-2xl mx-auto"
            >
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h5 className="font-bold text-rose-800 text-sm">Audit Engine Failure</h5>
                <p className="text-xs text-rose-700 leading-relaxed select-text">
                  {error}
                </p>
                {error.includes("GEMINI_API_KEY") && (
                  <p className="text-xs text-gray-500 pt-1">
                    To configure your Gemini Key, set the <code className="bg-rose-100 px-1 py-0.5 rounded font-mono text-rose-950 font-bold">GEMINI_API_KEY</code> environment variable in your <code className="bg-rose-100 px-1 py-0.5 rounded font-mono text-rose-950 font-bold">.env</code> file (see <code className="bg-rose-100 px-1 py-0.5 rounded font-mono text-rose-950 font-bold">.env.example</code>) or your hosting provider's environment/secrets settings.
                  </p>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Comparison Results Section */}
        <AnimatePresence>
          {comparisonResult && !loading && (
            <motion.div
              id="comparison-analytics-section"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, ease: "easeOut" }}
              className="space-y-4"
            >
              <div className="flex items-center justify-between border-b border-gray-150 pb-2">
                <h3 className="font-display font-bold text-gray-800 text-lg flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-indigo-600" />
                  Live Cumulative Audit Comparison Analytics
                </h3>
                <span className="text-xs font-mono text-gray-400">Reconciliation Timestamp: {new Date().toLocaleTimeString()}</span>
              </div>
              
              <ComparisonAnalytics result={comparisonResult} />
            </motion.div>
          )}
        </AnimatePresence>

      </main>

      {/* Footer Branding */}
      <footer className="bg-slate-800 text-slate-400 px-6 py-5 mt-20 flex flex-col sm:flex-row items-center justify-between text-[11px] uppercase tracking-wider select-none font-sans font-medium">
        <div className="flex flex-wrap gap-4 sm:gap-6 justify-center sm:justify-start mb-2 sm:mb-0">
          <span className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
            PO Database Status: Active
          </span>
          <span>System Status: Optimal</span>
        </div>
        <div className="text-center sm:text-right">
          © 2026 PropLink Financial Services v2.2 • REIT-AUDIT-PO-DB
        </div>
      </footer>

    </div>
  );
}
