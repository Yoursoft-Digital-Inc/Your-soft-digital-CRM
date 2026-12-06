export interface CrudSeed {
  id: string;
  taskTitle: string;
  taskUpdatedTitle: string;
  taskDescription: string;
  taskUpdatedDescription: string;
  clientName: string;
  clientUpdatedName: string;
  quoteTitle: string;
  quoteUpdatedTitle: string;
  leadName: string;
  email: string;
  phone: string;
  amount: string;
  address: string;
}

function compactTimestamp(value: Date): string {
  return value.toISOString().replace(/[-:TZ.]/g, "").slice(0, 14);
}

export function createCrudSeed(prefix = "pw"): CrudSeed {
  const id = `E2E_TEST_${prefix}_${compactTimestamp(new Date())}`;

  return {
    id,
    taskTitle: `${id} task`,
    taskUpdatedTitle: `${id} task updated`,
    taskDescription: `Created by Playwright for ${id}`,
    taskUpdatedDescription: `Updated by Playwright for ${id}`,
    clientName: `${id} client`,
    clientUpdatedName: `${id} client updated`,
    quoteTitle: `${id} estimate`,
    quoteUpdatedTitle: `${id} estimate updated`,
    leadName: `${id} lead`,
    email: `${id}@example.test`,
    phone: "+1 (416) 555-0199",
    amount: "1250",
    address: "123 Test St, Toronto, ON",
  };
}
