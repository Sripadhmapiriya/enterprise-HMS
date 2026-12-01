'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Volume2, Clock, Users } from 'lucide-react';
import { schedulingApi, settingsApi } from '@/lib/api';

// Waiting-room TV display: open this page on the TV browser (staff login once).
// Auto-refreshes every 10 seconds. Big tokens, readable from a distance.
export default function QueueTvDisplayPage() {
  const [board, setBoard] = useState<any>(null);
  const [hospitalName, setHospitalName] = useState('Hospital');
  const [now, setNow] = useState(new Date());
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const loadBoard = useCallback(async () => {
    try {
      const res = await schedulingApi.getDisplayBoard();
      if (res?.data?.displayBoard) {
        setBoard(res.data.displayBoard);
        setLastUpdated(new Date());
      }
    } catch {
      // Keep showing the last good board on network hiccups
    }
  }, []);

  useEffect(() => {
    loadBoard();
    const refresh = setInterval(loadBoard, 10000);
    const clock = setInterval(() => setNow(new Date()), 1000);
    settingsApi
      .getSettings('hospital')
      .then((res: any) => {
        const name = res?.data?.values?.['hospital.displayName'];
        if (name) setHospitalName(name);
      })
      .catch(() => null);
    return () => {
      clearInterval(refresh);
      clearInterval(clock);
    };
  }, [loadBoard]);

  const nowCalling: any[] = board?.nowCalling || [];
  const nextTokens: any[] = board?.nextTokens || [];

  return (
    <div className="fixed inset-0 bg-slate-950 text-white flex flex-col p-8 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-5">
        <div>
          <h1 className="text-4xl font-bold tracking-tight">{hospitalName}</h1>
          <p className="text-slate-400 text-lg mt-1">OPD Token Display</p>
        </div>
        <div className="text-right">
          <div className="flex items-center gap-2 text-3xl font-semibold tabular-nums">
            <Clock className="w-7 h-7 text-slate-400" />
            {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </div>
          <p className="text-slate-400 text-base">
            {now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}
          </p>
        </div>
      </div>

      {/* Now Calling */}
      <div className="flex-1 py-8">
        <div className="flex items-center gap-3 mb-6">
          <Volume2 className="w-8 h-8 text-emerald-400 animate-pulse" />
          <h2 className="text-2xl font-bold uppercase tracking-widest text-emerald-400">
            Now Calling
          </h2>
        </div>

        {nowCalling.length === 0 ? (
          <div className="h-64 flex items-center justify-center rounded-3xl border-2 border-dashed border-slate-800">
            <p className="text-3xl text-slate-500">Please wait — tokens will appear here</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {nowCalling.map((c: any, idx: number) => (
              <div
                key={idx}
                className="rounded-3xl bg-emerald-500/10 border-2 border-emerald-500/60 p-8 text-center"
              >
                <div className="text-8xl font-black text-emerald-400 tabular-nums leading-none">
                  {c.token}
                </div>
                <div className="mt-4 text-3xl font-semibold truncate">{c.patientName}</div>
                <div className="mt-2 text-xl text-slate-300 truncate">
                  {c.doctorName}
                  {c.room ? ` · ${c.room}` : ''}
                </div>
                <div className="mt-3 inline-block px-4 py-1 rounded-full bg-emerald-500 text-slate-950 text-base font-bold">
                  {c.status === 'IN_CONSULTATION' ? 'IN CONSULTATION' : 'PLEASE COME IN'}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Next tokens */}
      <div className="border-t border-slate-800 pt-6">
        <div className="flex items-center gap-3 mb-4">
          <Users className="w-6 h-6 text-amber-400" />
          <h2 className="text-xl font-bold uppercase tracking-widest text-amber-400">
            Next in Queue
          </h2>
        </div>
        {nextTokens.length === 0 ? (
          <p className="text-xl text-slate-500">No one waiting right now</p>
        ) : (
          <div className="flex flex-wrap gap-3">
            {nextTokens.map((t: any, idx: number) => (
              <span
                key={idx}
                className={`px-6 py-3 rounded-2xl text-3xl font-bold tabular-nums border-2 ${
                  t.priority && t.priority !== 'REGULAR'
                    ? 'bg-red-500/15 border-red-500/60 text-red-300'
                    : 'bg-slate-900 border-slate-700 text-slate-200'
                }`}
              >
                {t.token}
              </span>
            ))}
          </div>
        )}
        <p className="mt-6 text-slate-500 text-base">
          Please wait for your token number to be called.
          {lastUpdated
            ? ` · Updated ${lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`
            : ''}
        </p>
      </div>
    </div>
  );
}
