const colors = ["#186332", "#7a4b12", "#24557a", "#7a2f4b", "#4c4a8c", "#1f6b69"];

/** A round badge with someone's initials. The same person always gets the same colour. */
export function Avatar({ id, name, small }: { id: string; name: string; small?: boolean }) {
  const words = name.trim().split(/\s+/);
  const initials = [words[0], words.length > 1 ? words[words.length - 1] : ""].map((word) => Array.from(word)[0] ?? "").join("").toUpperCase();
  const color = colors[Array.from(id).reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % colors.length];
  return (
    <span aria-hidden style={{ backgroundColor: color }}
      className={`grid shrink-0 select-none place-items-center rounded-full font-semibold text-white ${small ? "size-7 text-[0.68rem]" : "size-10 text-sm"}`}>
      {initials || "?"}
    </span>
  );
}
