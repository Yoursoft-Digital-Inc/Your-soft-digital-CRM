// src/pages/AddClient.tsx
import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
// import { Sidebar } from "@/components/Sidebar"; // Removed: global sidebar in App.tsx
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/use-toast";
import FieldErrorMessage from "@/components/forms/FieldErrorMessage";
import { FormSection } from "@/components/ui/form-section";
import TplIcon from "@/components/planora/tpl/Icon";
import { Card, Chip, PageHead } from "@/components/planora/tpl/ui";
import { TplPage } from "./Leads/tpl-kit";
import { houseFor } from "./dashboard/Roofing";
import "./add-client-planora.css";
import {
  Bell,
  Loader2,
  Save,
  X,
  Upload,
  Image as ImageIcon,
  ArrowLeft,
  Users,
  Building2,
  MapPin,
  CreditCard,
  Tag,
  FileText,
  User,
  Phone,
  Mail,
  Globe,
  Hash,
  DollarSign,
  Calendar,
  ChevronRight,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Home,
  Wrench,
  Shield,
} from "lucide-react";
import { cn } from "@/lib/utils";
import AddressAutocompleteInput from "@/components/address/AddressAutocompleteInput";
import { normalizeProvinceName } from "@/lib/address-utils";
import { getClientById, createClient, updateClient } from "@/services/clientService";
import { getEmployees } from "@/features/users";
import { useIsMobile } from "@/hooks/useIsMobile";
import {
  getCanadianPhoneError,
  getCanadianPostalCodeError,
  getEmailAddressError,
  getPersonNameError,
  isValidPersonName,
  normalizeCanadianPostalCode,
  normalizeEmailAddress,
  normalizeWhitespace,
} from "@contracts/contact";

// ============================================
// CANADIAN DATA
// ============================================

const provincesOfCanada = [
  "Alberta",
  "British Columbia",
  "Manitoba",
  "New Brunswick",
  "Newfoundland and Labrador",
  "Northwest Territories",
  "Nova Scotia",
  "Nunavut",
  "Ontario",
  "Prince Edward Island",
  "Quebec",
  "Saskatchewan",
  "Yukon",
];

const leadSources = [
  "Website",
  "Referral",
  "Cold Call",
  "Advertisement",
  "Partner",
  "Social Media",
  "Trade Show",
  "Other",
];

const businessTypes = [
  "Corporation",
  "Sole Proprietorship",
  "Partnership",
  "Co-operative",
  "Non-Profit",
];

// ============================================
// TYPES
// ============================================

interface FormData {
  profileImage: string;
  clientName: string;
  clientType: string;
  primaryEmail: string;
  phone: string;
  status: string;
  assignedOwner: string;
  billingAddressLine1: string;
  billingAddressLine2: string;
  city: string;
  state: string;
  country: string;
  pincode: string;
  gstNumber: string;
  pstNumber: string;
  companyRegistrationNo: string;
  businessType: string;
  taxCategory: string;
  primaryContactName: string;
  primaryContactDesignation: string;
  primaryContactPhone: string;
  creditLimit: number;
  paymentTermsDays: number;
  currency: string;
  priceTier: string;
  leadSource: string;
  clientCategory: string;
  tags: string;
  notes: string;
  // Roofing-specific
  propertyType: string;
  numberOfStories: string;
  serviceType: string;
  preferredContactMethod: string;
  bestTimeToContact: string;
  currentRoofMaterial: string;
  roofAge: string;
  insuranceCompanyName: string;
  isInsuranceClaim: string;
  isHomeowner: string;
  isHOA: string;
  hoaRestrictions: string;
  secondaryPhone: string;
  spouseCoOwnerName: string;
}

type FormErrors = Partial<Record<keyof FormData, string>>;

// ============================================
// INITIAL STATE
// ============================================

const initialFormState: FormData = {
  profileImage: "",
  clientName: "",
  clientType: "Business",
  primaryEmail: "",
  phone: "",
  status: "Active",
  assignedOwner: "",
  billingAddressLine1: "",
  billingAddressLine2: "",
  city: "",
  state: "",
  country: "Canada",
  pincode: "",
  gstNumber: "",
  pstNumber: "",
  companyRegistrationNo: "",
  businessType: "",
  taxCategory: "Standard",
  primaryContactName: "",
  primaryContactDesignation: "",
  primaryContactPhone: "",
  creditLimit: 0,
  paymentTermsDays: 0,
  currency: "CAD",
  priceTier: "Standard",
  leadSource: "",
  clientCategory: "Regular",
  tags: "",
  notes: "",
  // Roofing-specific
  propertyType: "",
  numberOfStories: "",
  serviceType: "",
  preferredContactMethod: "",
  bestTimeToContact: "",
  currentRoofMaterial: "",
  roofAge: "",
  insuranceCompanyName: "",
  isInsuranceClaim: "",
  isHomeowner: "",
  isHOA: "",
  hoaRestrictions: "",
  secondaryPhone: "",
  spouseCoOwnerName: "",
};

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const toUiClientType = (clientType?: string | null): string =>
  clientType?.toUpperCase() === "INDIVIDUAL" ? "Individual" : "Business";

const toApiClientType = (clientType: string): "BUSINESS" | "INDIVIDUAL" =>
  clientType.toLowerCase() === "individual" ? "INDIVIDUAL" : "BUSINESS";

