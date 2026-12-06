// New / edit roofing job (/projects/add, /projects/:id/edit) inside the
// Planora template frame: the template page head over the guided job wizard.
// The wizard keeps its own steps, validation, drafts and submit flow; inside
// `.fw-legacy` its cards and tables take the template card look.
import { useLocation, useParams } from "react-router-dom";
import { ProjectWizard } from "@/components/projects/ProjectWizard";
import { TplPage } from "@/pages/field/TplPage";
import "./projects-planora.css";

const ProjectCreateWizardPage = () => {
  const { id: editId } = useParams<{ id: string }>();
  const location = useLocation();
  const isEditMode = Boolean(editId);
  const templateId = new URLSearchParams(location.search).get("templateId") || undefined;

  return (
    <TplPage
      page="/projects"
      eyebrow="Jobs"
      title={isEditMode ? "Edit Roofing Project" : "New Roofing Project"}
      sub={
        isEditMode
          ? "Update the project details, crew assignment, cost forecast, and schedule."
          : "Capture project scope, crew assignment, cost forecast, and schedule in one guided workflow."
      }
      className="jobs-form-page"
    >
      <div className="fw-legacy jobs-form">
        <ProjectWizard editId={editId} templateId={templateId} />
      </div>
    </TplPage>
  );
};

export default ProjectCreateWizardPage;
