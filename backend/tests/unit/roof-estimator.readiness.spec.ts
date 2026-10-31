jest.mock('axios', () => ({ get: jest.fn(), post: jest.fn() }));
jest.mock('openai', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('../../src/config', () => ({ config: {
  ai: { openaiApiKey: 'synthetic-openai-key', openaiModel: 'synthetic-model' },
  integrations: {
    paidEstimatorUsageEnabled: true,
    google: { staticMapsApiKey: 'synthetic-maps-key', solarApiKey: 'synthetic-solar-key' },
    aiServiceUrl: 'http://127.0.0.1:8001', heatServiceUrl: 'http://127.0.0.1:5001',
    samServiceUrl: 'http://127.0.0.1:5002', nearmapApiKey: 'synthetic-nearmap-key',
    eagleview: {
      environment: 'sandbox', baseUrl: 'https://example.test', tokenUrl: 'https://example.test/token',
      clientId: 'synthetic-client', clientSecret: 'synthetic-secret',
    },
  },
} }));
jest.mock('../../src/config/database', () => ({ prisma: {
  roofData: { findFirst: jest.fn(), create: jest.fn() },
  roofEstimate: { findFirst: jest.fn(), update: jest.fn() },
  solarRoofData: { create: jest.fn() },
} }));
jest.mock('../../src/modules/roof-estimator/roof-estimator.repository', () => ({ roofEstimatorRepository: { findById: jest.fn() } }));
jest.mock('../../src/common/services/activity-logger.service', () => ({ activityLogger: { log: jest.fn() } }));
jest.mock('../../src/common/utils/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } }));
jest.mock('../../src/common/middleware/auth.middleware', () => ({ authenticate: jest.fn(), loadEmployee: jest.fn() }));

import axios from 'axios';
import OpenAI from 'openai';
import { config } from '../../src/config';
import { prisma } from '../../src/config/database';
import { logger } from '../../src/common/utils/logger';
import { roofEstimatorService } from '../../src/modules/roof-estimator/roof-estimator.service';
import { roofEstimatorRepository } from '../../src/modules/roof-estimator/roof-estimator.repository';
import { roofEstimatorController } from '../../src/modules/roof-estimator/roof-estimator.controller';
import { nearmapService } from '../../src/modules/roof-estimator/nearmap.service';
import { solarRoofService } from '../../src/modules/roof-estimator/solar-roof.service';
import { satelliteImageUrlSchema, nearmapExtractSchema } from '../../src/modules/roof-estimator/roof-estimator.validators';
import router from '../../src/modules/roof-estimator/roof-estimator.routes';
import eagleViewRouter from '../../src/modules/eagleview/eagleview.routes';
import { eagleViewController } from '../../src/modules/eagleview/eagleview.controller';
import { eagleViewAuthService } from '../../src/modules/eagleview/eagleview-auth.service';
import { eagleViewMeasurementService } from '../../src/modules/eagleview/eagleview-measurement.service';
import { eagleViewImageryService } from '../../src/modules/eagleview/eagleview-imagery.service';
import { requirePaidEstimatorUsage } from '../../src/modules/roof-estimator/paid-provider-access';

const get = axios.get as jest.Mock;
const post = axios.post as jest.Mock;
const openai = OpenAI as unknown as jest.Mock;
const completion = jest.fn();
const imageUrl = 'https://maps.googleapis.com/maps/api/staticmap?center=43,-79&zoom=20&size=640x640&maptype=satellite&key=synthetic';
const input = { roofAreaSqft: 1500, roofType: 'gable', material: 'asphalt' };
const estimate = {
  summary: 'Synthetic roofing job', laborCost: 1000, materialCost: 2000, totalEstimate: 3000,
  breakdown: [{ item: 'Labor', total: 1000 }, { item: 'Materials', total: 2000 }],
  timeline: '2 days', notes: ['Synthetic QA only'],
};
const solarResponse = { solarPotential: {
  wholeRoofStats: { areaMeters2: 100 }, roofSegmentStats: [], maxSunshineHoursPerYear: 1000,
  maxArrayPanelsCount: 10, carbonOffsetFactorKgPerMwh: 1,
} };
const extractInput = { clientId: 'client-a', tenantId: 'tenant-a', latitude: 43, longitude: -79 };

beforeEach(() => {
  jest.clearAllMocks();
  // Every transport is mocked and fails closed unless a test supplies a response.
  get.mockReset().mockRejectedValue(new Error('Unexpected synthetic GET'));
  post.mockReset().mockRejectedValue(new Error('Unexpected synthetic POST'));
  completion.mockReset().mockResolvedValue({
    choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(estimate) } }],
    model: 'synthetic-model', usage: { prompt_tokens: 100, completion_tokens: 50 },
  });
  openai.mockReset().mockImplementation(() => ({ chat: { completions: { create: completion } } }));
  (config.ai as any).openaiApiKey = 'synthetic-openai-key';
  (config.integrations as any).paidEstimatorUsageEnabled = true;
  (prisma.roofData.findFirst as jest.Mock).mockReset().mockResolvedValue(null);
  (prisma.roofData.create as jest.Mock).mockReset().mockImplementation(async ({ data }) => ({ id: 'roof-data', ...data }));
  (prisma.roofEstimate.findFirst as jest.Mock).mockReset().mockResolvedValue({ id: 'estimate-a' });
  (prisma.solarRoofData.create as jest.Mock).mockReset().mockResolvedValue({ id: 'solar-a' });
  (roofEstimatorRepository.findById as jest.Mock).mockReset().mockResolvedValue({ id: 'estimate-a' });
});
afterEach(() => jest.restoreAllMocks());

