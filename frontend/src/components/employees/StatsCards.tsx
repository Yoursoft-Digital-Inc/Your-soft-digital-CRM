import React from 'react';
import { motion } from 'framer-motion';
import { 
  Users, 
  UserCheck, 
  UserX, 
  Clock, 
  Building2, 
  TrendingUp,
  Calendar,
  AlertCircle
} from 'lucide-react';

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: React.ReactNode;
  trend?: {
    value: number;
    isPositive: boolean;
  };
  color: string;
  delay?: number;
}

const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  subtitle,
  icon,
  trend,
  color,
  delay = 0,
}) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay }}
      whileHover={{ y: -2 }}
      className="bg-card rounded-md border border-[rgba(15,23,42,0.06)] p-6 shadow-sm"
    >
      <div className="flex items-start justify-between">
        <div className="space-y-2">
          <p className="text-sm font-medium text-ink-2">{title}</p>
          <p className="text-3xl font-bold text-foreground">{value}</p>
          {subtitle && (
            <p className="text-sm text-ink-2">{subtitle}</p>
          )}
          {trend && (
            <div className={`flex items-center gap-1 text-sm ${
              trend.isPositive ? 'text-emerald-600' : 'text-red-600'
            }`}>
              <TrendingUp className={`w-4 h-4 ${!trend.isPositive && 'rotate-180'}`} />
              <span>{trend.value}% from last month</span>
            </div>
          )}
        </div>
        <div className={`p-3 rounded-md ${color}`}>
          {icon}
        </div>
      </div>
    </motion.div>
  );
};

interface EmployeeStatsProps {
  totalEmployees: number;
  activeEmployees: number;
  onLeave: number;
  departmentCount?: number;
}

export const EmployeeStats: React.FC<EmployeeStatsProps> = ({
  totalEmployees,
  activeEmployees,
  onLeave,
  departmentCount = 0,
}) => {
  const stats = [
    {
      title: 'Total Employees',
      value: totalEmployees,
      icon: 'fa-solid fa-user',
      tone: { background: 'hsl(var(--primary-soft))', color: 'hsl(var(--primary))' },
    },
    {
      title: 'Active',
      value: activeEmployees,
      icon: 'fa-regular fa-user',
      tone: { background: 'hsl(var(--success-soft))', color: 'hsl(var(--success-ink))' },
    },
    {
      title: 'On Leave',
      value: onLeave,
      icon: 'fa-solid fa-plane',
      tone: { background: 'hsl(var(--warning-soft))', color: 'hsl(var(--warning-ink))' },
    },
    {
      title: 'Offline',
      value: Math.max(totalEmployees - activeEmployees - onLeave, 0),
      icon: 'fa-regular fa-user',
      tone: { background: 'hsl(var(--soft-2))', color: 'hsl(var(--muted-foreground))' },
    },
    {
      title: 'Departments',
      value: departmentCount,
      icon: 'fa-solid fa-building',
      tone: { background: 'hsl(var(--primary-soft))', color: 'hsl(var(--primary))' },
    },
  ];

  return (
    <div className="ae-stats">
      {stats.map((stat) => (
        <div key={stat.title} className="ae-stat">
          <span className="ae-stat-ico" style={stat.tone}>
            <i className={stat.icon} aria-hidden="true" />
          </span>
          <div>
            <small>{stat.title}</small>
            <strong>{stat.value}</strong>
          </div>
        </div>
      ))}
    </div>
  );
};

interface DepartmentStatsProps {
  totalDepartments: number;
  totalEmployees: number;
  totalBudget: number;
  activeManagers: number;
}

export const DepartmentStats: React.FC<DepartmentStatsProps> = ({
  totalDepartments,
  totalEmployees,
  totalBudget,
  activeManagers,
}) => {
  const stats = [
    {
      title: 'Total Departments',
      value: totalDepartments,
      icon: <Building2 className="w-6 h-6 text-primary" />,
      color: 'bg-primary/10',
    },
    {
      title: 'Total Employees',
      value: totalEmployees,
      icon: <Users className="w-6 h-6 text-blue-600" />,
      color: 'bg-blue-100',
    },
    {
      title: 'Total Budget',
      value: new Intl.NumberFormat('en-CA', {
        style: 'currency',
        currency: 'CAD',
        notation: 'compact',
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      }).format(totalBudget),
      subtitle: 'CAD',
      icon: <TrendingUp className="w-6 h-6 text-emerald-600" />,
      color: 'bg-emerald-100',
    },
    {
      title: 'Department Heads',
      value: activeManagers,
      icon: <UserCheck className="w-6 h-6 text-purple-600" />,
      color: 'bg-purple-100',
    },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
      {stats.map((stat, index) => (
        <StatCard key={stat.title} {...stat} delay={index * 0.1} />
      ))}
    </div>
  );
};

interface AttendanceStatsProps {
  presentToday: number;
  absentToday: number;
  lateToday: number;
  onLeaveToday: number;
  averageCheckIn: string;
  attendanceRate: number;
}

export const AttendanceStats: React.FC<AttendanceStatsProps> = ({
  presentToday,
  absentToday,
  lateToday,
  onLeaveToday,
  averageCheckIn,
  attendanceRate,
}) => {
  const stats = [
    {
      title: 'Present Today',
      value: presentToday,
      subtitle: `${attendanceRate}% attendance rate`,
      icon: <UserCheck className="w-6 h-6 text-emerald-600" />,
      color: 'bg-emerald-100',
    },
    {
      title: 'Absent Today',
      value: absentToday,
      icon: <UserX className="w-6 h-6 text-red-600" />,
      color: 'bg-red-100',
    },
    {
      title: 'Late Arrivals',
      value: lateToday,
      icon: <Clock className="w-6 h-6 text-amber-600" />,
      color: 'bg-amber-100',
    },
    {
      title: 'On Leave',
      value: onLeaveToday,
      icon: <Calendar className="w-6 h-6 text-blue-600" />,
      color: 'bg-blue-100',
    },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
      {stats.map((stat, index) => (
        <StatCard key={stat.title} {...stat} delay={index * 0.1} />
      ))}
    </div>
  );
};

interface LeaveStatsProps {
  pendingRequests: number;
  approvedThisMonth: number;
  rejectedThisMonth: number;
  employeesOnLeave: number;
}

export const LeaveStats: React.FC<LeaveStatsProps> = ({
  pendingRequests,
  approvedThisMonth,
  rejectedThisMonth,
  employeesOnLeave,
}) => {
  const stats = [
    {
      title: 'Pending Requests',
      value: pendingRequests,
      icon: <AlertCircle className="w-6 h-6 text-amber-600" />,
      color: 'bg-amber-100',
    },
    {
      title: 'Approved This Month',
      value: approvedThisMonth,
      icon: <UserCheck className="w-6 h-6 text-emerald-600" />,
      color: 'bg-emerald-100',
    },
    {
      title: 'Rejected This Month',
      value: rejectedThisMonth,
      icon: <UserX className="w-6 h-6 text-red-600" />,
      color: 'bg-red-100',
    },
    {
      title: 'Currently On Leave',
      value: employeesOnLeave,
      icon: <Calendar className="w-6 h-6 text-primary" />,
      color: 'bg-primary/10',
    },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
      {stats.map((stat, index) => (
        <StatCard key={stat.title} {...stat} delay={index * 0.1} />
      ))}
    </div>
  );
};
