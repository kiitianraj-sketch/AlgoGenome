import { useId, type ComponentProps } from "react";
// shadcn/ui Input and Magic UI Grid Pattern, adapted to the workspace theme.
export function Input(props: ComponentProps<"input">) {
  return <input data-slot="input" {...props} />;
}
export function GridPattern() {
  const id = useId();
  return (
    <svg className="report-grid" aria-hidden="true" width="100%" height="100%">
      <defs>
        <pattern id={id} width="32" height="32" patternUnits="userSpaceOnUse">
          <path d="M32 0H0V32" fill="none" stroke="currentColor" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}
