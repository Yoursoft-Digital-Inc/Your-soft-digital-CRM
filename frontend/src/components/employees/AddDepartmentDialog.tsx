import React, { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Building2, DollarSign, Palette, FileText, User } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Employee, Department } from './types';
import { FormAside } from '@/components/forms/FormShell';

const departmentFormSchema = z.object({
  name: z.string().min(2, 'Department name must be at least 2 characters'),
  code: z.string().min(2, 'Code must be at least 2 characters').max(5, 'Code must be at most 5 characters'),
  description: z.string().min(10, 'Description must be at least 10 characters'),
  headId: z.string().optional(),
  budget: z.string().min(1, 'Budget is required'),
  color: z.string().min(1, 'Color is required'),
});

type DepartmentFormValues = z.infer<typeof departmentFormSchema>;

interface AddDepartmentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employees: Employee[];
  onSubmit: (data: DepartmentFormValues) => void | Promise<void>;
  editingDepartment?: Department;
}

const colorOptions = [
  { value: '#8b5cf6', label: 'Teal' },
  { value: '#8B5CF6', label: 'Purple' },
  { value: '#F59E0B', label: 'Amber' },
  { value: '#EC4899', label: 'Pink' },
  { value: '#10B981', label: 'Emerald' },
  { value: '#3B82F6', label: 'Blue' },
  { value: '#EF4444', label: 'Red' },
  { value: '#6366F1', label: 'Indigo' },
  { value: '#FBBF24', label: 'Gold' },
];
const NO_HEAD_VALUE = '__none__';

export const AddDepartmentDialog: React.FC<AddDepartmentDialogProps> = ({
  open,
  onOpenChange,
  employees,
  onSubmit,
  editingDepartment,
}) => {
  const form = useForm<DepartmentFormValues>({
    resolver: zodResolver(departmentFormSchema),
    defaultValues: {
      name: editingDepartment?.name || '',
      code: editingDepartment?.code || '',
      description: editingDepartment?.description || '',
      headId: editingDepartment?.headId || '',
      budget: editingDepartment?.budget?.toString() || '',
      color: editingDepartment?.color || '#8b5cf6',
    },
  });

  useEffect(() => {
    form.reset({
      name: editingDepartment?.name || '',
      code: editingDepartment?.code || '',
      description: editingDepartment?.description || '',
      headId: editingDepartment?.headId || '',
      budget: editingDepartment?.budget?.toString() || '',
      color: editingDepartment?.color || '#8b5cf6',
    });
  }, [editingDepartment, form, open]);

  const handleSubmit = async (data: DepartmentFormValues) => {
    await onSubmit({
      ...data,
      headId: data.headId || undefined,
    });
    form.reset();
    onOpenChange(false);
  };

  const managers = employees.filter(emp => 
    emp.position.toLowerCase().includes('manager') || 
    emp.position.toLowerCase().includes('lead') ||
    emp.position.toLowerCase().includes('head')
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="zf-dialog zf-scope zf-md p-0 overflow-hidden">
        <div className="zf-split">
        <div className="zf-split-main">
        <div className="zf-header">
          <div className="zf-header-icon"><Building2 size={20} /></div>
          <DialogHeader className="zf-header-text">
            <DialogTitle className="zf-header-title">
              {editingDepartment ? 'Edit Department' : 'Create New Department'}
            </DialogTitle>
            <DialogDescription className="zf-header-desc">
              Department details, leadership, and annual budget.
            </DialogDescription>
          </DialogHeader>
        </div>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="zf-body space-y-5">
            <div className="grid grid-cols-3 gap-4">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem className="col-span-2">
                    <FormLabel>Department Name</FormLabel>
                    <FormControl>
                      <div className="relative">
                        <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <Input {...field} className="pl-10" placeholder="Roofing Operations" />
                      </div>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="code"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Code</FormLabel>
                    <FormControl>
                      <Input 
                        {...field} 
                        placeholder="ROOF" 
                        maxLength={5}
                        className="uppercase"
                        onChange={(e) => field.onChange(e.target.value.toUpperCase())}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description</FormLabel>
                  <FormControl>
                    <Textarea 
                      {...field} 
                      placeholder="Manage field crews, site inspections, scheduling, safety, materials, and roofing production."
                      className="resize-none"
                      rows={3}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="headId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Department Head</FormLabel>
                  <Select
                    value={field.value || NO_HEAD_VALUE}
                    onValueChange={(value) => field.onChange(value === NO_HEAD_VALUE ? '' : value)}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <User className="w-4 h-4 text-muted-foreground mr-2" />
                        <SelectValue placeholder="Select operations manager or crew lead" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value={NO_HEAD_VALUE}>No Head Assigned</SelectItem>
                      {managers.map((manager) => (
                        <SelectItem key={manager.id} value={manager.id}>
                          {manager.firstName} {manager.lastName} - {manager.position}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormDescription>
                    Only managers, supervisors, crew leads, and department heads are shown
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="budget"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Annual Budget</FormLabel>
                  <FormControl>
                    <div className="relative">
                      <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input {...field} type="number" className="pl-10" placeholder="1200000" />
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

                        <FormField
              control={form.control}
              name="color"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Department Color</FormLabel>
                  <FormControl>
                    <div className="flex gap-2 flex-wrap">
                      {colorOptions.map((color) => (
                        <button
                          key={color.value}
                          type="button"
                          onClick={() => field.onChange(color.value)}
                          className={`w-10 h-10 rounded-md border-2 transition-all ${
                            field.value === color.value 
                              ? 'border-gray-900 scale-110' 
                              : 'border-transparent hover:scale-105'
                          }`}
                          style={{ backgroundColor: color.value }}
                          title={color.label}
                        />
                      ))}
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="zf-footer">
              <Button 
                type="button" 
                variant="outline" 
                data-zf-secondary
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              <Button 
                type="submit"
                data-zf-primary
              >
                {editingDepartment ? 'Update Department' : 'Create Department'}
              </Button>
            </div>
          </form>
        </Form>
        </div>
        <FormAside
          variant="team"
          title="Build your org"
          caption="Set up departments, leaders, and annual budgets."
        />
        </div>
      </DialogContent>
    </Dialog>
  );
};
