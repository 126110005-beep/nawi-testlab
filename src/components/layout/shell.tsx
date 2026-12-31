"use client";
import { Bell, Building2, ClipboardList, FlaskConical, Gauge, LayoutDashboard, LogOut, Menu, PanelLeft, Ruler, ScrollText, Search, Settings, SlidersHorizontal, Users } from "lucide-react";
import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ROLE_LABEL, type Profile, type Role } from "@/lib/db";
import { supabase } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

const STAFF: Role[] = ["super_admin", "lab_head", "engineer"];
const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, roles: [...STAFF, "viewer"] },
  { href: "/reports", label: "Reports", icon: ClipboardList, roles: [...STAFF, "viewer"] },
  { href: "/manufacturers", label: "Manufacturers", icon: Building2, roles: STAFF },
  { href: "/instruments", label: "Instruments", icon: Gauge, roles: STAFF },
  { href: "/labs", label: "Laboratory", icon: FlaskConical, roles: STAFF },
  { href: "/admin/users", label: "Users", icon: Users, roles: ["super_admin"] },
  { href: "/admin/mpe-tables", label: "MPE tables", icon: Ruler, roles: ["super_admin"] },
  { href: "/admin/templates", label: "Templates", icon: SlidersHorizontal, roles: ["super_admin"] },
  { href: "/admin/audit-log", label: "Audit log", icon: ScrollText, roles: ["super_admin", "lab_head"] },
  { href: "/settings", label: "Settings", icon: Settings, roles: [...STAFF, "viewer"] },
] as const;

/** Marks the clicked menu item while its page is still loading. */
function Pending() {
  const { pending } = useLinkStatus();
  return <span aria-hidden className={cn("ml-auto size-1.5 shrink-0 bg-primary opacity-0 transition-opacity duration-150", pending && "opacity-100 delay-100")} />;
}

export interface Notice { id: string; text: string }

export function Shell({ profile, labName, notices, children }: { profile: Profile; labName: string; notices: Notice[]; children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState(false);

  const signOut = async () => {
    await supabase().auth.signOut();
    router.replace("/login");
    router.refresh();
  };

  return (
    <div className="flex min-h-screen">
      {open && <button aria-label="Close menu" className="fixed inset-0 z-30 bg-black/50 transition-opacity duration-200 ease-out starting:opacity-0 md:hidden" onClick={() => setOpen(false)} />}
      <aside className={cn("no-print fixed inset-y-0 left-0 z-40 flex w-52 flex-col bg-graphite text-[#aab0b3] transition-[translate] duration-250 ease-drawer md:sticky md:top-0 md:h-screen md:translate-x-0",
        !open && "-translate-x-full", collapsed && "md:w-14")}>
        <div className="flex h-14 items-center gap-2 px-4">
          <span className="font-mono text-xl font-semibold text-primary">N/T</span>
          {!collapsed && <span className="text-sm font-semibold text-white">NAWI TestLab</span>}
        </div>
        <nav className="flex-1 overflow-y-auto">
          {NAV.filter((n) => (n.roles as readonly Role[]).includes(profile.role)).map((n) => {
            const active = path.startsWith(n.href);
            return (
              <Link key={n.href} href={n.href} title={n.label} aria-current={active ? "page" : undefined} onClick={() => setOpen(false)}
                className={cn("group flex items-center gap-3 border-l-4 border-transparent px-3 py-2.5 text-xs uppercase tracking-wider transition-colors duration-150 hover:text-white", active && "border-primary bg-graphite-2 text-white")}>
                <n.icon className="size-4 shrink-0 transition-[translate,color] duration-200 ease-out group-hover:translate-x-1 group-hover:text-primary" aria-hidden />
                <span className={cn("transition-[translate] duration-200 ease-out group-hover:translate-x-1", collapsed && "md:sr-only")}>{n.label}</span>
                <Pending />
              </Link>
            );
          })}
        </nav>
        {!collapsed && (
          <div className="border-t border-white/10 p-3 text-xs">
            <p className="text-white">{labName}</p>
            <p className="mt-2">{profile.full_name}</p>
            <p>{ROLE_LABEL[profile.role]}</p>
          </div>
        )}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-20 flex h-14 items-center gap-2 border-b bg-card px-3">
          <button aria-label="Open menu" className="p-2 md:hidden" onClick={() => setOpen(true)}><Menu className="size-5" /></button>
          <button aria-label="Collapse sidebar" className="hidden p-2 md:block" onClick={() => setCollapsed(!collapsed)}><PanelLeft className="size-5" /></button>
          <form action="/reports" className="flex max-w-md flex-1 items-center gap-2 border border-input px-2">
            <Search className="size-4 text-muted-foreground" aria-hidden />
            <input name="q" aria-label="Search reports" placeholder="Report no, model, serial" className="h-8 w-full min-w-0 bg-transparent text-sm outline-none" />
          </form>
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden bg-graphite px-2 py-1 font-mono text-[11px] uppercase text-readout sm:inline">{ROLE_LABEL[profile.role]}</span>
            <DropdownMenu>
              <DropdownMenuTrigger aria-label={`Notifications (${notices.length})`} className="relative p-2">
                <Bell className="size-5" />
                {notices.length > 0 && <span className="absolute right-0 top-0 bg-primary px-1 font-mono text-[10px] font-semibold">{notices.length}</span>}
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-72">
                {notices.length === 0 && <p className="p-3 text-sm text-muted-foreground">Nothing needs your attention.</p>}
                {notices.map((n) => <DropdownMenuItem key={n.id} onClick={() => router.push(`/reports/${n.id}`)}>{n.text}</DropdownMenuItem>)}
              </DropdownMenuContent>
            </DropdownMenu>
            <DropdownMenu>
              <DropdownMenuTrigger aria-label="Account menu" className="grid size-8 place-items-center bg-graphite text-sm font-semibold text-white">
                {profile.full_name.slice(0, 1) || "U"}
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem onClick={() => router.push("/settings")}><Settings className="size-4" /> Settings</DropdownMenuItem>
                <DropdownMenuItem onClick={signOut}><LogOut className="size-4" /> Sign out</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1280px] flex-1 p-3 md:p-6">{children}</main>
      </div>
    </div>
  );
}
