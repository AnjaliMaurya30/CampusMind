"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type DayChartPoint = {
  day: string;
  planned: number;
  completed: number;
};

type SubjectTrendPoint = {
  subject: string;
  done: number;
  missed: number;
};

type EnergyPoint = {
  energy: string;
  count: number;
};

const PIE_COLORS = ["#0e6f62", "#74b49b", "#d6e6dc"];

export function InsightsCharts({
  dayChart,
  subjectTrend,
  energyDistribution,
}: {
  dayChart: DayChartPoint[];
  subjectTrend: SubjectTrendPoint[];
  energyDistribution: EnergyPoint[];
}) {
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="h-72 rounded-xl border border-slate-200 p-3">
        <p className="mb-2 text-sm font-medium text-slate-700">Planned vs completed</p>
        <ResponsiveContainer width="100%" height="90%">
          <BarChart data={dayChart}>
            <CartesianGrid strokeDasharray="3 3" stroke="#d9e3de" />
            <XAxis dataKey="day" />
            <YAxis allowDecimals={false} />
            <Tooltip />
            <Legend />
            <Bar dataKey="planned" fill="#adcfc0" radius={[6, 6, 0, 0]} />
            <Bar dataKey="completed" fill="#0e6f62" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="h-72 rounded-xl border border-slate-200 p-3">
        <p className="mb-2 text-sm font-medium text-slate-700">Energy mix of completed work</p>
        <ResponsiveContainer width="100%" height="90%">
          <PieChart>
            <Pie
              data={energyDistribution}
              dataKey="count"
              nameKey="energy"
              outerRadius={90}
              fill="#0e6f62"
              label
            >
              {energyDistribution.map((entry, index) => (
                <Cell key={entry.energy} fill={PIE_COLORS[index % PIE_COLORS.length]} />
              ))}
            </Pie>
            <Tooltip />
            <Legend />
          </PieChart>
        </ResponsiveContainer>
      </div>

      <div className="h-72 rounded-xl border border-slate-200 p-3 lg:col-span-2">
        <p className="mb-2 text-sm font-medium text-slate-700">Subject momentum</p>
        <ResponsiveContainer width="100%" height="90%">
          <BarChart data={subjectTrend}>
            <CartesianGrid strokeDasharray="3 3" stroke="#d9e3de" />
            <XAxis dataKey="subject" />
            <YAxis allowDecimals={false} />
            <Tooltip />
            <Legend />
            <Bar dataKey="done" fill="#0e6f62" radius={[6, 6, 0, 0]} />
            <Bar dataKey="missed" fill="#d97757" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

