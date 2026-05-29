export const scanQueueName = "ai-passport.scans";

export const scanJobName = "scan.run";

export interface ScanJobData {
  connectorAccountId: string;
  enqueuedByUserId?: string;
  organizationId: string;
  scanId?: string;
}
