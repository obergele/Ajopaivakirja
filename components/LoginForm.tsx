"use client";

import { useActionState } from "react";
import { login, type LoginState } from "@/lib/actions";

const INITIAL: LoginState = {};

export default function LoginForm() {
  const [state, formAction, pending] = useActionState(login, INITIAL);

  return (
    <form action={formAction} className="mt-8">
      <label htmlFor="password" className="block text-sm font-medium">
        Salasana
      </label>
      <input
        id="password"
        name="password"
        type="password"
        autoComplete="current-password"
        autoFocus
        required
        aria-invalid={state.error ? true : undefined}
        aria-describedby={state.error ? "password-error" : undefined}
        className="mt-2 h-12 w-full rounded-lg border border-muste/15 bg-paperi px-3 text-base"
      />

      {state.error && (
        <p
          id="password-error"
          role="alert"
          className="mt-2 text-sm text-varoitus"
        >
          {state.error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="mt-5 h-12 w-full rounded-lg bg-viitta text-base font-medium text-paperi disabled:opacity-60"
      >
        {pending ? "Kirjaudutaan…" : "Kirjaudu sisään"}
      </button>
    </form>
  );
}