describe('onboarding address suggestions', () => {
  test('returns free address matches while paid estimator providers are disabled', async () => {
    (config.integrations as any).paidEstimatorUsageEnabled = false;
    get.mockResolvedValue({ data: { features: [{ properties: {
      housenumber: '123', street: 'Test Street', city: 'Toronto', state: 'Ontario',
      postcode: 'M5V 1A1', country: 'Canada', countrycode: 'CA',
    } }] } });

    await expect(roofEstimatorService.autocompleteOnboardingAddress('123 Test')).resolves.toEqual([
      { description: '123 Test Street, Toronto, Ontario M5V 1A1, Canada', placeId: '' },
    ]);
    expect(get).toHaveBeenCalledWith(
      'https://photon.komoot.io/api/',
      expect.objectContaining({ params: expect.objectContaining({ q: '123 Test', limit: 6 }) }),
    );
  });
});

describe('AI estimate generation', () => {
  test('uses configured model, bounded timeout, no paid retry, validated costs and actual token metrics', async () => {
    expect(await roofEstimatorService.generateEstimate(input)).toEqual(estimate);
    expect(openai).toHaveBeenCalledWith({ apiKey: 'synthetic-openai-key', timeout: 30000, maxRetries: 0 });
    expect(completion).toHaveBeenCalledTimes(1);
    expect(completion.mock.calls[0][0]).toMatchObject({ model: 'synthetic-model', max_tokens: 2000 });
    expect(logger.info).toHaveBeenCalledWith('OpenAI estimate generated', expect.objectContaining({ promptTokens: 100, completionTokens: 50 }));
  });

  test('missing credentials fail before constructing a paid client', async () => {
    (config.ai as any).openaiApiKey = '   ';
    await expect(roofEstimatorService.generateEstimate(input)).rejects.toMatchObject({ statusCode: 503 });
    expect(openai).not.toHaveBeenCalled();
  });

  test.each([Infinity, NaN, 0, -1])('invalid area %s never starts provider work', async roofAreaSqft => {
    await expect(roofEstimatorService.generateEstimate({ ...input, roofAreaSqft })).rejects.toMatchObject({ statusCode: 400 });
    expect(openai).not.toHaveBeenCalled();
  });

  test('oversized prompt fields fail before provider work', async () => {
    await expect(roofEstimatorService.generateEstimate({ ...input, location: 'x'.repeat(501) })).rejects.toMatchObject({ statusCode: 400 });
    expect(openai).not.toHaveBeenCalled();
  });

  test.each([
    '{invalid', '{}', 'null', '[]',
    JSON.stringify({ ...estimate, totalEstimate: -1 }),
    JSON.stringify({ ...estimate, materialCost: '2000' }),
    JSON.stringify({ ...estimate, totalEstimate: 5000 }),
    JSON.stringify({ ...estimate, laborCost: 5000 }),
    JSON.stringify({ ...estimate, breakdown: [] }),
  ])('rejects malformed or inconsistent response %s', async content => {
    completion.mockResolvedValue({ choices: [{ finish_reason: 'stop', message: { content } }] });
    await expect(roofEstimatorService.generateEstimate(input)).rejects.toMatchObject({ statusCode: 503 });
    expect(completion).toHaveBeenCalledTimes(1);
  });

  test.each(['length', 'content_filter', null])('rejects incomplete completion %s', async finish_reason => {
    completion.mockResolvedValue({ choices: [{ finish_reason, message: { content: JSON.stringify(estimate) } }] });
    await expect(roofEstimatorService.generateEstimate(input)).rejects.toMatchObject({ statusCode: 503 });
  });

  test('timeout/provider errors are not retried or leaked into API responses or logs', async () => {
    completion.mockRejectedValue(Object.assign(new Error('secret-provider-key and account details'), { status: 429 }));
    await expect(roofEstimatorService.generateEstimate(input)).rejects.toThrow('AI estimate generation failed. Please try again later.');
    expect(completion).toHaveBeenCalledTimes(1);
    expect(JSON.stringify((logger.error as jest.Mock).mock.calls)).not.toContain('secret-provider-key');
  });
});

