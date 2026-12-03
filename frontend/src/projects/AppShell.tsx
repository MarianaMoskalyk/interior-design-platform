import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ChevronDown,
  CircleHelp,
  Folder,
  LayoutGrid,
  LogOut,
  Plus,
  ReceiptText,
  Settings,
  ShieldCheck,
  Sparkles,
  UserRound,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { logout, useAuth } from "../store/auth";
import { Button, Logo } from "../ui";
import { Menu } from "../ui/Menu";

type Section = "projects" | "estimate" | "catalog" | "settings";
const SECTIONS: { id: Section; to: string; label: string; icon: LucideIcon }[] = [
  { id: "projects", to: "/dashboard", label: "Проєкти", icon: Folder },
  { id: "estimate", to: "/estimate", label: "Кошторис", icon: ReceiptText },
  { id: "catalog", to: "/catalog", label: "Каталог", icon: LayoutGrid },
];

// Ці сторінки ще не зроблено: показуємо їх неактивними.
const SOON: { label: string; short: string; icon: LucideIcon }[] = [
  { label: "AI-помічник", short: "AI", icon: Sparkles },
];

function SoonItem({ label, icon: Icon }: { label: string; icon: LucideIcon }) {
  return (
    <button
      type="button"
      disabled
      title="Скоро"
      className="w-full h-11 px-3.5 flex items-center gap-3.5 rounded-control text-[14px] text-ink-3 cursor-not-allowed"
    >
      <Icon size={19} />
      {label}
      <span className="ml-auto text-[11px]">скоро</span>
    </button>
  );
}

function AccountMenu({
  trigger,
  triggerClass,
  up,
  className,
  onError,
}: {
  trigger: ReactNode;
  triggerClass: string;
  up?: boolean;
  className?: string;
  onError: (e: unknown) => void;
}) {
  const user = useAuth((s) => s.user);
  const navigate = useNavigate();
  return (
    <Menu
      label="Обліковий запис"
      up={up}
      className={className}
      trigger={trigger}
      triggerClass={triggerClass}
      header={
        user && (
          <div className="px-2.5 pt-1.5 pb-2 mb-1 border-b border-line">
            <p className="max-w-56 truncate text-[13px] font-semibold">
              {user.name}
            </p>
            <p className="max-w-56 truncate text-[12px] text-ink-2">
              {user.email}
            </p>
          </div>
        )
      }
      items={[
        ...(user?.role === "admin"
          ? [
              {
                label: "Адмін-панель",
                icon: <ShieldCheck size={16} />,
                onSelect: () => navigate("/admin"),
              },
            ]
          : []),
        {
          label: "Налаштування",
          icon: <Settings size={16} />,
          onSelect: () => navigate("/settings"),
        },
        {
          label: "Довідка",
          icon: <CircleHelp size={16} />,
          onSelect: () => navigate("/help"),
        },
        {
          label: "Вийти",
          icon: <LogOut size={16} />,
          onSelect: () => void logout().catch(onError),
        },
      ]}
    />
  );
}

interface Props {
  active: Section;
  search: ReactNode;
  children: ReactNode;
  isFirst: boolean;
  creating: boolean;
  onCreate: () => void;
  onError: (e: unknown) => void;
}

