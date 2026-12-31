"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { signOut } from "@/features/auth/actions";
import { Arrow } from "./arrow";

export function Nav({ signedIn, isAdmin }: { signedIn: boolean; isAdmin: boolean }) {
  const path = usePathname();
  const [openOn, setOpenOn] = useState<string | null>(null);
  // Moving to another page closes the phone menu.
  const open = openOn === path;
  const links = [["/discussions", "Discuss"], ["/sessions", "Sessions"], ...(signedIn ? [["/my-sessions", "My sessions"], ["/certificates", "Certificates"]] : []),
    ...(isAdmin ? [["/admin", "Admin"]] : [])];
  const item = (href: string, label: string) => {
    const active = path === href || path.startsWith(`${href}/`);
    return (
      <Link key={href} href={href} aria-current={active ? "page" : undefined}
        className={`border-b-2 py-2 md:py-1 ${active ? "border-mark text-brand" : "border-transparent hover:text-brand"}`}>{label}</Link>
    );
  };
  return (
    <>
      <button type="button" aria-expanded={open} aria-controls="menu" onClick={() => setOpenOn(open ? null : path)}
        className="ml-auto rounded-lg border border-line px-3 py-2 text-sm font-semibold md:hidden">{open ? "Close" : "Menu"}</button>
      <nav id="menu" aria-label="Main" className={`${open ? "flex" : "hidden"} w-full flex-col gap-2 border-t border-line pb-3 pt-3 font-medium md:ml-6 md:flex md:w-auto md:flex-1 md:flex-row md:items-center md:gap-7 md:border-0 md:p-0 md:text-sm`}>
        {links.map(([href, label]) => item(href, label))}
        <span className="hidden flex-1 md:block" />
        {signedIn ? (
          <>
            {item("/profile", "Profile")}
            <form action={signOut}><button className="py-2 hover:text-brand md:py-1">Sign out</button></form>
          </>
        ) : (
          <>
            {item("/sign-in", "Sign in")}
            <Link href="/sign-up" className="btn">Create account <Arrow /></Link>
          </>
        )}
      </nav>
    </>
  );
}
