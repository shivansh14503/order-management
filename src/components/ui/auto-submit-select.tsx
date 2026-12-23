"use client";

import type { ComponentProps } from "react";
import { Select } from "@/components/ui/inputs";

/** A select that submits its form as soon as the choice changes (filters). */
export function AutoSubmitSelect(props: ComponentProps<"select">) {
  return <Select {...props} onChange={(e) => e.currentTarget.form?.requestSubmit()} />;
}
