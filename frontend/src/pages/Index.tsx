import { useCallback, useEffect, useMemo, useRef, useState, type ElementType } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useLocation, useNavigate } from "react-router-dom";
import { AlertTriangle, Bell, BriefcaseBusiness, CalendarCheck2, CheckCircle2, ChevronDown, CircleDollarSign, ClipboardList, DollarSign, EllipsisVertical, ExternalLink, FileText, Flame, Grid3X3, MapPin, Phone, Plus, Search, Send, SlidersHorizontal, Users } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchDashboardData, type DashboardClient, type DashboardInspection, type DashboardInvoice, type DashboardPayload, type DashboardProject, type DashboardQuote } from "@/features/dashboard";
import { getNotifications, markAllAsRead, type NotificationEntity } from "@/features/notifications";
import { DEMO_COMPANY, demoDashboardMetrics, demoEstimates, demoInvoices, initialDemoClients, initialDemoJobs } from "@/features/demo/demo-data";
import { isDemoPath } from "@/features/demo/DemoContext";
import { useWorkspaceBranding } from "@/features/settings/context/workspace-branding";
import { useToast } from "@/hooks/use-toast";
import { WorkspaceThemeToggle } from "@/components/WorkspaceThemeToggle";
import "./roofing-dashboard.css";

type JobStatus = "on-track" | "at-risk" | "delayed" | "completed";
type Tone = "purple" | "red" | "orange" | "green" | "blue";
type User = {
  firstName?: string;
  lastName?: string;
  email?: string;
  role?: string | { id?: string; name?: string };
  roleName?: string;
};
type Job = { id:string; name:string; client:string; address:string; value:number; crew:string; deadline:string; category:string; status:JobStatus; statusLabel:string };
type Client = { id:string; name:string; phone:string; email:string; detail:string };
type Estimate = { id:string; number:string; client:string; amount:number; status:string; validUntil:string };
type Inspection = { id:string; client:string; address:string; time:string; date:string };
type Payment = { id:string; number:string; client:string; amount:number; dueDate:string; overdue:boolean };
type ViewData = { projectsCount:number; jobs:Job[]; clients:Client[]; estimates:Estimate[]; inspections:Inspection[]; payments:Payment[] };