describe('Imagery and inference safety', () => {
  test.each([
    'not a URL', 'http://127.0.0.1/admin', 'http://169.254.169.254/latest/meta-data/',
    'file:///etc/passwd', 'https://example.test/image.png',
    'https://maps.googleapis.com.example.test/maps/api/staticmap',
    'https://maps.googleapis.com@127.0.0.1/maps/api/staticmap',
    'https://user:pass@maps.googleapis.com/maps/api/staticmap',
    'http://maps.googleapis.com/maps/api/staticmap',
    'https://maps.googleapis.com:8443/maps/api/staticmap',
    'https://maps.googleapis.com/redirect',
  ])('rejects unsafe image URL %s before fetching or forwarding to Python', async url => {
    expect(satelliteImageUrlSchema.safeParse(url).success).toBe(false);
    await expect(roofEstimatorService.fetchSatelliteImageBuffer(url)).rejects.toMatchObject({ statusCode: 400 });
    await expect(roofEstimatorService.detectRoofPlanes(url)).rejects.toMatchObject({ statusCode: 400 });
    await expect(roofEstimatorService.segmentRoof(url)).rejects.toMatchObject({ statusCode: 400 });
    expect(get).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
  });

  test('supported satellite images are bounded and cannot redirect to another host', async () => {
    const image = Buffer.from('synthetic image');
    get.mockResolvedValue({ data: image, headers: { 'content-type': 'image/png' } });
    expect(await roofEstimatorService.fetchSatelliteImageBuffer(imageUrl)).toEqual(image);
    expect(get).toHaveBeenCalledWith(imageUrl, expect.objectContaining({ timeout: 15000, maxRedirects: 0, maxContentLength: 5 * 1024 * 1024 }));
  });

  test.each([
    ['detectRoofPlanes', 60000, '/analyze-roof'],
    ['segmentRoof', 120000, '/segment-roof'],
  ] as const)('%s times out once without repeating paid imagery downloads', async (method, timeout, endpoint) => {
    post.mockRejectedValue({ code: 'ECONNABORTED', message: 'synthetic secret' });
    await expect(roofEstimatorService[method](imageUrl)).rejects.toMatchObject({ statusCode: 503 });
    expect(post).toHaveBeenCalledTimes(1);
    expect(post.mock.calls[0][0]).toContain(endpoint);
    expect(post.mock.calls[0][2]).toEqual({ timeout });
  });

  test.each(['text/html', 'application/json', undefined])('rejects unexpected image MIME %s', async contentType => {
    get.mockResolvedValue({ data: Buffer.from('provider error'), headers: { 'content-type': contentType } });
    await expect(roofEstimatorService.fetchSatelliteImageBuffer(imageUrl)).rejects.toMatchObject({ statusCode: 503 });
  });

  test.each([0, 5 * 1024 * 1024 + 1])('rejects image byte length %s', async size => {
    get.mockResolvedValue({ data: Buffer.alloc(size), headers: { 'content-type': 'image/png' } });
    await expect(roofEstimatorService.fetchSatelliteImageBuffer(imageUrl)).rejects.toMatchObject({ statusCode: 503 });
  });

  test.each([false, undefined, true])('AI health requires actual loaded model: %s', async model_loaded => {
    get.mockResolvedValue({ data: { status: 'healthy', model_loaded } });
    expect(await roofEstimatorService.checkAiHealth()).toBe(model_loaded === true);
    expect(get.mock.calls[0][1].timeout).toBe(5000);
  });

  test('segmentation viewer permission cannot trigger inference', async () => {
    const route = router.stack.find((layer: any) => layer.route?.path === '/segment-roof')?.route;
    if (!route) throw new Error('Missing segmentation route');
    const next = jest.fn();
    await route.stack[0].handle({ permissions: ['roof-estimator.view'] } as any, {} as any, next);
    expect(next.mock.calls[0][0]).toMatchObject({ statusCode: 403 });
    expect(post).not.toHaveBeenCalled();
  });

  test('segmentation rejects unsafe URLs through route validation', async () => {
    const route = router.stack.find((layer: any) => layer.route?.path === '/segment-roof')?.route;
    if (!route) throw new Error('Missing segmentation route');
    const next = jest.fn();
    await route.stack[2].handle({ body: { satelliteImageUrl: 'http://127.0.0.1/admin' } } as any, {} as any, next);
    expect(next.mock.calls[0][0]).toMatchObject({ statusCode: 422 });
  });

  test('failed image fetch does not start optional paid Solar validation', async () => {
    const solar = jest.spyOn(solarRoofService, 'getRoofInsights');
    jest.spyOn(roofEstimatorService, 'fetchSatelliteImageBuffer').mockRejectedValue(new Error('image failure'));
    await expect(roofEstimatorService.detectRoofSegmented({ lat: 43, lng: -79, tenantId: 'tenant-a' })).rejects.toThrow('image failure');
    expect(solar).not.toHaveBeenCalled();
  });

  test('foreign estimate fails before any provider request', async () => {
    (roofEstimatorRepository.findById as jest.Mock).mockResolvedValue(null);
    await expect(roofEstimatorService.detectRoofSegmented({ lat: 43, lng: -79, tenantId: 'tenant-a', estimateId: 'foreign' })).rejects.toMatchObject({ statusCode: 404 });
    expect(get).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
  });
});

