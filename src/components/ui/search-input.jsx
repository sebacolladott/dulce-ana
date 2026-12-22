import { useRef } from "react";
import { Search, X } from "lucide-react";
import { InputGroupInput, InputGroup, InputGroupAddon } from "./input-group";
import { Button } from "./button";
export function SearchInput({
  value,
  onValueChange,
  className,
  shortcut,
  ...props
}) {
  const input = useRef(null);
  return (
    <InputGroup className={className}>
      <InputGroupAddon>
        <Search aria-hidden="true" />
      </InputGroupAddon>
      <InputGroupInput
        {...props}
        ref={input}
        type="search"
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        className="[&::-webkit-search-cancel-button]:appearance-none"
      />
      <InputGroupAddon align="inline-end">
        {value && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Limpiar búsqueda"
            onClick={() => {
              onValueChange("");
              input.current?.focus();
            }}
          >
            <X aria-hidden="true" />
          </Button>
        )}
        {shortcut && (
          <kbd
            className="rounded border bg-muted px-1.5 text-xs"
            aria-hidden="true"
          >
            {shortcut}
          </kbd>
        )}
      </InputGroupAddon>
    </InputGroup>
  );
}
