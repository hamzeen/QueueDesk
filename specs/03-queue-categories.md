# Feature Specification — Queue Categories

**Product:** QueueDesk  
**Feature:** Category-based queue management  
**Objective:** Support multiple service queues within a single QueueDesk installation while preserving the simplicity of the existing single-queue experience.

## 1. Scope

### In scope

- Queue category management in the Admin route.
- Queue category selection on the Kiosk screen.
- Assigning queue categories to counters.
- Category-based ticket issuance and FIFO processing.
- Backend, API and database changes necessary to support these capabilities.

### Out of scope

- Category editing or renaming.
- Assigning multiple categories to a single counter.
- Changes to the counter creation interface.
- Redesigning the staff terminal.
- Redesigning the customer-facing counter display.
- Category-specific ticket numbering.
- Category-specific analytics.
- Priority queues and ticket transfers between categories.

The staff terminal and customer-facing display retain their existing layouts and controls but receive category-filtered queue data.

## 2. Queue category business rules

| Rule | Behaviour |
|---|---|
| Default category | General |
| Minimum categories | One |
| Default category removal | Not permitted |
| Category name length | 1–50 characters after trimming |
| Duplicate names | Not permitted, case-insensitive |
| Category editing | Not supported |
| Counter category assignment | Exactly one |
| Ticket category assignment | Exactly one |
| Counters per category | Multiple |
| Ticket numbering | Existing numbering sequence retained |
| Queue ordering | FIFO within each category |
| Ticket issuance eligibility | At least one open counter assigned to the selected category |

New installations and existing installations must have a default **General** category.

## 3. Admin — Queue category management

### REQ-01: Collapsible category management card

Introduce a new collapsible card titled **Queue categories** below the Counters section and above the Reinstate tickets section.

The card must reuse the existing Reinstate tickets card's visual styling and interaction pattern.

- Collapsed by default.
- Display the total number of configured categories.
- Clicking the card header expands or collapses its content.
- The card remains expandable when only the default category exists.

### REQ-02: Expanded card

The expanded card must display all configured categories, an input for adding a new category and removal actions.

Illustrative expanded layout:

```text
Queue categories                         4  ^
4 categories configured
---------------------------------------------
General                            Default 🔒
Reports                                 Remove
Doctor A                                Remove
Doctor B                                Remove
---------------------------------------------
[ Category name                    ] [ Add ]
```

The General category displays a Default label and cannot be removed. Other categories have a remove action. Reuse existing design tokens, spacing and icon conventions.

### REQ-03: Add category

The administrator must be able to create a category by entering its name and clicking Add.

Validation:

- Trim leading and trailing whitespace.
- Reject empty names.
- Reject names exceeding 50 characters.
- Reject duplicate active category names regardless of case.
- Preserve the entered capitalisation when displaying the name.

On successful creation:

- Add the category to the category list.
- Update the category count.
- Clear the input field.
- Make the category available in counter assignment dropdowns.

Creating a category must not automatically create or reassign any counters.

### REQ-04: Remove category

A category can be removed only when:

- It is not the default General category.
- No counters are assigned to it, including closed counters.
- It has no waiting, called, serving or currently reinstatable tickets.

If removal is prohibited, display an appropriate explanation.

Examples:

- "This category is assigned to one or more counters."
- "This category has outstanding tickets."
- "The default category cannot be removed."

Require confirmation before removal.

Historical completed tickets must not be deleted or modified when a category is removed. Removed categories must no longer appear in kiosk or counter assignment dropdowns.

## 4. Admin — Counter category assignment

### REQ-05: Category dropdown

Introduce a category dropdown in every counter row, positioned between the counter name and the status badge.

Illustrative layout:

```text
Counter 1    [ General  v ]    Available    ON    ...
Counter 2    [ General  v ]    Available    ON    ...
Counter 3    [ Doctor A v ]    Closed       OFF   ...
Lab          [ Reports  v ]    Available    ON    ...
Counter 5    [ Doctor B v ]    Available    ON    ...
```

The dropdown must:

- Display the counter's currently assigned category.
- List all configured categories, including General.
- Remain visible even when only one category exists.
- Save changes immediately upon selection.
- Reflect the previous persisted selection if saving fails.

The existing counter name, status badge, toggle and contextual menu must remain unchanged.

### REQ-06: Assignment restrictions

- A counter can belong to only one category.
- Multiple counters may belong to the same category.
- Both available and closed counters can be reassigned.
- A counter with a called or actively serving ticket cannot be reassigned.
- The category dropdown must be disabled while the counter has such a ticket.
- The last remaining counter assigned to a category cannot be reassigned or deleted while that category has outstanding tickets (waiting, called, serving or currently reinstatable).

