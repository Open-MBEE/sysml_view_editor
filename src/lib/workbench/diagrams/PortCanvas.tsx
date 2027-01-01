import {
  createContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from 'react';
import {
  compatiblePorts,
  structuralPorts,
  type PortEndpoint,
} from '$lib/workspace/editing/structure';
import type { ModelSnapshot } from '$lib/workspace/project';
import type { EvaluatedView, Point } from '$lib/workspace/views';

export type PortPair = { from: PortEndpoint; to: PortEndpoint };
export type PortAuthoring = {
  model: ModelSnapshot | null;
  open: (pair: PortPair) => void;
};

type Ports = ReadonlyMap<string, PortEndpoint>;
type Hit = { button: HTMLButtonElement; port: PortEndpoint };
type Drag = {
  id: number;
  ports: Ports;
  from: Hit;
  start: Point;
  preview?: { start: Point; end: Point; to?: PortEndpoint };
};
type Pointer = PointerEvent<HTMLDivElement>;
export const PortFeedback = createContext<(id: string) => string | undefined>(
  () => undefined,
);

function hit(
  canvas: HTMLDivElement,
  element: EventTarget | null,
  ports: Ports,
): Hit | undefined {
  if (!(element instanceof Element)) return;
  const button = element.closest<HTMLButtonElement>('button[data-port-symbol]');
  if (!button || !canvas.contains(button)) return;
  const port = ports.get(button.dataset.portSymbol!);
  if (port) return { button, port };
}

// Pointer capture keeps movement on the source. Hit-test underneath it on
// release as well as during preview, including on a zoomed or panned diagram.
function destination(event: Pointer, drag: Drag) {
  const below = document.elementFromPoint(event.clientX, event.clientY);
  const to = hit(event.currentTarget, below, drag.ports);
  return to && compatiblePorts(drag.from.port, to.port) ? to : undefined;
}

function anchor({ button, port }: Hit, canvas: DOMRect) {
  const rect = button.getBoundingClientRect();
  return {
    x: (port.direction === 'out' ? rect.right : rect.left) - canvas.left,
    y: rect.top + rect.height / 2 - canvas.top,
  };
}

function portFeedback(ports: Ports, from?: PortEndpoint, to?: PortEndpoint) {
  return (id: string) => {
    const item = ports.get(id);
    if (!item) return;
    if (!from) return item.direction === 'in' ? 'input' : 'source';
    if (item === from) return 'origin';
    if (item === to) return 'target';
    return compatiblePorts(from, item) ? 'eligible' : 'unavailable';
  };
}

export function PortCanvas({
  children,
  view,
  authoring,
}: {
  children: ReactNode;
  view: EvaluatedView;
  authoring?: PortAuthoring;
}) {
  const model = authoring?.model;
  const ports = useMemo(
    () =>
      new Map(
        model
          ? structuralPorts(model, view).map((port) => [port.symbol, port])
          : [],
      ),
    [model, view],
  );
  const [drag, setDrag] = useState<Drag>();
  const ignoreClick = useRef(false);
  const preview = drag?.preview;
  const from = preview && drag?.from.port;
  const to = preview?.to;
  const feedback = useMemo(
    () => portFeedback(ports, from, to),
    [ports, from, to],
  );
  const armed = !!drag;
  useEffect(() => {
    if (!armed) return;
    function cancel() {
      ignoreClick.current = true;
      setDrag(undefined);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') cancel();
    }
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('blur', cancel);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('blur', cancel);
    };
  }, [armed]);
  // Symbol IDs are local to an evaluation. Never continue a gesture on a
  // replacement diagram, during an operation or after locking the canvas.
  if (drag && drag.ports !== ports) setDrag(undefined);

  function press(event: Pointer) {
    if (!event.isPrimary || event.button !== 0) return;
    ignoreClick.current = false;
    const source = hit(event.currentTarget, event.target, ports);
    if (!source || source.port.direction === 'in') return;
    source.button.setPointerCapture(event.pointerId);
    setDrag({
      id: event.pointerId,
      from: source,
      ports,
      start: { x: event.clientX, y: event.clientY },
    });
  }
  function move(event: Pointer) {
    if (!drag || drag.id !== event.pointerId) return;
    if (
      !preview &&
      Math.hypot(event.clientX - drag.start.x, event.clientY - drag.start.y) < 5
    )
      return;
    ignoreClick.current = true;
    const target = destination(event, drag);
    const canvas = event.currentTarget.getBoundingClientRect();
    const end = target
      ? anchor(target, canvas)
      : { x: event.clientX - canvas.left, y: event.clientY - canvas.top };
    setDrag({
      ...drag,
      preview: { start: anchor(drag.from, canvas), end, to: target?.port },
    });
  }
  function finish(event: Pointer) {
    if (!drag || drag.id !== event.pointerId) return;
    setDrag(undefined);
    if (!preview) return;
    const target = destination(event, drag);
    if (target) authoring?.open({ from: drag.from.port, to: target.port });
  }
  function abort(event: Pointer) {
    if (drag?.id === event.pointerId) setDrag(undefined);
  }
  return (
    <div
      className={preview ? 'canvas port-dragging' : 'canvas'}
      onPointerDownCapture={press}
      onPointerMoveCapture={move}
      onPointerUpCapture={finish}
      onPointerCancelCapture={abort}
      onLostPointerCapture={abort}
      onClickCapture={(event) => {
        if (ignoreClick.current && event.detail) {
          event.stopPropagation();
          ignoreClick.current = false;
        }
      }}
    >
      <PortFeedback.Provider value={feedback}>{children}</PortFeedback.Provider>
      {preview && (
        <svg className="port-preview" aria-hidden="true">
          <line
            x1={preview.start.x}
            y1={preview.start.y}
            x2={preview.end.x}
            y2={preview.end.y}
            strokeDasharray={to ? undefined : '6 4'}
          />
          <circle cx={preview.end.x} cy={preview.end.y} r={to ? 5 : 3} />
        </svg>
      )}
    </div>
  );
}
