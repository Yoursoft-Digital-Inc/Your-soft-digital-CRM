import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

const require = createRequire(import.meta.url);
const mocks = {
  '@/components/ui/dialog': `import React from 'react';
    export const Dialog = ({ open, children }) => open ? children : null;
    export const DialogContent = props => React.createElement('dialog', props);
    export const DialogHeader = props => React.createElement('header', props);
    export const DialogTitle = props => React.createElement('h2', props);
    export const DialogDescription = props => React.createElement('p', { ...props, 'data-dialog-description': true });`,
  '@/components/ui/form': `
    export const Form = ({ children }) => children;
    export const FormField = () => null;
    export const FormControl = () => null;
    export const FormItem = () => null;
    export const FormLabel = () => null;
    export const FormMessage = () => null;
    export const FormDescription = () => null;`,
};
async function compile(name, isMobile) {
  const modules = {
    ...mocks,
    '@/hooks/useIsMobile': `export const useIsMobile = () => ({ isMobile: ${isMobile} });`,
  };
  const result = await build({
    absWorkingDir: fileURLToPath(new URL('../', import.meta.url)),
    entryPoints: [`src/components/employees/${name}.tsx`],
    bundle: true, write: false, format: 'cjs', platform: 'node', target: 'node20',
    tsconfig: 'tsconfig.app.json', external: ['react', 'react/jsx-runtime'],
    plugins: [{ name: 'dialog-description-mocks', setup(builder) {
      builder.onResolve({ filter: /.*/ }, ({ path }) => path in modules ? { path, namespace: 'mock' } : undefined);
      builder.onLoad({ filter: /.*/, namespace: 'mock' }, ({ path }) => ({ contents: modules[path], loader: 'js' }));
    } }],
  });
  const module = { exports: {} };
  new Function('require', 'module', 'exports', result.outputFiles[0].text)(require, module, module.exports);
  return module.exports[name];
}
for (const isMobile of [false, true]) {
  for (const [name, editing, title, description] of [
    ['AddDepartmentDialog', false, 'Create New Department', 'Department details, leadership, and annual budget.'],
    ['AddDepartmentDialog', true, 'Edit Department', 'Department details, leadership, and annual budget.'],
    ['AddLeaveRequestDialog', false, 'Request Time Off', 'Time-off dates and reason for review.'],
  ]) {
    const Component = await compile(name, isMobile);
    test(`${title} has a shared DialogDescription on ${isMobile ? 'mobile' : 'desktop'}`, async () => {
      let renderer;
      try {
        await act(async () => {
          renderer = TestRenderer.create(React.createElement(Component, {
            open: true, onOpenChange() {}, onSubmit() {}, employees: [], leaveBalances: [],
            editingDepartment: editing ? { name: 'Roofing', code: 'ROOF', budget: 25000 } : undefined,
          }));
        });
        const content = renderer.root.findByType('dialog');
        const header = content.findByType('header');
        assert.equal(header.findByType('h2').children.join(''), title);
        assert.equal(header.findByProps({ 'data-dialog-description': true }).children.join(''), description);
        assert.equal(Object.hasOwn(content.props, 'aria-describedby'), false, 'Keep automatic Radix description wiring');
      } finally {
        if (renderer) await act(async () => renderer.unmount());
      }
    });
  }
}