Restrictions must be enforced by the backend, not only by the UI.

#### Counter deletion

- Only administrators can delete a counter. Require confirmation and identify the counter by name.
- At least one configured counter must remain across the installation. Count both open and closed counters.
- Protect the initial counter (ID 1) permanently, including after a rename. Only other CLOSED counters may be removed, subject to the outstanding-ticket restriction above.
- Show “Remove counter” in the three-dot menu only for eligible counters. Cancel leaves the counter intact. Recheck eligibility under the same lock used to open counters. Reject removal if reopening wins.
- Preserve the original counter ID and history for audit and reinstatement. A new counter may reuse a deleted name and receives a new ID.
- Remove the counter from active lists, assignments and kiosk availability. Reject operations on the old ID. Staff and display URLs for missing or invalid counter IDs must redirect to /kiosk, including before sign-in. On live removal, clear customer details and replace the obsolete URL in browser history. A closed counter or a network failure alone must not trigger a redirect.

### REQ-07: Counter creation

The existing counter creation flow must remain unchanged.

- Do not introduce category selection in the creation dialog.
- Every newly created counter is automatically assigned to **General**.
- The administrator can change this assignment afterward through the counter row dropdown.

## 5. Kiosk — Queue category selection

### REQ-08: Single-category experience

When exactly one category is configured:

- Do not display a category dropdown.
- Automatically select the only configured category.
- Preserve the existing kiosk layout and ticket issuance interaction.

### REQ-09: Multiple-category experience

When more than one category is configured:

- Display a dropdown labelled **Select service**.
- Use the placeholder **Choose a service**.
- Do not preselect a category.
- Require an explicit customer selection before ticket issuance.
- Disable the ticket issuance button until a valid category is selected.

Illustrative layout (preserve the existing mobile number field and ticket issuance controls):

```text
Welcome

Select service
[ Choose a service           v ]

Mobile number
[ Enter your mobile number     ]

[         Get ticket           ]
```

### REQ-10: Category availability

For determining whether the dropdown appears, a category is considered configured if it has been created and has not been removed.

- All configured categories appear in the dropdown.
- Ticket issuance requires at least one open counter assigned to the selected category. Check eligibility again immediately before sending the ticket request, including after any pending security-token request.
- An open counter counts towards eligibility whether it is available, calling a ticket or actively serving a customer.
- Closed counters do not count towards ticket issuance eligibility. A category with no counters or only closed counters is unavailable, even when another category has open counters.
- Unavailable categories must remain visible in the dropdown, labelled "Unavailable", but must be disabled.
- When multiple categories are configured, the dropdown remains visible even if only one is eligible; do not automatically select that category.
- When only General is configured, keep the dropdown hidden. If General has no open counter, disable ticket issuance.
- If no configured category is eligible for ticket issuance, disable ticket issuance and display "Service currently unavailable."
- Refresh category eligibility through the existing live-update mechanism when counters open, close, are created, deleted or reassigned, or when categories are added or removed.
- If the customer's selection becomes unavailable, clear that selection and disable ticket issuance until an eligible category is selected (or, in single-category mode, automatically use General when it becomes eligible again).
- Closing the last open counter must not cancel, delete or transfer tickets already issued in that category. Existing counter-closing restrictions remain unchanged. Those tickets remain in their original category until service resumes.

The backend must check the selected category’s open counters in the same transaction as ticket issuance. An open General counter cannot authorise a Reports ticket when all Reports counters are closed.

### REQ-11: Ticket issuance

When issuing a ticket:

- Include the selected category identifier in the ticket creation request.
- Validate the category on the backend, including that at least one counter assigned to it is open at the point of ticket issuance.
- Persist the category association with the ticket.
- Preserve the existing mobile number validation and ticket numbering behaviour.
- Preserve all other existing ticket creation validations.

After successful ticket issuance, reset the category selection for the next customer when multiple categories exist.

If the selected category becomes unavailable before submission, reject the request and refresh the category list. In multiple-category mode, clear the selection and require another eligible selection. In single-category mode, keep the dropdown hidden and disable issuance until General is eligible again. Do not issue a partial or unassigned ticket.

## 6. Queue processing

### REQ-12: Category-based FIFO

Each category represents an independent logical FIFO queue.

A counter can only call waiting tickets belonging to its currently assigned category.

Within each category, preserve the existing FIFO ordering rules.

Example (global ticket numbers; independent category queues):

