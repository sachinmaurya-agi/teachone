"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export function HoursByMonthChart({ data }: { data: { month: string; hours: number }[] }) {
  return (
    <div className="h-64 w-full" role="img" aria-label="Bar chart of confirmed volunteer hours per month for the last 12 months">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
          <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#475569" }} tickLine={false} axisLine={false} />
          <YAxis tick={{ fontSize: 12, fill: "#475569" }} tickLine={false} axisLine={false} allowDecimals={false} />
          <Tooltip cursor={{ fill: "#eef2ff" }} formatter={(v) => [`${v} h`, "Confirmed hours"]} />
          <Bar dataKey="hours" fill="#3730a3" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function HoursBySubjectChart({ data }: { data: { subject: string; hours: number }[] }) {
  return (
    <div className="w-full" style={{ height: Math.max(160, data.length * 36) }} role="img" aria-label="Bar chart of confirmed volunteer hours by subject">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, left: 8, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
          <XAxis type="number" tick={{ fontSize: 12, fill: "#475569" }} tickLine={false} axisLine={false} allowDecimals={false} />
          <YAxis type="category" dataKey="subject" width={130} tick={{ fontSize: 12, fill: "#0f172a" }} tickLine={false} axisLine={false} />
          <Tooltip cursor={{ fill: "#fffbeb" }} formatter={(v) => [`${v} h`, "Confirmed hours"]} />
          <Bar dataKey="hours" fill="#f59e0b" radius={[0, 6, 6, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
