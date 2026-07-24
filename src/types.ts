export interface UploadedFile {
  name: string;
  size: number;
  mimeType: string;
  data: string; // Base64 representation of document
  previewUrl?: string; // Client-side object URL for preview if applicable
}

export type VerdictType = "APPROVED" | "FLAGGED_FOR_REVIEW" | "REJECTED";

export interface InvoiceSummary {
  invoiceNumber: string;
  date: string;
  vendorName: string;
  totalAmount: number;
  billTo: string;
  dueDate: string;
}

export interface POSummary {
  poNumber: string;
  date: string;
  vendorName: string;
  totalAmount: number;
  buyer: string;
  terms: string;
}

export type LineItemStatus = 
  | "MATCH" 
  | "MISMATCH_QTY" 
  | "MISMATCH_PRICE" 
  | "MISMATCH_BOTH" 
  | "MISSING_IN_PO" 
  | "MISSING_IN_INVOICE";

export interface LineItemComparison {
  poItemName?: string;
  invoiceItemName?: string;
  poQuantity?: number;
  invoiceQuantity?: number;
  poUnitPrice?: number;
  invoiceUnitPrice?: number;
  poTotal?: number;
  invoiceTotal?: number;
  status: LineItemStatus;
  notes: string;
}

export interface FieldDiscrepancy {
  field: string;
  poValue: string;
  invoiceValue: string;
  severity: "LOW" | "MEDIUM" | "HIGH";
  description: string;
}

export interface StoredInvoiceRecord {
  id: string;
  poNumber: string;
  invoiceNumber: string;
  date: string;
  vendorName?: string;
  totalAmount: number;
  fileName: string;
  fileData?: UploadedFile;
  uploadedAt: string;
}

export interface StoredPORecord {
  poNumber: string;
  title?: string;
  vendorName?: string;
  approvedAmount?: number;
  poFile?: UploadedFile;
  createdAt: string;
  invoices: StoredInvoiceRecord[];
}

export interface CumulativeInvoiceItem {
  id: string;
  invoiceNumber: string;
  date?: string;
  totalAmount: number;
  fileName: string;
  isCurrentUpload?: boolean;
}

export interface UnrelatedInvoiceInfo {
  invoiceNumber?: string;
  referencedPoNumber?: string;
  fileName?: string;
  reason: string;
}

export interface ComparisonResult {
  invoiceSummary: InvoiceSummary;
  poSummary: POSummary;
  discrepanciesCount: number;
  verdict: VerdictType;
  auditComments: string;
  recommendations: string[];
  lineItemsComparison: LineItemComparison[];
  fieldDiscrepancies: FieldDiscrepancy[];
  unrelatedInvoices?: UnrelatedInvoiceInfo[];
  // Cumulative PO details
  cumulativeInvoices?: CumulativeInvoiceItem[];
  cumulativeTotalAmount?: number;
  poTotalAmount?: number;
  remainingBudget?: number;
  fulfillmentPercentage?: number;
}
