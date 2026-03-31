"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type WeeklyComparisonPoint = {
  name: "Last Week" | "This Week";
  minutes: number;
};

type SubjectBreakdownPoint = {
  subject_name: string;
  total_minutes: number;
  completion_rate: number;
  completed_tasks: number;
  total_tasks: number;
};

type DeepLightPoint = {
  name: "Deep" | "Light";
  value: number;
};

type DailyTrendPoint = {
  day: string;
  minutes: number;
  completed_tasks: number;
};

type TimeOfDayPoint = {
  name: string;
  value: number;
};

const PIE_COLORS = ["#0e6f62", "#9bc3b5"];

export function InsightsAdvancedCharts({
  weeklyComparison,
  dailyTrend,
  subjectBreakdown,
  deepLight,
  timeOfDay,
}: {
  weeklyComparison: WeeklyComparisonPoint[];
  dailyTrend: DailyTrendPoint[];
  subjectBreakdown: SubjectBreakdownPoint[];
  deepLight: DeepLightPoint[];
  timeOfDay: TimeOfDayPoint[];
}) {
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="h-72 rounded-xl border border-slate-200 p-3">
        <p className="mb-2 text-sm font-medium text-slate-700">Weekly Comparison</p>
        <ResponsiveContainer width="100%" height="90%">
          <BarChart data={weeklyComparison}>
            <CartesianGrid strokeDasharray="3 3" stroke="#d9e3de" />
            <XAxis dataKey="name" />
            <YAxis allowDecimals={false} />
            <Tooltip />
            <Bar dataKey="minutes" fill="#0e6f62" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="h-72 rounded-xl border border-slate-200 p-3">
        <p className="mb-2 text-sm font-medium text-slate-700">Deep vs Light Work</p>
        <ResponsiveContainer width="100%" height="90%">
          <PieChart>
            <Pie data={deepLight} dataKey="value" nameKey="name" outerRadius={90} label>
              {deepLight.map((entry, index) => (
                <Cell key={entry.name} fill={PIE_COLORS[index % PIE_COLORS.length]} />
              ))}
            </Pie>
            <Tooltip />
          </PieChart>
        </ResponsiveContainer>
      </div>

      <div className="h-72 rounded-xl border border-slate-200 p-3">
        <p className="mb-2 text-sm font-medium text-slate-700">Daily Consistency Trend</p>
        <ResponsiveContainer width="100%" height="90%">
          <AreaChart data={dailyTrend}>
            <CartesianGrid strokeDasharray="3 3" stroke="#d9e3de" />
            <XAxis dataKey="day" />
            <YAxis allowDecimals={false} />
            <Tooltip
              formatter={(value: number | string | undefined, key) => [
                key === "minutes" ? `${Number(value ?? 0)} min` : Number(value ?? 0),
                key === "minutes" ? "Minutes" : "Completed tasks",
              ]}
            />
            <Area type="monotone" dataKey="minutes" stroke="#d97757" fill="#f6c8b0" strokeWidth={2} />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="h-72 rounded-xl border border-slate-200 p-3">
        <p className="mb-2 text-sm font-medium text-slate-700">Time-of-Day Focus</p>
        <ResponsiveContainer width="100%" height="90%">
          <BarChart data={timeOfDay}>
            <CartesianGrid strokeDasharray="3 3" stroke="#eadbd1" />
            <XAxis dataKey="name" />
            <YAxis allowDecimals={false} />
            <Tooltip
              formatter={(value: number | string | undefined) => [
                `${Number(value ?? 0)} min`,
                "Focused minutes",
              ]}
            />
            <Bar dataKey="value" fill="#f0a678" radius={[8, 8, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="h-80 rounded-xl border border-slate-200 p-3 lg:col-span-2">
        <p className="mb-2 text-sm font-medium text-slate-700">Subject-wise Study Minutes</p>
        <ResponsiveContainer width="100%" height="90%">
          <BarChart data={subjectBreakdown}>
            <CartesianGrid strokeDasharray="3 3" stroke="#d9e3de" />
            <XAxis dataKey="subject_name" interval={0} angle={-15} textAnchor="end" height={60} />
            <YAxis allowDecimals={false} />
            <Tooltip
              formatter={(value: number | string | undefined) => [
                `${Number(value ?? 0)} min`,
                "Minutes",
              ]}
            />
            <Bar dataKey="total_minutes" fill="#1f8a70" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
