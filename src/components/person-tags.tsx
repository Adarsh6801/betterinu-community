/** Shows who someone is: the Betterinu team, or one of its own students. */
export function PersonTags({ admin, student }: { admin?: boolean; student?: boolean }) {
  return (
    <>
      {admin && <span className="inline-block whitespace-nowrap rounded-md bg-mark px-2 py-0.5 text-xs font-semibold text-white">Betterinu team</span>}
      {student && <span className="inline-block whitespace-nowrap rounded-md bg-sun px-2 py-0.5 text-xs font-semibold text-ink">Betterinu student</span>}
    </>
  );
}
