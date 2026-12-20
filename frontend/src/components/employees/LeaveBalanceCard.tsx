import React from 'react';
import { motion } from 'framer-motion';
import { Progress } from '@/components/ui/progress';
import { LeaveBalance } from './types';
import { getLeaveTypeConfig } from './utils';

interface LeaveBalanceCardProps {
  balances: LeaveBalance[];
}

export const LeaveBalanceCard: React.FC<LeaveBalanceCardProps> = ({ balances }) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-card rounded-md border border-[rgba(15,23,42,0.06)] p-6"
    >
      <h3 className="text-lg font-semibold text-foreground mb-6">Leave Balance</h3>
      
      <div className="space-y-5">
        {balances.map((balance) => {
          const config = getLeaveTypeConfig(balance.type);
          // Unpaid Leave has no cap (total 0): no bar, and "No limit" instead of 0 left.
          const usedPercentage = balance.unlimited || !balance.total ? 0 : (balance.used / balance.total) * 100;
          const pendingPercentage = balance.unlimited || !balance.total ? 0 : (balance.pending / balance.total) * 100;

          return (
            <div key={balance.type} className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-lg">{config.icon}</span>
                  <span className="font-medium text-slate-200">{config.label}</span>
                </div>
                <div className="text-right">
                  {balance.unlimited ? (
                    <span className="text-sm font-semibold text-foreground">No limit</span>
                  ) : (
                    <>
                      <span className="text-lg font-bold text-foreground">
                        {balance.available}
                      </span>
                      <span className="text-muted-foreground text-sm"> / {balance.total} days</span>
                    </>
                  )}
                </div>
              </div>
              
              <div className="relative">
                <Progress value={usedPercentage + pendingPercentage} className="h-2" />
                <div 
                  className="absolute top-0 left-0 h-2 bg-amber-400 rounded-full"
                  style={{ 
                    width: `${pendingPercentage}%`,
                    marginLeft: `${usedPercentage}%`
                  }}
                />
              </div>
              
              <div className="flex items-center gap-4 text-xs text-ink-2">
                <div className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-primary" />
                  <span>Used: {balance.used}</span>
                </div>
                {balance.pending > 0 && (
                  <div className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-amber-400" />
                    <span>Pending: {balance.pending}</span>
                  </div>
                )}
                <div className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-gray-200" />
                  <span>Available: {balance.unlimited ? 'No limit' : balance.available}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </motion.div>
  );
};