const toUiStatus = (status?: string | null): string =>
  status?.toUpperCase() === "INACTIVE" ? "Inactive" : "Active";

const toApiStatus = (status: string): "ACTIVE" | "INACTIVE" =>
  status.toLowerCase() === "inactive" ? "INACTIVE" : "ACTIVE";

const normalizeTags = (tags: unknown): string => {
  if (Array.isArray(tags)) {
    return tags.join(", ");
  }

  return typeof tags === "string" ? tags : "";
};

const splitTags = (tags: string): string[] =>
  tags
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);

const isUuid = (value: string): boolean => UUID_REGEX.test(value.trim());

const mapApiClientToFormData = (data: any): FormData => {
  const paymentTermsDays = Number.parseInt(
    String(data.paymentTerms || "").replace(/[^0-9]/g, ""),
    10
  );

  return {
    profileImage: data.clientLogo || data.profileImage || "",
    clientName: data.clientName || "",
    clientType: toUiClientType(data.clientType),
    primaryEmail: data.primaryEmail || "",
    phone: data.primaryPhone || data.phone || "",
    status: toUiStatus(data.status),
    assignedOwner:
      typeof data.assignedOwner === "string"
        ? data.assignedOwner
        : `${data.assignedOwner?.firstName || ""} ${data.assignedOwner?.lastName || ""
          }`.trim(),
    billingAddressLine1: data.streetAddress || data.billingAddressLine1 || "",
    billingAddressLine2: data.suite || data.billingAddressLine2 || "",
    city: data.city || "",
    state: data.province || data.state || "",
    country: data.country || "Canada",
    pincode: data.postalCode || data.pincode || "",
    gstNumber: data.gstHstNumber || data.gstNumber || "",
    pstNumber: data.pstQstNumber || data.pstNumber || "",
    companyRegistrationNo:
      data.corpRegistrationNumber || data.companyRegistrationNo || "",
    businessType: data.businessStructure || data.businessType || "",
    taxCategory: data.taxCategory || "Standard",
    primaryContactName: data.contactName || data.primaryContactName || "",
    primaryContactDesignation:
      data.position || data.primaryContactDesignation || "",
    primaryContactPhone: data.directPhone || data.primaryContactPhone || "",
    creditLimit: Number(data.creditLimit || 0),
    paymentTermsDays: Number.isFinite(paymentTermsDays) ? paymentTermsDays : 0,
    currency: data.currency || "CAD",
    priceTier: data.priceTier || "Standard",
    leadSource: data.leadSource || "",
    clientCategory: data.clientCategory || "Regular",
    tags: normalizeTags(data.tags),
    notes: data.internalNotes || data.notes || "",
    // Roofing-specific
    propertyType: data.propertyType || "",
    numberOfStories: data.numberOfStories || "",
    serviceType: data.serviceType || "",
    preferredContactMethod: data.preferredContactMethod || "",
    bestTimeToContact: data.bestTimeToContact || "",
    currentRoofMaterial: data.currentRoofMaterial || "",
    roofAge: data.roofAge || "",
    insuranceCompanyName: data.insuranceCompanyName || "",
    isInsuranceClaim: data.isInsuranceClaim || "",
    isHomeowner: data.isHomeowner || "",
    isHOA: data.isHOA || "",
    hoaRestrictions: data.hoaRestrictions || "",
    secondaryPhone: data.secondaryPhone || "",
    spouseCoOwnerName: data.spouseCoOwnerName || "",
  };
};

const mapFormDataToApiPayload = (data: FormData) => {
  const ownerValue = data.assignedOwner.trim();
  const ownerPayload =
    ownerValue === ""
      ? { assignedOwner: null }
      : isUuid(ownerValue)
        ? { assignedOwner: ownerValue }
        : {};

  const logoValue = data.profileImage.trim();
  const logoPayload =
    logoValue === ""
      ? { clientLogo: null }
      : /^https?:\/\//i.test(logoValue)
        ? { clientLogo: logoValue }
        : {};

  return {
    ...logoPayload,
    clientName:
      data.clientType === "Individual"
        ? normalizeWhitespace(data.clientName)
        : data.clientName.trim(),
    clientType: toApiClientType(data.clientType),
    primaryEmail: normalizeEmailAddress(data.primaryEmail),
    primaryPhone: data.phone.trim(),
    status: toApiStatus(data.status),
    ...ownerPayload,
    gstHstNumber: data.gstNumber || null,
    pstQstNumber: data.pstNumber || null,
    businessStructure: data.businessType || null,
    corpRegistrationNumber: data.companyRegistrationNo || null,
    streetAddress: data.billingAddressLine1.trim() || null,
    suite: data.billingAddressLine2.trim() || null,
    city: data.city.trim() || null,
    province: data.state.trim() || null,
    postalCode: data.pincode.trim() ? normalizeCanadianPostalCode(data.pincode) : null,
    country: data.country || null,
    internalNotes: data.notes.trim() || null,
    contactName: normalizeWhitespace(data.primaryContactName) || null,
    position: data.primaryContactDesignation.trim() || null,
    directPhone: data.primaryContactPhone.trim() || null,
    creditLimit: Number.isFinite(data.creditLimit) ? data.creditLimit : 0,
    paymentTerms:
      data.paymentTermsDays > 0 ? `${data.paymentTermsDays} days` : null,
    currency: data.currency || "CAD",
    leadSource: data.leadSource || null,
    clientCategory: data.clientCategory || null,
    tags: splitTags(data.tags),
    // Roofing-specific
    propertyType: data.propertyType || null,
    numberOfStories: data.numberOfStories || null,
    serviceType: data.serviceType || null,
    preferredContactMethod: data.preferredContactMethod || null,
    bestTimeToContact: data.bestTimeToContact || null,
    currentRoofMaterial: data.currentRoofMaterial || null,
    roofAge: data.roofAge || null,
    insuranceCompanyName: data.insuranceCompanyName || null,
    isInsuranceClaim: data.isInsuranceClaim || null,
    isHomeowner: data.isHomeowner || null,
    isHOA: data.isHOA || null,
    hoaRestrictions: data.hoaRestrictions.trim() || null,
    secondaryPhone: data.secondaryPhone.trim() || null,
    spouseCoOwnerName: normalizeWhitespace(data.spouseCoOwnerName) || null,
  };
};