export default function AppShell({
  active,
  search,
  children,
  isFirst,
  creating,
  onCreate,
  onError,
}: Props) {
  const user = useAuth((s) => s.user);
  const initial = user?.name.trim().charAt(0).toUpperCase() || "?";
  const create = (className: string) => (
    <Button
      variant="brand"
      disabled={creating}
      onClick={onCreate}
      className={className}
    >
      <Plus size={18} /> Новий проєкт
    </Button>
  );

  return (
    <div className="h-full print:h-auto flex print:block bg-surface text-ink font-sans">
      <aside className="hidden lg:flex print:hidden w-64 shrink-0 flex-col border-r border-line p-4 overflow-y-auto">
        <Link to="/" className="mb-6 px-2 pt-1 text-[17px] font-bold">
          <Logo size={28} />
        </Link>
        <nav aria-label="Розділи" className="space-y-1">
          {SECTIONS.map(({ id, to, label, icon: Icon }) => (
            <Link
              key={id}
              to={to}
              aria-current={id === active ? "page" : undefined}
              className={`h-11 px-3.5 flex items-center gap-3.5 rounded-control text-[14px] font-medium ${
                id === active
                  ? "bg-accent-soft text-accent-strong"
                  : "text-ink-2 hover:bg-canvas"
              }`}
            >
              <Icon size={19} /> {label}
            </Link>
          ))}
          {SOON.map((s) => (
            <SoonItem key={s.label} {...s} />
          ))}
        </nav>
        <div className="mt-auto pt-6">
          <Link
            to="/help"
            className="h-11 px-3.5 flex items-center gap-3.5 rounded-control text-[14px] font-medium text-ink-2 hover:bg-canvas"
          >
            <CircleHelp size={19} /> Довідка
          </Link>
          <Link
            to="/settings"
            aria-current={active === "settings" ? "page" : undefined}
            className={`h-11 px-3.5 flex items-center gap-3.5 rounded-control text-[14px] font-medium ${
              active === "settings"
                ? "bg-accent-soft text-accent-strong"
                : "text-ink-2 hover:bg-canvas"
            }`}
          >
            <Settings size={19} /> Налаштування
          </Link>
          <div className="mt-3 p-4 rounded-panel border border-line bg-canvas">
            <p className="mb-3 text-[14px] leading-relaxed">
              {isFirst
                ? "Створіть свій перший проєкт і відкрийте нові можливості"
                : "Маєте нову ідею? Почніть ще один проєкт"}
            </p>
            {create("w-full h-10")}
          </div>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex print:block flex-col">
        <header className="shrink-0 px-4 lg:px-8 py-3 lg:h-[72px] flex print:hidden flex-wrap lg:flex-nowrap items-center gap-3 border-b border-line">
          <Link to="/" className="lg:hidden text-[16px] font-bold">
            <Logo />
          </Link>
          {search && (
            <div className="order-last lg:order-none w-full lg:w-auto lg:flex-1 lg:max-w-[520px]">
              {search}
            </div>
          )}
          <div className="ml-auto flex items-center gap-3">
            <div className="hidden lg:block">{create("h-11 px-6")}</div>
            <AccountMenu
              onError={onError}
              triggerClass="h-11 px-1 flex items-center gap-1.5 rounded-control hover:bg-canvas"
              trigger={
                <>
                  <span className="size-9 grid place-items-center rounded-full bg-accent-soft text-[14px] font-semibold text-accent-strong">
                    {initial}
                  </span>
                  <ChevronDown size={16} className="text-ink-2" />
                </>
              }
            />
          </div>
        </header>

        <main className="flex-1 min-h-0 overflow-y-auto print:overflow-visible px-4 lg:px-8 py-5 lg:py-6">
          <div className="lg:hidden print:hidden mb-5">{create("w-full h-12")}</div>
          {children}
        </main>

        <nav
          aria-label="Розділи"
          className="lg:hidden print:hidden shrink-0 grid grid-cols-5 border-t border-line pb-[env(safe-area-inset-bottom)]"
        >
          {SECTIONS.map(({ id, to, label, icon: Icon }) => (
            <Link
              key={id}
              to={to}
              aria-current={id === active ? "page" : undefined}
              className={`h-14 flex flex-col items-center justify-center gap-0.5 text-[11px] ${
                id === active ? "font-semibold text-accent-strong" : "text-ink-2"
              }`}
            >
              <Icon size={20} /> {label}
            </Link>
          ))}
          {SOON.map(({ label, short, icon: Icon }) => (
            <button
              key={label}
              type="button"
              disabled
              title="Скоро"
              className="h-14 flex flex-col items-center justify-center gap-0.5 text-[11px] text-ink-3 opacity-60"
            >
              <Icon size={20} /> {short}
            </button>
          ))}
          <AccountMenu
            up
            className="relative pr-1"
            onError={onError}
            triggerClass="w-full h-14 flex flex-col items-center justify-center gap-0.5 text-[11px] text-ink-2"
            trigger={
              <>
                <UserRound size={20} /> Профіль
              </>
            }
          />
        </nav>
      </div>
    </div>
  );
}
