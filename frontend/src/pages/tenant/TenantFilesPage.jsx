/**
 * Tenant File Library (/workspace/files)
 */

import React, { useState, useEffect, useCallback } from 'react';
import TenantLayout from '../../components/tenant/TenantLayout';
import { tenantFilesService } from '../../api/tenantApi';
import { FolderOpen, Upload, Download, Trash2 } from 'lucide-react';

export default function TenantFilesPage() {
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadFiles = useCallback(async () => {
    setLoading(true);
    try {
      const res = await tenantFilesService.list();
      setFiles(res.data?.files || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load files');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFiles();
  }, [loadFiles]);

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setNotice('');
    try {
      const reader = new FileReader();
      reader.onload = async () => {
        const base64 = String(reader.result).split(',')[1] || '';
        await tenantFilesService.upload({
          fileName: file.name,
          mimeType: file.type || 'text/plain',
          contentBase64: base64,
        });
        setNotice(`Uploaded ${file.name} to MinIO.`);
        await loadFiles();
      };
      reader.readAsDataURL(file);
    } catch (err) {
      setError(err.response?.data?.message || 'Upload failed');
    }
  };

  const handleDownload = async (file) => {
    try {
      const blob = await tenantFilesService.downloadBlob(file.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.originalName;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setError('Failed to download file');
    }
  };

  const handleDelete = async (id) => {
    try {
      await tenantFilesService.delete(id);
      await loadFiles();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete file');
    }
  };

  return (
    <TenantLayout>
      <div className="space-y-6 max-w-5xl">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
              <FolderOpen className="w-6 h-6 text-indigo-400" />
              Project File Library
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Tenant-isolated MinIO object storage with MIME, size, and quota validation.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium cursor-pointer">
            <Upload className="w-4 h-4" />
            Upload File
            <input type="file" className="hidden" onChange={handleUpload} />
          </label>
        </div>

        {error && <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm">{error}</div>}
        {notice && <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm">{notice}</div>}

        <div className="bg-slate-900/60 border border-slate-800 rounded-xl overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-slate-400 text-sm">Loading files...</div>
          ) : files.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-sm">No files uploaded yet.</div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-900/80 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="px-4 py-3 font-medium">File Name</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Size</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {files.map((f) => (
                  <tr key={f.id}>
                    <td className="px-4 py-3 text-slate-100">{f.originalName}</td>
                    <td className="px-4 py-3 text-slate-400">{f.mimeType}</td>
                    <td className="px-4 py-3 text-slate-300">{(Number(f.sizeBytes) / 1024).toFixed(1)} KB</td>
                    <td className="px-4 py-3 text-right space-x-2">
                      <button onClick={() => handleDownload(f)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 text-slate-200 text-xs">
                        <Download className="w-3.5 h-3.5" /> Download
                      </button>
                      <button onClick={() => handleDelete(f.id)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-red-600/20 text-red-300 text-xs">
                        <Trash2 className="w-3.5 h-3.5" /> Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </TenantLayout>
  );
}
