import React from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { ArrowLeft, Check, ClipboardCheck, ClipboardList, Eye, Save } from "lucide-react";
import InspectionEditor from "@/components/inspections/InspectionEditor";
import { ensureInspectionReportFile } from "@/features/leads/utils/ensure-inspection-report-file";
import { getCompanyProfile } from "@/features/settings/services/settings-service";

const InspectionForm = () => {
    const navigate = useNavigate();
    const { toast } = useToast();

    return (
        <div className="inspection-report-form-page min-h-screen bg-[#F8FAFC]">
            <header className="crm-module-header sticky top-0 z-10 border-b border-gray-100 bg-white">
                <div className="flex items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
                    <div className="flex items-center gap-3">
                        <Button
                            variant="ghost"
                            size="sm"
                            className="gap-1.5 rounded-lg text-gray-500 hover:text-gray-900"
                            onClick={() => navigate("/inspections")}
                        >
                            <ArrowLeft size={16} />
                            Back
                        </Button>
                        <div className="h-6 w-px bg-gray-200" />
                        <h1 className="flex items-center gap-2 text-lg font-bold text-gray-900">
                            <ClipboardList size={20} className="text-[#0891B2]" />
                            New Inspection
                        </h1>
                    </div>
                </div>
            </header>

            <div className="inspection-report-content mx-auto max-w-[1280px] px-4 py-6 sm:px-6 lg:px-8">
                <div className="inspection-report-title hidden md:flex">
                    <div className="inspection-report-heading">
                        <span className="inspection-report-heading-icon"><ClipboardCheck size={28} /></span>
                        <div>
                            <h1>Create <span>Inspection Report</span></h1>
                            <p>Document roof condition, damages, and recommendations in detail.</p>
                        </div>
                    </div>
                    <div className="inspection-report-actions">
                        <Button type="button" variant="outline" onClick={() => window.print()}><Eye size={15} />Preview Report</Button>
                        <Button type="button" variant="outline" onClick={() => window.dispatchEvent(new Event("zodo:inspection-save-draft"))}><Save size={15} />Save Draft</Button>
                        <Button type="button" onClick={() => window.dispatchEvent(new Event("zodo:inspection-complete"))}><Check size={16} />Complete Report</Button>
                    </div>
                </div>

                <div className="inspection-report-grid">
                    <div className="inspection-report-editor rounded-3xl border border-[rgba(15,23,42,0.06)] bg-white p-4 shadow-sm sm:p-6">
                        <InspectionEditor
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
                    </div>

                    <aside className="inspection-report-summary hidden xl:flex">
                        <section>
                            <h2>Report Progress</h2>
                            <strong>20% Complete</strong>
                            <div className="inspection-report-progress"><span /></div>
                        </section>
                        <section>
                            <h2>Report Summary</h2>
                            <dl>
                                <div><dt>Inspection ID</dt><dd>DRAFT</dd></div>
                                <div><dt>Client</dt><dd>Not selected</dd></div>
                                <div><dt>Inspection Date</dt><dd>Today</dd></div>
                                <div><dt>Type</dt><dd>Initial</dd></div>
                                <div><dt>Inspector</dt><dd>Demo Admin</dd></div>
                                <div><dt>Photos Attached</dt><dd>0 files</dd></div>
                            </dl>
                        </section>
                        <section className="inspection-report-status">
                            <span><Check size={15} /></span>
                            <div><h2>Inspection in Progress</h2><p>Changes stay in this form until you save a draft or complete the report.</p></div>
                        </section>
                    </aside>
                </div>
            </div>
        </div>
    );
};

export default InspectionForm;
