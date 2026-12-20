import React, { useEffect, useRef, useState } from 'react';
import { useForm, type FieldErrors } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  User,
  Mail,
  Phone,
  Building2,
  Briefcase,
  Calendar,
  MapPin,
  DollarSign,
  Upload,
  Lock,
  Eye,
  EyeOff,
  Globe,
  Loader2
} from 'lucide-react';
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
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import AddressAutocompleteInput from '@/components/address/AddressAutocompleteInput';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import api from '@/lib/axios';
import { API_ORIGIN } from '@/services/api/config';
import { Department, Employee, EmploymentType, EmployeeStatus } from './types';
import { FormAside } from '@/components/forms/FormShell';
import { toast } from 'sonner';
import { getStoredEmployee, updateStoredAccessContext } from '@/features/auth/lib/auth-storage';
import {
  CANADIAN_PHONE_VALIDATION_MESSAGE,
  CANADIAN_POSTAL_CODE_VALIDATION_MESSAGE,
  EMAIL_VALIDATION_MESSAGE,
  PERSON_NAME_VALIDATION_MESSAGE,
  isValidCanadianPhoneNumber,
  isValidCanadianPostalCode,
  isValidEmailAddress,
  isValidPersonName,
} from '@contracts/contact';

const employeeFormSchema = z.object({
  firstName: z.string().trim().min(2, 'First name must be at least 2 characters').refine(isValidPersonName, `First name ${PERSON_NAME_VALIDATION_MESSAGE}`),
  lastName: z.string().trim().min(2, 'Last name must be at least 2 characters').refine(isValidPersonName, `Last name ${PERSON_NAME_VALIDATION_MESSAGE}`),
  email: z.string().trim().refine(isValidEmailAddress, EMAIL_VALIDATION_MESSAGE),
  phone: z.string().trim().refine((value) => !value || isValidCanadianPhoneNumber(value), CANADIAN_PHONE_VALIDATION_MESSAGE),
  position: z.string().min(2, 'Position is required'),
  // Optional: a new company has no departments yet and must still be able to add its first employee.
  departmentId: z.string().optional().default(''),
  employmentType: z.enum(['full-time', 'part-time', 'contract', 'intern']),
  status: z.enum(['active', 'inactive', 'on-leave', 'probation']),
  joinDate: z.string().min(1, 'Join date is required'),
  salary: z.string().min(1, 'Salary is required'),
  street: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  zipCode: z.string().optional().refine((value) => !value || isValidCanadianPostalCode(value), CANADIAN_POSTAL_CODE_VALIDATION_MESSAGE),
  country: z.string().optional(),
  emergencyName: z.string().optional().refine((value) => !value || isValidPersonName(value), `Emergency contact name ${PERSON_NAME_VALIDATION_MESSAGE}`),
  emergencyRelationship: z.string().optional(),
  emergencyPhone: z.string().optional().refine((value) => !value || isValidCanadianPhoneNumber(value), CANADIAN_PHONE_VALIDATION_MESSAGE),
  skills: z.string().optional(),
  portalEmail: z.string().optional().refine(
    (val) => !val || isValidEmailAddress(val),
    { message: EMAIL_VALIDATION_MESSAGE }
  ),
  portalPassword: z.string().optional().refine(
    (val) => !val || val.length >= 8,
    { message: 'Password must be at least 8 characters' }
  ),
});

// My Profile: position, department, hire date and salary are managed by an admin,
// so the employee neither sees nor has to fill them in.
const selfServiceFormSchema = employeeFormSchema.extend({
  position: z.string().optional().default(''),
  departmentId: z.string().optional().default(''),
  joinDate: z.string().optional().default(''),
  salary: z.string().optional().default(''),
});

type EmployeeFormValues = z.infer<typeof employeeFormSchema>;
type EditableEmployee = Employee & { portalEmail?: string };
type EmployeeFormStep = 'basic' | 'employment' | 'address' | 'emergency' | 'portal';

const EMPLOYEE_FORM_STEPS: EmployeeFormStep[] = ['basic', 'employment', 'address', 'emergency', 'portal'];
const EDIT_EMPLOYEE_FORM_STEPS: EmployeeFormStep[] = ['basic', 'employment', 'address', 'emergency'];
const SELF_SERVICE_FORM_STEPS: EmployeeFormStep[] = ['basic', 'address', 'emergency'];

