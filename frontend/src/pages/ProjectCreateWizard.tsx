import { useLocation, useParams } from "react-router-dom";
import { ProjectWizard } from "@/components/projects/ProjectWizard";

const ProjectCreateWizardPage = () => {
  const { id: editId } = useParams<{ id: string }>();
  const location = useLocation();
  const isEditMode = Boolean(editId);
  const templateId = new URLSearchParams(location.search).get("templateId") || undefined;

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-5 md:px-6 md:py-6">
        <div className="rounded-md border border-[rgba(15,23,42,0.08)] bg-gradient-to-r from-primary/15 via-white to-primary/15 px-4 py-4">
          <h1 className="text-xl font-semibold text-foreground">
            {isEditMode ? "Edit Roofing Project" : "New Roofing Project"}
          </h1>
          <p className="mt-1 text-sm text-ink-2">
            {isEditMode
              ? "Update the project details, crew assignment, cost forecast, and schedule."
              : "Capture project scope, crew assignment, cost forecast, and schedule in one guided workflow."}
          </p>
        </div>
        <ProjectWizard editId={editId} templateId={templateId} />
      </div>
    </div>
  );
};

export default ProjectCreateWizardPage;
