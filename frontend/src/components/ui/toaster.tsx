import { useToast } from "@/hooks/use-toast";
import { CircleAlert, CircleCheck, Info } from "lucide-react";
import { Toast, ToastClose, ToastDescription, ToastProvider, ToastTitle, ToastViewport } from "@/components/ui/toast";

export function Toaster() {
  const { toasts } = useToast();

  return (
    <ToastProvider>
      {toasts.map(function ({ id, title, description, action, ...props }) {
        const Icon = props.variant === "destructive" ? CircleAlert : props.variant === "success" ? CircleCheck : Info;
        return (
          <Toast key={id} {...props}>
            <Icon className="zodo-toast-icon" aria-hidden="true" />
            <div className="zodo-toast-content">
              {title && <ToastTitle>{title}</ToastTitle>}
              {description && <ToastDescription>{description}</ToastDescription>}
              {action}
            </div>
            <ToastClose />
          </Toast>
        );
      })}
      <ToastViewport />
    </ToastProvider>
  );
}
