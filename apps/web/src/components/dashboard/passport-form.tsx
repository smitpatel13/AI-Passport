import { AgentPassportStatus, type Prisma } from "@ai-passport/db";
import {
  listToText,
  passportBoolean,
  passportDateInput,
  passportString,
  passportStringList,
} from "../../lib/passport-metadata";

const reviewFrequencies = ["MONTHLY", "QUARTERLY", "SEMI_ANNUALLY", "ANNUALLY", "AD_HOC"] as const;

interface PassportFormApp {
  id: string;
  name: string;
  vendor: string | null;
}

interface PassportFormFinding {
  externalAppId: string | null;
  id: string;
  severity: string;
  title: string;
}

interface PassportFormPassport {
  businessPurpose: string | null;
  externalAppId: string;
  owner: string | null;
  rawMetadata: Prisma.JsonValue;
  status: AgentPassportStatus;
}

interface PassportFormProps {
  action: (formData: FormData) => void | Promise<void>;
  apps: PassportFormApp[];
  findings: PassportFormFinding[];
  passport?: PassportFormPassport | null;
  selectedExternalAppId?: string | null;
  submitLabel: string;
}

export function PassportForm({
  action,
  apps,
  findings,
  passport,
  selectedExternalAppId,
  submitLabel,
}: PassportFormProps) {
  const rawMetadata = passport?.rawMetadata ?? null;
  const relatedFindingIds = passportStringList(rawMetadata, "relatedFindingIds");
  const selectedAppId = passport?.externalAppId ?? selectedExternalAppId ?? apps[0]?.id ?? "";

  return (
    <form className="passport-form" action={action}>
      <div className="form-grid two-column">
        <label>
          Application
          <select name="externalAppId" required defaultValue={selectedAppId}>
            {apps.map((app) => (
              <option key={app.id} value={app.id}>
                {app.name} {app.vendor ? `(${app.vendor})` : ""}
              </option>
            ))}
          </select>
        </label>
        <label>
          Status
          <select name="status" required defaultValue={passport?.status ?? "NEEDS_REVIEW"}>
            {Object.values(AgentPassportStatus).map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </label>
        <label>
          Owner name
          <input name="ownerName" required defaultValue={passport?.owner ?? ""} />
        </label>
        <label>
          Owner email
          <input
            name="ownerEmail"
            type="email"
            defaultValue={passportString(rawMetadata, "ownerEmail")}
          />
        </label>
        <label>
          Approval required
          <select
            name="approvalRequired"
            defaultValue={passportBoolean(rawMetadata, "approvalRequired") ? "yes" : "no"}
          >
            <option value="yes">Yes</option>
            <option value="no">No</option>
          </select>
        </label>
        <label>
          Review frequency
          <select
            name="reviewFrequency"
            defaultValue={passportString(rawMetadata, "reviewFrequency") || "QUARTERLY"}
          >
            {reviewFrequencies.map((frequency) => (
              <option key={frequency} value={frequency}>
                {frequency}
              </option>
            ))}
          </select>
        </label>
        <label>
          Next review date
          <input
            name="nextReviewDate"
            type="date"
            defaultValue={passportDateInput(rawMetadata, "nextReviewDate")}
          />
        </label>
      </div>

      <label>
        Business purpose
        <textarea
          name="businessPurpose"
          required
          rows={4}
          defaultValue={passport?.businessPurpose ?? ""}
        />
      </label>

      <div className="form-grid two-column">
        <label>
          Connected systems
          <textarea
            name="connectedSystems"
            rows={4}
            defaultValue={listToText(passportStringList(rawMetadata, "connectedSystems"))}
          />
        </label>
        <label>
          Data accessed
          <textarea
            name="dataAccessed"
            rows={4}
            defaultValue={listToText(passportStringList(rawMetadata, "dataAccessed"))}
          />
        </label>
        <label>
          Allowed actions
          <textarea
            name="allowedActions"
            rows={4}
            defaultValue={listToText(passportStringList(rawMetadata, "allowedActions"))}
          />
        </label>
        <label>
          Blocked actions
          <textarea
            name="blockedActions"
            rows={4}
            defaultValue={listToText(passportStringList(rawMetadata, "blockedActions"))}
          />
        </label>
      </div>

      <fieldset className="finding-picker">
        <legend>Related findings</legend>
        {findings.length === 0 ? (
          <p className="empty-note">No findings are available to link.</p>
        ) : (
          <div className="finding-picker-list">
            {findings.map((finding) => (
              <label key={finding.id} className="checkbox-row">
                <input
                  type="checkbox"
                  name="relatedFindingIds"
                  value={finding.id}
                  defaultChecked={relatedFindingIds.includes(finding.id)}
                />
                <span>
                  <strong>{finding.severity}</strong> {finding.title}
                </span>
              </label>
            ))}
          </div>
        )}
      </fieldset>

      <div className="form-actions">
        <button className="button-primary" type="submit">
          {submitLabel}
        </button>
      </div>
    </form>
  );
}