describe('Nearmap paid-call controls', () => {
  test.each([401, 403, 429, 500, undefined])('coverage failure %s does not claim coverage or start paid extraction', async status => {
    get.mockRejectedValue({ response: { status }, message: 'synthetic secret' });
    await expect(nearmapService.extract(extractInput)).rejects.toMatchObject({ statusCode: 503 });
    expect(get).toHaveBeenCalledTimes(1);
    expect(get.mock.calls[0][0]).toContain('/coverage.json');
    expect(prisma.roofData.create).not.toHaveBeenCalled();
  });

  test('genuine no coverage never calls features', async () => {
    get.mockResolvedValue({ data: { surveys: [] } });
    await expect(nearmapService.extract(extractInput)).rejects.toMatchObject({ statusCode: 400 });
    expect(get).toHaveBeenCalledTimes(1);
  });

  test('feature timeout is attempted once, not three times', async () => {
    get.mockResolvedValueOnce({ data: { surveys: [{ packs: ['roof'] }] } })
      .mockRejectedValueOnce({ code: 'ECONNABORTED' });
    await expect(nearmapService.extract(extractInput)).rejects.toMatchObject({ statusCode: 503 });
    expect(get).toHaveBeenCalledTimes(2);
    expect(prisma.roofData.create).not.toHaveBeenCalled();
  });

  test.each([{}, { features: {} }, { features: [null] }, { features: [] }])('unusable features are not persisted as successful measurements: %j', async data => {
    get.mockResolvedValueOnce({ data: { surveys: [{}] } }).mockResolvedValueOnce({ data });
    await expect(nearmapService.extract(extractInput)).rejects.toThrow();
    expect(prisma.roofData.create).not.toHaveBeenCalled();
  });

  test('cache is tenant/client/provider/coordinate scoped and avoids provider calls', async () => {
    const cached = { id: 'cached-roof' };
    (prisma.roofData.findFirst as jest.Mock).mockResolvedValue(cached);
    expect(await nearmapService.extract(extractInput)).toMatchObject({ cached: true, data: cached });
    expect(prisma.roofData.findFirst).toHaveBeenCalledWith({
      where: { ...extractInput, source: 'nearmap' }, orderBy: { createdAt: 'desc' },
    });
    expect(get).not.toHaveBeenCalled();
  });

  test('successful extraction stores actual provider data and force refresh bypasses cache', async () => {
    const features = [{ properties: { featureType: 'roof', areaSqft: 1000 } }];
    get.mockResolvedValueOnce({ data: { surveys: [{}] } }).mockResolvedValueOnce({ data: { features } });
    expect(await nearmapService.extract({ ...extractInput, forceRefresh: true })).toMatchObject({ cached: false, data: { areaSqFt: 1000 } });
    expect(prisma.roofData.findFirst).not.toHaveBeenCalled();
    expect(get).toHaveBeenCalledTimes(2);
  });

  test('zero coordinates remain valid input', () => {
    expect(nearmapExtractSchema.safeParse({ body: { clientId: '11111111-1111-4111-8111-111111111111', latitude: 0, longitude: 0 } }).success).toBe(true);
  });
});