| Category | Waiting tickets (FIFO order) | Assigned counters | Next ticket |
|---|---|---|---|
| General | A001, A003, A006 | Counter 1, Counter 2 | A001 |
| Reports | A002, A005 | Lab | A002 |
| Doctor A | A004, A007 | Counter 3 | A004 |

Ticket numbering remains global. Category assignment determines routing, not the ticket number.

### REQ-13: Staff terminal

Preserve the existing staff terminal UI and operational controls.

The following must operate within the counter's assigned category:

- Waiting queue.
- Waiting customer count.
- Next ticket.
- Call next action.

If multiple counters share the same category, existing concurrency protections must prevent two counters from calling the same ticket.

### REQ-14: Customer-facing display

Preserve the existing display layout and state transitions.

The displayed next ticket and waiting count must represent only the corresponding counter's assigned category.

### REQ-15: Ticket reinstatement

Reinstated tickets must retain their original category.

- Do not introduce category selection during reinstatement.
- Preserve the existing reinstatement rules and ordering behaviour.
- A reinstated ticket must only become eligible for service at counters assigned to its original category.

### REQ-16: Admin operational overview

The existing operational summary must continue to show aggregate values across all categories:

- Open counters.
- Waiting customers.
- Customers being served.
- Customers served today.

No category-specific metrics are required in this feature.

### Live updates and refresh

Use the existing versioned backend snapshots on the kiosk, admin, staff terminal and customer display. Reflect changes from another browser without reloading or polling. On reconnection, wait for the server snapshot and reject older responses. Refresh protected details through the authenticated endpoints. Keep customer mobile numbers and internal ticket IDs out of the public stream.

## 7. Data persistence and backward compatibility

### REQ-17: Data model

Introduce the following logical relationships (existing entity attributes are omitted; physical schema naming must follow repository conventions):

```mermaid
erDiagram
    QUEUE_CATEGORY ||--o{ COUNTER : assigned_to
    QUEUE_CATEGORY ||--o{ TICKET : classifies
    QUEUE_CATEGORY {
        id id
        string name
        boolean active
    }
    COUNTER {
        id id
        string name
        id category_id
    }
    TICKET {
        id id
        string ticket_number
        id category_id
    }
```

- Each counter has a mandatory category association.
- Each ticket has a mandatory category association.
- Category identifiers are immutable.
- Removed categories are retained internally as inactive records to preserve historical ticket associations.
- Inactive categories are excluded from current category lists and cannot receive new tickets or counter assignments.
- Recreating a removed category with the same name creates a new category identifier.

### REQ-18: Database migration

The migration must:

1. Create the category data structure.
2. Create the default General category.
3. Assign all existing counters to General.
4. Assign all existing tickets to General.
5. Enforce mandatory category associations and referential integrity.

Existing data, ticket numbers and ticket statuses must be preserved.

A migrated installation containing only General must behave like the existing single-queue application, subject to the explicit category availability rules in REQ-10.

## 8. Security and validation

### REQ-19: Authorisation

- Only authenticated administrators can create or remove categories.
- Only authenticated administrators can change counter category assignments.
- The existing kiosk can retrieve category availability and issue tickets.
- Staff retain their existing operational permissions.
- Existing authentication flows remain unchanged.

### REQ-20: Backend integrity

- Reject unknown or inactive category identifiers.
- Reject ticket issuance when the selected category has no open assigned counter, regardless of other categories’ counter states. Enforce this atomically with ticket creation and concurrent changes to counter availability or assignment.
- Reject invalid category assignments.
- Reject prohibited category removals.
- Validate ticket eligibility against the counter's assigned category.
- Perform dependent validations and persistence atomically where necessary to prevent concurrent operations from violating the business rules.
- Preserve existing connection-loss and error recovery mechanisms.

## 9. Acceptance criteria

The following scenarios must be verified before the feature is considered complete.

