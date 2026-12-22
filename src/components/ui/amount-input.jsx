import { InputGroupInput, InputGroup, InputGroupAddon } from "./input-group";
export function AmountInput({ className, ...props }) {
  return (
    <InputGroup className={className}>
      <InputGroupAddon>
        <span aria-hidden="true">$</span>
      </InputGroupAddon>
      <InputGroupInput
        inputMode="decimal"
        {...props}
        className="tabular-nums"
      />
      <InputGroupAddon align="inline-end">
        <span className="text-[10px] font-medium" aria-hidden="true">
          ARS
        </span>
      </InputGroupAddon>
    </InputGroup>
  );
}
