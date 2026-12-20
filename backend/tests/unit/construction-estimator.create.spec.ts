// QA #55: saving a new construction estimate threw away every line item.
// QA #70: wastage % ignored; tax excluded overhead and profit.

jest.mock('../../src/modules/construction-estimator/construction-estimator.repository', () => ({
  constructionEstimatorRepository: {
    create: jest.fn(), findById: jest.fn(), update: jest.fn(),
    replaceMaterials: jest.fn(), replaceLabour: jest.fn(), replaceEquipment: jest.fn(), replaceTransport: jest.fn(),
  },
}));
jest.mock('../../src/common/utils/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } }));

import { constructionEstimatorRepository as repo } from '../../src/modules/construction-estimator/construction-estimator.repository';
import { constructionEstimatorService } from '../../src/modules/construction-estimator/construction-estimator.service';

const r = repo as any;

beforeEach(() => {
  jest.resetAllMocks();
  r.create.mockResolvedValue({ id: 'est-1' });
  r.update.mockImplementation(async (_id: string, _t: string, data: any) => ({ id: 'est-1', ...data }));
});

it('persists the line items sent with the first save and returns real totals', async () => {
  r.findById.mockResolvedValue({
    id: 'est-1', taxPercent: 13, overheadPercent: 10, profitPercent: 15, wastagePercent: 0,
    materials: [{ totalCost: 1000 }], labour: [{ totalCost: 500 }], equipment: [], transport: [],
  });
  const result: any = await constructionEstimatorService.create('tenant-1', 'emp-1', {
    projectName: 'Garage roof', taxPercent: 13, overheadPercent: 10, profitPercent: 15, wastagePercent: 0,
    materials: [{ materialName: 'Shingles', quantity: 10, ratePerUnit: 100 }],
    labour: [{ labourType: 'ROOFER', numberOfWorkers: 1, workingDays: 2, ratePerDay: 250 }],
  });
  expect(r.replaceMaterials).toHaveBeenCalledWith('est-1', [expect.objectContaining({ materialName: 'Shingles', totalCost: 1000 })]);
  expect(r.replaceLabour).toHaveBeenCalledWith('est-1', [expect.objectContaining({ totalCost: 500 })]);
  expect(result.subtotal).toBe(1500);
  expect(result.grandTotal).toBeGreaterThan(0);
});

it('adds wastage to materials and taxes overhead and profit too', async () => {
  r.findById.mockResolvedValue({
    id: 'est-1', taxPercent: 10, overheadPercent: 10, profitPercent: 10, wastagePercent: 10,
    materials: [{ totalCost: 1000 }], labour: [], equipment: [], transport: [],
  });
  const result: any = await constructionEstimatorService.recalculate('est-1', 'tenant-1');
  // 1000 + 10% wastage = 1100; overhead 110, profit 110 → 1320; tax 10% = 132 → 1452.
  expect(result).toMatchObject({ totalMaterialCost: 1100, subtotal: 1100, taxAmount: 132, grandTotal: 1452 });
});
