import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";
import Link from "next/link";
import { cn } from "./cn";

export type ButtonVariant = "primary" | "accent" | "secondary" | "ghost" | "success" | "danger";
export type ButtonSize = "sm" | "md" | "lg" | "xl";

type Common = { variant?: ButtonVariant; size?: ButtonSize; block?: boolean; icon?: ReactNode; children?: ReactNode };

export function buttonClass({ variant = "primary", size = "md", block }: Omit<Common, "icon" | "children">) {
  return cn("btn", `btn-${variant}`, size !== "md" && `btn-${size}`, block && "btn-block");
}

export function Button({ variant, size, block, icon, children, className, ...rest }: Common & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button className={cn(buttonClass({ variant, size, block }), className)} {...rest}>
      {icon}
      {children}
    </button>
  );
}

export function ButtonLink({ variant, size, block, icon, children, className, href, ...rest }: Common & AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return (
    <Link href={href} className={cn(buttonClass({ variant, size, block }), className)} {...rest}>
      {icon}
      {children}
    </Link>
  );
}
