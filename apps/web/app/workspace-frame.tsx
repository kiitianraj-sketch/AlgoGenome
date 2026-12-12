import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { NavGroup, useShell } from "./app-shell";
import "./interior.css";

export function WorkspaceFrame<T extends string>({
  title,
  sections,
  current,
  label,
  select,
  children,
}: {
  title: string;
  sections: readonly T[];
  current: T;
  label: (section: T) => string;
  select: (section: T) => void;
  children: ReactNode;
}) {
  const shell = useShell();
  // Inside the dashboard shell the sections live in the sidebar (slot is null until it mounts).
  return (
    <div className="work-frame" data-rail={shell ? "side" : undefined}>
      {shell ? (
        shell.slot &&
        sections.length > 0 &&
        createPortal(
          <NavGroup
            title={title}
            items={sections.map((s) => ({
              label: label(s),
              current: s === current,
              select: () => {
                select(s);
                scrollTo({ top: 0 });
              },
            }))}
          />,
          shell.slot,
        )
      ) : (
        <nav className="work-rail" aria-label={title}>
          <strong>{title}</strong>
          <div>
            {sections.map((section) => (
              <button
                key={section}
                type="button"
                aria-current={section === current ? "page" : undefined}
                onClick={() => select(section)}
              >
                {label(section)}
              </button>
            ))}
          </div>
        </nav>
      )}
      <div className="work-page">{children}</div>
    </div>
  );
}
