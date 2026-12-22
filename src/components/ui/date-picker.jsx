import { useState } from "react";
import { format, parseISO } from "date-fns";
import { CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

function asDate(value) {
  const date = value ? parseISO(value) : undefined;
  return date && !Number.isNaN(date.getTime()) ? date : undefined;
}

function Picker({
  label,
  text,
  open,
  onOpenChange,
  className,
  children,
  ...props
}) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            className={cn(
              "justify-start text-left font-normal",
              !text && "text-muted-foreground",
              className,
            )}
            aria-label={text ? `${label}: ${text}` : label}
            {...props}
          />
        }
      >
        <CalendarDays aria-hidden="true" />
        {text || label}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto gap-0 p-0">
        {children}
      </PopoverContent>
    </Popover>
  );
}

export function DatePicker({
  label = "Elegir fecha",
  value,
  onValueChange,
  allowClear,
  calendarProps,
  ...props
}) {
  const [open, setOpen] = useState(false);
  const selected = asDate(value);
  const select = (date) => {
    onValueChange(date ? format(date, "yyyy-MM-dd") : "");
    setOpen(false);
  };
  return (
    <Picker
      label={label}
      text={selected && format(selected, "dd/MM/yyyy")}
      open={open}
      onOpenChange={setOpen}
      {...props}
    >
      <Calendar
        {...calendarProps}
        mode="single"
        selected={selected}
        defaultMonth={selected}
        required
        onSelect={select}
      />
      {allowClear && selected && (
        <div className="border-t p-2">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => select(undefined)}
          >
            Quitar fecha
          </Button>
        </div>
      )}
    </Picker>
  );
}

export function DateRangePicker({ from, until, onRangeChange }) {
  const [open, setOpen] = useState(false);
  const start = asDate(from);
  const end = asDate(until);
  const text = start
    ? `${format(start, "dd/MM/yyyy")} – ${end ? format(end, "dd/MM/yyyy") : "…"}`
    : "";
  return (
    <Picker
      label="Rango de fechas"
      text={text}
      open={open}
      onOpenChange={setOpen}
    >
      <Calendar
        mode="range"
        resetOnSelect
        selected={start ? { from: start, to: end } : undefined}
        defaultMonth={start}
        onSelect={(range) => {
          onRangeChange({
            from: range?.from ? format(range.from, "yyyy-MM-dd") : "",
            until: range?.to ? format(range.to, "yyyy-MM-dd") : "",
          });
          if (range?.to) setOpen(false);
        }}
      />
      <div className="flex items-center justify-between gap-2 border-t p-2 text-xs text-muted-foreground">
        <span>
          {start && !end ? "Elegí la fecha final" : "Elegí inicio y fin"}
        </span>
        {start && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              onRangeChange({ from: "", until: "" });
              setOpen(false);
            }}
          >
            Quitar rango
          </Button>
        )}
      </div>
    </Picker>
  );
}
