export interface CrudSeed {
  id: string;
  taskTitle: string;
  taskUpdatedTitle: string;
  clientName: string;
  clientUpdatedName: string;
  quoteTitle: string;
  quoteUpdatedTitle: string;
  email: string;
  phone: string;
}

function compactTimestamp(value: Date): string {
  return value.toISOString().replace(/[-:TZ.]/g, "").slice(0, 14);
}

export function createCrudSeed(prefix = "pw"): CrudSeed {
  const id = `${prefix}-${compactTimestamp(new Date())}`;

  return {
    id,
    taskTitle: `${id} task`,
    taskUpdatedTitle: `${id} task updated`,
    clientName: `${id} client`,
    clientUpdatedName: `${id} client updated`,
    quoteTitle: `${id} quote`,
    quoteUpdatedTitle: `${id} quote updated`,
    email: `${id}@example.test`,
    phone: "+1 (416) 555-0199",
  };
}