describe('Solar provider and persistence', () => {
  test('tenant ownership is checked before provider spend', async () => {
    (prisma.roofEstimate.findFirst as jest.Mock).mockResolvedValue(null);
    await expect(solarRoofService.getRoofInsights(43, -79, 'tenant-a', 'foreign')).rejects.toMatchObject({ statusCode: 404 });
    expect(prisma.roofEstimate.findFirst).toHaveBeenCalledWith({ where: { id: 'foreign', tenantId: 'tenant-a' }, select: { id: true } });
    expect(get).not.toHaveBeenCalled();
    expect(prisma.solarRoofData.create).not.toHaveBeenCalled();
  });

  test('zero coordinates are accepted and persisted with the caller tenant', async () => {
    get.mockResolvedValue({ data: solarResponse });
    expect(await solarRoofService.getRoofInsights(0, 0, 'tenant-a', 'estimate-a')).toMatchObject({ id: 'solar-a', roofAreaMeters2: 100 });
    expect(get).toHaveBeenCalledTimes(1);
    expect(get.mock.calls[0][1]).toMatchObject({ timeout: 15000, params: { 'location.latitude': 0, 'location.longitude': 0 } });
    expect(prisma.solarRoofData.create).toHaveBeenCalledWith({ data: expect.objectContaining({ tenantId: 'tenant-a', estimateId: 'estimate-a', latitude: 0, longitude: 0 }) });
  });

  test.each([undefined, -1, 0, NaN, Infinity])('invalid roof area %s is not saved', async areaMeters2 => {
    get.mockResolvedValue({ data: { solarPotential: { ...solarResponse.solarPotential, wholeRoofStats: { areaMeters2 } } } });
    await expect(solarRoofService.getRoofInsights(43, -79, 'tenant-a')).rejects.toMatchObject({ statusCode: 503 });
    expect(prisma.solarRoofData.create).not.toHaveBeenCalled();
  });

  test('segmented estimate persistence failure cannot return a false success', async () => {
    jest.spyOn(roofEstimatorService, 'detectRoofSegmented').mockResolvedValue({ measurements: {}, solarInsights: null, validation: null, aiModel: 'synthetic', processingTimeSec: 1 } as any);
    (prisma.roofEstimate.update as jest.Mock).mockRejectedValue(new Error('synthetic persistence failure'));
    const res: any = { status: jest.fn().mockReturnThis(), json: jest.fn() }, next = jest.fn();
    await roofEstimatorController.detectSegmented({ context: { tenantId: 'tenant-a' }, body: { estimateId: 'estimate-a' } } as any, res, next);
    expect(next.mock.calls[0][0]).toMatchObject({ message: 'synthetic persistence failure' });
    expect(res.json).not.toHaveBeenCalled();
  });
});

