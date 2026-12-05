/** Grouped subject checkboxes (subjects come from the database, never hardcoded). */
export function SubjectPicker({
  catalog,
  name = "subjectIds",
  defaultValues = [],
  legend = "Subjects",
}: {
  catalog: { id: string; name: string; subjects: { id: string; name: string }[] }[];
  name?: string;
  defaultValues?: string[];
  legend?: string;
}) {
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1 text-sm font-medium">
        {legend}<span className="text-danger" aria-hidden> *</span>
      </legend>
      {catalog.map((c) => (
        <div key={c.id}>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">{c.name}</p>
          <div className="flex flex-wrap gap-2">
            {c.subjects.map((s) => (
              <label
                key={s.id}
                className="flex cursor-pointer items-center gap-2 rounded-full border border-line bg-white px-3 py-1.5 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand-soft has-[:checked]:text-brand"
              >
                <input type="checkbox" name={name} value={s.id} defaultChecked={defaultValues.includes(s.id)} className="size-3.5 accent-[#3730a3]" />
                {s.name}
              </label>
            ))}
          </div>
        </div>
      ))}
    </fieldset>
  );
}
