import { useRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "./button";
import { InputGroupInput, InputGroup, InputGroupAddon } from "./input-group";
export function PasswordInput({ className, disabled, ref, ...props }) {
  const [visible, setVisible] = useState(false);
  const input = useRef(null);
  return (
    <InputGroup className={className}>
      <InputGroupInput
        {...props}
        ref={(node) => {
          input.current = node;
          if (typeof ref === "function") ref(node);
          else if (ref) ref.current = node;
        }}
        disabled={disabled}
        type={visible ? "text" : "password"}
      />
      <InputGroupAddon align="inline-end">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          disabled={disabled}
          aria-label={visible ? "Ocultar clave" : "Mostrar clave"}
          aria-pressed={visible}
          onClick={() => {
            setVisible(!visible);
            input.current?.focus();
          }}
        >
          {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
        </Button>
      </InputGroupAddon>
    </InputGroup>
  );
}
