"use client";

import React, { useState } from "react";
import ModalShell from "./ModalShell";
import SaveButton from "./saveButton";
import Input from "./input";
import "../css/staff.css";

type CreateClubDialogProps = {
  /** Shown under the name field, e.g. "You'll be assigned as staff." */
  hint?: string;
  onClose?: () => void;
  /** Called with the trimmed club name. Return an error message (e.g. a duplicate name) to show it under Club Name. */
  onCreate?: (name: string) => string | null | void | Promise<string | null | void>;
};

export default function CreateClubDialog({ hint, onClose = () => {}, onCreate }: CreateClubDialogProps) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const trimmed = name.trim();

  async function create() {
    if (!trimmed) return;
    setSaving(true);
    try {
      const message = await onCreate?.(trimmed);
      if (message) setError(message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalShell
      title="Create Club"
      width="480px"
      onClose={onClose}
      footer={
        <>
          <SaveButton variant="secondary" onClick={onClose}>
            Cancel
          </SaveButton>
          <SaveButton disabled={!trimmed || saving} onClick={create}>
            {saving ? "Creating…" : "Create Club"}
          </SaveButton>
        </>
      }
    >
      <form
        className="staff-dialog-fields"
        onSubmit={(e) => {
          e.preventDefault();
          create();
        }}
      >
        <Input
          label="Club Name"
          placeholder="e.g. Chess Club"
          value={name}
          error={error || undefined}
          hint={hint}
          onChange={(e) => {
            setName(e.target.value);
            setError("");
          }}
        />
      </form>
    </ModalShell>
  );
}
