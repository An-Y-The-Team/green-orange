/** Lower-case, no diacritics, đ→d: "Mã số thuế" → "ma so thue". */
export const fold = (s: string) =>
  [...s.normalize("NFC")].map(foldChar).join("").toLowerCase();

// One char in, one char out — so an index into the folded string is an index
// into the original's code points, which is how a label is cut off its value.
const foldChar = (ch: string) =>
  ch
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
