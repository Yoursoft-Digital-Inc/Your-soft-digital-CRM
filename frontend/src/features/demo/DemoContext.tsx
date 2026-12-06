import { startProductTour } from "@/features/guidance/events";
import { createContext, useCallback, useContext, useMemo, useReducer, useState, type ReactNode } from "react";
import { toast } from "@/hooks/use-toast";
import {
  demoCalendarEvents,
  demoInvoices,
  demoKanbanStages,
  demoMail,
  demoTasks,
  initialDemoClients,
  initialDemoJobs,
  initialDemoLeads,
  roofEstimatorResult,
  type DemoExperienceId,
  type DemoStatus,
} from "./demo-data";
import { BLOCKED_MESSAGE, isDemoPath, showDemoBlockedToast } from "./demo-safety";

const DEMO_EXPERIENCE_STORAGE_KEY = "zodo-demo-experience";
export type DemoLead = (typeof initialDemoLeads)[number];
export type DemoJob = (typeof initialDemoJobs)[number];
export type DemoTask = (typeof demoTasks)[number];

type DemoState = {
  leads: DemoLead[];
  clients: typeof initialDemoClients;
  jobs: DemoJob[];
  tasks: DemoTask[];
  convertedLeadIds: string[];
  selectedExperience: DemoExperienceId | null;
  tourStep: number;
  tourActive: boolean;
  roofEstimateGenerated: boolean;
};

type DemoAction =
  | { type: "selectExperience"; experience: DemoExperienceId }
  | { type: "dismissExperience" }
  | { type: "skipTour" }
  | { type: "nextTour"; max: number }
  | { type: "prevTour" }
  | { type: "setTourStep"; step: number }
  | { type: "createLead"; lead: DemoLead }
  | { type: "convertLead"; leadId: string }
  | { type: "addTask"; task: DemoTask }
  | { type: "moveJob"; jobId: string; stage: DemoStatus }
  | { type: "generateRoofEstimate" };

function readStoredExperience(): DemoExperienceId | null {
  if (typeof sessionStorage === "undefined") return null;
  const stored = sessionStorage.getItem(DEMO_EXPERIENCE_STORAGE_KEY);
  return stored === "sales" || stored === "jobs" || stored === "finance" || stored === "roofing-ai" || stored === "admin"
    ? stored
    : null;
}

function createInitialState(): DemoState {
  const selectedExperience = readStoredExperience();
  return {
    leads: initialDemoLeads,
    clients: initialDemoClients,
    jobs: initialDemoJobs,
    tasks: demoTasks,
    convertedLeadIds: [],
    selectedExperience,
    tourStep: 0,
    tourActive: false,
    roofEstimateGenerated: false,
  };
}

function reducer(state: DemoState, action: DemoAction): DemoState {
  switch (action.type) {
    case "selectExperience":
      return { ...state, selectedExperience: action.experience, tourActive: true, tourStep: 0 };
    case "dismissExperience":
      return { ...state, selectedExperience: "roofing-ai", tourActive: false, tourStep: 0 };
    case "skipTour":
      return { ...state, tourActive: false };
    case "nextTour":
      return state.tourStep >= action.max - 1
        ? { ...state, tourActive: false, tourStep: action.max - 1 }
        : { ...state, tourStep: state.tourStep + 1 };
    case "prevTour":
      return { ...state, tourStep: Math.max(0, state.tourStep - 1), tourActive: true };
    case "setTourStep":
      return { ...state, tourStep: Math.max(0, action.step), tourActive: true };
    case "createLead":
      return { ...state, leads: [action.lead, ...state.leads] };
    case "convertLead":
      if (state.convertedLeadIds.includes(action.leadId)) return state;
      return { ...state, convertedLeadIds: [...state.convertedLeadIds, action.leadId] };
    case "addTask":
      return { ...state, tasks: [action.task, ...state.tasks] };
    case "moveJob":
      return {
        ...state,
        jobs: state.jobs.map((job) => job.id === action.jobId ? { ...job, stage: action.stage } : job),
      };
    case "generateRoofEstimate":
      return { ...state, roofEstimateGenerated: true };
    default:
      return state;
  }
}

