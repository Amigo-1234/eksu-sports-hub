"use client";

/** Fills the poll answers with every faculty (for "Which faculty will win the VC Cup?"). */
export function PollFacultyFill({ target, faculties }: { target: string; faculties: string[] }) {
  return (
    <button
      type="button"
      className="justify-self-start text-sm font-bold text-brand-700 hover:underline"
      onClick={() => {
        const el = document.getElementById(target) as HTMLTextAreaElement | null;
        if (el) el.value = faculties.join("\n");
      }}
    >
      ＋ Fill answers with all faculties
    </button>
  );
}
