'use client';

import React, { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { FlaskConical, Printer, Clock, AlertCircle, CheckCircle2 } from 'lucide-react';
import { publicReportApi } from '@/lib/api';
import { Button } from '@enterprise-hms/ui';

function flagStyle(flag: string): { label: string; className: string } {
  switch (flag) {
    case 'CRITICAL_LOW':
    case 'CRITICAL_HIGH':
    case 'CRITICAL':
      return { label: 'Critical', className: 'bg-red-100 text-red-800 border-red-300' };
    case 'LOW':
      return { label: 'Low', className: 'bg-amber-100 text-amber-800 border-amber-300' };
    case 'HIGH':
      return { label: 'High', className: 'bg-amber-100 text-amber-800 border-amber-300' };
    case 'ABNORMAL':
      return { label: 'Abnormal', className: 'bg-amber-100 text-amber-800 border-amber-300' };
    default:
      return { label: 'Normal', className: 'bg-green-100 text-green-800 border-green-300' };
  }
}

export default function PublicReportPage() {
  const params = useParams();
  const sampleId = String(params?.sampleId || '');
  const [report, setReport] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!sampleId) return;
    (async () => {
      try {
        const res = await publicReportApi.getReport(sampleId);
        setReport(res.data);
      } catch (err: any) {
        setError(err.message || 'Report not found');
      } finally {
        setLoading(false);
      }
    })();
  }, [sampleId]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <p className="text-slate-500 text-sm">Loading your report...</p>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
        <div className="bg-white rounded-2xl shadow-lg p-8 max-w-md w-full text-center space-y-3">
          <AlertCircle className="w-10 h-10 text-red-500 mx-auto" />
          <h1 className="text-lg font-bold text-slate-800">Report Not Found</h1>
          <p className="text-sm text-slate-500">
            We could not find a report for this link. Please check the link or contact the hospital laboratory.
          </p>
        </div>
      </div>
    );
  }

  if (!report.ready) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
        <div className="bg-white rounded-2xl shadow-lg p-8 max-w-md w-full text-center space-y-3">
          <Clock className="w-10 h-10 text-amber-500 mx-auto" />
          <h1 className="text-lg font-bold text-slate-800">Report In Progress</h1>
          <p className="text-sm text-slate-500">
            Your sample <span className="font-mono font-semibold">{report.sampleId}</span> is being processed
            (status: {report.status}). Please check this link again later.
          </p>
        </div>
      </div>
    );
  }

  const patientName = `${report.patient?.firstName || ''} ${report.patient?.lastName || ''}`.trim();
  const collected = report.collectionTime ? new Date(report.collectionTime).toLocaleString('en-IN') : '-';
  const verified = report.verifiedAt ? new Date(report.verifiedAt).toLocaleString('en-IN') : '-';

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4">
      <div className="max-w-2xl mx-auto bg-white rounded-2xl shadow-lg overflow-hidden">
        <div className="bg-slate-900 text-white p-6">
          <div className="flex items-center space-x-2">
            <FlaskConical className="w-6 h-6" />
            <h1 className="text-xl font-bold">{report.hospitalName}</h1>
          </div>
          <p className="text-slate-300 text-sm mt-1">Laboratory Report</p>
        </div>

        <div className="p-6 space-y-5">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <div className="text-slate-400 text-xs uppercase font-semibold">Patient</div>
              <div className="font-semibold text-slate-800">{patientName || '-'}</div>
              <div className="text-slate-500 text-xs">
                {report.patient?.mrn} {report.patient?.gender ? `· ${report.patient.gender}` : ''}
              </div>
            </div>
            <div>
              <div className="text-slate-400 text-xs uppercase font-semibold">Sample ID</div>
              <div className="font-mono font-semibold text-slate-800">{report.sampleId}</div>
              <div className="text-slate-500 text-xs">Collected: {collected}</div>
            </div>
            <div>
              <div className="text-slate-400 text-xs uppercase font-semibold">Test</div>
              <div className="font-semibold text-slate-800">{report.testName}</div>
            </div>
            <div>
              <div className="text-slate-400 text-xs uppercase font-semibold">Verified</div>
              <div className="text-slate-800 flex items-center">
                <CheckCircle2 className="w-4 h-4 text-green-600 mr-1" /> {verified}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-400">
                  <th className="py-2 pr-2">Parameter</th>
                  <th className="py-2 pr-2">Result</th>
                  <th className="py-2 pr-2">Reference Range</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {(report.results || []).map((r: any, i: number) => {
                  const f = flagStyle(r.flag);
                  return (
                    <tr key={i} className="border-b border-slate-100">
                      <td className="py-2.5 pr-2 font-medium text-slate-800">{r.parameter}</td>
                      <td className="py-2.5 pr-2 text-slate-800">
                        <span className="font-bold">{r.value}</span> {r.unit}
                      </td>
                      <td className="py-2.5 pr-2 text-slate-500">{r.referenceRange || '-'}</td>
                      <td className="py-2.5">
                        <span className={`inline-block px-2 py-0.5 rounded-full border text-xs font-semibold ${f.className}`}>
                          {f.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <p className="text-xs text-slate-400">
            This is an electronically verified report. Please consult your doctor for interpretation of results.
          </p>

          <div className="flex justify-end print:hidden">
            <Button onClick={() => window.print()}>
              <Printer className="w-4 h-4 mr-1.5" /> Print Report
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
