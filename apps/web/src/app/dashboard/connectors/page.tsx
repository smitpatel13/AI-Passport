import { ConnectorProvider, prisma } from "@ai-passport/db";
import { connectMockConnectorAction, runScanAction } from "../actions";
import { requireActiveOrganizationId } from "../../../lib/organizations";

export const dynamic = "force-dynamic";

function formatDate(value: Date | null): string {
  return value
    ? new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(value)
    : "Not yet";
}

export default async function ConnectorsPage() {
  const organizationId = await requireActiveOrganizationId();
  const connectorAccounts = await prisma.connectorAccount.findMany({
    include: {
      _count: {
        select: {
          externalApps: true,
          scans: true,
        },
      },
      scans: {
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
    where: { organizationId },
    orderBy: [{ provider: "asc" }, { createdAt: "desc" }],
  });
  const latestScan = await prisma.scan.findFirst({
    where: { organizationId },
    orderBy: { createdAt: "desc" },
  });
  const mockConnector = connectorAccounts.find(
    (connectorAccount) => connectorAccount.provider === ConnectorProvider.MOCK,
  );

  return (
    <section className="dashboard-section" aria-labelledby="connectors-title">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Local scan source</p>
          <h1 id="connectors-title">Connectors</h1>
        </div>
        <form action={connectMockConnectorAction}>
          <button className="button-primary" type="submit">
            Connect Mock Connector
          </button>
        </form>
      </div>

      <dl className="status-grid">
        <div>
          <dt>Connected accounts</dt>
          <dd>{connectorAccounts.length}</dd>
        </div>
        <div>
          <dt>Latest scan status</dt>
          <dd>{latestScan?.status ?? "No scans yet"}</dd>
        </div>
        <div>
          <dt>Latest scan completed</dt>
          <dd>{formatDate(latestScan?.completedAt ?? null)}</dd>
        </div>
      </dl>

      {connectorAccounts.length === 0 ? (
        <div className="empty-state">
          <h2>No connectors connected</h2>
          <p>No local connector inventory source is attached.</p>
        </div>
      ) : (
        <div className="table-surface">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Provider</th>
                <th>Status</th>
                <th>Last scan</th>
                <th>Apps</th>
                <th>Scans</th>
                <th>Created</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {connectorAccounts.map((connectorAccount) => {
                const latestConnectorScan = connectorAccount.scans.at(0) ?? null;

                return (
                  <tr key={connectorAccount.id}>
                    <td>
                      <strong>{connectorAccount.displayName}</strong>
                    </td>
                    <td>{connectorAccount.provider}</td>
                    <td>{connectorAccount.status}</td>
                    <td>
                      {latestConnectorScan?.status ?? "No scan"}
                      <span className="muted-line">
                        {formatDate(latestConnectorScan?.completedAt ?? null)}
                      </span>
                    </td>
                    <td>{connectorAccount._count.externalApps}</td>
                    <td>{connectorAccount._count.scans}</td>
                    <td>{formatDate(connectorAccount.createdAt)}</td>
                    <td>
                      <form action={runScanAction}>
                        <input
                          name="connectorAccountId"
                          type="hidden"
                          value={connectorAccount.id}
                        />
                        <button className="button-secondary compact" type="submit">
                          Run Scan
                        </button>
                      </form>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {mockConnector ? <p className="helper-text">Mock connector ready for local scans.</p> : null}
    </section>
  );
}
