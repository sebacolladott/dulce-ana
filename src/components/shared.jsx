import { Badge as BadgePrimitive } from "@/components/ui/badge";
import { Children, cloneElement, isValidElement, useId } from "react";
import {
  Field as FormField,
  FieldLabel,
  FieldDescription,
  FieldError,
} from "@/components/ui/field";
import { Package } from "lucide-react";
import { labels } from "@/lib/display";
export function Field({ label, children, description, error, className }) {
  const generatedId = useId();
  const control = Children.toArray(children).find(isValidElement);
  const id = control?.props.id || generatedId;
  const describedBy =
    [
      control?.props["aria-describedby"],
      description && `${id}-description`,
      error && `${id}-error`,
    ]
      .filter(Boolean)
      .join(" ") || undefined;
  let linked = false;
  return (
    <FormField className={className || "mb-3"} data-invalid={!!error}>
      <FieldLabel htmlFor={id}>
        {label}
        {control?.props.required && (
          <span aria-hidden="true" className="ml-1 text-destructive">
            *
          </span>
        )}
      </FieldLabel>
      {Children.map(children, (child) => {
        if (linked || !isValidElement(child)) return child;
        linked = true;
        return cloneElement(child, {
          id,
          "aria-describedby": describedBy,
          "aria-invalid": error ? true : child.props["aria-invalid"],
        });
      })}
      {description && (
        <FieldDescription id={`${id}-description`}>
          {description}
        </FieldDescription>
      )}
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </FormField>
  );
}
const statusColors = {
  authorized: "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  pending: "bg-warning text-warning-foreground",
  rejected: "bg-destructive/10 text-destructive dark:bg-destructive/15",
  internal: "bg-sky-50 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  refunded: "bg-violet-50 text-violet-800 dark:bg-violet-950 dark:text-violet-300",
};

export function Badge({ status, children }) {
  return (
    <BadgePrimitive variant="secondary" className={statusColors[status]}>
      <span aria-hidden="true" className="size-1 rounded-full bg-current" />
      {children ?? labels[status]}
    </BadgePrimitive>
  );
}
export function Empty({ icon: Icon = Package, title, description, children }) {
  return (
    <div
      className="flex flex-col items-center px-5 py-8 text-center [&_h3]:text-sm [&_p]:my-3 [&_p]:max-w-72 [&_p]:text-xs [&_p]:leading-relaxed [&_p]:text-muted-foreground"
      data-empty
    >
      <span
        className="mb-3 inline-flex size-12 items-center justify-center rounded-xl border border-border bg-muted text-primary/60"
        data-empty-icon
      >
        <Icon size={27} />
      </span>
      <h3 className="font-heading text-sm font-semibold">{title}</h3>
      <p>{description}</p>
      {children}
    </div>
  );
}
