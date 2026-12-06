type SearchableLead = {
  firstName?: string;
  lastName?: string;
  email?: string;
  companyName?: string;
  jobTitle?: string;
  phone?: string;
};

export function matchesLeadSearch(lead: SearchableLead, search: string): boolean {
  const query = search.trim().toLowerCase().replace(/\s+/g, " ");
  if (!query) return true;
  const fields = [
    [lead.firstName, lead.lastName].filter(Boolean).join(" "),
    lead.email, lead.companyName, lead.jobTitle, lead.phone,
  ];
  return fields.some(value => value?.toLowerCase().replace(/\s+/g, " ").includes(query));
}
