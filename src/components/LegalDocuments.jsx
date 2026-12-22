import { ChevronDown, FileLock, ShieldCheck } from "lucide-react";
import { legalDocuments } from "@/lib/legal";

export default function LegalDocuments() {
  return (
    <div className="space-y-3">
      {legalDocuments.map(({ title, filename, text }, index) => {
        const Icon = index === 0 ? FileLock : ShieldCheck;
        return (
          <details
            key={filename}
            className="group rounded-lg border border-border bg-background"
          >
            <summary className="flex cursor-pointer list-none items-center gap-3 rounded-lg px-4 py-3 text-sm font-semibold outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
              <Icon className="size-4 text-primary" aria-hidden="true" />
              {title}
              <ChevronDown
                className="ml-auto size-4 shrink-0 text-muted-foreground group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>
            <div className="border-t border-border px-4 py-3">
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">
                {text}
              </p>
            </div>
          </details>
        );
      })}
    </div>
  );
}
