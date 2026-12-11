"use client";

import { useState } from "react";
import ModalShell from "./ModalShell";
import SaveButton from "./saveButton";
import Input from "./input";

type StaffIdDialogProps = {
  /** What happens after: "join Key Club" or "create Key Club". */
  actionLabel: string;
  /** Called with the trimmed staff ID; resolve with an error message to show, or null when done. */
  onSubmit: (staffId: string) => Promise<string | null>;
  onClose: () => void;
};

// Asked once, the first time an HSE staff member assigns themselves to a club (or creates one).
export default function StaffIdDialog({ actionLabel, onSubmit, onClose }: StaffIdDialogProps) {
  const [staffId, setStaffId] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);

  async function submit() {
    const id = staffId.trim();
    if (!id) {
      setError("Enter your staff ID.");
      return;
    }
    setSaving(true);
    const problem = await onSubmit(id);
    setSaving(false);
    if (problem) setError(problem);
  }

  return (
    <ModalShell
      title="Enter Your Staff ID"
      width="460px"
      onClose={onClose}
      footer={
        <>
          <SaveButton variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </SaveButton>
          <SaveButton onClick={submit} disabled={saving}>
            {saving ? "Saving…" : "Save And Continue"}
          </SaveButton>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="d-flex flex-column gap-3"
      >
        <p className="mb-0">
          Before you {actionLabel}, enter your HSE staff ID. <strong>This is a one-time step</strong>; you won&apos;t be
          asked again.
        </p>
        <Input
          label="Staff ID"
          name="staffId"
          value={staffId}
          onChange={(e) => {
            setStaffId(e.target.value);
            setError(undefined);
          }}
          error={error}
          hint="Your district staff ID number."
          required
        />
      </form>
    </ModalShell>
  );
}
