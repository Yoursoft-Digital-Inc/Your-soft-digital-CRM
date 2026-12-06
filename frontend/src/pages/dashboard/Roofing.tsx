// Roofing-only dashboard sections, built from the template's own parts
// (Card, CardHead, Segmented, chips, agenda rows) so they sit naturally next
// to the ported template cards. The job cards carry the house artwork the
// roofing dashboard has always shown.
import Icon from "@/components/planora/tpl/Icon";
import { Card, CardHead, Logo, Segmented } from "@/components/planora/tpl/ui";
import { usd } from "@/components/planora/tpl/format";

const HOUSES = [
  "/assets/zodo-reference/purple-roof-house.svg",
  "/assets/zodo-reference/orange-roof-house.svg",
];

export const houseFor = (index: number) => HOUSES[index % HOUSES.length];

const STATUS_TONE: Record<string, string> = { "on-track": "green", "at-risk": "amber", delayed: "red", completed: "blue" };

export interface RoofJob {
  id: string;
  name: string;
  client: string;
  address: string;
  value: number;
  crew: string;
  deadline: string;
  category: string;
  status: string;
  statusLabel: string;
}

/* ---------------- Active jobs (house cards) ---------------- */
export function ActiveJobsSection({ d, jobs, filter, onFilter, onOpen, onEdit, onAll, onCreate }: {
  d: number;
  jobs: RoofJob[];
  filter: string;
  onFilter: (value: string) => void;
  onOpen: (job: RoofJob) => void;
  onEdit: ((job: RoofJob) => void) | null;
  onAll: () => void;
  onCreate: (() => void) | null;
}) {
  return (
    <section className="dash-jobs" aria-labelledby="dash-jobs-title">
      <header className="card-head rv" style={{ "--i": 0 }}>
        <div>
          <h3 id="dash-jobs-title">Active Jobs</h3>
          <p>Production work already sold and scheduled</p>
        </div>
        <div className="card-actions">
          <Segmented
            size="sm"
            label="Filter jobs by priority"
            value={filter}
            onChange={onFilter}
            items={[
              { value: "all", label: "All" },
              { value: "at-risk", label: "At risk" },
              { value: "delayed", label: "Delayed" },
              { value: "on-track", label: "On track" },
              { value: "completed", label: "Done" },
            ]}
          />
          <button type="button" className="link-btn" onClick={onAll}>
            View Jobs <Icon name="arrowRight" size={14} />
          </button>
        </div>
      </header>
      {jobs.length ? (
        <div className="rjobs">
          {jobs.map((job, i) => (
            <Card key={job.id} as="article" className="rjob" d={d + i * 70} data-testid="dashboard-job">
              <div className="rjob-art rv" style={{ "--i": 0 }}>
                <img src={houseFor(i)} alt="" loading="lazy" />
                <span className={`chip sm ${STATUS_TONE[job.status] ?? "muted"}`}>
                  <span className="chip-dot" />
                  {job.statusLabel}
                </span>
              </div>
              <div className="rjob-body">
                <div className="rjob-title rv" style={{ "--i": 1 }}>
                  <span>
                    <strong title={job.name}>{job.name}</strong>
                    <small>{job.client}</small>
                  </span>
                  {onEdit ? (
                    <button type="button" className="icon-btn sm" aria-label={`Edit ${job.name}`} onClick={() => onEdit(job)}>
                      <Icon name="edit" size={15} />
                    </button>
                  ) : null}
                </div>
                <dl className="rjob-facts rv" style={{ "--i": 2 }}>
                  <div><dt><Icon name="pin" size={13} /> Location</dt><dd title={job.address}>{job.address}</dd></div>
                  <div><dt><Icon name="dollar" size={13} /> Value</dt><dd>{usd(job.value)}</dd></div>
                  <div><dt><Icon name="users" size={13} /> Crew</dt><dd title={job.crew}>{job.crew}</dd></div>
                  <div><dt><Icon name="calendar" size={13} /> Deadline</dt><dd>{job.deadline}</dd></div>
                </dl>
                <footer className="rjob-foot rv" style={{ "--i": 3 }}>
                  <span>{job.category}</span>
                  <button type="button" className="link-btn" onClick={() => onOpen(job)}>
                    View Job <Icon name="arrowUpRight" size={14} />
                  </button>
                </footer>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="rjobs-empty" d={d}>
          <div className="empty">
            <span className="empty-ic">
              <Icon name="briefcase" size={22} />
            </span>
            <strong>No jobs match this filter.</strong>
            {onCreate ? (
              <button type="button" className="btn accent sm" onClick={onCreate}>
                <Icon name="plus" size={15} /> Create roofing job
              </button>
            ) : null}
          </div>
        </Card>
      )}
    </section>
  );
}

/* ---------------- Agenda-style list card (estimates, inspections, payments, clients) ---------------- */
export interface QueueItem {
  id: string;
  title: string;
  meta: string;
  value?: string;
  sub?: string;
  overdue?: boolean;
  onClick: () => void;
  actions?: Array<{ label: string; icon: string; run: () => void }>;
}

export function QueueCard({ d, title, sub, icon, color, items, onAll, allLabel = "View all", empty, emptyAction, logo = false }: {
  d: number;
  title: string;
  sub: string;
  icon: string;
  color: string;
  items: QueueItem[];
  onAll: () => void;
  allLabel?: string;
  empty: string;
  emptyAction?: { label: string; run: () => void } | null;
  logo?: boolean;
}) {
  return (
    <Card className="dash-list-card" d={d}>
      <CardHead title={title} sub={sub}>
        <button type="button" className="link-btn" onClick={onAll}>
          {allLabel} <Icon name="arrowRight" size={14} />
        </button>
      </CardHead>
      {items.length ? (
        <div className="agenda">
          {items.map((it, i) => (
            <div key={it.id} className="ag" style={{ "--i": i }}>
              <button type="button" className="ag-row" onClick={it.onClick}>
                {logo ? (
                  <Logo item={{ name: it.title }} size={40} />
                ) : (
                  <span className="ag-ic" style={{ "--tc": color }}>
                    <Icon name={icon} size={18} />
                  </span>
                )}
                <span className="ag-txt">
                  <strong>{it.title}</strong>
                  <small>{it.meta}</small>
                </span>
                {it.value ? (
                  <span className="rq-val">
                    <b className="dash-amount">{it.value}</b>
                    {it.sub ? <small className={it.overdue ? "is-overdue" : undefined}>{it.sub}</small> : null}
                  </span>
                ) : null}
              </button>
              {it.actions?.length ? (
                <div className="rq-actions">
                  {it.actions.map((a) => (
                    <button key={a.label} type="button" className="chip sm" onClick={a.run}>
                      <Icon name={a.icon} size={12} /> {a.label}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      ) : (
        <div className="empty">
          <span className="empty-ic">
            <Icon name={icon} size={22} />
          </span>
          <strong>{empty}</strong>
          {emptyAction ? (
            <button type="button" className="btn soft sm" onClick={emptyAction.run}>
              {emptyAction.label}
            </button>
          ) : null}
        </div>
      )}
    </Card>
  );
}
