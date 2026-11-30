/** Renders `text` with `backticked` parts as <code>, using React text nodes only. */
export function CodeText({ text }: { text: string }) {
  const parts = text.split('`')
  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1 ? <code key={index}>{part}</code> : part,
      )}
    </>
  )
}
