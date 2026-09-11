function insertOnce(source, anchor, addition) {
  if (source.includes(addition)) return source;
  if (source.split(anchor).length !== 2) throw new Error('Source anchor changed');
  return source.replace(anchor, anchor + addition);
}

function patchConfig(source) {
  source = insertOnce(source, "  APP_NAME: z.string().default('SaaS CRM'),\n",
    "  SALES_ADMIN_API_URL: z.string().url().default('https://salesapi.zodo.ca/api/v1/admin'),\n" +
    "  SALES_ADMIN_EMAIL: z.string().email().optional(),\n" +
    "  SALES_ADMIN_PASSWORD: z.string().min(1).optional(),\n");
  return insertOnce(source, '    jwtExpiry: parsed.data.ADMIN_JWT_EXPIRY,\n',
    '    sales: {\n      apiUrl: parsed.data.SALES_ADMIN_API_URL,\n      email: parsed.data.SALES_ADMIN_EMAIL,\n      password: parsed.data.SALES_ADMIN_PASSWORD,\n    },\n');
}

function patchRoutes(source) {
  source = insertOnce(source, "import { adminSystemService } from './admin-system.service';\n",
    "import { adminSalesGateway } from './admin-sales-gateway';\n");
  return insertOnce(source, 'router.use(adminAuthenticate);\n', "router.use('/crm/sales', adminSalesGateway.handle);\n");
}

function connectionEnv(source, email, password) {
  const retained = source.split('\n').filter(line => !/^\s*(?:export\s+)?SALES_ADMIN_(API_URL|EMAIL|PASSWORD)\s*=/.test(line)).join('\n');
  return retained.replace(/\n*$/, '\n') +
    'SALES_ADMIN_API_URL="https://salesapi.zodo.ca/api/v1/admin"\n' +
    `SALES_ADMIN_EMAIL=${JSON.stringify(email)}\nSALES_ADMIN_PASSWORD=${JSON.stringify(password)}\n`;
}

module.exports = { insertOnce, patchConfig, patchRoutes, connectionEnv };
