// src/components/expenses/AddExpenseDialog.tsx

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { 
  Select, 
  SelectContent, 
  SelectItem, 
  SelectTrigger, 
  SelectValue 
} from "@/components/ui/select";
import { 
  Popover, 
  PopoverContent, 
  PopoverTrigger 
} from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { Calendar as CalendarIcon, Wallet } from "lucide-react";
import { FormIllustration } from "@/components/forms/FormIllustration";
import { useState } from "react";

interface AddExpenseDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onExpenseCreate: (expense: any) => void;
}

export const AddExpenseDialog = ({
  isOpen,
  onOpenChange,
  onExpenseCreate,
}: AddExpenseDialogProps) => {
  const [date, setDate] = useState<Date>();

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const expenseData = {
      id: `exp-${Date.now()}`,
      item: formData.get("item") as string,
      category: formData.get("category") as string,
      amount: parseFloat(formData.get("amount") as string),
      date: date ? format(date, "yyyy-MM-dd") : format(new Date(), "yyyy-MM-dd"),
      vendor: formData.get("vendor") as string,
    };
    
    onExpenseCreate(expenseData);
    onOpenChange(false);
    setDate(undefined);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="zf-dialog zf-scope zf-md p-0 overflow-hidden">
        <div className="zf-split">
          <div className="zf-split-main">
        <div className="zf-header">
          <div className="zf-header-icon">
            <Wallet size={20} />
          </div>
          <DialogHeader className="zf-header-text">
            <DialogTitle className="zf-header-title">Add New Expense</DialogTitle>
            <DialogDescription className="zf-header-desc">
              Log a new business expense.
            </DialogDescription>
          </DialogHeader>
        </div>
        <form onSubmit={handleSubmit} className="zf-body space-y-4">
          <div className="space-y-2">
            <Label htmlFor="item" className="zf-label-row">
              Item/Service
            </Label>
            <Input
              id="item"
              name="item"
              placeholder="e.g. Software Subscription"
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="amount" className="zf-label-row">
              Amount ($)
            </Label>
            <Input
              id="amount"
              name="amount"
              type="number"
              step="0.01"
              placeholder="e.g. 99.00"
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="category" className="zf-label-row">
              Category
            </Label>
            <Select name="category" defaultValue="software" required>
                <SelectTrigger>
                  <SelectValue placeholder="Select a category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="software">Software</SelectItem>
                  <SelectItem value="marketing">Marketing</SelectItem>
                  <SelectItem value="office">Office Supplies</SelectItem>
                  <SelectItem value="travel">Travel</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>

          <div className="space-y-2">
            <Label htmlFor="date" className="zf-label-row">
              Date
            </Label>
            <Popover>
              <PopoverTrigger asChild>
                  <Button
                    variant={"outline"}
                    className={cn(
                      "w-full justify-start text-left font-normal",
                      !date && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {date ? format(date, "PPP") : <span>Pick a date</span>}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0">
                  <Calendar
                    mode="single"
                    selected={date}
                    onSelect={setDate}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
          </div>

          <div className="space-y-2">
            <Label htmlFor="vendor" className="zf-label-row">
              Vendor
            </Label>
            <Input
              id="vendor"
              name="vendor"
              placeholder="e.g. Hostinger"
            />
          </div>
          <DialogFooter className="zf-footer">
            <Button type="button" variant="outline" className="zf-btn zf-btn-secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" className="zf-btn zf-btn-primary">Log Expense</Button>
          </DialogFooter>
        </form>
          </div>
          <aside className="zf-illus-panel">
            <FormIllustration variant="payment" size={210} />
            <div className="zf-illus-caption">
              <strong>Track every dollar</strong>
              <span>Keep expenses logged and margins clear.</span>
            </div>
          </aside>
        </div>
      </DialogContent>
    </Dialog>
  );
};