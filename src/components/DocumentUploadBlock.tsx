import React, { useState, useRef } from "react";
import { Upload, FileText, CheckCircle, Trash2, Eye, EyeOff, Plus, Trash } from "lucide-react";
import { UploadedFile } from "../types";

interface DocumentUploadBlockProps {
  id: string;
  title: string;
  subtitle: string;
  accentColor: "indigo" | "emerald";
  files: UploadedFile[];
  onFilesChange: (files: UploadedFile[]) => void;
  multiple?: boolean;
}

export const DocumentUploadBlock: React.FC<DocumentUploadBlockProps> = ({
  id,
  title,
  subtitle,
  accentColor,
  files,
  onFilesChange,
  multiple = false,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [previewIndices, setPreviewIndices] = useState<Record<number, boolean>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Styling helper based on theme
  const colors = {
    indigo: {
      border: "border-slate-200 hover:border-indigo-400 bg-slate-50/10 hover:bg-slate-50/40",
      accent: "bg-indigo-600 hover:bg-indigo-700 text-white",
      text: "text-indigo-600",
      iconBg: "bg-indigo-50 text-indigo-600",
      badge: "bg-indigo-50 text-indigo-800 border-indigo-100",
      focusBorder: "border-indigo-500 bg-indigo-50/20",
    },
    emerald: {
      border: "border-slate-200 hover:border-emerald-400 bg-slate-50/10 hover:bg-slate-50/40",
      accent: "bg-emerald-600 hover:bg-emerald-700 text-white",
      text: "text-emerald-600",
      iconBg: "bg-emerald-50 text-emerald-600",
      badge: "bg-emerald-50 text-emerald-800 border-emerald-100",
      focusBorder: "border-emerald-500 bg-emerald-50/20",
    },
  }[accentColor];

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const nativeFiles = e.dataTransfer.files;
    if (nativeFiles && nativeFiles.length > 0) {
      processMultipleFiles(Array.from(nativeFiles));
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nativeFiles = e.target.files;
    if (nativeFiles && nativeFiles.length > 0) {
      processMultipleFiles(Array.from(nativeFiles));
    }
  };

  const processMultipleFiles = (nativeFiles: File[]) => {
    const filesToProcess = multiple ? nativeFiles : [nativeFiles[0]];
    const newUploadedFiles: UploadedFile[] = [];
    let processedCount = 0;

    filesToProcess.forEach((nativeFile) => {
      const reader = new FileReader();
      reader.onload = () => {
        const resultString = reader.result as string;
        const uploaded: UploadedFile = {
          name: nativeFile.name,
          size: nativeFile.size,
          mimeType: nativeFile.type || "text/plain", // default to plain text if empty
          data: resultString,
        };

        // Create a blob URL for previewing if it's an image or text
        if (nativeFile.type.startsWith("image/")) {
          uploaded.previewUrl = URL.createObjectURL(nativeFile);
        }

        newUploadedFiles.push(uploaded);
        processedCount++;

        if (processedCount === filesToProcess.length) {
          if (multiple) {
            onFilesChange([...files, ...newUploadedFiles]);
          } else {
            onFilesChange(newUploadedFiles);
          }
        }
      };
      
      reader.readAsDataURL(nativeFile);
    });
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  const triggerFileSelect = () => {
    fileInputRef.current?.click();
  };

  const getDecodedTextPreview = (file: UploadedFile): string => {
    if (!file) return "";
    try {
      const base64Content = file.data.split(";base64,").pop() || "";
      const decoded = atob(base64Content);
      return decoded.slice(0, 3000) + (decoded.length > 3000 ? "\n\n[... Truncated for preview ...]" : "");
    } catch {
      return "Unable to parse textual representation.";
    }
  };

  const togglePreview = (idx: number) => {
    setPreviewIndices((prev) => ({
      ...prev,
      [idx]: !prev[idx],
    }));
  };

  const removeFile = (idxToRemove: number) => {
    const updated = files.filter((_, idx) => idx !== idxToRemove);
    onFilesChange(updated);
    // Clear preview state for removed file
    setPreviewIndices((prev) => {
      const copy = { ...prev };
      delete copy[idxToRemove];
      return copy;
    });
  };

  return (
    <div id={`upload-block-container-${id}`} className="flex flex-col h-full bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
      <div className="mb-4 flex items-start justify-between">
        <div>
          <h3 className="font-display font-semibold text-slate-800 text-lg flex items-center gap-2">
            <span className={`w-2 h-5 rounded-full ${accentColor === "indigo" ? "bg-indigo-600" : "bg-emerald-500"}`}></span>
            {title}
            {multiple && files.length > 0 && (
              <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 border border-indigo-100 rounded-full text-xs font-bold font-mono">
                {files.length} {files.length === 1 ? "file" : "files"}
              </span>
            )}
          </h3>
          <p className="text-sm text-slate-500 mt-0.5">{subtitle}</p>
        </div>
        {multiple && files.length > 0 && (
          <button
            type="button"
            onClick={() => {
              onFilesChange([]);
              setPreviewIndices({});
            }}
            className="text-xs font-bold text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
          >
            Clear All
          </button>
        )}
      </div>

      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept=".txt,.csv,.pdf,image/png,image/jpeg,image/webp"
        className="hidden"
        id={`file-input-${id}`}
        multiple={multiple}
      />

      {files.length === 0 ? (
        <div
          id={`dropzone-${id}`}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={triggerFileSelect}
          className={`flex-1 flex flex-col items-center justify-center border-2 border-dashed rounded-xl p-8 cursor-pointer transition-all duration-200 ${
            isDragging ? colors.focusBorder + " scale-[0.99]" : colors.border
          }`}
        >
          <div className={`p-4 rounded-full ${colors.iconBg} mb-4 transition-colors duration-200`}>
            <Upload className={`w-8 h-8 ${colors.text}`} />
          </div>
          <p className="font-medium text-slate-700 text-sm text-center">
            Drag and drop document{multiple ? "(s)" : ""} or <span className={`${colors.text} hover:underline font-semibold`}>browse</span>
          </p>
          <p className="text-xs text-slate-400 text-center mt-2">
            Supports PDF, PNG, JPG, WEBP, TXT, CSV (Max 15MB)
          </p>
        </div>
      ) : (
        <div id={`file-loaded-${id}`} className="flex-1 flex flex-col justify-between space-y-4">
          <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
            {files.map((file, idx) => {
              const isImage = file.mimeType.startsWith("image/");
              const isText = file.mimeType === "text/plain" || file.name.endsWith(".txt") || file.name.endsWith(".csv");
              const showPreview = !!previewIndices[idx];

              return (
                <div key={idx} className="border border-slate-150 rounded-xl overflow-hidden bg-slate-50/30">
                  <div className="p-3.5 flex items-start gap-3">
                    <div className={`p-2.5 rounded-lg bg-white border border-slate-200 shrink-0 ${colors.text}`}>
                      <FileText className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-slate-800 truncate" title={file.name}>
                        {file.name}
                      </p>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-xs text-slate-500">{formatFileSize(file.size)}</span>
                        <span className="text-xs text-slate-300">•</span>
                        <span className="text-xs text-slate-500 uppercase font-mono tracking-wider">{file.mimeType.split("/").pop()}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0 self-center">
                      {(isImage || isText) && (
                        <button
                          type="button"
                          onClick={() => togglePreview(idx)}
                          className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-slate-100 rounded transition-colors cursor-pointer"
                          title={showPreview ? "Hide preview" : "View content preview"}
                        >
                          {showPreview ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => removeFile(idx)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-slate-100 rounded transition-colors cursor-pointer"
                        title="Remove file"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Individual File Preview */}
                  {showPreview && (
                    <div className="border-t border-slate-200 p-3 bg-white max-h-48 overflow-y-auto text-xs font-mono text-gray-700">
                      {isImage ? (
                        <div className="flex justify-center">
                          <img
                            src={file.previewUrl || file.data}
                            alt={file.name}
                            className="max-h-40 rounded-md border border-gray-200 object-contain shadow-sm"
                            referrerPolicy="no-referrer"
                          />
                        </div>
                      ) : isText ? (
                        <pre className="whitespace-pre-wrap select-text leading-relaxed bg-slate-50 p-2.5 rounded border border-slate-150">
                          {getDecodedTextPreview(file)}
                        </pre>
                      ) : (
                        <p className="text-gray-400 italic text-center py-4">Preview not available for this file type.</p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-col gap-2 pt-2 border-t border-slate-100">
            {multiple && (
              <button
                id={`btn-add-more-${id}`}
                type="button"
                onClick={triggerFileSelect}
                className={`w-full flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold border border-dashed rounded-xl transition-all duration-200 cursor-pointer ${
                  accentColor === "indigo"
                    ? "border-indigo-300 text-indigo-700 bg-indigo-50/40 hover:bg-indigo-50/70"
                    : "border-emerald-300 text-emerald-700 bg-emerald-50/40 hover:bg-emerald-50/70"
                }`}
              >
                <Plus className="w-4 h-4" /> Add another {id === "invoice" ? "Invoice" : "Document"}
              </button>
            )}

            {!multiple && (
              <button
                id={`btn-delete-file-${id}`}
                type="button"
                onClick={() => {
                  onFilesChange([]);
                  setPreviewIndices({});
                }}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-rose-600 hover:text-white bg-white hover:bg-rose-600 border border-slate-200 hover:border-rose-600 rounded-lg transition-all duration-150 cursor-pointer"
              >
                <Trash className="w-3.5 h-3.5" /> Remove {id === "invoice" ? "Invoice" : "PO"} Document
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

