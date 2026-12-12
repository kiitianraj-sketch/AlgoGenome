"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Icon, type IconName } from "@/components/ui/icon";
import "./shell.css";

export type NavItem = {
  label: string;
  current?: boolean;
  badge?: string | number;
  href?: string;
  select?: () => void;
};
const Shell = createContext<{
  slot: HTMLElement | null;
  close: () => void;
} | null>(null);
/** Page sections portal into the sidebar through this slot. */
export const useShell = () => useContext(Shell);

const routes: { title: string; links: [string, string, IconName][] }[] = [
  {
    title: "Train",
    links: [
      ["/", "Analyze handles", "target"],
      ["/roadmaps", "Roadmaps", "map"],
      ["/problems", "Problem set", "list"],
    ],
  },
  {
    title: "Explore",
    links: [
      ["/workspace", "Private workspace", "user"],
      ["/demo", "Sample report", "sparkle"],
      ["/judge", "Practice observatory", "gauge"],
      ["/lab", "Model lab", "flask"],
      ["/status", "System status", "pulse"],
    ],
  },
];

export function NavGroup({
  title,
  items,
}: {
  title: string;
  items: NavItem[];
}) {
  const shell = useShell();
  return (
    <nav className="side-group" aria-label={title}>
      <div className="nav-label">{title}</div>
      {items.map((item) =>
        item.href ? (
          <Link
            key={item.label}
            href={item.href}
            aria-current={item.current ? "page" : undefined}
            onClick={shell?.close}
          >
            {item.label}
            {item.badge !== undefined && (
              <span className="side-badge">{item.badge}</span>
            )}
          </Link>
        ) : (
          <button
            key={item.label}
            type="button"
            aria-current={item.current ? "page" : undefined}
            onClick={() => {
              item.select?.();
              shell?.close();
            }}
          >
            {item.label}
            {item.badge !== undefined && (
              <span className="side-badge">{item.badge}</span>
            )}
          </button>
        ),
      )}
    </nav>
  );
}

/** Hide sidebar items that do not match the query; groups with no match disappear too. */
function filterSide(side: HTMLElement | null, query: string) {
  const q = query.trim().toLowerCase();
  side?.querySelectorAll<HTMLElement>(".side-group").forEach((group) => {
    let any = false;
    group.querySelectorAll<HTMLElement>("a, button").forEach((item) => {
      const hit = !q || item.textContent!.toLowerCase().includes(q);
      item.hidden = !hit;
      any ||= hit;
    });
    group.hidden = !any;
  });
}

export function AppShell({
  title,
  nav,
  action,
  profile,
  children,
}: {
  title: string;
  nav?: ReactNode;
  action?: ReactNode;
  /** Who the page is about; shown as a card at the top of the sidebar. */
  profile?: { name: string; detail: string };
  children: ReactNode;
}) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);
  // Runs after every render so items portalled in later are filtered too.
  useEffect(() => filterSide(side.current, query));
  useEffect(() => {
    const jump = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "k" || !(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      setOpen(true);
      requestAnimationFrame(() => search.current?.focus());
    };
    addEventListener("keydown", jump);
    return () => removeEventListener("keydown", jump);
  }, []);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const side = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    if (!side.current?.contains(document.activeElement))
      search.current?.focus();
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      toggle.current?.focus();
    };
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, [open]);
  return (
    <Shell.Provider value={{ slot, close: () => setOpen(false) }}>
      <div className="app" data-open={open}>
        <a className="skip-link" href="#app-main">
          Skip to content
        </a>
        <aside className="side" id="app-side" ref={side}>
          <Link className="brand" href="/">
            <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
              <rect width="32" height="32" rx="7" />
              <path d="m6 21 8-14h5l-8 14zm8 4 9-16 3 5-6 11z" />
            </svg>
            AlgoGenome
          </Link>
          {profile && (
            <div className="side-profile">
              <b aria-hidden="true">{profile.name.slice(0, 1).toUpperCase()}</b>
              <div>
                <strong>{profile.name}</strong>
                <small>{profile.detail}</small>
              </div>
            </div>
          )}
          <label className="side-search">
            <span className="sr-only">Jump to a section</span>
            <input
              ref={search}
              type="search"
              value={query}
              placeholder="Jump to…"
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape" && query) {
                  e.stopPropagation();
                  setQuery("");
                }
                if (e.key !== "Enter") return;
                side.current
                  ?.querySelector<HTMLElement>(
                    ".side-group :is(a, button):not([hidden])",
                  )
                  ?.click();
                setQuery("");
              }}
            />
            <kbd aria-hidden="true">Ctrl K</kbd>
          </label>
          <div className="side-scroll">
            {nav}
            <div className="side-slot" ref={setSlot} />
            {routes.map((group) => (
              <nav
                className="side-group"
                aria-label={group.title}
                key={group.title}
              >
                <div className="nav-label">{group.title}</div>
                {group.links.map(([href, label, icon]) => (
                  <Link
                    key={href}
                    href={href}
                    aria-current={path === href ? "page" : undefined}
                    onClick={() => setOpen(false)}
                  >
                    <Icon name={icon} />
                    {label}
                  </Link>
                ))}
              </nav>
            ))}
          </div>
        </aside>
        <div className="side-scrim" onClick={() => setOpen(false)} />
        <div className="app-body">
          <header className="app-top">
            <button
              ref={toggle}
              type="button"
              className="side-toggle"
              aria-expanded={open}
              aria-controls="app-side"
              aria-label={open ? "Close navigation" : "Open navigation"}
              onClick={() => setOpen(!open)}
            >
              <Icon name={open ? "close" : "menu"} />
            </button>
            <span className="app-crumb">
              AlgoGenome <i>/</i> <b>{title}</b>
            </span>
            {action}
          </header>
          <div id="app-main" className="app-main">
            {children}
          </div>
        </div>
      </div>
    </Shell.Provider>
  );
}
