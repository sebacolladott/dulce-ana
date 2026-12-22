import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

export default function PanMark({ className }) {
  return (
    <Avatar
      aria-hidden="true"
      className={cn(
        "size-10 rounded-lg bg-zinc-100 p-0.5 dark:bg-zinc-400",
        className,
      )}
    >
      <AvatarImage src="/pan-isotipo.png" alt="" className="object-contain" />
      <AvatarFallback className="bg-transparent font-bold text-zinc-900">
        DA
      </AvatarFallback>
    </Avatar>
  );
}
