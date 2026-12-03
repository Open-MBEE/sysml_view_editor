import { TooltipProvider } from '$lib/ui/primitives/tooltip';
import { createElement } from 'react';
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { SourcePaneHeader } from './SourcePaneHeader';

describe('source state during model operations', () => {
  for (const unapplied of [false, true]) {
    it(`retains ${unapplied ? 'draft' : 'applied'} status while busy`, () => {
      const html = renderToStaticMarkup(
        createElement(
          TooltipProvider,
          null,
          createElement(SourcePaneHeader, {
            fileName: 'model.sysml',
            fileUnapplied: unapplied,
            tools: null,
            state: { busy: true, unapplied, canUndo: false, canRedo: false },
            onUndo() {},
            onRedo() {},
            onDiscard() {},
            onApply() {},
          }),
        ),
      );
      expect(html).toContain(
        unapplied ? 'Draft not applied' : 'Source applied',
      );
      expect(html).toContain('Model operation in progress');
      expect(html).not.toContain('Working…');
      expect(html).not.toContain(
        unapplied ? 'Source applied' : 'Draft not applied',
      );
    });
  }
});
