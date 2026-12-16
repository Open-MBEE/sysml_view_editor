import { useEffect, useId, useRef, useState } from 'react';
import { CircleHelp } from 'lucide-react';
import { Button } from '$lib/ui/primitives/button';
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverTrigger,
} from '$lib/ui/primitives/popover';

const steps = [
  {
    title: 'Find your files and views',
    text: 'Use the header Explorer toggle to show or hide the sidebar. Files, Views, Documents and Model fold independently; their actions stay separate.',
    target: '[data-tour-explorer]',
    hidden: 'Choose Show Explorer to reopen the panel.',
  },
  {
    title: 'Choose a layout',
    text: 'Choose Source only, Source + Model or Model only without changing the model representation.',
    target: '[aria-label="Workspace arrangement"]',
  },
  {
    title: 'Apply source changes',
    text: 'Source edits stay in a draft until you choose Apply source. Issues explain errors while your draft is retained.',
    target: '[aria-label="Source actions"]',
    hidden: 'Choose Source only or Source + Model to reveal source actions.',
  },
  {
    title: 'Inspect your model',
    text: 'The Model header selects Diagram view, Requirements table or Traceability matrix independently of workspace arrangement. Tables show project-wide requirements.',
    target: '[aria-label="Model representation"]',
    hidden: 'Choose Source + Model or Model only to reveal these controls.',
  },
  {
    title: 'Save your project',
    text: 'Download project saves your source, drafts and diagram positions in a portable project file.',
    target: 'button[data-tour-download]',
  },
] as const;

export function EditorTour() {
  const descriptionId = useId();
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const trigger = useRef<HTMLButtonElement>(null);
  const anchor = useRef<HTMLElement | null>(null);
  const [target, setTarget] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const candidate = document.querySelector<HTMLElement>(steps[index]!.target);
    const visible = candidate && candidate.getClientRects().length > 0;
    const button = trigger.current;
    const next = visible ? candidate : button;
    anchor.current = next;
    setTarget(next);
    if (next !== button) next?.classList.add('tour-highlight');
    return () => {
      if (next !== button) next?.classList.remove('tour-highlight');
    };
  }, [open, index]);
  const step = steps[index]!;
  const hint =
    target === trigger.current && 'hidden' in step ? step.hidden : undefined;
  return (
    <Popover
      open={open}
      onOpenChange={(value) => {
        setOpen(value);
        if (value) setIndex(0);
      }}
    >
      <PopoverTrigger asChild>
        <Button ref={trigger} variant="ghost" aria-label="Guide to the editor">
          <CircleHelp aria-hidden="true" />
          <span className="button-label">Guide</span>
        </Button>
      </PopoverTrigger>
      {target && <PopoverAnchor virtualRef={anchor} />}
      <PopoverContent
        aria-label="Editor guide"
        aria-describedby={descriptionId}
        side="bottom"
        align="center"
        collisionPadding={12}
      >
        <div className="editor-tour">
          <div
            id={descriptionId}
            className="editor-tour"
            aria-live="polite"
            aria-atomic="true"
          >
            <p className="editor-tour-progress">
              {index + 1} of {steps.length}
            </p>
            <h2>{step.title}</h2>
            <p>{step.text}</p>
            {hint && <p>{hint}</p>}
          </div>
          <div className="editor-tour-actions">
            <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
              Close
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={index === 0}
              onClick={() => setIndex(index - 1)}
            >
              Back
            </Button>
            <Button
              size="sm"
              onClick={() =>
                index === steps.length - 1
                  ? setOpen(false)
                  : setIndex(index + 1)
              }
            >
              {index === steps.length - 1 ? 'Done' : 'Next'}
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
