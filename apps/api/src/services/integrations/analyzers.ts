export interface AnalyzerResultItem {
  parameterCode: string;
  parameterName: string;
  value: number;
  unit: string;
  referenceRange: string;
  criticalLow?: number;
  criticalHigh?: number;
}

export interface AnalyzerFeedPayload {
  analyzerId: string;
  analyzerModel: string;
  sampleBarcode: string;
  timestamp: string;
  results: AnalyzerResultItem[];
}

export interface AnalyzerIngestResponse {
  success: boolean;
  sampleBarcode: string;
  resultsCount: number;
  criticalValuesFlagged: number;
  status: string;
  processedResults: Array<{
    parameter: string;
    value: number;
    unit: string;
    flag: 'NORMAL' | 'ABNORMAL' | 'CRITICAL';
  }>;
}

export function areSimulatorsEnabled(): boolean {
  return process.env.NODE_ENV !== 'production' && (process.env.DEV_SIMULATORS ?? 'true') === 'true';
}

export class AnalyzerService {
  /**
   * Real analyzer ingestion: finds the lab sample by its barcode (sampleId),
   * writes each result as a LabResult (catalog-aware flagging), and moves the
   * sample to TESTED (or CRITICAL when a panic value is present), mirroring
   * the manual result-entry flow. A hospital-side analyzer middleware posts
   * machine output to POST /api/v1/integrations/analyzers/feed.
   */
  async processAnalyzerFeed(
    payload: AnalyzerFeedPayload,
    client: any,
    tenantId: string,
    enteredById: string
  ): Promise<AnalyzerIngestResponse & { sampleId?: string; resultsCreated?: number }> {
    const sample = await client.labSample.findFirst({
      where: { sampleId: payload.sampleBarcode, tenantId },
    });
    if (!sample) {
      throw new Error(`Lab sample not found for barcode ${payload.sampleBarcode}`);
    }

    let criticalCount = 0;
    const processed: AnalyzerIngestResponse['processedResults'] = [];

    for (const r of payload.results) {
      // Catalog lookup for reference ranges / critical limits
      let catalogParam: any = null;
      try {
        catalogParam = await client.diagnosticParameter.findFirst({
          where: { tenantId, OR: [{ code: r.parameterCode }, { name: r.parameterName }] },
          include: { ranges: true },
        });
      } catch {
        catalogParam = null;
      }
      const range =
        catalogParam?.ranges?.find((x: any) => !x.gender || x.gender === 'ANY') || catalogParam?.ranges?.[0];

      const criticalLow = r.criticalLow ?? range?.criticalLow;
      const criticalHigh = r.criticalHigh ?? range?.criticalHigh;
      const minRange = range?.minRange;
      const maxRange = range?.maxRange;

      let flag: 'NORMAL' | 'ABNORMAL' | 'CRITICAL' = 'NORMAL';
      let dbFlag = 'NORMAL';
      if (criticalLow !== undefined && criticalLow !== null && r.value <= criticalLow) {
        flag = 'CRITICAL';
        dbFlag = 'CRITICAL_LOW';
      } else if (criticalHigh !== undefined && criticalHigh !== null && r.value >= criticalHigh) {
        flag = 'CRITICAL';
        dbFlag = 'CRITICAL_HIGH';
      } else if (minRange !== undefined && minRange !== null && r.value < minRange) {
        flag = 'ABNORMAL';
        dbFlag = 'LOW';
      } else if (maxRange !== undefined && maxRange !== null && r.value > maxRange) {
        flag = 'ABNORMAL';
        dbFlag = 'HIGH';
      }
      if (flag === 'CRITICAL') criticalCount++;

      const rangeText =
        r.referenceRange ||
        (minRange != null && maxRange != null ? `${minRange} - ${maxRange}` : '');

      await client.labResult.create({
        data: {
          sampleId: sample.id,
          parameterId: catalogParam ? catalogParam.id : undefined,
          value: String(r.value),
          unit: r.unit || catalogParam?.unit || '',
          referenceRange: rangeText,
          flag: dbFlag,
          method: `Analyzer ${payload.analyzerModel} (${payload.analyzerId})`,
          enteredById,
          notes: `${r.parameterName || r.parameterCode}: auto-ingested from analyzer`,
        },
      });

      processed.push({
        parameter: r.parameterName || r.parameterCode,
        value: r.value,
        unit: r.unit || catalogParam?.unit || '',
        flag,
      });
    }

    await client.labSample.update({
      where: { id: sample.id },
      data: { status: criticalCount > 0 ? 'CRITICAL' : 'TESTED' },
    });

    return {
      success: true,
      sampleBarcode: payload.sampleBarcode,
      sampleId: sample.id,
      resultsCount: payload.results.length,
      resultsCreated: processed.length,
      criticalValuesFlagged: criticalCount,
      status: criticalCount > 0 ? 'CRITICAL_ALERT_TRIGGERED' : 'RESULTS_INGESTED',
      processedResults: processed,
    };
  }
}

export const analyzerService = new AnalyzerService();