| ID | Scenario | Expected result |
|---|---|---|
| AC-01 | Existing installation is migrated | All existing counters and tickets belong to General |
| AC-02 | Only General exists | Kiosk category dropdown is hidden |
| AC-03 | Additional category is created | Kiosk category dropdown becomes visible |
| AC-04 | Multiple categories exist without a selection | Ticket issuance is disabled |
| AC-05 | Customer selects Reports with at least one open Reports counter | The kiosk submits the Reports ID and the issued ticket belongs to Reports |
| AC-06 | Ticket is issued successfully | Kiosk selection resets for the next customer |
| AC-07 | Administrator adds a valid category | Category appears in the management list and assignment dropdowns |
| AC-08 | Duplicate category name is entered | Creation is rejected |
| AC-09 | Empty or oversized category name is entered | Creation is rejected |
| AC-10 | Administrator attempts to remove General | Removal is prohibited |
| AC-11 | Administrator removes an unused category | Category disappears from active category lists |
| AC-12 | Category has assigned counters | Removal is rejected |
| AC-13 | Category has outstanding or reinstatable tickets | Removal is rejected |
| AC-14 | Counter is created | Counter is automatically assigned to General |
| AC-15 | Available or closed counter is reassigned and restrictions are satisfied | New category is persisted |
| AC-16 | Counter has a called or serving ticket | Reassignment is prohibited |
| AC-17 | General counter calls next | Only a General ticket is called |
| AC-18 | Reports counter calls next | Only a Reports ticket is called |
| AC-19 | Two counters concurrently call from the same category | They cannot receive the same ticket |
| AC-20 | Customer-facing display is opened | Queue data is filtered by the counter's category |
| AC-21 | Ticket is reinstated | Original category is retained |
| AC-22 | The queue changes in another session, a browser reconnects, or a page is refreshed | All open screens reflect the latest server snapshot, and configuration and assignments survive a reload. |
| AC-23 | Non-admin attempts category management | Request is rejected |
| AC-24 | General is open and Reports has no assigned counters or only closed counters | Reports is labelled “Unavailable” and cannot be selected. The API rejects a Reports request without creating a ticket or consuming a ticket number. |
| AC-25 | Admin tries to delete the original counter (including after renaming), the final configured counter, any open counter, or the last assigned counter with outstanding work | Reject deletion, including concurrent attempts. Also reject reassignment of the last counter with outstanding work. Allow authenticated administrators to confirm removal of eligible closed counters and retain ticket and service history. |
| AC-26 | Category assignment request fails | Dropdown restores the persisted value |
| AC-27 | Category with historical completed tickets is removed | Historical ticket data remains intact |
| AC-28 | Only General remains after category removals | Kiosk returns to its single-category experience |
| AC-29 | Admin operational overview is displayed | Counts are aggregated across all categories |
| AC-30 | Categories change | Existing ticket numbering remains unaffected |
| AC-31 | A category has an open counter that is actively serving, and no idle counter | The category remains eligible for ticket issuance |
| AC-32 | The last open counter for the selected service closes or is reassigned during submission | The kiosk clears the selection and stops any pending submission before sending it. The backend rejects requests already in flight if the service is ineligible at issuance. In multi-service mode, the customer must choose again. |
| AC-33 | Only General is configured and its last open counter closes, then reopens | Dropdown remains hidden; issuance is disabled while closed with "Service currently unavailable" and enabled again upon reopening, subject to existing ticket validation |
| AC-34 | Multiple categories exist, but only one is eligible, or none are eligible | Dropdown remains visible with unavailable options disabled; explicit selection is required if one is eligible; if none are eligible, issuance is disabled and "Service currently unavailable" is displayed |
| AC-35 | Last open counter closes while tickets are already waiting in its category | Existing tickets retain their category and FIFO order and remain waiting until service resumes |

## 10. Definition of done

- [ ] Database migration is implemented and verified.
- [ ] Category management APIs are implemented.
- [ ] Category management collapsible card is implemented.
- [ ] Counter assignment dropdowns are implemented.
- [ ] Kiosk category selection is implemented.
- [ ] Category-based FIFO processing is implemented.
- [ ] Business rules are enforced on the backend.
- [ ] Acceptance criteria are covered by appropriate automated tests.
- [ ] Existing tests pass.
- [ ] Frontend and backend builds pass.
- [ ] Responsive behaviour and accessibility are verified.
- [ ] Existing single-category workflows remain functional.
- [ ] No unrelated changes are introduced.

## 11. Decisions made to eliminate ambiguity

- General is the permanent default category.
- New counters are automatically assigned to General.
- Category changes save immediately.
- Categories with outstanding tickets or assigned counters cannot be removed.
- Historical data is preserved through logical category removal.
- Multiple categories require explicit customer selection.
- Ticket numbering remains global.
- Categories without at least one open assigned counter cannot accept new tickets, regardless of other categories’ open counters.

**Known presentation limitation (out of scope):** If the staff terminal currently has a hardcoded "General service queue" subtitle, it will become inaccurate for non-General counters. Leave that wording unchanged in this feature; binding it to the assigned category name can be a subsequent minor refinement.

**Architecture direction:** Do not introduce separate queue-processing implementations for each category. Extend the existing FIFO mechanism with category filtering.

