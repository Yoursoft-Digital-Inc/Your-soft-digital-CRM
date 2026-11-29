// src/components/booking/AddBookingDialog.tsx

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
import {
  FormField,
  FormActions,
  FormSecondaryButton,
  FormPrimaryButton,
  FormAside,
} from "@/components/forms/FormShell";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { Calendar as CalendarIcon } from "lucide-react";
import { useState } from "react";

interface AddBookingDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onBookingCreate: (booking: any) => void;
}

export const AddBookingDialog = ({
  isOpen,
  onOpenChange,
  onBookingCreate,
}: AddBookingDialogProps) => {
  const [date, setDate] = useState<Date>();

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const bookingData = {
      id: `booking-${Date.now()}`,
      client: formData.get("client") as string,
      date: date,
      time: formData.get("time") as string,
      notes: formData.get("notes") as string,
    };
    
    onBookingCreate(bookingData);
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
                <CalendarIcon size={20} />
              </div>
              <DialogHeader className="zf-header-text">
                <DialogTitle className="zf-header-title">Add New Booking</DialogTitle>
                <DialogDescription className="zf-header-desc">
                  Fill in the details for the new appointment.
                </DialogDescription>
              </DialogHeader>
            </div>

            <form onSubmit={handleSubmit} className="zf-body space-y-4">
              <FormField label="Client" required>
                <Select name="client" required>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a client" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="DEVBHBOMI AUXILLARY">DEVBHBOMI AUXILLARY</SelectItem>
                    <SelectItem value="Ansh Construction">Ansh Construction</SelectItem>
                    <SelectItem value="Harsh Sharma">Harsh Sharma</SelectItem>
                    <SelectItem value="other-clients" disabled>...other clients</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>

              <div className="zf-grid2">
                <FormField label="Date">
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        data-zf-trigger="date"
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
                </FormField>

                <FormField label="Time" required>
                  <Input id="time" name="time" type="time" required />
                </FormField>
              </div>

              <FormField label="Notes">
                <Textarea
                  id="notes"
                  name="notes"
                  placeholder="Booking details or agenda..."
                />
              </FormField>

              <FormActions>
                <FormSecondaryButton onClick={() => onOpenChange(false)}>
                  Cancel
                </FormSecondaryButton>
                <FormPrimaryButton type="submit">Create Booking</FormPrimaryButton>
              </FormActions>
            </form>
          </div>

          <FormAside
            variant="calendar"
            title="Schedule with confidence"
            caption="Pick a client, date and time — the crew sees it instantly."
          />
        </div>
      </DialogContent>
    </Dialog>
  );
};
