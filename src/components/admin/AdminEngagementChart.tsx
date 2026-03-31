"use client";

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export function AdminEngagementChart({
  data,
}: {
  data: Array<{ week: string; sessions: number; minutes: number }>;
}) {
  return (
    <div className="h-72 rounded-xl border border-slate-200 bg-white p-3">
      <p className="mb-2 text-sm font-semibold text-slate-700">
        Engagement Growth (Last 4 Weeks)
      </p>
      <ResponsiveContainer width="100%" height="90%">
        <LineChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="#d9e3de" />
          <XAxis dataKey="week" />
          <YAxis allowDecimals={false} />
          <Tooltip />
          <Legend />
          <Line type="monotone" dataKey="sessions" stroke="#0e6f62" strokeWidth={2} />
          <Line type="monotone" dataKey="minutes" stroke="#d97757" strokeWidth={2} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
