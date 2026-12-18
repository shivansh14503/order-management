// Full class names so Tailwind can see them (no string-built classes).
const BG: Record<string, string> = {
  pineapple: "bg-pineapple",
  mango: "bg-mango",
  orange: "bg-orange",
  strawberry: "bg-strawberry",
  kiwi: "bg-kiwi",
  apple: "bg-apple",
  banana: "bg-banana",
};

export function pastelBg(name: string) {
  return BG[name] ?? "bg-banana";
}
