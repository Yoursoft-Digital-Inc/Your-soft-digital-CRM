import { useState, type CSSProperties } from "react";
import { useNavigate } from "react-router-dom";
import { useToast } from "@/components/ui/use-toast";
import { ArrowLeft, Check, Eye, Save } from "lucide-react";
import { Card, CardHead, PageHead } from "@/components/planora/tpl/ui";
import InspectionEditor, { type InspectionFormSummary } from "@/components/inspections/InspectionEditor";
import { ensureInspectionReportFile } from "@/features/leads/utils/ensure-inspection-report-file";
import { getCompanyProfile } from "@/features/settings/services/settings-service";
import "./inspections-planora.css";

// Template page frame (`.pl-tpl › .main`) built inline and lucide icons:
// this page is also rendered by the workflow unit tests, which stub the
// Planora kit (its default-exported Icon can't be stubbed there).
const InspectionForm = () => {
    const navigate = useNavigate();
    const { toast } = useToast();
    const [summary, setSummary] = useState<InspectionFormSummary | null>(null);
    const completedBasics = summary?.completedBasics ?? 0;
    const totalBasics = summary?.totalBasics ?? 4;
    const progressPct = Math.round((completedBasics / totalBasics) * 100);

    return (
        <div className="pl-tpl inspection-report-form-page">
            <div className="main quick settled" style={{ "--base": "0ms", "--stagger": 0.32, paddingBottom: 34 } as CSSProperties}>
                <div className="insp-page insp-form-page">
                    <PageHead
                        title="Create Inspection Report"
                        eyebrow="Inspections"
                        sub="Document roof condition, damages, and recommendations in detail."
                    >
                        <button type="button" className="btn outline" onClick={() => navigate("/inspections")}>
                            <ArrowLeft size={17} aria-hidden="true" />
                            Back
                        </button>
                        <button type="button" className="btn outline insp-hide-sm" onClick={() => window.print()}>
                            <Eye size={17} aria-hidden="true" />
                            Preview Report
                        </button>
                        <button type="button" className="btn outline" onClick={() => window.dispatchEvent(new Event("zodo:inspection-save-draft"))}>
                            <Save size={17} aria-hidden="true" />
                            Save Draft
                        </button>
                        <button type="button" className="btn accent" onClick={() => window.dispatchEvent(new Event("zodo:inspection-complete"))}>
                            <Check size={17} aria-hidden="true" />
                            Complete Report
                        </button>
                    </PageHead>

                    <div className="insp-form-grid">
                        <Card className="insp-form-editor fw-legacy" d={120}>
                            <InspectionEditor
                                onSummaryChange={setSummary}
                                onSuccess={async (inspection) => {
                                    try {
                                        const companyProfile = await getCompanyProfile();
                                        await ensureInspectionReportFile({
                                            inspection,
                                            companyProfile,
                                            reuseExisting: true,
                                        });
                                    } catch {
                                        toast({
                                            title: "Inspection saved",
                                            description: "The inspection was saved, but the PDF report could not be generated yet.",
                                            variant: "destructive",
                                        });
                                    }

                                    navigate(`/inspections/${inspection.id}`);
                                }}
                                onCancel={() => navigate("/inspections")}
                            />
                        </Card>

                        <aside className="insp-form-side" aria-label="Report summary">
                            <Card className="insp-form-progress" d={200}>
                                <CardHead title="Report Progress" />
                                <strong className="insp-progress-count">{completedBasics} of {totalBasics} basics filled</strong>
                                <div
                                    className="insp-progress"
                                    role="progressbar"
                                    aria-label="Basic inspection details"
                                    aria-valuemin={0}
                                    aria-valuemax={totalBasics}
                                    aria-valuenow={completedBasics}
                                ><span style={{ width: `${completedBasics / totalBasics * 100}%` }} /></div>
                                <p className="insp-progress-pct">{progressPct}% complete</p>
                            </Card>
                            <Card d={260}>
                                <CardHead title="Report Summary" sub="Updates as you fill in the form" />
                                <dl className="insp-summary">
                                    <div><dt>Inspection ID</dt><dd>DRAFT</dd></div>
                                    <div><dt>{summary?.sourceType === "lead" ? "Lead" : "Client"}</dt><dd>{summary?.recipientName || "Not selected"}</dd></div>
                                    <div><dt>Inspection Date</dt><dd>{summary?.inspectionDate || "Not set"}</dd></div>
                                    <div><dt>Type</dt><dd>{summary?.inspectionType || "Not set"}</dd></div>
                                    <div><dt>Inspector</dt><dd>{summary?.inspectorName || "Not set"}</dd></div>
                                    <div><dt>Photos Attached</dt><dd>{summary?.photoCount ?? 0} {(summary?.photoCount ?? 0) === 1 ? "file" : "files"}</dd></div>
                                </dl>
                            </Card>
                            <Card className="insp-form-status" d={320}>
                                <img src="/assets/zodo-reference/orange-roof-house.svg" alt="" aria-hidden="true" />
                                <div>
                                    <h2>Inspection in Progress</h2>
                                    <p>Changes stay in this form until you save a draft or complete the report.</p>
                                </div>
                            </Card>
                        </aside>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default InspectionForm;
