"use client";

/** Ticks every box named `name` that belongs to the form `form`. */
export function SelectAll({ form, name, label }: { form: string; name: string; label: string }) {
  return (
    <label className="inline-flex h-(--ctl-h) items-center gap-2 text-[13px] font-medium">
      <input
        type="checkbox"
        className="size-4 accent-brand-700"
        onChange={(e) => {
          for (const box of document.querySelectorAll<HTMLInputElement>(`input[form="${form}"][name="${name}"]`)) box.checked = e.target.checked;
        }}
      />
      {label}
    </label>
  );
}