const accents:Record<Tone,{color:string;background:string}> = {
  purple:{color:"#6c5ce7",background:"#f3f0ff"}, red:{color:"#ea5455",background:"#fff0f0"},
  orange:{color:"#ff9f43",background:"#fff8eb"}, green:{color:"#28c76f",background:"#e8f8ef"},
  blue:{color:"#00a9c4",background:"#e6f7ff"},
};
const accessibleAccentText: Record<Tone, string> = {
  purple: "#5546c7",
  red: "#b42324",
  orange: "#9a4d00",
  green: "#157347",
  blue: "#087990",
};
const sparks = ["M0 28C30 28 38 22 58 24S88 13 108 17s29-8 49-2 28-8 45-3 25-2 38-7","M0 12c25-7 42 4 62 8s38-5 58 3 39-7 58-4 32-8 43-3","M0 26c25-9 38-5 57-13s36 8 57 0 36 14 57 5 39-5 69-6","M0 30c24-6 40-5 60-14s32 2 52-5 37 14 58 5 44 0 70-7","M0 20c22 0 38-15 58-9s34-8 53-2 38-3 58 3 38 12 71 1"];
const money = (value:number) => new Intl.NumberFormat("en-CA",{style:"currency",currency:"CAD",maximumFractionDigits:0}).format(value);
const number = (value:unknown) => Number.isFinite(Number(value)) ? Number(value) : 0;
const date = (value?:string|null, fallback="Pending") => { if(!value)return fallback; const d=new Date(value); return Number.isNaN(d.getTime())?fallback:new Intl.DateTimeFormat("en-CA",{month:"short",day:"numeric",year:"numeric"}).format(d); };
const time = (value?:string|null) => { if(!value)return "Time pending"; const d=new Date(value); return Number.isNaN(d.getTime())?"Time pending":new Intl.DateTimeFormat("en-CA",{hour:"numeric",minute:"2-digit"}).format(d); };
const initials = (name:string) => name.split(/\s+/).filter(Boolean).slice(0,2).map((part)=>part[0]).join("").toUpperCase() || "CL";
const userRoleName = (user: User) => typeof user.role === "string" ? user.role : user.role?.name || user.roleName || "Administrator";
const entityName = (value?:{companyName?:string;firstName?:string;lastName?:string}|null) => value?.companyName?.trim() || [value?.firstName,value?.lastName].filter(Boolean).join(" ") || "Unassigned client";
const jobStatus = (raw:string):Pick<Job,"status"|"statusLabel"> => {
  const value=raw.toUpperCase().replace(/[\s-]+/g,"_");
  if(["COMPLETED","DONE","CLOSED"].includes(value))return{status:"completed",statusLabel:"Completed"};
  if(["DELAYED","BLOCKED","CANCELLED"].includes(value))return{status:"delayed",statusLabel:"Delayed"};
  if(["AT_RISK","ON_HOLD","OVERDUE"].includes(value))return{status:"at-risk",statusLabel:"At Risk"};
  return{status:"on-track",statusLabel:"On Track"};
};
const projectView = (project:DashboardProject):Job => ({
  id:project.id,name:project.name||"Untitled roofing job",client:entityName(project.client),address:"Address pending",value:number(project.budget),
  crew:project.members?.map((m)=>[m.employee?.firstName,m.employee?.lastName].filter(Boolean).join(" ")).filter(Boolean).join(", ")||"Assign crew",
  deadline:date(project.endDate),category:"Roofing project",...jobStatus(project.status||""),
});
const clientView = (client:DashboardClient,index:number):Client => ({
  id:String(client.id??client.Id??index),name:client.clientName||client.ClientName||client.name||client.Name||client.primaryContactName||"Unnamed client",
  phone:client.primaryPhone||client.primaryContactPhone||client.directPhone||client.phone||client.mobile||client.contactNo||"",email:client.primaryEmail||client.email||client.contactEmail||"",
  detail:(client.lastInteractionDate||client.lastContacted||client.updatedAt||client.createdAt)?`Last contacted ${date(client.lastInteractionDate||client.lastContacted||client.updatedAt||client.createdAt)}`:"Newly added client",
});
const estimateView = (quote:DashboardQuote):Estimate => ({id:quote.id,number:quote.quoteNumber||"Draft estimate",client:quote.client?.clientName||entityName(quote.lead),amount:number(quote.total),status:quote.status||"Draft",validUntil:date(quote.validUntil)});
const inspectionView = (row:DashboardInspection):Inspection => ({id:row.id,client:row.client?.clientName||row.client?.companyName||entityName(row.lead),address:[row.client?.streetAddress||row.lead?.propertyAddress,row.client?.city||row.lead?.city,row.client?.province||row.lead?.state].filter(Boolean).join(", ")||"Address pending",time:time(row.inspectionDate),date:date(row.inspectionDate)});
const paymentView = (invoice:DashboardInvoice):Payment => { const due=invoice.dueDate?new Date(invoice.dueDate):null; return{id:invoice.id,number:invoice.invoiceNumber||"Invoice",client:entityName(invoice.client),amount:number(invoice.amountDue||invoice.total),dueDate:date(invoice.dueDate),overdue:Boolean(due&&!Number.isNaN(due.getTime())&&due.getTime()<Date.now())}; };
const toView = (payload:DashboardPayload):ViewData => ({projectsCount:payload.projectsCount||payload.projects.length,jobs:payload.projects.map(projectView),clients:payload.clients.map(clientView),estimates:payload.quotes.map(estimateView),inspections:payload.inspections.map(inspectionView),payments:payload.invoices.filter((i)=>!["PAID","VOID","CANCELLED"].includes(String(i.status).toUpperCase())).map(paymentView)});
const demoView = ():ViewData => ({
  projectsCount:11,
  jobs:initialDemoJobs.map((job,index)=>({id:job.id,name:job.title,client:job.client,address:["Toronto, ON","Mississauga, ON","Brampton, ON","Oakville, ON"][index],value:job.value,crew:job.crew,deadline:job.due,category:job.stage,status:index===0?"at-risk":index===2?"completed":"on-track",statusLabel:index===0?"At Risk":index===2?"Completed":"On Track"})),
  clients:initialDemoClients.map((client)=>({id:client.id,name:client.name,email:client.contact,phone:"",detail:"Newly added client"})),
  estimates:demoEstimates.map((item)=>({id:item.id,number:item.id,client:item.client,amount:item.amount,status:item.status,validUntil:"Sep 2, 2026"})),
  inspections:[{id:"inspection-johnson",client:"Sarah Johnson",address:"Toronto, ON",time:"2:00 PM",date:"Aug 27, 2026"},{id:"inspection-wilson",client:"Wilson Property Group",address:"Oakville, ON",time:"10:30 AM",date:"Sep 2, 2026"},{id:"inspection-northview",client:"Northview Plaza Management",address:"Mississauga, ON",time:"9:00 AM",date:"Sep 4, 2026"},{id:"inspection-patel",client:"Patel Family Homes",address:"Brampton, ON",time:"3:30 PM",date:"Sep 5, 2026"}],
  payments:demoInvoices.filter((i)=>i.status!=="Paid").map((i,index)=>({id:i.id,number:i.id,client:i.client,amount:i.amount,dueDate:index?"Aug 20, 2026":"Sep 15, 2026",overdue:index>0})),
});