describe('Default-off paid provider release gate', () => {
  const guarded = [
    ['get', '/autocomplete'], ['post', '/place-details'], ['post', '/satellite'],
    ['post', '/parcel-boundary'], ['post', '/detect'], ['post', '/nearmap-extract'],
    ['get', '/nearmap-coverage'], ['post', '/solar-insights'], ['post', '/detect-segmented'],
    ['post', '/generate-estimate'], ['post', '/segment-roof'],
  ];
  const eagleViewGuarded = [['post', '/orders'], ['post', '/orders/instant'], ['get', '/orders/:orderId']];
  const permissions = ['roof-estimator.view', 'roof-estimator.create', 'roof-estimator.update', 'roof-estimator.settings', 'roof-estimator.delete'];

  async function runRoute(target: typeof router, method: string, path: string, body = {}) {
    const route = target.stack.find((layer: any) => layer.route?.path === path && layer.route.methods[method])?.route;
    if (!route) throw new Error(`Missing route ${method} ${path}`);
    const req: any = { body, query: {}, params: {}, permissions, context: { tenantId: 'tenant-a' }, user: { userId: 'user-a' } };
    const res: any = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    let error: any;
    for (const layer of route.stack) {
      await layer.handle(req, res, value => { error = value; });
      if (error) break;
    }
    return { error, res };
  }

  test.each([undefined, false, null, 'true', 'false', 1])('gate fails closed for runtime value %s', async value => {
    (config.integrations as any).paidEstimatorUsageEnabled = value;
    const { error, res } = await runRoute(router, 'post', '/generate-estimate', { ...input, paidEstimatorUsageEnabled: true, usageVerified: true });
    expect(error).toMatchObject({ statusCode: 503, code: 'SERVICE_UNAVAILABLE' });
    expect(error.message).toContain('verified server-side usage accounting');
    expect(res.json).not.toHaveBeenCalled();
    expect(completion).not.toHaveBeenCalled();
    expect(get).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
  });

  test.each(guarded)('%s /roof-estimator%s is blocked before validation or provider work', async (method, path) => {
    (config.integrations as any).paidEstimatorUsageEnabled = false;
    expect((await runRoute(router, method, path)).error).toMatchObject({ statusCode: 503 });
    expect(get).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
    expect(openai).not.toHaveBeenCalled();
  });

  test.each(eagleViewGuarded)('%s /eagleview%s is blocked even in sandbox', async (method, path) => {
    (config.integrations as any).paidEstimatorUsageEnabled = false;
    expect((await runRoute(eagleViewRouter, method, path)).error).toMatchObject({ statusCode: 503 });
    expect(get).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
  });

  test('exact gate coverage excludes every manual, saved-history and local health route', () => {
    const withGate = (target: typeof router) => target.stack.filter(layer => layer.route)
      .filter(layer => layer.route!.stack.some(item => item.handle === requirePaidEstimatorUsage))
      .map(layer => layer.route!.path).sort();
    expect(withGate(router)).toEqual(guarded.map(([, path]) => path).sort());
    expect(withGate(eagleViewRouter)).toEqual(eagleViewGuarded.map(([, path]) => path).sort());
  });

  test('manual area calculation still succeeds with the gate off', async () => {
    (config.integrations as any).paidEstimatorUsageEnabled = false;
    const { error, res } = await runRoute(router, 'post', '/calculate-area', { roofAreaSqft: 1000, pitch: '0/12' });
    expect(error).toBeUndefined();
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true, data: expect.objectContaining({ trueSurfaceAreaSqft: 1000 }) }));
    expect(get).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
  });

  test('draft saving and saved estimate history remain accessible with the gate off', async () => {
    (config.integrations as any).paidEstimatorUsageEnabled = false;
    const saved = { id: 'saved-draft', status: 'draft' };
    jest.spyOn(roofEstimatorService, 'create').mockResolvedValue(saved as any);
    jest.spyOn(roofEstimatorService, 'getMany').mockResolvedValue({ data: [saved], meta: {} } as any);
    const draft = await runRoute(router, 'post', '/', {
      address: 'Synthetic QA address', latitude: 0, longitude: 0, roofAreaSqft: 1000,
      confidence: 100, pricePerSqft: 0, totalEstimate: 0, status: 'draft', measurementSource: 'manual',
    });
    expect(draft.error).toBeUndefined();
    expect(draft.res.json).toHaveBeenCalled();
    expect((await runRoute(router, 'get', '/')).error).toBeUndefined();
    expect(roofEstimatorService.getMany).toHaveBeenCalled();
    expect(get).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
  });

  test('EagleView health becomes local configuration-only while the gate is off', async () => {
    (config.integrations as any).paidEstimatorUsageEnabled = false;
    const res: any = { json: jest.fn() };
    await eagleViewController.healthCheck({} as any, res);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ configured: true, paidUsageEnabled: false, authenticated: false }) }));
    expect(get).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
  });

  const address = { addressLine1: 'Synthetic', city: 'Omaha', state: 'NE', postalCode: '68102', country: 'US' };
  test.each([
    ['autocomplete', () => roofEstimatorService.autocompleteAddress('Synthetic')],
    ['geocode', () => roofEstimatorService.geocodeAddress('Synthetic')],
    ['fallback geocode', () => roofEstimatorService.geocodeAddressWithFallback('Synthetic', 'test')],
    ['place details', () => roofEstimatorService.getPlaceDetails('synthetic')],
    ['image download', () => roofEstimatorService.fetchSatelliteImageBuffer(imageUrl)],
    ['YOLO', () => roofEstimatorService.detectRoof({ imageBuffer: Buffer.from('synthetic') })],
    ['HEAT', () => roofEstimatorService.detectRoofPlanes(imageUrl)],
    ['SAM', () => roofEstimatorService.segmentRoof(imageUrl)],
    ['segmented pipeline', () => roofEstimatorService.detectRoofSegmented({ lat: 43, lng: -79, tenantId: 'tenant-a' })],
    ['OpenAI', () => roofEstimatorService.generateEstimate(input)],
    ['ATTOM', () => roofEstimatorService.getParcelBoundary(43, -79)],
    ['Nearmap coverage', () => nearmapService.checkCoverage(43, -79)],
    ['Nearmap features', () => nearmapService.fetchFromNearmap(43, -79)],
    ['Nearmap extraction', () => nearmapService.extract(extractInput)],
    ['Solar provider', () => solarRoofService.fetchBuildingInsights(43, -79)],
    ['Solar pipeline', () => solarRoofService.getRoofInsights(43, -79, 'tenant-a')],
    ['EagleView OAuth', () => eagleViewAuthService.getToken()],
    ['EagleView ordering', () => eagleViewMeasurementService.placeOrder(address)],
    ['EagleView lookup', () => eagleViewMeasurementService.getInstantMeasurement(address)],
    ['EagleView report', () => eagleViewMeasurementService.getReport(123)],
    ['EagleView imagery', () => eagleViewImageryService.getPropertyImagery(43, -79)],
    ['EagleView imagery availability', () => eagleViewImageryService.getAvailableImagery(43, -79)],
  ] as const)('%s service cannot bypass the HTTP release gate', async (_name, invoke) => {
    (config.integrations as any).paidEstimatorUsageEnabled = false;
    await expect(invoke()).rejects.toMatchObject({ statusCode: 503 });
    expect(get).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
    expect(openai).not.toHaveBeenCalled();
  });

  test('gate-off code cannot mint a satellite URL exposing the configured server key', () => {
    (config.integrations as any).paidEstimatorUsageEnabled = false;
    expect(() => roofEstimatorService.getSatelliteImageUrl(43, -79)).toThrow('Paid roof-estimator providers are disabled');
  });
});
