import React from 'react';
import { Link } from 'react-router-dom';
import { Box, ArrowLeft } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center space-y-5">
        <div className="w-12 h-12 mx-auto rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center">
          <Box className="w-6 h-6" />
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-indigo-400">404</p>
          <h1 className="text-2xl font-bold text-slate-100 mt-1">Page Not Found</h1>
          <p className="text-sm text-slate-400 mt-2">
            The page you requested does not exist or has been moved.
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-medium"
          >
            <ArrowLeft className="w-4 h-4" />
            Home
          </Link>
          <Link
            to="/workspace/dashboard"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium"
          >
            Go to Workspace
          </Link>
        </div>
      </div>
    </div>
  );
}