const validateClientForm = (data: FormData): FormErrors => {
  const errors: FormErrors = {};
  const clientName = normalizeWhitespace(data.clientName);

  if (!clientName) {
    errors.clientName = "Client / Company name is required.";
  } else if (data.clientType === "Individual" && !isValidPersonName(clientName)) {
    errors.clientName =
      "Client name can only contain letters, spaces, apostrophes, periods, and hyphens.";
  }

  const primaryEmailError = getEmailAddressError(data.primaryEmail, "Primary email", {
    required: true,
  });
  if (primaryEmailError) {
    errors.primaryEmail = primaryEmailError;
  }

  const primaryPhoneError = getCanadianPhoneError(data.phone, "Primary phone", {
    required: true,
  });
  if (primaryPhoneError) {
    errors.phone = primaryPhoneError;
  }

  const postalCodeError = getCanadianPostalCodeError(data.pincode, "Postal code");
  if (postalCodeError) {
    errors.pincode = postalCodeError;
  }

  const contactNameError = getPersonNameError(
    data.primaryContactName,
    "Contact name",
  );
  if (contactNameError) {
    errors.primaryContactName = contactNameError;
  }

  const contactPhoneError = getCanadianPhoneError(
    data.primaryContactPhone,
    "Direct phone",
  );
  if (contactPhoneError) {
    errors.primaryContactPhone = contactPhoneError;
  }

  const secondaryPhoneError = getCanadianPhoneError(
    data.secondaryPhone,
    "Secondary phone",
  );
  if (secondaryPhoneError) {
    errors.secondaryPhone = secondaryPhoneError;
  }

  const spouseNameError = getPersonNameError(
    data.spouseCoOwnerName,
    "Spouse / co-owner name",
  );
  if (spouseNameError) {
    errors.spouseCoOwnerName = spouseNameError;
  }

  return errors;
};

// ============================================
// STYLED COMPONENTS
// ============================================