function PanelHeader({icon:Icon,tone,title,subtitle,action,onAction}:{icon:ElementType;tone:Tone;title:string;subtitle:string;action:string;onAction:()=>void}){
  return <div className="zrd-panel-heading"><div className="zrd-panel-heading-main"><i style={accents[tone]}><Icon size={15}/></i><div><h2>{title}</h2><p>{subtitle}</p></div></div><button onClick={onAction}>{action}<ExternalLink size={11}/></button></div>;
}
function Loading(){return <div className="zrd-loading"><div>{Array.from({length:5}).map((_,i)=><Skeleton key={i} className="h-44 rounded-2xl"/>)}</div><section><Skeleton className="h-[520px] rounded-[18px]"/><Skeleton className="h-[520px] rounded-[18px]"/></section></div>}

export default function Index(){
  const navigate=useNavigate(), location=useLocation(), {toast}=useToast(), {branding}=useWorkspaceBranding();
  const demoMode=isDemoPath(location.pathname), route=useCallback((path:string)=>demoMode?(path==="/dashboard"?"/demo":`/demo${path}`):path,[demoMode]);
  const [data,setData]=useState<ViewData|null>(null), [notifications,setNotifications]=useState<NotificationEntity[]>([]), [user,setUser]=useState<User>({});
  const [query,setQuery]=useState(""), [priority,setPriority]=useState("all"), [searchOpen,setSearchOpen]=useState(false), [estimateOpen,setEstimateOpen]=useState(false), [noticeOpen,setNoticeOpen]=useState(false), [profileOpen,setProfileOpen]=useState(false);
  const searchRef=useRef<HTMLInputElement>(null);
  useEffect(()=>{
    if(demoMode){setUser({firstName:"Demo",lastName:"Admin",email:"demo@yoursoftdigital.ca",role:"Demo Admin"});setData(demoView());setNotifications([{id:"demo-1",type:"inspection",title:"Inspection due tomorrow",message:"Johnson Residence at 2:00 PM",isRead:false,createdAt:new Date().toISOString()},{id:"demo-2",type:"invoice",title:"Invoice follow-up",message:"Northview Plaza payment is overdue",isRead:false,createdAt:new Date().toISOString()}]);return;}
    try{setUser(JSON.parse(localStorage.getItem("user")||"{}"))}catch{setUser({})}
    let cancelled=false; Promise.all([fetchDashboardData(),getNotifications({limit:10})]).then(([payload,rows])=>{if(!cancelled){setData(toView(payload));setNotifications(rows)}}).catch((error)=>{console.error("Failed to load dashboard",error);if(!cancelled){setData(toView({leads:[],invoices:[],projects:[],quotes:[],inspections:[],clients:[],projectsCount:0,clientsCount:0,pendingTasks:0,totalEarnings:0}));toast({title:"Dashboard could not refresh",description:"Please try again in a moment.",variant:"destructive"})}});return()=>{cancelled=true};
  },[demoMode,toast]);
  useEffect(()=>{const key=(event:KeyboardEvent)=>{if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==="k"){event.preventDefault();setSearchOpen(true);requestAnimationFrame(()=>searchRef.current?.focus())}if(event.key==="Escape"){setSearchOpen(false);setEstimateOpen(false);setNoticeOpen(false);setProfileOpen(false)}};window.addEventListener("keydown",key);return()=>window.removeEventListener("keydown",key)},[]);
  const jobs=useMemo(()=>!data?[]:priority==="all"?data.jobs:data.jobs.filter((job)=>job.status===priority),[data,priority]);
  const results=useMemo(()=>{if(!data||!query.trim())return[];const q=query.toLowerCase();return[...data.jobs.map((x)=>({id:`j${x.id}`,label:x.name,detail:x.client,path:route(`/projects/${x.id}`),icon:BriefcaseBusiness})),...data.clients.map((x)=>({id:`c${x.id}`,label:x.name,detail:x.email||x.detail,path:route(`/client-list/${x.id}`),icon:Users})),...data.estimates.map((x)=>({id:`e${x.id}`,label:x.number,detail:x.client,path:route(`/quotes?preview=${x.id}`),icon:FileText}))].filter((x)=>`${x.label} ${x.detail}`.toLowerCase().includes(q)).slice(0,7)},[data,query,route]);
  if(!data)return <main className="zrd-page"><Loading/></main>;
  const atRisk=data.jobs.filter((j)=>j.status==="at-risk"||j.status==="delayed").length, pending=data.payments.reduce((sum,p)=>sum+p.amount,0), unread=notifications.filter((n)=>!n.isRead).length;
  const displayName=[user.firstName,user.lastName].filter(Boolean).join(" ")||"Administrator", roleName=userRoleName(user), hour=new Date().getHours(), greeting=hour<12?"Good Morning":hour<18?"Good Afternoon":"Good Evening", company=demoMode?DEMO_COMPANY:branding?.companyName?.trim()||"ZODO CRM";
  const metrics=[{label:"Total Jobs",value:String(data.projectsCount),trend:"Live",detail:"current workspace",icon:Grid3X3,tone:"purple" as Tone,path:"/projects"},{label:"Jobs At Risk",value:String(atRisk),trend:atRisk?"Needs attention":"Clear",detail:"current workload",icon:Flame,tone:"red" as Tone,path:"/projects"},{label:"Estimate Queue",value:String(data.estimates.length),trend:"Active",detail:"drafts and sent",icon:ClipboardList,tone:"orange" as Tone,path:"/quotes"},{label:"Inspections",value:String(data.inspections.length),trend:"Scheduled",detail:"property visits",icon:CheckCircle2,tone:"green" as Tone,path:"/inspections"},{label:"Pending Payments",value:money(pending),trend:`${data.payments.length} open`,detail:"awaiting collection",icon:DollarSign,tone:"blue" as Tone,path:"/invoice"}];
  const readAll=async()=>{if(!unread)return;if(!demoMode)await markAllAsRead();setNotifications((rows)=>rows.map((row)=>({...row,isRead:true})));toast({title:"Notifications updated",description:"All notifications are marked as read."})};
  return <div className="zrd-page" data-testid="roofing-dashboard">
    <header className="zrd-topbar"><button className="zrd-grid-button" aria-label="Open applications"><Grid3X3 size={17}/></button>
      <div className="zrd-search"><Search size={16}/><input ref={searchRef} value={query} onFocus={()=>setSearchOpen(true)} onChange={(e)=>{setQuery(e.target.value);setSearchOpen(true)}} placeholder="Search jobs, clients, codes..." aria-label="Search dashboard"/><kbd>Ctrl + K</kbd>
        <AnimatePresence>{searchOpen&&query.trim()?<motion.div className="zrd-search-results" initial={{opacity:0,y:-5}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-5}}>{results.length?results.map((result)=><button key={result.id} onClick={()=>{navigate(result.path);setSearchOpen(false)}}><result.icon size={15}/><span><strong>{result.label}</strong><small>{result.detail}</small></span></button>):<p>No matching jobs, clients, or estimates.</p>}</motion.div>:null}</AnimatePresence>
      </div>
      <div className="zrd-top-actions"><label className="zrd-filter"><SlidersHorizontal size={15}/><select value={priority} onChange={(e)=>setPriority(e.target.value)} aria-label="Filter jobs by priority"><option value="all">All Priorities</option><option value="at-risk">At Risk</option><option value="delayed">Delayed</option><option value="on-track">On Track</option><option value="completed">Completed</option></select><ChevronDown size={12}/></label><button className="zrd-create" aria-label="Create Roofing Job" title="Create Roofing Job" onClick={()=>navigate(route("/projects/add"))}><Plus size={15}/><span>Create Roofing Job</span></button><WorkspaceThemeToggle className="zrd-theme-toggle" />
        <div className="zrd-anchor"><button className="zrd-icon-button" onClick={()=>setNoticeOpen(!noticeOpen)} aria-label="Open notifications"><Bell size={18}/>{unread?<b>{unread}</b>:null}</button><AnimatePresence>{noticeOpen?<motion.div className="zrd-notices" initial={{opacity:0,y:7}} animate={{opacity:1,y:0}} exit={{opacity:0,y:7}}><div><strong>Notifications</strong><button onClick={()=>void readAll()}>Mark all read</button></div>{notifications.length?notifications.slice(0,5).map((note)=><button key={note.id} onClick={()=>navigate(route(note.actionUrl||note.link||"/notifications"))}><i className={note.isRead?"read":""}/><span><strong>{note.title}</strong><small>{note.message}</small></span></button>):<p>No notifications right now.</p>}<button className="all" onClick={()=>navigate(route("/notifications"))}>View all notifications</button></motion.div>:null}</AnimatePresence></div>
        <div className="zrd-profile zrd-anchor"><button onClick={()=>setProfileOpen(!profileOpen)}><span><strong>{displayName}</strong><small>{roleName}</small></span><i>{initials(displayName)}<b/></i></button><AnimatePresence>{profileOpen?<motion.div className="zrd-profile-menu" initial={{opacity:0,y:7}} animate={{opacity:1,y:0}} exit={{opacity:0,y:7}}><div><strong>{displayName}</strong><small>{user.email||company}</small></div><button onClick={()=>navigate(route("/profile"))}>Profile settings</button><button onClick={()=>navigate(route("/settings"))}>Workspace settings</button></motion.div>:null}</AnimatePresence></div>
      </div>
    </header>
    <main className="zrd-content">{demoMode?<div className="sr-only" aria-label="Complete demo workspace metrics">{demoDashboardMetrics.map((metric)=><span key={metric.id} data-testid={`demo-metric-${metric.id}`}>{metric.label}: {metric.value}</span>)}</div>:null}<section className="zrd-title"><div><h1>{greeting}, {user.firstName||"Administrator"} <span>👋</span></h1><p>Here&apos;s what&apos;s happening with your roofing business today.</p></div><div className="zrd-anchor"><button className="zrd-estimate" onClick={()=>setEstimateOpen(!estimateOpen)}><Send size={14}/><span>Send estimate?</span><ChevronDown size={12}/></button><AnimatePresence>{estimateOpen?<motion.div className="zrd-estimate-menu" initial={{opacity:0,y:5}} animate={{opacity:1,y:0}} exit={{opacity:0,y:5}}><button onClick={()=>navigate(route("/quotes?action=create"))}><FileText size={14}/>New Estimate</button><button onClick={()=>navigate(route("/letterbox"))}><Send size={14}/>Email Client</button><button onClick={()=>navigate(route("/quotes"))}><ClipboardList size={14}/>Estimate History</button></motion.div>:null}</AnimatePresence></div></section>
      <section className="zrd-kpis">{metrics.map((metric,index)=><motion.button key={metric.label} className="zrd-kpi" initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} transition={{delay:index*.04}} onClick={()=>navigate(route(metric.path))}><div><span>{metric.label}</span><i style={accents[metric.tone]}><metric.icon size={15}/></i></div><p><strong>{metric.value}</strong><b style={{color:accessibleAccentText[metric.tone]}}>{metric.trend}</b><small>{metric.detail}</small></p><svg viewBox="0 0 240 40" preserveAspectRatio="none"><path d={sparks[index]} fill="none" stroke={accents[metric.tone].color} strokeWidth="1.7" strokeLinecap="round"/></svg></motion.button>)}</section>
      <section className="zrd-primary"><div className="zrd-panel"><PanelHeader icon={BriefcaseBusiness} tone="purple" title="Active Jobs" subtitle="Production work already sold and scheduled" action="View Jobs" onAction={()=>navigate(route("/projects"))}/><div className="zrd-job-grid">{jobs.length?jobs.slice(0,4).map((job,index)=><article className="zrd-job" key={job.id}><header><div><strong>{job.name}</strong><small>{job.client}</small></div><div><span className={`is-${job.status}`}>{job.statusLabel}</span><button aria-label={`Edit ${job.name}`} onClick={()=>navigate(route(`/projects/${job.id}/edit`))}><EllipsisVertical size={14}/></button></div></header><section><div><p><MapPin size={13}/><span>Location</span><strong>{job.address}</strong></p><p><CircleDollarSign size={13}/><span>Value</span><strong>{money(job.value)}</strong></p><p><Users size={13}/><span>Crew</span><strong>{job.crew}</strong></p><p><CalendarCheck2 size={13}/><span>Deadline</span><strong>{job.deadline}</strong></p></div><i className={`tone-${index%4}`}><BriefcaseBusiness size={28}/></i></section><footer><span>{job.category}</span><button onClick={()=>navigate(route(`/projects/${job.id}`))}>View Job<ExternalLink size={11}/></button></footer></article>):<Empty icon={BriefcaseBusiness} text="No jobs match this filter." action="Create roofing job" onAction={()=>navigate(route("/projects/add"))}/>}</div></div>
        <div className="zrd-panel"><PanelHeader icon={Users} tone="blue" title="Recent Clients" subtitle="Recent homeowners and commercial accounts" action="View Clients" onAction={()=>navigate(route("/client-list"))}/><div className="zrd-clients">{data.clients.length?data.clients.slice(0,5).map((client,index)=><article key={client.id}><i className={`tone-${index%4}`}>{initials(client.name)}</i><div><strong>{client.name}</strong><small>{client.detail}</small><section>{client.phone?<a href={`tel:${client.phone}`}><Phone size={12}/>Call</a>:<button onClick={()=>navigate(route(`/client-list/${client.id}`))}><Phone size={12}/>Call</button>}<button onClick={()=>navigate(route(`/quotes?action=create&clientId=${client.id}`))}><FileText size={12}/>Send Estimate</button><button onClick={()=>navigate(route(`/projects?clientId=${client.id}`))}><BriefcaseBusiness size={12}/>View Jobs</button></section></div><button className="send" aria-label={`Send estimate to ${client.name}`} onClick={()=>navigate(route(`/quotes?action=create&clientId=${client.id}`))}><Send size={13}/></button></article>):<Empty icon={Users} text="No clients yet" action="Add client" onAction={()=>navigate(route("/client-list/add"))}/>}</div></div>
      </section>
      <section className="zrd-secondary"><QueuePanel title="Estimate Queue" subtitle="Drafts and sent estimates ready for follow-up" icon={ClipboardList} tone="purple" onAll={()=>navigate(route("/quotes"))}>{data.estimates.length?data.estimates.slice(0,4).map((item)=><QueueRow key={item.id} icon={FileText} tone="purple" title={item.client} detail={`${item.number} · ${item.status}`} value={money(item.amount)} meta={`Valid ${item.validUntil}`} onClick={()=>navigate(route(`/quotes?preview=${item.id}`))}/>):<Empty icon={FileText} text="No estimates in the queue" action="Create estimate" onAction={()=>navigate(route("/quotes?action=create"))}/>}</QueuePanel>
        <QueuePanel title="Inspections" subtitle="Upcoming inspections and property visits" icon={CalendarCheck2} tone="green" onAll={()=>navigate(route("/inspections"))}>{data.inspections.length?data.inspections.slice(0,4).map((item)=><QueueRow key={item.id} icon={CalendarCheck2} tone="green" title={item.client} detail={item.address} value={item.time} meta={item.date} onClick={()=>navigate(route(`/inspections/${item.id}`))}/>):<Empty icon={CalendarCheck2} text="No inspections scheduled" action="Schedule inspection" onAction={()=>navigate(route("/inspections/new"))}/>}</QueuePanel>
        <QueuePanel title="Pending Payments" subtitle="Invoices waiting for payment or collection" icon={CircleDollarSign} tone="blue" onAll={()=>navigate(route("/invoice"))}>{data.payments.length?data.payments.slice(0,4).map((item)=><QueueRow key={item.id} icon={CircleDollarSign} tone="blue" title={item.client} detail={`${item.number} · Due ${item.dueDate}`} value={money(item.amount)} meta={item.overdue?"Overdue":"Pending"} overdue={item.overdue} onClick={()=>navigate(route(`/invoice/${item.id}`))}/>):<Empty icon={CheckCircle2} text="No pending payments right now."/>}</QueuePanel>
      </section>
    </main><footer className="zrd-footer"><span>© {new Date().getFullYear()} ZODO CRM. All rights reserved.</span><div><button onClick={()=>navigate("/privacy-policy")}>Privacy Policy</button><button onClick={()=>navigate("/terms-of-service")}>Terms of Service</button></div></footer>
  </div>;
}

function Empty({icon:Icon,text,action,onAction}:{icon:ElementType;text:string;action?:string;onAction?:()=>void}){return <div className="zrd-empty"><Icon size={25}/><strong>{text}</strong>{action?<button onClick={onAction}>{action}</button>:null}</div>}
function QueuePanel({title,subtitle,icon,tone,onAll,children}:{title:string;subtitle:string;icon:ElementType;tone:Tone;onAll:()=>void;children:React.ReactNode}){return <div className="zrd-panel"><PanelHeader icon={icon} tone={tone} title={title} subtitle={subtitle} action="View all" onAction={onAll}/><div className="zrd-queue">{children}</div></div>}
function QueueRow({icon:Icon,tone,title,detail,value,meta,overdue,onClick}:{icon:ElementType;tone:Tone;title:string;detail:string;value:string;meta:string;overdue?:boolean;onClick:()=>void}){return <button className="zrd-queue-row" onClick={onClick}><i style={accents[tone]}><Icon size={15}/></i><span><strong>{title}</strong><small>{detail}</small></span><span><strong>{value}</strong><small className={overdue?"overdue":""}>{meta}</small></span></button>}