const STEP_FIELDS: Record<EmployeeFormStep, Array<keyof EmployeeFormValues>> = {
  basic: ['firstName', 'lastName', 'email', 'phone'],
  employment: ['position', 'departmentId', 'employmentType', 'status', 'joinDate', 'salary'],
  address: ['street', 'city', 'state', 'zipCode', 'country'],
  emergency: ['emergencyName', 'emergencyRelationship', 'emergencyPhone'],
  portal: ['portalEmail', 'portalPassword'],
};

interface AddEmployeeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  departments: Department[];
  onSubmit: (data: EmployeeFormValues) => boolean | Promise<boolean>;
  editingEmployee?: EditableEmployee;
  onEmployeeUpdated?: (employee: EditableEmployee) => void;
  /** Employee editing their own profile: hides the admin-managed Employment step. */
  selfService?: boolean;
}

export const AddEmployeeDialog: React.FC<AddEmployeeDialogProps> = ({
  open,
  onOpenChange,
  departments,
  onSubmit,
  editingEmployee,
  onEmployeeUpdated,
  selfService = false,
}) => {
  const [showPortalPassword, setShowPortalPassword] = useState(false);
  const [activeStep, setActiveStep] = useState<EmployeeFormStep>('basic');
  const [avatarPreview, setAvatarPreview] = useState(editingEmployee?.avatar || '');
  const [isAvatarUploading, setIsAvatarUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const submitIntentRef = useRef(false);
  const formSteps = selfService
    ? SELF_SERVICE_FORM_STEPS
    : editingEmployee ? EDIT_EMPLOYEE_FORM_STEPS : EMPLOYEE_FORM_STEPS;
  const form = useForm<EmployeeFormValues>({
    resolver: zodResolver(selfService ? selfServiceFormSchema : employeeFormSchema),
    defaultValues: {
      firstName: editingEmployee?.firstName || '',
      lastName: editingEmployee?.lastName || '',
      email: editingEmployee?.email || '',
      phone: editingEmployee?.phone || '',
      position: editingEmployee?.position || '',
      departmentId: editingEmployee?.departmentId || '',
      employmentType: editingEmployee?.employmentType || 'full-time',
      status: editingEmployee?.status || 'active',
      joinDate: editingEmployee?.joinDate
        ? new Date(editingEmployee.joinDate).toISOString().split('T')[0]
        : new Date().toISOString().split('T')[0],
      salary: editingEmployee?.salary?.toString() || '',
      street: editingEmployee?.address?.street || '',
      city: editingEmployee?.address?.city || '',
      state: editingEmployee?.address?.state || '',
      zipCode: editingEmployee?.address?.zipCode || '',
      country: editingEmployee?.address?.country || 'Canada',
      emergencyName: editingEmployee?.emergencyContact?.name || '',
      emergencyRelationship: editingEmployee?.emergencyContact?.relationship || '',
      emergencyPhone: editingEmployee?.emergencyContact?.phone || '',
      skills: editingEmployee?.skills?.join(', ') || '',
      portalEmail: editingEmployee?.portalEmail || '',
      portalPassword: '',
    },
  });

  useEffect(() => {
    form.reset({
      firstName: editingEmployee?.firstName || '',
      lastName: editingEmployee?.lastName || '',
      email: editingEmployee?.email || '',
      phone: editingEmployee?.phone || '',
      position: editingEmployee?.position || '',
      departmentId: editingEmployee?.departmentId || '',
      employmentType: editingEmployee?.employmentType || 'full-time',
      status: editingEmployee?.status || 'active',
      joinDate: editingEmployee?.joinDate
        ? new Date(editingEmployee.joinDate).toISOString().split('T')[0]
        : new Date().toISOString().split('T')[0],
      salary: editingEmployee?.salary?.toString() || '',
      street: editingEmployee?.address?.street || '',
      city: editingEmployee?.address?.city || '',
      state: editingEmployee?.address?.state || '',
      zipCode: editingEmployee?.address?.zipCode || '',
      country: editingEmployee?.address?.country || 'Canada',
      emergencyName: editingEmployee?.emergencyContact?.name || '',
      emergencyRelationship: editingEmployee?.emergencyContact?.relationship || '',
      emergencyPhone: editingEmployee?.emergencyContact?.phone || '',
      skills: editingEmployee?.skills?.join(', ') || '',
      portalEmail: editingEmployee?.portalEmail || '',
      portalPassword: '',
    });
    setActiveStep('basic');
    setAvatarPreview(editingEmployee?.avatar || '');
  }, [editingEmployee, form, open]);

  const handleAvatarUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    if (!editingEmployee) {
      toast.error('Save the employee first before uploading a photo.');
      event.target.value = '';
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      toast.error('Please upload an employee photo smaller than 2MB.');
      event.target.value = '';
      return;
    }

    setIsAvatarUploading(true);

    try {
      const formData = new FormData();
      formData.append('avatar', file);

      const response = await api.post(`/employees/${editingEmployee.id}/avatar`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      const avatarUrl = response.data?.data?.avatarUrl || response.data?.avatarUrl;
      const normalizedAvatarUrl = typeof avatarUrl === 'string' && avatarUrl
        ? `${API_ORIGIN}${avatarUrl}`
        : '';
      const updatedEmployee = response.data?.data?.employee || response.data?.employee;

      if (normalizedAvatarUrl) {
        setAvatarPreview(normalizedAvatarUrl);
      }

      if (updatedEmployee && editingEmployee) {
        const nextEmployee = {
          ...editingEmployee,
          avatar: normalizedAvatarUrl || editingEmployee.avatar,
        };
        onEmployeeUpdated?.(nextEmployee);
      }

      const currentUserRaw = localStorage.getItem('user');
      let currentUser = null;
      try {
        currentUser = currentUserRaw ? JSON.parse(currentUserRaw) : null;
      } catch {
        currentUser = null;
      }

      const currentEmployee = getStoredEmployee();
      if (currentEmployee?.id && editingEmployee?.id && currentEmployee.id === editingEmployee.id) {
        updateStoredAccessContext({
          user: currentUser ? { ...currentUser, avatar: normalizedAvatarUrl || currentUser.avatar || null } : currentUser,
          employee: { ...currentEmployee, avatar: normalizedAvatarUrl || null },
        });
      }

      toast.success('Employee photo uploaded successfully');
    } catch (error: any) {
      const message = error?.response?.data?.message || 'Failed to upload employee photo';
      toast.error(message);
    } finally {
      setIsAvatarUploading(false);
      event.target.value = '';
    }
  };

  const handleSubmit = async (data: EmployeeFormValues) => {
    submitIntentRef.current = false;
    if (!editingEmployee) {
      let hasPortalErrors = false;

      if (!data.portalEmail?.trim() && !data.email?.trim()) {
        form.setError('portalEmail', {
          type: 'manual',
          message: 'Enter a portal email or an email on Basic Info.',
        });
        hasPortalErrors = true;
      }

      if (!data.portalPassword?.trim()) {
        form.setError('portalPassword', {
          type: 'manual',
          message: 'Portal password is required to create a new employee.',
        });
        hasPortalErrors = true;
      }

      if (hasPortalErrors) {
        setActiveStep('portal');
        return;
      }
    }

    const didSave = await onSubmit(data);
    if (!didSave) {
      return;
    }

    form.reset();
    setActiveStep('basic');
    onOpenChange(false);
  };

  const handleInvalidSubmit = (formErrors: FieldErrors<EmployeeFormValues>) => {
    const firstInvalidStep = formSteps.find((step) =>
      STEP_FIELDS[step].some((field) => Boolean(formErrors[field])),
    );

    if (firstInvalidStep) {
      setActiveStep(firstInvalidStep);
    }
  };

  const currentStepIndex = formSteps.indexOf(activeStep);
  const isLastStep = currentStepIndex === formSteps.length - 1;

  const validateStep = async (step: EmployeeFormStep) => form.trigger(STEP_FIELDS[step]);

  const goToStep = async (nextStep: EmployeeFormStep) => {
    if (nextStep === activeStep) {
      return;
    }

    const nextIndex = EMPLOYEE_FORM_STEPS.indexOf(nextStep);
    const currentIndex = EMPLOYEE_FORM_STEPS.indexOf(activeStep);

    if (nextIndex <= currentIndex) {
      setActiveStep(nextStep);
      return;
    }

    const isCurrentStepValid = await validateStep(activeStep);
    if (!isCurrentStepValid) {
      return;
    }

    setActiveStep(nextStep);
  };

  const handleNextStep = async () => {
    const isCurrentStepValid = await validateStep(activeStep);
    if (!isCurrentStepValid || isLastStep) {
      return;
    }

    setActiveStep(formSteps[currentStepIndex + 1]);
  };

  const handlePreviousStep = () => {
    if (currentStepIndex <= 0) {
      return;
    }

    setActiveStep(formSteps[currentStepIndex - 1]);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-employee-dialog
        className="zf-dialog zf-scope zf-lg p-0 overflow-hidden"
      >
        <div className="zf-split">
        <div className="zf-split-main">
        <div className="zf-header">
          <div className="zf-header-icon"><User size={20} /></div>
          <DialogHeader className="zf-header-text">
            <DialogTitle className="zf-header-title">
              {editingEmployee ? 'Edit Employee' : 'Add New Employee'}
            </DialogTitle>
            <DialogDescription className="zf-header-desc">{editingEmployee ? 'Update employee details.' : 'Employee details and crew portal access.'}</DialogDescription>
          </DialogHeader>
        </div>

        <Form {...form}>
          <form
            onSubmit={(event) => {
              if (!submitIntentRef.current) {
                event.preventDefault();
                return;
              }

              if (!isLastStep) {
                event.preventDefault();
                void handleNextStep();
                return;
              }

              void form.handleSubmit(handleSubmit, handleInvalidSubmit)(event);
            }}
            className="space-y-6"
          >
            <div className="zf-body">
            <Tabs value={activeStep} onValueChange={(value) => { void goToStep(value as EmployeeFormStep); }} className="w-full">
              <TabsList className={`grid h-auto w-full grid-cols-2 ${selfService ? 'sm:grid-cols-3' : editingEmployee ? 'sm:grid-cols-4' : 'sm:grid-cols-5'}`}>
                <TabsTrigger value="basic">Basic Info</TabsTrigger>
                {!selfService ? <TabsTrigger value="employment">Employment</TabsTrigger> : null}
                <TabsTrigger value="address">Address</TabsTrigger>
                <TabsTrigger value="emergency">Emergency</TabsTrigger>
                {!editingEmployee ? <TabsTrigger value="portal">Crew Portal</TabsTrigger> : null}
              </TabsList>

              <TabsContent value="basic" className="space-y-4 mt-4">
                {/* Avatar Upload */}
                <div className="flex justify-center">
                  <div className="relative">
                    <Avatar className="w-24 h-24 border-4 border-[rgba(15,23,42,0.06)]">
                      <AvatarImage src={avatarPreview || editingEmployee?.avatar || ''} />
                      <AvatarFallback className="bg-primary/10 text-primary text-2xl">
                        {form.getValues('firstName') || form.getValues('lastName')
                          ? `${(form.getValues('firstName') || '').charAt(0)}${(form.getValues('lastName') || '').charAt(0)}`.toUpperCase()
                          : <User className="w-10 h-10" />}
                      </AvatarFallback>
                    </Avatar>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={handleAvatarUpload}
                    />
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      disabled={!editingEmployee || isAvatarUploading}
                      aria-label="Upload employee photo"
                      onClick={() => fileInputRef.current?.click()}
                      className="absolute -bottom-2 -right-2 h-8 w-8 rounded-full"
                    >
                      {isAvatarUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                    </Button>
                  </div>
                </div>
                <p className="text-center text-xs text-muted-foreground">
                  {editingEmployee ? 'PNG, JPG or WEBP. Maximum 2MB.' : 'Employee photo can be uploaded after the employee record is created.'}
                </p>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="firstName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>First Name</FormLabel>
                        <div className="relative">
                            <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                          <FormControl>
                            <Input {...field} className="pl-10" placeholder="Mike" />
                          </FormControl>
                        </div>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="lastName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Last Name</FormLabel>
                        <FormControl>
                          <Input {...field} placeholder="Thompson" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Email</FormLabel>
                      <div className="relative">
                          <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <FormControl>
                          <Input {...field} className="pl-10" placeholder="mike.foreman@roofingteam.ca" />
                        </FormControl>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="phone"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Phone</FormLabel>
                      <div className="relative">
                          <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <FormControl>
                          <Input {...field} className="pl-10" placeholder="+1 (416) 555-0123" />
                        </FormControl>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="skills"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Skills (comma separated)</FormLabel>
                      <FormControl>
                        <Textarea
                          {...field}
                          placeholder="Roof inspections, shingle installation, flashing repair, ladder safety..."
                          className="resize-none"
                          rows={2}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </TabsContent>

              <TabsContent value="employment" className="space-y-4 mt-4">
                <FormField
                  control={form.control}
                  name="position"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Position</FormLabel>
                      <div className="relative">
                          <Briefcase className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <FormControl>
                          <Input {...field} className="pl-10" placeholder="Roofing Crew Lead" />
                        </FormControl>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="departmentId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Department <span className="text-muted-foreground font-normal">(optional)</span></FormLabel>
                      <Select value={field.value} onValueChange={field.onChange} disabled={departments.length === 0}>
                        <FormControl>
                          <SelectTrigger>
                            <Building2 className="w-4 h-4 text-muted-foreground mr-2" />
                            <SelectValue placeholder="Select department" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {departments.map((dept) => (
                            <SelectItem key={dept.id} value={dept.id}>
                              {dept.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {departments.length === 0 ? (
                        <p className="text-xs text-muted-foreground">No departments yet. You can add this employee now and assign one later from Departments.</p>
                      ) : null}
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="employmentType"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Employment Type</FormLabel>
                        <Select value={field.value} onValueChange={field.onChange}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select type" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="full-time">Full Time</SelectItem>
                            <SelectItem value="part-time">Part Time</SelectItem>
                            <SelectItem value="contract">Contract</SelectItem>
                            <SelectItem value="intern">Intern</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="status"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Status</FormLabel>
                        <Select value={field.value} onValueChange={field.onChange}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select status" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="active">Active</SelectItem>
                            <SelectItem value="probation">Probation</SelectItem>
                            <SelectItem value="on-leave">On Leave</SelectItem>
                            <SelectItem value="inactive">Inactive</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="joinDate"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Join Date</FormLabel>
                        <div className="relative">
                            <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                          <FormControl>
                            <Input {...field} type="date" className="pl-10" />
                          </FormControl>
                        </div>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="salary"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Annual Salary</FormLabel>
                        <div className="relative">
                            <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                          <FormControl>
                            <Input {...field} type="number" className="pl-10" placeholder="75000" />
                          </FormControl>
                        </div>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </TabsContent>

              <TabsContent value="address" className="space-y-4 mt-4">
                <FormField
                  control={form.control}
                  name="street"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Street Address</FormLabel>
                      <FormControl>
                        <AddressAutocompleteInput
                          name={field.name}
                          value={field.value || ''}
                          onValueChange={field.onChange}
                          onBlur={field.onBlur}
                          placeholder="123 Main Street"
                          className="h-10"
                          onSelectAddress={(details) => {
                            form.setValue('street', details.addressLine1 || details.formattedAddress || field.value || '', { shouldDirty: true });
                            form.setValue('city', details.city || '', { shouldDirty: true });
                            form.setValue('state', details.state || '', { shouldDirty: true });
                            form.setValue('zipCode', details.postalCode || '', { shouldDirty: true });
                            form.setValue('country', details.country || form.getValues('country') || 'USA', { shouldDirty: true });
                          }}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="city"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>City</FormLabel>
                        <FormControl>
                          <Input {...field} placeholder="Toronto" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="state"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Province</FormLabel>
                        <FormControl>
                          <Input {...field} placeholder="ON" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="zipCode"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Postal Code</FormLabel>
                        <FormControl>
                          <Input {...field} placeholder="M5V 2T6" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="country"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Country</FormLabel>
                        <FormControl>
                          <Input {...field} placeholder="Canada" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </TabsContent>

              <TabsContent value="emergency" className="space-y-4 mt-4">
                <div className="bg-amber-50 border border-amber-200 rounded-md p-4 mb-4">
                  <p className="text-sm text-amber-800">
                    Emergency contact information is important for workplace safety.
                    Please provide accurate details.
                  </p>
                </div>

                <FormField
                  control={form.control}
                  name="emergencyName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Contact Name</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="Jane Doe" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="emergencyRelationship"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Relationship</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="Spouse, Parent, Sibling..." />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="emergencyPhone"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Phone Number</FormLabel>
                      <div className="relative">
                          <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <FormControl>
                          <Input {...field} className="pl-10" placeholder="+1 (555) 987-6543" />
                        </FormControl>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </TabsContent>

              {!editingEmployee ? (
                <TabsContent value="portal" className="space-y-4 mt-4">
                  <div className="bg-cyan-50 border border-cyan-200 rounded-md p-4 mb-4">
                    <div className="flex items-center gap-2 mb-1">
                      <Globe className="w-4 h-4 text-cyan-700" />
                      <p className="text-sm font-semibold text-cyan-800">Crew Portal Access</p>
                    </div>
                    <p className="text-sm text-cyan-700">
                      Create login credentials for the employee to access the Crew Portal at{' '}
                      <strong>crew.zodo.ca</strong>. New employees need portal credentials at creation time.
                    </p>
                  </div>

                  <FormField
                    control={form.control}
                    name="portalEmail"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Portal Email</FormLabel>
                        <div className="relative">
                            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                          <FormControl>
                            <Input
                              {...field}
                              className="pl-10"
                              placeholder={form.getValues('email') || 'name@yourcompany.com'}
                              onChange={(e) => {
                                const val = e.target.value;
                                form.clearErrors('portalEmail');
                                field.onChange(val);
                              }}
                            />
                          </FormControl>
                        </div>
                        <p className="text-xs text-muted-foreground">Leave empty to use the Basic Info email.</p>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="portalPassword"
                    render={({ field }) => (
                        <FormItem>
                          <FormLabel>Portal Password</FormLabel>
                          <div className="relative">
                              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                            <FormControl>
                              <Input
                                {...field}
                                type={showPortalPassword ? 'text' : 'password'}
                                className="pl-10 pr-10"
                                placeholder="Min 8 characters"
                                onChange={(e) => {
                                  form.clearErrors('portalPassword');
                                  field.onChange(e.target.value);
                                }}
                              />
                            </FormControl>
                              <button
                                type="button"
                                aria-label={showPortalPassword ? 'Hide portal password' : 'Show portal password'}
                                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                                onClick={() => setShowPortalPassword((current) => !current)}
                              >
                                {showPortalPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                              </button>
                          </div>
                          <p className="text-xs text-muted-foreground">Min 8 chars, must include uppercase, lowercase, number, and special character (!@#$%...)</p>
                          <FormMessage />
                        </FormItem>
                    )}
                  />

                  <div className="bg-blue-50 border border-blue-200 rounded-md p-4">
                    <p className="text-xs text-blue-700">
                      The employee will use these credentials to log into the Crew Portal to view assigned jobs,
                      track time, submit checklists, and more.
                    </p>
                  </div>
                </TabsContent>
              ) : null}
            </Tabs>
            </div>

            <div className="zf-footer">
              <Button
                type="button"
                variant="outline"
                data-zf-secondary
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              {currentStepIndex > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  data-zf-secondary
                  onClick={handlePreviousStep}
                >
                  Previous
                </Button>
              )}
              {isLastStep ? (
                <Button
                  type="submit"
                  data-zf-primary
                  onClick={() => {
                    submitIntentRef.current = true;
                  }}
                >
                  {editingEmployee ? 'Update Employee' : 'Add Employee'}
                </Button>
              ) : (
                <Button
                  type="button"
                  data-zf-primary
                  onClick={() => { void handleNextStep(); }}
                >
                  Next
                </Button>
              )}
            </div>
          </form>
        </Form>
        </div>
        <FormAside
          variant="team"
          title="Grow your crew"
          caption="Add employees, departments, and Crew Portal access."
        />
        </div>
      </DialogContent>
    </Dialog>
  );
};
