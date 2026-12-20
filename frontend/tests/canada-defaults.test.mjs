// Final-A #111: Canadian defaults across signup, onboarding, forms and the /crm footer.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

function detectWith(languages) {
  const source = src('hooks/useSignupWizard.ts');
  const ast = ts.createSourceFile('w.ts', source, ts.ScriptTarget.Latest, true);
  const parts = [];
  ts.forEachChild(ast, (node) => {
    if ((ts.isFunctionDeclaration(node) && node.name?.text === 'detectCountryCode')
      || (ts.isVariableStatement(node) && node.getText(ast).includes('COUNTRIES: CountryOption[]'))) parts.push(node.getText(ast));
  });
  const js = ts.transpileModule(`${parts.join('\n')}\nexport { detectCountryCode, COUNTRIES };`, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const module = { exports: {} };
  new Function('module', 'exports', 'navigator', js)(module, module.exports, { languages, language: languages[0] });
  return module.exports;
}

test('signup country defaults to Canada, even for an en-US browser', () => {
  assert.equal(detectWith(['en-US']).detectCountryCode(), 'CA');
  assert.equal(detectWith(['en-CA']).detectCountryCode(), 'CA');
  assert.equal(detectWith(['fr-FR']).detectCountryCode(), 'FR');
  assert.equal(detectWith(['xx']).detectCountryCode(), 'CA');
  assert.equal(detectWith(['en-US']).COUNTRIES[0].code, 'CA');
});

test('onboarding currency falls back to CAD, not USD', () => {
  assert.match(src('pages/Onboarding.tsx'), /currency: \(country !== "US" && currencyByCountry\[country\]\) \|\| "CAD"/);
});

test('Canadian labels, placeholders and a current-year footer', () => {
  const employee = src('components/employees/AddEmployeeDialog.tsx');
  assert.match(employee, /<FormLabel>Province<\/FormLabel>/);
  assert.match(employee, /<FormLabel>Postal Code<\/FormLabel>/);
  assert.doesNotMatch(employee, /\(555\) 123-4567/);
  const estimator = src('components/site/LeadCaptureForm.tsx');
  assert.doesNotMatch(estimator, /Dallas, TX/);
  assert.match(estimator, /Toronto, ON/);
  const crm = src('pages/CRMPage.tsx');
  assert.match(crm, /© \{new Date\(\)\.getFullYear\(\)\} Yoursoft Digital/);
  assert.doesNotMatch(crm, /© 2024/);
});
