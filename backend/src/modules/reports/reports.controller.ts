import { Request, Response, NextFunction } from 'express';
import { reportsService } from './reports.service';
import { sendSuccess } from '../../common/utils/responseFormatter';
import { ValidationError } from '../../common/errors/HttpErrors';
import { isTimeBucket } from '../../common/utils/paid-revenue';
import { customReportService, isAreaKind } from './custom-report.service';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function optionalQueryString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

export class ReportsController {
  private getTenantId(req: Request): string {
    return req.context.tenantId;
  }

  private getFilters(req: Request) {
    return {
      dateFrom: req.query.dateFrom as string | undefined,
      dateTo: req.query.dateTo as string | undefined,
      salesRepId: req.query.salesRepId as string | undefined,
      granularity: req.query.granularity as 'week' | 'month' | undefined,
      reportType: req.query.reportType as 'sales' | 'revenue' | undefined,
    };
  }

  async getSalesSummary(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await reportsService.getSalesSummary(this.getTenantId(req), this.getFilters(req));
      sendSuccess(res, data);
    } catch (error) {
      next(error);
    }
  }

  async getSalesRepPerformance(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await reportsService.getSalesRepPerformance(this.getTenantId(req), this.getFilters(req));
      sendSuccess(res, data);
    } catch (error) {
      next(error);
    }
  }

  async getRevenueOverTime(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const filters = {
        ...this.getFilters(req),
        granularity: (req.query.granularity as 'week' | 'month') || 'month',
      };
      const data = await reportsService.getRevenueOverTime(this.getTenantId(req), filters);
      sendSuccess(res, data);
    } catch (error) {
      next(error);
    }
  }

  /** GET /reports/custom?groupBy=day|week|month&area=city|region|fsa&from&to&areaValue&leadSourceId&salesRepId */
  async getCustomReport(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const groupBy = optionalQueryString(req.query.groupBy);
      const area = optionalQueryString(req.query.area);
      const leadSourceId = optionalQueryString(req.query.leadSourceId);
      const salesRepId = optionalQueryString(req.query.salesRepId);
      const from = optionalQueryString(req.query.from);
      const to = optionalQueryString(req.query.to);
      if (groupBy && !isTimeBucket(groupBy)) throw new ValidationError('groupBy must be day, week or month');
      if (area && !isAreaKind(area)) throw new ValidationError('area must be city, region or fsa');
      if (leadSourceId && !UUID_RE.test(leadSourceId)) throw new ValidationError('leadSourceId must be a valid id');
      if (salesRepId && !UUID_RE.test(salesRepId)) throw new ValidationError('salesRepId must be a valid id');
      for (const [name, value] of [['from', from], ['to', to]] as const) {
        if (value && Number.isNaN(new Date(value).getTime())) throw new ValidationError(`${name} must be a date`);
      }

      const data = await customReportService.getReport(this.getTenantId(req), {
        groupBy: groupBy as any,
        area: area as any,
        from,
        to,
        areaValue: optionalQueryString(req.query.areaValue),
        leadSourceId,
        salesRepId,
      });
      sendSuccess(res, data);
    } catch (error) {
      next(error);
    }
  }

  async exportCsv(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const csv = await reportsService.exportCsv(this.getTenantId(req), this.getFilters(req));
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename=sales-report.csv');
      res.send(csv);
    } catch (error) {
      next(error);
    }
  }

  async getSalesReps(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await reportsService.getSalesReps(this.getTenantId(req));
      sendSuccess(res, data);
    } catch (error) {
      next(error);
    }
  }
}

export const reportsController = new ReportsController();
