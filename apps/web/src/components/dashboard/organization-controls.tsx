import type { OrganizationMembership } from "@ai-passport/db";
import { createOrganizationAction, selectOrganizationAction } from "../../app/dashboard/actions";

interface OrganizationControlsProps {
  activeOrganizationId: string | null;
  memberships: OrganizationMembership[];
}

export function OrganizationControls({
  activeOrganizationId,
  memberships,
}: OrganizationControlsProps) {
  return (
    <div className="organization-controls">
      {memberships.length > 0 ? (
        <form action={selectOrganizationAction} className="organization-select-form">
          <label htmlFor="organizationId">Organization</label>
          <div className="inline-form-row">
            <select
              defaultValue={activeOrganizationId ?? memberships[0]?.organizationId}
              id="organizationId"
              name="organizationId"
            >
              {memberships.map((membership) => (
                <option key={membership.organizationId} value={membership.organizationId}>
                  {membership.organization.name}
                </option>
              ))}
            </select>
            <button className="button-secondary compact" type="submit">
              Select
            </button>
          </div>
        </form>
      ) : (
        <p className="empty-note">Create your first organization to start reviewing inventory.</p>
      )}

      <form action={createOrganizationAction} className="organization-create-form">
        <label htmlFor="organizationName">New organization</label>
        <div className="inline-form-row">
          <input id="organizationName" name="name" placeholder="Acme Security" required />
          <button className="button-primary compact" type="submit">
            Create
          </button>
        </div>
      </form>
    </div>
  );
}
