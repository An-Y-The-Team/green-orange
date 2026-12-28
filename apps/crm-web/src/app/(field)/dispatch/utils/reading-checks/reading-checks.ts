import type { CrewMemberRef } from "@/app/(dashboard)/crew/types";

import type { SentenceReading } from "../../types";

const quoted = (texts: string[]) => texts.map((t) => `“${t}”`).join(", ");

/** What the sentence left open, one line each, in the order of the form. */
export function readingChecks({
  reading,
  crew,
}: {
  reading: SentenceReading;
  crew: CrewMemberRef[];
}): string[] {
  const nameOf = (id: number) => crew.find((c) => c.id === id)?.name ?? "";
  const { place, people, day, unknown } = reading;
  return [
    reading.many_places
      ? "Câu nói hai nơi. Mỗi lần chỉ giao một nơi, chọn nơi và người ở dưới."
      : place
        ? "Nơi làm: bấm chọn đúng nơi ở mục 1."
        : "Nơi làm: câu chưa nói nơi nào.",
    people.length === 0 ? "Người đi: chưa thấy tên ai." : null,
    ...people
      .filter(({ certain }) => !certain)
      .map(({ text, options }) =>
        options.length > 1
          ? `“${text}”: có ${options.length} người tên này (${options.map(nameOf).join(", ")}). Chọn ở mục 2.`
          : `“${text}”: có phải ${nameOf(options[0])} đi không? Chọn ở mục 2.`
      ),
    day === null
      ? "Ngày: câu chưa nói ngày, xem lại mục 3."
      : day.date === null
        ? `Ngày “${day.text}”: chưa rõ ngày nào, chọn ở mục 3.`
        : null,
    unknown.length > 0 ? `Chưa hiểu: ${quoted(unknown)}.` : null,
  ].filter((line) => line !== null);
}
