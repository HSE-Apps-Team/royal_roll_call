"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import "bootstrap-icons/font/bootstrap-icons.css";
import { normalizePortfolioCode } from "@/lib/portfolioCode";

type LookupFormProps = {
  /** The number being shown, so the box keeps it after a lookup. */
  defaultCode?: string;
};

// Takes "RO-7Q4K-2M9X", "ro7q4k2m9x" or "7Q4K 2M9X" and opens /verify/RO-7Q4K-2M9X. Without
// JavaScript the form still works: it sends ?code= to /verify, which redirects the same way.
export default function LookupForm({ defaultCode = "" }: LookupFormProps) {
  const router = useRouter();
  const [code, setCode] = useState(defaultCode);

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const typed = code.trim();
    if (!typed) return;
    // A number that cannot be real still goes to the page, which shows Not Found
    router.push(`/verify/${encodeURIComponent(normalizePortfolioCode(typed) ?? typed)}`);
  };

  return (
    <form className="verify-form" action="/verify" method="get" onSubmit={submit}>
      <label htmlFor="verify-code" className="verify-visually-hidden">
        Document Number
      </label>
      <input
        id="verify-code"
        name="code"
        className="verify-input"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        placeholder="RO-7Q4K-2M9X"
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        required
      />
      <button type="submit" className="verify-button">
        <i className="bi bi-search" aria-hidden="true" />
        Verify
      </button>
    </form>
  );
}
