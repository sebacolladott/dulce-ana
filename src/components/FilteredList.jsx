import { ListFilter, RotateCcw, SearchX } from "lucide-react";
import { useState } from "react";
import { SearchInput } from "@/components/ui/search-input";
import { NativeSelect } from "@/components/ui/native-select";
import { DateRangePicker } from "@/components/ui/date-picker";
import { Button } from "@/components/ui/button";
import { dateKey, matchesSearch } from "@/lib/filters";

const emptyFilters = { query: "", values: {}, from: "", until: "" };

export default function FilteredList({
  items,
  search,
  fields,
  facets = [],
  dateField,
  filterState,
  limit,
  children,
}) {
  const localState = useState(emptyFilters);
  const [filters, setFilters] = filterState ?? localState;
  const { query, values, from, until } = { ...emptyFilters, ...filters };
  const update = (patch) =>
    setFilters({ query, values, from, until, ...patch });
  const active = Boolean(
    query.trim() || from || until || Object.values(values).some(Boolean),
  );
  const results = items.filter((item) => {
    if (query.trim() && fields && !matchesSearch(query, ...fields(item)))
      return false;
    if (
      !facets.every(({ label, get }) => {
        const selected = values[label];
        return (
          !selected ||
          [get(item)].flat().some((value) => String(value ?? "") === selected)
        );
      })
    )
      return false;
    if (!dateField || (!from && !until)) return true;
    const key = dateKey(dateField(item));
    return key && (!from || key >= from) && (!until || key <= until);
  });
  const visible = limit == null ? results : results.slice(0, limit);
  return (
    <>
      <div className="flex flex-wrap items-end gap-2 p-3">
        {search && (
          <SearchInput
            className="w-full sm:w-64"
            aria-label={search}
            placeholder={search}
            value={query}
            onValueChange={(query) => update({ query })}
          />
        )}
        {facets.map(({ label, options, icon: Icon = ListFilter }) => (
          <div key={label} className="relative w-full sm:w-auto">
            <Icon aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2.5 z-10 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <NativeSelect
              className="pl-8"
              aria-label={label}
              value={values[label] || ""}
              onChange={(event) =>
                update({ values: { ...values, [label]: event.target.value } })
              }
            >
              <option value="">{label}</option>
              {options.map(([value, name]) => (
                <option key={value} value={value}>
                  {name}
                </option>
              ))}
            </NativeSelect>
          </div>
        ))}
        {dateField && (
          <DateRangePicker from={from} until={until} onRangeChange={update} />
        )}
        {active && (
          <Button
            type="button"
            variant="outline"
            onClick={() => setFilters(emptyFilters)}
          >
            <RotateCcw aria-hidden="true" /> Limpiar filtros
          </Button>
        )}
        <span
          role="status"
          className="self-center text-xs text-muted-foreground"
        >
          {visible.length < results.length
            ? `Mostrando ${visible.length} de ${results.length} coincidencias`
            : `${results.length} de ${items.length}`}
        </span>
      </div>
      {active && !results.length ? (
        <p className="flex items-center gap-2 p-4 text-sm text-muted-foreground">
          <SearchX aria-hidden="true" className="size-4 shrink-0" />
          Sin resultados para los filtros seleccionados.
        </p>
      ) : (
        children(visible)
      )}
    </>
  );
}
