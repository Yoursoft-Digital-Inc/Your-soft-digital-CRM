import { useState } from "react";
import { BarChart3, CircleDollarSign, Inbox, LayoutGrid, List, Plus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from "recharts";
import { CheckCircle2, FileText, Mail } from "lucide-react";
import { AvatarStack, Bulkbar, CardHead, Chip, CountUp, Delta, Empty, FactGrid, FilterChip, KpiCard, Locked, LogoMark, MiniBars, MultiRing, PageHead, Ring, SearchPill, Segmented, Sparkline, StatusChip, Stepper, Timeline, Toolbar, chartAxis, chartGrid, chartTooltip } from "@/components/ds";

const CHART = [{ m: "Jan", v: 42 }, { m: "Feb", v: 51 }, { m: "Mar", v: 48 }, { m: "Apr", v: 63 }, { m: "May", v: 58 }, { m: "Jun", v: 74 }];

const ACCENTS = ["purple", "blue", "teal", "rose", "orange"] as const;

/** Dev-only design-system gallery (route /dev/ui, not built into production routes). */
export default function UiGallery() {
  const [view, setView] = useState<"grid" | "list">("grid");
  const [range, setRange] = useState<"week" | "month" | "year">("month");
  const [step, setStep] = useState(1);
  const [accent, setAccent] = useState<(typeof ACCENTS)[number]>("purple");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(3);
  const [kpi, setKpi] = useState(1280);

  const applyAccent = (value: (typeof ACCENTS)[number]) => {
    setAccent(value);
    if (value === "purple") delete document.documentElement.dataset.accent;
    else document.documentElement.dataset.accent = value;
  };

  return (
    <TooltipProvider>
      <main className="min-h-screen bg-background px-6 py-8 text-foreground">
        <div className="mx-auto flex max-w-6xl flex-col gap-8 ds-stagger">
          <PageHead
            eyebrow="Design system"
            title="Planora UI gallery"
            subtitle="Every shared primitive in its theme styling. Toggle dark mode and accents to check contrast."
            actions={
              <>
                <Button variant="outline" onClick={() => document.documentElement.classList.toggle("dark")}>Toggle dark</Button>
                <Segmented aria-label="Accent" value={accent} onChange={applyAccent} size="sm" options={ACCENTS.map((value) => ({ value, label: value }))} />
              </>
            }
          />

          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard label="Revenue" value="$84,210" icon={<CircleDollarSign />} delta={12.4} hint="vs last month" />
            <KpiCard label="New leads" value="128" icon={<Users />} tone="info" delta={-3.2} hint="vs last month" onClick={() => undefined} />
            <KpiCard label="Win rate" value="38%" icon={<BarChart3 />} tone="success" delta={4} active onClick={() => undefined} />
            <KpiCard label="Open tickets" value="7" icon={<Inbox />} tone="warning" hint="2 overdue" />
          </section>

          <Card className="p-6">
            <CardHead title="Buttons" subtitle="variants and sizes" icon={<Plus />} />
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button>Primary</Button>
              <Button variant="solid">Solid</Button>
              <Button variant="soft">Soft</Button>
              <Button variant="outline">Outline</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="destructive">Delete</Button>
              <Button variant="link">Link</Button>
              <Button size="sm">Small</Button>
              <Button size="icon" aria-label="Add"><Plus /></Button>
              <Button disabled>Disabled</Button>
            </div>
          </Card>

          <Card className="p-6">
            <CardHead title="Chips and badges" />
            <div className="mt-4 flex flex-wrap gap-2">
              {(["primary", "success", "warning", "danger", "info", "neutral", "pink", "teal"] as const).map((tone) => (
                <Chip key={tone} tone={tone} dot>{tone}</Chip>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Badge>Default</Badge>
              <Badge variant="secondary">Secondary</Badge>
              <Badge variant="soft">Soft</Badge>
              <Badge variant="success">Paid</Badge>
              <Badge variant="warning">Pending</Badge>
              <Badge variant="danger">Overdue</Badge>
              <Badge variant="info">Sent</Badge>
              <Badge variant="outline">Outline</Badge>
            </div>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-6">
              <CardHead title="Form controls" />
              <div className="mt-4 grid gap-3">
                <Input placeholder="Search clients…" />
                <Select defaultValue="new">
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="new">New</SelectItem>
                    <SelectItem value="qualified">Qualified</SelectItem>
                    <SelectItem value="won">Won</SelectItem>
                  </SelectContent>
                </Select>
                <Textarea placeholder="Notes" />
                <label className="flex items-center gap-2 text-sm"><Checkbox defaultChecked /> Send confirmation email</label>
                <label className="flex items-center gap-2 text-sm"><Switch defaultChecked /> Auto-assign leads</label>
              </div>
            </Card>
            <Card className="p-6">
              <CardHead title="Navigation" />
              <div className="mt-4 flex flex-col gap-4">
                <Segmented<"grid" | "list"> aria-label="View" value={view} onChange={setView} options={[{ value: "grid", label: "Grid", icon: <LayoutGrid className="h-3.5 w-3.5" /> }, { value: "list", label: "List", icon: <List className="h-3.5 w-3.5" /> }]} />
                <Segmented<"week" | "month" | "year"> aria-label="Range" value={range} onChange={setRange} options={[{ value: "week", label: "Week" }, { value: "month", label: "Month" }, { value: "year", label: "Year" }]} />
                <Tabs defaultValue="overview">
                  <TabsList><TabsTrigger value="overview">Overview</TabsTrigger><TabsTrigger value="activity">Activity</TabsTrigger><TabsTrigger value="files">Files</TabsTrigger></TabsList>
                  <TabsContent value="overview" className="text-sm text-muted-foreground">Overview content</TabsContent>
                </Tabs>
                <Stepper steps={[{ label: "Details" }, { label: "Property" }, { label: "Review" }]} current={step} onStepClick={setStep} />
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => setStep((s) => Math.max(0, s - 1))}>Back</Button>
                  <Button size="sm" onClick={() => setStep((s) => Math.min(2, s + 1))}>Next</Button>
                </div>
              </div>
            </Card>
          </div>

          <Card className="p-6">
            <CardHead title="Overlays" />
            <div className="mt-4 flex flex-wrap gap-2">
              <Dialog>
                <DialogTrigger asChild><Button variant="outline">Open dialog</Button></DialogTrigger>
                <DialogContent>
                  <DialogHeader><DialogTitle>Create lead</DialogTitle><DialogDescription>Dialog styling preview.</DialogDescription></DialogHeader>
                  <Input placeholder="Full name" />
                  <DialogFooter><Button variant="outline">Cancel</Button><Button>Save lead</Button></DialogFooter>
                </DialogContent>
              </Dialog>
              <DropdownMenu>
                <DropdownMenuTrigger asChild><Button variant="outline">Menu</Button></DropdownMenuTrigger>
                <DropdownMenuContent><DropdownMenuItem>View</DropdownMenuItem><DropdownMenuItem>Edit</DropdownMenuItem><DropdownMenuSeparator /><DropdownMenuItem className="text-destructive">Delete</DropdownMenuItem></DropdownMenuContent>
              </DropdownMenu>
              <Tooltip><TooltipTrigger asChild><Button variant="ghost">Hover me</Button></TooltipTrigger><TooltipContent>Tooltip</TooltipContent></Tooltip>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <Table>
              <TableHeader><TableRow><TableHead>Client</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader>
              <TableBody>
                <TableRow><TableCell className="font-semibold">Maple Roofing</TableCell><TableCell><Chip tone="success" dot>Paid</Chip></TableCell><TableCell className="text-right tabular-nums">$4,200</TableCell></TableRow>
                <TableRow><TableCell className="font-semibold">Harbor Homes</TableCell><TableCell><Chip tone="warning" dot>Pending</Chip></TableCell><TableCell className="text-right tabular-nums">$1,860</TableCell></TableRow>
                <TableRow><TableCell className="font-semibold">Cedar Lane</TableCell><TableCell><Chip tone="danger" dot>Overdue</Chip></TableCell><TableCell className="text-right tabular-nums">$920</TableCell></TableRow>
              </TableBody>
            </Table>
          </Card>

          <Card className="p-6">
            <CardHead title="Data display" subtitle="status chips, deltas, sparklines, rings" actions={<Button size="sm" variant="soft" onClick={() => setKpi((v) => v + 137)}>Bump count</Button>} />
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {["paid", "overdue", "draft", "in_progress", "on_hold", "won", "lost", "qualified", "urgent"].map((status) => <StatusChip key={status} status={status} />)}
            </div>
            <div className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              <div><p className="text-xs font-semibold text-muted-foreground">Count up</p><p className="text-2xl font-extrabold"><CountUp value={kpi} /></p><div className="flex gap-1"><Delta value={8.2} /><Delta value={-3.4} /><Delta value={-3.4} invert /><Delta value={0} /></div></div>
              <div><p className="mb-2 text-xs font-semibold text-muted-foreground">Sparkline</p><Sparkline data={[4, 6, 5, 8, 7, 10, 9, 12]} /></div>
              <div><p className="mb-2 text-xs font-semibold text-muted-foreground">Mini bars</p><MiniBars data={[3, 5, 4, 7, 6, 9, 8]} /></div>
              <div className="flex items-center gap-4"><Ring value={72} /><MultiRing size={84} stroke={10} segments={[{ label: "Paid", value: 12, color: "hsl(var(--success))" }, { label: "Pending", value: 6, color: "hsl(var(--warning))" }, { label: "Overdue", value: 3, color: "hsl(var(--destructive))" }]} center={<span className="text-sm font-bold">21</span>} /></div>
            </div>
            <div className="mt-6 h-48">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={CHART}>
                  <defs><linearGradient id="g1" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="hsl(var(--chart-1))" stopOpacity={0.25} /><stop offset="100%" stopColor="hsl(var(--chart-1))" stopOpacity={0} /></linearGradient></defs>
                  <CartesianGrid {...chartGrid} />
                  <XAxis dataKey="m" {...chartAxis} />
                  <YAxis {...chartAxis} width={32} />
                  <ChartTooltip {...chartTooltip} />
                  <Area type="monotone" dataKey="v" stroke="hsl(var(--chart-1))" strokeWidth={2.5} fill="url(#g1)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-6">
              <CardHead title="People and facts" />
              <div className="mt-4 flex items-center gap-3"><LogoMark name="Sarah Johnson" /><LogoMark name="Maple Roofing" shape="tile" /><AvatarStack people={[{ name: "Alex Morgan" }, { name: "Priya Shah" }, { name: "Tom Lee" }, { name: "Dana Fox" }, { name: "Sam Wu" }, { name: "Ivy Chen" }]} /></div>
              <FactGrid className="mt-4" facts={[{ label: "Client", value: "Maple Roofing" }, { label: "Job value", value: "$18,750" }, { label: "Crew", value: "Crew A" }, { label: "Deadline", value: "Jul 9" }, { label: "Address", value: "12 Lakeshore Rd, Toronto ON", wide: true }]} />
            </Card>
            <Card className="p-6">
              <CardHead title="Timeline" />
              <Timeline className="mt-4" items={[{ id: "1", title: "Invoice paid", time: "2m ago", tone: "success", icon: <CheckCircle2 />, description: "INV-1042 · $4,200" }, { id: "2", title: "Estimate sent", time: "1h ago", tone: "primary", icon: <FileText /> }, { id: "3", title: "Email received", time: "Yesterday", tone: "info", icon: <Mail />, description: "Re: Roof inspection" }]} />
            </Card>
          </div>

          <Card className="p-6">
            <CardHead title="Toolbar, filters, bulk bar" />
            <Toolbar className="mt-4">
              <SearchPill value={search} onChange={setSearch} placeholder="Search leads…" />
              <FilterChip label="Status" value="Qualified" onRemove={() => undefined} />
              <FilterChip label="Owner" value="Me" onRemove={() => undefined} />
              <Button variant="ghost" size="sm">Clear all</Button>
            </Toolbar>
            <div className="mt-6"><Bulkbar count={selected} onClear={() => setSelected(0)}><Button size="sm" variant="ghost" className="rounded-full text-background hover:bg-background/10">Assign</Button><Button size="sm" variant="ghost" className="rounded-full text-background hover:bg-background/10">Export</Button></Bulkbar>{selected === 0 ? <Button size="sm" variant="outline" onClick={() => setSelected(3)}>Select 3 rows</Button> : null}</div>
          </Card>

          <Card className="overflow-hidden">
            <Locked locked title="Advanced reports" description="Upgrade to the Pro plan to unlock this report." action={<Button size="sm">Upgrade</Button>}>
              <div className="grid grid-cols-3 gap-4 p-6">{[1, 2, 3].map((n) => <div key={n} className="h-24 rounded-ds-sm bg-soft" />)}</div>
            </Locked>
          </Card>

          <Card><CardContent className="p-0"><Empty icon={<Inbox />} title="No invoices yet" description="Invoices you create will show up here." action={<Button size="sm"><Plus /> New invoice</Button>} /></CardContent></Card>
        </div>
      </main>
    </TooltipProvider>
  );
}
