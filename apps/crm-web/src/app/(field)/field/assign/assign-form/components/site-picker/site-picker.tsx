"use client";

import { MapPin, Plus } from "lucide-react";
import { useState } from "react";

import { Button } from "@yan/ui/components/button";
import { Input } from "@yan/ui/components/input";

import { fold } from "@/utils/fold/fold";

import type {
  SentenceReading,
  SiteOption,
} from "../../../../../dispatch/types";

/** An existing công trình, or (no id) a place she typed for the office to fill in. */
export type SiteValue = { id?: number; name: string; detail?: string };

const SHOWN = 6;
const ROW =
  "h-auto min-h-12 w-full justify-start gap-3 py-2 text-left text-base whitespace-normal";

export function SitePicker({
  sites,
  suggested,
  value,
  onChange,
}: {
  sites: SiteOption[];
  /** From her sentence: shown first, never chosen for her. */
  suggested?: SentenceReading["place"];
  value: SiteValue | null;
  onChange: (value: SiteValue | null) => void;
}) {
  const [query, setQuery] = useState("");

  if (value)
    return (
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium">{value.name}</p>
          <p className="text-sm text-muted-foreground">
            {value.id
              ? value.detail
              : "Nơi mới. Văn phòng bổ sung xong thì thợ mới thấy trên app."}
          </p>
        </div>
        <Button
          variant="outline"
          size="lg"
          onClick={() => onChange(null)}
          aria-label={`Đổi nơi làm, đang chọn ${value.name}`}
        >
          Đổi
        </Button>
      </div>
    );

  // Every word typed must appear somewhere, in any order: "dong khoi vincom".
  const words = fold(query).split(/\s+/).filter(Boolean);
  const hint =
    words.length === 0 && (suggested?.text || suggested?.options.length)
      ? suggested
      : undefined;
  const matches = hint
    ? hint.options.flatMap((id) => sites.find((s) => s.id === id) ?? [])
    : sites.filter((s) => words.every((w) => s.search.includes(w)));
  const typed = query.trim() || (hint?.text ?? "");

  return (
    <div className="space-y-2">
      <Input
        type="search"
        className="h-11"
        aria-label="Tìm nơi làm"
        placeholder="Gõ tên toà nhà, khách hàng…"
        maxLength={200}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {matches.slice(0, SHOWN).map((site) => (
        <Button
          key={site.id}
          variant="outline"
          className={ROW}
          onClick={() => onChange(site)}
        >
          <MapPin className="text-muted-foreground" />
          <span className="min-w-0">
            {site.name}
            {site.detail ? (
              <span className="block text-sm font-normal text-muted-foreground">
                {site.detail}
              </span>
            ) : null}
          </span>
        </Button>
      ))}
      {matches.length > SHOWN ? (
        <p className="text-sm text-muted-foreground">
          Còn {matches.length - SHOWN} nơi khác, gõ tên để tìm.
        </p>
      ) : null}
      {typed ? (
        <Button
          variant="outline"
          className={`${ROW} border-dashed`}
          onClick={() => onChange({ name: typed })}
        >
          <Plus className="text-muted-foreground" />
          <span>Nơi mới: “{typed}”</span>
        </Button>
      ) : null}
    </div>
  );
}
