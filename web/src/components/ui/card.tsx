import { cn } from "@/lib/utils";

interface CardProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * The white card. Its corner class is also how
 * tests/e2e/student-interview.spec.ts finds a card (`div.rounded-xl`), so
 * change the radius and that selector together.
 */
export function Card({ children, className }: CardProps) {
  return (
    <div
      className={cn(
        "rounded-xl border border-gray-200 bg-white shadow-card",
        className
      )}
    >
      {children}
    </div>
  );
}

export function CardHeader({ children, className }: CardProps) {
  return (
    <div className={cn("px-6 pb-1 pt-5 text-ink-900", className)}>
      {children}
    </div>
  );
}

export function CardContent({ children, className }: CardProps) {
  return <div className={cn("px-6 py-4", className)}>{children}</div>;
}

export function CardFooter({ children, className }: CardProps) {
  return (
    <div
      className={cn("border-t border-gray-200 px-6 py-4", className)}
    >
      {children}
    </div>
  );
}