// Planora template card holding one FormSection
const StyledCard = ({
  children,
  className,
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) => (
  <Card className={cn("cad-card", className)} d={Math.round(delay * 600)}>
    {children}
  </Card>
);

// Styled Input with theme
const StyledInput = ({
  label,
  required,
  icon: Icon,
  error,
  onClearError,
  ...props
}: {
  label: string;
  required?: boolean;
  icon?: React.ElementType;
  error?: string;
  onClearError?: () => void;
} & React.InputHTMLAttributes<HTMLInputElement>) => (
  <div className="space-y-2">
    <Label className="zf-label-row">
      {Icon && <Icon size={14} />}
      {label}
      {required && <span className="zf-req ml-1">*</span>}
    </Label>
    <Input
      {...props}
      className={cn(
        "h-11 rounded-md border-[rgba(15,23,42,0.06)] focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all",
        error && "border-red-500 focus:border-red-500 focus:ring-red-500/20",
        props.className
      )}
      aria-invalid={Boolean(error)}
    />
    {error ? <FieldErrorMessage message={error} onDismiss={onClearError} /> : null}
  </div>
);

// Styled Select with theme
const StyledSelect = ({
  label,
  required,
  value,
  onValueChange,
  placeholder,
  options,
  error,
  onClearError,
}: {
  label: string;
  required?: boolean;
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  options: { value: string; label: string }[];
  error?: string;
  onClearError?: () => void;
}) => (
  <div className="space-y-2">
    <Label className="zf-label-row">
      {label}
      {required && <span className="zf-req ml-1">*</span>}
    </Label>
    <Select value={value} onValueChange={onValueChange}>
      <SelectTrigger className={cn(
        "h-11 rounded-md border-[rgba(15,23,42,0.06)] focus:border-primary focus:ring-2 focus:ring-primary/20",
        error && "border-red-500 focus:border-red-500 focus:ring-red-500/20"
      )}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent className="rounded-md border-[rgba(15,23,42,0.06)]">
        {options.map((option) => (
          <SelectItem
            key={option.value}
            value={option.value}
            className="rounded-md focus:bg-primary/10 focus:text-primary"
          >
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
    {error ? <FieldErrorMessage message={error} onDismiss={onClearError} /> : null}
  </div>
);

// ============================================
// MAIN COMPONENT
// ============================================

const AddClientPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { isMobile } = useIsMobile();

  const isEditMode = Boolean(id);

  // State

  const [isLoading, setIsLoading] = useState(false);
  const [isFetching, setIsFetching] = useState(false);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [formData, setFormData] = useState<FormData>(initialFormState);
  const [formErrors, setFormErrors] = useState<FormErrors>({});
  const [activeSection, setActiveSection] = useState<string>("basic");
  const [employeeOptions, setEmployeeOptions] = useState<{ value: string; label: string }[]>([]);

  // Fetch employees for the Assigned Owner dropdown
  useEffect(() => {
    const fetchEmployeeList = async () => {
      try {
        const data = (await getEmployees()) as any[] || [];
        const options = data.map((e: any) => ({
          value: e.id,
          label: `${e.user?.firstName || ''} ${e.user?.lastName || ''}`.trim() || e.id,
        }));
        setEmployeeOptions(options);
      } catch (error) {
        console.error('Failed to fetch employees for dropdown:', error);
      }
    };
    fetchEmployeeList();
  }, []);

  // Fetch client data if editing
  useEffect(() => {
    if (isEditMode && id) {
      fetchClientData(id);
    }
  }, [id, isEditMode]);

  const fetchClientData = async (clientId: string) => {
    setIsFetching(true);
    try {
      const data = await getClientById(clientId) as any;

      if (data) {
        setFormData(mapApiClientToFormData(data));
      }

      if (data?.clientLogo || data?.profileImage) {
        setPreviewImage(data.clientLogo || data.profileImage);
      }
    } catch (error: any) {
      console.error("Error fetching client:", error);
      toast({
        title: "Error",
        description: error.response?.data?.message || "Could not fetch client data.",
        variant: "destructive",
      });
      navigate("/client-list");
    } finally {
      setIsFetching(false);
    }
  };

  // Handlers
  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { id, value } = e.target;
    setFormData((prev) => ({ ...prev, [id]: value }));
    setFormErrors((prev) => {
      if (!prev[id as keyof FormData]) {
        return prev;
      }

      const next = { ...prev };
      delete next[id as keyof FormData];
      return next;
    });
  };

  const handleNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { id, value } = e.target;
    setFormData((prev) => ({ ...prev, [id]: Number(value) }));
    setFormErrors((prev) => {
      if (!prev[id as keyof FormData]) {
        return prev;
      }

      const next = { ...prev };
      delete next[id as keyof FormData];
      return next;
    });
  };

  const handleSelectChange = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    setFormErrors((prev) => {
      const next = { ...prev };
      delete next[field as keyof FormData];
      if (field === "clientType") {
        delete next.clientName;
      }
      return next;
    });
  };

  const clearFormError = (field: keyof FormData) => {
    setFormErrors((prev) => {
      if (!prev[field]) {
        return prev;
      }

      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 10 * 1024) {
        toast({
          title: "File too large",
          description: "Please select a client photo under 10KB.",
          variant: "destructive",
        });
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64String = reader.result as string;
        setPreviewImage(base64String);
        setFormData((prev) => ({ ...prev, profileImage: base64String }));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleRemoveImage = () => {
    setPreviewImage(null);
    setFormData((prev) => ({ ...prev, profileImage: "" }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErrors = validateClientForm(formData);
    setFormErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      toast({
        title: "Validation error",
        description: "Please fix the highlighted client details and try again.",
        variant: "destructive",
      });
      return;
    }

    setIsLoading(true);

    try {
      const url = isEditMode ? `/clients/${id}` : "/clients";
      const payload = mapFormDataToApiPayload(formData);

      if (isEditMode) {
        await updateClient(id!, payload);
      } else {
        await createClient(payload);
      }

      toast({
        title: "Success!",
        description: isEditMode
          ? "Client updated successfully."
          : "Client created successfully.",
      });
      navigate("/client-list");
    } catch (error: any) {
      console.error("API Error:", error);
      toast({
        title: "Error",
        description: error.response?.data?.message || "Failed to save. Check required fields.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const saveLabel = isEditMode ? "Update Client" : "Save Client";

  // Loading State
  if (isFetching) {
    return (
      <TplPage root="lp-page cad-page" testId="add-client-page">
        <Card className="cad-loading">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p>Loading client data...</p>
        </Card>
      </TplPage>
    );
  }

  return (
    <TplPage root="lp-page cad-page" testId="add-client-page">
      <div>
        <button type="button" className="link-btn" onClick={() => navigate("/client-list")}>
          <TplIcon name="arrowLeft" size={14} /> Clients
        </button>
      </div>

      <PageHead
        eyebrow="Client Management"
        title={isEditMode ? "Edit Client" : "Add New Client"}
        sub={isEditMode
          ? `Update ${formData.clientName || "this client"}'s record. Changes sync across estimates, invoices and roofing jobs.`
          : "Register a homeowner or business client with their property and roof details."}
      >
        {isEditMode ? (
          <Chip tone={formData.status === "Active" ? "green" : formData.status === "Inactive" ? "red" : "amber"} dot>
            {formData.status}
          </Chip>
        ) : null}
        <button type="button" className="btn outline cad-hide-sm" onClick={() => navigate("/client-list")}>
          <TplIcon name="close" size={16} /> Cancel
        </button>
        <button type="submit" form="client-form" className="btn accent cad-hide-sm" disabled={isLoading}>
          {isLoading ? <Loader2 size={16} className="animate-spin" /> : <TplIcon name="check" size={16} stroke={2.4} />}
          {saveLabel}
        </button>
      </PageHead>

          <form id="client-form" onSubmit={handleSubmit} className="cad-form">
            <div className="cad-grid">
              {/* ============================================ */}
              {/* LEFT COLUMN */}
              {/* ============================================ */}
              <div className="cad-col">
                {/* Basic Information */}
                <StyledCard delay={0.1}>
                  <FormSection title="Basic Information" hint="Client's primary details" columns={1}>
                  <div className="space-y-4 md:space-y-6">
                    {/* Photo Upload */}
                    <div className="flex items-center gap-6">
                      <div className="relative group">
                        <motion.div
                          whileHover={{ scale: 1.05 }}
                          className={cn(
                            "w-24 h-24 rounded-md border-2 border-dashed flex items-center justify-center overflow-hidden bg-soft transition-all cursor-pointer",
                            previewImage
                              ? "border-primary"
                              : "border-[rgba(15,23,42,0.06)] hover:border-primary/50"
                          )}
                        >
                          {previewImage ? (
                            <img
                              src={previewImage}
                              alt="Preview"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <ImageIcon className="text-ink-2 w-8 h-8" />
                          )}
                        </motion.div>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleImageChange}
                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                        />
                        <div className="absolute -bottom-2 -right-2 w-8 h-8 bg-primary text-primary-foreground rounded-lg flex items-center justify-center pointer-events-none">
                          <Upload size={14} />
                        </div>
                      </div>
                      <div>
                        <h3 className="font-semibold text-foreground">
                          Client Logo / Photo
                        </h3>
                        <p className="text-sm text-ink-2 mt-1">
                          Supports JPG, PNG (Max 10KB)
                        </p>
                        {previewImage && (
                          <button
                            type="button"
                            onClick={handleRemoveImage}
                            className="text-sm text-red-500 hover:text-red-600 mt-2 font-medium"
                          >
                            Remove Image
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Form Fields */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      <StyledInput
                        label="Client / Company Name"
                        required
                        id="clientName"
                        placeholder="e.g. Maple Leaf Tech"
                        value={formData.clientName}
                        onChange={handleInputChange}
                        icon={Building2}
                        error={formErrors.clientName}
                        onClearError={() => clearFormError("clientName")}
                      />

                      <StyledSelect
                        label="Client Type"
                        value={formData.clientType}
                        onValueChange={(val) =>
                          handleSelectChange("clientType", val)
                        }
                        options={[
                          { value: "Business", label: "Business" },
                          { value: "Individual", label: "Individual" },
                        ]}
                      />

                      <StyledInput
                        label="Primary Email"
                        required
                        id="primaryEmail"
                        type="email"
                        placeholder="contact@domain.ca"
                        value={formData.primaryEmail}
                        onChange={handleInputChange}
                        icon={Mail}
                        error={formErrors.primaryEmail}
                        onClearError={() => clearFormError("primaryEmail")}
                      />

                      <StyledInput
                        label="Primary Phone"
                        required
                        id="phone"
                        placeholder="e.g. +1 (416) 555-0199"
                        value={formData.phone}
                        onChange={handleInputChange}
                        icon={Phone}
                        error={formErrors.phone}
                        onClearError={() => clearFormError("phone")}
                      />

                      <StyledSelect
                        label="Status"
                        value={formData.status}
                        onValueChange={(val) =>
                          handleSelectChange("status", val)
                        }
                        options={[
                          { value: "Active", label: "Active" },
                          { value: "Inactive", label: "Inactive" },
                          // No "Pending": clients are only Active or Inactive on the server,
                          // so Pending was silently saved as Active.
                        ]}
                      />

                      <StyledSelect
                        label="Assigned Owner"
                        value={formData.assignedOwner}
                        onValueChange={(val) =>
                          handleSelectChange("assignedOwner", val)
                        }
                        placeholder="Select an employee"
                        options={employeeOptions}
                      />
                    </div>
                  </div>
                </FormSection>
                </StyledCard>

                {/* Business & Tax Details */}
                <StyledCard delay={0.2}>
                  <FormSection title="Business & Tax Details" hint="Canadian business registration" columns={1}>
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      <StyledInput
                        label="GST/HST Number"
                        id="gstNumber"
                        placeholder="e.g. 12345 6789 RT0001"
                        value={formData.gstNumber}
                        onChange={handleInputChange}
                        icon={Hash}
                      />

                      <StyledInput
                        label="PST/QST Number"
                        id="pstNumber"
                        placeholder="If applicable"
                        value={formData.pstNumber}
                        onChange={handleInputChange}
                        icon={Hash}
                      />

                      <StyledSelect
                        label="Business Structure"
                        value={formData.businessType}
                        onValueChange={(val) =>
                          handleSelectChange("businessType", val)
                        }
                        placeholder="Select Type"
                        options={businessTypes.map((type) => ({
                          value: type,
                          label: type,
                        }))}
                      />

                      <StyledInput
                        label="Corp Registration No."
                        id="companyRegistrationNo"
                        placeholder="e.g. 123456-7"
                        value={formData.companyRegistrationNo}
                        onChange={handleInputChange}
                        icon={Hash}
                      />
                    </div>
                  </div>
                </FormSection>
                </StyledCard>

                {/* Billing Address */}
                <StyledCard delay={0.3}>
                  <FormSection title="Billing Address" hint="Canadian address details" columns={1}>
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      <div className="md:col-span-2 space-y-3">
                        <div className="space-y-2">
                          <Label className="zf-label-row">
                            Street Address
                          </Label>
                          <AddressAutocompleteInput
                            id="billingAddressLine1"
                            placeholder="e.g. 123 King St W"
                            value={formData.billingAddressLine1}
                            onValueChange={(value) =>
                              setFormData((prev) => ({ ...prev, billingAddressLine1: value }))
                            }
                            onSelectAddress={(details) =>
                              {
                                setFormData((prev) => ({
                                  ...prev,
                                  billingAddressLine1: details.addressLine1 || details.formattedAddress || prev.billingAddressLine1,
                                  city: details.city || prev.city,
                                  state: normalizeProvinceName(details.state) || prev.state,
                                  pincode: details.postalCode || prev.pincode,
                                  country: details.country || prev.country,
                                }));
                                setFormErrors((prev) => {
                                  const next = { ...prev };
                                  delete next.pincode;
                                  return next;
                                });
                              }
                            }
                            className="h-11 rounded-md border-[rgba(15,23,42,0.06)] focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
                            iconClassName="text-ink-2"
                          />
                        </div>
                        <Input
                          id="billingAddressLine2"
                          placeholder="Suite 100 (Optional)"
                          value={formData.billingAddressLine2}
                          onChange={handleInputChange}
                          className="h-11 rounded-md border-[rgba(15,23,42,0.06)] focus:border-primary focus:ring-2 focus:ring-primary/20"
                        />
                      </div>

                      <StyledInput
                        label="City"
                        id="city"
                        placeholder="e.g. Toronto"
                        value={formData.city}
                        onChange={handleInputChange}
                      />

                      <StyledSelect
                        label="Province / Territory"
                        value={formData.state}
                        onValueChange={(val) =>
                          handleSelectChange("state", val)
                        }
                        placeholder="Select Province"
                        options={provincesOfCanada.map((p) => ({
                          value: p,
                          label: p,
                        }))}
                      />

                      <StyledInput
                        label="Postal Code"
                        id="pincode"
                        placeholder="e.g. M5V 2T6"
                        value={formData.pincode}
                        onChange={handleInputChange}
                        className="uppercase"
                        error={formErrors.pincode}
                        onClearError={() => clearFormError("pincode")}
                      />

                      <div className="space-y-2">
                        <Label className="zf-label-row">
                          <Globe size={14} />
                          Country
                        </Label>
                        <Input
                          value="Canada"
                          disabled
                          className="h-11 rounded-md bg-soft border-[rgba(15,23,42,0.06)]"
                        />
                      </div>
                    </div>
                  </div>
                </FormSection>
                </StyledCard>

                {/* Notes */}
                <StyledCard delay={0.4}>
                  <FormSection title="Internal Notes" hint="Additional information" columns={1}>
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label className="zf-label-row">
                        Notes
                      </Label>
                      <Textarea
                        id="notes"
                        placeholder="Internal notes about this client..."
                        value={formData.notes}
                        onChange={handleInputChange}
                        className="min-h-[120px] rounded-md border-[rgba(15,23,42,0.06)] focus:border-primary focus:ring-2 focus:ring-primary/20 resize-none"
                      />
                    </div>
                  </div>
                </FormSection>
                </StyledCard>
              </div>

              {/* ============================================ */}
              {/* RIGHT COLUMN */}
              {/* ============================================ */}
              <div className="cad-col">
                {/* Property card — roofing artwork aside */}
                <Card className="cad-hero" d={90}>
                  <div className="cad-hero-art">
                    <img src={houseFor(isEditMode ? 1 : 0)} alt="" />
                  </div>
                  <strong>{isEditMode ? "Update Client Profile" : "Build a Client Profile"}</strong>
                  <span>
                    {isEditMode
                      ? "Changes sync across quotes, invoices and projects."
                      : "Contact, billing and roof details live in one place."}
                  </span>
                </Card>

                {/* Primary Contact */}
                <StyledCard delay={0.2}>
                  <FormSection title="Primary Contact" hint="Main point of contact" columns={1}>
                  <div className="space-y-4">
                    <StyledInput
                      label="Contact Name"
                      id="primaryContactName"
                      placeholder="e.g. Jane Doe"
                      value={formData.primaryContactName}
                      onChange={handleInputChange}
                      icon={User}
                      error={formErrors.primaryContactName}
                      onClearError={() => clearFormError("primaryContactName")}
                    />

                    <StyledInput
                      label="Position"
                      id="primaryContactDesignation"
                      placeholder="e.g. VP Sales"
                      value={formData.primaryContactDesignation}
                      onChange={handleInputChange}
                    />

                    <StyledInput
                      label="Direct Phone"
                      id="primaryContactPhone"
                      placeholder="e.g. +1 (416) 555-0123"
                      value={formData.primaryContactPhone}
                      onChange={handleInputChange}
                      icon={Phone}
                      error={formErrors.primaryContactPhone}
                      onClearError={() => clearFormError("primaryContactPhone")}
                    />
                  </div>
                </FormSection>
                </StyledCard>

                {/* Financial Settings */}
                <StyledCard delay={0.3}>
                  <FormSection title="Financial Settings" hint="Payment & credit terms" columns={1}>
                  <div className="space-y-4">
                    <StyledInput
                      label="Credit Limit ($)"
                      id="creditLimit"
                      type="number"
                      placeholder="0.00"
                      value={formData.creditLimit}
                      onChange={handleNumberChange}
                      icon={DollarSign}
                    />

                    <StyledSelect
                      label="Payment Terms"
                      value={String(formData.paymentTermsDays)}
                      onValueChange={(val) =>
                        setFormData({
                          ...formData,
                          paymentTermsDays: parseInt(val),
                        })
                      }
                      placeholder="Select Terms"
                      options={[
                        { value: "0", label: "Due on Receipt" },
                        { value: "15", label: "Net 15" },
                        { value: "30", label: "Net 30" },
                        { value: "45", label: "Net 45" },
                        { value: "60", label: "Net 60" },
                      ]}
                    />

                    <StyledSelect
                      label="Currency"
                      value={formData.currency}
                      onValueChange={(val) =>
                        handleSelectChange("currency", val)
                      }
                      options={[
                        { value: "CAD", label: "CAD ($)" },
                        { value: "USD", label: "USD ($)" },
                        { value: "EUR", label: "EUR (€)" },
                      ]}
                    />
                  </div>
                </FormSection>
                </StyledCard>

                {/* Property & Service Details */}
                <StyledCard delay={0.35}>
                  <FormSection title="Property & Service Details" hint="Property type and service request" columns={1}>
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <StyledSelect
                        label="Property Type"
                        value={formData.propertyType}
                        onValueChange={(val) => handleSelectChange("propertyType", val)}
                        placeholder="Select Type"
                        options={[
                          { value: "Residential", label: "Residential" },
                          { value: "Commercial", label: "Commercial" },
                          { value: "Multi-Family", label: "Multi-Family" },
                        ]}
                      />
                      <StyledSelect
                        label="Number of Stories"
                        value={formData.numberOfStories}
                        onValueChange={(val) => handleSelectChange("numberOfStories", val)}
                        placeholder="Select"
                        options={[
                          { value: "1", label: "1 Story" },
                          { value: "2", label: "2 Stories" },
                          { value: "3+", label: "3+ Stories" },
                        ]}
                      />
                    </div>
                    <StyledSelect
                      label="Service Type"
                      value={formData.serviceType}
                      onValueChange={(val) => handleSelectChange("serviceType", val)}
                      placeholder="Select Service"
                      options={[
                        { value: "Roof Replacement", label: "Roof Replacement" },
                        { value: "Roof Repair", label: "Roof Repair" },
                        { value: "Storm/Hail Damage", label: "Storm/Hail Damage" },
                        { value: "Inspection", label: "Inspection" },
                        { value: "Maintenance", label: "Maintenance" },
                        { value: "Gutter Work", label: "Gutter Work" },
                        { value: "Siding", label: "Siding" },
                        { value: "Other", label: "Other" },
                      ]}
                    />
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <StyledSelect
                        label="Preferred Contact Method"
                        value={formData.preferredContactMethod}
                        onValueChange={(val) => handleSelectChange("preferredContactMethod", val)}
                        placeholder="Select"
                        options={[
                          { value: "Phone Call", label: "Phone Call" },
                          { value: "Text", label: "Text" },
                          { value: "Email", label: "Email" },
                        ]}
                      />
                      <StyledSelect
                        label="Best Time to Contact"
                        value={formData.bestTimeToContact}
                        onValueChange={(val) => handleSelectChange("bestTimeToContact", val)}
                        placeholder="Select"
                        options={[
                          { value: "Morning", label: "Morning" },
                          { value: "Afternoon", label: "Afternoon" },
                          { value: "Evening", label: "Evening" },
                          { value: "Anytime", label: "Anytime" },
                        ]}
                      />
                    </div>
                  </div>
                </FormSection>
                </StyledCard>

                {/* Roof & Insurance Details */}
                <StyledCard delay={0.4}>
                  <FormSection title="Roof & Insurance Details" hint="Roof info and insurance claim" columns={1}>
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <StyledSelect
                        label="Current Roof Material"
                        value={formData.currentRoofMaterial}
                        onValueChange={(val) => handleSelectChange("currentRoofMaterial", val)}
                        placeholder="Select Material"
                        options={[
                          { value: "Asphalt Shingles", label: "Asphalt Shingles" },
                          { value: "Metal", label: "Metal" },
                          { value: "Tile", label: "Tile" },
                          { value: "Flat/TPO", label: "Flat/TPO" },
                          { value: "Wood Shake", label: "Wood Shake" },
                          { value: "Slate", label: "Slate" },
                          { value: "Unknown", label: "Unknown" },
                        ]}
                      />
                      <StyledSelect
                        label="Roof Age"
                        value={formData.roofAge}
                        onValueChange={(val) => handleSelectChange("roofAge", val)}
                        placeholder="Select Age"
                        options={[
                          { value: "0-5 years", label: "0-5 years" },
                          { value: "5-10 years", label: "5-10 years" },
                          { value: "10-15 years", label: "10-15 years" },
                          { value: "15-20 years", label: "15-20 years" },
                          { value: "20+ years", label: "20+ years" },
                          { value: "Unknown", label: "Unknown" },
                        ]}
                      />
                    </div>
                    <StyledInput
                      label="Insurance Company Name"
                      id="insuranceCompanyName"
                      placeholder="e.g. State Farm, Allstate"
                      value={formData.insuranceCompanyName}
                      onChange={handleInputChange}
                      icon={Shield}
                    />
                    <StyledSelect
                      label="Insurance Claim?"
                      value={formData.isInsuranceClaim}
                      onValueChange={(val) => handleSelectChange("isInsuranceClaim", val)}
                      placeholder="Select"
                      options={[
                        { value: "Yes", label: "Yes" },
                        { value: "No", label: "No" },
                        { value: "Not Sure", label: "Not Sure" },
                      ]}
                    />
                  </div>
                </FormSection>
                </StyledCard>

                {/* Ownership & Secondary Contact */}
                <StyledCard delay={0.45}>
                  <FormSection title="Ownership & Secondary Contact" hint="Homeowner details and co-owner" columns={1}>
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <StyledSelect
                        label="Homeowner?"
                        value={formData.isHomeowner}
                        onValueChange={(val) => handleSelectChange("isHomeowner", val)}
                        placeholder="Select"
                        options={[
                          { value: "Yes", label: "Yes" },
                          { value: "No", label: "No" },
                          { value: "Tenant", label: "Tenant" },
                        ]}
                      />
                      <StyledSelect
                        label="HOA?"
                        value={formData.isHOA}
                        onValueChange={(val) => handleSelectChange("isHOA", val)}
                        placeholder="Select"
                        options={[
                          { value: "Yes", label: "Yes" },
                          { value: "No", label: "No" },
                          { value: "Not Sure", label: "Not Sure" },
                        ]}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-sm font-medium text-ink-2">HOA Restrictions</Label>
                      <Textarea
                        id="hoaRestrictions"
                        placeholder="Any HOA restrictions or requirements..."
                        value={formData.hoaRestrictions}
                        onChange={handleInputChange}
                        className="min-h-[60px] rounded-md border-[rgba(15,23,42,0.06)] focus:border-primary focus:ring-2 focus:ring-primary/20"
                      />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <StyledInput
                        label="Spouse / Co-Owner Name"
                        id="spouseCoOwnerName"
                        placeholder="e.g. John Smith"
                        value={formData.spouseCoOwnerName}
                        onChange={handleInputChange}
                        icon={User}
                        error={formErrors.spouseCoOwnerName}
                        onClearError={() => clearFormError("spouseCoOwnerName")}
                      />
                      <StyledInput
                        label="Secondary Phone"
                        id="secondaryPhone"
                        placeholder="e.g. +1 (416) 555-0123"
                        value={formData.secondaryPhone}
                        onChange={handleInputChange}
                        icon={Phone}
                        error={formErrors.secondaryPhone}
                        onClearError={() => clearFormError("secondaryPhone")}
                      />
                    </div>
                  </div>
                </FormSection>
                </StyledCard>

                {/* Categorization */}
                <StyledCard delay={0.4}>
                  <FormSection title="Categorization" hint="Client classification" columns={1}>
                  <div className="space-y-4">
                    <StyledSelect
                      label="Lead Source"
                      value={formData.leadSource}
                      onValueChange={(val) =>
                        handleSelectChange("leadSource", val)
                      }
                      placeholder="Select Source"
                      options={leadSources.map((s) => ({
                        value: s,
                        label: s,
                      }))}
                    />

                    <StyledSelect
                      label="Client Category"
                      value={formData.clientCategory}
                      onValueChange={(val) =>
                        handleSelectChange("clientCategory", val)
                      }
                      options={[
                        { value: "VIP", label: "VIP" },
                        { value: "Regular", label: "Regular" },
                        { value: "New", label: "New" },
                      ]}
                    />

                    <StyledInput
                      label="Tags"
                      id="tags"
                      placeholder="e.g. Tech, Retail"
                      value={formData.tags}
                      onChange={handleInputChange}
                      icon={Tag}
                    />
                  </div>
                </FormSection>
                </StyledCard>

                {/* Edit Mode Info Card */}
                {isEditMode && (
                  <Card className="cad-note" d={500}>
                    <span className="lp-ic">
                      <TplIcon name="checkCircle" size={17} />
                    </span>
                    <div>
                      <h4>Editing Mode</h4>
                      <p>
                        You are editing an existing client record. Click
                        "Update Client" to save your changes.
                      </p>
                    </div>
                  </Card>
                )}

                {/* Quick Tips */}
                <Card className="cad-note" d={560}>
                  <span className="lp-ic">
                    <TplIcon name="sparkle" size={17} />
                  </span>
                  <div>
                    <h4>Quick Tips</h4>
                    <ul>
                      <li>Fields marked with * are required</li>
                      <li>GST/HST format: 12345 6789 RT0001</li>
                      <li>Postal code format: A1A 1A1</li>
                    </ul>
                  </div>
                </Card>
              </div>
            </div>

            {isMobile && (
              <div className="bulkbar lp-mobile-bulk cad-mobile-bar">
                <button type="button" className="btn outline" onClick={() => navigate("/client-list")}>
                  <TplIcon name="close" size={15} /> Cancel
                </button>
                <button type="submit" className="btn accent" disabled={isLoading}>
                  {isLoading ? <Loader2 size={15} className="animate-spin" /> : <TplIcon name="check" size={15} stroke={2.4} />}
                  {isEditMode ? "Update" : "Save"}
                </button>
              </div>
            )}
          </form>

    </TplPage>
  );
};

export default AddClientPage;
