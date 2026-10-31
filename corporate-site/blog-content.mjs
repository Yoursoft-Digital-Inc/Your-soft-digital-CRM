// Editorial content for www.zodo.ca. Product availability is deliberately not implied by workflow advice.
export const blogPosts = [
  {
    slug: "crm-for-small-business", title: "A Practical CRM Guide for Small Business Owners", category: "CRM",
    description: "Build a useful CRM process around customer records, clear ownership, and the next action instead of adding more administration.",
    image: "sales-blog-zodo.png", imageAlt: "Illustration of an organised sales workflow",
    intro: "A customer relationship management system should answer three everyday questions: who are we helping, what have we promised, and what happens next? For a small business, that clarity matters more than a long feature list. Start with the work your team needs to coordinate, then organise your CRM around it.",
    sections: [
      { heading: "Map one real customer journey", paragraphs: [
        "Choose a recent customer and reconstruct the journey from their first enquiry to the last follow-up. Note where information arrived, who handled it, and where somebody had to ask for an update. Include the awkward parts: an estimate stored in an inbox, a changed appointment, or a promise that never reached the delivery team.",
        "Turn that journey into a short sequence of milestones. A service business might use enquiry, qualification, assessment, proposal, decision, and delivery. These are working definitions, not universal rules. Each milestone should explain what has happened and what evidence is needed before the opportunity moves forward. Avoid adding stages simply because another company uses them.",
      ] },
      { heading: "Keep the first record deliberately small", paragraphs: [
        "A useful starting record includes the customer or company name, a reliable contact method, the source of the enquiry, the requested service, an owner, and a dated next action. Add fields only when someone can explain how the information changes a decision. A field that nobody uses becomes another opportunity for inconsistent data.",
        "Separate the customer from the opportunity. One customer may request several jobs over time, and each job can have a different scope, value, or schedule. Keeping the relationship history together while tracking each opportunity separately helps the team avoid duplicate contacts and confusion over which proposal a customer has accepted.",
      ] },
      { heading: "Make ownership and follow-through visible", paragraphs: [
        "Assign one accountable owner to each open opportunity, even when several colleagues contribute. Ownership does not mean doing every task personally. It means ensuring that the next action has a person and a date. If an owner is absent, decide who covers their records before customers have to chase an unanswered message.",
        "Use a short daily review to find overdue actions, unassigned enquiries, and records without a next step. The purpose is to unblock work, not to demand a presentation from every team member. Review a few real examples together so that the team develops a shared understanding of what a complete record looks like.",
      ] },
      { heading: "Introduce the system through a small pilot", paragraphs: [
        "Start with one team or one type of enquiry. Agree on the minimum fields, stage definitions, and follow-up routine before importing years of history. During the pilot, ask users where they are entering the same information twice and which screens they need during a real customer conversation. Remove friction before expanding the process.",
        "Evaluate the result using operational evidence: can a colleague pick up a record without asking for context, are promised callbacks visible, and can a manager identify stalled work? When exploring ZODO, bring this actual workflow to a demo. Ask the team to show the relevant steps and confirm current feature availability rather than relying on a generic tour.",
      ], items: ["Choose one customer journey.", "Agree on required fields and stage definitions.", "Assign an owner and next action to each open record.", "Review the pilot before expanding to another team."] },
    ],
  },
  {
    slug: "sales-pipeline-stages", title: "Sales Pipeline Stages That Reflect How Your Team Actually Sells", category: "Sales",
    description: "Define practical sales stages, clear exit criteria, and a review routine that reveals stalled opportunities without inflating your pipeline.",
    image: "sales-blog-zodo.png", imageAlt: "Sales pipeline planning illustration",
    intro: "A pipeline is useful when its stages describe observable progress. It becomes misleading when each salesperson interprets the labels differently. The goal is not to make every opportunity look active. It is to show what is known, what remains uncertain, and what action could move a genuine opportunity forward.",
    sections: [
      { heading: "Define stages through evidence", paragraphs: [
        "Start with a small number of stages that match your sales process. For example: new enquiry, qualified, assessment completed, proposal sent, decision pending, and won or lost. For each stage, write one sentence describing the evidence required to enter it. A completed conversation is evidence; feeling optimistic about a prospect is not.",
        "A qualified opportunity might require a confirmed need, an appropriate service area, and an agreed next conversation. Proposal sent should mean that a specific version reached the intended recipient, not that somebody started drafting it. Keep the definitions close to the working pipeline so new team members do not have to learn them through guesswork.",
      ] },
      { heading: "Separate activities from customer progress", paragraphs: [
        "Calling a prospect is an activity. Learning that the prospect has approved the scope is progress. If every activity becomes a stage, the pipeline quickly fills with labels such as called once, emailed twice, and waiting again. Keep calls and reminders as tasks or notes, and reserve stages for meaningful changes in the opportunity.",
        "Consider a contractor who sends an estimate and then revises it after a customer requests a different material. The opportunity may remain in proposal or decision pending while the version changes. Record the revision, decision-maker, and next review date instead of moving the deal forward just because another document was sent.",
      ] },
      { heading: "Give stalled opportunities a clear treatment", paragraphs: [
        "For each open opportunity, maintain a next action and its due date. Review opportunities with no scheduled action or unusually long time in a stage. The useful question is what information or decision is missing. Sometimes the next step is a clarification call; sometimes the customer has postponed the project and the record should leave the active forecast.",
        "Do not hide indefinitely inactive opportunities inside an apparently healthy pipeline. Agree when to mark a deal lost, move it into a separate nurture process, or schedule a future check-in. Capture a practical reason such as timing, scope mismatch, no response, or another provider selected. Avoid reasons that blame the customer without explaining what happened.",
      ] },
      { heading: "Run a review that produces decisions", paragraphs: [
        "A weekly pipeline review should focus on exceptions rather than reading every record aloud. Look at overdue next steps, high-value deals without confirmed decision dates, and proposals that need input from another team. End each discussion with a named owner and a specific action. If the meeting creates no decisions, simplify the agenda.",
        "Keep stage definitions stable long enough to compare results, and document changes when the process genuinely evolves. Otherwise, a better conversion rate may reflect relabelling rather than better selling. Review a small sample of won and lost opportunities each month to check whether the stage criteria still describe reality and whether the records contain enough detail for someone else to understand them.",
      ], items: ["Write an entry rule for every stage.", "Keep activities separate from milestones.", "Record the next action and decision date.", "Review stalled opportunities instead of carrying them indefinitely."] },
    ],
  },
  {
    slug: "lead-follow-up-process", title: "Build a Lead Follow-Up Process Your Team Can Maintain", category: "Sales",
    description: "Create a manageable lead follow-up routine with clear ownership, useful messages, next-action dates, and sensible stop conditions.",
    image: "sales-blog-zodo.png", imageAlt: "Illustration of lead management and follow-up",
    intro: "Following up consistently does not mean sending the same message until someone replies. A good process makes each contact relevant, gives the customer an easy next step, and tells your team when to continue, pause, or stop. It also prevents a promising enquiry from depending on one person's memory.",
    sections: [
      { heading: "Capture the context before contacting anyone", paragraphs: [
        "Record what the person asked for, where the enquiry came from, and how they prefer to be contacted. An enquiry about an urgent repair needs a different response from a request to discuss a project next season. Confirm the details already available before asking the customer to repeat information they submitted in a form.",
        "Assign an owner when the lead arrives and create a realistic first-response task. The right response window depends on staffing, opening hours, and the service involved. Avoid promising round-the-clock attention if the team cannot deliver it. A clear acknowledgement and an honest expectation are more useful than a fast but vague message.",
      ] },
      { heading: "Give every message a purpose", paragraphs: [
        "A first reply can confirm the request and ask for the one detail needed to proceed. A later message might clarify an estimate, offer appointment options, or explain a change in scope. If the only reason for a message is that another day has passed, consider whether it will genuinely help the recipient make a decision.",
        "For example: 'You mentioned a leak near the rear addition. Could you confirm whether there is safe access from the driveway? That will help us prepare for the assessment.' This is more useful than a generic checking-in email because it connects the conversation to the customer's situation and makes the requested response specific.",
      ] },
      { heading: "Use a cadence as a starting point", paragraphs: [
        "Create a small sequence that your team can adjust rather than a rigid schedule applied to everyone. One enquiry may need a follow-up after a proposed appointment; another may require contact only after the customer returns from travel. Record that context so an automated reminder does not contradict an agreement made during a call.",
        "Set stop conditions before enabling any automated outreach. A reply, a booked assessment, a request not to be contacted, or a closed opportunity should trigger a review of pending messages. Honour stated communication preferences, and obtain appropriate advice on consent requirements for the channels and locations you use. A CRM workflow is not a substitute for those obligations.",
      ] },
      { heading: "Review the queue, not just the message count", paragraphs: [
        "Begin the day with overdue actions, new enquiries without an owner, and customers waiting for a promised answer. When an action is completed, record the outcome and schedule the next meaningful step. Notes such as 'called' are less useful than 'customer requested a revised scope by Thursday; Morgan owns the revision'.",
        "Measure whether customers reach a useful next step, not simply how many messages were sent. Sample unanswered leads to see whether the request was clear, the contact details were correct, and the timing matched the customer's situation. Improve the templates and handoff rules using those observations. More activity is not automatically a better customer experience.",
      ], items: ["Capture the request and preferred channel.", "Assign one owner and a realistic response task.", "Make each message useful and specific.", "Pause outreach when the customer's status or preferences change."] },
    ],
  },
  {
    slug: "crm-automation-workflows", title: "Five CRM Workflows Worth Automating First", category: "Automation",
    description: "Choose practical CRM automations for assignments, reminders, handoffs, missing information, and overdue work, with safeguards for each.",
    image: "automation_blog-zodo.png", imageAlt: "Illustration of connected business automation tasks",
    intro: "The best first automation is usually a small, predictable handoff that people already understand. Automating an unclear process can spread mistakes faster. Before configuring a workflow, define its trigger, required information, action, accountable owner, and exception path. Then test it with realistic records before relying on it during a busy day.",
    sections: [
      { heading: "1. Route new enquiries to an accountable owner", paragraphs: [
        "An assignment rule can direct a new enquiry by territory, service type, or team availability. Keep the initial rule set short and provide a fallback queue for records that do not match. An unrecognised postal code or a missing service field should create visible work for someone to review, not cause the enquiry to disappear.",
        "Test duplicate submissions and absent team members before enabling the rule. Decide whether an existing customer should stay with their current owner and whether reassignment should notify both people. Avoid letting the same form submission create several parallel opportunities unless that behaviour is intentional and somebody understands how those records will be reconciled.",
      ] },
      { heading: "2. Remind people about agreed next steps", paragraphs: [
        "Use reminders for commitments that already have an owner and a date: a callback, a scope review, or an appointment confirmation. Start with internal reminders before automatic customer messages. They are easier to review and help you learn whether the underlying dates and statuses are reliable enough for a customer-facing workflow.",
        "A reminder should become irrelevant when the work is completed or rescheduled. Test what happens when a due date changes, an opportunity closes, or a customer replies. Without those stop conditions, an otherwise useful workflow can send confusing prompts after the situation has already been resolved. Keep the source record accessible from the reminder.",
      ] },
      { heading: "3. Prepare a handoff; 4. Flag missing information", paragraphs: [
        "When a proposal is accepted, an internal handoff task can prompt the delivery team to confirm scope, access, materials, and scheduling constraints. The automation should prepare the review, not assume that every accepted proposal is immediately ready to start. Include a person who is responsible for approving the move from sales into delivery.",
        "A second useful workflow flags missing information at a defined milestone. For example, a proposed job might need a site contact and an accepted scope before scheduling. Make the alert specific: identify the missing field, explain which step is blocked, and name the person who can resolve it. Repeated generic warnings quickly become background noise.",
      ] },
      { heading: "5. Escalate overdue work without creating noise", paragraphs: [
        "An escalation can bring an overdue task to a team lead when the owner has not resolved it within an agreed window. Use the urgency of the work to choose that window. A missed safety-related coordination step and a routine housekeeping task should not generate identical alerts. Escalation should help somebody act, not merely add recipients.",
        "Maintain a simple workflow register with the purpose, owner, trigger, exclusions, and review date of each automation. During testing, include incomplete records, repeated events, changes of ownership, and cancellations. Confirm which automation capabilities and integrations are currently available in your ZODO setup before promising a particular outcome to customers or designing a process that depends on it.",
      ], items: ["Start with one predictable internal workflow.", "Define the exception and stop conditions.", "Test changes, duplicates, and incomplete data.", "Assign someone to monitor failures and review the rule."] },
    ],
  },
  {
    slug: "customer-communication-playbook", title: "A Customer Communication Playbook for Service Teams", category: "Best Practices",
    description: "Plan clear customer updates from the first enquiry through project changes and completion, with examples your service team can adapt.",
    image: "zodo-communication.svg", socialImage: "automation_blog-zodo.png", imageAlt: "Illustration of customer and team communication",
    intro: "Customers often become frustrated because they do not know what happens next, not because a team has stopped working. A communication playbook makes important updates predictable. It defines the moments that deserve a message, the information that message should contain, and who is responsible for sending it.",
    sections: [
      { heading: "Identify the moments customers care about", paragraphs: [
        "Map the customer journey and mark the points where uncertainty tends to grow: after an enquiry, before an appointment, while waiting for a proposal, when the schedule changes, and at completion. Ask your frontline team which questions customers repeat. Those questions reveal gaps that a better update could close before someone has to chase an answer.",
        "Set a primary contact for each project and record the customer's preferred communication channel. Confirm who can approve changes and who only needs progress updates. On a commercial job, the site contact and the person authorising spending may be different people. A message sent to the wrong contact can create the appearance of agreement without a valid decision.",
      ] },
      { heading: "Use a consistent structure, not a canned voice", paragraphs: [
        "A useful update usually contains four things: what has happened, what happens next, what the customer needs to do, and when they will hear from you again. Keep those elements even when the message is short. Templates should provide a starting structure, while the sender adds the details that make the update accurate and relevant.",
        "For example: 'The assessment is complete. We are checking the material options discussed on site and expect to send the revised proposal on Thursday. Please confirm whether the detached garage should be included. If that timing changes, I will update you before Thursday afternoon.' This communicates a plan without pretending that every dependency is already resolved.",
      ] },
      { heading: "Communicate changes before they become surprises", paragraphs: [
        "When scope or timing changes, explain the reason in plain language and separate confirmed facts from estimates. State what remains unchanged, what decision is required, and how the change affects the next step. Avoid vague reassurance such as 'everything is on track' when the team is still waiting for a supplier or an approval.",
        "Record the change and the customer's response in the shared customer or project record. A phone conversation can be followed by a concise written recap when appropriate. Link the relevant proposal or scope version so the delivery team does not work from an older document. Do not treat silence as approval of a material change.",
      ] },
      { heading: "Close the loop at completion", paragraphs: [
        "A completion message should explain what was delivered, identify any outstanding items, and tell the customer how to raise a question. Include relevant handover documents and agreed care information where applicable. If the invoice is separate, explain when it will arrive rather than letting an unexpected payment request become the customer's final impression of the project.",
        "Review a small sample of customer conversations with the team each month. Look for unanswered questions, contradictory dates, and updates that required an extra clarification. Improve the playbook using those examples, and check that communication preferences are respected. The purpose is not to make every employee sound identical; it is to make reliable information available at the right moments.",
      ], items: ["Name the customer's main contact.", "Identify milestones that require an update.", "Separate confirmed dates from estimates.", "Record decisions and close outstanding questions."] },
    ],
  },
  {
    slug: "roofing-estimate-workflow", title: "From Roofing Enquiry to Clear Estimate: A Repeatable Workflow", category: "Roofing CRM",
    description: "Organise roofing enquiries, assessment notes, estimate versions, and customer decisions with a repeatable administrative workflow.",
    image: "bigroofhouse.png", imageAlt: "House and roof illustration used in ZODO's roofing guides",
    intro: "A professional roofing estimate begins before someone enters quantities into a document. The team needs a clear request, reliable assessment information, explicit assumptions, and a way to track revisions. This guide focuses on organising that business workflow; it does not replace qualified site assessment, safe working procedures, or technical roofing judgement.",
    sections: [
      { heading: "Capture the request and prepare the assessment", paragraphs: [
        "Start with the property address, the customer's contact details, the reason for the enquiry, and the requested timing. Distinguish a repair enquiry from a replacement or inspection request. Record relevant access constraints and who can authorise a visit. Keep the original enquiry attached to the record so the assessment team understands what prompted the customer to call.",
        "Before scheduling, confirm what information the assessor needs and how observations will be recorded. Use a consistent checklist for notes, photographs, customer requirements, and questions that need further investigation. The checklist should support a qualified person's assessment, not encourage office staff to infer roof condition or access safety from an incomplete description or image.",
      ] },
      { heading: "Separate evidence, assumptions, and exclusions", paragraphs: [
        "After the assessment, organise the supporting information in one place and identify what has been confirmed. Keep unverified measurements, concealed conditions, and unresolved scope questions clearly labelled. A tidy estimate can still be misleading if it presents uncertain inputs as facts. Ask the responsible assessor to resolve material gaps before the proposal reaches the customer.",
        "Describe the proposed work in language the customer can follow. Explain which areas are included, which material options are being priced, and what is excluded. Where an assumption could change the scope, state how that issue will be reviewed. Have the appropriate technical and commercial reviewers check the document rather than relying on a standard template to cover every property.",
      ] },
      { heading: "Control versions and customer questions", paragraphs: [
        "Give each proposal a clear version or revision date and keep earlier versions linked to the opportunity. If the customer requests an alternative material or adds an outbuilding, record the request and identify which version responds to it. Do not overwrite the history in a way that leaves the office and field team discussing different scopes.",
        "When sending the estimate, explain the next decision and offer a way to ask questions. Create a follow-up task tied to an agreed review date rather than sending repeated generic reminders. Record the customer's response in context: accepted, changes requested, postponed, or declined. An opened document alone does not mean the customer has approved the work.",
      ] },
      { heading: "Hand over the accepted scope", paragraphs: [
        "Before a job is scheduled, confirm that the delivery team can find the accepted version, assessment notes, relevant photos, site contact, and any conditions that affect planning. Review unresolved items explicitly. Sales should not have to retell the entire conversation, but the receiving team should have a clear opportunity to ask questions before taking responsibility for delivery.",
        "Use a short readiness review to check that the job record matches what the customer approved. Keep scheduling commitments separate from unconfirmed supplier or crew availability. In a ZODO demonstration, walk through one realistic enquiry with a revision and a handoff. Confirm how the available tools support that sequence and which steps your team will still manage directly.",
      ], items: ["Keep the original request and assessment evidence together.", "Label assumptions and exclusions clearly.", "Track proposal revisions and explicit decisions.", "Review the accepted scope before scheduling delivery."] },
    ],
  },
  {
    slug: "spreadsheet-to-crm-migration", title: "Moving from Spreadsheets to a CRM Without Losing Context", category: "CRM",
    description: "Prepare a manageable CRM migration with an inventory, field mapping, a small pilot, and record-level checks before your team switches over.",
    image: "sales-blog-zodo.png", imageAlt: "Illustration of organised customer and sales information",
    intro: "Moving customer information into a CRM is not simply a file transfer. Spreadsheets often contain the unwritten rules of a business: colour-coded priorities, abbreviations, and notes that only one person understands. A successful migration preserves useful context while creating a cleaner structure that the whole team can maintain.",
    sections: [
      { heading: "Inventory the information you actually use", paragraphs: [
        "List the spreadsheets, shared documents, and personal trackers that support customer work. Identify who owns each source and which one is authoritative when values disagree. Include inactive files in the inventory without assuming they all need to move. Historical reference material may belong in an archive rather than in the active sales pipeline.",
        "Review a representative sample with the people who use it. Ask what colours, blank cells, and shorthand mean. A blank follow-up date might mean 'not scheduled', 'finished', or 'ask the owner'. Resolve those meanings before mapping fields. Otherwise, a technically successful migration can remove the context that made the old spreadsheet useful.",
      ] },
      { heading: "Map fields and decide how duplicates are handled", paragraphs: [
        "Create a mapping document with the source column, destination field, expected format, and any transformation rule. Separate customer details from individual opportunities and projects. Decide how names, phone numbers, dates, currencies, and statuses will be represented. Keep original source identifiers where possible so a questionable record can be traced back during validation.",
        "Agree on duplicate-handling rules before the first transfer. Two rows with a similar company name are not necessarily the same customer, and a shared email address does not always identify one person. Flag uncertain matches for review rather than merging them automatically. Preserve a backup of the source files and avoid making the migration process your only remaining copy.",
      ] },
      { heading: "Pilot a small, varied sample", paragraphs: [
        "Select records that exercise the awkward cases as well as the easy ones: an active opportunity, a repeat customer, a missing contact method, a long note, and a record with several linked jobs. Confirm the transfer methods supported by the destination system. Do not assume that a visible import button or a spreadsheet export implies complete migration support.",
        "After the pilot, inspect individual records alongside totals. Check ownership, status, dates, notes, and relationships between customers and opportunities. Ask the future users to complete a normal task using the migrated data. Their ability to find context and schedule the next step is a stronger test than a message saying that a file uploaded successfully.",
      ] },
      { heading: "Plan the switch and the first review", paragraphs: [
        "Choose a clear cutover point and decide where new information will be entered during the transition. Running two active systems without a reconciliation rule creates immediate disagreement. Keep the old sources available as a read-only reference for an agreed period, and assign somebody to handle questions or corrections rather than letting each user create a workaround.",
        "In the first week, review a sample of new and migrated records together. Look for missing owners, incorrect stages, and fields that users interpret differently. Document corrections and update the field guide. Before planning a ZODO migration, ask which transfer options are currently available and what assistance is needed for your specific data, attachments, and historical relationships.",
      ], items: ["Identify authoritative sources and make backups.", "Translate shorthand before mapping fields.", "Pilot complex records, not just clean examples.", "Agree on a cutover and a correction process."] },
    ],
  },
  {
    slug: "crm-data-quality", title: "Keep CRM Data Useful Without Turning Cleanup into a Second Job", category: "Best Practices",
    description: "Improve CRM data quality with a small field standard, clear ownership, duplicate review, and a sustainable weekly maintenance routine.",
    image: "automation_blog-zodo.png", imageAlt: "Illustration of organised information and business processes",
    intro: "A CRM does not become unreliable all at once. Small inconsistencies accumulate: an owner leaves, a contact number changes, or two people create the same customer. The solution is not an occasional marathon cleanup. It is a set of lightweight habits that keep the information useful during everyday work.",
    sections: [
      { heading: "Define useful data before defining perfect data", paragraphs: [
        "Start with the decisions the team needs to make. A salesperson may need a current contact method and next action; a coordinator may need an accepted scope and site contact. Identify the small set of fields required for those decisions. Requiring every possible field on every record often produces invented values or empty workarounds rather than better information.",
        "Write a short field guide for ambiguous terms. Explain what counts as an active customer, how an opportunity owner differs from a project owner, and which date represents an expected decision. Include examples of acceptable values and a legitimate way to represent unknown information. A consistent unknown is more useful than a confident guess entered to satisfy a required field.",
      ] },
      { heading: "Correct information where the work happens", paragraphs: [
        "Make updating the record part of completing an interaction. After a customer call, confirm the outcome, the next step, and any changed contact details. After a proposal decision, update the relevant opportunity rather than leaving the answer in a private inbox. These small updates preserve context while the conversation is still fresh in the owner's mind.",
        "Avoid asking every team member to review every record. Assign responsibility at the level where the information is understood. The account owner can verify customer contacts, while the delivery lead can confirm project status. When a person leaves or changes roles, review their open work and reassign responsibility explicitly instead of assuming that somebody will notice overdue tasks.",
      ] },
      { heading: "Handle duplicates and stale records carefully", paragraphs: [
        "Build a review queue for possible duplicates rather than merging records solely because their names look similar. Check addresses, contact methods, relationship history, and linked opportunities. Decide which values should survive and which notes or documents must remain accessible. If the system offers merging, confirm its behaviour on related records before using it on important customer data.",
        "Treat stale information separately from duplicate information. An old opportunity may need to be closed, revisited, or moved out of the active view, not deleted. Agree on retention and access practices with the people responsible for those decisions. Do not use a cleanup exercise as a reason to remove business records without understanding the organisation's requirements.",
      ] },
      { heading: "Review a short exception list each week", paragraphs: [
        "A practical maintenance review can focus on unassigned records, overdue next actions, missing contact details, and opportunities that have not changed for an unusually long time. Choose a manageable sample and resolve the cause, not just the symptom. If one field is repeatedly wrong, improve its definition or collection process rather than correcting the same mistake indefinitely.",
        "Track a few operational measures that your team can influence, such as the number of active opportunities without a next action. Review whether cleanup makes handoffs easier and reduces repeated questions. The aim is information that supports decisions, not a dashboard full of green completeness scores. A record can be fully populated and still be inaccurate or irrelevant.",
      ], items: ["Define the fields required for real decisions.", "Update context immediately after meaningful interactions.", "Review uncertain duplicates before merging.", "Give weekly exceptions an owner and a resolution."] },
    ],
  },
  {
    slug: "sales-to-project-handoff", title: "The Sales-to-Project Handoff: What Delivery Teams Need to Know", category: "Best Practices",
    description: "Create a reliable handoff from a won opportunity to project delivery with accepted scope, customer commitments, unresolved risks, and clear ownership.",
    image: "zodo-communication.svg", socialImage: "automation_blog-zodo.png", imageAlt: "Illustration of collaboration between business teams",
    intro: "Winning the work is a milestone, not the end of the customer journey. A weak handoff can force the customer to repeat decisions and leave the delivery team discovering promises too late. A reliable handoff gives the receiving team enough context to take responsibility without reconstructing the entire sales conversation.",
    sections: [
      { heading: "Transfer the agreement, not just the deal value", paragraphs: [
        "Start with the accepted scope and its version, the customer contacts, and the agreed commercial documents. Include the customer's priorities: a particular completion window, access limitation, or concern that shaped the proposal. A project record that contains only a title and an amount may be technically complete while omitting the information that determines how the work should be delivered.",
        "Separate commitments from possibilities discussed during sales. If an earlier conversation explored an additional service that was not included in the final proposal, label it accordingly. Link the accepted document instead of pasting an outdated summary. The delivery team needs to know which version governs the work and where to find the evidence for important decisions.",
      ] },
      { heading: "Expose unresolved questions before scheduling", paragraphs: [
        "List anything that remains uncertain: customer approvals, site access, material selections, supplier confirmation, or a dependency on another contractor. Assign an owner and an expected resolution date to each item. An unresolved question is not necessarily a reason to reject a handoff, but it should never be hidden inside a long note that nobody is expected to read.",
        "Use a readiness checklist tailored to the work. For a service project, it might confirm that the site contact is known, the scope has been accepted, and scheduling assumptions have been reviewed. Avoid a checkbox that simply says 'everything ready'. The receiving team should be able to explain what was checked and what still requires a decision.",
      ] },
      { heading: "Make acceptance of the handoff explicit", paragraphs: [
        "Name the sales owner and the delivery owner, then agree on the point at which responsibility changes. The receiving owner should acknowledge that they have reviewed the record and understand the outstanding items. This prevents the gap where sales believes a project has been handed over while operations believes it is still waiting for complete information.",
        "A short handoff conversation is useful for unusual or high-complexity work, but it should not become the only place where context lives. Record the decisions from that conversation. If someone is absent later, another colleague should still be able to identify the next action and explain the customer's expectations without relying on second-hand recollections.",
      ] },
      { heading: "Introduce the next contact to the customer", paragraphs: [
        "Tell the customer who will coordinate delivery and what the immediate next step is. Confirm how questions and changes should be raised. Keep the message aligned with the actual readiness of the project; an accepted proposal does not automatically mean a start date has been confirmed. A clear introduction helps the customer understand the transition rather than interpret it as silence.",
        "Review recent handoffs with both teams and look for recurring missing information. Update the checklist only when a field or decision changes the quality of delivery. In ZODO, use a realistic example during a workflow review to confirm how customer, opportunity, and project records connect. Validate the available handoff actions before assuming that a change of sales status creates every downstream record automatically.",
      ], items: ["Link the accepted scope and customer decisions.", "Name unresolved issues and their owners.", "Have the receiving owner acknowledge the handoff.", "Introduce the delivery contact and next step to the customer."] },
    ],
  },
  {
    slug: "crm-reports-for-business-owners", title: "CRM Reports That Help Business Owners Decide What to Do Next", category: "CRM",
    description: "Use pipeline, follow-up, conversion, and handoff reports to ask better operational questions without confusing activity with business results.",
    image: "sales-blog-zodo.png", imageAlt: "Illustration of sales information and business reporting",
    intro: "A useful report changes a decision. It helps an owner identify neglected opportunities, remove a delivery bottleneck, or understand why enquiries are not progressing. A report that only produces an impressive number can distract from those questions. Begin with the decision you need to make, then choose the measures that help answer it.",
    sections: [
      { heading: "Start with work that needs attention", paragraphs: [
        "An exception report is often more actionable than a high-level chart. Look for new enquiries without an owner, overdue follow-up tasks, and proposals without a scheduled next conversation. Each row should lead to a record and an accountable person. The report is useful when a manager can resolve a specific problem, not simply observe that problems exist.",
        "Agree on what counts as overdue and which records belong in the report. A customer who asked to reconnect next quarter should not appear as an ignored lead every morning. Record that context in a structured way so the report reflects the intended process. Otherwise, people learn to disregard a list that mixes genuine exceptions with legitimate waiting periods.",
      ] },
      { heading: "Read pipeline and conversion figures together", paragraphs: [
        "Pipeline value describes potential work, not guaranteed revenue. Review it alongside stage definitions, expected decision dates, and how long opportunities have been open. A large pipeline containing old, unqualified enquiries may be less useful than a smaller set of well-understood opportunities. Confirm the basis of any weighted forecast before treating it as a planning commitment.",
        "Define conversion measures precisely. For example, count opportunities created in a particular period and track how many eventually reach a specified outcome. Do not quietly mix leads created this month with deals won from earlier months and present the result as a single cohort's conversion rate. Compare periods only when the definitions and observation windows make that comparison meaningful.",
      ] },
      { heading: "Look for delays between teams", paragraphs: [
        "A sales report can look healthy while accepted work waits for delivery. Review the time between acceptance, handoff acknowledgement, scheduling, and completion where those milestones are recorded. Break down delays by cause rather than assuming every wait is a staffing problem. Missing customer information, unresolved scope, and supplier dependencies require different responses.",
        "Keep financial concepts distinct as well. A proposal value, an issued invoice, and a recorded payment describe different events. Reconcile operational reports with the systems and people responsible for accounting before using them for financial decisions. A dashboard should make the source and meaning of a number understandable, especially when several modules contribute to the same customer journey.",
      ] },
      { heading: "Turn the review into a small action list", paragraphs: [
        "Choose a consistent review interval and ask what changed, what needs investigation, and who will act. Record a few decisions with owners and dates rather than collecting screenshots of every chart. Return to those decisions in the next review. This connects reporting to management work and reveals whether the chosen measures are actually helping the team improve.",
        "Before adding another dashboard, check the quality of the data underneath the existing one. Inconsistent stages, missing dates, and duplicate opportunities can distort an otherwise correct calculation. When exploring ZODO reports, ask how each figure is defined, which records it includes, and which filters are available. Use those answers to build a review routine your team can explain and maintain.",
      ], items: ["Start with a decision, not a chart.", "Define the population and time period for every measure.", "Separate pipeline, invoicing, and payments.", "Assign actions and revisit them at the next review."] },
    ],
  },
].map(post => ({ ...post, date: "2026-10-27", author: "ZODO Team" }));

export const legacyPost = {
  slug: "roofing-crm", title: "How Roofing Companies Close More Jobs with a Smart CRM",
  category: "Roofing CRM", description: "Explore how roofing teams organise leads, estimates, follow-ups, and projects.",
  image: "roofinghousemeasurement.png", imageAlt: "Roofing project measurement illustration", author: "ZODO Team",
};

export const articleWordCount = post => [post.intro, ...post.sections.flatMap(section => [section.heading, ...section.paragraphs, ...(section.items || [])])].join(" ").split(/\s+/).length;
export const readMinutes = post => post.sections ? Math.max(1, Math.ceil(articleWordCount(post) / 200)) : 6;