type DemoContextValue = DemoState & {
  isDemoMode: true;
  stages: typeof demoKanbanStages;
  invoices: typeof demoInvoices;
  calendarEvents: typeof demoCalendarEvents;
  mail: typeof demoMail;
  roofResult: typeof roofEstimatorResult;
  selectExperience: (experience: DemoExperienceId) => void;
  dismissExperienceSelector: () => void;
  skipTour: () => void;
  nextTour: (max: number) => void;
  prevTour: () => void;
  createLead: () => void;
  convertLead: (leadId: string) => void;
  addTask: () => void;
  moveJob: (jobId: string, stage: DemoStatus) => void;
  generateRoofEstimate: () => void;
  guardAction: (label?: string) => false;
};

const DemoContext = createContext<DemoContextValue | null>(null);

export function DemoProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, createInitialState);
  const [leadSequence, setLeadSequence] = useState(1);
  const [taskSequence, setTaskSequence] = useState(1);

  const guardAction = useCallback((label?: string) => {
    showDemoBlockedToast(label);
    return false as const;
  }, []);

  const value = useMemo<DemoContextValue>(() => ({
    ...state,
    isDemoMode: true,
    stages: demoKanbanStages,
    invoices: demoInvoices,
    calendarEvents: demoCalendarEvents,
    mail: demoMail,
    roofResult: roofEstimatorResult,
    selectExperience: (experience) => {
      sessionStorage.setItem(DEMO_EXPERIENCE_STORAGE_KEY, experience);
      dispatch({ type: "selectExperience", experience });
      startProductTour(experience);
      toast({ title: "Demo tour started", description: "Your guided sample workspace is ready." });
    },
    dismissExperienceSelector: () => {
      sessionStorage.setItem(DEMO_EXPERIENCE_STORAGE_KEY, "roofing-ai");
      dispatch({ type: "dismissExperience" });
      toast({ title: "Demo workspace opened", description: "You can restart a guided path from the demo dashboard." });
    },
    skipTour: () => dispatch({ type: "skipTour" }),
    nextTour: (max) => dispatch({ type: "nextTour", max }),
    prevTour: () => dispatch({ type: "prevTour" }),
    createLead: () => {
      const id = `lead-demo-${leadSequence}`;
      setLeadSequence((current) => current + 1);
      dispatch({
        type: "createLead",
        lead: {
          id,
          name: `Demo Homeowner ${leadSequence}`,
          request: "Wind damage roof review",
          location: "Toronto",
          priority: "High",
          status: "New",
          value: 7600,
          source: "Demo quick add",
        },
      });
      toast({ title: "Fake lead created", description: "The lead was added to local demo state only." });
    },
    convertLead: (leadId) => {
      dispatch({ type: "convertLead", leadId });
      toast({ title: "Lead conversion simulated", description: "No production client record was created." });
    },
    addTask: () => {
      const id = `task-demo-${taskSequence}`;
      setTaskSequence((current) => current + 1);
      dispatch({
        type: "addTask",
        task: {
          id,
          title: `Demo follow-up task ${taskSequence}`,
          owner: "Demo Admin",
          due: "Today",
          status: "Open",
        },
      });
      toast({ title: "Fake task added", description: "The task exists only in this demo session." });
    },
    moveJob: (jobId, stage) => {
      dispatch({ type: "moveJob", jobId, stage });
      toast({ title: "Kanban updated", description: "The job moved locally in demo mode." });
    },
    generateRoofEstimate: () => {
      dispatch({ type: "generateRoofEstimate" });
      toast({ title: "Sample roof estimate generated", description: "This is demo output and no AI service was called." });
    },
    guardAction,
  }), [guardAction, leadSequence, state, taskSequence]);

  return <DemoContext.Provider value={value}>{children}</DemoContext.Provider>;
}

export function useDemo() {
  const context = useContext(DemoContext);
  if (!context) {
    throw new Error("useDemo must be used inside DemoProvider");
  }
  return context;
}

export { BLOCKED_MESSAGE, isDemoPath };
