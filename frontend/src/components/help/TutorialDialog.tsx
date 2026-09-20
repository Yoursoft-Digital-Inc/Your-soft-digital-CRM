import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, ArrowRight, CheckCircle2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

const guides: Record<string, { title: string; route: string; steps: { title: string; body: string }[] }> = {
  vid1: { title: "Getting Started with ZODO CRM", route: "/settings/general", steps: [
    { title: "Review your workspace", body: "Open Settings and check your company name, contact details and branding. Enter your real business details before sending customer documents." },
    { title: "Invite your team", body: "Open Employees and choose Add Employee. Enter the employee's email and select their role. Check their permissions before sending the invitation." },
    { title: "Capture your first lead", body: "Open Leads and choose Add Lead. Enter the customer's name and contact details, choose an assignee, then save. The saved lead opens in your workspace." },
    { title: "Plan the next action", body: "Create a follow-up task or calendar event for the lead. Review the dashboard for your team's current work. Changes in the live workspace affect real records." },
  ] },
  vid2: { title: "Mastering Pipeline Management", route: "/leads/pipeline", steps: [
    { title: "Open your pipeline", body: "Open CRM > Leads > Pipeline. Use search and the available filters to locate a lead. Check its owner and current stage before making changes." },
    { title: "Review a lead", body: "Open the lead card to review customer details and activity. Record the next step with the customer before advancing the lead." },
    { title: "Move the lead", body: "Drag the lead card to the appropriate stage. On touch screens, use the lead's stage control when available. Wait for the save confirmation; an error means the change needs attention." },
    { title: "Check the result", body: "Reopen the lead and confirm the new stage. Use your role's permitted actions; contact your administrator if assignment or stage changes are restricted." },
  ] },
  vid3: { title: "Using the AI Assistant", route: "/dashboard", steps: [
    { title: "Open Zodo AI", body: "Use the Zodo AI button in the workspace. In Zodo Mail, the Ask ZodoBot control opens the same assistant." },
    { title: "Ask a focused question", body: "Describe the task and the record you need help with. Do not paste passwords, API keys or payment card details into the conversation." },
    { title: "Review the answer", body: "Verify names, amounts and suggested actions against the CRM. AI output may be inaccurate and does not replace your approval of customer communications." },
    { title: "Continue your work", body: "Close the panel to return to the page. Use the relevant CRM form for changes and check its success or error feedback." },
  ] },
  vid4: { title: "Professional Invoicing", route: "/invoices", steps: [
    { title: "Choose the customer", body: "Open Finance > Invoices and choose New Invoice. Select the correct customer and job before entering line items." },
    { title: "Review the amounts", body: "Enter descriptions, quantities and rates. Check tax, discounts, currency and the calculated total. Required fields must be completed before saving." },
    { title: "Preview before sending", body: "Save the invoice, then open its preview. Confirm the billing contact, payment terms and due date before using Send." },
    { title: "Track payment", body: "Review the invoice status and linked payments. Record only payments actually received; sending an invoice does not mean it has been paid." },
  ] },
  vid5: { title: "Employee Management", route: "/employees", steps: [
    { title: "Add an employee", body: "Open Team > Employees and choose Add Employee. Use the person's real name and work email, not a shared placeholder address." },
    { title: "Assign access", body: "Choose the correct role and department. Review Roles & Permissions before granting sensitive financial or administrative access." },
    { title: "Send the invitation", body: "Submit the employee form and check its result. The invitation lets the employee set up their login. If delivery fails, verify the address and use the available resend action." },
    { title: "Manage the team", body: "Use the department, attendance and leave views to review staff records. Save edits and confirm the updated data before leaving the page." },
  ] },
  vid6: { title: "Reports & Analytics", route: "/reports", steps: [
    { title: "Choose a report", body: "Open Analytics > Reports. Choose the relevant report for the question you need to answer, such as revenue or your sales pipeline." },
    { title: "Set the scope", body: "Use the available date and record filters. Check whether the report covers the intended period and workspace." },
    { title: "Inspect the underlying records", body: "Compare totals with the related leads, jobs or invoices. Empty results can mean no matching records or a filter that is too narrow." },
    { title: "Share carefully", body: "Use the report's available export action when your role allows it. Exported files can contain customer data; share them only with authorized recipients." },
  ] },
};

export function TutorialDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const [step, setStep] = useState(0);
  const { pathname } = useLocation();
  const guide = guides[id];
  if (!guide) return null;
  const current = guide.steps[step];
  const last = step === guide.steps.length - 1;
  const route = pathname.startsWith("/demo/") ? `/demo${guide.route}` : guide.route;
  return <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogContent className="max-w-xl max-h-[90dvh] overflow-y-auto" aria-describedby="tutorial-description">
      <DialogHeader>
        <DialogTitle>{guide.title}</DialogTitle>
        <DialogDescription id="tutorial-description">Step-by-step guide</DialogDescription>
      </DialogHeader>
      <div aria-live="polite" aria-atomic="true" className="space-y-4 py-3">
        <p className="text-sm text-muted-foreground">Step {step + 1} of {guide.steps.length}</p>
        <progress aria-label="Tutorial progress" className="h-2 w-full accent-[#0891B2]" value={step + 1} max={guide.steps.length} />
        <h3 className="text-lg font-semibold">{current.title}</h3>
        <p className="text-sm leading-6 text-muted-foreground">{current.body}</p>
      </div>
      <div className="flex flex-wrap justify-between gap-3">
        <Button variant="outline" disabled={step === 0} onClick={() => setStep((value) => value - 1)}><ArrowLeft size={16} className="mr-2" />Previous</Button>
        {last ? <Button asChild><Link to={route} onClick={onClose}><CheckCircle2 size={16} className="mr-2" />Open module</Link></Button>
          : <Button onClick={() => setStep((value) => value + 1)}>Next<ArrowRight size={16} className="ml-2" /></Button>}
      </div>
    </DialogContent>
  </Dialog>;
}
