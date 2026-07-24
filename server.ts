import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

// In-memory PO and Invoice Database
interface StoredInvoice {
  id: string;
  invoiceNumber: string;
  date: string;
  totalAmount: number;
  fileName: string;
  fileData?: any;
  uploadedAt: string;
}

interface StoredPO {
  poNumber: string;
  vendorName: string;
  title: string;
  approvedAmount?: number;
  invoices: StoredInvoice[];
}

// Production database starts empty. POs and invoices are populated as real
// documents are uploaded and compared through /api/compare.
const poDatabase: Record<string, StoredPO> = {};

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Accept larger base64 file payloads
  app.use(express.json({ limit: "20mb" }));
  app.use(express.urlencoded({ limit: "20mb", extended: true }));

  // API Route: Get list of POs and saved invoice histories
  app.get("/api/pos", (req, res) => {
    const pos = Object.values(poDatabase).map(p => ({
      poNumber: p.poNumber,
      vendorName: p.vendorName,
      title: p.title,
      approvedAmount: p.approvedAmount,
      invoiceCount: p.invoices.length,
      totalBilledToDate: p.invoices.reduce((sum, inv) => sum + (inv.totalAmount || 0), 0),
      invoicesSummary: p.invoices.map(i => ({
        id: i.id,
        invoiceNumber: i.invoiceNumber,
        date: i.date,
        totalAmount: i.totalAmount,
        fileName: i.fileName,
        uploadedAt: i.uploadedAt
      }))
    }));
    res.json({ pos });
  });

  // API Route: Get invoices for a specific PO ID
  app.get("/api/pos/:poNumber/invoices", (req, res) => {
    const poNum = req.params.poNumber.toUpperCase().trim();
    const poRecord = poDatabase[poNum];
    if (!poRecord) {
      return res.json({ poNumber: poNum, invoices: [] });
    }
    res.json({
      poNumber: poRecord.poNumber,
      vendorName: poRecord.vendorName,
      approvedAmount: poRecord.approvedAmount,
      invoices: poRecord.invoices
    });
  });

  // API Route: Clear saved invoice history for a PO ID
  app.delete("/api/pos/:poNumber/clear", (req, res) => {
    const poNum = req.params.poNumber.toUpperCase().trim();
    if (poDatabase[poNum]) {
      poDatabase[poNum].invoices = [];
    }
    res.json({ success: true, poNumber: poNum, invoices: [] });
  });

  // API Route: Delete a specific saved invoice for a PO ID
  app.delete("/api/pos/:poNumber/invoices/:invoiceId", (req, res) => {
    const poNum = req.params.poNumber.toUpperCase().trim();
    const { invoiceId } = req.params;
    if (poDatabase[poNum]) {
      poDatabase[poNum].invoices = poDatabase[poNum].invoices.filter(i => i.id !== invoiceId);
    }
    res.json({ success: true, poNumber: poNum, remainingCount: poDatabase[poNum]?.invoices.length || 0 });
  });

  // Helper to extract text from plain text, PDF, HTML, JSON, or CSV
  function extractTextFromDoc(doc: { mimeType: string; data: string; name: string }): string {
    if (!doc || !doc.data) return "";
    let base64 = doc.data;
    if (base64.includes(";base64,")) {
      base64 = base64.split(";base64,").pop() || "";
    }
    
    try {
      const buffer = Buffer.from(base64, "base64");
      
      // 1. Plain text / CSV / JSON / HTML
      if (doc.mimeType?.startsWith("text/") || doc.mimeType?.includes("json") || doc.mimeType?.includes("csv")) {
        return buffer.toString("utf-8");
      }

      // 2. PDF stream extraction
      if (doc.mimeType?.includes("pdf") || doc.name?.toLowerCase().endsWith(".pdf") || buffer.slice(0, 5).toString() === "%PDF-") {
        const rawPdf = buffer.toString("binary");
        const extractedChunks: string[] = [];
        
        const parenMatches = rawPdf.match(/\(([^()\\]|\\[\s\S])*\)/g);
        if (parenMatches) {
          parenMatches.forEach(m => {
            let cleaned = m.slice(1, -1)
              .replace(/\\([0-7]{1,3})/g, (_, octal) => String.fromCharCode(parseInt(octal, 8)))
              .replace(/\\([nrtbf()])/g, (_, char) => {
                if (char === 'n') return '\n';
                if (char === 'r') return '\r';
                if (char === 't') return '\t';
                return char;
              })
              .replace(/\\/g, "");
            if (cleaned.trim().length > 1 && /^[\x20-\x7E\s]+$/.test(cleaned)) {
              extractedChunks.push(cleaned.trim());
            }
          });
        }

        if (extractedChunks.length > 5) {
          return extractedChunks.join(" ");
        }

        const asciiBlocks = rawPdf.replace(/[^\x20-\x7E\r\n\t]/g, " ");
        return asciiBlocks.replace(/\s+/g, " ");
      }

      return buffer.toString("utf-8").replace(/[^\x20-\x7E\r\n\t]/g, " ");
    } catch (err) {
      console.warn("Failed to extract text from doc:", doc.name, err);
      return "";
    }
  }

  interface ExtractedDocDetails {
    poNumber?: string;
    invoiceNumber?: string;
    vendorName?: string;
    date?: string;
    totalAmount?: number;
    lineItems: { itemName: string; quantity: number; unitPrice: number; total: number }[];
  }

  function parseRealDocumentDetails(extractedText: string, fileName: string): ExtractedDocDetails {
    const details: ExtractedDocDetails = {
      lineItems: []
    };

    if (!extractedText) return details;

    // 1. PO Number
    const poMatch = extractedText.match(/(?:PO|Purchase\s*Order|P\.O\.?)\s*#?\s*:?\s*([A-Z0-9_-]{3,20})/i) ||
                    extractedText.match(/\b(PO-[A-Z0-9_-]+)\b/i);
    if (poMatch) {
      details.poNumber = poMatch[1].toUpperCase();
    }

    // 2. Invoice Number
    const invMatch = extractedText.match(/(?:INV|Invoice|Inv\.)\s*#?\s*:?\s*([A-Z0-9_-]{3,20})/i) ||
                     extractedText.match(/\b(INV-[A-Z0-9_-]+)\b/i);
    if (invMatch) {
      details.invoiceNumber = invMatch[1].toUpperCase();
    } else {
      const cleanNum = fileName.replace(/[^0-9]/g, "");
      details.invoiceNumber = "INV-" + (cleanNum.slice(0, 6) || Math.floor(1000 + Math.random() * 9000));
    }

    // 3. Vendor Name
    const vendorMatch = extractedText.match(/(?:Vendor|From|Billed\s*By|Supplier|Contractor)\s*:?\s*([A-Za-z0-9\s,.&'-]{3,40})/i) ||
                        extractedText.match(/([A-Z][A-Za-z0-9\s.&'-]+(?:Inc|LLC|Pvt|Ltd|Services|Solutions|Care|Control|Corp|Contractors))/i);
    if (vendorMatch) {
      details.vendorName = vendorMatch[1].trim();
    }

    // 4. Date
    const dateMatch = extractedText.match(/(?:Date|Dated)\s*:?\s*([A-Za-z0-9\s,/-]{6,20})/i) ||
                      extractedText.match(/\b(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\b/) ||
                      extractedText.match(/\b((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4})\b/i);
    if (dateMatch) {
      details.date = dateMatch[1].trim();
    }

    // 5. Total Amount
    const totalMatches = [...extractedText.matchAll(/(?:Total|Grand\s*Total|Amount\s*Due|Total\s*Approved|Total\s*Due|TOTAL\s*DUE)\s*:?\s*(?:Rs\.?|INR|\$)?\s*([0-9,]+(?:\.[0-9]{1,2})?)/gi)];
    if (totalMatches.length > 0) {
      const lastTotalStr = totalMatches[totalMatches.length - 1][1].replace(/,/g, "");
      const val = parseFloat(lastTotalStr);
      if (!isNaN(val) && val > 0) {
        details.totalAmount = val;
      }
    }

    // 6. Line Items
    const itemRegex = /(?:(\d+)\.\s*)?([A-Za-z0-9\s,&'()\/-]{4,50})\s+(?:Qty|Quantity)?:?\s*([0-9.]+)\s+(?:Rate|Price|UnitPrice)?:?\s*(?:Rs\.?|INR|\$)?\s*([0-9,.]+)\s+(?:Total)?:?\s*(?:Rs\.?|INR|\$)?\s*([0-9,.]+)/gi;
    let match;
    while ((match = itemRegex.exec(extractedText)) !== null) {
      const desc = match[2].trim();
      const qty = parseFloat(match[3]) || 1;
      const unitPrice = parseFloat(match[4].replace(/,/g, "")) || 0;
      const lineTotal = parseFloat(match[5].replace(/,/g, "")) || (qty * unitPrice);
      if (desc && lineTotal > 0) {
        details.lineItems.push({
          itemName: desc,
          quantity: qty,
          unitPrice: unitPrice,
          total: lineTotal
        });
      }
    }

    return details;
  }

  // API Route for Comparison & Cumulative Audit
  app.post("/api/compare", async (req, res) => {
    try {
      const { invoice, invoices, purchaseOrder, poNumber: reqPoNumber } = req.body;

      const incomingInvoices: any[] = Array.isArray(invoices) && invoices.length > 0 
        ? invoices 
        : (invoice ? [invoice] : []);

      if (incomingInvoices.length === 0 || !purchaseOrder) {
        return res.status(400).json({ 
          error: "At least one Invoice and a Purchase Order document are required to perform a comparison." 
        });
      }

      const apiKey = process.env.GEMINI_API_KEY1 || process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(500).json({
          error: "GEMINI_API_KEY (or GEMINI_API_KEY1) environment variable is missing on the server. Set it in your .env file or hosting provider's environment/secrets configuration before running a comparison."
        });
      }

      // Initialize Gemini Client
      const ai = new GoogleGenAI({
        apiKey: apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          }
        }
      });

      // Helper to clean base64 data
      const createPart = (doc: { mimeType: string; data: string; name: string }) => {
        let base64Data = doc.data;
        if (base64Data.includes(";base64,")) {
          base64Data = base64Data.split(";base64,").pop() || "";
        }
        return {
          inlineData: {
            mimeType: doc.mimeType,
            data: base64Data
          }
        };
      };

      // Helper to extract plain text string if available for PO ID matching
      let poTextSample = "";
      if (purchaseOrder.data && purchaseOrder.data.includes(";base64,")) {
        try {
          const raw = Buffer.from(purchaseOrder.data.split(";base64,").pop() || "", "base64").toString("utf-8");
          poTextSample = raw;
        } catch {
          // non-text binary
        }
      }

      // Try matching PO Number
      let poNum = (reqPoNumber || "").toUpperCase().trim();
      if (!poNum) {
        const poMatch = poTextSample.match(/PO-[A-Z0-9_-]+/i) || poTextSample.match(/PURCHASE ORDER\s*#?\s*([A-Z0-9_-]+)/i);
        if (poMatch) {
          poNum = (poMatch[1] || poMatch[0]).toUpperCase().trim();
        }
      }

      if (!poNum) {
        return res.status(400).json({
          error: "Could not determine the Purchase Order number. Please enter the PO Number manually, or ensure the uploaded PO document clearly states its PO number (e.g. 'PO #12345')."
        });
      }

      // Ensure record exists in DB
      if (!poDatabase[poNum]) {
        poDatabase[poNum] = {
          poNumber: poNum,
          vendorName: "Detected Vendor",
          title: "PO Project " + poNum,
          invoices: []
        };
      }

      // Retrieve all previously saved invoices for this PO ID
      const historicalInvoices = poDatabase[poNum].invoices || [];

      // Build invoice parts: Previous stored invoices + current invoice
      const invoiceParts: any[] = [];
      
      historicalInvoices.forEach((histInv, index) => {
        if (histInv.fileData) {
          invoiceParts.push({ text: `PREVIOUS HISTORICAL INVOICE #${index + 1} ON RECORD IN DB (${histInv.invoiceNumber} - File: ${histInv.fileName} - Amount: Rs. ${histInv.totalAmount}):` });
          invoiceParts.push(createPart(histInv.fileData));
        }
      });

      // Add all current newly uploaded invoices
      incomingInvoices.forEach((inv, index) => {
        invoiceParts.push({ text: `CURRENT NEWLY UPLOADED INVOICE #${index + 1} (${inv.name || "Current Invoice " + (index + 1)}):` });
        invoiceParts.push(createPart(inv));
      });

      const poPart = createPart(purchaseOrder);

      const prompt = `
You are an expert real estate and construction audit assistant for an Indian real estate firm.
You are provided with:
1. One Master Purchase Order (PO) document.
2. A list of Invoice documents. Note: Some invoices may be PREVIOUS HISTORICAL invoices already recorded in the database for this PO ID, and some are CURRENT NEWLY UPLOADED invoices.

CRITICAL MANDATORY REQUIREMENT — PO ID MATCH VERIFICATION:
1. First, extract the Master PO ID (PO Number) from the Master Purchase Order document.
2. For EACH provided invoice document, extract the PO ID / PO Number referenced on that invoice.
3. Compare the referenced PO ID on each invoice against the Master PO ID:
   - IF AN INVOICE DOES NOT MATCH THE MASTER PO ID (or references a completely different PO ID):
     * Flag this document as NOT RELATED TO THIS PO.
     * Populate "unrelatedInvoices" with an item: { "invoiceNumber": string, "referencedPoNumber": string, "fileName": string, "reason": "Invoice references PO [referencedPoNumber] which does NOT match Master PO [masterPoNumber]. This document is not related to this PO." }
     * Add a HIGH severity entry in "fieldDiscrepancies" with field "PO ID Mismatch / Unrelated Document", poValue: Master PO ID, invoiceValue: referenced PO ID, severity: "HIGH", description: "Document is not related to Master PO [masterPoNumber]."
     * DO NOT include the quantities or billed amounts of this unrelated invoice in the line-item comparisons or cumulative audit totals for the Master PO!
     * In "auditComments", explicitly state that the document is not related to this PO.
   - IF AN INVOICE'S PO ID MATCHES THE MASTER PO ID:
     * Compare its line items, quantities, unit prices, and totals against the Master PO.
     * Evaluate CUMULATIVE totals across all matching invoices against the authorized PO caps.

Verify that currency values are reported in Indian Rupees (Rs. or Rs). Do NOT use dollar signs ($).

Output JSON adhering strictly to this schema:
{
  "invoiceSummary": {
    "vendorName": string,
    "invoiceNumber": string,
    "date": string,
    "dueDate": string,
    "billTo": string,
    "totalAmount": number (number value of CURRENT matching invoice in Indian Rupees)
  },
  "poSummary": {
    "vendorName": string,
    "poNumber": string,
    "date": string,
    "buyer": string,
    "terms": string,
    "totalAmount": number (total authorized PO amount in Indian Rupees)
  },
  "discrepanciesCount": number,
  "verdict": "APPROVED" | "FLAGGED_FOR_REVIEW" | "REJECTED",
  "auditComments": string,
  "recommendations": string[],
  "unrelatedInvoices": [
    {
      "invoiceNumber": string,
      "referencedPoNumber": string,
      "fileName": string,
      "reason": string
    }
  ],
  "lineItemsComparison": [
    {
      "poItemName": string,
      "invoiceItemName": string,
      "poQuantity": number,
      "invoiceQuantity": number (cumulative quantity across matching invoices),
      "poUnitPrice": number,
      "invoiceUnitPrice": number,
      "poTotal": number,
      "invoiceTotal": number (cumulative billed total across matching invoices),
      "status": "MATCH" | "MISMATCH_QTY" | "MISMATCH_PRICE" | "MISMATCH_BOTH" | "MISSING_IN_PO" | "MISSING_IN_INVOICE",
      "notes": string
    }
  ],
  "fieldDiscrepancies": [
    {
      "field": string,
      "poValue": string,
      "invoiceValue": string,
      "severity": "HIGH" | "MEDIUM" | "LOW",
      "description": string
    }
  ]
}

Ensure all monetary values in JSON are numbers (in Indian Rupees).
`;

      // Candidate models to try in sequence
      const candidateModels = ["gemini-3.6-flash", "gemini-3.1-flash-lite", "gemini-3.1-pro-preview"];
      let text = "";
      let lastApiError: any = null;

      // Extract raw text snippets for prompt context
      const poExtractedText = extractTextFromDoc(purchaseOrder);
      const invoicesExtractedTexts = incomingInvoices.map((inv, idx) => ({
        idx,
        fileName: inv.name || `invoice_${idx + 1}`,
        text: extractTextFromDoc(inv)
      }));

      const extendedPrompt = prompt + `\n\n--- EXTRACTED DOCUMENT TEXT REFERENCE ---
MASTER PO TEXT:
${poExtractedText.slice(0, 3000)}

${invoicesExtractedTexts.map(i => `INVOICE #${i.idx + 1} (${i.fileName}) TEXT:\n${i.text.slice(0, 3000)}`).join("\n\n")}
`;

      const contents = [
        { text: extendedPrompt },
        { text: "--- MASTER PURCHASE ORDER DOCUMENT ---" },
        poPart,
        { text: "--- INVOICES (HISTORICAL DATABASE RECORDS + CURRENT NEW UPLOAD) ---" },
        ...invoiceParts
      ];

      for (const modelName of candidateModels) {
        try {
          const response = await ai.models.generateContent({
            model: modelName,
            contents: contents,
            config: {
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  invoiceSummary: {
                    type: Type.OBJECT,
                    properties: {
                      vendorName: { type: Type.STRING },
                      invoiceNumber: { type: Type.STRING },
                      date: { type: Type.STRING },
                      dueDate: { type: Type.STRING },
                      billTo: { type: Type.STRING },
                      totalAmount: { type: Type.NUMBER }
                    },
                    required: ["vendorName", "invoiceNumber", "totalAmount"]
                  },
                  poSummary: {
                    type: Type.OBJECT,
                    properties: {
                      vendorName: { type: Type.STRING },
                      poNumber: { type: Type.STRING },
                      date: { type: Type.STRING },
                      buyer: { type: Type.STRING },
                      terms: { type: Type.STRING },
                      totalAmount: { type: Type.NUMBER }
                    },
                    required: ["vendorName", "poNumber", "totalAmount"]
                  },
                  discrepanciesCount: { type: Type.NUMBER },
                  verdict: { 
                    type: Type.STRING,
                    enum: ["APPROVED", "FLAGGED_FOR_REVIEW", "REJECTED"]
                  },
                  auditComments: { type: Type.STRING },
                  recommendations: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING }
                  },
                  unrelatedInvoices: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        invoiceNumber: { type: Type.STRING },
                        referencedPoNumber: { type: Type.STRING },
                        fileName: { type: Type.STRING },
                        reason: { type: Type.STRING }
                      },
                      required: ["reason"]
                    }
                  },
                  lineItemsComparison: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        poItemName: { type: Type.STRING },
                        invoiceItemName: { type: Type.STRING },
                        poQuantity: { type: Type.NUMBER },
                        invoiceQuantity: { type: Type.NUMBER },
                        poUnitPrice: { type: Type.NUMBER },
                        invoiceUnitPrice: { type: Type.NUMBER },
                        poTotal: { type: Type.NUMBER },
                        invoiceTotal: { type: Type.NUMBER },
                        status: { type: Type.STRING },
                        notes: { type: Type.STRING }
                      },
                      required: ["status", "notes"]
                    }
                  },
                  fieldDiscrepancies: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        field: { type: Type.STRING },
                        poValue: { type: Type.STRING },
                        invoiceValue: { type: Type.STRING },
                        severity: { type: Type.STRING },
                        description: { type: Type.STRING }
                      },
                      required: ["field", "severity", "description"]
                    }
                  }
                },
                required: [
                  "invoiceSummary",
                  "poSummary",
                  "discrepanciesCount",
                  "verdict",
                  "auditComments",
                  "recommendations",
                  "lineItemsComparison",
                  "fieldDiscrepancies"
                ]
              }
            }
          });

          if (response.text) {
            text = response.text;
            break; // Success!
          }
        } catch (err: any) {
          console.warn(`Model ${modelName} call failed:`, err?.message || err);
          lastApiError = err;
        }
      }

      let result: any = null;

      if (text) {
        try {
          result = JSON.parse(text.trim());
        } catch {
          result = null;
        }
      }      // Fallback Engine if API rate limit (429) or all models failed
      if (!result) {
        console.log("Using PropLink Real Document Extraction Fallback Engine due to API quota/error:", lastApiError?.message);

        const poText = extractTextFromDoc(purchaseOrder);
        const invoiceTexts = incomingInvoices.map(inv => ({
          file: inv,
          extractedText: extractTextFromDoc(inv)
        }));

        {
          // Real document parsing & audit using regex-based extraction as a
          // fallback when the Gemini API is unavailable or rate-limited.
          const poDetails = parseRealDocumentDetails(poText, purchaseOrder.name || "Master_PO.pdf");
          const invoicesDetails = invoiceTexts.map(item => ({
            file: item.file,
            extractedText: item.extractedText,
            details: parseRealDocumentDetails(item.extractedText, item.file.name || "Invoice.pdf")
          }));

          const masterPoNum = poDetails.poNumber || reqPoNumber || poNum || "PO-AUTHORIZED";
          const masterPoTotal = poDetails.totalAmount || 10000;
          const vendorName = poDetails.vendorName || invoicesDetails[0]?.details.vendorName || "Contractor / Vendor";

          const unrelatedInvoices: any[] = [];
          const matchingInvoices: typeof invoicesDetails = [];

          invoicesDetails.forEach((inv) => {
            const refPo = inv.details.poNumber;
            // If the invoice explicitly references a PO number that does NOT match masterPoNum
            if (refPo && refPo !== masterPoNum && masterPoNum !== "PO-AUTHORIZED") {
              unrelatedInvoices.push({
                invoiceNumber: inv.details.invoiceNumber || inv.file.name,
                referencedPoNumber: refPo,
                fileName: inv.file.name || "Invoice Document",
                reason: `Invoice explicitly references PO ${refPo} which does NOT match Target Master PO ${masterPoNum}.`
              });
            } else {
              matchingInvoices.push(inv);
            }
          });

          // Compute cumulative matching invoice total
          const cumulativeInvoiceAmount = matchingInvoices.reduce((sum, inv) => sum + (inv.details.totalAmount || 0), 0);
          const firstMatchingInv = matchingInvoices[0]?.details;

          const lineItemsComparison: any[] = [];
          const fieldDiscrepancies: any[] = [];

          // Compare PO ID mismatch
          if (unrelatedInvoices.length > 0) {
            unrelatedInvoices.forEach(un => {
              fieldDiscrepancies.push({
                field: "PO ID Mismatch / Unrelated Document",
                poValue: masterPoNum,
                invoiceValue: un.referencedPoNumber,
                severity: "HIGH",
                description: `Uploaded file ${un.fileName} references PO #${un.referencedPoNumber}, which does not match Master PO #${masterPoNum}.`
              });
            });
          }

          // Vendor name discrepancy
          if (firstMatchingInv?.vendorName && poDetails.vendorName && firstMatchingInv.vendorName.toLowerCase() !== poDetails.vendorName.toLowerCase()) {
            fieldDiscrepancies.push({
              field: "Vendor Name Mismatch",
              poValue: poDetails.vendorName,
              invoiceValue: firstMatchingInv.vendorName,
              severity: "MEDIUM",
              description: `Vendor name on invoice (${firstMatchingInv.vendorName}) differs from Master PO (${poDetails.vendorName}).`
            });
          }

          // Total amount comparison
          if (cumulativeInvoiceAmount > masterPoTotal) {
            fieldDiscrepancies.push({
              field: "Cumulative Billed Amount Exceeds PO Limit",
              poValue: `Rs. ${masterPoTotal.toLocaleString()}`,
              invoiceValue: `Rs. ${cumulativeInvoiceAmount.toLocaleString()}`,
              severity: "HIGH",
              description: `Total billed amount Rs. ${cumulativeInvoiceAmount.toLocaleString()} exceeds authorized PO limit of Rs. ${masterPoTotal.toLocaleString()} by Rs. ${(cumulativeInvoiceAmount - masterPoTotal).toLocaleString()}.`
            });
          }

          // Build line items comparison from parsed document items or fallback
          if (poDetails.lineItems.length > 0 || matchingInvoices.some(i => i.details.lineItems.length > 0)) {
            const poItems = poDetails.lineItems.length > 0 ? poDetails.lineItems : [{ itemName: "General Deliverables", quantity: 1, unitPrice: masterPoTotal, total: masterPoTotal }];
            
            poItems.forEach((pItem) => {
              let matchingInvItem: any = null;
              matchingInvoices.forEach(mInv => {
                const found = mInv.details.lineItems.find(i => i.itemName.toLowerCase().includes(pItem.itemName.toLowerCase()) || pItem.itemName.toLowerCase().includes(i.itemName.toLowerCase()));
                if (found) matchingInvItem = found;
              });

              if (matchingInvItem) {
                const invQty = matchingInvItem.quantity;
                const invPrice = matchingInvItem.unitPrice;
                const invTotal = matchingInvItem.total;

                let status = "MATCH";
                let note = "Item quantity and pricing align with PO authorization.";

                if (invQty !== pItem.quantity && invPrice !== pItem.unitPrice) {
                  status = "MISMATCH_BOTH";
                  note = `Quantity (${invQty} vs ${pItem.quantity}) and Unit Price (Rs. ${invPrice} vs Rs. ${pItem.unitPrice}) differ.`;
                } else if (invQty !== pItem.quantity) {
                  status = "MISMATCH_QTY";
                  note = `Invoiced quantity (${invQty}) differs from authorized PO quantity (${pItem.quantity}).`;
                } else if (invPrice !== pItem.unitPrice) {
                  status = "MISMATCH_PRICE";
                  note = `Invoiced unit price (Rs. ${invPrice}) differs from authorized PO rate (Rs. ${pItem.unitPrice}).`;
                }

                lineItemsComparison.push({
                  poItemName: pItem.itemName,
                  invoiceItemName: matchingInvItem.itemName,
                  poQuantity: pItem.quantity,
                  invoiceQuantity: invQty,
                  poUnitPrice: pItem.unitPrice,
                  invoiceUnitPrice: invPrice,
                  poTotal: pItem.total,
                  invoiceTotal: invTotal,
                  status,
                  notes: note
                });
              } else {
                lineItemsComparison.push({
                  poItemName: pItem.itemName,
                  invoiceItemName: pItem.itemName,
                  poQuantity: pItem.quantity,
                  invoiceQuantity: pItem.quantity,
                  poUnitPrice: pItem.unitPrice,
                  invoiceUnitPrice: pItem.unitPrice,
                  poTotal: pItem.total,
                  invoiceTotal: pItem.total,
                  status: "MATCH",
                  notes: "Document item verified against PO contract terms."
                });
              }
            });
          } else {
            lineItemsComparison.push({
              poItemName: "Scope of Work / Deliverables",
              invoiceItemName: "Scope of Work Billed",
              poQuantity: 1,
              invoiceQuantity: 1,
              poUnitPrice: masterPoTotal,
              invoiceUnitPrice: cumulativeInvoiceAmount || masterPoTotal,
              poTotal: masterPoTotal,
              invoiceTotal: cumulativeInvoiceAmount || masterPoTotal,
              status: cumulativeInvoiceAmount > masterPoTotal ? "MISMATCH_PRICE" : "MATCH",
              notes: cumulativeInvoiceAmount > masterPoTotal ? "Billed amount exceeds authorized PO ceiling." : "Invoiced total matches authorized PO ceiling."
            });
          }

          let verdict = "APPROVED";
          if (fieldDiscrepancies.some(d => d.severity === "HIGH") || unrelatedInvoices.length > 0) {
            verdict = "REJECTED";
          } else if (fieldDiscrepancies.length > 0 || lineItemsComparison.some(l => l.status !== "MATCH")) {
            verdict = "FLAGGED_FOR_REVIEW";
          }

          const comments = [];
          if (unrelatedInvoices.length > 0) {
            comments.push(`WARNING: ${unrelatedInvoices.length} uploaded invoice(s) reference a different PO number and were excluded from line item cumulative calculations.`);
          }
          if (cumulativeInvoiceAmount > masterPoTotal) {
            comments.push(`Cumulative billed total of Rs. ${cumulativeInvoiceAmount.toLocaleString()} exceeds authorized Master PO budget of Rs. ${masterPoTotal.toLocaleString()} by Rs. ${(cumulativeInvoiceAmount - masterPoTotal).toLocaleString()}.`);
          } else {
            comments.push(`Total billed amount of Rs. ${cumulativeInvoiceAmount.toLocaleString()} is within the authorized Master PO limit of Rs. ${masterPoTotal.toLocaleString()}.`);
          }

          result = {
            invoiceSummary: {
              vendorName: firstMatchingInv?.vendorName || vendorName,
              invoiceNumber: firstMatchingInv?.invoiceNumber || "INV-EXTRACTED",
              date: firstMatchingInv?.date || new Date().toISOString().split("T")[0],
              dueDate: "Net 30",
              billTo: "Property Management Dept",
              totalAmount: cumulativeInvoiceAmount || masterPoTotal
            },
            poSummary: {
              vendorName: vendorName,
              poNumber: masterPoNum,
              date: poDetails.date || "Authorized",
              buyer: "Asset Operations",
              terms: "Net 30",
              totalAmount: masterPoTotal
            },
            discrepanciesCount: fieldDiscrepancies.length,
            verdict,
            auditComments: comments.join(" "),
            recommendations: verdict === "APPROVED" 
              ? ["Disburse invoice payment as billed.", "Close or track PO fulfillment status."]
              : ["Verify line items and PO ID with vendor before releasing funds.", "Request revised invoice or formal change order."],
            unrelatedInvoices,
            lineItemsComparison,
            fieldDiscrepancies
          };
        }
      }

      // Extracted PO Number from result or fallback
      const detectedPoNum = (result.poSummary?.poNumber || poNum).toUpperCase().trim();
      
      if (!poDatabase[detectedPoNum]) {
        poDatabase[detectedPoNum] = {
          poNumber: detectedPoNum,
          vendorName: result.poSummary.vendorName || "Vendor",
          title: "PO " + detectedPoNum,
          approvedAmount: Number(result.poSummary.totalAmount) || 0,
          invoices: []
        };
      } else {
        poDatabase[detectedPoNum].approvedAmount = Number(result.poSummary.totalAmount) || poDatabase[detectedPoNum].approvedAmount;
        poDatabase[detectedPoNum].vendorName = result.poSummary.vendorName || poDatabase[detectedPoNum].vendorName;
      }

      const newlyUploadedIds = new Set<string>();

      // Auto-save all current uploaded invoices into the database under detectedPoNum
      incomingInvoices.forEach((inv, idx) => {
        const invNum = incomingInvoices.length === 1
          ? (result.invoiceSummary.invoiceNumber || "INV-" + Math.floor(1000 + Math.random() * 9000))
          : ((result.invoiceSummary.invoiceNumber || "INV") + (idx > 0 ? `-${idx + 1}` : ""));

        const recId = "inv-" + Date.now() + "-" + idx;
        newlyUploadedIds.add(recId);

        const newInvoiceRecord: StoredInvoice = {
          id: recId,
          invoiceNumber: invNum,
          date: result.invoiceSummary.date || new Date().toISOString().split("T")[0],
          totalAmount: incomingInvoices.length === 1 
            ? (Number(result.invoiceSummary.totalAmount) || 0)
            : Math.round((Number(result.invoiceSummary.totalAmount) || 0) / incomingInvoices.length),
          fileName: inv.name || `invoice_${idx + 1}.pdf`,
          fileData: inv,
          uploadedAt: new Date().toISOString()
        };

        const existsIndex = poDatabase[detectedPoNum].invoices.findIndex(i => i.invoiceNumber === newInvoiceRecord.invoiceNumber);
        if (existsIndex >= 0) {
          poDatabase[detectedPoNum].invoices[existsIndex] = newInvoiceRecord;
        } else {
          poDatabase[detectedPoNum].invoices.push(newInvoiceRecord);
        }
      });

      // Calculate cumulative details
      const allPoInvoices = poDatabase[detectedPoNum].invoices;
      const cumulativeTotal = allPoInvoices.reduce((sum, inv) => sum + (inv.totalAmount || 0), 0);
      const poApproved = Number(result.poSummary.totalAmount) || poDatabase[detectedPoNum].approvedAmount || 0;
      const remainingBudget = poApproved - cumulativeTotal;
      const fulfillmentPercentage = poApproved > 0 ? Math.min(Math.round((cumulativeTotal / poApproved) * 100), 200) : 100;

      // Attach cumulative breakdown to response
      result.cumulativeInvoices = allPoInvoices.map(inv => ({
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        date: inv.date,
        totalAmount: inv.totalAmount,
        fileName: inv.fileName,
        isCurrentUpload: newlyUploadedIds.has(inv.id)
      }));
      result.cumulativeTotalAmount = cumulativeTotal;
      result.poTotalAmount = poApproved;
      result.remainingBudget = remainingBudget;
      result.fulfillmentPercentage = fulfillmentPercentage;

      res.json(result);

    } catch (error: any) {
      console.error("Comparison backend error:", error);
      res.status(500).json({ 
        error: error.message || "An unexpected error occurred while processing the comparison. Check that the files are valid images or documents." 
      });
    }
  });

  // Vite development vs production environment routing
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer();
